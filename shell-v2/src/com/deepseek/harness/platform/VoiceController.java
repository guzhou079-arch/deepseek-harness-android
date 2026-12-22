package com.deepseek.harness.platform;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.ToneGenerator;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Vibrator;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;

import com.deepseek.harness.app.EngineSupervisor;

import java.util.ArrayList;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * 语音控制器（t070 重写，H07 补齐旧壳 VoiceManager 能力）：STT（SpeechRecognizer）与 TTS
 * （TextToSpeech + 云端合成音频播放），加回热词唤醒（KWS）/连续待命/提示音触觉/唤醒后提交问答。
 *
 * 线程约定：SpeechRecognizer、TextToSpeech、MediaPlayer 必须在主线程创建/调用；桥路由在工作线程，
 * 所以所有操作 post 到主线程，状态字段用 volatile 给状态查询读（不阻塞连接线程）。
 *
 * 与旧壳的取舍：手动 /voice start 仍只转文字（新壳 dsh-voice 工具的既有契约），只有热词唤醒
 * 与唤醒后的追问走“提交引擎”的问答链；热词开关/词表沿用旧 pref key，状态字段沿用旧 /voice 契约。
 */
public final class VoiceController {

    private static final String TAG = "VoiceController";

    public interface DictationCallback {
        void onStateChange(String state, String message);
        void onResult(String text, boolean isFinal);
        void onError(String error);
    }

    private static volatile VoiceController instance;

    public static VoiceController get(Context ctx) {
        VoiceController v = instance;
        if (v != null) return v;
        synchronized (VoiceController.class) {
            if (instance == null) instance = new VoiceController(ctx.getApplicationContext());
            return instance;
        }
    }

    private final Context app;
    private final Handler main = new Handler(Looper.getMainLooper());

    private SpeechRecognizer recognizer;
    private long recognitionGeneration = 0L;
    private int consecutiveErrors = 0;

    private volatile String state = "idle";
    private volatile boolean listening = false;
    private volatile boolean standbyListening = false;
    private volatile float rms = 0f;
    private volatile String partialResult = "";
    private volatile String lastResult = "";
    private volatile long lastResultTime = 0L;
    private volatile String lastError = "";
    private volatile DictationCallback owner;

    // 热词唤醒
    private volatile boolean hotwordEnabled = false;
    private volatile String wakeWords = VoiceWakePolicy.DEFAULT_WAKE_WORDS;
    private volatile WakeWordMatcher wakeMatcher = new WakeWordMatcher(VoiceWakePolicy.DEFAULT_WAKE_WORDS);
    private ToneGenerator toneGenerator;

    // 自建录音 + 云端识别（trigger：长按/耳机键/悬浮球唤醒对讲）
    private VoiceCapture voiceCapture;

    // TTS
    private TextToSpeech tts;
    private volatile boolean ttsReady = false;
    private volatile boolean ttsFailed = false;
    private volatile boolean speaking = false;
    private volatile String pendingSpeak = null;
    private volatile boolean pendingQueue = false;
    private int utteranceSeq = 0;
    private volatile MediaPlayer audioPlayer;

    private VoiceController(Context app) {
        this.app = app;
        loadVoicePrefs();
        try {
            toneGenerator = new ToneGenerator(AudioManager.STREAM_MUSIC, 85);
        } catch (Throwable ignored) {
            toneGenerator = null;
        }
        main.post(new Runnable() {
            public void run() {
                initTts();
            }
        });
        // 旧壳语义：用户上次开着热词唤醒，服务起来就自动恢复待命监听。
        if (hotwordEnabled) startHotword();
    }

    private void loadVoicePrefs() {
        try {
            SharedPreferences sp = app.getSharedPreferences(VoiceWakePolicy.PREFS, Context.MODE_PRIVATE);
            hotwordEnabled = sp.getBoolean(VoiceWakePolicy.PREF_HOTWORD_ENABLED, false);
            wakeWords = VoiceWakePolicy.normalizeWakeWords(
                    sp.getString(VoiceWakePolicy.PREF_WAKE_WORDS, VoiceWakePolicy.DEFAULT_WAKE_WORDS));
        } catch (Throwable t) {
            hotwordEnabled = false;
            wakeWords = VoiceWakePolicy.DEFAULT_WAKE_WORDS;
        }
        wakeMatcher = new WakeWordMatcher(wakeWords);
    }

    public boolean hasRecordAudioPermission() {
        try {
            if (Build.VERSION.SDK_INT < 23) return true;
            return app.checkSelfPermission("android.permission.RECORD_AUDIO")
                    == android.content.pm.PackageManager.PERMISSION_GRANTED;
        } catch (Throwable ignored) {
            return false;
        }
    }

    public boolean isRecognitionAvailable() {
        try {
            return SpeechRecognizer.isRecognitionAvailable(app);
        } catch (Throwable ignored) {
            return false;
        }
    }

    // ---- 热词配置 ----

    public boolean isHotwordEnabled() {
        return hotwordEnabled;
    }

    public String getWakeWords() {
        return wakeWords;
    }

    public void setHotwordEnabled(boolean enabled) {
        this.hotwordEnabled = enabled;
        try {
            app.getSharedPreferences(VoiceWakePolicy.PREFS, Context.MODE_PRIVATE)
                    .edit().putBoolean(VoiceWakePolicy.PREF_HOTWORD_ENABLED, enabled).apply();
        } catch (Throwable ignored) {
        }
        if (enabled) startHotword();
        else stopHotword();
    }

    public void setWakeWords(String words) {
        String normalized = VoiceWakePolicy.normalizeWakeWords(words);
        this.wakeWords = normalized;
        this.wakeMatcher = new WakeWordMatcher(normalized);
        try {
            app.getSharedPreferences(VoiceWakePolicy.PREFS, Context.MODE_PRIVATE)
                    .edit().putString(VoiceWakePolicy.PREF_WAKE_WORDS, normalized).apply();
        } catch (Throwable ignored) {
        }
    }

    private void startHotword() {
        if (!hotwordEnabled) return;
        main.post(new Runnable() {
            public void run() {
                if (!VoiceWakePolicy.shouldStartStandby(hotwordEnabled, listening, isSpeaking())) return;
                beginRecognitionNow(true, null, false);
            }
        });
    }

    private void stopHotword() {
        main.post(new Runnable() {
            public void run() {
                if (standbyListening) safeStopRecognizer();
            }
        });
    }

    private void pauseHotwordDuringTts() {
        main.post(new Runnable() {
            public void run() {
                if (standbyListening) safeStopRecognizer();
            }
        });
    }

    private void resumeHotwordAfterTts() {
        main.postDelayed(new Runnable() {
            public void run() {
                if (!VoiceWakePolicy.shouldResumeAfterTts(hotwordEnabled, listening)) return;
                if (VoiceWakePolicy.shouldStartStandby(hotwordEnabled, listening, isSpeaking())) {
                    beginRecognitionNow(true, null, false);
                }
            }
        }, VoiceWakePolicy.RESUME_AFTER_TTS_MS);
    }

    private void scheduleHotwordRestart(long delayMs) {
        if (delayMs < 0) return;
        main.postDelayed(new Runnable() {
            public void run() {
                if (!VoiceWakePolicy.shouldStartStandby(hotwordEnabled, listening, isSpeaking())) return;
                beginRecognitionNow(true, null, false);
            }
        }, delayMs);
    }

    // ---- 提示音与触觉 ----

    /**
     * 只播 150ms 提示音，不开麦、不碰热词待命；ToneGenerator 不可用/调用失败返回 false。
     * 桥路由在工作线程调用时切主线程执行并等结果，主线程调用直接执行。
     */
    public boolean playTone() {
        if (Looper.myLooper() == Looper.getMainLooper()) return playToneNow();
        final boolean[] played = {false};
        final CountDownLatch done = new CountDownLatch(1);
        main.post(new Runnable() {
            public void run() {
                played[0] = playToneNow();
                done.countDown();
            }
        });
        try {
            done.await(500L, TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
        return played[0];
    }

    private boolean playToneNow() {
        try {
            if (toneGenerator == null) return false;
            toneGenerator.startTone(ToneGenerator.TONE_PROP_BEEP, 150);
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    public void playPromptTone() {
        playTone();
        try {
            Vibrator vibrator = (Vibrator) app.getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator != null && vibrator.hasVibrator()) vibrator.vibrate(40);
        } catch (Throwable ignored) {
        }
    }

    // ---- 统一触发入口（悬浮球 / 蓝牙耳机 / 语音中枢的 trigger）----

    /**
     * 主动唤醒对讲：与旧壳一致，走自建录音 + 云端识别（VoiceCapture）。系统 SpeechRecognizer
     * 在这台机器上不可靠，所以 trigger 不走它；再次调用会停止当前录音并转写。
     */
    public void triggerVoiceInteraction() {
        main.post(new Runnable() {
            public void run() {
                if (voiceCapture != null && voiceCapture.isRunning()) {
                    voiceCapture.stop();
                    return;
                }
                silenceForListening();
                playPromptTone();
                stopHotwordNow();
                voiceCapture = new VoiceCapture(app, new VoiceCapture.Callback() {
                    public void onReady() {
                        state = "listening";
                    }

                    public void onText(String text) {
                        String clean = text == null ? "" : text.trim();
                        if (clean.isEmpty()) {
                            state = "idle";
                            lastError = "没听清，再说一次";
                            partialResult = "";
                            scheduleHotwordRestart(
                                    VoiceWakePolicy.restartDelayAfterCancel(hotwordEnabled));
                            return;
                        }
                        state = "recognizing";
                        lastResult = clean;
                        partialResult = clean;
                        lastResultTime = System.currentTimeMillis();
                        lastError = "";
                        scheduleHotwordRestart(VoiceWakePolicy.restartDelayAfterCancel(hotwordEnabled));
                    }

                    public void onError(String message) {
                        state = "idle";
                        lastError = message == null ? "语音识别失败" : message;
                        scheduleHotwordRestart(VoiceWakePolicy.restartDelayAfterCancel(hotwordEnabled));
                    }
                });
                voiceCapture.start();
            }
        });
    }

    /** 松手收尾：停止录音，转写由录音线程自己走完并回调（悬浮球松手用）。 */
    public void stopVoiceCapture() {
        if (voiceCapture != null) voiceCapture.stop();
    }

    private void stopHotwordNow() {
        if (standbyListening) safeStopRecognizer();
    }

    // ---- STT ----

    /** /voice start：非听写模式（结果写进状态字段供 status 查询），不自动提交引擎。 */
    public void startListening() {
        if (owner != null) {
            lastError = "听写正在进行，请先结束";
            state = "error";
            return;
        }
        lastResult = "";
        partialResult = "";
        lastError = "";
        state = "starting";
        main.post(new Runnable() {
            public void run() {
                beginRecognitionNow(false, null, false);
            }
        });
    }

    public void stopListening() {
        if (voiceCapture != null && voiceCapture.isRunning()) {
            voiceCapture.stop();
            return;
        }
        if (!listening) return;
        state = "recognizing";
        main.post(new Runnable() {
            public void run() {
                if (!listening) return;
                try {
                    if (recognizer != null) recognizer.stopListening();
                } catch (Throwable ignored) {
                }
            }
        });
    }

    public void cancelListening() {
        if (owner != null) {
            cancelDictation(owner);
            return;
        }
        if (voiceCapture != null && voiceCapture.isRunning()) voiceCapture.stop();
        state = "cancelled";
        main.post(new Runnable() {
            public void run() {
                safeStopRecognizer();
                scheduleHotwordRestart(VoiceWakePolicy.restartDelayAfterCancel(hotwordEnabled));
            }
        });
    }

    /** dshinput 听写：开始并回调。调用方负责权限与前台校验。 */
    public void startDictation(final DictationCallback callback) {
        if (callback == null) throw new IllegalArgumentException("missing dictation owner");
        if (owner != null || (listening && !standbyListening)) {
            callback.onError("另一个语音操作正在进行，请先结束");
            return;
        }
        owner = callback;
        lastResult = "";
        partialResult = "";
        lastError = "";
        state = "starting";
        main.post(new Runnable() {
            public void run() {
                beginRecognitionNow(false, callback, false);
            }
        });
    }

    public void stopDictation(final DictationCallback callback) {
        if (owner != callback) return;
        state = "recognizing";
        main.post(new Runnable() {
            public void run() {
                if (owner != callback) return;
                try {
                    if (recognizer != null) recognizer.stopListening();
                } catch (Throwable ignored) {
                }
            }
        });
    }

    public void cancelDictation(final DictationCallback callback) {
        if (owner != callback) return;
        owner = null;
        state = "cancelled";
        main.post(new Runnable() {
            public void run() {
                safeStopRecognizer();
                try {
                    callback.onStateChange("cancelled", "");
                } catch (Throwable ignored) {
                }
                scheduleHotwordRestart(VoiceWakePolicy.restartDelayAfterCancel(hotwordEnabled));
            }
        });
    }

    /**
     * 在主线程启动一次识别。standby=true 为热词待命（结果命中唤醒词才动作）；
     * followUp=true 为唤醒后追问（结果自动提交引擎）；callback 非空为 dshinput 听写。
     */
    private void beginRecognitionNow(final boolean standby, final DictationCallback dictationOwner,
                                     final boolean followUp) {
        try {
            if (dictationOwner != null) {
                if (owner != dictationOwner) return;
            } else {
                if (owner != null) {
                    if (!standby) {
                        lastError = "听写正在进行，请先结束";
                        state = "error";
                    }
                    return;
                }
                if (standby && !hotwordEnabled) return;
                if (standby && isSpeaking()) return;
                if (isSpeaking()) silenceForListening();
            }
            if (!isRecognitionAvailable()) {
                String message = "本机没有可用的系统语音识别服务";
                lastError = message;
                if (dictationOwner != null && owner == dictationOwner) {
                    owner = null;
                    state = "error";
                    dictationOwner.onError(message);
                } else if (!standby) {
                    state = "error";
                }
                return;
            }
            safeDestroyRecognizer();
            final long generation = recognitionGeneration;
            SpeechRecognizer next = SpeechRecognizer.createSpeechRecognizer(app);
            next.setRecognitionListener(
                    new VoiceListener(standby, dictationOwner, followUp, generation));
            recognizer = next;
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag());
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
            intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, app.getPackageName());
            next.startListening(intent);
            listening = true;
            standbyListening = standby;
            partialResult = "";
            lastError = "";
            if (dictationOwner != null) {
                state = "listening";
                if (owner == dictationOwner) dictationOwner.onStateChange("listening", "请说话");
            } else if (standby) {
                state = "standby";
            } else {
                state = "listening";
            }
        } catch (Throwable t) {
            listening = false;
            standbyListening = false;
            lastError = "启动语音识别失败: " + t;
            if (dictationOwner != null && owner == dictationOwner) {
                owner = null;
                state = "error";
                dictationOwner.onError(lastError);
            } else if (!standby) {
                state = "error";
            }
        }
    }

    private void safeStopRecognizer() {
        recognitionGeneration++;
        try {
            if (recognizer != null) recognizer.cancel();
        } catch (Throwable ignored) {
        }
        listening = false;
        standbyListening = false;
    }

    private void safeDestroyRecognizer() {
        recognitionGeneration++;
        try {
            if (recognizer != null) {
                recognizer.cancel();
                recognizer.destroy();
                recognizer = null;
            }
        } catch (Throwable ignored) {
        }
        listening = false;
        standbyListening = false;
    }

    private final class VoiceListener implements RecognitionListener {
        private final boolean standby;
        private final DictationCallback dictationOwner;
        private final boolean followUp;
        private final long generation;

        VoiceListener(boolean standby, DictationCallback dictationOwner, boolean followUp, long generation) {
            this.standby = standby;
            this.dictationOwner = dictationOwner;
            this.followUp = followUp;
            this.generation = generation;
        }

        private boolean stale() {
            if (generation != recognitionGeneration) return true;
            if (dictationOwner != null) return owner != dictationOwner;
            return owner != null;
        }

        public void onReadyForSpeech(Bundle params) {
            if (stale()) return;
            if (dictationOwner != null) {
                state = "listening";
                if (owner == dictationOwner) dictationOwner.onStateChange("listening", "请说话");
            } else if (!standby) {
                state = "listening";
            }
        }

        public void onBeginningOfSpeech() {
            if (stale()) return;
            if (dictationOwner != null) {
                state = "recording";
                if (owner == dictationOwner) dictationOwner.onStateChange("recording", "正在收音");
            } else if (!standby) {
                state = "recording";
            }
        }

        public void onRmsChanged(float rmsdB) {
            if (stale()) return;
            rms = rmsdB;
        }

        public void onBufferReceived(byte[] buffer) {
        }

        public void onEndOfSpeech() {
            if (stale()) return;
            if (dictationOwner != null) {
                state = "recognizing";
                if (owner == dictationOwner) dictationOwner.onStateChange("recognizing", "识别中");
            } else if (!standby) {
                state = "recognizing";
            }
        }

        public void onError(int error) {
            if (stale()) return;
            listening = false;
            standbyListening = false;
            String message = errorText(error);
            lastError = message;
            if (dictationOwner != null) {
                owner = null;
                state = "error";
                dictationOwner.onError(message);
                scheduleHotwordRestart(VoiceWakePolicy.restartDelayAfterCancel(hotwordEnabled));
                return;
            }
            if (!standby) state = "error";
            if (hotwordEnabled) {
                VoiceWakePolicy.ErrorPlan plan =
                        VoiceWakePolicy.planError(error, consecutiveErrors);
                consecutiveErrors = plan.nextConsecutiveErrors;
                if (plan.recreateRecognizer) safeDestroyRecognizer();
                scheduleHotwordRestart(plan.delayMs);
            }
        }

        public void onResults(Bundle results) {
            if (stale()) return;
            listening = false;
            standbyListening = false;
            consecutiveErrors = 0;
            ArrayList<String> list = results == null ? null
                    : results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            String text = list != null && !list.isEmpty() && list.get(0) != null ? list.get(0) : "";
            lastResult = text;
            partialResult = text;
            lastResultTime = System.currentTimeMillis();
            rms = 0f;
            if (dictationOwner != null) {
                owner = null;
                state = text.isEmpty() ? "empty" : "final";
                dictationOwner.onResult(text, true);
                scheduleHotwordRestart(VoiceWakePolicy.restartDelayAfterCancel(hotwordEnabled));
                return;
            }
            if (standby) {
                WakeWordMatcher.Match match = wakeMatcher.match(text);
                if (match != null) {
                    playPromptTone();
                    safeStopRecognizer();
                    if (match.hasCommand) {
                        state = "processing";
                        submitVoiceCommand(match.command);
                    } else {
                        state = "listening";
                        beginRecognitionNow(false, null, true);
                    }
                }
                scheduleHotwordRestart(
                        VoiceWakePolicy.restartDelayAfterResult(hotwordEnabled, isSpeaking()));
                return;
            }
            state = text.isEmpty() ? "empty" : "final";
            if (!text.isEmpty() && followUp) {
                state = "processing";
                submitVoiceCommand(text);
            }
            scheduleHotwordRestart(
                    VoiceWakePolicy.restartDelayAfterResult(hotwordEnabled, isSpeaking()));
        }

        public void onPartialResults(Bundle partialResults) {
            if (stale()) return;
            ArrayList<String> list = partialResults == null ? null
                    : partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (list != null && !list.isEmpty() && list.get(0) != null) {
                partialResult = list.get(0);
                if (standby && dictationOwner == null) {
                    WakeWordMatcher.Match match = wakeMatcher.match(partialResult);
                    if (match != null) {
                        playPromptTone();
                        safeStopRecognizer();
                        if (match.hasCommand) {
                            state = "processing";
                            submitVoiceCommand(match.command);
                        } else {
                            state = "listening";
                            beginRecognitionNow(false, null, true);
                        }
                        scheduleHotwordRestart(
                                VoiceWakePolicy.restartDelayAfterResult(hotwordEnabled, isSpeaking()));
                    }
                } else if (dictationOwner != null && owner == dictationOwner) {
                    dictationOwner.onResult(partialResult, false);
                }
            }
        }

        public void onEvent(int eventType, Bundle params) {
        }
    }

    private static String errorText(int error) {
        switch (error) {
            case SpeechRecognizer.ERROR_AUDIO: return "录音错误";
            case SpeechRecognizer.ERROR_CLIENT: return "语音识别客户端错误";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: return "麦克风权限未授予";
            case SpeechRecognizer.ERROR_NETWORK: return "语音识别网络错误";
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT: return "语音识别网络超时";
            case SpeechRecognizer.ERROR_NO_MATCH: return "没听清，请再说一次";
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY: return "语音识别服务忙（请确认没有其它应用正在识别）";
            case SpeechRecognizer.ERROR_SERVER: return "语音识别服务错误";
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT: return "没有检测到语音输入";
            default: return "语音识别失败（code=" + error + "）";
        }
    }

    // ---- 唤醒后问答链（旧 VoiceManager.submitVoiceCommand）----

    private void submitVoiceCommand(final String promptText) {
        if (promptText == null || promptText.trim().isEmpty()) return;
        final String prompt = promptText.trim();
        state = "processing";
        new Thread(new Runnable() {
            public void run() {
                try {
                    EngineSupervisor supervisor = EngineSupervisor.get(app);
                    String token = EngineRpc.tokenFromUrl(supervisor.tokenizedUrl());
                    if (token == null || token.isEmpty()) {
                        throw new java.io.IOException("引擎尚未就绪（没有 token）");
                    }
                    EngineRpc rpc = new EngineRpc(supervisor.enginePort(), token);
                    String sessionId = rpc.createSession();
                    rpc.prompt(sessionId, prompt);
                    Log.i(TAG, "voice prompt submitted to engine");
                } catch (Throwable t) {
                    lastError = "语音指令提交失败: " + t.getMessage();
                    Log.w(TAG, "submitVoiceCommand error", t);
                }
            }
        }, "dsh-voice-exec").start();
    }

    // ---- TTS ----

    private void initTts() {
        try {
            tts = new TextToSpeech(app, new TextToSpeech.OnInitListener() {
                public void onInit(int status) {
                    ttsReady = status == TextToSpeech.SUCCESS;
                    ttsFailed = status != TextToSpeech.SUCCESS;
                    if (ttsReady && tts != null) {
                        try {
                            tts.setLanguage(Locale.getDefault());
                            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                                public void onStart(String utteranceId) {
                                    speaking = true;
                                    pauseHotwordDuringTts();
                                    state = "speaking";
                                }

                                public void onDone(String utteranceId) {
                                    speaking = false;
                                    state = "idle";
                                    resumeHotwordAfterTts();
                                }

                                @Override
                                public void onError(String utteranceId) {
                                    speaking = false;
                                    state = "idle";
                                    resumeHotwordAfterTts();
                                }
                            });
                        } catch (Throwable ignored) {
                        }
                        String pending = pendingSpeak;
                        pendingSpeak = null;
                        if (pending != null) {
                            int mode = pendingQueue ? TextToSpeech.QUEUE_ADD : TextToSpeech.QUEUE_FLUSH;
                            try {
                                tts.speak(pending, mode, null, "dsh-" + (utteranceSeq++));
                                speaking = true;
                            } catch (Throwable ignored) {
                            }
                        }
                    }
                }
            });
        } catch (Throwable t) {
            tts = null;
            ttsFailed = true;
            ttsReady = false;
        }
    }

    public boolean ttsAvailable() {
        return !ttsFailed;
    }

    public boolean isTtsReady() {
        return ttsReady;
    }

    public boolean isSpeaking() {
        try {
            if (audioPlayer != null && audioPlayer.isPlaying()) return true;
        } catch (Throwable ignored) {
        }
        try {
            return speaking || (ttsReady && tts != null && tts.isSpeaking());
        } catch (Throwable ignored) {
            return speaking;
        }
    }

    /** 返回是否已接受（初始化中会排队，不算失败）。 */
    public boolean speak(String text, boolean queue) {
        if (text == null || text.isEmpty()) return false;
        if (ttsFailed) return false;
        pendingQueue = queue;
        if (!ttsReady || tts == null) {
            pendingSpeak = text;
            return true;
        }
        try {
            final String finalText = text;
            final boolean finalQueue = queue;
            main.post(new Runnable() {
                public void run() {
                    try {
                        tts.speak(finalText, finalQueue ? TextToSpeech.QUEUE_ADD : TextToSpeech.QUEUE_FLUSH,
                                null, "dsh-" + (utteranceSeq++));
                        speaking = true;
                    } catch (Throwable ignored) {
                        speaking = false;
                    }
                }
            });
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    public void stopSpeaking() {
        pendingSpeak = null;
        speaking = false;
        main.post(new Runnable() {
            public void run() {
                if (tts != null) {
                    try { tts.stop(); } catch (Throwable ignored) {}
                }
                state = "idle";
                resumeHotwordAfterTts();
            }
        });
    }

    /**
     * 播放已合成好的音频文件（云端 TTS 返回的 WAV）。
     * 系统播报只认文字，云端 TTS 的产物必须自己接播放器；进场先停掉系统播报，避免两路声音叠在一起。
     */
    public void playAudioFile(final String path) {
        main.post(new Runnable() {
            public void run() {
                try {
                    stopAudioPlaybackNow();
                    if (tts != null) {
                        try { tts.stop(); } catch (Throwable ignored) {}
                    }
                    speaking = false;
                    pendingSpeak = null;
                    MediaPlayer mp = new MediaPlayer();
                    audioPlayer = mp;
                    mp.setDataSource(path);
                    mp.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                        public void onCompletion(MediaPlayer player) {
                            stopAudioPlaybackNow();
                            state = "idle";
                            resumeHotwordAfterTts();
                        }
                    });
                    mp.setOnErrorListener(new MediaPlayer.OnErrorListener() {
                        public boolean onError(MediaPlayer player, int what, int extra) {
                            Log.w(TAG, "audio play error what=" + what + " extra=" + extra);
                            stopAudioPlaybackNow();
                            state = "idle";
                            lastError = "音频播放失败";
                            resumeHotwordAfterTts();
                            return true;
                        }
                    });
                    mp.prepare();
                    mp.start();
                    state = "speaking";
                } catch (Throwable t) {
                    lastError = "播放音频失败: " + t.getMessage();
                    stopAudioPlaybackNow();
                }
            }
        });
    }

    /** 释放音频播放器；重复调用安全。 */
    public void stopAudioPlayback() {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            stopAudioPlaybackNow();
        } else {
            main.post(new Runnable() {
                public void run() {
                    stopAudioPlaybackNow();
                }
            });
        }
    }

    private void stopAudioPlaybackNow() {
        MediaPlayer player = audioPlayer;
        audioPlayer = null;
        if (player == null) return;
        try {
            if (player.isPlaying()) player.stop();
        } catch (Throwable ignored) {
        }
        try {
            player.release();
        } catch (Throwable ignored) {
        }
    }

    /** 开始听之前静音：停系统播报与音频文件，但不触发“播报结束恢复热词”（马上要听）。 */
    private void silenceForListening() {
        pendingSpeak = null;
        speaking = false;
        if (tts != null) {
            try { tts.stop(); } catch (Throwable ignored) {}
        }
        stopAudioPlaybackNow();
    }

    // ---- 状态 ----

    public String getState() { return state; }
    public boolean isListening() { return listening; }
    public boolean isStandbyListening() { return standbyListening; }
    public float getRms() { return rms; }
    public String getPartialResult() { return partialResult; }
    public String getLastResult() { return lastResult; }
    public long getLastResultTime() { return lastResultTime; }
    public String getLastError() { return lastError; }

    public void destroy() {
        stopHotword();
        stopAudioPlayback();
        main.post(new Runnable() {
            public void run() {
                safeDestroyRecognizer();
                if (tts != null) {
                    try {
                        tts.stop();
                        tts.shutdown();
                    } catch (Throwable ignored) {
                    }
                    tts = null;
                }
                if (toneGenerator != null) {
                    try { toneGenerator.release(); } catch (Throwable ignored) {}
                    toneGenerator = null;
                }
            }
        });
    }
}

package com.deepseek.harness.platform;

/**
 * 语音热词/连续唤醒的状态与重试策略（纯逻辑，不含 Android 类型，可桌面单测）。
 *
 * 错误码常量与 android.speech.SpeechRecognizer.ERROR_* 一一对应；
 * 放在这里是为了让决策本身不依赖 android.jar。
 */
public final class VoiceWakePolicy {

    /** 旧壳 SharedPreferences 名与键，必须沿用（前端/语音中枢读写同一份配置）。 */
    public static final String PREFS = "dsh_prefs";
    public static final String PREF_HOTWORD_ENABLED = "voice_hotword_enabled";
    public static final String PREF_WAKE_WORDS = "voice_wake_words";
    public static final String DEFAULT_WAKE_WORDS = "小鲸鱼,DeepSeek";

    // Android SpeechRecognizer 错误码
    public static final int ERROR_NETWORK_TIMEOUT = 1;
    public static final int ERROR_NETWORK = 2;
    public static final int ERROR_AUDIO = 8;
    public static final int ERROR_SERVER = 4;
    public static final int ERROR_CLIENT = 5;
    public static final int ERROR_SPEECH_TIMEOUT = 3;
    public static final int ERROR_NO_MATCH = 7;
    public static final int ERROR_RECOGNIZER_BUSY = 6;
    public static final int ERROR_INSUFFICIENT_PERMISSIONS = 9;

    /** 待命结果的平滑重启延迟（旧 VoiceManager：300ms）。 */
    public static final long RESTART_AFTER_RESULT_MS = 300L;
    /** 播报结束后恢复待命的延迟（旧：500ms）。 */
    public static final long RESUME_AFTER_TTS_MS = 500L;
    /** 取消/听写结束后的恢复延迟（旧：300ms）。 */
    public static final long RESTART_AFTER_CANCEL_MS = 300L;
    /** 无声/没听清的平滑重连延迟（旧：150ms）。 */
    public static final long RETRY_SILENCE_MS = 150L;
    /** 其它错误的重连延迟（旧：1000ms）。 */
    public static final long RETRY_OTHER_MS = 1000L;

    public enum ErrorKind {
        /** 没听到声音/没识别到（正常静音，无感重连）。 */
        SILENCE,
        /** 识别器忙/客户端错误（销毁重建并退避）。 */
        BUSY,
        /** 其它错误。 */
        OTHER
    }

    /** 一次错误后的处理方案。 */
    public static final class ErrorPlan {
        public final ErrorKind kind;
        public final long delayMs;
        public final int nextConsecutiveErrors;
        public final boolean recreateRecognizer;

        ErrorPlan(ErrorKind kind, long delayMs, int nextConsecutiveErrors, boolean recreateRecognizer) {
            this.kind = kind;
            this.delayMs = delayMs;
            this.nextConsecutiveErrors = nextConsecutiveErrors;
            this.recreateRecognizer = recreateRecognizer;
        }
    }

    private VoiceWakePolicy() {}

    /** 唤醒词表规范化：空/全空白退回默认词表（旧 VoiceManager.setWakeWords 语义）。 */
    public static String normalizeWakeWords(String words) {
        if (words == null) return DEFAULT_WAKE_WORDS;
        String trimmed = words.trim();
        return trimmed.isEmpty() ? DEFAULT_WAKE_WORDS : trimmed;
    }

    /** 现在能不能进入待命监听（旧 startHotword：开关开、没在听、没在播）。 */
    public static boolean shouldStartStandby(boolean hotwordEnabled, boolean listening, boolean speaking) {
        return hotwordEnabled && !listening && !speaking;
    }

    /** 一轮识别结束后是否应重新排队待命；返回延迟毫秒，-1 表示不重排。 */
    public static long restartDelayAfterResult(boolean hotwordEnabled, boolean speaking) {
        if (!hotwordEnabled || speaking) return -1L;
        return RESTART_AFTER_RESULT_MS;
    }

    /** 播报（TTS/音频）结束后是否恢复待命（旧 resumeHotwordAfterTts 条件）。 */
    public static boolean shouldResumeAfterTts(boolean hotwordEnabled, boolean listening) {
        return hotwordEnabled && !listening;
    }

    /** 取消当前识别后重新待命的延迟；关闭热词时 -1。 */
    public static long restartDelayAfterCancel(boolean hotwordEnabled) {
        return hotwordEnabled ? RESTART_AFTER_CANCEL_MS : -1L;
    }

    /** 待命识别出错后的处理方案（旧 onError 里的自愈/退避逻辑）。 */
    public static ErrorPlan planError(int errorCode, int consecutiveErrorsBefore) {
        if (errorCode == ERROR_SPEECH_TIMEOUT || errorCode == ERROR_NO_MATCH) {
            return new ErrorPlan(ErrorKind.SILENCE, RETRY_SILENCE_MS, 0, false);
        }
        if (errorCode == ERROR_CLIENT || errorCode == ERROR_RECOGNIZER_BUSY) {
            int next = consecutiveErrorsBefore + 1;
            long delay = Math.min((long) next * 500L, 3000L);
            return new ErrorPlan(ErrorKind.BUSY, delay, next, true);
        }
        return new ErrorPlan(ErrorKind.OTHER, RETRY_OTHER_MS, consecutiveErrorsBefore, false);
    }
}

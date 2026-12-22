package com.deepseek.harness.platform;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.bridge.SystemBridge;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * /voice（STT/热词/触发）与 /tts（朗读/播放云端合成音频）路由。
 *
 * 响应字段沿用旧契约（旧工具按字段挑，多余字段不会破坏输出校验）。action 契约：
 *   /voice: start|stop|cancel|status|trigger|hotword_on|hotword_off|wakewords|tone
 *   /tts:   speak|stop|status|playAudio
 * 参数解析在 VoiceRoutePolicy（纯逻辑，可桌面单测）。
 */
public final class VoiceRoute implements SystemBridge.Route {

    public static final String[] PREFIXES = {"/voice", "/tts"};
    private final VoiceController voice;
    private final RestrictedPathPolicy audioPolicy;

    public VoiceRoute(VoiceController voice, String sharedRoot, String filesRoot, String cacheRoot) {
        this.voice = voice;
        this.audioPolicy = RestrictedPathPolicy.forVoiceAudio(sharedRoot, filesRoot, cacheRoot);
    }

    public BridgeResponse handle(BridgeRequest request) {
        Map<String, Object> body = body(request);
        String path = request.path;
        if ("/voice".equals(path)) return voice(request, body);
        if ("/tts".equals(path)) return tts(request, body);
        return error(404, "NOT_FOUND", "未知语音路由: " + path);
    }

    private BridgeResponse voice(BridgeRequest request, Map<String, Object> body) {
        String action = VoiceRoutePolicy.action(body, request.queryParam("action"));
        if ("start".equals(action)) {
            if (!voice.hasRecordAudioPermission()) {
                return error(200, "PERMISSION_DENIED", "麦克风权限未授予（RECORD_AUDIO），请先在系统设置为本应用开启");
            }
            if (!voice.isRecognitionAvailable()) {
                return error(200, "NOT_SUPPORTED", "本机没有可用的系统语音识别服务");
            }
            voice.startListening();
            return json(statusMap());
        }
        if ("stop".equals(action)) {
            voice.stopListening();
            return json(statusMap());
        }
        if ("cancel".equals(action)) {
            voice.cancelListening();
            return json(statusMap());
        }
        if ("status".equals(action)) {
            return json(statusMap());
        }
        if ("trigger".equals(action)) {
            if (!voice.hasRecordAudioPermission()) {
                return error(200, "PERMISSION_DENIED", "麦克风权限未授予（RECORD_AUDIO），请先在系统设置为本应用开启");
            }
            voice.triggerVoiceInteraction();
            return json(statusMap());
        }
        if ("hotword_on".equals(action)) {
            voice.setHotwordEnabled(true);
            return json(statusMap());
        }
        if ("hotword_off".equals(action)) {
            voice.setHotwordEnabled(false);
            return json(statusMap());
        }
        if ("wakewords".equals(action)) {
            String words = VoiceRoutePolicy.wakeWords(body, request.queryParam("wakeWords"),
                    request.queryParam("wake_words"));
            if (words.isEmpty()) return error(200, "INVALID", "wakeWords 字段不能为空");
            voice.setWakeWords(words);
            return json(statusMap());
        }
        if ("tone".equals(action)) {
            // 只放提示音：不开麦、不碰热词待命（node 侧「提示音」按钮用）。
            if (!voice.playTone()) {
                return error(200, "NOT_SUPPORTED", "提示音不可用（ToneGenerator 未初始化）");
            }
            return json(statusMap());
        }
        return error(200, "INVALID", "未知 action（" + VoiceRoutePolicy.VOICE_ACTION_LIST + "）");
    }

    private Map<String, Object> statusMap() {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.TRUE);
        out.put("recognitionAvailable", Boolean.valueOf(voice.isRecognitionAvailable()));
        out.put("isListening", Boolean.valueOf(voice.isListening()));
        out.put("state", voice.getState());
        out.put("rms", Float.valueOf(voice.getRms()));
        out.put("partialResult", voice.getPartialResult());
        out.put("lastResult", voice.getLastResult());
        out.put("lastResultTime", Long.valueOf(voice.getLastResultTime()));
        out.put("lastError", voice.getLastError());
        out.put("ttsReady", Boolean.valueOf(voice.isTtsReady()));
        out.put("isSpeaking", Boolean.valueOf(voice.isSpeaking()));
        out.put("isStandbyListening", Boolean.valueOf(voice.isStandbyListening()));
        out.put("hotwordEnabled", Boolean.valueOf(voice.isHotwordEnabled()));
        out.put("wakeWords", voice.getWakeWords());
        return out;
    }

    private BridgeResponse tts(BridgeRequest request, Map<String, Object> body) {
        String action = VoiceRoutePolicy.action(body, request.queryParam("action"));
        if ("speak".equals(action)) {
            String text = VoiceRoutePolicy.field(body, "text", request.queryParam("text"));
            if (text == null || text.isEmpty()) return error(200, "INVALID", "text 字段不能为空");
            if (!voice.ttsAvailable()) {
                return error(200, "NOT_SUPPORTED", "系统 TTS 引擎不可用（未安装/未初始化语音合成服务）");
            }
            String queueRaw = VoiceRoutePolicy.field(body, "queue", request.queryParam("queue"));
            boolean queue = VoiceRoutePolicy.truthy(queueRaw);
            if (!voice.speak(text, queue)) {
                return error(200, "NOT_SUPPORTED", "系统 TTS 引擎不可用，无法朗读");
            }
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            out.put("speaking", Boolean.TRUE);
            return json(out);
        }
        if ("stop".equals(action)) {
            voice.stopSpeaking();
            voice.stopAudioPlayback();
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            out.put("speaking", Boolean.FALSE);
            return json(out);
        }
        if ("status".equals(action)) {
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            out.put("isSpeaking", Boolean.valueOf(voice.isSpeaking()));
            return json(out);
        }
        if ("playAudio".equals(action)) {
            // 云端 TTS 合成好的音频文件走这条路：系统播报只吃文字，喂不了文件。
            String audioPath = VoiceRoutePolicy.field(body, "path", request.queryParam("path"));
            if (audioPath == null || audioPath.isEmpty()) return error(200, "INVALID", "path 字段不能为空");
            String checked = audioPolicy.check(audioPath);
            if (checked == null) {
                // 先过白名单再看存在性：不让白名单外的路径借「不存在」报错做存在性探测。
                return error(200, "INVALID", "音频路径不在允许范围（仅附件/缓存/分享目录）或文件不存在");
            }
            voice.playAudioFile(checked);
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            out.put("speaking", Boolean.TRUE);
            return json(out);
        }
        return error(200, "INVALID", "未知 action（" + VoiceRoutePolicy.TTS_ACTION_LIST + "）");
    }

    private static Map<String, Object> body(BridgeRequest request) {
        if (request.body == null || request.body.length == 0) return null;
        String text = request.bodyText().trim();
        if (!text.startsWith("{")) return null;
        try {
            return MiniJson.parseObject(text);
        } catch (IllegalArgumentException bad) {
            return null;
        }
    }

    private static BridgeResponse json(Map<String, Object> value) {
        return BridgeResponse.json(200, MiniJson.stringify(value));
    }

    private static BridgeResponse error(int status, String code, String error) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.FALSE);
        out.put("code", code);
        out.put("error", error);
        return BridgeResponse.json(status, MiniJson.stringify(out));
    }
}

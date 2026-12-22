package com.deepseek.harness.platform;

import java.util.Map;

/**
 * /voice 与 /tts 路由参数解析（纯逻辑，不含 Android 类型）。
 *
 * 旧契约：action/text/queue/path 先看 JSON body，再退回 query；action 缺省按 status；
 * wakewords 的字段名在旧语音中枢里是 wakeWords（body）或 wake_words（配置键）。
 */
public final class VoiceRoutePolicy {

    public static final String DEFAULT_ACTION = "status";

    /** /voice 允许的 action 与未知 action 提示共用这一份清单，避免文案和分支漂移。 */
    public static final String[] VOICE_ACTIONS = {
            "start", "stop", "cancel", "status", "trigger",
            "hotword_on", "hotword_off", "wakewords", "tone"
    };
    public static final String VOICE_ACTION_LIST =
            "start/stop/cancel/status/trigger/hotword_on/hotword_off/wakewords/tone";

    /** /tts 允许的 action 与提示清单。 */
    public static final String[] TTS_ACTIONS = {"speak", "stop", "status", "playAudio"};
    public static final String TTS_ACTION_LIST = "speak/stop/status/playAudio";

    private VoiceRoutePolicy() {}

    public static boolean isVoiceAction(String action) {
        return contains(VOICE_ACTIONS, action);
    }

    public static boolean isTtsAction(String action) {
        return contains(TTS_ACTIONS, action);
    }

    private static boolean contains(String[] values, String value) {
        if (value == null) return false;
        for (int i = 0; i < values.length; i++) {
            if (values[i].equals(value)) return true;
        }
        return false;
    }

    /** JSON 字段取值（String/Number/Boolean 转字符串），遵循旧 VoiceRoute.field 语义。 */
    public static String field(Map<String, Object> body, String key, String fallback) {
        if (body != null) {
            Object v = body.get(key);
            if (v instanceof String) return (String) v;
            if (v instanceof Number || v instanceof Boolean) return String.valueOf(v);
        }
        return fallback;
    }

    /** action：body 的 action 非空优先，其次 query，再缺省 status。 */
    public static String action(Map<String, Object> body, String queryAction) {
        String action = field(body, "action", null);
        if (action == null || action.isEmpty()) action = queryAction;
        if (action == null || action.isEmpty()) action = DEFAULT_ACTION;
        return action;
    }

    /** queue 布尔：旧契约 "1" 或 "true"（忽略大小写）为排队。 */
    public static boolean truthy(String raw) {
        return "1".equals(raw) || "true".equalsIgnoreCase(raw);
    }

    /**
     * wakewords action 的词表来源：body.wakeWords → body.wake_words → query wakeWords →
     * query wake_words。返回空串表示没给。
     */
    public static String wakeWords(Map<String, Object> body, String queryWakeWords,
                                   String queryWakeWordsSnake) {
        String words = field(body, "wakeWords", null);
        if (words == null || words.isEmpty()) words = field(body, "wake_words", null);
        if ((words == null || words.isEmpty()) && queryWakeWords != null) words = queryWakeWords;
        if ((words == null || words.isEmpty()) && queryWakeWordsSnake != null) words = queryWakeWordsSnake;
        return words == null ? "" : words;
    }
}

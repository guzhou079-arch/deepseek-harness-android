package com.deepseek.harness.platform;

/**
 * 蓝牙耳机/媒体键触发语音对讲（纯逻辑，旧 EngineService MediaSession 回调的判定）。
 *
 * 旧壳在 ACTION_DOWN 时识别 HEADSETHOOK / 播放暂停 / 播放 / 暂停 四种键，400ms 内重复按只算一次。
 * 常量镜像 android.view.KeyEvent，避免纯逻辑单测依赖 android.jar。
 */
public final class MediaButtonPolicy {

    public static final int ACTION_DOWN = 0;
    public static final int ACTION_UP = 1;

    public static final int KEYCODE_HEADSETHOOK = 79;
    public static final int KEYCODE_MEDIA_PLAY_PAUSE = 85;
    public static final int KEYCODE_MEDIA_PLAY = 126;
    public static final int KEYCODE_MEDIA_PAUSE = 127;

    public static final long DEBOUNCE_MS = 400L;

    private MediaButtonPolicy() {}

    public static boolean isVoiceKey(int keyCode) {
        return keyCode == KEYCODE_HEADSETHOOK
                || keyCode == KEYCODE_MEDIA_PLAY_PAUSE
                || keyCode == KEYCODE_MEDIA_PLAY
                || keyCode == KEYCODE_MEDIA_PAUSE;
    }

    /**
     * 是否应当触发语音对讲：只认按下、只认那四个键、距上次触发超过 400ms。
     * lastTriggerAt 用 System.currentTimeMillis()；首次传 0。
     */
    public static boolean shouldTrigger(int action, int keyCode, long lastTriggerAt, long now) {
        return action == ACTION_DOWN && isVoiceKey(keyCode) && now - lastTriggerAt > DEBOUNCE_MS;
    }
}

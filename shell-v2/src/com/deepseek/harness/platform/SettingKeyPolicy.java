package com.deepseek.harness.platform;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/**
 * /setting 可写 Settings.System 键的白名单（纯 Java）。
 *
 * 旧壳对任意 Settings.System key 都开放写入，只有 WRITE_SETTINGS 一道门；
 * 桥 token 泄漏时等于能改任意系统设置。这里只放回 android_setting_app 工具会用到、
 * 且失败后能由用户在系统设置里改回来的键；音量键走 AudioManager 单独白名单。
 */
public final class SettingKeyPolicy {

    public static final String[] GENERAL_KEYS = {
            "screen_brightness",
            "screen_brightness_mode",
            "screen_off_timeout",
            "accelerometer_rotation",
            "font_scale",
            "sound_effects_enabled",
            "haptic_feedback_enabled",
            "notification_light_pulse",
            "ringtone"
    };

    public static final String[] VOLUME_KEYS = {
            "volume_music",
            "volume_ring",
            "volume_alarm",
            "volume_notification",
            "volume_system",
            "volume_voice_call"
    };

    private static final Set<String> GENERAL = new HashSet<String>(Arrays.asList(GENERAL_KEYS));
    private static final Set<String> VOLUME = new HashSet<String>(Arrays.asList(VOLUME_KEYS));

    private SettingKeyPolicy() {}

    /** key 是否允许走 Settings.System 写入。 */
    public static boolean isGeneralKey(String key) {
        return key != null && GENERAL.contains(key);
    }

    /** key 是否为受支持的音量键（走 AudioManager，不写 Settings.System）。 */
    public static boolean isVolumeKey(String key) {
        return key != null && VOLUME.contains(key);
    }

    public static String allowedLabel() {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < GENERAL_KEYS.length; i++) {
            if (i > 0) out.append('、');
            out.append(GENERAL_KEYS[i]);
        }
        return out.toString();
    }
}

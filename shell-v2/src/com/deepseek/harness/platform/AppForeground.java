package com.deepseek.harness.platform;

/**
 * 壳界面是否在前台（ShellActivity onResume/onPause 写）。
 * 剪贴板后台读取、NFC reader mode、悬浮窗显隐、听写前台限制都读它。
 */
public final class AppForeground {

    private static volatile boolean foreground = false;

    private AppForeground() {}

    public static void set(boolean value) {
        foreground = value;
    }

    public static boolean is() {
        return foreground;
    }
}

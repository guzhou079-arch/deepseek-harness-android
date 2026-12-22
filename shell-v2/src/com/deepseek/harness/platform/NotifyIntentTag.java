package com.deepseek.harness.platform;

import java.nio.charset.Charset;
import java.security.MessageDigest;

/**
 * 通知卡片 Intent 的来源标记（纯 Java）。
 *
 * ShellActivity 是导出 Activity，其它 App 可以用显式 Intent 塞 notification_title/content
 * 让它弹原生卡片。App 自己发通知时用私有 local_token 派生一个不可伪造的标记放进 PendingIntent
 * extras；ShellActivity 只对标记匹配的 Intent 弹卡片。派生值不直接暴露 local_token。
 */
public final class NotifyIntentTag {

    public static final String EXTRA = "dsh_notify_auth";
    private static final String DOMAIN = "dsh-notify-card:v1:";

    private NotifyIntentTag() {}

    public static String derive(String localToken) {
        if (localToken == null || localToken.length() < 16) return "";
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest((DOMAIN + localToken).getBytes(Charset.forName("UTF-8")));
            char[] digits = "0123456789abcdef".toCharArray();
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (int i = 0; i < digest.length; i++) {
                sb.append(digits[(digest[i] >>> 4) & 0xF]);
                sb.append(digits[digest[i] & 0xF]);
            }
            return sb.toString();
        } catch (Throwable ignored) {
            return "";
        }
    }

    public static boolean matches(String expected, String actual) {
        if (expected == null || expected.length() < 32 || actual == null || actual.length() != expected.length()) {
            return false;
        }
        try {
            return MessageDigest.isEqual(
                    expected.getBytes(Charset.forName("UTF-8")),
                    actual.getBytes(Charset.forName("UTF-8")));
        } catch (Throwable ignored) {
            return false;
        }
    }
}

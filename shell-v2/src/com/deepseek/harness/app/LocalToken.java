package com.deepseek.harness.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

import java.security.SecureRandom;

/**
 * 本机桥共享密钥（与旧壳同一个存储 key，覆盖升级后不轮换，老插件仍能对上）：
 * dsh_prefs/local_token，16 字节随机 → 32 位 hex。
 * 只经引擎 env（APP_LOCAL_TOKEN）交给本应用自己的引擎；不写日志、不进 URL。
 */
public final class LocalToken {

    private static final String TAG = "LocalToken";
    private static final String KEY = "local_token";
    private static final int MIN_LEN = 16;

    private static volatile String cached;

    private LocalToken() {}

    public static String get(Context ctx) {
        String t = cached;
        if (t != null && t.length() >= MIN_LEN) return t;
        synchronized (LocalToken.class) {
            if (cached != null && cached.length() >= MIN_LEN) return cached;
            try {
                SharedPreferences sp = ctx.getApplicationContext()
                        .getSharedPreferences(EnginePorts.PREFS, Context.MODE_PRIVATE);
                String v = sp.getString(KEY, "");
                if (v == null || v.length() < MIN_LEN) {
                    byte[] bytes = new byte[16];
                    new SecureRandom().nextBytes(bytes);
                    StringBuilder sb = new StringBuilder(bytes.length * 2);
                    for (int i = 0; i < bytes.length; i++) {
                        sb.append(String.format("%02x", Integer.valueOf(bytes[i] & 0xff)));
                    }
                    v = sb.toString();
                    sp.edit().putString(KEY, v).apply();
                }
                cached = v;
                return v;
            } catch (Throwable e) {
                Log.w(TAG, "local token unavailable", e);
                return "";
            }
        }
    }

    /** 恒定时间比较，避免用 ==/equals 泄露前缀信息；实现收在 BridgeAuth 一处，避免两份比较逻辑漂移。 */
    public static boolean matches(String expected, String actual) {
        return com.deepseek.harness.bridge.BridgeAuth.matches(expected, actual);
    }
}

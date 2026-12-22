package com.deepseek.harness.app;

import android.content.Context;
import android.content.SharedPreferences;

import java.net.InetSocketAddress;
import java.net.Socket;

/**
 * 引擎端口的唯一来源（与旧壳 EnginePorts 同语义，留给覆盖安装/共存包）：
 *   默认按包名派生：正式 3080 / Lite 3082 / Compat 3084 / 开发者共存 3086；
 *   用户可显式设置 dsh_prefs.engine_port（需 engine_port_user 标记才是用户意愿）；
 *   通知/系统桥口 = 引擎口 + 1，无障碍口 = 引擎口 + 101。
 */
public final class EnginePorts {

    public static final String PREFS = "dsh_prefs";
    public static final int MIN_PORT = 1024;
    /** 65535 - 101：保证 +101 的无障碍口不越界。 */
    public static final int MAX_PORT = 65535 - 101;

    private static final String KEY_PORT = "engine_port";
    private static final String KEY_USER_SET = "engine_port_user";

    private EnginePorts() {}

    public static int defaultFor(Context ctx) {
        String p = ctx != null ? ctx.getPackageName() : "";
        if (p != null) {
            if (p.contains("beta")) return 3082;
            if (p.contains("compat")) return 3084;
            if (p.endsWith(".dev")) return 3086;
        }
        return 3080;
    }

    public static int current(Context ctx) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            if (!sp.getBoolean(KEY_USER_SET, false)) return defaultFor(ctx);
            int p = sp.getInt(KEY_PORT, 0);
            return valid(p) ? p : defaultFor(ctx);
        } catch (Throwable t) {
            return defaultFor(ctx);
        }
    }

    public static int notifyPort(Context ctx) { return current(ctx) + 1; }
    public static int a11yPort(Context ctx) { return current(ctx) + 101; }

    public static boolean valid(int port) { return port >= MIN_PORT && port <= MAX_PORT; }

    /** 是否被用户改成了非默认端口。 */
    public static boolean isCustom(Context ctx) {
        try {
            return prefs(ctx).getBoolean(KEY_USER_SET, false) && current(ctx) != defaultFor(ctx);
        } catch (Throwable t) {
            return false;
        }
    }

    /**
     * 保存用户指定的端口。
     *
     * @return null 表示已保存；否则是给用户看的拒绝原因。
     */
    public static String save(Context ctx, int port) {
        if (!valid(port)) return "端口需在 " + MIN_PORT + "–" + MAX_PORT + " 之间";
        if (port == current(ctx)) {
            persist(ctx, port);
            return null;
        }
        if (inUse(port)) return "端口 " + port + " 已被占用，换一个";
        if (inUse(port + 1)) return "通知端口 " + (port + 1) + " 已被占用，换一个";
        persist(ctx, port);
        return null;
    }

    /** 恢复成按包名派生的默认端口。 */
    public static void reset(Context ctx) {
        try {
            prefs(ctx).edit().remove(KEY_PORT).remove(KEY_USER_SET).remove("a11y_port").apply();
        } catch (Throwable ignored) {}
    }

    private static void persist(Context ctx, int port) {
        try {
            prefs(ctx).edit()
                    .putInt(KEY_PORT, port)
                    .putBoolean(KEY_USER_SET, true)
                    .remove("a11y_port")
                    .apply();
        } catch (Throwable ignored) {}
    }

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** 端口上有没有人在听。只连一下，不读写任何字节。 */
    public static boolean inUse(int port) {
        Socket s = new Socket();
        try {
            s.connect(new InetSocketAddress("127.0.0.1", port), 350);
            return true;
        } catch (Throwable t) {
            return false;
        } finally {
            try { s.close(); } catch (Throwable ignored) {}
        }
    }
}

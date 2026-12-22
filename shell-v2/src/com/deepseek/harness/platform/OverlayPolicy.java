package com.deepseek.harness.platform;

import java.util.Map;

/**
 * /overlay 与 /dsh/vscreen-* 的纯逻辑契约（不碰 Android，供桌面单测）。
 *
 * 旧壳把布尔参数解析写了两份（MainActivity.boolParam / OverlayService），
 * 这里收成一份：JSON 布尔字面量、字符串、数字、query 四处都认，
 * 并且 query 字段必须落在边界上（旧实现 indexOf("on=") 会命中 "action=" 里的 "on="）。
 */
public final class OverlayPolicy {

    public static final String PREFS = "dsh_prefs";
    public static final String PREF_FLUID = "ovl_fluid";
    public static final String PREF_VSCREEN = "vscreen_preview_on";
    public static final String PREF_OVERLAY_WANTED = "overlay_wanted";
    public static final String PREF_BALL_OFF = "ovl_ball_off";
    public static final String PREF_LAST_BCAST = "ovl_last_bcast";
    public static final String PREF_PREVIEW_SCALE = "vscreen_preview_scale";
    public static final String PREF_PREVIEW_COLLAPSED = "vscreen_preview_collapsed";
    public static final String PREF_DOCK_LEFT = "vscreen_dock_left";
    public static final String PREF_INTERACT = "vscreen_interact";
    public static final String PREF_TOUCH_MODE = "vscreen_touch_mode";

    /** 8999 上旧 VsreenBridgeService 的 App 私有控制路由（不转发 core）。 */
    public static final String[] VSCREEN_CONTROL_PATHS = {
            "/dsh/vscreen-preview",
            "/dsh/vscreen-collapse",
            "/dsh/vscreen-close",
            "/dsh/vscreen-move",
            "/dsh/vscreen-expand",
            "/dsh/vscreen-fullscreen",
            "/dsh/vscreen-mode",
            "/dsh/vscreen-simtap",
            "/dsh/vscreen-snapshot"
    };

    private OverlayPolicy() {}

    /** 老 parseBool：1/true/on/yes，0/false/off/no，其余走 fallback。 */
    public static boolean parseBool(String value, boolean fallback) {
        if (value == null) return fallback;
        String s = value.trim().toLowerCase();
        if (s.equals("1") || s.equals("true") || s.equals("on") || s.equals("yes")) return true;
        if (s.equals("0") || s.equals("false") || s.equals("off") || s.equals("no")) return false;
        return fallback;
    }

    /**
     * JSON 主体优先，query 兜底；主体里有这个键但值不认识时直接用 fallback
     * （与旧 boolParam 一致，不再向下看 query）。
     */
    public static boolean boolParam(Map<String, Object> body, String queryValue, String key, boolean fallback) {
        if (body != null && body.containsKey(key)) {
            Object v = body.get(key);
            if (v instanceof Boolean) return ((Boolean) v).booleanValue();
            if (v instanceof Number) return ((Number) v).doubleValue() != 0d;
            if (v instanceof String) return parseBool((String) v, fallback);
            if (v != null) return fallback;
        }
        if (queryValue != null && !queryValue.isEmpty()) return parseBool(queryValue, fallback);
        return fallback;
    }

    /** 只解析 query 里的开关值；缺省返回 null。 */
    public static Boolean onFlag(String value) {
        if (value == null || value.trim().isEmpty()) return null;
        String s = value.trim().toLowerCase();
        if (s.equals("1") || s.equals("true") || s.equals("on") || s.equals("yes")) return Boolean.TRUE;
        if (s.equals("0") || s.equals("false") || s.equals("off") || s.equals("no")) return Boolean.FALSE;
        return null;
    }

    public static int parseInt(String value, int fallback) {
        if (value == null) return fallback;
        try {
            return Integer.parseInt(value.trim());
        } catch (NumberFormatException bad) {
            return fallback;
        }
    }

    /** 设置页三个开关对应旧 pref；未知 action 返回 null。 */
    public static String prefForOverlayAction(String action) {
        if ("fluid".equals(action)) return PREF_FLUID;
        if ("vscreen".equals(action)) return PREF_VSCREEN;
        return null;
    }

    public static boolean defaultForOverlayAction(String action) {
        // 流体云默认开（旧 status 在服务没跑时读 pref 的默认值 true）；悬浮屏预览默认关。
        return "fluid".equals(action);
    }

    /** /dsh/vscreen-* 路由名（去掉前缀）；不是控制路由返回 null。 */
    public static String vscreenControlName(String path) {
        if (path == null) return null;
        for (int i = 0; i < VSCREEN_CONTROL_PATHS.length; i++) {
            String p = VSCREEN_CONTROL_PATHS[i];
            if (path.equals(p) || path.startsWith(p + "/") || path.startsWith(p + "?")) {
                return p.substring("/dsh/vscreen-".length());
            }
        }
        return null;
    }

    public static boolean isVscreenControl(String path) {
        return vscreenControlName(path) != null;
    }
}

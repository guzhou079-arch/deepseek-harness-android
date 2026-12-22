package com.deepseek.harness.platform;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.MiniJson;

import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * /cua/* 的参数解析（纯 Java，桌面单测可跑）。
 *
 * 同一参数可来自 query 或 POST JSON body，query 优先。窗口 id 只认 display:&lt;id&gt;；
 * 遍历上限按 CUA 协议范围校验，越界直接拒，不悄悄夹取。
 */
public final class CuaParams {

    private static final Pattern WINDOW_ID = Pattern.compile("display:([0-9]{1,9})");
    private static final int MAX_WINDOW_ID_DIGITS = 9;

    private final BridgeRequest request;
    private final Map<String, Object> body;

    private CuaParams(BridgeRequest request, Map<String, Object> body) {
        this.request = request;
        this.body = body;
    }

    /** 解析 query 与可选 JSON body；body 非空但不是 JSON 对象时抛 IllegalArgumentException。 */
    public static CuaParams from(BridgeRequest request) {
        if (request == null) throw new IllegalArgumentException("request missing");
        Map<String, Object> body = null;
        if (request.body != null && request.body.length > 0) {
            try {
                body = MiniJson.parseObject(request.bodyText());
            } catch (RuntimeException bad) {
                throw new IllegalArgumentException("请求体不是 JSON 对象: " + bad.getMessage());
            }
        }
        return new CuaParams(request, body);
    }

    public String str(String name) {
        String q = request.queryParam(name);
        if (q != null) return q;
        if (body == null || !body.containsKey(name)) return null;
        Object v = body.get(name);
        if (v == null) return null;
        if (v instanceof String) return (String) v;
        if (v instanceof Boolean || v instanceof Number) return String.valueOf(v);
        throw new IllegalArgumentException(name + " 必须是字符串");
    }

    public String strAny(String... names) {
        if (names == null) return null;
        for (int i = 0; i < names.length; i++) {
            String v = str(names[i]);
            if (v != null) return v;
        }
        return null;
    }

    public Long integer(String name) {
        String q = request.queryParam(name);
        if (q != null) {
            String t = q.trim();
            if (t.isEmpty()) return null;
            try {
                return Long.valueOf(Long.parseLong(t));
            } catch (NumberFormatException bad) {
                throw new IllegalArgumentException(name + " 必须是整数");
            }
        }
        if (body == null || !body.containsKey(name)) return null;
        Object v = body.get(name);
        if (v == null) return null;
        if (v instanceof Long) return (Long) v;
        if (v instanceof Double) {
            double d = ((Double) v).doubleValue();
            if (d != Math.rint(d)) throw new IllegalArgumentException(name + " 必须是整数");
            return Long.valueOf((long) d);
        }
        throw new IllegalArgumentException(name + " 必须是整数");
    }

    public Boolean bool(String name) {
        String q = request.queryParam(name);
        if (q != null) {
            String t = q.trim().toLowerCase(Locale.US);
            if (t.isEmpty()) return null;
            if ("1".equals(t) || "true".equals(t) || "yes".equals(t) || "on".equals(t)) return Boolean.TRUE;
            if ("0".equals(t) || "false".equals(t) || "no".equals(t) || "off".equals(t)) return Boolean.FALSE;
            throw new IllegalArgumentException(name + " 必须是布尔值");
        }
        if (body == null || !body.containsKey(name)) return null;
        Object v = body.get(name);
        if (v == null) return null;
        if (v instanceof Boolean) return (Boolean) v;
        throw new IllegalArgumentException(name + " 必须是布尔值");
    }

    /** 取整数上限：缺省用默认值，显式值必须在 [min,max] 内。 */
    public int limit(String name, int fallback, int min, int max) {
        Long v = integer(name);
        if (v == null) return fallback;
        long n = v.longValue();
        if (n < min || n > max) throw new IllegalArgumentException(name + " 超出范围 " + min + ".." + max);
        return (int) n;
    }

    public static String windowIdOf(int displayId) {
        if (displayId < 0) throw new IllegalArgumentException("display 不能为负: " + displayId);
        return "display:" + displayId;
    }

    /** 解析 windowId=display:&lt;id&gt;；格式不对直接拒。 */
    public static int displayOfWindowId(String windowId) {
        if (windowId == null || windowId.isEmpty()) throw new IllegalArgumentException("windowId 缺失（应为 display:<id>）");
        Matcher m = WINDOW_ID.matcher(windowId);
        if (!m.matches()) throw new IllegalArgumentException("windowId 必须是 display:<id>: " + windowId);
        try {
            return Integer.parseInt(m.group(1));
        } catch (NumberFormatException bad) {
            throw new IllegalArgumentException("windowId 数字过大: " + windowId);
        }
    }

    public static boolean isWindowIdFormat(String windowId) {
        return windowId != null && WINDOW_ID.matcher(windowId).matches()
                && windowId.length() <= "display:".length() + MAX_WINDOW_ID_DIGITS;
    }
}

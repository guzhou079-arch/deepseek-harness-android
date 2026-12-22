package com.deepseek.harness.platform;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.bridge.SystemBridge;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 通知命名空间：发（/notify）与读（/notifications*）。
 *
 * 发与读拆成两个依赖：读只碰纯逻辑 NotifyStore；发通过 Sender 接口落到 NotificationManager
 * （Android 侧实现），所以整条路由能在桌面 JVM 单测里跑。
 *
 * 失败码：NOTIFY 无权限 = PERMISSION_DENIED；读类在通知使用权未授予/监听未连上时 = PERMISSION_DENIED。
 */
public final class NotifyRoute implements SystemBridge.Route {

    /** 发送端（Android：NotificationManager + POST_NOTIFICATIONS 授权检查）。 */
    public interface Sender {
        boolean canSend();
        String unavailableMessage();
        boolean send(String title, String text, String open);
    }

    public static final String[] PREFIXES = {
            "/notify", "/notifications", "/notifications-wait",
            "/notifications-clear", "/notifications-status"
    };

    private static final String READ_DENIED =
            "未授予通知使用权：请在系统设置 → 通知使用权 中开启 DeepSeek Harness";

    private final NotifyStore store;
    private final Sender sender;

    public NotifyRoute(NotifyStore store, Sender sender) {
        this.store = store;
        this.sender = sender;
    }

    public BridgeResponse handle(BridgeRequest request) {
        String path = request.path;
        if ("/notify".equals(path)) return send(request);
        if ("/notifications".equals(path)) return read(request);
        if ("/notifications-wait".equals(path)) return waitRead(request);
        if ("/notifications-clear".equals(path)) return clear(request);
        if ("/notifications-status".equals(path)) return status(request);
        return bridgeError(404, "NOT_FOUND", "未知通知路由: " + path);
    }

    // ---- /notify ----

    private BridgeResponse send(BridgeRequest request) {
        Map<String, Object> body = body(request);
        if (body == null) return bridgeError(400, "INVALID", "请求体不是合法 JSON");
        String title = str(body, "title", request.queryParam("title"));
        String text = str(body, "text", request.queryParam("text"));
        String open = str(body, "open", request.queryParam("open"));
        if (title == null) title = "";
        if (text == null) text = "";
        if (title.isEmpty() && text.isEmpty()) {
            Map<String, Object> out = ok();
            out.put("skipped", Boolean.TRUE);
            out.put("reason", "title 和 text 均为空，已跳过通知");
            return json(out);
        }
        if (title.isEmpty()) title = "DeepSeek Harness";
        if (text.isEmpty()) text = " ";
        if (sender == null || !sender.canSend()) {
            // 旧形状 {ok:false,error}：dsh-tool-shizuku 把 /notify 返回原样交给工具输出校验
            // （additionalProperties:false），加 code 会把整次调用判成非法输出。
            return legacyFailure(sender == null ? "通知服务不可用" : sender.unavailableMessage());
        }
        boolean sent;
        try {
            sent = sender.send(title, text, open == null ? "" : open);
        } catch (RuntimeException failure) {
            return legacyFailure("发送通知失败: " + failure);
        }
        if (!sent) return legacyFailure("通知发送被系统拒绝");
        return json(ok());
    }

    // ---- /notifications* ----

    private BridgeResponse read(BridgeRequest request) {
        if (!store.isConnected()) return bridgeError(200, "PERMISSION_DENIED", READ_DENIED);
        Map<String, Object> body = body(request);
        long since = num(fieldLong(body, "since", request.queryParam("since")), 0L);
        int limit = (int) num(fieldLong(body, "limit", request.queryParam("limit")), 20L);
        String pkg = fieldString(body, "package", request.queryParam("package"));
        if (pkg == null || pkg.isEmpty()) pkg = fieldString(body, "pkg", request.queryParam("pkg"));
        String clearRaw = fieldString(body, "clear", request.queryParam("clear"));
        boolean clear = "1".equals(clearRaw) || "true".equalsIgnoreCase(clearRaw);
        NotifyStore.Page page = store.pick(since, limit, pkg, clear);
        return json(pageJson(page, false, false));
    }

    private BridgeResponse waitRead(BridgeRequest request) {
        if (!store.isConnected()) return bridgeError(200, "PERMISSION_DENIED", READ_DENIED);
        Map<String, Object> body = body(request);
        String sinceRaw = fieldString(body, "since", request.queryParam("since"));
        boolean hasSince = sinceRaw != null && sinceRaw.length() > 0;
        long since = hasSince ? num(fieldLong(body, "since", sinceRaw), 0L) : 0L;
        long timeoutMs = 20_000L;
        String timeoutRaw = fieldString(body, "timeout", request.queryParam("timeout"));
        String timeoutSecRaw = fieldString(body, "timeoutSec", request.queryParam("timeoutSec"));
        if (timeoutSecRaw != null && timeoutSecRaw.length() > 0) {
            timeoutMs = num(fieldLong(null, "x", timeoutSecRaw), 20L) * 1000L;
        } else if (timeoutRaw != null && timeoutRaw.length() > 0) {
            timeoutMs = num(fieldLong(null, "x", timeoutRaw), 20_000L);
        }
        String pkg = fieldString(body, "package", request.queryParam("package"));
        if (pkg == null || pkg.isEmpty()) pkg = fieldString(body, "pkg", request.queryParam("pkg"));
        NotifyStore.Page page = store.waitFor(hasSince, since, timeoutMs, pkg);
        return json(pageJson(page, true, false));
    }

    private BridgeResponse clear(BridgeRequest request) {
        if (!store.isConnected()) return bridgeError(200, "PERMISSION_DENIED", READ_DENIED);
        int cleared = store.clear();
        Map<String, Object> out = ok();
        out.put("cleared", Long.valueOf(cleared));
        out.put("seq", Long.valueOf(store.currentSeq()));
        return json(out);
    }

    private BridgeResponse status(BridgeRequest request) {
        Map<String, Object> out = ok();
        out.put("enabled", Boolean.valueOf(store.isConnected()));
        out.put("count", Long.valueOf(store.size()));
        out.put("seq", Long.valueOf(store.currentSeq()));
        out.put("max", Long.valueOf(NotifyStore.MAX));
        return json(out);
    }

    private static Map<String, Object> pageJson(NotifyStore.Page page, boolean wait, boolean includeTimeoutFalse) {
        Map<String, Object> out = ok();
        if (wait) out.put("timeout", Boolean.valueOf(page.timedOut));
        out.put("count", Long.valueOf(page.items.size()));
        out.put("seq", Long.valueOf(page.seq));
        List<Object> items = new ArrayList<Object>();
        for (int i = 0; i < page.items.size(); i++) items.add(page.items.get(i).toMap());
        out.put("items", items);
        return out;
    }

    // ---- 解析辅助 ----

    private static Map<String, Object> body(BridgeRequest request) {
        if (request.body == null || request.body.length == 0) return new LinkedHashMap<String, Object>();
        String text = request.bodyText().trim();
        if (text.isEmpty()) return new LinkedHashMap<String, Object>();
        if (!text.startsWith("{")) return null;
        try {
            return MiniJson.parseObject(text);
        } catch (IllegalArgumentException bad) {
            return null;
        }
    }

    private static String str(Map<String, Object> body, String key, String queryFallback) {
        Object v = body.get(key);
        if (v instanceof String) return (String) v;
        if (v != null && !(v instanceof String) && !(v instanceof Boolean) && !(v instanceof Number)) {
            return queryFallback;
        }
        if (v instanceof Boolean || v instanceof Number) return String.valueOf(v);
        return queryFallback == null ? "" : queryFallback;
    }

    private static String fieldString(Map<String, Object> body, String key, String queryFallback) {
        if (body != null) {
            Object v = body.get(key);
            if (v instanceof String) return (String) v;
            if (v instanceof Boolean || v instanceof Number) return String.valueOf(v);
        }
        return queryFallback;
    }

    private static long fieldLong(Map<String, Object> body, String key, String queryFallback) {
        if (body != null) {
            Object v = body.get(key);
            if (v instanceof Long) return ((Long) v).longValue();
            if (v instanceof Double) return (long) ((Double) v).doubleValue();
            if (v instanceof String) return num((String) v, 0L);
        }
        return num(queryFallback, 0L);
    }

    private static long num(String raw, long fallback) {
        if (raw == null) return fallback;
        try {
            return Long.parseLong(raw.trim());
        } catch (NumberFormatException bad) {
            try {
                return (long) Double.parseDouble(raw.trim());
            } catch (NumberFormatException alsoBad) {
                return fallback;
            }
        }
    }

    private static long num(long value, long fallback) {
        return value;
    }

    private static Map<String, Object> ok() {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.TRUE);
        return out;
    }

    private static BridgeResponse json(Map<String, Object> value) {
        return BridgeResponse.json(200, MiniJson.stringify(value));
    }

    private static BridgeResponse bridgeError(int status, String code, String error) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.FALSE);
        out.put("code", code);
        out.put("error", error);
        return BridgeResponse.json(status, MiniJson.stringify(out));
    }

    private static BridgeResponse legacyFailure(String error) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.FALSE);
        out.put("error", error);
        return BridgeResponse.json(200, MiniJson.stringify(out));
    }
}

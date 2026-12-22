package com.deepseek.harness.platform;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.bridge.SystemBridge;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * /share/*：分享收件箱的 HTTP 面（给没有 WebView 桥的场景 / 诊断脚本用）。
 * WebView 里走 dshinput JS 桥（同一份数据，令牌每次导航轮换）；两条路都只读/确认，不自动发消息。
 *
 * 旧壳的 ShareInbox 只通过 JS 桥暴露；新壳按 t065 §3.2 固化到系统桥命名空间。
 */
public final class ShareRoute implements SystemBridge.Route {

    public static final String PREFIX = "/share";
    private final ShareStore store;

    public ShareRoute(ShareStore store) {
        this.store = store;
    }

    public BridgeResponse handle(BridgeRequest request) {
        String path = request.path;
        try {
            if ("/share/state".equals(path)) {
                return json(store.snapshot());
            }
            if ("/share/chunk".equals(path)) {
                String id = request.queryParam("id");
                if (!ShareStore.validId(id)) return fail("INVALID_ID", "无效分享标识");
                int index = parseInt(request.queryParam("index"), -1);
                long offset = parseLong(request.queryParam("offset"), -1L);
                Map<String, Object> out = store.chunk(id, index, offset);
                return json(out);
            }
            if ("/share/ack".equals(path)) {
                String id = request.queryParam("id");
                if (!ShareStore.validId(id)) return fail("INVALID_ID", "无效分享标识");
                store.ack(id);
                Map<String, Object> out = new LinkedHashMap<String, Object>();
                out.put("ok", Boolean.TRUE);
                return json(out);
            }
            return fail("NOT_FOUND", "未知分享路径: " + path);
        } catch (IOException failure) {
            String msg = failure.getMessage() == null ? "分享读取失败" : failure.getMessage();
            if (msg.indexOf("无效分享") >= 0 || msg.indexOf("无效附件") >= 0) {
                return fail("INVALID_ID", msg);
            }
            return fail("TOO_LARGE", msg);
        } catch (IllegalArgumentException bad) {
            return fail("INVALID", bad.getMessage() == null ? "参数非法" : bad.getMessage());
        }
    }

    private static int parseInt(String raw, int fallback) {
        if (raw == null) return fallback;
        try {
            return Integer.parseInt(raw.trim());
        } catch (NumberFormatException bad) {
            return fallback;
        }
    }

    private static long parseLong(String raw, long fallback) {
        if (raw == null) return fallback;
        try {
            return Long.parseLong(raw.trim());
        } catch (NumberFormatException bad) {
            return fallback;
        }
    }

    private static BridgeResponse fail(String code, String error) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.FALSE);
        out.put("code", code);
        out.put("error", error);
        return json(out);
    }

    private static BridgeResponse json(Map<String, Object> value) {
        return BridgeResponse.json(200, MiniJson.stringify(value));
    }
}

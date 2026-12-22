package com.deepseek.harness.platform;

import android.content.Context;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.bridge.SystemBridge;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 无障碍路由（t070）：新命名空间 /accessibility/*，同时保留旧 a11y 路径（/dump、/tap…）在
 * 3181 与 3081 上，供尚未切换的旧插件使用。会改屏幕的动作统一先过 ScreenOpsBar：
 * 用户按「停止」后 5 秒内返回 USER_ABORTED；服务未开启返回 SERVICE_OFFLINE。
 */
public final class AccessibilityRoute implements SystemBridge.Route {

    public static final String NS = "/accessibility";
    public static final String[] PREFIXES = {
            "/accessibility", "/dump", "/dump-display", "/tap", "/input", "/back", "/home", "/scroll",
            "/screenshot", "/swipe", "/hold", "/touch", "/touch-release", "/touch-status", "/gesture",
            "/selfbuild-ping"
    };

    private final Context app;

    public AccessibilityRoute(Context context) {
        this.app = context.getApplicationContext();
    }

    public BridgeResponse handle(BridgeRequest request) {
        String base = basePath(request.path);
        if (base == null) return error(404, "NOT_FOUND", "未知无障碍路由: " + request.path);
        AccessibilityService service = AccessibilityService.getInstance();
        if (service == null) {
            return error(200, "SERVICE_OFFLINE",
                    "无障碍服务未开启：请在手机系统设置 → 无障碍 →（已下载的服务）→ 开启「DeepSeek Harness 屏幕助手」");
        }
        String label = opsLabel(base);
        if (label != null && !ScreenOpsBar.begin(app, label)) {
            return error(200, "USER_ABORTED", "用户按了屏幕操作条上的「停止」，本次操作没有执行");
        }
        if (label != null) ScreenOpsBar.passThrough(app, 1500L);
        boolean ok = false;
        try {
            String raw = service.dispatch(base, request.target, request.bodyText());
            if (raw == null) raw = "{\"ok\":false,\"error\":\"empty service response\"}";
            ok = raw.indexOf("\"ok\":true") >= 0;
            return BridgeResponse.json(200, raw);
        } catch (Throwable t) {
            return error(200, "INTERNAL", "无障碍操作失败: " + t);
        } finally {
            if (label != null) ScreenOpsBar.end(app, ok);
        }
    }

    private static String basePath(String path) {
        if (path == null) return null;
        if (path.equals(NS)) return "/status";
        if (path.startsWith(NS + "/")) return path.substring(NS.length());
        for (int i = 0; i < PREFIXES.length; i++) {
            String p = PREFIXES[i];
            if (!NS.equals(p) && path.equals(p)) return p;
        }
        return null;
    }

    private static String opsLabel(String base) {
        if ("/tap".equals(base)) return "点按";
        if ("/input".equals(base)) return "输入文字";
        if ("/swipe".equals(base)) return "滑动";
        if ("/hold".equals(base)) return "按住";
        if ("/gesture".equals(base)) return "手势";
        if ("/touch".equals(base)) return "触摸屏操作";
        if ("/touch-release".equals(base)) return "松手";
        if ("/back".equals(base)) return "返回上一屏";
        if ("/home".equals(base)) return "回到桌面";
        if ("/scroll".equals(base)) return "滚动";
        return null;
    }

    private static BridgeResponse error(int status, String code, String message) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.FALSE);
        out.put("code", code);
        out.put("error", message);
        return BridgeResponse.json(status, MiniJson.stringify(out));
    }
}

package com.deepseek.harness.platform;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.provider.Settings;

import com.deepseek.harness.app.EngineSupervisor;
import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.bridge.SystemBridge;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * /overlay：悬浮球 show / hide / toggle / status，以及旧设置页用到的
 * fluid（流体云）、vscreen（悬浮屏预览）、panel（桌宠面板）动作。
 *
 * 响应形状沿用旧契约（旧工具按字段挑，不加 code 字段）：
 * {ok, running, engineUp, visible, appForeground, fluid, vscreen, debug, granted, error?}。
 * 旧契约的坑在这里全部保留语义：
 *  - show=召回露脸（服务活着也要真的把它叫出来）；
 *  - toggle 在运行中 = 关掉（不是切换面板）；
 *  - fluid/vscreen 的 on 认 JSON 布尔 / 字符串 / 数字 / query，字段必须落在边界上；
 *  - 服务没跑时 fluid/vscreen 明确报错，不写一个"看起来生效"的 pref。
 */
public final class OverlayRoute implements SystemBridge.Route {

    public static final String PREFIX = "/overlay";
    private final Context app;

    public OverlayRoute(Context context) {
        this.app = context.getApplicationContext();
    }

    public BridgeResponse handle(BridgeRequest request) {
        Map<String, Object> body = body(request);
        String action = field(body, "action", request.queryParam("action"));
        if (action == null || action.isEmpty()) action = "status";
        if ("status".equals(action)) return json(statusMap());
        if ("fluid".equals(action) || "vscreen".equals(action)) {
            return overlaySwitch(request, body, action);
        }
        if ("panel".equals(action)) {
            return panel(request, body);
        }
        if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(app)) {
            return failure("未授予悬浮窗权限，请在权限引导页/系统设置里开启");
        }
        if ("show".equals(action)) {
            OverlayService.setWanted(app, true);
            try {
                if (!OverlayService.isRunning) {
                    OverlayService.show(app);
                    OverlayService.reshowFromBridge();
                    return json(okMap("running", Boolean.TRUE, "starting", Boolean.TRUE));
                }
                Map<String, Object> out = okMap("running", Boolean.TRUE);
                out.put("revealed", Boolean.TRUE);
                out.put("reshow", reshowObject());
                return json(out);
            } catch (Throwable t) {
                return failure("启动悬浮窗失败（后台启动受限时请先回到应用）: " + t);
            }
        }
        if ("hide".equals(action)) {
            try {
                OverlayService.setWanted(app, false);
                OverlayService.hide(app);
                return json(okMap("running", Boolean.FALSE));
            } catch (Throwable t) {
                return failure("关闭悬浮窗失败: " + t);
            }
        }
        if ("toggle".equals(action)) {
            try {
                if (OverlayService.isRunning) {
                    OverlayService.setWanted(app, false);
                    OverlayService.hide(app);
                    return json(okMap("running", Boolean.FALSE));
                }
                OverlayService.setWanted(app, true);
                OverlayService.show(app);
                OverlayService.reshowFromBridge();
                return json(okMap("running", Boolean.TRUE, "starting", Boolean.TRUE));
            } catch (Throwable t) {
                return failure("切换悬浮窗失败: " + t);
            }
        }
        return failure("未知 action（show/hide/toggle/panel/fluid/vscreen/status）");
    }

    private BridgeResponse overlaySwitch(BridgeRequest request, Map<String, Object> body, String action) {
        // 服务没跑时开关没有落点：明说，别让页面显示"开了"其实什么都没发生。
        if (!OverlayService.isRunning) return failure("悬浮球没开，先打开「显示桌宠」");
        boolean on = OverlayPolicy.boolParam(body, request.queryParam("on"), "on",
                OverlayPolicy.defaultForOverlayAction(action));
        if ("fluid".equals(action)) {
            if (on && !OverlayService.replyReaderAvailable(app)) {
                return failure("流体云不可用：内置 node 未就绪（payload 尚未装好）");
            }
            boolean after = OverlayService.setFluidFromBridge(on);
            return json(switchResult(action, after));
        }
        VscreenPreviewController preview = PlatformHost.get(app).vscreenPreview();
        String error = preview.setWanted(on);
        if (error != null) return failure(error);
        return json(switchResult(action, preview.isWanted()));
    }

    private BridgeResponse panel(BridgeRequest request, Map<String, Object> body) {
        if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(app)) {
            return failure("未授予悬浮窗权限，请在权限引导页/系统设置里开启");
        }
        String sv = field(body, "show", request.queryParam("show"));
        if (sv == null || sv.isEmpty()) sv = "1";
        boolean show = !("0".equals(sv) || "false".equalsIgnoreCase(sv));
        String rf = field(body, "refresh", request.queryParam("refresh"));
        if (rf == null || rf.isEmpty()) rf = "1";
        boolean refresh = !("0".equals(rf) || "false".equalsIgnoreCase(rf));
        try {
            boolean starting = false;
            if (!OverlayService.isRunning) {
                OverlayService.setWanted(app, true);
                OverlayService.show(app);
                OverlayService.reshowFromBridge();
                starting = true;
            } else {
                OverlayService.setWanted(app, true);
            }
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            out.put("queued", Boolean.TRUE);
            out.put("show", Boolean.valueOf(show));
            if (starting) out.put("starting", Boolean.TRUE);
            try {
                Map<String, Object> serviced = MiniJson.parseObject(OverlayService.togglePanelFromBridge(show, refresh));
                if (!Boolean.TRUE.equals(serviced.get("ok"))) {
                    out = serviced;
                    if (!out.containsKey("error")) out.put("error", "桌宠面板未就绪");
                }
            } catch (Throwable bad) {
                out.put("starting", Boolean.TRUE);
            }
            return json(out);
        } catch (Throwable t) {
            return failure("打开桌宠面板失败: " + t);
        }
    }

    private Map<String, Object> statusMap() {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.TRUE);
        out.put("running", Boolean.valueOf(OverlayService.isRunning));
        out.put("engineUp", Boolean.valueOf(OverlayService.engineUp(app)));
        out.put("visible", Boolean.valueOf(OverlayService.visible));
        out.put("appForeground", Boolean.valueOf(AppForeground.is()));
        out.put("fluid", Boolean.valueOf(fluidOn()));
        out.put("vscreen", Boolean.valueOf(vscreenOn()));
        Map<String, Object> debug = new LinkedHashMap<String, Object>();
        try {
            debug.put("engineState", EngineSupervisor.get(app).state().name());
        } catch (Throwable ignored) {
            debug.put("engineState", "unknown");
        }
        debug.put("overlayVisible", Boolean.valueOf(OverlayService.visible));
        debug.put("appForeground", Boolean.valueOf(AppForeground.is()));
        debug.put("panelVisible", Boolean.valueOf(OverlayService.panelVisible()));
        debug.put("cardVisible", Boolean.valueOf(OverlayService.cardVisible()));
        debug.put("cardStreaming", Boolean.valueOf(OverlayService.cardStreaming()));
        try {
            VscreenPreviewController preview = PlatformHost.get(app).vscreenPreview();
            debug.put("vscreenPreview", Boolean.valueOf(preview.isWanted()));
            debug.put("vscreenRunning", Boolean.valueOf(preview.isVscreenRunning()));
            debug.put("vscreenDisplayId", Integer.valueOf(preview.displayId()));
            debug.put("vscreenWindow", Boolean.valueOf(preview.isWindowVisible()));
            debug.put("vscreenFullscreen", Boolean.valueOf(preview.isFullscreen()));
            debug.put("vscreenCollapsed", Boolean.valueOf(preview.isCollapsed()));
            debug.put("vscreenInteract", Boolean.valueOf(preview.isInteract()));
            debug.put("vscreenLastError", preview.lastError());
        } catch (Throwable t) {
            debug.put("vscreenLastError", String.valueOf(t));
        }
        out.put("debug", debug);
        out.put("granted", Boolean.valueOf(Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(app)));
        return out;
    }

    private boolean fluidOn() {
        if (OverlayService.isRunning) return OverlayService.fluidOn();
        return prefs().getBoolean(OverlayPolicy.PREF_FLUID, true);
    }

    private boolean vscreenOn() {
        return prefs().getBoolean(OverlayPolicy.PREF_VSCREEN, false);
    }

    private SharedPreferences prefs() {
        return app.getSharedPreferences(OverlayPolicy.PREFS, Context.MODE_PRIVATE);
    }

    private Map<String, Object> reshowObject() {
        try {
            return MiniJson.parseObject(OverlayService.reshowFromBridge());
        } catch (Throwable bad) {
            Map<String, Object> fallback = new LinkedHashMap<String, Object>();
            fallback.put("ok", Boolean.FALSE);
            fallback.put("error", "召回失败");
            return fallback;
        }
    }

    private static Map<String, Object> switchResult(String action, boolean on) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.TRUE);
        out.put("action", action);
        out.put("on", Boolean.valueOf(on));
        return out;
    }

    private static Map<String, Object> okMap(String k1, Object v1, String k2, Object v2) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.TRUE);
        out.put(k1, v1);
        if (k2 != null) out.put(k2, v2);
        return out;
    }

    private static Map<String, Object> okMap(String k1, Object v1) {
        return okMap(k1, v1, null, null);
    }

    private static Map<String, Object> body(BridgeRequest request) {
        if (request.body == null || request.body.length == 0) return null;
        String text = request.bodyText().trim();
        if (!text.startsWith("{")) return null;
        try {
            return MiniJson.parseObject(text);
        } catch (IllegalArgumentException bad) {
            return null;
        }
    }

    private static String field(Map<String, Object> body, String key, String fallback) {
        if (body != null) {
            Object v = body.get(key);
            if (v instanceof String) return (String) v;
            if (v instanceof Boolean || v instanceof Number) return String.valueOf(v);
        }
        return fallback;
    }

    private static BridgeResponse json(Map<String, Object> value) {
        return BridgeResponse.json(200, MiniJson.stringify(value));
    }

    private static BridgeResponse failure(String error) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.FALSE);
        out.put("error", error);
        return BridgeResponse.json(200, MiniJson.stringify(out));
    }
}

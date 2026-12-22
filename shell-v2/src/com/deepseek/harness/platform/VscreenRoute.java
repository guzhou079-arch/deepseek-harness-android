package com.deepseek.harness.platform;

import android.content.Context;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.bridge.SystemBridge;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 8999 路由：
 *  - /dsh/vscreen-*：旧 VsreenBridgeService 的 App 私有控制路由（预览窗开/关、收起、关闭、
 *    移动、展开、全屏、交互模式、自检），由 VscreenPreviewController 在 App 侧处理，不转发 core；
 *  - /vscreen/*：旧插件原协议透传给特权 core（8998），core 不在就尝试经 /shell 通道拉起。
 *    响应保持 core 原样（工具按字段挑，错误也认 {ok:false,error}）。
 *
 * 注意 /dsh/vscreen-preview 与 /vscreen/preview 是两条不同的路：后者是取帧，绝不能劫持。
 */
public final class VscreenRoute implements SystemBridge.Route {

    public static final String PREFIX = "/vscreen";
    public static final String[] CONTROL_PREFIXES = OverlayPolicy.VSCREEN_CONTROL_PATHS;
    private final Context app;
    private final ShellExecutor executor;

    public VscreenRoute(Context context, ShellExecutor executor) {
        this.app = context.getApplicationContext();
        this.executor = executor;
    }

    public BridgeResponse handle(BridgeRequest request) {
        String path = request.path;
        String control = OverlayPolicy.vscreenControlName(path);
        if (control != null) return handleControl(request, control);
        if (!path.startsWith(PREFIX)) return failure(404, "NOT_FOUND", "未知虚拟屏路由: " + path);
        if (!VscreenCore.coreAlive(app)) {
            boolean started = VscreenCore.ensureCore(app, executor);
            if (!started) {
                String detail = VscreenCore.lastError();
                return failure(200, "VS_CORE_UNAVAILABLE",
                        "虚拟屏核心未就绪：需要 Shizuku/root 且随包 vscreen core jar 通过校验"
                                + (detail == null || detail.isEmpty() ? "" : "（" + detail + "）"));
            }
        }
        int timeout = path.contains("/create") || path.contains("/launch") || path.contains("/see") ? 15000 : 8000;
        String raw = VscreenCore.coreGet(app, request.target, timeout);
        if (raw == null) return failure(200, "VS_CORE_ERROR", "虚拟屏核心无响应（8998）");
        return BridgeResponse.json(200, raw);
    }

    private BridgeResponse handleControl(BridgeRequest request, String name) {
        VscreenPreviewController preview = PlatformHost.get(app).vscreenPreview();
        if ("preview".equals(name)) {
            String onRaw = request.queryParam("on");
            if (onRaw == null) {
                Map<String, Object> out = new LinkedHashMap<String, Object>();
                out.put("ok", Boolean.TRUE);
                out.put("preview", Boolean.valueOf(preview.isWanted()));
                return json(out);
            }
            Boolean parsed = OverlayPolicy.onFlag(onRaw);
            // 旧实现只认 on=1；其它值（包括 0、空）都是关。true/false 也认，兼容更宽。
            boolean on = parsed != null && parsed.booleanValue();
            String error = preview.setWanted(on);
            if (error != null) return controlFailure(error);
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            out.put("preview", Boolean.valueOf(preview.isWanted()));
            return json(out);
        }
        if ("collapse".equals(name)) {
            preview.collapseToSide();
            return controlOk();
        }
        if ("close".equals(name)) {
            preview.closeWindowOnly();
            return controlOk();
        }
        if ("move".equals(name)) {
            int dx = OverlayPolicy.parseInt(request.queryParam("dx"), 0);
            int dy = OverlayPolicy.parseInt(request.queryParam("dy"), 0);
            preview.moveBy(dx, dy);
            return controlOk();
        }
        if ("expand".equals(name)) {
            preview.expandFromSide();
            return controlOk();
        }
        if ("fullscreen".equals(name)) {
            Boolean parsed = OverlayPolicy.onFlag(request.queryParam("on"));
            boolean on = parsed != null && parsed.booleanValue();
            preview.setFullscreen(on);
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            out.put("fullscreen", Boolean.valueOf(on));
            return json(out);
        }
        if ("mode".equals(name)) {
            Boolean parsed = OverlayPolicy.onFlag(request.queryParam("interact"));
            boolean on = parsed != null && parsed.booleanValue();
            preview.setInteract(on);
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            out.put("interact", Boolean.valueOf(on));
            return json(out);
        }
        if ("simtap".equals(name)) {
            int x = OverlayPolicy.parseInt(request.queryParam("x"), -1);
            int y = OverlayPolicy.parseInt(request.queryParam("y"), -1);
            Map<String, Object> out = preview.simtap(x, y);
            if (!out.containsKey("ok")) out.put("ok", Boolean.FALSE);
            return json(out);
        }
        if ("snapshot".equals(name)) {
            boolean wantCard = "card".equals(request.queryParam("mode"));
            boolean keepOpen = "1".equals(request.queryParam("keep"));
            Map<String, Object> out = preview.snapshot(wantCard, keepOpen);
            if (!out.containsKey("ok")) out.put("ok", Boolean.FALSE);
            return json(out);
        }
        return controlFailure("未知虚拟屏控制路由: " + request.path);
    }

    private static BridgeResponse controlOk() {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.TRUE);
        return json(out);
    }

    private static BridgeResponse controlFailure(String error) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.FALSE);
        out.put("error", error);
        return json(out);
    }

    private static BridgeResponse json(Map<String, Object> value) {
        return BridgeResponse.json(200, MiniJson.stringify(value));
    }

    private static BridgeResponse failure(int status, String code, String error) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.FALSE);
        out.put("code", code);
        out.put("error", error);
        return BridgeResponse.json(status, MiniJson.stringify(out));
    }
}

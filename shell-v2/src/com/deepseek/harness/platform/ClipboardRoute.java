package com.deepseek.harness.platform;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.os.Build;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.bridge.SystemBridge;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * /clipboard：读写系统剪贴板。响应保持旧形状 {ok, content?, error?}（旧工具把返回原样交给
 * additionalProperties:false 的输出校验，不能加 code 字段）。
 *
 * 行为变更：Android 10+ 后台读剪贴板受限，新壳不再返回空内容冒充成功，而是明确报错
 * （语义 = FOREGROUND_REQUIRED），让调用方提示用户切回前台。
 */
public final class ClipboardRoute implements SystemBridge.Route {

    public static final String PREFIX = "/clipboard";
    private final Context app;

    public ClipboardRoute(Context context) {
        this.app = context.getApplicationContext();
    }

    public BridgeResponse handle(BridgeRequest request) {
        Map<String, Object> body = body(request);
        String action = field(body, "action", request.queryParam("action"));
        if (action == null || action.isEmpty()) action = "read";
        if ("write".equals(action)) {
            if (!"POST".equals(request.method)) {
                return failure("写剪贴板必须用 POST（GET 只用于读取）");
            }
            String content = field(body, "content", request.queryParam("content"));
            if (content == null || content.isEmpty()) return failure("缺少 content 参数");
            try {
                ClipboardManager cm = (ClipboardManager) app.getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm == null) return failure("剪贴板服务不可用");
                cm.setPrimaryClip(ClipData.newPlainText("dsh", content));
                return ok();
            } catch (Throwable t) {
                return failure("写入剪贴板失败: " + t);
            }
        }
        if (Build.VERSION.SDK_INT >= 29 && !AppForeground.is()) {
            return failure("Android 10+ 后台不能读剪贴板（FOREGROUND_REQUIRED）：请把 DeepSeek Harness 切到前台后再试");
        }
        try {
            ClipboardManager cm = (ClipboardManager) app.getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm == null || !cm.hasPrimaryClip() || cm.getPrimaryClip() == null
                    || cm.getPrimaryClip().getItemCount() == 0) {
                return ok();
            }
            CharSequence cs = cm.getPrimaryClip().getItemAt(0).coerceToText(app);
            Map<String, Object> out = okMap();
            out.put("content", cs == null ? "" : cs.toString());
            return BridgeResponse.json(200, MiniJson.stringify(out));
        } catch (Throwable t) {
            return failure("读取剪贴板失败: " + t);
        }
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

    private static Map<String, Object> okMap() {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.TRUE);
        return out;
    }

    private static BridgeResponse ok() {
        return BridgeResponse.json(200, MiniJson.stringify(okMap()));
    }

    private static BridgeResponse failure(String error) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.FALSE);
        out.put("error", error);
        return BridgeResponse.json(200, MiniJson.stringify(out));
    }
}

package com.deepseek.harness.platform;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.bridge.SystemBridge;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * NFC 路由（纯逻辑）。新命名空间 /nfc/*，旧路径 /nfc-* 作为过渡别名指向同一实现。
 * 读卡动作本身在 NfcController（Activity reader mode）里；这里只做 arm TTL、状态与数据读取。
 */
public final class NfcRoute implements SystemBridge.Route {

    /** Android 侧：NfcAdapter 硬件/开关状态与 reader mode 开关。 */
    public interface Backend {
        /** 至少含 hardware / enabled / readerActive / appForeground 四个布尔。 */
        Map<String, Object> baseStatus();

        /** 开/关 reader mode；硬件不存在返回 false。 */
        boolean setArm(boolean on);
    }

    public static final String[] PREFIXES = {
            "/nfc", "/nfc-status", "/nfc-arm", "/nfc-last", "/nfc-history", "/nfc-clear"
    };

    private final NfcState state;
    private final Backend backend;

    public NfcRoute(NfcState state, Backend backend) {
        this.state = state;
        this.backend = backend;
    }

    public BridgeResponse handle(BridgeRequest request) {
        String path = request.path;
        if (path.startsWith("/nfc/")) path = "/nfc-" + path.substring("/nfc/".length());
        long now = System.currentTimeMillis();
        if ("/nfc-status".equals(path)) return json(status(now));
        if ("/nfc-arm".equals(path)) return arm(request, now);
        if ("/nfc-last".equals(path)) return last(request);
        if ("/nfc-history".equals(path)) return history();
        if ("/nfc-clear".equals(path)) return json(state.clear());
        return bridgeError(404, "NOT_FOUND", "未知 NFC 路由: " + request.path);
    }

    private Map<String, Object> status(long now) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.TRUE);
        Map<String, Object> base = backend == null ? null : backend.baseStatus();
        boolean hw = baseBool(base, "hardware", false);
        boolean enabled = baseBool(base, "enabled", false);
        boolean readerActive = baseBool(base, "readerActive", false);
        boolean foreground = baseBool(base, "appForeground", true);
        out.put("hardware", Boolean.valueOf(hw));
        out.put("enabled", Boolean.valueOf(enabled));
        out.put("armed", Boolean.valueOf(state.isArmed(now)));
        out.put("armedLeftSec", Long.valueOf(state.armedLeftSec(now)));
        out.put("readerActive", Boolean.valueOf(readerActive));
        out.put("appForeground", Boolean.valueOf(foreground));
        out.put("count", Long.valueOf(state.currentSeq()));
        out.put("lastIdHex", state.lastIdHex());
        out.put("lastAt", Long.valueOf(state.lastAt()));
        out.put("hint", hint(hw, enabled, state.isArmed(now), readerActive, foreground));
        return out;
    }

    private BridgeResponse arm(BridgeRequest request, long now) {
        Map<String, Object> body = body(request);
        boolean on = true;
        String raw = body == null ? null : field(body, "armed");
        if (raw == null) raw = field(body, "on");
        if (raw == null) raw = request.queryParam("on");
        if (raw == null) raw = request.queryParam("armed");
        if (raw != null) on = !("0".equals(raw) || "false".equalsIgnoreCase(raw));
        Map<String, Object> base = backend == null ? null : backend.baseStatus();
        boolean hw = baseBool(base, "hardware", false);
        if (on && !hw) {
            Map<String, Object> out = err("NO_NFC", "本机没有 NFC 硬件，读不了标签");
            out.put("hardware", Boolean.FALSE);
            return json(out);
        }
        boolean armed;
        if (on) {
            armed = state.arm(now);
            if (backend != null) backend.setArm(true);
        } else {
            state.disarm();
            armed = false;
            if (backend != null) backend.setArm(false);
        }
        Map<String, Object> out = status(now);
        out.put("armed", Boolean.valueOf(armed));
        return json(out);
    }

    private BridgeResponse last(BridgeRequest request) {
        String raw = request.queryParam("sinceSeq");
        if (raw == null) raw = request.queryParam("since");
        long since = -1L;
        if (raw != null && raw.trim().length() > 0) {
            try {
                since = Long.parseLong(raw.trim());
            } catch (NumberFormatException ignored) {
                since = -1L;
            }
        }
        return json(state.lastPage(since));
    }

    private BridgeResponse history() {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.TRUE);
        out.put("count", Long.valueOf(state.currentSeq()));
        out.put("items", state.history());
        return json(out);
    }

    private static String hint(boolean hardware, boolean enabled, boolean armed, boolean active, boolean foreground) {
        if (!hardware) return "本机没有 NFC 硬件，读不了标签。";
        if (!enabled) return "系统 NFC 开关是关的：请用户下拉通知栏打开 NFC。";
        if (!armed) return "未待命：先调 android_nfc_arm 开启待命（10 分钟内有效），再让用户贴卡。";
        if (!foreground) return "已待命，但 App 不在前台，reader mode 未激活：请用户切回 DeepSeek Harness 界面后再贴卡。";
        if (!active) return "已待命但 reader mode 尚未生效：让用户切走再切回 App（触发 onResume）后重试。";
        return "reader mode 已激活，请用户把标签贴到手机背面（NFC 天线一般在机身上部），保持 1~2 秒。";
    }

    private static boolean baseBool(Map<String, Object> base, String key, boolean fallback) {
        if (base == null) return fallback;
        Object v = base.get(key);
        if (v instanceof Boolean) return ((Boolean) v).booleanValue();
        return fallback;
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

    private static String field(Map<String, Object> body, String key) {
        if (body == null) return null;
        Object v = body.get(key);
        if (v instanceof String) return (String) v;
        if (v instanceof Boolean || v instanceof Number) return String.valueOf(v);
        return null;
    }

    private static Map<String, Object> err(String code, String error) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.FALSE);
        out.put("code", code);
        out.put("error", error);
        return out;
    }

    private static BridgeResponse json(Map<String, Object> value) {
        return BridgeResponse.json(200, MiniJson.stringify(value));
    }

    private static BridgeResponse bridgeError(int status, String code, String error) {
        return BridgeResponse.json(status, MiniJson.stringify(err(code, error)));
    }
}

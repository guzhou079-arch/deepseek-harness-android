package com.deepseek.harness.platform;

import android.content.Context;
import android.media.AudioManager;
import android.os.Build;
import android.provider.Settings;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.bridge.SystemBridge;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * /setting：系统设置白名单写入（Settings.System）与音量（AudioManager）。
 * 旧契约：key/value；volume_* 走 AudioManager（不需 WRITE_SETTINGS），其余要 WRITE_SETTINGS。
 * 响应保持旧形状 {ok, error?} / {ok, stream, level, max}（旧工具原样校验，不能加 code）。
 */
public final class SettingRoute implements SystemBridge.Route {

    public static final String PREFIX = "/setting";
    private final Context app;

    public SettingRoute(Context context) {
        this.app = context.getApplicationContext();
    }

    public BridgeResponse handle(BridgeRequest request) {
        if (!"POST".equals(request.method)) {
            return failure("修改设置必须用 POST", null);
        }
        Map<String, Object> body = body(request);
        String key = field(body, "key", request.queryParam("key"));
        String value = field(body, "value", request.queryParam("value"));
        if (key == null || key.isEmpty()) return failure("缺少 key 参数", null);
        if (key.startsWith("volume_")) return volume(key, value == null ? "" : value);
        if (!SettingKeyPolicy.isGeneralKey(key)) {
            return failure("不支持的设置项: " + key + "（仅允许修改 " + SettingKeyPolicy.allowedLabel() + "）", null);
        }
        if (Build.VERSION.SDK_INT < 23 || !Settings.System.canWrite(app)) {
            return failure("未授予「修改系统设置」权限（WRITE_SETTINGS），无法修改", null);
        }
        try {
            boolean ok;
            if (isNumeric(value)) {
                ok = Settings.System.putInt(app.getContentResolver(), key, Integer.parseInt(value.trim()));
            } else {
                ok = Settings.System.putString(app.getContentResolver(), key, value);
            }
            return ok ? okOnly() : failure("写入失败（key 可能不存在或不允许修改）", null);
        } catch (Throwable t) {
            return failure("写入系统设置失败: " + t, null);
        }
    }

    private BridgeResponse volume(String key, String value) {
        try {
            AudioManager am = (AudioManager) app.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return failure("音频服务不可用", null);
            int stream;
            if ("volume_music".equals(key)) stream = AudioManager.STREAM_MUSIC;
            else if ("volume_ring".equals(key)) stream = AudioManager.STREAM_RING;
            else if ("volume_alarm".equals(key)) stream = AudioManager.STREAM_ALARM;
            else if ("volume_notification".equals(key)) stream = AudioManager.STREAM_NOTIFICATION;
            else if ("volume_system".equals(key)) stream = AudioManager.STREAM_SYSTEM;
            else if ("volume_voice_call".equals(key)) stream = AudioManager.STREAM_VOICE_CALL;
            else return failure("不支持的音量类型: " + key, null);
            int max = am.getStreamMaxVolume(stream);
            int val;
            if (value.endsWith("%")) {
                val = (int) Math.round(max * Integer.parseInt(value.replace("%", "").trim()) / 100.0);
            } else {
                val = Integer.parseInt(value.trim());
            }
            if (val < 0) val = 0;
            if (val > max) val = max;
            am.setStreamVolume(stream, val, 0);
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            out.put("stream", key);
            out.put("level", Long.valueOf(val));
            out.put("max", Long.valueOf(max));
            return BridgeResponse.json(200, MiniJson.stringify(out));
        } catch (Throwable t) {
            return failure("音量设置失败: " + t, null);
        }
    }

    private static boolean isNumeric(String s) {
        if (s == null || s.isEmpty()) return false;
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch < '0' || ch > '9') return false;
        }
        return true;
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
            if (v instanceof Number || v instanceof Boolean) return String.valueOf(v);
        }
        return fallback;
    }

    private static BridgeResponse okOnly() {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.TRUE);
        return BridgeResponse.json(200, MiniJson.stringify(out));
    }

    private static BridgeResponse failure(String error, String unused) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.FALSE);
        out.put("error", error);
        return BridgeResponse.json(200, MiniJson.stringify(out));
    }
}

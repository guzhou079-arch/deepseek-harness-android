package com.deepseek.harness.platform;

import android.app.AppOpsManager;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Process;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.bridge.SystemBridge;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * /usage：应用使用时长（UsageStatsManager）。需要「使用情况访问」权限；
 * 响应保持旧形状 {ok, days, apps:[{pkg,name,ms,min}]} 或 {ok:false,error}（旧工具原样校验）。
 */
public final class UsageRoute implements SystemBridge.Route {

    public static final String PREFIX = "/usage";
    private static final long DAY_MS = 24L * 3600 * 1000;
    private final Context app;

    public UsageRoute(Context context) {
        this.app = context.getApplicationContext();
    }

    public BridgeResponse handle(BridgeRequest request) {
        if (!"/usage".equals(request.path)) return failure("未知 usage 路径: " + request.path);
        Map<String, Object> body = body(request);
        int days = 1;
        String raw = field(body, "days", request.queryParam("days"));
        if (raw != null && raw.length() > 0) {
            try {
                days = Integer.parseInt(raw.trim());
            } catch (NumberFormatException ignored) {
                days = 1;
            }
        }
        if (days < 1) days = 1;
        if (days > 30) days = 30;
        if (!permissionGranted()) {
            return failure("未授予「使用情况访问」权限（UsageStats），请先在系统设置-使用情况访问里开启");
        }
        try {
            UsageStatsManager usm = (UsageStatsManager) app.getSystemService(Context.USAGE_STATS_SERVICE);
            if (usm == null) return failure("UsageStats 服务不可用");
            long end = System.currentTimeMillis();
            long start = end - (long) days * DAY_MS;
            List<UsageStats> list = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, start, end);
            Map<String, Long> total = new HashMap<String, Long>();
            if (list != null) {
                for (int i = 0; i < list.size(); i++) {
                    UsageStats s = list.get(i);
                    if (s == null) continue;
                    String pkg = s.getPackageName();
                    Long cur = total.get(pkg);
                    total.put(pkg, Long.valueOf((cur == null ? 0L : cur.longValue()) + s.getTotalTimeInForeground()));
                }
            }
            List<Map.Entry<String, Long>> entries = new ArrayList<Map.Entry<String, Long>>(total.entrySet());
            Collections.sort(entries, new Comparator<Map.Entry<String, Long>>() {
                public int compare(Map.Entry<String, Long> a, Map.Entry<String, Long> b) {
                    return Long.compare(b.getValue().longValue(), a.getValue().longValue());
                }
            });
            PackageManager pm = app.getPackageManager();
            List<Object> apps = new ArrayList<Object>();
            for (int i = 0; i < entries.size(); i++) {
                Map.Entry<String, Long> e = entries.get(i);
                long ms = e.getValue().longValue();
                if (ms < 1000L) continue;
                String label = e.getKey();
                try {
                    ApplicationInfo ai = pm.getApplicationInfo(e.getKey(), 0);
                    label = pm.getApplicationLabel(ai).toString();
                } catch (Throwable ignored) {
                }
                Map<String, Object> row = new LinkedHashMap<String, Object>();
                row.put("pkg", e.getKey());
                row.put("name", label);
                row.put("ms", Long.valueOf(ms));
                row.put("min", Long.valueOf(ms / 60000L));
                apps.add(row);
            }
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            out.put("days", Long.valueOf(days));
            out.put("apps", apps);
            return BridgeResponse.json(200, MiniJson.stringify(out));
        } catch (Throwable t) {
            return failure("查询使用时长失败: " + t);
        }
    }

    private boolean permissionGranted() {
        try {
            AppOpsManager ops = (AppOpsManager) app.getSystemService(Context.APP_OPS_SERVICE);
            if (ops == null) return false;
            int mode = ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(), app.getPackageName());
            return mode == AppOpsManager.MODE_ALLOWED;
        } catch (Throwable ignored) {
            return false;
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
            if (v instanceof Number || v instanceof Boolean) return String.valueOf(v);
        }
        return fallback;
    }

    private static BridgeResponse failure(String error) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.FALSE);
        out.put("error", error);
        return BridgeResponse.json(200, MiniJson.stringify(out));
    }
}

package com.deepseek.harness.platform;

import android.content.Context;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.bridge.SystemBridge;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * /schedule 路由（t070）：创建 / 列表 / 取消，含与 dsh-life 的 life.db 合并。
 * 接口形状与旧壳一致（旧 dsh-tool-shizuku 会按字段挑，不要求逐字段相同）：
 *   POST /schedule            {text, when, repeat?, intervalMin?, lifeTaskId?, lifeRunAt?}
 *   POST|GET /schedule/list   → {ok, items[], history[]}
 *   POST /schedule/cancel     {source: app|life, taskId}
 */
public final class ScheduleRoute implements SystemBridge.Route {

    public static final String PREFIX = "/schedule";
    private static final String CREATE_HINT =
            "到点会自动拉起引擎执行任务（无需操作），完成后推送通知；重复任务到点后自动安排下一次；若 App 被杀，闹钟仍会触发并自动启动";
    private static final String CANCEL_HINT = "已阻止后续触发；已被调度器接收的执行不会被终止";

    private final Context app;

    public ScheduleRoute(Context context) {
        this.app = context.getApplicationContext();
    }

    public BridgeResponse handle(BridgeRequest request) {
        String path = request.path;
        Map<String, Object> body = body(request);
        if ("/schedule/list".equals(path)) return list();
        if ("/schedule/cancel".equals(path)) {
            if (!"POST".equals(request.method)) {
                return failure(405, "METHOD_NOT_ALLOWED", "取消定时任务必须用 POST");
            }
            return cancel(request, body);
        }
        if ("/schedule".equals(path)) {
            if (!"POST".equals(request.method)) {
                return failure(405, "METHOD_NOT_ALLOWED", "创建定时任务必须用 POST");
            }
            return create(request, body);
        }
        return failure(404, "NOT_FOUND", "未知定时任务路径: " + path);
    }

    // ---- 创建 ----

    private BridgeResponse create(BridgeRequest request, Map<String, Object> body) {
        if (body == null) return failure(400, "INVALID", "请求体不是合法 JSON");
        try {
            String text = field(body, request, "text", "");
            if (text.isEmpty()) return failure(200, "INVALID", "缺少 text 参数");
            String repeat = field(body, request, "repeat", "");
            if (repeat.isEmpty()) repeat = "once";
            if (!"once".equals(repeat) && !"daily".equals(repeat) && !"interval".equals(repeat)) {
                return failure(200, "INVALID", "repeat 仅支持 once/daily/interval");
            }
            int intervalMin = intField(body, request, "intervalMin", 0);
            if ("interval".equals(repeat) && intervalMin <= 0) {
                return failure(200, "INVALID", "interval 模式需要 intervalMin（分钟）参数");
            }
            String when = field(body, request, "when", "");
            if (when.isEmpty()) {
                if ("interval".equals(repeat)) when = "60";
                else return failure(200, "INVALID", "缺少 when 参数（ISO 时间或相对秒数）");
            }
            long now = System.currentTimeMillis();
            ScheduleTime.Parsed parsed;
            try {
                parsed = ScheduleTime.parse(when, now);
            } catch (IllegalArgumentException bad) {
                return failure(200, "INVALID", bad.getMessage());
            }
            String lifeTaskId = field(body, request, "lifeTaskId", "");
            long lifeRunAt = longField(body, request, "lifeRunAt", -1L);
            long triggerAt = parsed.triggerAt;
            if (!lifeTaskId.isEmpty()) {
                if (!"once".equals(repeat)) {
                    return failure(200, "INVALID", "生活助理唤醒仅支持 once");
                }
                if (lifeRunAt > 0) triggerAt = lifeRunAt;
            }
            if (triggerAt <= now) {
                if ("interval".equals(repeat)) triggerAt = now + 60_000L;
                else return failure(200, "INVALID", "触发时间已过，请设置未来的时间");
            }
            String taskId = "task-" + UUID.randomUUID().toString();
            ScheduledStore.Task record = new ScheduledStore.Task(taskId, triggerAt, repeat, intervalMin, text);
            if ("daily".equals(repeat) && parsed.hasDailyTime()) {
                record = record.withDailyTime(parsed.dailyHour, parsed.dailyMinute, parsed.dailySecond, 0);
            }
            if (!lifeTaskId.isEmpty()) record = record.withLifeTask(lifeTaskId);

            String warning = null;
            synchronized (ScheduledStore.LOCK) {
                ScheduledStore store = new ScheduledStore(app.getFilesDir());
                if (!lifeTaskId.isEmpty()) {
                    if (!LifeDb.lifeEnabled(app, lifeTaskId)) {
                        throw new IllegalArgumentException("生活助理任务已禁用或不存在");
                    }
                    List<ScheduledStore.Task> old = store.list();
                    for (int i = 0; i < old.size(); i++) {
                        if (lifeTaskId.equals(old.get(i).lifeTaskId)) ScheduleAlarms.cancel(app, old.get(i).id);
                    }
                }
                store.put(record);
                try {
                    warning = ScheduleAlarms.register(app, record);
                } catch (RuntimeException e) {
                    store.cancel(taskId);
                    throw e;
                }
            }
            ScheduleLog.log(app, "任务已设置 taskId=" + taskId + " text=" + text);
            String repStr = "daily".equals(repeat) ? "每天"
                    : ("interval".equals(repeat) ? "每" + intervalMin + "分钟" : "一次性");
            String hint = warning == null ? CREATE_HINT : CREATE_HINT + "；注意：" + warning;
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            out.put("taskId", taskId);
            out.put("triggerAt", Long.valueOf(triggerAt));
            out.put("at", ScheduleTime.describeDelay(triggerAt, now));
            out.put("repeat", repStr);
            out.put("hint", hint);
            return json(out);
        } catch (Throwable t) {
            return failure(200, "INVALID", t.getMessage() == null ? String.valueOf(t) : t.getMessage());
        }
    }

    // ---- 列表 ----

    private BridgeResponse list() {
        try {
            List<Object> items = new ArrayList<Object>();
            Map<String, List<String>> wakeIds = new LinkedHashMap<String, List<String>>();
            ScheduledStore store = new ScheduledStore(app.getFilesDir());
            List<ScheduledStore.Task> tasks = store.list();
            long now = System.currentTimeMillis();
            for (int i = 0; i < tasks.size(); i++) {
                ScheduledStore.Task t = tasks.get(i);
                if (!t.lifeTaskId.isEmpty()) {
                    List<String> ids = wakeIds.get(t.lifeTaskId);
                    if (ids == null) {
                        ids = new ArrayList<String>();
                        wakeIds.put(t.lifeTaskId, ids);
                    }
                    ids.add(t.id);
                    continue;
                }
                Map<String, Object> row = new LinkedHashMap<String, Object>();
                row.put("source", "app");
                row.put("id", t.id);
                row.put("name", t.text);
                row.put("repeat", t.repeat);
                row.put("intervalMin", Long.valueOf(t.intervalMin));
                row.put("next_run_at", Long.valueOf(t.triggerAt));
                row.put("enabled", Boolean.TRUE);
                row.put("last_status", t.triggerAt <= now ? "待核对执行记录" : "等待触发");
                items.add(row);
            }
            LifeDb.Read life = LifeDb.read(app);
            for (int i = 0; i < life.rows.size(); i++) {
                Map<String, Object> row = life.rows.get(i);
                Object id = row.get("id");
                List<String> ids = wakeIds.remove(id == null ? "" : String.valueOf(id));
                row.put("wakeTaskIds", ids == null ? new ArrayList<Object>() : new ArrayList<Object>(ids));
                items.add(row);
            }
            for (Map.Entry<String, List<String>> e : wakeIds.entrySet()) {
                Map<String, Object> row = new LinkedHashMap<String, Object>();
                row.put("source", "app");
                row.put("id", e.getValue().get(0));
                row.put("name", "生活助理唤醒: " + e.getKey());
                row.put("enabled", Boolean.TRUE);
                row.put("last_status", "生活助理记录不可用");
                row.put("lifeTaskId", e.getKey());
                items.add(row);
            }
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            out.put("items", items);
            out.put("history", new ArrayList<Object>(ScheduleLog.history(app, 50)));
            if (life.error != null) out.put("lifeError", life.error);
            return json(out);
        } catch (Throwable t) {
            return failure(200, "INTERNAL", "列出定时任务失败: " + t);
        }
    }

    // ---- 取消 ----

    private BridgeResponse cancel(BridgeRequest request, Map<String, Object> body) {
        if (body == null) return failure(400, "INVALID", "请求体不是合法 JSON");
        String source = field(body, request, "source", "app");
        String taskId = field(body, request, "taskId", "");
        if (taskId.isEmpty()) taskId = field(body, request, "id", "");
        if (taskId.isEmpty()) return failure(200, "INVALID", "缺少有效 taskId");
        try {
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            synchronized (ScheduledStore.LOCK) {
                if ("app".equals(source)) {
                    String warning = ScheduleAlarms.cancel(app, taskId);
                    ScheduleLog.log(app, "任务已取消 taskId=" + taskId);
                    out.put("ok", Boolean.TRUE);
                    if (warning != null) out.put("warning", warning);
                } else if ("life".equals(source)) {
                    int count = LifeDb.disable(taskId);
                    out.put("ok", Boolean.valueOf(count > 0));
                    if (count == 0) {
                        out.put("error", "任务不存在");
                    } else {
                        int removed = 0;
                        String warning = null;
                        ScheduledStore store = new ScheduledStore(app.getFilesDir());
                        List<ScheduledStore.Task> tasks = store.list();
                        for (int i = 0; i < tasks.size(); i++) {
                            ScheduledStore.Task t = tasks.get(i);
                            if (!taskId.equals(t.lifeTaskId)) continue;
                            try {
                                String w = ScheduleAlarms.cancel(app, t.id);
                                if (w != null) warning = w;
                                removed++;
                            } catch (Exception e) {
                                warning = "生活助理已禁用，唤醒闹钟清理延后: " + e;
                            }
                        }
                        out.put("wakeCancelled", Long.valueOf(removed));
                        if (warning != null) out.put("warning", warning);
                        ScheduleLog.log(app, "生活助理任务已禁用 lifeTaskId=" + taskId);
                    }
                } else {
                    return failure(200, "INVALID", "source 仅支持 app/life");
                }
            }
            out.put("taskId", taskId);
            out.put("source", source);
            out.put("hint", CANCEL_HINT);
            return json(out);
        } catch (Throwable t) {
            return failure(200, "INVALID", t.getMessage() == null ? String.valueOf(t) : t.getMessage());
        }
    }

    // ---- 解析 ----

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

    private static String field(Map<String, Object> body, BridgeRequest request, String key, String fallback) {
        if (body != null) {
            Object v = body.get(key);
            if (v instanceof String) return (String) v;
            if (v instanceof Number || v instanceof Boolean) return String.valueOf(v);
        }
        String q = request.queryParam(key);
        return q == null ? fallback : q;
    }

    private static int intField(Map<String, Object> body, BridgeRequest request, String key, int fallback) {
        String raw = field(body, request, key, "");
        if (raw.isEmpty()) return fallback;
        try {
            return Integer.parseInt(raw.trim());
        } catch (NumberFormatException bad) {
            return fallback;
        }
    }

    private static long longField(Map<String, Object> body, BridgeRequest request, String key, long fallback) {
        if (body == null) return fallback;
        Object v = body.get(key);
        if (v instanceof Long) return ((Long) v).longValue();
        if (v instanceof Double) return (long) ((Double) v).doubleValue();
        if (v instanceof String) {
            try {
                return Long.parseLong(((String) v).trim());
            } catch (NumberFormatException ignored) {
                return fallback;
            }
        }
        if (v == null) {
            String q = request.queryParam(key);
            if (q != null) {
                try {
                    return Long.parseLong(q.trim());
                } catch (NumberFormatException ignored) {
                    return fallback;
                }
            }
        }
        return fallback;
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

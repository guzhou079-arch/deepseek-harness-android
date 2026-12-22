package com.deepseek.harness.platform;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import com.deepseek.harness.app.CoreService;

/**
 * 定时任务闹钟接收（t070）：认领本次到期、推进/移除任务、通知用户、确保引擎在跑并提交任务。
 * 旧壳 AlarmReceiver 的 claim 防重/重复登记逻辑保留；引擎启动与就绪判据改走新壳统一实现。
 */
public final class AlarmReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(final Context ctx, Intent intent) {
        if (intent == null) return;
        final String id = intent.getStringExtra("taskId");
        if (id == null || id.isEmpty()) return;
        final long deliveryAt = intent.getLongExtra("triggerAt", 0L);
        final Context app = ctx.getApplicationContext();
        final String[] textHolder = {intent.getStringExtra("task")};
        final boolean[] isLife = {false};
        try {
            synchronized (ScheduledStore.LOCK) {
                ScheduledStore store = new ScheduledStore(app.getFilesDir());
                ScheduledStore.Task current = store.claim(id, deliveryAt, System.currentTimeMillis());
                if (current == null) {
                    ScheduleLog.log(app, "忽略取消/重复/过期或提前投递 taskId=" + id);
                    return;
                }
                if (current.text != null && !current.text.isEmpty()) textHolder[0] = current.text;
                isLife[0] = current.lifeTaskId != null && !current.lifeTaskId.isEmpty();
                ScheduledStore.Task next = store.get(id);
                if (next != null) {
                    try {
                        ScheduleAlarms.register(app, next);
                    } catch (RuntimeException e) {
                        ScheduleLog.log(app, "下次闹钟登记失败 taskId=" + id + ": " + e);
                    }
                }
                ScheduleLog.log(app, "闹钟触发 taskId=" + id + " occurrence=" + current.triggerAt
                        + " task=" + textHolder[0]);
            }
        } catch (Throwable t) {
            ScheduleLog.log(app, "闹钟处理失败 taskId=" + id + ": " + t);
            return;
        }
        final String text = textHolder[0] == null || textHolder[0].isEmpty() ? "定时任务时间到了" : textHolder[0];
        if (isLife[0]) {
            final PendingResult pending = goAsync();
            new Thread(new Runnable() {
                public void run() {
                    try {
                        // 生活助理唤醒只保活并跑本地 cron tick，不产生 AI 提示
                        CoreService.ensureRunning(app, "life-alarm-tick");
                        LifeDb.tickLocal(app);
                    } catch (Throwable t) {
                        ScheduleLog.log(app, "生活助理唤醒失败: " + t);
                    } finally {
                        try { pending.finish(); } catch (Throwable ignored) {}
                    }
                }
            }, "life-alarm-tick").start();
            return;
        }
        try {
            new AndroidNotifySender(app).send("⏰ 定时任务", text, "app");
        } catch (Throwable ignored) {
        }
        try {
            CoreService.ensureRunning(app, "schedule-alarm");
            ScheduleRunner.execute(app, text);
        } catch (Throwable t) {
            ScheduleLog.log(app, "定时任务启动失败: " + t);
        }
    }
}

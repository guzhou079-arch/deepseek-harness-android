package com.deepseek.harness.schedule;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import com.deepseek.harness.app.CoreService;
import com.deepseek.harness.diag.FaultRecorder;

/**
 * 闹钟/开机唤醒的新入口。旧壳 ScheduleExecutor 自己复制了一份 startEngine
 * （env 少 APP_*、健康判据还是旧 401 文案），新壳统一改调 CoreService.ensureRunning()。
 * 具体的「到点什么任务」存储/通知仍归 ScheduleService；本类只保证引擎被拉起。
 *
 * 导出面已收窄：Manifest 里 receiver exported=false，intent-filter 只留系统 BOOT_COMPLETED；
 * 自定义 WAKE_TASK 只能由本应用显式调用，外部 App 不能靠它拉起引擎。
 */
public final class WakeReceiver extends BroadcastReceiver {

    public static final String ACTION_WAKE_TASK = "com.deepseek.harness.action.WAKE_TASK";

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String action = intent == null ? null : intent.getAction();
        String reason = "wake:" + (action == null ? "?" : action);
        try {
            if (Intent.ACTION_BOOT_COMPLETED.equals(action)) {
                // 设备重启后 AlarmManager 里的闹钟全丢：按登记表重新登记未取消的任务（t070）
                int n = com.deepseek.harness.platform.ScheduleAlarms.rescheduleAll(ctx);
                com.deepseek.harness.platform.ScheduleLog.log(ctx, "开机重新登记定时任务 " + n + " 条");
            }
            CoreService.ensureRunning(ctx.getApplicationContext(), reason);
            FaultRecorder.logEvent(ctx, "WAKE", reason);
        } catch (Throwable t) {
            // Android 15 对 BOOT_COMPLETED 后启动前台服务有限制，失败要留痕，不静默
            FaultRecorder.logEvent(ctx, "WAKE", "ensureRunning failed: " + t);
        }
    }
}

package com.deepseek.harness.platform;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;

import com.deepseek.harness.web.ShellActivity;

import java.io.IOException;
import java.util.List;

/**
 * 定时任务的 AlarmManager 登记（t070）。旧壳的逻辑保留：精确闹钟优先，
 * 无 SCHEDULE_EXACT_ALARM 时退化为不精确（setAndAllowWhileIdle），并明确返回 warning。
 *
 * PendingIntent 身份 = 唯一 data URI（dsh-schedule://task/&lt;id&gt;）+ requestCode(id.hashCode)，
 * 不同任务不会互相覆盖；取消用 FLAG_NO_CREATE 查找已有槽位。
 */
public final class ScheduleAlarms {

    private ScheduleAlarms() {}

    static Intent intent(Context ctx, ScheduledStore.Task t) {
        Intent i = new Intent(ctx, AlarmReceiver.class);
        i.setData(Uri.parse("dsh-schedule://task/" + Uri.encode(t.id)));
        i.putExtra("taskId", t.id);
        i.putExtra("task", t.text);
        i.putExtra("triggerAt", t.triggerAt);
        i.putExtra("repeatType", t.repeat);
        i.putExtra("intervalMin", t.intervalMin);
        return i;
    }

    private static PendingIntent pending(Context ctx, ScheduledStore.Task t, int flags) {
        return PendingIntent.getBroadcast(ctx, t.id.hashCode(), intent(ctx, t),
                flags | PendingIntent.FLAG_IMMUTABLE);
    }

    /** 登记一个任务；返回 warning（非致命）或 null。AlarmManager 不可用时抛 RuntimeException。 */
    public static String register(Context ctx, ScheduledStore.Task t) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) throw new IllegalStateException("AlarmManager unavailable");
        PendingIntent pi = pending(ctx, t, PendingIntent.FLAG_UPDATE_CURRENT);
        String warning = null;
        boolean exactAllowed = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
        if (!exactAllowed) warning = "未授予 SCHEDULE_EXACT_ALARM，已退化为不精确闹钟（可能延后几分钟）";
        if (exactAllowed) {
            try {
                Intent show = new Intent(ctx, ShellActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
                PendingIntent showPi = PendingIntent.getActivity(ctx, 1, show,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                if (Build.VERSION.SDK_INT >= 21) {
                    am.setAlarmClock(new AlarmManager.AlarmClockInfo(t.triggerAt, showPi), pi);
                } else {
                    am.setExact(AlarmManager.RTC_WAKEUP, t.triggerAt, pi);
                }
                return warning;
            } catch (RuntimeException reject) {
                warning = "精确闹钟被系统拒绝，已退化为不精确: " + reject.getMessage();
            }
        }
        try {
            if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t.triggerAt, pi);
            else am.set(AlarmManager.RTC_WAKEUP, t.triggerAt, pi);
        } catch (RuntimeException unavailable) {
            throw new IllegalStateException("AlarmManager 登记失败: " + unavailable.getMessage(), unavailable);
        }
        return warning;
    }

    /** 取消任务（写墓碑并撤掉闹钟）；返回 warning 或 null。 */
    public static String cancel(Context ctx, String id) throws IOException {
        ScheduledStore store = new ScheduledStore(ctx.getFilesDir());
        store.cancel(id);
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return "取消已登记，闹钟清理延后: AlarmManager 不可用";
            ScheduledStore.Task dummy = new ScheduledStore.Task(id, 1L, "once", 0, "");
            PendingIntent pi = PendingIntent.getBroadcast(ctx, dummy.id.hashCode(), intent(ctx, dummy),
                    PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
            if (pi != null) {
                am.cancel(pi);
                pi.cancel();
            }
            return null;
        } catch (RuntimeException e) {
            return "取消已登记，闹钟清理延后: " + e;
        }
    }

    /** 开机/升级后重新登记全部未取消任务；返回登记条数。 */
    public static int rescheduleAll(Context ctx) {
        try {
            List<ScheduledStore.Task> tasks = new ScheduledStore(ctx.getFilesDir()).list();
            int n = 0;
            for (int i = 0; i < tasks.size(); i++) {
                try {
                    register(ctx, tasks.get(i));
                    n++;
                } catch (RuntimeException ignored) {
                }
            }
            return n;
        } catch (Throwable ignored) {
            return 0;
        }
    }
}

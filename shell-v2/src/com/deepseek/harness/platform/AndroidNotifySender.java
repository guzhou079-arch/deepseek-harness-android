package com.deepseek.harness.platform;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Log;

import com.deepseek.harness.R;
import com.deepseek.harness.app.LocalToken;
import com.deepseek.harness.i18n.NativeText;
import com.deepseek.harness.web.ShellActivity;

/**
 * /notify 的 Android 发送端：NotificationManager + POST_NOTIFICATIONS 授权检查。
 * channel 与保活通知分开（dsh_ai_notify），避免用户关掉引擎保活通知时连提醒一起没了。
 * 点击语义：open=app 只把壳拉到前台；其余值打开原生通知卡片（Intent 带 notification_* extras）。
 */
public final class AndroidNotifySender implements NotifyRoute.Sender {

    private static final String CHANNEL_ID = "dsh_ai_notify";
    private static final String CHANNEL_NAME = "AI 通知";
    private static final String PREF_CHANNEL_MIGRATED = "notif_channel_high_migrated";
    private static final int BASE_ID = 7000;
    private static final int MAX_TITLE = 1024;
    private static final int MAX_TEXT = 65536;
    private static final String TAG = "AndroidNotifySender";

    private final Context app;
    private int nextId = 0;

    public AndroidNotifySender(Context context) {
        this.app = context.getApplicationContext();
    }

    public boolean canSend() {
        if (Build.VERSION.SDK_INT >= 33) {
            try {
                return app.checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                        == PackageManager.PERMISSION_GRANTED;
            } catch (Throwable ignored) {
                return false;
            }
        }
        return true;
    }

    public String unavailableMessage() {
        return NativeText.translateString(app, "通知权限未授予，无法发送通知（请先在系统设置为本应用开启通知权限）");
    }

    /** 语言偏好切换后刷新通知渠道名/说明；已有渠道用同一 id 重建只更新名称与说明。 */
    public static void refreshChannel(Context context) {
        try {
            Context app = context.getApplicationContext();
            NotificationManager nm = (NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            new AndroidNotifySender(app).ensureChannel(nm);
        } catch (Throwable ignored) {
        }
    }

    public boolean send(String title, String text, String open) {
        try {
            NotificationManager nm = (NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return false;
            ensureChannel(nm);
            String safeTitle = title == null ? "" : title;
            String safeText = text == null ? "" : text;
            boolean showCard = !"app".equals(open);
            Intent launch = new Intent(app, ShellActivity.class)
                    .setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
            if (showCard) {
                launch.putExtra("notification_title",
                        safeTitle.substring(0, Math.min(safeTitle.length(), MAX_TITLE)));
                launch.putExtra("notification_content",
                        safeText.substring(0, Math.min(safeText.length(), MAX_TEXT)));
                // 只有本 App 的 PendingIntent 带得出这个标记；外部 App 显式拉起 ShellActivity 带 extras 不弹卡片。
                launch.putExtra(NotifyIntentTag.EXTRA, NotifyIntentTag.derive(LocalToken.get(app)));
            }
            int id = BASE_ID + (nextId++ % 500);
            int requestCode = (int) (System.currentTimeMillis() & 0x7fffffff);
            PendingIntent pi = PendingIntent.getActivity(app, requestCode, launch,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder b;
            if (Build.VERSION.SDK_INT >= 26) b = new Notification.Builder(app, CHANNEL_ID);
            else b = new Notification.Builder(app);
            b.setContentTitle(safeTitle)
                    .setContentText(safeText)
                    .setSmallIcon(R.drawable.ic_stat_engine)
                    .setContentIntent(pi)
                    .setAutoCancel(true)
                    .setPriority(Notification.PRIORITY_HIGH)
                    .setStyle(new Notification.BigTextStyle().bigText(safeText));
            nm.notify(id, b.build());
            // 发送成功后再归档：通知历史记录实际发出的提醒，归档坏掉不能把已发的通知判成失败。
            try {
                NotifyArchive.save(app.getFilesDir(), safeTitle, safeText);
            } catch (Throwable archiveFailed) {
                Log.w(TAG, "notification archive failed", archiveFailed);
            }
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private void ensureChannel(NotificationManager nm) {
        if (Build.VERSION.SDK_INT < 26) return;
        try {
            SharedPreferences prefs = app.getSharedPreferences("dsh_prefs", Context.MODE_PRIVATE);
            if (!prefs.getBoolean(PREF_CHANNEL_MIGRATED, false)) {
                NotificationChannel old = nm.getNotificationChannel(CHANNEL_ID);
                if (old != null && old.getImportance() < NotificationManager.IMPORTANCE_HIGH) {
                    nm.deleteNotificationChannel(CHANNEL_ID);
                }
                prefs.edit().putBoolean(PREF_CHANNEL_MIGRATED, true).apply();
            }
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, NativeText.translateString(app, CHANNEL_NAME),
                    NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription(NativeText.translateString(app, "AI 任务完成/需要你关注时推送"));
            ch.enableVibration(true);
            ch.setShowBadge(true);
            nm.createNotificationChannel(ch);
        } catch (Throwable ignored) {
        }
    }
}

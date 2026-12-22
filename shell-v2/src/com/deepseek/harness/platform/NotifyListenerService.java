package com.deepseek.harness.platform;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

/**
 * 通知读取（t070）：从无障碍服务里拆出来的独立 NotificationListenerService。
 * 只需「通知使用权」，不依赖屏幕助手开启；缓冲与 seq 逻辑在纯类 NotifyStore。
 *
 * 字段与旧壳一致（10 个），时间取捕获时刻的墙上时钟（event.getEventTime 是 uptime，老坑）。
 */
public final class NotifyListenerService extends NotificationListenerService {

    @Override
    public void onListenerConnected() {
        super.onListenerConnected();
        PlatformHost.get(this).notifyStore().setConnected(true);
    }

    @Override
    public void onListenerDisconnected() {
        PlatformHost.get(this).notifyStore().setConnected(false);
        super.onListenerDisconnected();
    }

    @Override
    public void onDestroy() {
        PlatformHost.get(this).notifyStore().setConnected(false);
        super.onDestroy();
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) return;
        try {
            Notification n = sbn.getNotification();
            String title = "", text = "", bigText = "", subText = "", ticker = "", category = "";
            boolean ongoing = false;
            if (n != null) {
                Bundle extras = n.extras;
                if (extras != null) {
                    title = cs(extras.getCharSequence(Notification.EXTRA_TITLE));
                    text = cs(extras.getCharSequence(Notification.EXTRA_TEXT));
                    bigText = cs(extras.getCharSequence(Notification.EXTRA_BIG_TEXT));
                    subText = cs(extras.getCharSequence(Notification.EXTRA_SUB_TEXT));
                }
                ticker = n.tickerText == null ? "" : n.tickerText.toString();
                category = n.category == null ? "" : n.category;
                ongoing = (n.flags & Notification.FLAG_ONGOING_EVENT) != 0;
            }
            PlatformHost.get(this).notifyStore().record(System.currentTimeMillis(),
                    sbn.getPackageName(), title, text, bigText, subText, ticker, category, ongoing);
        } catch (Throwable ignored) {
            // 单条通知解析失败不能影响监听服务
        }
    }

    private static String cs(CharSequence value) {
        return value == null ? "" : value.toString();
    }
}

package com.deepseek.harness.platform;

import android.content.Context;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.TextView;

/**
 * 屏幕操作指示条（t070 精简版，旧 OpsBar 的同一语义）：
 * 会改屏幕的动作（无障碍/特权 shell）先 begin；用户按「停止」后 5 秒内拦新操作
 * （ShellRoute 据此返回 USER_ABORTED）；操作结束 end；passThrough 临时让条不吃触摸，
 * 避免自动化点到条本身。
 *
 * 没授予悬浮窗权限时不挂窗口、只保留「停止冷却」状态机（begin 仍可用、end 静默）——
 * 指示条是安全旁路，不能让它把本来能做的系统操作挡死。
 */
public final class ScreenOpsBar {

    private static final long STOP_COOLDOWN_MS = 5000L;
    private static final long LINGER_MS = 800L;
    private static final int BAR_W_DP = 244;
    private static final int BAR_H_DP = 44;
    private static final int BAR_BOTTOM_DP = 84;

    private static volatile ScreenOpsBar instance;

    private final Context app;
    private final Handler main = new Handler(Looper.getMainLooper());
    private WindowManager wm;
    private FrameLayout view;
    private WindowManager.LayoutParams lp;
    private TextView labelView;
    private volatile long stopUntil = 0L;
    private volatile long hideAt = 0L;
    private volatile boolean busy = false;
    private boolean attached = false;

    private ScreenOpsBar(Context context) {
        this.app = context.getApplicationContext();
    }

    private static ScreenOpsBar get(Context ctx) {
        ScreenOpsBar s = instance;
        if (s != null) return s;
        synchronized (ScreenOpsBar.class) {
            if (instance == null) instance = new ScreenOpsBar(ctx);
            return instance;
        }
    }

    /** 返回 false = 用户刚按过停止，调用方必须放弃本次屏幕操作。 */
    public static boolean begin(Context ctx, String label) {
        try {
            ScreenOpsBar bar = get(ctx);
            long now = SystemClock.uptimeMillis();
            if (now < bar.stopUntil) return false;
            bar.busy = true;
            bar.postBegin(label);
            return true;
        } catch (Throwable t) {
            return true;
        }
    }

    public static void end(Context ctx, boolean ok) {
        try {
            final ScreenOpsBar bar = get(ctx);
            bar.busy = false;
            bar.hideAt = SystemClock.uptimeMillis() + LINGER_MS;
            bar.main.postDelayed(new Runnable() {
                public void run() {
                    if (!bar.busy && SystemClock.uptimeMillis() >= bar.hideAt) bar.hideWindow();
                }
            }, LINGER_MS + 60L);
        } catch (Throwable ignored) {
        }
    }

    public static void passThrough(Context ctx, long ms) {
        try {
            final ScreenOpsBar bar = get(ctx);
            bar.main.post(new Runnable() {
                public void run() {
                    bar.setTouchable(false);
                }
            });
            bar.main.postDelayed(new Runnable() {
                public void run() {
                    bar.setTouchable(true);
                }
            }, Math.max(150L, ms));
        } catch (Throwable ignored) {
        }
    }

    public static void hide(Context ctx) {
        try {
            final ScreenOpsBar bar = get(ctx);
            bar.main.post(new Runnable() {
                public void run() {
                    bar.hideWindow();
                }
            });
        } catch (Throwable ignored) {
        }
    }

    private void postBegin(final String label) {
        main.post(new Runnable() {
            public void run() {
                try {
                    if (!ensureAttached()) return;
                    busy = true;
                    if (labelView != null) labelView.setText(label == null ? "" : label);
                } catch (Throwable ignored) {
                }
            }
        });
    }

    private boolean ensureAttached() {
        if (attached) return true;
        if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(app)) return false;
        try {
            wm = (WindowManager) app.getSystemService(Context.WINDOW_SERVICE);
            if (wm == null) return false;
            FrameLayout root = new FrameLayout(app);
            root.setBackgroundColor(0xE6111620);
            root.setPadding(dp(12), 0, dp(12), 0);

            TextView label = new TextView(app);
            label.setTextColor(Color.parseColor("#E9EEF6"));
            label.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f);
            label.setSingleLine(true);
            label.setEllipsize(TextUtils.TruncateAt.END);
            FrameLayout.LayoutParams llp = new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT);
            llp.rightMargin = dp(56);
            llp.gravity = Gravity.CENTER_VERTICAL;
            root.addView(label, llp);
            labelView = label;

            TextView stop = new TextView(app);
            stop.setText("停止");
            stop.setTextColor(Color.parseColor("#FFB86B"));
            stop.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f);
            stop.setGravity(Gravity.CENTER);
            stop.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) {
                    stopUntil = SystemClock.uptimeMillis() + STOP_COOLDOWN_MS;
                    busy = false;
                    hideWindow();
                }
            });
            FrameLayout.LayoutParams slp = new FrameLayout.LayoutParams(dp(48), FrameLayout.LayoutParams.MATCH_PARENT);
            slp.gravity = Gravity.END | Gravity.CENTER_VERTICAL;
            root.addView(stop, slp);
            root.setOnTouchListener(new View.OnTouchListener() {
                public boolean onTouch(View v, MotionEvent event) {
                    return true;
                }
            });

            lp = new WindowManager.LayoutParams();
            lp.type = Build.VERSION.SDK_INT >= 26
                    ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                    : WindowManager.LayoutParams.TYPE_PHONE;
            lp.format = PixelFormat.TRANSLUCENT;
            lp.flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                    | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                    | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN;
            lp.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
            lp.width = dp(BAR_W_DP);
            lp.height = dp(BAR_H_DP);
            DisplayMetrics dm = app.getResources().getDisplayMetrics();
            lp.y = dp(BAR_BOTTOM_DP);
            wm.addView(root, lp);
            view = root;
            attached = true;
            return true;
        } catch (Throwable t) {
            attached = false;
            view = null;
            return false;
        }
    }

    private void hideWindow() {
        try {
            if (attached && view != null && wm != null) {
                wm.removeView(view);
            }
        } catch (Throwable ignored) {
        }
        attached = false;
        view = null;
        labelView = null;
    }

    private void setTouchable(boolean touchable) {
        if (!attached || view == null || wm == null) return;
        try {
            if (touchable) lp.flags &= ~WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
            else lp.flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
            wm.updateViewLayout(view, lp);
        } catch (Throwable ignored) {
        }
    }

    private int dp(int value) {
        return (int) (value * app.getResources().getDisplayMetrics().density + 0.5f);
    }
}

package com.deepseek.harness.platform;

import android.content.Context;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.util.DisplayMetrics;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.TextView;

/**
 * 主屏 CUA 状态条：只在 display:0 的自动化请求期间出现，显示“应用 + 当前动作”，
 * 空闲后自动收起。窗口不可聚焦、不可触摸，不拦用户输入。
 */
final class CuaStatusOverlay {
    private static final String TAG = "dsh-cua-status";
    private static final long IDLE_MS = 45000L;

    private final AccessibilityService service;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable hideRunnable = new Runnable() {
        public void run() {
            hideNow();
        }
    };
    private WindowManager windowManager;
    private TextView view;

    CuaStatusOverlay(AccessibilityService service) {
        this.service = service;
    }

    /** 在主线程调用。 */
    void showNow(String text) {
        if (text == null || text.trim().isEmpty()) return;
        try {
            if (windowManager == null) {
                windowManager = (WindowManager) service.getSystemService(Context.WINDOW_SERVICE);
            }
            if (windowManager == null) return;
            if (view == null) {
                TextView created = createView();
                windowManager.addView(created, createLayoutParams());
                view = created;
            }
            view.setText(text);
            handler.removeCallbacks(hideRunnable);
            handler.postDelayed(hideRunnable, IDLE_MS);
        } catch (Throwable t) {
            Log.w(TAG, "show failed: " + t);
            view = null;
        }
    }

    /** 在主线程调用。 */
    void hideNow() {
        handler.removeCallbacks(hideRunnable);
        if (view != null && windowManager != null) {
            try {
                windowManager.removeViewImmediate(view);
            } catch (Throwable ignored) {
            }
        }
        view = null;
    }

    private TextView createView() {
        TextView out = new TextView(service);
        out.setTextColor(0xFFF4F7FF);
        out.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f);
        out.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        out.setSingleLine(true);
        out.setMaxLines(1);
        out.setEllipsize(TextUtils.TruncateAt.END);
        out.setGravity(Gravity.CENTER_VERTICAL);
        out.setPadding(dp(14), dp(8), dp(14), dp(8));
        GradientDrawable background = new GradientDrawable();
        background.setColor(0xE61A2230);
        background.setCornerRadius(dp(18));
        background.setStroke(Math.max(1, dp(1)), 0x557CA7FF);
        out.setBackground(background);
        return out;
    }

    private WindowManager.LayoutParams createLayoutParams() {
        DisplayMetrics dm = service.getResources().getDisplayMetrics();
        int side = dp(8);
        int width = dm.widthPixels - side * 2;
        if (width <= 0) width = WindowManager.LayoutParams.MATCH_PARENT;
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                width,
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                        | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.START;
        lp.x = side;
        lp.y = statusBarHeight() + dp(6);
        lp.setTitle("dsh-cua-status");
        return lp;
    }

    private int statusBarHeight() {
        int id = service.getResources().getIdentifier("status_bar_height", "dimen", "android");
        if (id > 0) {
            try {
                return service.getResources().getDimensionPixelSize(id);
            } catch (Throwable ignored) {
            }
        }
        return dp(28);
    }

    private int dp(int value) {
        return Math.round(value * service.getResources().getDisplayMetrics().density);
    }
}

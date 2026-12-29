package com.deepseek.harness.web;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.View;

/**
 * 壳原生首屏骨架（t069）：只依赖 Android View 的 onDraw，不创建 WebView、不读 assets、
 * 不等引擎，Activity onCreate 里挂上即可在首个 frame 画出来。
 *
 * 与 .dsh-skel 共用顶栏和输入框轮廓，避免历史加载前误显消息占位。
 * 深色底与 WebView 背景一致；页面（引擎首页或兜底页）首次提交内容后由 ShellActivity 摘掉。
 */
public final class BootSkeletonView extends View {

    static final int BG = 0xFF17191F;
    private static final int BAR = 0xFF343844;
    private static final int COMPOSER = 0xFF292D37;
    private static final int EDGE = 0xFF404652;

    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float d;

    public BootSkeletonView(Context context) {
        super(context);
        d = context.getResources().getDisplayMetrics().density;
        setBackgroundColor(BG);
        setClickable(false);
        setFocusable(false);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    private float dp(float value) {
        return value * d;
    }

    @Override
    protected void onDraw(Canvas canvas) {
        float w = getWidth();
        float h = getHeight();
        if (w <= 0 || h <= 0) return;
        canvas.drawColor(BG);

        // 顶栏：左边一小段标题条，右边一个圆点占位
        float top = dp(18);
        paint.setColor(BAR);
        canvas.drawRoundRect(dp(16), top, Math.min(w * 0.34f, dp(168)), top + dp(12), dp(6), dp(6), paint);
        canvas.drawCircle(w - dp(26), top + dp(6), dp(6), paint);

        float bottom = h - dp(8);
        paint.setColor(COMPOSER);
        canvas.drawRoundRect(dp(12), bottom - dp(100), w - dp(12), bottom, dp(24), dp(24), paint);
        paint.setColor(EDGE);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(dp(1));
        canvas.drawRoundRect(dp(12), bottom - dp(100), w - dp(12), bottom, dp(24), dp(24), paint);
        paint.setStyle(Paint.Style.FILL);
    }
}

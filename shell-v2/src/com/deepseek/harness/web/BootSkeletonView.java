package com.deepseek.harness.web;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.View;

/**
 * 壳原生首屏骨架（t069）：只依赖 Android View 的 onDraw，不创建 WebView、不读 assets、
 * 不等引擎，Activity onCreate 里挂上即可在首个 frame 画出来。
 *
 * 布局照 0.3.0 前端 index.html 里的 .dsh-skel 画（顶栏 / 消息气泡 / 底部输入条），
 * 深色底与 WebView 背景一致；页面（引擎首页或兜底页）首次提交内容后由 ShellActivity 摘掉。
 */
public final class BootSkeletonView extends View {

    private static final int BG = 0xFF151517;
    private static final int BAR = 0x1AFFFFFF;      // white 10%
    private static final int BUBBLE = 0x0EFFFFFF;   // white 5.5%
    private static final int BUBBLE_ME = 0x16FFFFFF; // white 8.6%
    private static final int EDGE = 0x33202020;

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

        // 消息气泡：左侧两段、右侧一段，长度按屏幕比例
        float y = dp(64);
        float left = dp(16);
        float maxW = w - dp(32);
        paint.setColor(BUBBLE);
        float b1 = Math.min(maxW * 0.62f, dp(360));
        canvas.drawRoundRect(left, y, left + b1, y + dp(34), dp(12), dp(12), paint);
        y += dp(48);
        float b2 = Math.min(maxW * 0.78f, dp(460));
        canvas.drawRoundRect(left, y, left + b2, y + dp(60), dp(12), dp(12), paint);
        y += dp(74);
        paint.setColor(BUBBLE_ME);
        float b3 = Math.min(maxW * 0.44f, dp(260));
        float right = w - dp(16);
        canvas.drawRoundRect(right - b3, y, right, y + dp(34), dp(12), dp(12), paint);

        // 底部输入条
        float composerH = dp(46);
        float bottom = h - dp(16);
        paint.setColor(BUBBLE);
        canvas.drawRoundRect(dp(12), bottom - composerH, w - dp(12), bottom, composerH / 2f, composerH / 2f, paint);
        paint.setColor(EDGE);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(dp(1));
        canvas.drawRoundRect(dp(12), bottom - composerH, w - dp(12), bottom, composerH / 2f, composerH / 2f, paint);
        paint.setStyle(Paint.Style.FILL);
    }
}

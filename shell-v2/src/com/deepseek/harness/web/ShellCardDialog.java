package com.deepseek.harness.web;

import android.app.Activity;
import android.app.Dialog;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import com.deepseek.harness.i18n.NativeText;

/**
 * 壳内自绘信息卡弹窗（标题 + 可滚动、可选中复制的正文 + 整宽胶囊关闭钮）。
 *
 * 为什么不用 AlertDialog：系统对话框跟随 App 主题，在深色壳里会露出黑卡片 + 灰 Material 按钮，
 * 与页面底色不搭。这里按 dshshell.onBg 报上来的 chrome 底色取同族表面色，圆角、边距、按压态
 * 与 AttachChooserDialog 保持一致；需要标题/正文的只读弹窗都可以走这里。
 */
public final class ShellCardDialog {

    private static final int CARD_RADIUS_DP = 24;
    private static final int CARD_MARGIN_DP = 22;
    private static final int MAX_BODY_HEIGHT_DP = 360;
    private static final int BUTTON_HEIGHT_DP = 48;

    private ShellCardDialog() {}

    /**
     * 弹出一张信息卡。activity 正在结束或正文为空时不弹并返回 null；标题缺省「通知」。
     * 调用方负责捕获异常并记录（不同调用方的 FaultRecorder tag 不同）。
     */
    public static Dialog show(Activity activity, int chromeBg, String title, String body) {
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) return null;
        if (body == null || body.trim().isEmpty()) return null;
        String safeTitle = title == null || title.trim().isEmpty() ? "通知" : title;

        final Context ctx = activity;
        final boolean dark = luminance(chromeBg) < 0.52f;
        final int surface = dark ? mix(chromeBg, 0xFF0A0F16, 0.42f) : 0xFFF8F9FB;
        final int titleColor = dark ? 0xFFF2F6FB : 0xFF1B1F24;
        final int textColor = dark ? 0xFFEDF2FA : 0xFF1E2328;
        final int divider = dark ? mix(surface, 0xFFFFFFFF, 0.12f) : 0xFFE3E8EF;
        final int rim = dark ? mix(surface, 0xFFFFFFFF, 0.14f) : 0xFFDDE3EB;
        final int buttonBgColor = dark ? mix(surface, 0xFFFFFFFF, 0.10f) : 0xFFE9EDF3;
        final int buttonTextColor = dark ? 0xFFF2F6FB : 0xFF1B1F24;
        final int ripple = dark ? 0x2BFFFFFF : 0x1A000000;

        final Dialog dialog = new Dialog(ctx);
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
        dialog.setCanceledOnTouchOutside(true);

        LinearLayout card = new LinearLayout(ctx);
        card.setOrientation(LinearLayout.VERTICAL);
        float radius = dp(ctx, CARD_RADIUS_DP);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(surface);
        bg.setCornerRadius(radius);
        bg.setStroke(Math.max(1, Math.round(dp(ctx, 0.5f))), rim);
        card.setBackground(bg);
        card.setClipToOutline(true);

        TextView titleView = new TextView(ctx);
        titleView.setText(safeTitle);
        titleView.setTextSize(17);
        titleView.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        titleView.setTextColor(titleColor);
        titleView.setIncludeFontPadding(false);
        titleView.setMaxLines(2);
        titleView.setEllipsize(TextUtils.TruncateAt.END);
        titleView.setPadding(dp(ctx, 22), dp(ctx, 20), dp(ctx, 22), dp(ctx, 12));
        card.addView(titleView, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        View line = new View(ctx);
        line.setBackgroundColor(divider);
        card.addView(line, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, Math.round(dp(ctx, 0.5f)))));

        TextView bodyView = new TextView(ctx);
        bodyView.setText(body);
        bodyView.setTextSize(15);
        bodyView.setTextColor(textColor);
        bodyView.setIncludeFontPadding(false);
        bodyView.setLineSpacing(0f, 1.18f);
        bodyView.setTextIsSelectable(true);
        bodyView.setPadding(dp(ctx, 22), dp(ctx, 16), dp(ctx, 22), dp(ctx, 16));

        int maxHeight = Math.min(dp(ctx, MAX_BODY_HEIGHT_DP),
                activity.getResources().getDisplayMetrics().heightPixels / 2);
        BoundedScrollView scroll = new BoundedScrollView(ctx, maxHeight);
        scroll.setFillViewport(false);
        scroll.setVerticalScrollBarEnabled(false);
        scroll.addView(bodyView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        card.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView close = new TextView(ctx);
        close.setText("关闭");
        close.setTextSize(16);
        close.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        close.setTextColor(buttonTextColor);
        close.setGravity(Gravity.CENTER);
        close.setIncludeFontPadding(false);
        close.setContentDescription("关闭");
        close.setMinimumHeight(dp(ctx, BUTTON_HEIGHT_DP));
        GradientDrawable pill = new GradientDrawable();
        pill.setColor(buttonBgColor);
        pill.setCornerRadius(dp(ctx, BUTTON_HEIGHT_DP / 2f));
        GradientDrawable mask = new GradientDrawable();
        mask.setColor(0xFFFFFFFF);
        mask.setCornerRadius(dp(ctx, BUTTON_HEIGHT_DP / 2f));
        close.setBackground(new RippleDrawable(ColorStateList.valueOf(ripple), pill, mask));
        close.setClickable(true);
        close.setFocusable(true);
        close.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                dialog.dismiss();
            }
        });
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(ctx, BUTTON_HEIGHT_DP));
        blp.leftMargin = dp(ctx, CARD_MARGIN_DP);
        blp.rightMargin = dp(ctx, CARD_MARGIN_DP);
        blp.topMargin = dp(ctx, 6);
        blp.bottomMargin = dp(ctx, CARD_MARGIN_DP - 2);
        card.addView(close, blp);

        dialog.setContentView(card);

        Window w = dialog.getWindow();
        if (w != null) {
            w.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            int margin = dp(ctx, CARD_MARGIN_DP);
            int width = activity.getResources().getDisplayMetrics().widthPixels - margin * 2;
            if (width < dp(ctx, 240)) width = ViewGroup.LayoutParams.MATCH_PARENT;
            w.setLayout(width, ViewGroup.LayoutParams.WRAP_CONTENT);
            w.setGravity(Gravity.CENTER);
            w.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.dimAmount = 0.55f;
            w.setAttributes(lp);
        }
        dialog.show();
        // Own Window, not part of the Activity decor, so the global view-tree watcher misses it.
        try {
            android.view.View decor = dialog.getWindow() == null ? null : dialog.getWindow().getDecorView();
            if (decor != null) NativeText.translateViewTree(decor);
        } catch (Throwable ignored) {}
        return dialog;
    }

    /** 正文高度有上限的 ScrollView：内容短时包住内容，内容长时到上限后内部滚动。 */
    private static final class BoundedScrollView extends ScrollView {
        private final int maxHeight;

        BoundedScrollView(Context ctx, int maxHeight) {
            super(ctx);
            this.maxHeight = Math.max(1, maxHeight);
        }

        @Override protected void onMeasure(int widthSpec, int heightSpec) {
            int mode = MeasureSpec.getMode(heightSpec);
            int size = MeasureSpec.getSize(heightSpec);
            if (mode == MeasureSpec.UNSPECIFIED || size > maxHeight) {
                heightSpec = MeasureSpec.makeMeasureSpec(maxHeight, MeasureSpec.AT_MOST);
            }
            super.onMeasure(widthSpec, heightSpec);
        }
    }

    private static float luminance(int color) {
        float r = ((color >> 16) & 0xFF) / 255f;
        float g = ((color >> 8) & 0xFF) / 255f;
        float b = (color & 0xFF) / 255f;
        return 0.2126f * r + 0.7152f * g + 0.0722f * b;
    }

    /** 0..1 从 from 混向 to。 */
    private static int mix(int from, int to, float t) {
        int a = (int) (((from >>> 24) & 0xFF) + (((to >>> 24) & 0xFF) - ((from >>> 24) & 0xFF)) * t);
        int r = (int) (((from >> 16) & 0xFF) + (((to >> 16) & 0xFF) - ((from >> 16) & 0xFF)) * t);
        int g = (int) (((from >> 8) & 0xFF) + (((to >> 8) & 0xFF) - ((from >> 8) & 0xFF)) * t);
        int b = (int) (((from & 0xFF) + ((to & 0xFF) - (from & 0xFF)) * t));
        return (a << 24) | (r << 16) | (g << 8) | b;
    }

    private static int dp(Context ctx, float v) {
        return Math.round(v * ctx.getResources().getDisplayMetrics().density);
    }
}

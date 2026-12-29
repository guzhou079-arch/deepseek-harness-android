package com.deepseek.harness.web;

import android.app.Activity;
import android.app.Dialog;
import android.content.Context;
import android.content.DialogInterface;
import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.deepseek.harness.R;
import com.deepseek.harness.i18n.NativeText;

/**
 * 附件「添加图片」底部动作面板。
 *
 * 不用 AlertDialog.setItems：系统对话框的主题会露出黑色标题条 + 白底大黑字，
 * 与壳里的深色页面不搭。这里按页面底色（dshshell.onBg 报上来的 chrome 色）取同族表面色，
 * 自己拼圆角面板、图标和按压态，深浅页面都能融入。
 */
public final class AttachChooserDialog {

    public interface Listener {
        /** 0 拍照 / 1 相册选择 / 2 文件 */
        void onChoose(int which);
        void onCancel();
    }

    public static final int CHOOSE_CAMERA = 0;
    public static final int CHOOSE_ALBUM = 1;
    public static final int CHOOSE_FILE = 2;

    private AttachChooserDialog() {}

    public static void show(Activity activity, int chromeBg, final Listener listener) {
        final Context ctx = activity;
        final boolean dark = luminance(chromeBg) < 0.52f;
        final int surface = dark ? mix(chromeBg, 0xFF0A0F16, 0.42f) : 0xFFF8F9FB;
        final int titleColor = dark ? 0xFFF2F6FB : 0xFF1B1F24;
        final int textColor = dark ? 0xFFEDF3FB : 0xFF1E2328;
        final int iconColor = dark ? 0xFFDCE9F8 : 0xFF2D3A4B;
        final int iconBg = dark ? mix(surface, 0xFFFFFFFF, 0.10f) : 0xFFE9EDF3;
        final int divider = dark ? mix(surface, 0xFFFFFFFF, 0.12f) : 0xFFE3E8EF;
        final int rim = dark ? mix(surface, 0xFFFFFFFF, 0.14f) : 0xFFDDE3EB;
        final int handle = dark ? 0x59FFFFFF : 0x33000000;
        final int ripple = dark ? 0x2BFFFFFF : 0x1A000000;

        final Dialog dialog = new Dialog(ctx);
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
        dialog.setCanceledOnTouchOutside(true);

        LinearLayout sheet = new LinearLayout(ctx);
        sheet.setOrientation(LinearLayout.VERTICAL);
        float radius = dp(ctx, 26);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(surface);
        bg.setCornerRadii(new float[]{radius, radius, radius, radius, 0, 0, 0, 0});
        bg.setStroke(Math.max(1, Math.round(dp(ctx, 0.5f))), rim);
        sheet.setBackground(bg);
        sheet.setClipToOutline(true);

        View bar = new View(ctx);
        GradientDrawable barBg = new GradientDrawable();
        barBg.setColor(handle);
        barBg.setCornerRadius(dp(ctx, 2));
        bar.setBackground(barBg);
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(dp(ctx, 36), dp(ctx, 4));
        blp.topMargin = dp(ctx, 10);
        blp.gravity = Gravity.CENTER_HORIZONTAL;
        sheet.addView(bar, blp);

        TextView title = new TextView(ctx);
        title.setText("添加图片");
        title.setTextSize(17);
        title.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        title.setTextColor(titleColor);
        title.setIncludeFontPadding(false);
        title.setPadding(dp(ctx, 22), dp(ctx, 16), dp(ctx, 22), dp(ctx, 10));
        sheet.addView(title, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        final boolean[] chosen = {false};
        final String[] labels = {"拍照", "相册选择", "文件"};
        for (int i = 0; i < labels.length; i++) {
            final int which = i;
            if (i > 0) {
                View line = new View(ctx);
                line.setBackgroundColor(divider);
                LinearLayout.LayoutParams llp = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, Math.round(dp(ctx, 0.5f))));
                llp.leftMargin = dp(ctx, 74);
                sheet.addView(line, llp);
            }

            LinearLayout row = new LinearLayout(ctx);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setMinimumHeight(dp(ctx, 58));
            row.setPadding(dp(ctx, 20), dp(ctx, 9), dp(ctx, 20), dp(ctx, 9));
            row.setClickable(true);
            row.setFocusable(true);
            row.setContentDescription(labels[i]);
            row.setBackground(new RippleDrawable(ColorStateList.valueOf(ripple), null, null));

            FrameLayout iconBox = new FrameLayout(ctx);
            GradientDrawable boxBg = new GradientDrawable();
            boxBg.setColor(iconBg);
            boxBg.setCornerRadius(dp(ctx, 13));
            iconBox.setBackground(boxBg);
            Glyph glyph = new Glyph(ctx, i, iconColor);
            FrameLayout.LayoutParams glp = new FrameLayout.LayoutParams(dp(ctx, 22), dp(ctx, 22));
            glp.gravity = Gravity.CENTER;
            iconBox.addView(glyph, glp);
            row.addView(iconBox, new LinearLayout.LayoutParams(dp(ctx, 42), dp(ctx, 42)));

            TextView label = new TextView(ctx);
            label.setText(labels[i]);
            label.setTextSize(16);
            label.setTextColor(textColor);
            label.setIncludeFontPadding(false);
            LinearLayout.LayoutParams llp = new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
            llp.leftMargin = dp(ctx, 14);
            row.addView(label, llp);

            row.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    chosen[0] = true;
                    dialog.dismiss();
                    listener.onChoose(which);
                }
            });
            sheet.addView(row, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        }

        View bottom = new View(ctx);
        sheet.addView(bottom, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(ctx, 14)));

        dialog.setContentView(sheet);
        dialog.setOnCancelListener(new DialogInterface.OnCancelListener() {
            @Override public void onCancel(DialogInterface d) {
                if (!chosen[0]) listener.onCancel();
            }
        });

        Window w = dialog.getWindow();
        if (w != null) {
            w.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            w.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            w.setGravity(Gravity.BOTTOM);
            w.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.dimAmount = 0.55f;
            w.setAttributes(lp);
            try {
                w.setWindowAnimations(R.style.DshSheetDialogAnimation);
            } catch (Throwable ignored) {}
        }
        dialog.show();
        // Own Window, not part of the Activity decor, so the global view-tree watcher misses it.
        try {
            android.view.View decor = dialog.getWindow() == null ? null : dialog.getWindow().getDecorView();
            if (decor != null) NativeText.translateViewTree(decor);
        } catch (Throwable ignored) {}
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
        int b = (int) ((from & 0xFF) + ((to & 0xFF) - (from & 0xFF)) * t);
        return (a << 24) | (r << 16) | (g << 8) | b;
    }

    private static int dp(Context ctx, float v) {
        return Math.round(v * ctx.getResources().getDisplayMetrics().density);
    }

    /** 24×24 网格里画的线框图标：0 相机 / 1 相册 / 2 文件。 */
    private static final class Glyph extends View {
        private final int kind;
        private final int color;
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);

        Glyph(Context ctx, int kind, int color) {
            super(ctx);
            this.kind = kind;
            this.color = color;
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeCap(Paint.Cap.ROUND);
            p.setStrokeJoin(Paint.Join.ROUND);
        }

        @Override protected void onDraw(Canvas canvas) {
            float unit = Math.min(getWidth(), getHeight()) / 24f;
            float ox = (getWidth() - 24f * unit) / 2f;
            float oy = (getHeight() - 24f * unit) / 2f;
            canvas.save();
            canvas.translate(ox, oy);
            canvas.scale(unit, unit);
            p.setColor(color);
            p.setStrokeWidth(1.8f);
            p.setStyle(Paint.Style.STROKE);
            if (kind == 0) {
                Path bump = new Path();
                bump.moveTo(8.2f, 7f);
                bump.lineTo(9.7f, 4.8f);
                bump.lineTo(14.3f, 4.8f);
                bump.lineTo(15.8f, 7f);
                canvas.drawPath(bump, p);
                canvas.drawRoundRect(new RectF(3f, 7f, 21f, 19.5f), 2.8f, 2.8f, p);
                canvas.drawCircle(12f, 13.2f, 3.4f, p);
                p.setStyle(Paint.Style.FILL);
                canvas.drawCircle(17.2f, 9.7f, 0.9f, p);
            } else if (kind == 1) {
                canvas.drawRoundRect(new RectF(3f, 4.6f, 21f, 19.4f), 2.6f, 2.6f, p);
                p.setStyle(Paint.Style.FILL);
                canvas.drawCircle(8.3f, 9.5f, 1.4f, p);
                p.setStyle(Paint.Style.STROKE);
                Path hills = new Path();
                hills.moveTo(4.8f, 17.4f);
                hills.lineTo(9.3f, 12.9f);
                hills.lineTo(12.8f, 16.2f);
                hills.lineTo(15.4f, 13.8f);
                hills.lineTo(19.3f, 17.6f);
                canvas.drawPath(hills, p);
            } else {
                Path page = new Path();
                page.moveTo(6.5f, 3.2f);
                page.lineTo(13.6f, 3.2f);
                page.lineTo(18.4f, 8f);
                page.lineTo(18.4f, 20.8f);
                page.lineTo(6.5f, 20.8f);
                page.close();
                canvas.drawPath(page, p);
                Path fold = new Path();
                fold.moveTo(13.6f, 3.2f);
                fold.lineTo(13.6f, 8f);
                fold.lineTo(18.4f, 8f);
                canvas.drawPath(fold, p);
                canvas.drawLine(9.4f, 13f, 15.5f, 13f, p);
                canvas.drawLine(9.4f, 16.4f, 15.5f, 16.4f, p);
            }
            canvas.restore();
        }
    }
}

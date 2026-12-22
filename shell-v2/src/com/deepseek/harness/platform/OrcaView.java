package com.deepseek.harness.platform;

import android.animation.ValueAnimator;
import android.content.Context;
import android.database.ContentObserver;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.Rect;
import android.graphics.RectF;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.View;

import java.io.IOException;
import java.io.InputStream;

final class OrcaView extends View {
    private final Bitmap atlas;
    private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG);
    private final PorterDuffXfermode add = new PorterDuffXfermode(PorterDuff.Mode.ADD);
    private final Rect src = new Rect();
    private final RectF partBounds = new RectF(0, 0, 512, 512);
    private final RectF discBounds = new RectF(-.5f, -596f / 1254, .5f, 658f / 1254);
    private final Matrix joint = new Matrix();
    private final OrcaMotion motion = new OrcaMotion();
    private final ValueAnimator ticker = ValueAnimator.ofFloat(0f, 1f);
    private long lastFrame;
    private boolean visible, screenOn, observing;
    private final ContentObserver durationScale = new ContentObserver(new Handler(Looper.getMainLooper())) {
        @Override public void onChange(boolean selfChange) { syncPlayback(); }
    };

    OrcaView(Context context) throws IOException {
        super(context);
        try (InputStream in = context.getAssets().open("orca.png")) {
            atlas = BitmapFactory.decodeStream(in);
        }
        if (atlas == null || atlas.getWidth() != 512 || atlas.getHeight() != 640) {
            throw new IOException("Invalid orca atlas");
        }
        ticker.setDuration(60000);
        ticker.setRepeatCount(ValueAnimator.INFINITE);
        ticker.addUpdateListener(new ValueAnimator.AnimatorUpdateListener() {
            @Override public void onAnimationUpdate(ValueAnimator animation) {
                long now = animation.getCurrentPlayTime();
                if (now < lastFrame) lastFrame = now;
                long elapsed = now - lastFrame;
                if (elapsed < 32) return;
                lastFrame = now;
                boolean frozen = motion.blend() == 1f;
                motion.step(Math.min(elapsed, 80) * .001);
                if (!frozen || motion.blend() < 1f) invalidate();
                if (!motion.running()) ticker.cancel();
            }
        });
    }

    int mode() { return motion.mode(); }

    void select(int mode) {
        motion.select(mode);
        syncPlayback();
    }

    void greet() {
        if (ticker.isStarted()) {
            motion.greet();
            invalidate();
        }
    }

    @Override protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        PowerManager power = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        screenOn = power == null || power.isInteractive();
        try {
            getContext().getContentResolver().registerContentObserver(
                    Settings.Global.getUriFor(Settings.Global.ANIMATOR_DURATION_SCALE), false, durationScale);
            observing = true;
        } catch (SecurityException ignored) { }
        syncPlayback();
    }

    @Override public void onVisibilityAggregated(boolean isVisible) {
        super.onVisibilityAggregated(isVisible);
        visible = isVisible;
        syncPlayback();
    }

    @Override public void onScreenStateChanged(int screenState) {
        super.onScreenStateChanged(screenState);
        screenOn = screenState == SCREEN_STATE_ON;
        syncPlayback();
    }

    @Override protected void onDetachedFromWindow() {
        visible = false;
        ticker.cancel();
        if (observing) {
            getContext().getContentResolver().unregisterContentObserver(durationScale);
            observing = false;
        }
        super.onDetachedFromWindow();
    }

    private void syncPlayback() {
        if (!visible || !screenOn || !isAttachedToWindow()) {
            ticker.cancel();
            return;
        }
        boolean animate = Build.VERSION.SDK_INT >= 26 ? ValueAnimator.areAnimatorsEnabled()
                : Settings.Global.getFloat(getContext().getContentResolver(),
                        Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f;
        if (!animate) motion.still();
        if (!animate || !motion.running()) ticker.cancel();
        else if (!ticker.isStarted()) {
            lastFrame = 0;
            ticker.start();
        }
        invalidate();
    }

    @Override protected void onDraw(Canvas canvas) {
        float unit = Math.min(getWidth(), getHeight());
        if (unit <= 0) return;
        int save = canvas.save();
        canvas.translate(getWidth() * .5f, getHeight() * .5f);
        canvas.scale(unit, unit);
        int alpha = Math.round(255 * motion.blend());
        boolean fading = alpha > 0 && alpha < 255;
        if (fading) canvas.saveLayer(-.5f, -.5f, .5f, .5f, null);
        if (alpha < 255) {
            float tide = motion.tide();
            if (tide > 0) {
                canvas.save();
                float size = 1f + .13f * (1f - tide);
                canvas.rotate(motion.ringDegrees());
                canvas.scale(size, size);
                src.set(256, 0, 512, 256);
                paint.setAlpha(Math.round(255 * tide));
                canvas.drawBitmap(atlas, src, discBounds, paint);
                paint.setAlpha(255);
                canvas.restore();
            }
            whale(canvas, 0);
            whale(canvas, 1);
        }
        if (alpha > 0) {
            // Fade the assembled rig once so overlapping fins and the two rings never stack.
            if (fading) {
                canvas.drawColor((255 - alpha) << 24, PorterDuff.Mode.DST_IN);
                paint.setXfermode(add);
            }
            src.set(0, 0, 256, 256);
            paint.setAlpha(alpha);
            canvas.drawBitmap(atlas, src, discBounds, paint);
            paint.setAlpha(255);
            paint.setXfermode(null);
        }
        canvas.restoreToCount(save);
    }

    private void whale(Canvas c, int index) {
        OrcaMotion.Pose p = motion.whales[index];
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rotation);
        c.scale(p.scale, p.scale * p.breath);
        if (index == 0) {
            c.translate(-242, -282);
            part(c, 0, 350, 321, 355, 146, .46f, -14 - p.fin);
            part(c, 1, 113, 416, 420, 256, .59f, -63 + p.tail);
            part(c, 2, 256, 256, 256, 256, 1, 0);
            part(c, 3, 300, 277, 377, 138, .49f, p.fin);
            if (p.closed) part(c, 5, 415, 219, 257, 240, .145f, 0);
            else part(c, 4, 415, 219, 253, 250, .185f, 0);
        } else {
            c.translate(-218, -278);
            part(c, 6, 353, 360, 352, 151, .44f, -13 - p.fin);
            part(c, 7, 89, 341, 422, 258, .6f, p.tail);
            part(c, 8, 256, 256, 256, 256, 1, 0);
            part(c, 9, 263, 337, 410, 123, .47f, p.fin);
            if (p.closed) part(c, 11, 397, 282, 259, 261, .142f, 0);
            else part(c, 10, 397, 282, 256, 274, .166f, 0);
        }
        c.restore();
    }

    private void part(Canvas c, int cell, int x, int y, int px, int py, float scale, float degrees) {
        int left = cell % 4 * 128, top = 256 + cell / 4 * 128;
        src.set(left, top, left + 128, top + 128);
        joint.setTranslate(-px, -py);
        joint.postScale(scale, scale);
        joint.postRotate(degrees);
        joint.postTranslate(x, y);
        c.save();
        c.concat(joint);
        c.drawBitmap(atlas, src, partBounds, paint);
        c.restore();
    }
}

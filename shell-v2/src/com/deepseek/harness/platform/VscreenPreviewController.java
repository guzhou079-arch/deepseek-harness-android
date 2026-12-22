package com.deepseek.harness.platform;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Base64;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.ScaleGestureDetector;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.deepseek.harness.bridge.MiniJson;

import java.io.File;
import java.io.FileOutputStream;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * 虚拟屏的 App 侧预览窗（旧 VsreenBridgeService 的 App 端那半）。
 *
 * 为什么在这里而不在 core：虚拟屏本身是 shell 身份的 app_process 建的，没有窗；
 * 主屏上看到的预览窗是 App 用悬浮窗权限在 display 0 盖的一层。开关与 /overlay 的
 * vscreen 状态同源（dsh_prefs/vscreen_preview_on）。
 *
 * 轮询 core 8998 的 /vscreen/status + /vscreen/preview；窗口行为沿用旧版：
 *  - 建窗先收成贴边小球，点球展开；
 *  - 展开后拖动移动、双指缩放（倍数持久化）、点画面可把点击转发进虚拟屏（vscreen_interact）；
 *  - 全屏时手势直接转发（tap/swipe）；
 *  - 关闭只关窗（记住该 displayId，不自动弹回）；销毁才调 core /vscreen/close。
 * 路线：/dsh/vscreen-preview|collapse|close|move|expand|fullscreen|mode|simtap|snapshot。
 */
public final class VscreenPreviewController {

    private final Context app;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final Object pollLock = new Object();

    private volatile boolean wanted = false;
    private volatile boolean windowVisible = false;
    private volatile boolean fullscreen = false;
    private volatile boolean collapsed = false;
    private volatile boolean vscreenRunning = false;
    private volatile boolean suspectFrozen = false;
    private volatile int displayId = -1;
    private volatile int vdW = 0;
    private volatile int vdH = 0;
    private volatile int dismissedDisplayId = Integer.MIN_VALUE;
    private volatile String lastError = "";
    private volatile Thread pollThread = null;

    private float previewScale = 1f;
    private boolean previewDockLeft = false;
    private boolean interact = true;
    private float lastAspect = 0f;

    private WindowManager wm;
    private WindowManager.LayoutParams winLp;
    private FrameLayout rootView;
    private FrameLayout imageArea;
    private ImageView imageView;
    private TextView placeholder;
    private FrameLayout ballGlyph;
    private LinearLayout controlsExpanded;
    private LinearLayout controlsFull;
    private ScaleGestureDetector scaleDetector;
    private Bitmap lastBitmap;

    private float downRawX;
    private float downRawY;
    private int startLpX;
    private int startLpY;
    private boolean touchMoved;
    private long touchDownAt;
    private float[] fwdPt0;
    private volatile long lastForwardAt = 0L;

    private int smallX;
    private int smallY;
    private int smallW;
    private int smallH;

    public VscreenPreviewController(Context context) {
        app = context.getApplicationContext();
        try {
            SharedPreferences sp = prefs();
            wanted = sp.getBoolean(OverlayPolicy.PREF_VSCREEN, false);
            previewScale = clampScale(sp.getFloat(OverlayPolicy.PREF_PREVIEW_SCALE, 1f));
            previewDockLeft = sp.getBoolean(OverlayPolicy.PREF_DOCK_LEFT, false);
            interact = sp.getBoolean(OverlayPolicy.PREF_INTERACT, true);
        } catch (Throwable ignored) {
        }
    }

    private SharedPreferences prefs() {
        return app.getSharedPreferences(OverlayPolicy.PREFS, Context.MODE_PRIVATE);
    }

    // ==================== 状态 / 开关 ====================

    public boolean isWanted() {
        return wanted;
    }

    public boolean isVscreenRunning() {
        return vscreenRunning;
    }

    public int displayId() {
        return displayId;
    }

    public boolean isWindowVisible() {
        return windowVisible;
    }

    public boolean isFullscreen() {
        return fullscreen;
    }

    public boolean isCollapsed() {
        return collapsed;
    }

    public boolean isInteract() {
        return interact;
    }

    public String lastError() {
        return lastError;
    }

    /**
     * 设置预览开关并落盘（与 /overlay action=vscreen 同源）。
     * 开的时候若没有悬浮窗权限，返回明确错误且不落盘。
     */
    public String setWanted(boolean on) {
        if (on && Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(app)) {
            lastError = "未授予悬浮窗权限，请在权限引导页/系统设置里开启";
            return lastError;
        }
        lastError = "";
        wanted = on;
        try {
            prefs().edit().putBoolean(OverlayPolicy.PREF_VSCREEN, on).apply();
        } catch (Throwable ignored) {
        }
        if (on) {
            dismissedDisplayId = Integer.MIN_VALUE;
            ensurePolling();
        } else {
            ui.post(new Runnable() {
                public void run() { hideWindowInternal(); }
            });
        }
        return null;
    }

    /** App 启动/重启后按上次的开关恢复轮询。 */
    public void restore() {
        try {
            wanted = prefs().getBoolean(OverlayPolicy.PREF_VSCREEN, false);
        } catch (Throwable ignored) {
            wanted = false;
        }
        // 轮询常驻（旧 VsreenBridgeService 也是 onCreate 就起）：面板与 /overlay status
        // 要能看出虚拟屏在不在跑，即使预览开关是关的。
        ensurePolling();
    }

    private void ensurePolling() {
        synchronized (pollLock) {
            Thread t = pollThread;
            if (t != null && t.isAlive()) return;
            t = new Thread(new Runnable() {
                public void run() {
                    try {
                        pollLoop();
                    } finally {
                        synchronized (pollLock) {
                            if (pollThread == Thread.currentThread()) pollThread = null;
                        }
                        if (wanted) ensurePolling();
                    }
                }
            }, "vscreen-preview-poll");
            t.setDaemon(true);
            pollThread = t;
            t.start();
        }
    }

    private void pollLoop() {
        int sinceStatus = 0;
        while (true) {
            try {
                if (sinceStatus <= 0) {
                    String st = VscreenCore.coreGet(app, "/vscreen/status", 3000);
                    if (st != null) applyStatus(st);
                    sinceStatus = 4;
                }
                sinceStatus--;
                boolean run = vscreenRunning;
                if (run) {
                    if (wanted) {
                        if (!windowVisible && displayId >= 0 && displayId != dismissedDisplayId) {
                            ui.post(new Runnable() {
                                public void run() { showWindowInternal(); }
                            });
                        }
                    } else if (windowVisible) {
                        ui.post(new Runnable() {
                            public void run() { hideWindowInternal(); }
                        });
                    }
                } else {
                    if (displayId < 0) dismissedDisplayId = Integer.MIN_VALUE;
                    if (windowVisible) {
                        ui.post(new Runnable() {
                            public void run() { hideWindowInternal(); }
                        });
                    }
                }
                if (windowVisible && wanted && run) fetchPreview();
            } catch (Throwable ignored) {
            }
            try {
                Thread.sleep((wanted || windowVisible) ? 150L : 600L);
            } catch (InterruptedException interrupted) {
                break;
            }
        }
    }

    private void applyStatus(String raw) {
        try {
            Map<String, Object> o = MiniJson.parseObject(raw);
            if (o == null) return;
            Object ok = o.get("ok");
            if (ok instanceof Boolean && !((Boolean) ok).booleanValue()) {
                displayId = -1;
                vscreenRunning = false;
                return;
            }
            displayId = intVal(o.get("displayId"), -1);
            vdW = intVal(o.get("width"), 0);
            vdH = intVal(o.get("height"), 0);
            vscreenRunning = displayId >= 0 && boolVal(o.get("running"), false);
            suspectFrozen = boolVal(o.get("suspectFrozen"), false);
            if (vscreenRunning && vdW > 0 && vdH > 0) {
                float aspect = vdH / (float) vdW;
                if (Math.abs(aspect - lastAspect) >= 0.02f) {
                    lastAspect = aspect;
                    ui.post(new Runnable() {
                        public void run() { applyAspectInternal(); }
                    });
                }
            }
        } catch (Throwable ignored) {
        }
    }

    private void fetchPreview() {
        try {
            String raw = VscreenCore.coreGet(app, "/vscreen/preview", 5000);
            if (raw == null) return;
            Map<String, Object> o = MiniJson.parseObject(raw);
            if (o == null) return;
            Object ok = o.get("ok");
            if (ok instanceof Boolean && !((Boolean) ok).booleanValue()) return;
            Object b64 = o.get("previewB64");
            if (!(b64 instanceof String) || ((String) b64).isEmpty()) return;
            byte[] jpg = Base64.decode((String) b64, Base64.DEFAULT);
            final Bitmap bmp = BitmapFactory.decodeByteArray(jpg, 0, jpg.length);
            if (bmp == null) return;
            ui.post(new Runnable() {
                public void run() {
                    if (imageView == null || !windowVisible) {
                        bmp.recycle();
                        return;
                    }
                    if (lastBitmap != null && lastBitmap != bmp) lastBitmap.recycle();
                    lastBitmap = bmp;
                    imageView.setImageBitmap(bmp);
                    imageView.setVisibility(View.VISIBLE);
                    if (placeholder != null) placeholder.setVisibility(View.GONE);
                }
            });
        } catch (Throwable ignored) {
        }
    }

    // ==================== 路由动作 ====================

    public void collapseToSide() {
        ui.post(new Runnable() {
            public void run() {
                if (winLp != null) collapseInternal();
            }
        });
    }

    public void expandFromSide() {
        ui.post(new Runnable() {
            public void run() {
                if (winLp != null) expandInternal();
            }
        });
    }

    public void closeWindowOnly() {
        ui.post(new Runnable() {
            public void run() {
                dismissedDisplayId = displayId;
                collapsed = false;
                hideWindowInternal();
            }
        });
    }

    public void moveBy(final int dxDp, final int dyDp) {
        ui.post(new Runnable() {
            public void run() {
                if (winLp == null) return;
                winLp.x += dp(dxDp);
                winLp.y += dp(dyDp);
                clampInternal();
                updateLayout();
            }
        });
    }

    public void setFullscreen(final boolean on) {
        ui.post(new Runnable() {
            public void run() {
                if (winLp == null) return;
                if (on) enterFullscreenInternal();
                else exitFullscreenInternal();
            }
        });
    }

    public void setInteract(boolean on) {
        interact = on;
        try {
            prefs().edit().putBoolean(OverlayPolicy.PREF_INTERACT, on).apply();
        } catch (Throwable ignored) {
        }
    }

    /** 只销毁虚拟屏（core /vscreen/close），并收掉预览窗。 */
    public void destroyVscreen() {
        final int closingId = displayId;
        vscreenRunning = false;
        new Thread(new Runnable() {
            public void run() {
                try {
                    VscreenCore.coreGet(app, "/vscreen/close", 8000);
                } catch (Throwable ignored) {
                }
                ui.post(new Runnable() {
                    public void run() {
                        dismissedDisplayId = closingId;
                        displayId = -1;
                        hideWindowInternal();
                    }
                });
            }
        }, "vscreen-close").start();
    }

    /** 自检：合成 DOWN/UP 走真实触摸链路。 */
    public Map<String, Object> simtap(final int x, final int y) {
        final Map<String, Object> out = new LinkedHashMap<String, Object>();
        if (!windowVisible) {
            out.put("ok", Boolean.FALSE);
            out.put("error", "no window");
            return out;
        }
        final CountDownLatch latch = new CountDownLatch(1);
        ui.post(new Runnable() {
            public void run() {
                try {
                    if (rootView == null || winLp == null || x < 0 || y < 0) {
                        out.put("ok", Boolean.FALSE);
                        out.put("error", "no window or coords");
                    } else {
                        long t0 = SystemClock.uptimeMillis();
                        MotionEvent d = MotionEvent.obtain(t0, t0, MotionEvent.ACTION_DOWN, x, y, 0);
                        rootView.dispatchTouchEvent(d);
                        d.recycle();
                        MotionEvent u = MotionEvent.obtain(t0, t0 + 60, MotionEvent.ACTION_UP, x, y, 0);
                        rootView.dispatchTouchEvent(u);
                        u.recycle();
                        out.put("ok", Boolean.TRUE);
                        out.put("fullscreen", Boolean.valueOf(fullscreen));
                        out.put("controls", Boolean.valueOf(controlsExpanded != null
                                && controlsExpanded.getVisibility() == View.VISIBLE));
                        out.put("at", Long.valueOf(lastForwardAt));
                    }
                } catch (Throwable t) {
                    out.put("ok", Boolean.FALSE);
                    out.put("error", t.getClass().getSimpleName());
                } finally {
                    latch.countDown();
                }
            }
        });
        try {
            latch.await(5, TimeUnit.SECONDS);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        }
        if (out.isEmpty()) {
            out.put("ok", Boolean.FALSE);
            out.put("error", "timeout");
        }
        return out;
    }

    /** 自检：把预览窗自己 draw 成 PNG（不碰主屏截图）。 */
    public Map<String, Object> snapshot(final boolean wantCard, final boolean keepOpen) {
        final Map<String, Object> out = new LinkedHashMap<String, Object>();
        if (!windowVisible) {
            out.put("ok", Boolean.FALSE);
            out.put("error", "no window");
            return out;
        }
        final CountDownLatch latch = new CountDownLatch(1);
        ui.post(new Runnable() {
            public void run() {
                try {
                    if (rootView == null || rootView.getWidth() <= 0) {
                        out.put("ok", Boolean.FALSE);
                        out.put("error", "no window");
                        latch.countDown();
                        return;
                    }
                    final boolean wasCollapsed = collapsed;
                    if (wantCard && wasCollapsed) expandInternal();
                    Runnable capture = new Runnable() {
                        public void run() {
                            try {
                                captureSnapshot(out, wantCard, keepOpen, wasCollapsed);
                            } catch (Throwable t) {
                                out.put("ok", Boolean.FALSE);
                                out.put("error", t.getClass().getSimpleName());
                            } finally {
                                latch.countDown();
                            }
                        }
                    };
                    if (wantCard && wasCollapsed) ui.postDelayed(capture, 420L);
                    else capture.run();
                } catch (Throwable t) {
                    out.put("ok", Boolean.FALSE);
                    out.put("error", t.getClass().getSimpleName());
                    latch.countDown();
                }
            }
        });
        try {
            latch.await(5, TimeUnit.SECONDS);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        }
        if (out.isEmpty()) {
            out.put("ok", Boolean.FALSE);
            out.put("error", "timeout");
        }
        return out;
    }

    private void captureSnapshot(Map<String, Object> out, boolean wantCard, boolean keepOpen, boolean wasCollapsed) throws Exception {
        if (rootView == null) {
            out.put("ok", Boolean.FALSE);
            out.put("error", "no window");
            return;
        }
        int w = rootView.getWidth();
        int h = rootView.getHeight();
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        try {
            rootView.draw(new Canvas(bmp));
            File dir = new File(app.getFilesDir(), "shots");
            if (!dir.exists()) dir.mkdirs();
            File f = new File(dir, wantCard ? "ui-card.png" : "ui-ball.png");
            FileOutputStream fo = new FileOutputStream(f);
            try {
                bmp.compress(Bitmap.CompressFormat.PNG, 100, fo);
            } finally {
                try {
                    fo.close();
                } catch (Throwable ignored) {
                }
            }
            out.put("ok", Boolean.TRUE);
            out.put("path", f.getAbsolutePath());
            out.put("w", Integer.valueOf(w));
            out.put("h", Integer.valueOf(h));
        } finally {
            bmp.recycle();
            if (wantCard && wasCollapsed && !keepOpen && winLp != null) collapseInternal();
        }
    }

    // ==================== 窗口 ====================

    private void showWindowInternal() {
        try {
            if (!wanted) return;
            if (rootView != null) {
                windowVisible = true;
                return;
            }
            if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(app)) {
                lastError = "未授予悬浮窗权限，请在权限引导页/系统设置里开启";
                return;
            }
            wm = (WindowManager) app.getSystemService(Context.WINDOW_SERVICE);
            if (wm == null) return;
            buildWindow();
            wm.addView(rootView, winLp);
            windowVisible = true;
        } catch (Throwable t) {
            lastError = "预览窗创建失败: " + t;
            windowVisible = false;
            rootView = null;
        }
    }

    private void hideWindowInternal() {
        try {
            if (wm != null && rootView != null) wm.removeView(rootView);
        } catch (Throwable ignored) {
        }
        rootView = null;
        imageArea = null;
        imageView = null;
        placeholder = null;
        ballGlyph = null;
        controlsExpanded = null;
        controlsFull = null;
        if (lastBitmap != null) {
            try {
                lastBitmap.recycle();
            } catch (Throwable ignored) {
            }
            lastBitmap = null;
        }
        windowVisible = false;
        fullscreen = false;
        collapsed = false;
        winLp = null;
    }

    private void buildWindow() {
        winLp = new WindowManager.LayoutParams();
        winLp.type = Build.VERSION.SDK_INT >= 26
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;
        winLp.format = PixelFormat.TRANSLUCENT;
        winLp.flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS;
        winLp.gravity = Gravity.TOP | Gravity.START;

        rootView = new FrameLayout(app);
        rootView.setBackgroundColor(0x00000000);

        imageArea = new FrameLayout(app);
        imageArea.setPadding(dp(8), dp(8), dp(8), dp(8));
        imageArea.setBackground(rounded(0xCC0B1016, 12, 0));
        imageView = new ImageView(app);
        imageView.setScaleType(ImageView.ScaleType.FIT_CENTER);
        imageArea.addView(imageView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        placeholder = new TextView(app);
        placeholder.setText("虚拟屏预览\n正在连接…");
        placeholder.setTextColor(0xFF7FD4FF);
        placeholder.setTextSize(12f);
        placeholder.setGravity(Gravity.CENTER);
        placeholder.setClickable(false);
        placeholder.setLongClickable(false);
        placeholder.setFocusable(false);
        imageArea.addView(placeholder, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        rootView.addView(imageArea, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        ballGlyph = new FrameLayout(app);
        ballGlyph.setBackground(rounded(0xE61E7FFF, 12, 0));
        TextView ballText = new TextView(app);
        ballText.setText("屏");
        ballText.setTextColor(0xFFFFFFFF);
        ballText.setTextSize(13f);
        ballText.setGravity(Gravity.CENTER);
        ballGlyph.addView(ballText, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        rootView.addView(ballGlyph, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        controlsExpanded = new LinearLayout(app);
        controlsExpanded.setOrientation(LinearLayout.HORIZONTAL);
        controlsExpanded.setBackground(rounded(0xF2F2F5F9, 999, 0));
        controlsExpanded.setPadding(dp(4), dp(2), dp(4), dp(2));
        controlsExpanded.addView(controlButton("收", new Runnable() {
            public void run() { if (winLp != null) collapseInternal(); }
        }));
        controlsExpanded.addView(controlButton("全", new Runnable() {
            public void run() { enterFullscreenInternal(); }
        }));
        controlsExpanded.addView(controlButton("关", new Runnable() {
            public void run() {
                dismissedDisplayId = displayId;
                collapsed = false;
                hideWindowInternal();
            }
        }));
        FrameLayout.LayoutParams ceLp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT);
        ceLp.gravity = Gravity.TOP | Gravity.END;
        ceLp.setMargins(0, dp(12), dp(12), 0);
        rootView.addView(controlsExpanded, ceLp);

        controlsFull = new LinearLayout(app);
        controlsFull.setOrientation(LinearLayout.HORIZONTAL);
        controlsFull.setBackground(rounded(0xF2F2F5F9, 999, 0));
        controlsFull.setPadding(dp(4), dp(2), dp(4), dp(2));
        controlsFull.addView(controlButton("退", new Runnable() {
            public void run() { exitFullscreenInternal(); }
        }));
        controlsFull.addView(controlButton("收", new Runnable() {
            public void run() {
                exitFullscreenInternal();
                if (winLp != null) collapseInternal();
            }
        }));
        controlsFull.addView(controlButton("关", new Runnable() {
            public void run() {
                dismissedDisplayId = displayId;
                collapsed = false;
                hideWindowInternal();
            }
        }));
        FrameLayout.LayoutParams cfLp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT);
        cfLp.gravity = Gravity.TOP | Gravity.END;
        cfLp.setMargins(0, dp(14), dp(12), 0);
        rootView.addView(controlsFull, cfLp);

        scaleDetector = new ScaleGestureDetector(app, new ScaleGestureDetector.SimpleOnScaleGestureListener() {
            public boolean onScale(ScaleGestureDetector detector) {
                try {
                    if (winLp == null || collapsed || fullscreen) return true;
                    int maxW = Math.max(dp(120), Math.round(app.getResources().getDisplayMetrics().widthPixels * 0.85f));
                    int w = Math.round(winLp.width * detector.getScaleFactor());
                    if (w < dp(120)) w = dp(120);
                    if (w > maxW) w = maxW;
                    previewScale = clampScale(w / (float) dp(230));
                    saveScale(previewScale);
                    winLp.width = w;
                    winLp.height = expandedHeight(w);
                    clampInternal();
                    updateLayout();
                } catch (Throwable ignored) {
                }
                return true;
            }
        });

        rootView.setOnTouchListener(new View.OnTouchListener() {
            public boolean onTouch(View v, MotionEvent e) {
                try {
                    if (winLp == null) return false;
                    if (fullscreen) return handleFullscreenTouch(e);
                    if (collapsed) return handleCollapsedTouch(e);
                    scaleDetector.onTouchEvent(e);
                    if (e.getPointerCount() >= 2 || scaleDetector.isInProgress()) return true;
                    return handleExpandedTouch(e);
                } catch (Throwable t) {
                    return false;
                }
            }
        });

        collapsed = true;
        fullscreen = false;
        winLp.width = dp(36);
        winLp.height = dp(48);
        winLp.x = ballXForDock();
        winLp.y = dp(120);
        showCollapsedViews();
    }

    private TextView controlButton(String label, final Runnable action) {
        TextView tv = new TextView(app);
        tv.setText(label);
        tv.setTextSize(12f);
        tv.setTextColor(0xFF12171E);
        tv.setGravity(Gravity.CENTER);
        tv.setClickable(true);
        tv.setFocusable(false);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(34), dp(34));
        lp.setMargins(dp(2), 0, dp(2), 0);
        tv.setLayoutParams(lp);
        tv.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                try {
                    action.run();
                } catch (Throwable ignored) {
                }
            }
        });
        return tv;
    }

    private void showCollapsedViews() {
        if (ballGlyph != null) ballGlyph.setVisibility(View.VISIBLE);
        if (imageArea != null) imageArea.setVisibility(View.GONE);
        if (controlsExpanded != null) controlsExpanded.setVisibility(View.GONE);
        if (controlsFull != null) controlsFull.setVisibility(View.GONE);
    }

    private void collapseInternal() {
        try {
            if (winLp == null) return;
            int screenW = app.getResources().getDisplayMetrics().widthPixels;
            if (!collapsed && winLp.width > dp(36) * 2) {
                previewDockLeft = (winLp.x + winLp.width / 2) < (screenW / 2);
            }
            saveDockLeft(previewDockLeft);
            if (fullscreen) applyFullscreenStyle(false);
            collapsed = true;
            fullscreen = false;
            showCollapsedViews();
            winLp.width = dp(36);
            winLp.height = dp(48);
            winLp.x = ballXForDock();
            clampInternal();
            updateLayout();
        } catch (Throwable ignored) {
        }
    }

    private void expandInternal() {
        try {
            if (winLp == null) return;
            int screenW = app.getResources().getDisplayMetrics().widthPixels;
            collapsed = false;
            fullscreen = false;
            if (ballGlyph != null) ballGlyph.setVisibility(View.GONE);
            if (imageArea != null) {
                imageArea.setVisibility(View.VISIBLE);
                applySmallStyle();
            }
            if (controlsExpanded != null) controlsExpanded.setVisibility(View.VISIBLE);
            if (controlsFull != null) controlsFull.setVisibility(View.GONE);
            int w = Math.round(dp(230) * previewScale);
            winLp.width = w;
            winLp.height = expandedHeight(w);
            winLp.x = previewDockLeft ? dp(8) : screenW - winLp.width - dp(8);
            int usable = usableHeight();
            if (winLp.y > usable - winLp.height) winLp.y = usable - winLp.height;
            if (winLp.y < 0) winLp.y = 0;
            clampInternal();
            updateLayout();
        } catch (Throwable ignored) {
        }
    }

    private void enterFullscreenInternal() {
        try {
            if (winLp == null || fullscreen) return;
            smallX = winLp.x;
            smallY = winLp.y;
            smallW = winLp.width;
            smallH = winLp.height;
            fullscreen = true;
            collapsed = false;
            applyFullscreenStyle(true);
            if (ballGlyph != null) ballGlyph.setVisibility(View.GONE);
            if (imageArea != null) imageArea.setVisibility(View.VISIBLE);
            if (controlsExpanded != null) controlsExpanded.setVisibility(View.GONE);
            if (controlsFull != null) controlsFull.setVisibility(View.VISIBLE);
            winLp.width = app.getResources().getDisplayMetrics().widthPixels;
            winLp.height = app.getResources().getDisplayMetrics().heightPixels;
            winLp.x = 0;
            winLp.y = 0;
            updateLayout();
        } catch (Throwable ignored) {
        }
    }

    private void exitFullscreenInternal() {
        try {
            if (winLp == null || !fullscreen) return;
            fullscreen = false;
            if (smallW > 0) {
                winLp.width = smallW;
                winLp.height = smallH;
                winLp.x = smallX;
                winLp.y = smallY;
            }
            applyFullscreenStyle(false);
            if (controlsFull != null) controlsFull.setVisibility(View.GONE);
            if (controlsExpanded != null && !collapsed) controlsExpanded.setVisibility(View.VISIBLE);
            clampInternal();
            updateLayout();
        } catch (Throwable ignored) {
        }
    }

    private void applySmallStyle() {
        if (imageArea != null) {
            imageArea.setPadding(dp(8), dp(8), dp(8), dp(8));
            imageArea.setBackground(rounded(0xCC0B1016, 12, 0));
        }
        if (imageView != null) imageView.setScaleType(ImageView.ScaleType.FIT_CENTER);
    }

    private void applyFullscreenStyle(boolean on) {
        if (imageArea != null) {
            if (on) {
                imageArea.setPadding(0, 0, 0, 0);
                imageArea.setBackground(rounded(0xFF000000, 0, 0));
            } else {
                imageArea.setPadding(dp(8), dp(8), dp(8), dp(8));
                imageArea.setBackground(rounded(0xCC0B1016, 12, 0));
            }
        }
        if (imageView != null) {
            imageView.setScaleType(on ? ImageView.ScaleType.FIT_XY : ImageView.ScaleType.FIT_CENTER);
        }
    }

    private void applyAspectInternal() {
        try {
            if (winLp == null || collapsed || fullscreen) return;
            int h = expandedHeight(winLp.width);
            if (winLp.height != h) {
                winLp.height = h;
                clampInternal();
                updateLayout();
            }
        } catch (Throwable ignored) {
        }
    }

    private void updateLayout() {
        try {
            if (rootView == null || wm == null || winLp == null) return;
            if (!rootView.isAttachedToWindow()) return;
            wm.updateViewLayout(rootView, winLp);
        } catch (Throwable ignored) {
        }
    }

    private void clampInternal() {
        try {
            if (winLp == null) return;
            if (fullscreen) {
                winLp.x = 0;
                winLp.y = 0;
                return;
            }
            int screenW = app.getResources().getDisplayMetrics().widthPixels;
            int usableH = usableHeight();
            if (collapsed) {
                int maxX = screenW - winLp.width + dp(12);
                int minX = -dp(12);
                if (winLp.x > maxX) winLp.x = maxX;
                if (winLp.x < minX) winLp.x = minX;
                if (winLp.y < 0) winLp.y = 0;
                if (winLp.y > usableH - winLp.height) winLp.y = usableH - winLp.height;
                return;
            }
            int maxW = Math.max(dp(120), Math.round(screenW * 0.85f));
            int maxH = Math.max(dp(110), Math.round(usableH * 0.7f));
            if (winLp.width > maxW) winLp.width = maxW;
            if (winLp.width < dp(120)) winLp.width = dp(120);
            if (winLp.height > maxH) winLp.height = maxH;
            if (winLp.height < dp(110)) winLp.height = dp(110);
            if (winLp.x > screenW - winLp.width) winLp.x = screenW - winLp.width;
            if (winLp.y > usableH - winLp.height) winLp.y = usableH - winLp.height;
            if (winLp.x < 0) winLp.x = 0;
            if (winLp.y < 0) winLp.y = 0;
        } catch (Throwable ignored) {
        }
    }

    private int expandedHeight(int width) {
        int screenH = app.getResources().getDisplayMetrics().heightPixels;
        int maxH = Math.round(screenH * 0.8f);
        int imgH = (vdW > 0 && vdH > 0) ? Math.round(width * (vdH / (float) vdW)) : dp(400);
        int minImg = dp(110);
        int maxImg = Math.max(minImg, maxH - dp(24));
        if (imgH < minImg) imgH = minImg;
        if (imgH > maxImg) imgH = maxImg;
        return imgH;
    }

    private int usableHeight() {
        int h = app.getResources().getDisplayMetrics().heightPixels - statusBarInset();
        return h > 0 ? h : app.getResources().getDisplayMetrics().heightPixels;
    }

    private int statusBarInset() {
        try {
            int id = app.getResources().getIdentifier("status_bar_height", "dimen", "android");
            if (id > 0) return app.getResources().getDimensionPixelSize(id);
        } catch (Throwable ignored) {
        }
        return 0;
    }

    private int ballXForDock() {
        int screenW = app.getResources().getDisplayMetrics().widthPixels;
        return previewDockLeft ? -dp(12) : screenW - dp(36) + dp(12);
    }

    private void snapBallToSide() {
        try {
            if (winLp == null || !collapsed) return;
            int screenW = app.getResources().getDisplayMetrics().widthPixels;
            previewDockLeft = (winLp.x + winLp.width / 2) < (screenW / 2);
            saveDockLeft(previewDockLeft);
            winLp.x = ballXForDock();
            clampInternal();
            updateLayout();
        } catch (Throwable ignored) {
        }
    }

    private void saveDockLeft(boolean left) {
        try {
            prefs().edit().putBoolean(OverlayPolicy.PREF_DOCK_LEFT, left).apply();
        } catch (Throwable ignored) {
        }
    }

    private void saveScale(float v) {
        try {
            prefs().edit().putFloat(OverlayPolicy.PREF_PREVIEW_SCALE, v).apply();
        } catch (Throwable ignored) {
        }
    }

    private static float clampScale(float v) {
        if (v < 0.6f) v = 0.6f;
        if (v > 2.2f) v = 2.2f;
        return v;
    }

    // ==================== 触摸 ====================

    private boolean handleCollapsedTouch(MotionEvent e) {
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                downRawX = e.getRawX();
                downRawY = e.getRawY();
                startLpX = winLp.x;
                startLpY = winLp.y;
                touchMoved = false;
                return true;
            case MotionEvent.ACTION_MOVE:
                float dx = e.getRawX() - downRawX;
                float dy = e.getRawY() - downRawY;
                if (Math.abs(dx) > dp(4) || Math.abs(dy) > dp(4)) touchMoved = true;
                if (touchMoved) {
                    winLp.x = Math.round(startLpX + dx);
                    winLp.y = Math.round(startLpY + dy);
                    clampInternal();
                    updateLayout();
                }
                return true;
            case MotionEvent.ACTION_UP:
                if (!touchMoved) expandInternal();
                else snapBallToSide();
                return true;
            default:
                return true;
        }
    }

    private boolean handleExpandedTouch(MotionEvent e) {
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                downRawX = e.getRawX();
                downRawY = e.getRawY();
                startLpX = winLp.x;
                startLpY = winLp.y;
                touchMoved = false;
                touchDownAt = System.currentTimeMillis();
                return true;
            case MotionEvent.ACTION_MOVE:
                if (e.getPointerCount() >= 2) return true;
                float dx = e.getRawX() - downRawX;
                float dy = e.getRawY() - downRawY;
                if (Math.abs(dx) > dp(4) || Math.abs(dy) > dp(4)) touchMoved = true;
                if (touchMoved) {
                    winLp.x = Math.round(startLpX + dx);
                    winLp.y = Math.round(startLpY + dy);
                    clampInternal();
                    updateLayout();
                }
                return true;
            case MotionEvent.ACTION_UP:
                if (!touchMoved && interact) forwardTap(e);
                return true;
            default:
                return true;
        }
    }

    private boolean handleFullscreenTouch(MotionEvent e) {
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                downRawX = e.getRawX();
                downRawY = e.getRawY();
                touchMoved = false;
                touchDownAt = System.currentTimeMillis();
                fwdPt0 = toDisplayXY(e.getX(), e.getY());
                return true;
            case MotionEvent.ACTION_MOVE:
                if (Math.abs(e.getRawX() - downRawX) > dp(8) || Math.abs(e.getRawY() - downRawY) > dp(8)) {
                    touchMoved = true;
                }
                return true;
            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_CANCEL:
                if (e.getActionMasked() == MotionEvent.ACTION_UP) {
                    float[] p1 = toDisplayXY(e.getX(), e.getY());
                    if (p1 != null && fwdPt0 != null) {
                        if (!touchMoved) {
                            lastForwardAt = System.currentTimeMillis();
                            coreGetAsync("/vscreen/tap?x=" + Math.round(p1[0]) + "&y=" + Math.round(p1[1]));
                        } else {
                            long dur = Math.min(1200L, Math.max(80L, System.currentTimeMillis() - touchDownAt));
                            lastForwardAt = System.currentTimeMillis();
                            coreGetAsync("/vscreen/swipe?x1=" + Math.round(fwdPt0[0])
                                    + "&y1=" + Math.round(fwdPt0[1])
                                    + "&x2=" + Math.round(p1[0]) + "&y2=" + Math.round(p1[1])
                                    + "&dur=" + dur);
                        }
                    }
                }
                fwdPt0 = null;
                return true;
            default:
                return true;
        }
    }

    private void forwardTap(MotionEvent e) {
        float[] p = toDisplayXY(e.getX(), e.getY());
        if (p == null) return;
        lastForwardAt = System.currentTimeMillis();
        coreGetAsync("/vscreen/tap?x=" + Math.round(p[0]) + "&y=" + Math.round(p[1]));
    }

    private float[] toDisplayXY(float x, float y) {
        try {
            if (imageArea == null || vdW <= 0 || vdH <= 0) return null;
            int iw = imageArea.getWidth();
            int ih = imageArea.getHeight();
            if (iw <= 0 || ih <= 0) return null;
            float vx = x - imageArea.getLeft();
            float vy = y - imageArea.getTop();
            if (fullscreen) {
                float dxf = vx * vdW / Math.max(1f, iw);
                float dyf = vy * vdH / Math.max(1f, ih);
                if (dxf < 0 || dyf < 0 || dxf > vdW || dyf > vdH) return null;
                return new float[]{dxf, dyf};
            }
            float scale = Math.min(iw / (float) vdW, ih / (float) vdH);
            if (scale <= 0) return null;
            float dw = vdW * scale;
            float dh = vdH * scale;
            float ox = (iw - dw) / 2f;
            float oy = (ih - dh) / 2f;
            float dx = (vx - ox) / scale;
            float dy = (vy - oy) / scale;
            if (dx < 0 || dy < 0 || dx > vdW || dy > vdH) return null;
            return new float[]{dx, dy};
        } catch (Throwable t) {
            return null;
        }
    }

    private void coreGetAsync(final String path) {
        new Thread(new Runnable() {
            public void run() {
                try {
                    VscreenCore.coreGet(app, path, 6000);
                } catch (Throwable ignored) {
                }
            }
        }, "vscreen-touch").start();
    }

    // ==================== 小工具 ====================

    private GradientDrawable rounded(int color, int radiusDp, int strokeColor) {
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(color);
        bg.setCornerRadius(dp(radiusDp));
        if (strokeColor != 0) bg.setStroke(dp(1), strokeColor);
        return bg;
    }

    private int dp(int v) {
        return Math.round(v * app.getResources().getDisplayMetrics().density);
    }

    private static int intVal(Object v, int fallback) {
        if (v instanceof Long) return ((Long) v).intValue();
        if (v instanceof Integer) return ((Integer) v).intValue();
        if (v instanceof Double) return ((Double) v).intValue();
        if (v instanceof Number) return ((Number) v).intValue();
        return fallback;
    }

    private static boolean boolVal(Object v, boolean fallback) {
        if (v instanceof Boolean) return ((Boolean) v).booleanValue();
        return fallback;
    }
}

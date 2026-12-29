package com.deepseek.harness.platform;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import com.deepseek.harness.R;
import com.deepseek.harness.i18n.NativeText;
import com.deepseek.harness.app.EngineEnvironment;
import com.deepseek.harness.app.EngineSupervisor;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.upgrade.PayloadLayout;
import com.deepseek.harness.web.ShellActivity;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.util.HashSet;
import java.util.Map;

/**
 * 桌宠悬浮窗：浮球 + 状态面板 + 流体云（AI 回复卡）+ 虚拟屏预览开关。
 *
 * 与旧壳 OverlayService（244KB）相比只搬了用户会点到的那部分：
 *  - 浮球（点击开/关面板，可拖动）；
 *  - 面板（引擎/悬浮屏状态、打开应用、流体云开关、预览开关、刷新、销毁屏）；
 *  - 流体云（开启后扫描会话写入锁，读最新 AI 回复飘一张卡）；
 *  - 虚拟屏预览开关与 /dsh/vscreen-preview 同源，窗口在 VscreenPreviewController。
 * 没搬：气泡台词/余额、面板内聊天输入（发消息/读回复全在网页里做）、语音、能力卡片。
 *
 * 旧壳用麦克风前台类型保活是错配，这里保持 specialUse。
 */
public final class OverlayService extends Service {

    public static volatile boolean isRunning = false;
    public static volatile boolean visible = false;

    private static OverlayService instance = null;
    private static volatile boolean pendingReveal = false;
    private static volatile boolean pendingPanelShow = false;
    private static volatile boolean pendingPanelRefresh = false;

    private static final String CHANNEL_ID = "dsh_overlay";
    private static final int NOTIF_ID = 2;
    private static final long CARD_HOLD_MS = 4000L;
    private static final int CARD_MAX_CHARS = 2000;
    private static final int MAX_REPLY_OUTPUT_CHARS = 512 * 1024;

    private WindowManager wm;
    private View ball;
    private WindowManager.LayoutParams lp;

    private LinearLayout panelView;
    private WindowManager.LayoutParams panelLp;
    private volatile boolean panelVisible = false;
    private TextView panelStatusText;
    private TextView panelVscreenText;
    private LinearLayout petModes;
    private Button fluidBtn;
    private Button previewBtn;
    private Button destroyBtn;

    private View cardView;
    private WindowManager.LayoutParams cardLp;
    private TextView cardText;
    private volatile boolean cardVisible = false;
    private volatile boolean cardAutoShow = true;
    private volatile boolean cardStreaming = false;
    private volatile boolean cardFetching = false;
    private volatile String lastBroadcastHash = null;
    private volatile String lastReplyText = null;

    private Handler handler;
    private Thread probeThread;
    private volatile boolean probing = false;
    private volatile File cachedNode;

    private int startX;
    private int startY;
    private int startRawX;
    private int startRawY;
    private boolean moved;

    private final Runnable cardHider = new Runnable() {
        public void run() { hideCard(); }
    };

    public static void show(Context ctx) {
        Intent i = new Intent(ctx, OverlayService.class);
        if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
        else ctx.startService(i);
    }

    public static void hide(Context ctx) {
        ctx.stopService(new Intent(ctx, OverlayService.class));
    }

    public static void setWanted(Context ctx, boolean wanted) {
        try {
            ctx.getSharedPreferences(OverlayPolicy.PREFS, Context.MODE_PRIVATE)
                    .edit().putBoolean(OverlayPolicy.PREF_OVERLAY_WANTED, wanted).apply();
        } catch (Throwable ignored) {
        }
    }

    /** App 启动/重启后按用户上次意图恢复浮球（旧 MainActivity 的语义）。 */
    public static void restoreIfWanted(Context ctx) {
        try {
            boolean wanted = ctx.getSharedPreferences(OverlayPolicy.PREFS, Context.MODE_PRIVATE)
                    .getBoolean(OverlayPolicy.PREF_OVERLAY_WANTED, false);
            if (!wanted || isRunning) return;
            if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(ctx)) return;
            show(ctx);
        } catch (Throwable ignored) {
        }
    }

    /** 语言偏好切换后重刷常驻通知与渠道名；服务没起来时什么都不做。 */
    public static void refreshNotificationLanguage() {
        final OverlayService svc = instance;
        if (svc == null || svc.handler == null) return;
        svc.handler.post(new Runnable() {
            public void run() {
                try {
                    if (instance == null) return;
                    instance.attachNotification();
                } catch (Throwable ignored) {
                }
            }
        });
    }

    @Override
    public void onCreate() {
        super.onCreate();
        isRunning = true;
        instance = this;
        handler = new Handler(Looper.getMainLooper());
        loadPrefs();
        attachNotification();
        addBall();
        if (pendingReveal) {
            pendingReveal = false;
            revealInternal();
        }
        if (pendingPanelShow) {
            boolean show = pendingPanelShow;
            boolean refresh = pendingPanelRefresh;
            pendingPanelShow = false;
            pendingPanelRefresh = false;
            if (show) {
                showPanel();
                if (refresh) refreshPanel();
            } else {
                hidePanel();
            }
        }
        startProbes();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        return START_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        probing = false;
        Thread t = probeThread;
        probeThread = null;
        if (t != null) t.interrupt();
        if (handler != null) {
            handler.removeCallbacks(cardHider);
        }
        removeBall();
        hidePanel();
        hideCard();
        if (instance == this) instance = null;
        isRunning = false;
        visible = false;
        super.onDestroy();
    }

    private void loadPrefs() {
        try {
            SharedPreferences sp = getSharedPreferences(OverlayPolicy.PREFS, MODE_PRIVATE);
            cardAutoShow = sp.getBoolean(OverlayPolicy.PREF_FLUID, true);
            lastBroadcastHash = sp.getString(OverlayPolicy.PREF_LAST_BCAST, null);
        } catch (Throwable ignored) {
        }
    }

    // ==================== 通知 & 浮球 ====================

    private void attachNotification() {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            Notification.Builder b;
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationChannel ch = new NotificationChannel(CHANNEL_ID, NativeText.translateString(this, "悬浮窗"),
                        NotificationManager.IMPORTANCE_MIN);
                nm.createNotificationChannel(ch);
                b = new Notification.Builder(this, CHANNEL_ID);
            } else {
                b = new Notification.Builder(this);
            }
            b.setContentTitle(NativeText.translateString(this, "DeepSeek Harness 悬浮球"))
                    .setContentText(NativeText.translateString(this, "点浮球开面板 · 点面板「打开应用」回应用"))
                    .setSmallIcon(R.drawable.ic_stat_engine)
                    .setOngoing(true);
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(NOTIF_ID, b.build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else {
                startForeground(NOTIF_ID, b.build());
            }
        } catch (Throwable t) {
            try {
                startForeground(NOTIF_ID, new Notification.Builder(this).setSmallIcon(R.drawable.ic_stat_engine)
                        .setContentTitle("DeepSeek Harness").setContentText(
                                NativeText.translateString(this, "悬浮球运行中")).build());
            } catch (Throwable ignored) {
            }
        }
    }

    private View createBall() {
        try {
            return new OrcaView(this);
        } catch (IOException | RuntimeException | OutOfMemoryError unavailable) {
            // The panel must remain reachable even if the atlas cannot be decoded.
            TextView v = new TextView(this);
            v.setText("鲸");
            v.setTextColor(Color.WHITE);
            v.setTextSize(16f);
            v.setGravity(Gravity.CENTER);
            GradientDrawable bg = new GradientDrawable();
            bg.setShape(GradientDrawable.OVAL);
            bg.setColor(0xE61E7FFF);
            v.setBackground(bg);
            return v;
        }
    }

    private void addBall() {
        try {
            if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(this)) return;
            wm = (WindowManager) getSystemService(WINDOW_SERVICE);
            if (wm == null) return;
            View v = createBall();
            v.setContentDescription("桌宠，打开或收起状态面板");
            v.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View view) {
                    if (view instanceof OrcaView) ((OrcaView) view).greet();
                    togglePanel();
                }
            });

            lp = new WindowManager.LayoutParams();
            lp.type = overlayWindowType();
            lp.format = PixelFormat.TRANSLUCENT;
            lp.flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE;
            lp.gravity = Gravity.TOP | Gravity.START;
            lp.width = dp(48);
            lp.height = dp(48);
            lp.x = dp(8);
            lp.y = dp(240);

            final int slop = dp(6);
            v.setOnTouchListener(new View.OnTouchListener() {
                public boolean onTouch(View view, MotionEvent event) {
                    switch (event.getAction()) {
                        case MotionEvent.ACTION_DOWN:
                            startRawX = (int) event.getRawX();
                            startRawY = (int) event.getRawY();
                            startX = lp.x;
                            startY = lp.y;
                            moved = false;
                            return true;
                        case MotionEvent.ACTION_MOVE:
                            int dx = (int) event.getRawX() - startRawX;
                            int dy = (int) event.getRawY() - startRawY;
                            if (Math.abs(dx) > slop || Math.abs(dy) > slop) moved = true;
                            if (moved) {
                                lp.x = startX + dx;
                                lp.y = startY + dy;
                                try {
                                    wm.updateViewLayout(view, lp);
                                } catch (Throwable ignored) {
                                }
                            }
                            return true;
                        case MotionEvent.ACTION_UP:
                            if (!moved) view.performClick();
                            return true;
                        case MotionEvent.ACTION_CANCEL:
                            moved = true;
                            return true;
                        default:
                            return false;
                    }
                }
            });
            wm.addView(v, lp);
            ball = v;
            visible = true;
        } catch (Throwable ignored) {
            visible = false;
        }
    }

    private void removeBall() {
        try {
            if (wm != null && ball != null) wm.removeView(ball);
        } catch (Throwable ignored) {
        }
        ball = null;
        visible = false;
    }

    private void revealInternal() {
        try {
            if (ball == null) addBall();
            if (ball != null) {
                ball.setVisibility(View.VISIBLE);
                ball.setAlpha(1f);
                ball.setScaleX(1f);
                ball.setScaleY(1f);
                if (lp != null) {
                    lp.alpha = 1f;
                    try {
                        wm.updateViewLayout(ball, lp);
                    } catch (Throwable ignored) {
                    }
                }
                visible = true;
            }
        } catch (Throwable ignored) {
        }
    }

    // ==================== 面板 ====================

    private void buildPanel() {
        panelView = new LinearLayout(this);
        panelView.setOrientation(LinearLayout.VERTICAL);
        panelView.setPadding(dp(14), dp(12), dp(14), dp(12));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xF0141C26);
        bg.setCornerRadius(dp(16));
        bg.setStroke(dp(1), 0x33FFFFFF);
        panelView.setBackground(bg);

        TextView title = new TextView(this);
        title.setText("DSH 桌宠");
        title.setTextColor(0xFF7FD4FF);
        title.setTextSize(15f);
        panelView.addView(title);

        panelStatusText = new TextView(this);
        panelStatusText.setText("状态：检测中…");
        panelStatusText.setTextColor(Color.WHITE);
        panelStatusText.setTextSize(12f);
        panelStatusText.setSingleLine(true);
        panelStatusText.setEllipsize(TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        slp.topMargin = dp(6);
        panelStatusText.setLayoutParams(slp);
        panelView.addView(panelStatusText);

        panelVscreenText = new TextView(this);
        panelVscreenText.setText("悬浮屏：未运行 · 预览：关");
        panelVscreenText.setTextColor(0xFFC8D6E5);
        panelVscreenText.setTextSize(12f);
        panelVscreenText.setSingleLine(true);
        panelVscreenText.setEllipsize(TextUtils.TruncateAt.END);
        panelView.addView(panelVscreenText);

        petModes = new LinearLayout(this);
        panelView.addView(petModes);
        String[] names = {"分离", "合一", "循环"};
        for (int i = 0; i < names.length; i++) {
            final int mode = i;
            Button button = addPanelButton(petModes, names[i], new Runnable() {
                @Override public void run() {
                    if (ball instanceof OrcaView) {
                        ((OrcaView) ball).select(mode);
                        hidePanel();
                    }
                }
            });
            button.setMinimumHeight(dp(48));
            button.setContentDescription("阴阳鱼" + names[i]);
        }

        LinearLayout row1 = new LinearLayout(this);
        row1.setOrientation(LinearLayout.HORIZONTAL);
        panelView.addView(row1);
        addPanelButton(row1, "打开应用", new Runnable() {
            public void run() {
                hidePanel();
                openApp();
            }
        });
        addPanelButton(row1, "收起", new Runnable() {
            public void run() { hidePanel(); }
        });

        LinearLayout row2 = new LinearLayout(this);
        row2.setOrientation(LinearLayout.HORIZONTAL);
        panelView.addView(row2);
        fluidBtn = addPanelButton(row2, "关流体云", new Runnable() {
            public void run() {
                if (!cardAutoShow && !replyReaderAvailable(OverlayService.this)) {
                    toast("流体云不可用：内置 node 未就绪（payload 尚未装好）");
                    return;
                }
                setFluid(!cardAutoShow);
            }
        });
        previewBtn = addPanelButton(row2, "开悬浮屏预览", new Runnable() {
            public void run() {
                VscreenPreviewController preview = PlatformHost.get(OverlayService.this).vscreenPreview();
                String error = preview.setWanted(!preview.isWanted());
                if (error != null) toast(error);
                refreshPanelDynamicRows();
                if (cardAutoShow) probeCard();
            }
        });

        LinearLayout row3 = new LinearLayout(this);
        row3.setOrientation(LinearLayout.HORIZONTAL);
        panelView.addView(row3);
        addPanelButton(row3, "刷新", new Runnable() {
            public void run() {
                refreshPanelDynamicRows();
                if (cardAutoShow) probeCard();
            }
        });
        destroyBtn = addPanelButton(row3, "销毁虚拟屏", new Runnable() {
            public void run() {
                VscreenPreviewController preview = PlatformHost.get(OverlayService.this).vscreenPreview();
                preview.destroyVscreen();
                refreshPanelDynamicRows();
            }
        });
        destroyBtn.setVisibility(View.GONE);
    }

    private Button addPanelButton(LinearLayout row, String text, final Runnable action) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(12f);
        b.setTextColor(Color.WHITE);
        b.setPadding(0, 0, 0, 0);
        b.setMinWidth(0);
        b.setMinHeight(0);
        b.setMinimumWidth(0);
        b.setMinimumHeight(0);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0x33FFFFFF);
        bg.setCornerRadius(dp(9));
        b.setBackground(bg);
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(
                0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        blp.setMargins(dp(3), dp(4), dp(3), 0);
        b.setLayoutParams(blp);
        b.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                try {
                    action.run();
                } catch (Throwable ignored) {
                }
            }
        });
        row.addView(b);
        return b;
    }

    private void showPanel() {
        try {
            if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(this)) return;
            if (wm == null) wm = (WindowManager) getSystemService(WINDOW_SERVICE);
            if (wm == null) return;
            if (panelView == null) buildPanel();
            if (panelLp == null) {
                panelLp = new WindowManager.LayoutParams(dp(292), WindowManager.LayoutParams.WRAP_CONTENT,
                        overlayWindowType(),
                        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                                | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                        PixelFormat.TRANSLUCENT);
                panelLp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
                panelLp.y = dp(120);
            }
            petModes.setVisibility(ball instanceof OrcaView ? View.VISIBLE : View.GONE);
            if (ball instanceof OrcaView) {
                int current = ((OrcaView) ball).mode();
                for (int i = 0; i < petModes.getChildCount(); i++) {
                    Button b = (Button) petModes.getChildAt(i);
                    b.setSelected(i == current);
                    b.setTextColor(i == current ? 0xFF082744 : Color.WHITE);
                    int color = i == current ? 0xFFBDEFFF : 0x33FFFFFF;
                    if (b.getBackground() instanceof GradientDrawable) {
                        ((GradientDrawable) b.getBackground()).setColor(color);
                    } else b.setBackgroundColor(color);
                }
            }
            refreshPanelDynamicRows();
            if (!panelVisible) {
                try {
                    wm.addView(panelView, panelLp);
                } catch (Throwable t) {
                    panelVisible = false;
                    return;
                }
            }
            panelVisible = true;
        } catch (Throwable ignored) {
        }
    }

    private void hidePanel() {
        try {
            if (wm != null && panelView != null && panelVisible) wm.removeView(panelView);
        } catch (Throwable ignored) {
        }
        panelVisible = false;
    }

    private void togglePanel() {
        if (panelVisible) hidePanel();
        else showPanel();
    }

    private void refreshPanel() {
        refreshPanelDynamicRows();
    }

    private void refreshPanelDynamicRows() {
        try {
            if (panelView == null) return;
            panelStatusText.setText("状态：" + (engineUp(this) ? "引擎运行中 ✓" : "引擎未运行"));
            VscreenPreviewController preview = PlatformHost.get(this).vscreenPreview();
            boolean running = preview.isVscreenRunning();
            panelVscreenText.setText("悬浮屏：" + (running ? "运行中" : "未运行")
                    + " · 预览：" + NativeText.translateString(this, preview.isWanted() ? "开" : "关"));
            if (fluidBtn != null) fluidBtn.setText(cardAutoShow ? "关流体云" : "开流体云");
            if (previewBtn != null) previewBtn.setText(preview.isWanted() ? "关悬浮屏预览" : "开悬浮屏预览");
            if (destroyBtn != null) destroyBtn.setVisibility(running ? View.VISIBLE : View.GONE);
        } catch (Throwable ignored) {
        }
    }

    // ==================== 流体云 ====================

    private void startProbes() {
        if (probing) return;
        probing = true;
        probeThread = new Thread(new Runnable() {
            public void run() {
                while (probing && isRunning) {
                    try {
                        if (cardAutoShow) probeCard();
                        if (panelVisible) {
                            handler.post(new Runnable() {
                                public void run() { refreshPanelDynamicRows(); }
                            });
                        }
                        Thread.sleep(2000L);
                    } catch (InterruptedException interrupted) {
                        break;
                    } catch (Throwable ignored) {
                    }
                }
            }
        }, "overlay-probe");
        probeThread.setDaemon(true);
        probeThread.start();
    }

    private void probeCard() {
        if (cardFetching) return;
        cardFetching = true;
        new Thread(new Runnable() {
            public void run() {
                try {
                    HashSet<String> sessions = scanActiveSessions();
                    boolean active = sessions != null && !sessions.isEmpty();
                    if (!active) {
                        if (cardVisible && cardStreaming) {
                            cardStreaming = false;
                            handler.postDelayed(cardHider, CARD_HOLD_MS);
                        }
                        return;
                    }
                    handler.removeCallbacks(cardHider);
                    String sid = null;
                    if (sessions != null) sid = sessionIdFromDir(sessions.iterator().next());
                    Map<String, Object> reply = readReply(sid);
                    String text = reply == null ? null : asString(reply.get("reply"));
                    if (text == null || text.isEmpty()) return;
                    String hash = String.valueOf(text.hashCode());
                    if (hash.equals(lastBroadcastHash)) return;
                    lastBroadcastHash = hash;
                    persistLastBroadcast(hash);
                    lastReplyText = text;
                    cardStreaming = true;
                    if (!cardAutoShow || !isRunning) return;
                    handler.post(new Runnable() {
                        public void run() {
                            String t = lastReplyText;
                            if (t != null && !t.isEmpty()) showCard(t);
                        }
                    });
                } catch (Throwable ignored) {
                } finally {
                    cardFetching = false;
                }
            }
        }, "overlay-card").start();
    }

    private void setFluid(boolean on) {
        cardAutoShow = on;
        try {
            getSharedPreferences(OverlayPolicy.PREFS, MODE_PRIVATE).edit()
                    .putBoolean(OverlayPolicy.PREF_FLUID, on).apply();
        } catch (Throwable ignored) {
        }
        if (!on) {
            cardStreaming = false;
            final OverlayService self = this;
            handler.post(new Runnable() {
                public void run() { self.hideCard(); }
            });
        } else {
            // 旧壳的行为：开启时清掉内容指纹并立刻试一次，避免"关了再开没反应"。
            lastBroadcastHash = null;
            persistLastBroadcast("");
            handler.removeCallbacks(cardHider);
            probeCard();
        }
        final OverlayService self2 = this;
        handler.post(new Runnable() {
            public void run() { self2.refreshPanelDynamicRows(); }
        });
    }

    private void persistLastBroadcast(String hash) {
        try {
            getSharedPreferences(OverlayPolicy.PREFS, MODE_PRIVATE).edit()
                    .putString(OverlayPolicy.PREF_LAST_BCAST, hash).apply();
        } catch (Throwable ignored) {
        }
    }

    private void buildCard() {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(12), dp(10), dp(12), dp(10));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xF01B2430);
        bg.setCornerRadius(dp(16));
        bg.setStroke(dp(1), 0x33FFFFFF);
        card.setBackground(bg);

        TextView title = new TextView(this);
        title.setText("DSH 流体云");
        title.setTextColor(0xFF7FD4FF);
        title.setTextSize(11f);
        card.addView(title);

        TextView body = new TextView(this);
        body.setTextColor(Color.WHITE);
        body.setTextSize(13f);
        body.setLineSpacing(dp(2), 1f);
        body.setMaxLines(10);
        body.setEllipsize(TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        blp.topMargin = dp(4);
        body.setLayoutParams(blp);
        card.addView(body);
        card.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { hideCard(); }
        });
        cardText = body;
        cardView = card;
        cardLp = new WindowManager.LayoutParams(
                Math.max(dp(200), getResources().getDisplayMetrics().widthPixels - dp(32)),
                WindowManager.LayoutParams.WRAP_CONTENT,
                overlayWindowType(),
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT);
        cardLp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        cardLp.y = dp(76);
    }

    private void showCard(String text) {
        try {
            if (text == null || text.isEmpty() || !cardAutoShow || !isRunning) return;
            if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(this)) return;
            if (wm == null) wm = (WindowManager) getSystemService(WINDOW_SERVICE);
            if (wm == null) return;
            if (cardView == null) buildCard();
            if (cardText != null) cardText.setText(cleanReply(text));
            handler.removeCallbacks(cardHider);
            if (!cardVisible) {
                try {
                    wm.addView(cardView, cardLp);
                    cardVisible = true;
                } catch (Throwable t) {
                    cardVisible = false;
                }
            } else {
                try {
                    wm.updateViewLayout(cardView, cardLp);
                } catch (Throwable ignored) {
                }
            }
        } catch (Throwable ignored) {
        }
    }

    private void hideCard() {
        try {
            if (handler != null) handler.removeCallbacks(cardHider);
            if (wm != null && cardView != null) wm.removeView(cardView);
        } catch (Throwable ignored) {
        }
        cardView = null;
        cardText = null;
        cardVisible = false;
    }

    private static String cleanReply(String text) {
        String s = text.replace("**", "").replace("`", "");
        if (s.length() > CARD_MAX_CHARS) s = s.substring(0, CARD_MAX_CHARS) + "…";
        return s;
    }

    // ==================== 会话扫描 / 读回复 ====================

    private HashSet<String> scanActiveSessions() {
        HashSet<String> out = new HashSet<String>();
        try {
            File[] procs = new File("/proc").listFiles();
            if (procs == null) return out;
            for (File d : procs) {
                String name = d.getName();
                if (name == null || name.isEmpty() || !Character.isDigit(name.charAt(0))) continue;
                File fdDir = new File(d, "fd");
                String[] fds;
                try {
                    fds = fdDir.list();
                } catch (Throwable t) {
                    fds = null;
                }
                if (fds == null) continue;
                for (String fd : fds) {
                    String target;
                    try {
                        target = new File(fdDir, fd).getCanonicalPath();
                    } catch (Throwable t) {
                        continue;
                    }
                    if (target.indexOf("/dshhome/sessions/") < 0) continue;
                    if (!target.endsWith("/session.lock")) continue;
                    out.add(target.substring(0, target.lastIndexOf('/')));
                }
            }
        } catch (Throwable ignored) {
        }
        return out;
    }

    private static String sessionIdFromDir(String dir) {
        if (dir == null) return null;
        int i = dir.lastIndexOf("/session-");
        if (i < 0) return null;
        String id = dir.substring(i + "/session-".length());
        return id.isEmpty() ? null : id;
    }

    /** 读会话最后一条回复的 node 脚本；从文件尾有界扫描，实现在 OverlayReplyScript。 */
    private static String readReplyJs() {
        return OverlayReplyScript.js();
    }

    private File ensureReadReplyScript() {
        try {
            File f = new File(getCacheDir(), "ovl-readreply.js");
            byte[] want = readReplyJs().getBytes("UTF-8");
            if (!f.exists() || f.length() != want.length) {
                FileOutputStream os = new FileOutputStream(f);
                try {
                    os.write(want);
                } finally {
                    try {
                        os.close();
                    } catch (Throwable ignored) {
                    }
                }
            }
            f.setReadable(true, false);
            return f;
        } catch (Throwable t) {
            return null;
        }
    }

    private File nodeFile() {
        File f = cachedNode;
        if (f != null && f.isFile()) return f;
        File located = locateNode(this);
        if (located != null) cachedNode = located;
        return located;
    }

    /** 新壳的 payload 在 files/payload/gen/<id>，没有 current 指针时退回旧布局。 */
    public static File locateNode(Context ctx) {
        try {
            File filesDir = ctx.getFilesDir();
            File payload = PayloadLayout.resolveRuntimeRoot(filesDir, new File(filesDir, "payload"));
            File node = new File(payload, "runtime/bin/node");
            if (node.isFile()) return node;
            File legacy = new File(filesDir, "payload/runtime/bin/node");
            if (legacy.isFile()) return legacy;
        } catch (Throwable ignored) {
        }
        return null;
    }

    /** 流体云能不能真的读到回复（就是内置 node 在不在）。 */
    public static boolean replyReaderAvailable(Context ctx) {
        return locateNode(ctx) != null;
    }

    /** 阻塞读会话文件，必须在后台线程调用；失败返回 null。 */
    private Map<String, Object> readReply(String sessionId) {
        File node = nodeFile();
        File script = ensureReadReplyScript();
        if (node == null || script == null) return null;
        Process p = null;
        try {
            File payload = node.getParentFile().getParentFile().getParentFile();
            java.util.List<String> cmd = new java.util.ArrayList<String>();
            cmd.add(node.getAbsolutePath());
            cmd.add(script.getAbsolutePath());
            cmd.add(new File(EngineEnvironment.dshHome(this), "sessions").getAbsolutePath());
            cmd.add(sessionId == null ? "" : sessionId);
            ProcessBuilder pb = new ProcessBuilder(cmd);
            java.util.Map<String, String> env = pb.environment();
            File lib = new File(payload, "runtime/lib");
            if (lib.isDirectory()) env.put("LD_LIBRARY_PATH", lib.getAbsolutePath());
            File ossl = new File(payload, "runtime/etc/openssl.cnf");
            if (ossl.exists()) env.put("OPENSSL_CONF", ossl.getAbsolutePath());
            env.put("NODE_NO_WARNINGS", "1");
            p = pb.start();
            final InputStream err = p.getErrorStream();
            new Thread(new Runnable() {
                public void run() {
                    try {
                        byte[] b = new byte[1024];
                        while (err.read(b) > 0) {
                            // 丢弃 stderr，避免管道写满卡死 node
                        }
                    } catch (Throwable ignored) {
                    }
                }
            }, "ovl-reply-err").start();
            // 脚本输出是单行 JSON；回复已被限制到 MAX_TEXT，这里再设一个总字符上限，
            // 避免脚本异常输出大 JSON 时在 Java 侧重新变成无界字符串。
            final Process watched = p;
            Thread watchdog = new Thread(new Runnable() {
                public void run() {
                    try {
                        if (!watched.waitFor(20, java.util.concurrent.TimeUnit.SECONDS)) watched.destroy();
                    } catch (Throwable ignored) {
                    }
                }
            }, "ovl-reply-wait");
            watchdog.setDaemon(true);
            watchdog.start();
            StringBuilder out = new StringBuilder();
            InputStream stdout = p.getInputStream();
            InputStreamReader reader = new InputStreamReader(stdout, "UTF-8");
            try {
                char[] cbuf = new char[4096];
                int n;
                while ((n = reader.read(cbuf)) > 0) {
                    if (out.length() + n > MAX_REPLY_OUTPUT_CHARS) {
                        p.destroy();
                        return null;
                    }
                    out.append(cbuf, 0, n);
                }
            } finally {
                try { reader.close(); } catch (Throwable ignored) {}
                try { stdout.close(); } catch (Throwable ignored) {}
            }
            String text = out.toString().trim();
            int nl = text.lastIndexOf('\n');
            if (nl >= 0) text = text.substring(nl + 1);
            if (text.isEmpty()) return null;
            return MiniJson.parseObject(text);
        } catch (Throwable t) {
            return null;
        } finally {
            if (p != null) {
                try {
                    p.destroy();
                } catch (Throwable ignored) {
                }
            }
        }
    }

    private static String asString(Object v) {
        return v instanceof String ? (String) v : null;
    }

    // ==================== 桥接口（与旧壳同签名） ====================

    public static String togglePanelFromBridge(final boolean show, final boolean refresh) {
        final OverlayService s = instance;
        if (s == null) {
            pendingPanelShow = show;
            pendingPanelRefresh = refresh;
            return "{\"ok\":true,\"queued\":true,\"show\":" + show + "}";
        }
        try {
            s.handler.post(new Runnable() {
                public void run() {
                    try {
                        if (show) {
                            s.showPanel();
                            if (refresh) s.refreshPanel();
                        } else {
                            s.hidePanel();
                        }
                    } catch (Throwable ignored) {
                    }
                }
            });
            return "{\"ok\":true,\"queued\":true,\"show\":" + show + "}";
        } catch (Throwable t) {
            return "{\"ok\":false,\"error\":\"" + String.valueOf(t.getMessage()).replace("\"", "'") + "\"}";
        }
    }

    public static String reshowFromBridge() {
        final OverlayService s = instance;
        if (s == null) {
            pendingReveal = true;
            return "{\"ok\":true,\"queued\":true,\"starting\":true}";
        }
        try {
            s.handler.post(new Runnable() {
                public void run() { s.revealInternal(); }
            });
            return "{\"ok\":true,\"queued\":true}";
        } catch (Throwable t) {
            return "{\"ok\":false,\"error\":\"" + String.valueOf(t.getMessage()).replace("\"", "'") + "\"}";
        }
    }

    public static boolean fluidOn() {
        OverlayService s = instance;
        return s != null && s.cardAutoShow;
    }

    public static boolean setFluidFromBridge(boolean on) {
        OverlayService s = instance;
        if (s == null) return false;
        s.setFluid(on);
        return s.cardAutoShow;
    }

    public static boolean vscreenOn() {
        OverlayService s = instance;
        if (s == null) return false;
        try {
            return s.getSharedPreferences(OverlayPolicy.PREFS, MODE_PRIVATE)
                    .getBoolean(OverlayPolicy.PREF_VSCREEN, false);
        } catch (Throwable ignored) {
            return false;
        }
    }

    public static boolean setVscreenFromBridge(boolean on) {
        OverlayService s = instance;
        if (s == null) return false;
        String error = PlatformHost.get(s).vscreenPreview().setWanted(on);
        if (error != null) s.toast(error);
        return vscreenOn();
    }

    public static boolean panelVisible() {
        OverlayService s = instance;
        return s != null && s.panelVisible;
    }

    public static boolean cardVisible() {
        OverlayService s = instance;
        return s != null && s.cardVisible;
    }

    public static boolean cardStreaming() {
        OverlayService s = instance;
        return s != null && s.cardStreaming;
    }

    private void toast(String msg) {
        try {
            com.deepseek.harness.i18n.NativeText.toast(getApplicationContext(), msg, Toast.LENGTH_SHORT);
        } catch (Throwable ignored) {
        }
    }

    private void openApp() {
        try {
            Intent i = new Intent(this, ShellActivity.class)
                    .setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Throwable ignored) {
        }
    }

    private int overlayWindowType() {
        if (Build.VERSION.SDK_INT >= 26) return WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY;
        return WindowManager.LayoutParams.TYPE_PHONE;
    }

    private int dp(int value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    /** /overlay status 的 engineUp 近似判据。 */
    public static boolean engineUp(Context ctx) {
        try {
            return EngineSupervisor.get(ctx).state() == EngineSupervisor.State.READY;
        } catch (Throwable ignored) {
            return false;
        }
    }
}

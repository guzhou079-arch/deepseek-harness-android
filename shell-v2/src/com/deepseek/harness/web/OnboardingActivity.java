package com.deepseek.harness.web;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.DialogInterface;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import com.deepseek.harness.app.CoreService;
import com.deepseek.harness.app.EngineSupervisor;
import com.deepseek.harness.diag.FaultRecorder;

import java.io.File;
import java.util.List;

/**
 * 首次安装的权限引导页（原生 View，深湾 token）。
 *
 * 入口只有两个：ShellActivity 首次启动时按 onboarding_done 拉起，以及 SettingsActivity 的
 * 「重新查看权限引导」（EXTRA_REOPEN=true）。引导不拦聊天：所有权限可选，首屏一步就能进聊天；
 * 只有明确点「跳过全部 / 先只聊天 / 进入聊天」才写 done，返回键与进程被杀都不算完成。
 */
public final class OnboardingActivity extends Activity {

    public static final String EXTRA_REOPEN = "reopen";
    private static final String STATE_SEGMENT = "onboarding_segment";

    /** 进程内是否有引导页实例；singleTask 根活动被桌面重新唤起时据此避免重复拉起。 */
    private static volatile boolean aliveInProcess;

    private static final int REQ_NOTIFY = 0x7101;
    private static final int REQ_STORAGE = 0x7102;
    private static final long SHIZUKU_TIMEOUT_MS = 12_000L;
    private static final long SHIZUKU_POLL_MS = 1_000L;
    private static final long CONNECT_RETRY_MS = 500L;
    private static final int CONNECT_RETRY_MAX = 3;
    private static final long ENGINE_TICK_MS = 1_000L;

    // ==================== 深湾 token（暗 / 浅）====================
    private static final int D_BG = 0xFF304863;
    private static final int D_BG_HIGH = 0xFF374F6B;
    private static final int D_PANEL = 0xFF3C5471;
    private static final int D_PANEL2 = 0xFF445C7A;
    private static final int D_PANEL3 = 0xFF405976;
    private static final int D_INK = 0xFFF4F8FF;
    private static final int D_SUB = 0xFFDCE9FB;
    private static final int D_MUTED = 0xFFC9DAEF;
    private static final int D_KEY = 0xFFC1DDFF;
    private static final int D_BLUE = 0xFFACCFFF;
    private static final int D_ON = 0xFF16335B;
    private static final int D_LINE = 0x38D7EAFF;
    private static final int D_HAIR = 0x1FD7EAFF;
    private static final int D_ACTIVE = 0x1AD7EBFF;
    private static final int D_CHIP = 0x14D6E9FF;
    private static final int D_GOOD = 0xFFA6ECD3;
    private static final int D_BAD = 0xFFFFCECE;
    private static final int D_WARN = 0xFFFFD39A;
    private static final int D_WARN_BG = 0x1FFFD39A;

    private static final int L_BG = 0xFFEAF1F9;
    private static final int L_BG_HIGH = 0xFFE1ECF7;
    private static final int L_PANEL = 0xFFFFFFFF;
    private static final int L_PANEL2 = 0xFFF4F8FD;
    private static final int L_PANEL3 = 0xFFE6F0FC;
    private static final int L_INK = 0xFF173455;
    private static final int L_SUB = 0xFF334F6D;
    private static final int L_MUTED = 0xFF48627E;
    private static final int L_KEY = 0xFF1D5297;
    private static final int L_BLUE = 0xFF225EAC;
    private static final int L_ON = 0xFFFFFFFF;
    private static final int L_LINE = 0x38204979;
    private static final int L_HAIR = 0x1F204979;
    private static final int L_ACTIVE = 0x1A204979;
    private static final int L_CHIP = 0x14204979;
    private static final int L_GOOD = 0xFF146D56;
    private static final int L_BAD = 0xFFA83042;
    private static final int L_WARN = 0xFF8A5A00;
    private static final int L_WARN_BG = 0x178A5A00;

    private boolean dark;
    private int C_BG, C_BG_HIGH, C_PANEL, C_PANEL2, C_PANEL3, C_INK, C_SUB, C_MUTED;
    private int C_KEY, C_BLUE, C_ON, C_LINE, C_HAIR, C_ACTIVE, C_CHIP, C_GOOD, C_BAD, C_WARN, C_WARN_BG;

    private final Handler ui = new Handler(Looper.getMainLooper());

    private boolean reopen;
    private String segment = OnboardingFlow.INIT;
    private String lastBuiltSegment;
    private EngineSupervisor supervisor;
    private EngineSupervisor.Listener engineListener;

    private LinearLayout content;
    private ScrollView scroll;
    private LinearLayout pillsRow;
    private TextView topRight;
    private TextView leftButton;
    private TextView primaryButton;
    private TextView engineSubtitle;
    private String engineBaseReason = "";
    private long engineWaitSince = 0L;

    private volatile OnboardingProbe.Snapshot snapshot;
    private volatile boolean probing;
    private boolean pendingRefresh;
    private volatile boolean resumed;
    private volatile boolean destroyed;
    private volatile boolean rootBusy;
    private volatile boolean shizukuBusy;
    private volatile boolean shizukuChecking;
    private Object shizukuListener;
    private int a11yRetries;
    private int notifyAccessRetries;
    private boolean pendingShizukuGuide;

    // ==================== 生命周期 ====================

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        aliveInProcess = true;
        applyTheme();
        reopen = getIntent() != null && getIntent().getBooleanExtra(EXTRA_REOPEN, false);
        if (!reopen) OnboardingState.begin(this);

        String restored = savedInstanceState == null ? null : savedInstanceState.getString(STATE_SEGMENT);
        if (restored != null && OnboardingFlow.isSegment(restored)) {
            segment = restored;
        } else {
            segment = reopen ? OnboardingFlow.startStep() : OnboardingState.savedStep(this);
        }
        segment = OnboardingFlow.resumeStep(segment);

        getWindow().setBackgroundDrawable(new ColorDrawable(C_BG));
        applySystemBarColors();

        supervisor = EngineSupervisor.get(this);
        engineListener = new EngineSupervisor.Listener() {
            @Override public void onState(EngineSupervisor.State state, String detail) {
                onEngineChanged();
            }
            @Override public void onReady(String tokenizedUrl) {
                onEngineChanged();
            }
            @Override public void onFault(File snapshotFile, String reason) {
                // 故障快照由 Supervisor 记录，引导页只展示状态，不重复落盘。
            }
        };
        supervisor.addListener(engineListener);

        buildLayout();
        renderSegment();
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        a11yRetries = 0;
        notifyAccessRetries = 0;
        requestProbe();
        scheduleEngineTick();
        if (pendingShizukuGuide) {
            pendingShizukuGuide = false;
            showShizukuManualGuide();
        }
    }

    @Override
    protected void onPause() {
        resumed = false;
        ui.removeCallbacks(retryConnections);
        ui.removeCallbacks(engineTick);
        ui.removeCallbacks(engineRefresh);
        super.onPause();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (outState != null) outState.putString(STATE_SEGMENT, segment);
    }

    @Override
    protected void onDestroy() {
        aliveInProcess = false;
        destroyed = true;
        resumed = false;
        cancelShizukuAuth();
        ui.removeCallbacksAndMessages(null);
        if (supervisor != null && engineListener != null) {
            try { supervisor.removeListener(engineListener); } catch (Throwable ignored) {}
        }
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        handleBack();
    }

    public static boolean isAliveInProcess() {
        return aliveInProcess;
    }

    private void applyTheme() {
        dark = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;
        if (dark) {
            C_BG = D_BG; C_BG_HIGH = D_BG_HIGH; C_PANEL = D_PANEL; C_PANEL2 = D_PANEL2;
            C_PANEL3 = D_PANEL3; C_INK = D_INK; C_SUB = D_SUB; C_MUTED = D_MUTED;
            C_KEY = D_KEY; C_BLUE = D_BLUE; C_ON = D_ON; C_LINE = D_LINE; C_HAIR = D_HAIR;
            C_ACTIVE = D_ACTIVE; C_CHIP = D_CHIP; C_GOOD = D_GOOD; C_BAD = D_BAD;
            C_WARN = D_WARN; C_WARN_BG = D_WARN_BG;
        } else {
            C_BG = L_BG; C_BG_HIGH = L_BG_HIGH; C_PANEL = L_PANEL; C_PANEL2 = L_PANEL2;
            C_PANEL3 = L_PANEL3; C_INK = L_INK; C_SUB = L_SUB; C_MUTED = L_MUTED;
            C_KEY = L_KEY; C_BLUE = L_BLUE; C_ON = L_ON; C_LINE = L_LINE; C_HAIR = L_HAIR;
            C_ACTIVE = L_ACTIVE; C_CHIP = L_CHIP; C_GOOD = L_GOOD; C_BAD = L_BAD;
            C_WARN = L_WARN; C_WARN_BG = L_WARN_BG;
        }
    }

    private void applySystemBarColors() {
        try {
            Window w = getWindow();
            w.setStatusBarColor(C_BG);
            w.setNavigationBarColor(C_BG);
            int flags = w.getDecorView().getSystemUiVisibility();
            if (!dark) {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                if (Build.VERSION.SDK_INT >= 26) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            } else {
                flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                if (Build.VERSION.SDK_INT >= 26) flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
            w.getDecorView().setSystemUiVisibility(flags);
        } catch (Throwable ignored) {}
    }

    // ==================== 骨架 ====================

    private void buildLayout() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(C_BG);
        root.setFitsSystemWindows(true);

        root.addView(buildTopBar(), new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(56)));
        root.addView(buildPillsWrap(), new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        scroll = new ScrollView(this);
        scroll.setVerticalScrollBarEnabled(false);
        scroll.setFillViewport(true);

        content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(16), dp(4), dp(16), dp(24));
        scroll.addView(content, new ScrollView.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        root.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));

        root.addView(buildBottomBar(), new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        setContentView(root);
    }

    private View buildTopBar() {
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(C_BG);
        bar.setPadding(dp(12), 0, dp(16), 0);

        View back = new View(this) {
            private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);

            @Override
            protected void onDraw(Canvas canvas) {
                p.setColor(C_SUB);
                p.setStrokeWidth(Math.max(2f, dp(1.8f)));
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeCap(Paint.Cap.ROUND);
                p.setStrokeJoin(Paint.Join.ROUND);
                float cx = getWidth() / 2f;
                float cy = getHeight() / 2f;
                float s = dp(7.5f);
                Path path = new Path();
                path.moveTo(cx + s * 0.55f, cy - s);
                path.lineTo(cx - s * 0.55f, cy);
                path.lineTo(cx + s * 0.55f, cy + s);
                canvas.drawPath(path, p);
            }
        };
        back.setBackground(roundRect(C_ACTIVE, 12f, 0, 0));
        back.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { handleBack(); }
        });
        bar.addView(back, new LinearLayout.LayoutParams(dp(40), dp(40)));

        TextView title = text("首次使用", 16.5f, C_INK, true);
        title.setPadding(dp(4), 0, 0, 0);
        bar.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));

        topRight = new TextView(this);
        topRight.setTextSize(12f);
        topRight.setTextColor(C_KEY);
        topRight.setTypeface(medium());
        topRight.setPadding(dp(10), dp(10), 0, dp(10));
        topRight.setClickable(true);
        topRight.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { onTopRightClick(); }
        });
        bar.addView(topRight, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return bar;
    }

    private View buildPillsWrap() {
        LinearLayout wrap = new LinearLayout(this);
        wrap.setOrientation(LinearLayout.HORIZONTAL);
        wrap.setBackgroundColor(C_BG);
        wrap.setPadding(dp(16), 0, dp(16), dp(10));

        pillsRow = new LinearLayout(this);
        pillsRow.setOrientation(LinearLayout.HORIZONTAL);
        wrap.addView(pillsRow, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        String[] labels = {"初始化", "自动化", "后台", "可选", "自检"};
        for (int i = 0; i < labels.length; i++) {
            TextView pill = new TextView(this);
            pill.setText(labels[i]);
            pill.setTextSize(11f);
            pill.setGravity(Gravity.CENTER);
            pill.setSingleLine(true);
            pill.setTypeface(medium());
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, dp(31), 1);
            lp.leftMargin = i == 0 ? 0 : dp(3);
            lp.rightMargin = i == labels.length - 1 ? 0 : dp(3);
            pillsRow.addView(pill, lp);
        }
        return wrap;
    }

    private View buildBottomBar() {
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(C_BG);
        bar.setPadding(dp(16), dp(10), dp(16), dp(14));

        leftButton = new TextView(this);
        leftButton.setTextSize(12f);
        leftButton.setTextColor(C_MUTED);
        leftButton.setTypeface(medium());
        leftButton.setGravity(Gravity.CENTER_VERTICAL);
        leftButton.setMinHeight(dp(38));
        leftButton.setPadding(0, dp(8), dp(8), dp(8));
        leftButton.setClickable(true);
        leftButton.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { onLeftClick(); }
        });
        bar.addView(leftButton, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        View spacer = new View(this);
        bar.addView(spacer, new LinearLayout.LayoutParams(0, 1, 1));

        primaryButton = new TextView(this);
        primaryButton.setText("下一步");
        primaryButton.setTextSize(12.5f);
        primaryButton.setTextColor(C_ON);
        primaryButton.setTypeface(medium());
        primaryButton.setGravity(Gravity.CENTER);
        primaryButton.setMinHeight(dp(38));
        primaryButton.setMinWidth(dp(120));
        primaryButton.setPadding(dp(22), dp(9), dp(22), dp(9));
        primaryButton.setBackground(roundRect(C_BLUE, 11f, 0, 0));
        primaryButton.setClickable(true);
        primaryButton.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { onPrimaryClick(); }
        });
        bar.addView(primaryButton, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return bar;
    }

    // ==================== 导航 ====================

    private void handleBack() {
        if (reopen) {
            finish();
            return;
        }
        String prev = OnboardingFlow.previous(segment);
        if (prev == null) {
            moveTaskToBack(true);
            return;
        }
        cancelShizukuAuth();
        OnboardingState.saveStep(this, prev);
        advanceTo(prev);
    }

    private void onTopRightClick() {
        if (reopen) {
            finish();
            return;
        }
        OnboardingState.skipAll(this);
        finish();
    }

    private void onLeftClick() {
        if (reopen) {
            finish();
            return;
        }
        if (OnboardingFlow.INIT.equals(segment)) {
            finishWithDone();
            return;
        }
        if (OnboardingFlow.canSkipSegment(segment)) {
            String next = OnboardingFlow.next(segment);
            if (!reopen) OnboardingState.skipSegment(this, segment);
            advanceTo(next);
        }
    }

    private void onPrimaryClick() {
        if (OnboardingFlow.SELFCHECK.equals(segment)) {
            finishWithDone();
            return;
        }
        String next = OnboardingFlow.next(segment);
        if (OnboardingFlow.DONE.equals(next)) {
            finishWithDone();
            return;
        }
        if (!reopen) OnboardingState.saveStep(this, next);
        advanceTo(next);
    }

    private void finishWithDone() {
        if (!reopen) OnboardingState.markDone(this);
        finish();
    }

    private void advanceTo(String target) {
        if (target == null || OnboardingFlow.DONE.equals(target) || !OnboardingFlow.isSegment(target)) {
            finishWithDone();
            return;
        }
        if (!target.equals(segment)) cancelShizukuAuth();
        segment = target;
        renderSegment();
        if (scroll != null) scroll.scrollTo(0, 0);
        requestProbe();
    }

    private void updateBottom() {
        if (topRight != null) topRight.setText(reopen ? "关闭" : "跳过全部");
        if (leftButton != null) {
            // 只读查看模式不落盘，也不改写进度，任何“跳过本段 / 先只聊天”的文案都会误导。
            if (reopen || OnboardingFlow.SELFCHECK.equals(segment)) {
                leftButton.setVisibility(View.INVISIBLE);
            } else {
                leftButton.setVisibility(View.VISIBLE);
                leftButton.setText(OnboardingFlow.INIT.equals(segment) ? "先只聊天" : "跳过本段");
            }
        }
        updatePrimaryLabel();
    }

    private void updatePrimaryLabel() {
        if (primaryButton == null) return;
        if (OnboardingFlow.SELFCHECK.equals(segment)) {
            // 只读查看模式下点这里只是关页，不会真的进入聊天。
            if (reopen) {
                primaryButton.setText("关闭");
                return;
            }
            boolean ready = false;
            try {
                ready = supervisor != null && supervisor.state() == EngineSupervisor.State.READY;
            } catch (Throwable ignored) {}
            primaryButton.setText(ready ? "进入聊天" : "先进入");
        } else {
            primaryButton.setText("下一步");
        }
    }

    private void updatePills() {
        if (pillsRow == null) return;
        int current = OnboardingFlow.indexOf(segment);
        for (int i = 0; i < pillsRow.getChildCount(); i++) {
            View child = pillsRow.getChildAt(i);
            if (!(child instanceof TextView)) continue;
            TextView pill = (TextView) child;
            boolean active = i == current;
            pill.setTextColor(active ? C_ON : C_MUTED);
            pill.setBackground(active
                    ? roundRect(C_BLUE, 999f, 0, 0)
                    : roundRect(0x00000000, 999f, 1f, C_HAIR));
        }
    }

    // ==================== 引擎事件 ====================

    private void onEngineChanged() {
        if (destroyed) return;
        if (Looper.myLooper() != Looper.getMainLooper()) {
            ui.post(new Runnable() {
                @Override public void run() { onEngineChanged(); }
            });
            return;
        }
        ui.removeCallbacks(engineRefresh);
        ui.postDelayed(engineRefresh, 350L);
        updatePrimaryLabel();
    }

    private final Runnable engineRefresh = new Runnable() {
        @Override public void run() {
            if (!resumed || destroyed) return;
            requestProbe();
        }
    };

    private final Runnable engineTick = new Runnable() {
        @Override public void run() {
            if (!resumed || destroyed) return;
            if (engineSubtitle == null || engineWaitSince <= 0L) return;
            long seconds = Math.max(0L, (System.currentTimeMillis() - engineWaitSince) / 1000L);
            engineSubtitle.setText(engineBaseReason + "（已等待 " + seconds + " 秒）");
            ui.postDelayed(engineTick, ENGINE_TICK_MS);
        }
    };

    private void scheduleEngineTick() {
        ui.removeCallbacks(engineTick);
        if (!resumed || destroyed) return;
        if (engineSubtitle != null && engineWaitSince > 0L) {
            ui.postDelayed(engineTick, ENGINE_TICK_MS);
        }
    }

    // ==================== 探测 ====================

    private void requestProbe() {
        if (destroyed) return;
        if (probing) {
            pendingRefresh = true;
            return;
        }
        probing = true;
        final Context app = getApplicationContext();
        new Thread(new Runnable() {
            @Override public void run() {
                OnboardingProbe.Snapshot result = null;
                try {
                    result = OnboardingProbe.probeAll(app);
                } catch (Throwable t) {
                    FaultRecorder.logEvent(app, "ONBOARD", "probe failed: " + t);
                }
                final OnboardingProbe.Snapshot snap = result;
                ui.post(new Runnable() {
                    @Override public void run() {
                        probing = false;
                        if (destroyed) return;
                        if (snap != null) {
                            snapshot = snap;
                            if (shizukuBusy) {
                                OnboardingProbe.Item s = snap.find("shizuku");
                                if (s != null && s.isReady()) {
                                    finishShizukuAuth(true);
                                }
                            }
                            renderSegment();
                            scheduleConnectionRetries(snap);
                        }
                        if (pendingRefresh) {
                            pendingRefresh = false;
                            requestProbe();
                        }
                    }
                });
            }
        }, "onboarding-probe").start();
    }

    private void scheduleConnectionRetries(OnboardingProbe.Snapshot snap) {
        ui.removeCallbacks(retryConnections);
        if (!resumed || snap == null) return;
        boolean a11yWait = hasFix(snap.automation, "a11y_wait");
        boolean notifyWait = hasFix(snap.optional, "notify_access_wait");
        if (!a11yWait && !notifyWait) {
            a11yRetries = 0;
            notifyAccessRetries = 0;
            return;
        }
        boolean schedule = false;
        if (a11yWait && a11yRetries < CONNECT_RETRY_MAX) {
            a11yRetries++;
            schedule = true;
        }
        if (notifyWait && notifyAccessRetries < CONNECT_RETRY_MAX) {
            notifyAccessRetries++;
            schedule = true;
        }
        if (schedule) ui.postDelayed(retryConnections, CONNECT_RETRY_MS);
    }

    private final Runnable retryConnections = new Runnable() {
        @Override public void run() {
            if (!resumed || destroyed) return;
            requestProbe();
        }
    };

    private static boolean hasFix(List<OnboardingProbe.Item> items, String fix) {
        if (items == null) return false;
        for (int i = 0; i < items.size(); i++) {
            if (fix.equals(items.get(i).fix)) return true;
        }
        return false;
    }

    // ==================== 渲染 ====================

    private void renderSegment() {
        if (content == null) return;
        int prevScroll = scroll == null ? 0 : scroll.getScrollY();
        boolean same = segment.equals(lastBuiltSegment);
        engineSubtitle = null;
        engineBaseReason = "";

        content.removeAllViews();

        int index = OnboardingFlow.indexOf(segment);
        if (index < 0) index = 0;

        content.addView(text("第 " + (index + 1) + " / " + OnboardingFlow.count() + " 步",
                11.5f, C_MUTED, true), matchWrap(0, 0, 0, 0));
        content.addView(text(segmentTitle(segment), 24f, C_INK, true),
                matchWrap(0, dp(2), 0, 0));
        TextView lede = text(segmentLede(segment), 12.5f, C_MUTED, false);
        lede.setLineSpacing(dp(3), 1f);
        content.addView(lede, matchWrap(0, dp(6), 0, dp(14)));

        List<OnboardingProbe.Item> items = snapshot == null ? null : snapshot.items(segment);
        if (snapshot == null || items == null) {
            addWaitingCard(content);
        } else if (OnboardingFlow.INIT.equals(segment)) {
            addSectionLabel(content, "运行状态");
            addItemsGroup(content, items);
        } else if (OnboardingFlow.SELFCHECK.equals(segment)) {
            addSectionLabel(content, "自检结果");
            addItemsGroup(content, items);
        } else {
            addPermissionSummaryCard(content, items);
            addSectionLabel(content, "权限项");
            addItemsGroup(content, items);
        }

        updatePills();
        updateBottom();
        scheduleEngineTick();

        lastBuiltSegment = segment;
        if (scroll != null) {
            final int target = same ? prevScroll : 0;
            scroll.post(new Runnable() {
                @Override public void run() {
                    if (scroll != null) scroll.scrollTo(0, target);
                }
            });
        }
    }

    private String segmentTitle(String seg) {
        if (OnboardingFlow.INIT.equals(seg)) return "基础初始化";
        if (OnboardingFlow.AUTOMATION.equals(seg)) return "自动化权限";
        if (OnboardingFlow.BACKGROUND.equals(seg)) return "后台运行";
        if (OnboardingFlow.OPTIONAL.equals(seg)) return "可选增强权限";
        if (OnboardingFlow.SELFCHECK.equals(seg)) return "环境自检";
        return "首次使用";
    }

    private String segmentLede(String seg) {
        if (OnboardingFlow.INIT.equals(seg)) {
            return "确认运行环境是否就绪；全部是只读检查，不会改动任何设置。随时可以先只聊天。";
        }
        if (OnboardingFlow.AUTOMATION.equals(seg)) {
            return "让 AI 能看屏、执行系统命令、安装应用；全部可选，不授权也能聊天。";
        }
        if (OnboardingFlow.BACKGROUND.equals(seg)) {
            return "让引擎在后台不被杀、任务完成能通知；全部可选，不授权也能聊天。";
        }
        if (OnboardingFlow.OPTIONAL.equals(seg)) {
            return "文件、悬浮球、通知内容、使用时长是增强能力；全部可选，不授权也能聊天。";
        }
        if (OnboardingFlow.SELFCHECK.equals(seg)) {
            return "只读汇总当前运行状态与权限；全部可选，权限问题不影响进入聊天。";
        }
        return "";
    }

    private void addWaitingCard(LinearLayout parent) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(roundRect(C_PANEL, 16f, 1f, C_LINE));
        card.setPadding(dp(16), dp(16), dp(16), dp(16));
        card.addView(text("正在检测运行状态与权限…", 12.5f, C_MUTED, false),
                new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT));
        parent.addView(card, matchWrap(0, 0, 0, dp(10)));
    }

    private void addSectionLabel(LinearLayout parent, String label) {
        TextView t = text(label, 12f, C_MUTED, true);
        t.setPadding(dp(4), dp(2), 0, dp(8));
        parent.addView(t, matchWrap(0, 0, 0, 0));
    }

    private void addPermissionSummaryCard(LinearLayout parent, List<OnboardingProbe.Item> items) {
        int total = 0;
        int ready = 0;
        for (int i = 0; i < items.size(); i++) {
            OnboardingProbe.Item it = items.get(i);
            if (!it.configurable) continue;
            total++;
            if (it.isReady()) ready++;
        }

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[]{C_PANEL2, C_PANEL});
        bg.setCornerRadius(dp(18f));
        bg.setStroke(Math.max(1, dp(1f)), C_LINE);
        card.setBackground(bg);
        card.setPadding(dp(16), dp(14), dp(16), dp(16));

        card.addView(text("权限体检", 12f, C_MUTED, true),
                new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT));

        LinearLayout numRow = new LinearLayout(this);
        numRow.setOrientation(LinearLayout.HORIZONTAL);
        numRow.setGravity(Gravity.BOTTOM);
        numRow.setPadding(0, dp(4), 0, 0);
        TextView num = text(String.valueOf(ready), 34f, C_INK, true);
        num.setIncludeFontPadding(false);
        num.setFontFeatureSettings("tnum");
        numRow.addView(num, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(8), 0, 0, dp(3));
        col.addView(text("项已就绪", 13.5f, C_SUB, true),
                new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT));
        col.addView(text("共 " + total + " 项可配置 · 全部可选", 11.5f, C_MUTED, false),
                new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT));
        numRow.addView(col, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        card.addView(numRow, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        View progress = buildProgressBar(ready, total);
        LinearLayout.LayoutParams progressLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(6));
        progressLp.topMargin = dp(10);
        card.addView(progress, progressLp);

        if (OnboardingFlow.AUTOMATION.equals(segment)) {
            OnboardingProbe.Item shizuku = snapshot == null ? null : snapshot.find("shizuku");
            OnboardingProbe.Item root = snapshot == null ? null : snapshot.find("root");
            boolean oneReady = (shizuku != null && shizuku.isReady()) || (root != null && root.isReady());
            if (!oneReady) addCardNote(card, "Shizuku 与 root 二选一即可，都跳过不影响聊天");
        } else if (OnboardingFlow.BACKGROUND.equals(segment)) {
            OnboardingProbe.Item autostart = snapshot == null ? null : snapshot.find("autostart");
            if (autostart != null && autostart.acked) {
                addCardNote(card, "自启动 / 后台管理已手动确认（无法自动检测）");
            } else {
                addCardNote(card, "自启动 / 后台管理无法自动检测，需手动确认");
            }
        }

        parent.addView(card, matchWrap(0, 0, 0, dp(12)));
    }

    private View buildProgressBar(int ready, int total) {
        LinearLayout track = new LinearLayout(this);
        track.setOrientation(LinearLayout.HORIZONTAL);
        track.setBackground(roundRect(C_HAIR, 99f, 0, 0));

        if (ready > 0) {
            View fill = new View(this);
            fill.setBackground(roundRect(C_BLUE, 99f, 0, 0));
            track.addView(fill, new LinearLayout.LayoutParams(0,
                    ViewGroup.LayoutParams.MATCH_PARENT, ready));
            if (total > ready) {
                track.addView(new View(this), new LinearLayout.LayoutParams(0,
                        ViewGroup.LayoutParams.MATCH_PARENT, total - ready));
            }
        } else {
            track.addView(new View(this), new LinearLayout.LayoutParams(0,
                    ViewGroup.LayoutParams.MATCH_PARENT, 1));
        }
        return track;
    }

    private void addCardNote(LinearLayout card, String note) {
        TextView t = text(note, 11.5f, C_MUTED, false);
        t.setPadding(0, dp(8), 0, 0);
        card.addView(t, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
    }

    private void addItemsGroup(LinearLayout parent, List<OnboardingProbe.Item> items) {
        if (items == null || items.isEmpty()) return;
        LinearLayout group = new LinearLayout(this);
        group.setOrientation(LinearLayout.VERTICAL);
        group.setBackground(roundRect(C_PANEL, 16f, 1f, C_LINE));
        group.setClipToOutline(true);
        for (int i = 0; i < items.size(); i++) {
            if (i > 0) addDivider(group);
            addItemRow(group, items.get(i));
        }
        parent.addView(group, matchWrap(0, 0, 0, dp(12)));
    }

    private void addDivider(LinearLayout group) {
        View line = new View(this);
        line.setBackgroundColor(C_HAIR);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(0.5f)));
        lp.leftMargin = dp(12);
        group.addView(line, lp);
    }

    private void addItemRow(LinearLayout group, OnboardingProbe.Item original) {
        OnboardingProbe.Item current = original;
        if (rootBusy && "root".equals(current.id)) {
            current = current.with(OnboardingProbe.State.CHECKING,
                    "正在请求 root 授权，请在 root 管理器里允许…", "", "");
        }
        if (shizukuBusy && "shizuku".equals(current.id)) {
            current = current.with(OnboardingProbe.State.CHECKING,
                    "正在请求 Shizuku 授权…", "", "");
        }
        final OnboardingProbe.Item item = current;

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setMinimumHeight(dp(52));
        row.setPadding(dp(12), dp(11), dp(12), dp(11));

        View dot = new View(this);
        GradientDrawable oval = new GradientDrawable();
        oval.setShape(GradientDrawable.OVAL);
        oval.setColor(dotColor(item.state));
        dot.setBackground(oval);
        LinearLayout.LayoutParams dotLp = new LinearLayout.LayoutParams(dp(7), dp(7));
        dotLp.rightMargin = dp(11);
        row.addView(dot, dotLp);

        LinearLayout texts = new LinearLayout(this);
        texts.setOrientation(LinearLayout.VERTICAL);
        texts.addView(text(item.title, 13.5f, C_INK, true),
                new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT));
        String sub = item.reason.length() > 0 ? item.reason : item.desc;
        TextView subtitle = text(sub, 11.5f, subtitleColor(item.state), false);
        subtitle.setLineSpacing(dp(1.5f), 1f);
        texts.addView(subtitle, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));

        if ("engine".equals(item.id)) {
            boolean preparing = item.state == OnboardingProbe.State.INFO && item.fix.length() == 0;
            if (preparing) {
                if (engineWaitSince == 0L) engineWaitSince = System.currentTimeMillis();
                engineSubtitle = subtitle;
                engineBaseReason = sub;
            } else {
                engineWaitSince = 0L;
            }
        }
        if (item.manual) {
            if (item.acked) {
                TextView acked = text("已手动确认", 11.5f, C_GOOD, false);
                acked.setPadding(0, dp(4), 0, 0);
                texts.addView(acked, new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            } else if (!reopen) {
                TextView ack = text("我已手动确认", 11.5f, C_KEY, true);
                ack.setPadding(0, dp(4), 0, 0);
                ack.setClickable(true);
                ack.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) {
                        onManualAck(OnboardingState.ACK_AUTOSTART);
                    }
                });
                texts.addView(ack, new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            }
        }
        row.addView(texts, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));

        if (item.actionLabel.length() > 0 && item.fix.length() > 0) {
            TextView action = new TextView(this);
            action.setText(item.actionLabel);
            action.setTextSize(11.5f);
            action.setTextColor(C_KEY);
            action.setTypeface(medium());
            action.setGravity(Gravity.CENTER);
            action.setMinHeight(dp(32));
            action.setPadding(dp(10), 0, dp(10), 0);
            action.setBackground(roundRect(C_PANEL2, 9f, 0, 0));
            action.setClickable(true);
            action.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { handleFix(item); }
            });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.leftMargin = dp(11);
            row.addView(action, lp);
        }
        group.addView(row, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
    }

    private int dotColor(OnboardingProbe.State state) {
        if (state == OnboardingProbe.State.READY) return C_GOOD;
        if (state == OnboardingProbe.State.NEED) return C_BAD;
        if (state == OnboardingProbe.State.WARN || state == OnboardingProbe.State.CHECKING) return C_WARN;
        return C_MUTED;
    }

    private int subtitleColor(OnboardingProbe.State state) {
        if (state == OnboardingProbe.State.NEED) return C_BAD;
        if (state == OnboardingProbe.State.WARN || state == OnboardingProbe.State.CHECKING) return C_WARN;
        return C_MUTED;
    }

    // ==================== 行内动作 ====================

    private void handleFix(final OnboardingProbe.Item item) {
        String fix = item == null ? "" : item.fix;
        if (fix.length() == 0) return;
        if ("root_probe".equals(fix)) {
            startRootProbe();
            return;
        }
        if ("shizuku_auth".equals(fix)) {
            startShizukuAuth();
            return;
        }
        if ("shizuku_app".equals(fix)) {
            if (!OnboardingProbe.openShizukuApp(this)) toast("无法打开 Shizuku 应用");
            return;
        }
        if ("notify_runtime".equals(fix)) {
            requestNotificationPermission();
            return;
        }
        if ("storage_request".equals(fix)) {
            requestStoragePermission();
            return;
        }
        if ("restart_engine".equals(fix)) {
            try {
                CoreService.restartEngine(getApplicationContext());
                toast("正在重试启动引擎");
            } catch (Throwable t) {
                FaultRecorder.logEvent(this, "ONBOARD", "restart failed: " + t);
                toast("重试启动失败");
            }
            requestProbe();
            return;
        }
        if (fix.startsWith("goto:")) {
            String target = fix.substring(5);
            if (OnboardingFlow.isSegment(target)) {
                if (!reopen) OnboardingState.saveStep(this, target);
                advanceTo(target);
            }
            return;
        }
        if (!OnboardingProbe.launchFix(this, fix)) {
            toast("无法打开系统设置，请在系统设置里手动操作");
        }
    }

    private void requestNotificationPermission() {
        if (Build.VERSION.SDK_INT < 33) {
            requestProbe();
            return;
        }
        try {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIFY);
        } catch (Throwable t) {
            toast("无法申请通知权限，请在系统设置里开启");
        }
    }

    private void requestStoragePermission() {
        try {
            requestPermissions(new String[]{
                    Manifest.permission.READ_EXTERNAL_STORAGE,
                    Manifest.permission.WRITE_EXTERNAL_STORAGE
            }, REQ_STORAGE);
        } catch (Throwable t) {
            toast("无法申请存储权限，请在系统设置里开启");
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_NOTIFY || requestCode == REQ_STORAGE) {
            requestProbe();
        }
    }

    private void onManualAck(String ack) {
        if (reopen) return;
        OnboardingState.markManualAck(this, ack);
        toast("已记录手动确认（不会修改系统设置）");
        requestProbe();
    }

    // ==================== root / Shizuku 授权流 ====================

    private void startRootProbe() {
        if (rootBusy) return;
        rootBusy = true;
        renderSegment();
        final Context app = getApplicationContext();
        new Thread(new Runnable() {
            @Override public void run() {
                final int result = OnboardingProbe.runRootProbeNow(app);
                ui.post(new Runnable() {
                    @Override public void run() {
                        rootBusy = false;
                        if (destroyed) return;
                        renderSegment();
                        if (result == OnboardingProbe.ROOT_GRANTED) {
                            toast("root 已授权");
                        } else if (result == OnboardingProbe.ROOT_NO_SU) {
                            toast("本机无 root");
                        } else {
                            toast("root 未授权（或授权弹窗未响应）");
                        }
                        requestProbe();
                    }
                });
            }
        }, "onboarding-root-probe").start();
    }

    private void startShizukuAuth() {
        if (shizukuBusy) return;
        shizukuBusy = true;
        shizukuChecking = false;
        pendingShizukuGuide = false;
        renderSegment();
        final Context app = getApplicationContext();
        new Thread(new Runnable() {
            @Override public void run() {
                final Object listener = OnboardingProbe.addShizukuPermissionListener(new Runnable() {
                    @Override public void run() {
                        ui.post(new Runnable() {
                            @Override public void run() {
                                if (shizukuBusy && !destroyed) triggerShizukuCheck();
                            }
                        });
                    }
                });
                OnboardingProbe.requestShizukuPermission();
                OnboardingProbe.triggerShizukuPrompt(app);
                ui.post(new Runnable() {
                    @Override public void run() {
                        if (!shizukuBusy || destroyed) {
                            OnboardingProbe.removeShizukuPermissionListener(listener);
                            return;
                        }
                        removeShizukuListener();
                        shizukuListener = listener;
                        ui.removeCallbacks(shizukuPoll);
                        ui.postDelayed(shizukuPoll, SHIZUKU_POLL_MS);
                        ui.removeCallbacks(shizukuTimeout);
                        ui.postDelayed(shizukuTimeout, SHIZUKU_TIMEOUT_MS);
                    }
                });
            }
        }, "onboarding-shizuku-auth").start();
    }

    private final Runnable shizukuPoll = new Runnable() {
        @Override public void run() {
            if (!shizukuBusy || destroyed) return;
            triggerShizukuCheck();
        }
    };

    private final Runnable shizukuTimeout = new Runnable() {
        @Override public void run() {
            if (!shizukuBusy || destroyed) return;
            shizukuBusy = false;
            shizukuChecking = false;
            ui.removeCallbacks(shizukuPoll);
            removeShizukuListener();
            renderSegment();
            if (resumed) showShizukuManualGuide();
            else pendingShizukuGuide = true;
        }
    };

    private void triggerShizukuCheck() {
        if (!shizukuBusy || destroyed || shizukuChecking) return;
        shizukuChecking = true;
        new Thread(new Runnable() {
            @Override public void run() {
                final boolean granted = OnboardingProbe.shizukuGranted();
                ui.post(new Runnable() {
                    @Override public void run() {
                        shizukuChecking = false;
                        if (!shizukuBusy || destroyed) return;
                        if (granted) {
                            finishShizukuAuth(true);
                        } else {
                            ui.removeCallbacks(shizukuPoll);
                            ui.postDelayed(shizukuPoll, SHIZUKU_POLL_MS);
                        }
                    }
                });
            }
        }, "onboarding-shizuku-check").start();
    }

    private void finishShizukuAuth(boolean granted) {
        shizukuBusy = false;
        shizukuChecking = false;
        ui.removeCallbacks(shizukuPoll);
        ui.removeCallbacks(shizukuTimeout);
        removeShizukuListener();
        renderSegment();
        if (granted) {
            toast("Shizuku 已授权");
            requestProbe();
        }
    }

    private void cancelShizukuAuth() {
        shizukuBusy = false;
        shizukuChecking = false;
        ui.removeCallbacks(shizukuPoll);
        ui.removeCallbacks(shizukuTimeout);
        removeShizukuListener();
    }

    private void removeShizukuListener() {
        if (shizukuListener != null) {
            OnboardingProbe.removeShizukuPermissionListener(shizukuListener);
            shizukuListener = null;
        }
    }

    private void showShizukuManualGuide() {
        if (isFinishing() || destroyed) return;
        String label = getPackageName();
        try {
            CharSequence l = getApplicationInfo().loadLabel(getPackageManager());
            if (l != null && l.length() > 0) label = l + "（" + getPackageName() + "）";
        } catch (Throwable ignored) {}
        String family = com.deepseek.harness.platform.VendorHints.familyFor(Build.MANUFACTURER, Build.BRAND);
        String msg = "Shizuku 的授权框没有出现（部分系统会拦截弹窗）。\n\n"
                + com.deepseek.harness.platform.VendorHints.shizukuHint(family) + "\n\n"
                + "请手动授权：\n"
                + "1. 打开 Shizuku 应用\n"
                + "2. 进入「已授权的应用」\n"
                + "3. 找到 " + label + " → 打开开关\n\n"
                + "授权后回到本页会自动刷新。";
        new AlertDialog.Builder(this)
                .setTitle("Shizuku 授权（需手动）")
                .setMessage(msg)
                .setPositiveButton("打开 Shizuku", new DialogInterface.OnClickListener() {
                    @Override public void onClick(DialogInterface d, int w) {
                        if (!OnboardingProbe.openShizukuApp(OnboardingActivity.this)) {
                            toast("无法打开 Shizuku 应用");
                        }
                    }
                })
                .setNeutralButton("重新检测", new DialogInterface.OnClickListener() {
                    @Override public void onClick(DialogInterface d, int w) {
                        requestProbe();
                    }
                })
                .setNegativeButton("关闭", null)
                .show();
    }

    // ==================== 工具 ====================

    private GradientDrawable roundRect(int fill, float radiusDp, float strokeDp, int strokeColor) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(radiusDp));
        if (strokeDp > 0) d.setStroke(Math.max(1, dp(strokeDp)), strokeColor);
        return d;
    }

    private TextView text(String s, float size, int color, boolean emphasis) {
        TextView t = new TextView(this);
        t.setText(s == null ? "" : s);
        t.setTextSize(size);
        t.setTextColor(color);
        if (emphasis) t.setTypeface(medium());
        return t;
    }

    private Typeface medium() {
        return Typeface.create("sans-serif-medium", Typeface.NORMAL);
    }

    private LinearLayout.LayoutParams matchWrap(int left, int top, int right, int bottom) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(left, top, right, bottom);
        return lp;
    }

    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private void toast(String s) {
        try {
            com.deepseek.harness.i18n.NativeText.toast(getApplicationContext(), s, Toast.LENGTH_SHORT);
        } catch (Throwable ignored) {}
    }
}

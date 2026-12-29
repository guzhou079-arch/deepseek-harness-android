package com.deepseek.harness.web;

import android.app.Activity;
import android.app.AppOpsManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.PowerManager;
import android.os.Process;
import android.provider.Settings;
import android.system.Os;
import android.webkit.WebView;

import com.deepseek.harness.app.BridgeHost;
import com.deepseek.harness.app.EngineEnvironment;
import com.deepseek.harness.app.EngineHealthProbe;
import com.deepseek.harness.app.EnginePolicy;
import com.deepseek.harness.app.EnginePorts;
import com.deepseek.harness.app.EngineSupervisor;
import com.deepseek.harness.app.ShellUpgrade;
import com.deepseek.harness.app.SupportAssets;
import com.deepseek.harness.diag.FaultRecorder;
import com.deepseek.harness.platform.AccessibilityService;
import com.deepseek.harness.platform.NotifyListenerService;
import com.deepseek.harness.platform.PlatformHost;
import com.deepseek.harness.platform.VendorHints;

import org.json.JSONObject;

import java.io.File;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import rikka.shizuku.Shizuku;

/**
 * 首次引导的逐项实探与修复入口（不含 UI）。
 *
 * 所有探测都可以在后台线程跑：会做文件存在性检查、系统设置读取、Shizuku/root 探测与
 * 一次短写探针；调用方（OnboardingActivity）必须从工作线程调 probeAll / runRootProbeNow。
 * 权限状态不缓存，只有 root 的 "su -c id" 结果带 5 分钟 TTL（等价于授权弹窗已处理过），
 * 并且默认探测只查 su 文件是否存在，绝不自动跑 su。
 */
public final class OnboardingProbe {

    public enum State { READY, NEED, WARN, CHECKING, INFO }

    /** 一条探测结果；修复入口用 fix 字符串交给 Activity 分发。 */
    public static final class Item {
        public final String id;
        public final String title;
        public final String desc;
        public final State state;
        public final String reason;
        public final String fix;
        public final String actionLabel;
        public final boolean configurable;
        public final boolean manual;
        public final boolean acked;

        public Item(String id, String title, String desc, State state, String reason,
                    String fix, String actionLabel, boolean configurable, boolean manual, boolean acked) {
            this.id = id;
            this.title = title == null ? "" : title;
            this.desc = desc == null ? "" : desc;
            this.state = state == null ? State.INFO : state;
            this.reason = reason == null ? "" : reason;
            this.fix = fix == null ? "" : fix;
            this.actionLabel = actionLabel == null ? "" : actionLabel;
            this.configurable = configurable;
            this.manual = manual;
            this.acked = acked;
        }

        public boolean isReady() { return state == State.READY; }

        public Item with(State newState, String newReason, String newFix, String newActionLabel) {
            return new Item(id, title, desc, newState, newReason, newFix, newActionLabel,
                    configurable, manual, acked);
        }
    }

    public static final class Snapshot {
        public final long capturedAt;
        public final List<Item> init;
        public final List<Item> automation;
        public final List<Item> background;
        public final List<Item> optional;
        public final List<Item> selfcheck;

        private Snapshot(long capturedAt, List<Item> init, List<Item> automation,
                         List<Item> background, List<Item> optional, List<Item> selfcheck) {
            this.capturedAt = capturedAt;
            this.init = Collections.unmodifiableList(init);
            this.automation = Collections.unmodifiableList(automation);
            this.background = Collections.unmodifiableList(background);
            this.optional = Collections.unmodifiableList(optional);
            this.selfcheck = Collections.unmodifiableList(selfcheck);
        }

        public List<Item> items(String segment) {
            if (OnboardingFlow.INIT.equals(segment)) return init;
            if (OnboardingFlow.AUTOMATION.equals(segment)) return automation;
            if (OnboardingFlow.BACKGROUND.equals(segment)) return background;
            if (OnboardingFlow.OPTIONAL.equals(segment)) return optional;
            if (OnboardingFlow.SELFCHECK.equals(segment)) return selfcheck;
            return Collections.emptyList();
        }

        public Item find(String id) {
            Item hit = findIn(init, id);
            if (hit != null) return hit;
            hit = findIn(automation, id);
            if (hit != null) return hit;
            hit = findIn(background, id);
            if (hit != null) return hit;
            hit = findIn(optional, id);
            if (hit != null) return hit;
            return findIn(selfcheck, id);
        }

        private static Item findIn(List<Item> list, String id) {
            if (list == null || id == null) return null;
            for (int i = 0; i < list.size(); i++) {
                if (id.equals(list.get(i).id)) return list.get(i);
            }
            return null;
        }
    }

    private static final String[] SU_CANDIDATES = {
            "su", "/system/bin/su", "/system/xbin/su", "/sbin/su",
            "/vendor/bin/su", "/vendor/xbin/su", "/su/bin/su"
    };

    /** root 授权结果缓存：授权弹窗已经处理过，短时间不重复跑 su（避免反复弹授权框）。 */
    private static final long ROOT_TTL_MS = 300_000L;
    private static final Object ROOT_LOCK = new Object();
    private static volatile boolean rootProbed;
    private static volatile boolean rootGranted;
    private static volatile long rootCheckedAt;

    public static final int SHIZUKU_REQUEST_CODE = 0x7103;
    public static final int ROOT_NO_SU = -1;
    public static final int ROOT_DENIED = 0;
    public static final int ROOT_GRANTED = 1;

    private OnboardingProbe() {}

    // ==================== 总探针 ====================

    /** 一次把全部段的结果探完；调用方在后台线程执行。 */
    public static Snapshot probeAll(Context ctx) {
        Item runtime = probeRuntime(ctx);
        Item engine = probeEngine(ctx);
        Item bridge = probeBridge(ctx);
        Item a11y = probeA11y(ctx);
        Item shizuku = probeShizuku(ctx);
        Item root = probeRoot(ctx);
        Item install = probeInstall(ctx);
        Item writeSettings = probeWriteSettings(ctx);
        Item notify = probeNotify(ctx);
        Item battery = probeBattery(ctx);
        Item autostart = probeAutostart(ctx);
        Item storage = probeStorage(ctx);
        Item overlay = probeOverlay(ctx);
        Item notifyAccess = probeNotifyAccess(ctx);
        Item usage = probeUsage(ctx);
        Item workspace = probeWorkspace(ctx);
        Item deviceCompat = probeDeviceCompat(ctx);

        List<Item> automation = new ArrayList<Item>();
        automation.add(a11y);
        automation.add(shizuku);
        automation.add(root);
        automation.add(install);
        automation.add(writeSettings);

        List<Item> background = new ArrayList<Item>();
        background.add(notify);
        background.add(battery);
        background.add(autostart);

        List<Item> optional = new ArrayList<Item>();
        optional.add(storage);
        optional.add(overlay);
        optional.add(notifyAccess);
        optional.add(usage);

        Item summary = permissionSummary(automation, background, optional, ctx);

        List<Item> init = new ArrayList<Item>();
        init.add(runtime);
        init.add(engine);
        init.add(bridge);

        List<Item> selfcheck = new ArrayList<Item>();
        selfcheck.add(runtime);
        selfcheck.add(engine);
        selfcheck.add(bridge);
        selfcheck.add(workspace);
        selfcheck.add(deviceCompat);
        selfcheck.add(summary);

        return new Snapshot(System.currentTimeMillis(),
                init,
                sortPendingFirst(automation),
                sortPendingFirst(background),
                sortPendingFirst(optional),
                selfcheck);
    }

    /** 未就绪行排前、已就绪行排后；同状态保持原有顺序，方便先处理要授权的项。 */
    private static List<Item> sortPendingFirst(List<Item> items) {
        List<Item> pending = new ArrayList<Item>();
        List<Item> ready = new ArrayList<Item>();
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            if (it.isReady()) ready.add(it);
            else pending.add(it);
        }
        pending.addAll(ready);
        return pending;
    }

    // ==================== 第 1/5 段：运行环境 ====================

    private static Item probeRuntime(Context ctx) {
        String gen = "";
        String kernel = "";
        String stage = "";
        String error = "";
        try {
            JSONObject o = new JSONObject(ShellUpgrade.statusJson(ctx));
            gen = o.optString("activeGeneration", "");
            kernel = o.optString("kernelVersion", "");
            stage = o.optString("lastErrorStage", "");
            error = o.optString("lastError", "");
        } catch (Throwable t) {
            try {
                if (ShellUpgrade.hasActiveGeneration(ctx)) gen = "active";
            } catch (Throwable ignored) {}
        }

        if (stage != null && stage.length() > 0) {
            String msg = truncate(error, 200);
            String reason = "运行环境失败：" + stage + (msg.length() == 0 ? "" : " — " + msg);
            return new Item("runtime", "运行环境（内核/payload）",
                    "首次启动需要解压并校验运行环境，通常十几秒到半分钟",
                    State.NEED, reason, "restart_engine", "重试启动", false, false, false);
        }
        if (gen != null && gen.length() > 0) {
            String reason = "已就绪" + (kernel == null || kernel.length() == 0 ? "" : "（内核 " + kernel + "）");
            return new Item("runtime", "运行环境（内核/payload）",
                    "首次启动需要解压并校验运行环境，通常十几秒到半分钟",
                    State.READY, reason, "", "", false, false, false);
        }

        EngineSupervisor.State st = supervisorState(ctx);
        String reason;
        String fix = "";
        String label = "";
        if (isEngineBusy(st)) {
            reason = "准备中：正在解压并准备运行环境";
        } else if (st == EngineSupervisor.State.IDLE) {
            reason = "运行环境尚未准备";
            fix = "restart_engine";
            label = "重试启动";
        } else if (st == EngineSupervisor.State.FAILED
                || st == EngineSupervisor.State.STOPPED
                || st == EngineSupervisor.State.BACKOFF
                || st == EngineSupervisor.State.DEGRADED) {
            reason = "运行环境未就绪，引擎已停止";
            fix = "restart_engine";
            label = "重试启动";
        } else {
            reason = "运行环境尚未写入";
        }
        return new Item("runtime", "运行环境（内核/payload）",
                "首次启动需要解压并校验运行环境，通常十几秒到半分钟",
                State.INFO, reason, fix, label, false, false, false);
    }

    private static Item probeEngine(Context ctx) {
        EngineSupervisor sup = EngineSupervisor.get(ctx);
        EngineSupervisor.State st = EngineSupervisor.State.IDLE;
        String detail = "";
        int port = 0;
        try {
            st = sup.state();
            detail = sup.stateDetail();
            port = sup.enginePort();
        } catch (Throwable ignored) {}
        if (detail == null) detail = "";
        if (detail.trim().length() == 0) {
            try {
                String persisted = sup.lastPersistedState().reason;
                if (persisted != null) detail = persisted;
            } catch (Throwable ignored) {}
        }
        String desc = "本机引擎 127.0.0.1:" + port;

        if (st == EngineSupervisor.State.READY) {
            boolean answers = false;
            try {
                EngineHealthProbe.Result r = EngineHealthProbe.probe(port);
                answers = r != null && EnginePolicy.engineAnswers(r.kind);
            } catch (Throwable ignored) {}
            if (!answers) {
                return new Item("engine", "引擎服务", desc, State.WARN,
                        "引擎状态为就绪，但健康探测无应答（端口 " + port + "）",
                        "restart_engine", "重试启动", false, false, false);
            }
            return new Item("engine", "引擎服务", desc, State.READY,
                    "已就绪（端口 " + port + "）", "", "", false, false, false);
        }
        if (st == EngineSupervisor.State.DEGRADED) {
            String reason = "已响应但插件未装配" + detailSuffix(detail);
            return new Item("engine", "引擎服务", desc, State.WARN, reason,
                    "restart_engine", "重试启动", false, false, false);
        }
        if (st == EngineSupervisor.State.FAILED
                || st == EngineSupervisor.State.STOPPED
                || st == EngineSupervisor.State.BACKOFF) {
            String reason = "启动失败： " + stateText(st) + detailSuffix(detail);
            return new Item("engine", "引擎服务", desc, State.NEED, reason,
                    "restart_engine", "重试启动", false, false, false);
        }
        if (st == EngineSupervisor.State.IDLE) {
            return new Item("engine", "引擎服务", desc, State.INFO, "尚未启动",
                    "restart_engine", "重试启动", false, false, false);
        }
        return new Item("engine", "引擎服务", desc, State.INFO,
                "准备中：" + stateText(st) + detailSuffix(detail), "", "", false, false, false);
    }

    private static Item probeBridge(Context ctx) {
        int expected = 0;
        try { expected = EngineSupervisor.get(ctx).enginePort() + 1; } catch (Throwable ignored) {}
        boolean running = false;
        int bound = 0;
        try {
            running = BridgeHost.isRunning();
            bound = BridgeHost.boundPort();
        } catch (Throwable ignored) {}
        String desc = "系统桥（通知/无障碍/文件等能力）";
        if (running && bound == expected) {
            return new Item("bridge", "本地桥", desc, State.READY,
                    "已就绪（端口 " + bound + "）", "", "", false, false, false);
        }
        if (running) {
            return new Item("bridge", "本地桥", desc, State.NEED,
                    "本地系统桥端口不匹配（期望 " + expected + "，实际 " + bound + "）",
                    "restart_engine", "重试启动", false, false, false);
        }
        return new Item("bridge", "本地桥", desc, State.NEED,
                "本地系统桥未启动（期望端口 " + expected + "）",
                "restart_engine", "重试启动", false, false, false);
    }

    private static Item probeWorkspace(Context ctx) {
        String path = "";
        try {
            SharedPreferences sp = ctx.getSharedPreferences(EnginePorts.PREFS, Context.MODE_PRIVATE);
            path = sp.getString(EngineEnvironment.KEY_WORKSPACE, "");
        } catch (Throwable ignored) {}
        String reason;
        if (path == null || path.trim().length() == 0) {
            reason = "未设置（默认内部目录，可在设置里选文件夹）";
        } else {
            reason = "已设置：" + truncate(path.trim(), 140);
        }
        return new Item("workspace", "工作区", "AI 的工作目录（可选）",
                State.INFO, reason, "", "", false, false, false);
    }

    private static EngineSupervisor.State supervisorState(Context ctx) {
        try {
            return EngineSupervisor.get(ctx).state();
        } catch (Throwable t) {
            return EngineSupervisor.State.IDLE;
        }
    }

    private static boolean isEngineBusy(EngineSupervisor.State st) {
        return st == EngineSupervisor.State.PREPARING
                || st == EngineSupervisor.State.SPAWNING
                || st == EngineSupervisor.State.WAITING_HTTP
                || st == EngineSupervisor.State.WAITING_TOKEN;
    }

    private static String stateText(EngineSupervisor.State st) {
        if (st == null) return "未知状态";
        switch (st) {
            case IDLE: return "尚未启动";
            case PREPARING: return "准备运行环境";
            case SPAWNING: return "启动引擎进程";
            case WAITING_HTTP: return "等待引擎应答";
            case WAITING_TOKEN: return "等待认证令牌";
            case READY: return "已就绪";
            case DEGRADED: return "插件未装配";
            case FAILED: return "启动失败";
            case BACKOFF: return "熔断退避";
            case STOPPED: return "已停止";
            default: return st.name();
        }
    }

    private static String detailSuffix(String detail) {
        String d = truncate(detail == null ? "" : detail.trim(), 200);
        return d.length() == 0 ? "" : "（" + d + "）";
    }

    // ==================== 权限项 ====================

    private static Item probeA11y(Context ctx) {
        ComponentName cn = new ComponentName(ctx, AccessibilityService.class);
        boolean listed;
        try {
            listed = componentListed(Settings.Secure.getString(ctx.getContentResolver(),
                    Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES), cn);
        } catch (Throwable t) {
            listed = false;
        }
        boolean connected = AccessibilityService.isRunning;
        String desc = "让 AI 读取屏幕内容并点按、输入";
        if (listed && connected) {
            return new Item("a11y", "屏幕助手（无障碍）", desc, State.READY, "", "", "",
                    true, false, false);
        }
        if (listed) {
            return new Item("a11y", "屏幕助手（无障碍）", desc, State.NEED,
                    "已开启但服务未连接（可能被系统杀或崩溃，请关闭再打开一次）",
                    "a11y_wait", "去设置", true, false, false);
        }
        return new Item("a11y", "屏幕助手（无障碍）", desc, State.NEED,
                "未开启屏幕助手", "a11y", "去设置", true, false, false);
    }

    private static Item probeShizuku(Context ctx) {
        String desc = "免 root 执行系统级命令";
        boolean installed = shizukuInstalled(ctx);
        if (!installed) {
            return new Item("shizuku", "Shizuku（免 root 特权通道）", desc, State.WARN,
                    "未安装 Shizuku", "", "", true, false, false);
        }
        boolean binder = false;
        int perm = -1;
        try {
            binder = Shizuku.pingBinder();
            if (binder) perm = Shizuku.checkSelfPermission();
        } catch (Throwable ignored) {}
        if (!binder) {
            return new Item("shizuku", "Shizuku（免 root 特权通道）", desc, State.WARN,
                    "Shizuku 未运行（先启动 Shizuku 服务）", "shizuku_app", "打开 Shizuku",
                    true, false, false);
        }
        if (perm != PackageManager.PERMISSION_GRANTED) {
            return new Item("shizuku", "Shizuku（免 root 特权通道）", desc, State.NEED,
                    "未授权 Shizuku", "shizuku_auth", "去授权", true, false, false);
        }
        return new Item("shizuku", "Shizuku（免 root 特权通道）", desc, State.READY, "", "", "",
                true, false, false);
    }

    private static Item probeRoot(Context ctx) {
        String desc = "有 root 时执行系统级命令，与 Shizuku 二选一";
        String su = findSuPath();
        if (su == null) {
            return new Item("root", "root（超级用户）", desc, State.WARN,
                    "本机无 root", "", "", true, false, false);
        }
        boolean probed;
        boolean granted;
        synchronized (ROOT_LOCK) {
            probed = rootProbed && (System.currentTimeMillis() - rootCheckedAt) <= ROOT_TTL_MS;
            granted = probed && rootGranted;
            if (!probed) {
                rootProbed = false;
                rootGranted = false;
            }
        }
        if (granted) {
            return new Item("root", "root（超级用户）", desc, State.READY,
                    "已授权", "", "", true, false, false);
        }
        if (probed) {
            return new Item("root", "root（超级用户）", desc, State.NEED,
                    "root 未授权（或授权弹窗未响应）", "root_probe", "重新检测",
                    true, false, false);
        }
        return new Item("root", "root（超级用户）", desc, State.WARN,
                "已找到 su，点「检测 root」后在 root 管理器里允许", "root_probe", "检测 root",
                true, false, false);
    }

    private static Item probeInstall(Context ctx) {
        String desc = "让 AI 安装 APK";
        if (Build.VERSION.SDK_INT < 26) {
            return new Item("install", "安装未知应用", desc, State.READY,
                    "本机系统无需单独授权", "", "", true, false, false);
        }
        boolean ok = false;
        try { ok = ctx.getPackageManager().canRequestPackageInstalls(); } catch (Throwable ignored) {}
        if (ok) {
            return new Item("install", "安装未知应用", desc, State.READY, "", "", "",
                    true, false, false);
        }
        return new Item("install", "安装未知应用", desc, State.NEED,
                "未允许安装未知应用", "install", "去设置", true, false, false);
    }

    private static Item probeWriteSettings(Context ctx) {
        String desc = "让 AI 调整亮度、音量等系统设置";
        if (Build.VERSION.SDK_INT < 23) {
            return new Item("write_settings", "修改系统设置", desc, State.READY,
                    "本机系统无需单独授权", "", "", true, false, false);
        }
        boolean ok = false;
        try { ok = Settings.System.canWrite(ctx); } catch (Throwable ignored) {}
        if (ok) {
            return new Item("write_settings", "修改系统设置", desc, State.READY, "", "", "",
                    true, false, false);
        }
        return new Item("write_settings", "修改系统设置", desc, State.NEED,
                "未授予修改系统设置", "write_settings", "去设置", true, false, false);
    }

    private static Item probeNotify(Context ctx) {
        String desc = "引擎保活通知与任务、定时提醒";
        if (Build.VERSION.SDK_INT >= 33
                && !hasPermission(ctx, "android.permission.POST_NOTIFICATIONS")) {
            return new Item("notify", "通知", desc, State.NEED,
                    "未授予通知权限（POST_NOTIFICATIONS）", "notify_runtime", "允许通知",
                    true, false, false);
        }
        NotificationManager nm = null;
        try {
            nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        } catch (Throwable ignored) {}
        if (nm == null) {
            return new Item("notify", "通知", desc, State.WARN, "无法读取通知设置",
                    "", "", true, false, false);
        }
        boolean enabled = false;
        try { enabled = nm.areNotificationsEnabled(); } catch (Throwable ignored) {}
        if (!enabled) {
            return new Item("notify", "通知", desc, State.NEED,
                    "系统已关闭本应用通知", "notify", "去设置", true, false, false);
        }
        if (Build.VERSION.SDK_INT >= 26) {
            try {
                NotificationChannel ch = nm.getNotificationChannel("dsh_core");
                if (ch != null && ch.getImportance() == NotificationManager.IMPORTANCE_NONE) {
                    return new Item("notify", "通知", desc, State.NEED,
                            "引擎保活通知渠道被关闭", "notify_channel", "渠道设置",
                            true, false, false);
                }
            } catch (Throwable ignored) {}
        }
        return new Item("notify", "通知", desc, State.READY, "", "", "",
                true, false, false);
    }

    private static Item probeBattery(Context ctx) {
        String desc = "设为不限制，避免切后台后引擎被省电策略停掉";
        boolean ignoring = false;
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm != null) ignoring = pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
        } catch (Throwable ignored) {}
        if (ignoring) {
            return new Item("battery", "电池优化", desc, State.READY, "", "", "",
                    true, false, false);
        }
        return new Item("battery", "电池优化", desc, State.NEED,
                "系统仍可能省电限制后台（未设为不限制）", "battery", "去设置",
                true, false, false);
    }

    private static Item probeAutostart(Context ctx) {
        String family = VendorHints.familyFor(Build.MANUFACTURER, Build.BRAND);
        String appLabel = "DeepSeek Harness";
        try {
            CharSequence label = ctx.getApplicationInfo().loadLabel(ctx.getPackageManager());
            if (label != null && label.length() > 0) appLabel = label.toString();
        } catch (Throwable ignored) {}
        String desc = VendorHints.familyLabel(family) + " 的自启动 / 后台管理，无法自动检测";
        String acks = OnboardingState.manualAcks(ctx);
        boolean acked = OnboardingFlow.containsToken(acks, OnboardingState.ACK_AUTOSTART);
        String reason = "无法自动检测（厂商设置）：需手动允许自启动 / 后台活动，否则清后台后引擎可能被停\n"
                + VendorHints.autostartInstructions(family, appLabel)
                + (acked ? "\n已手动确认（不代表系统状态）" : "");
        return new Item("autostart", "自启动 / 后台管理", desc, State.WARN, reason,
                "autostart", "去设置", false, true, acked);
    }

    /**
     * 设备兼容性自检：只提示、不阻断。壳内核运行时只随包 arm64-v8a；旧 Android / WebView
     * 可能缺少前端所需能力。这里把版本摊开，便于用户和日志定位。
     */
    private static Item probeDeviceCompat(Context ctx) {
        boolean arm64 = false;
        try {
            String[] abis = Build.SUPPORTED_ABIS;
            if (abis != null) {
                for (int i = 0; i < abis.length; i++) {
                    if ("arm64-v8a".equals(abis[i])) {
                        arm64 = true;
                        break;
                    }
                }
            }
        } catch (Throwable ignored) {}
        String webView = webViewVersion(ctx);
        int webMajor = webViewMajor(webView);
        String detail = (arm64 ? "arm64-v8a" : "非 arm64-v8a")
                + " · Android " + Build.VERSION.RELEASE + "（API " + Build.VERSION.SDK_INT + "）"
                + (webView.length() > 0 ? " · WebView " + webView : "");
        if (!arm64) {
            return new Item("device_compat", "设备兼容性", detail, State.NEED,
                    "本机缺少 arm64-v8a。内核运行时和语音库只支持 arm64-v8a 设备，无法保证启动",
                    "", "", false, false, false);
        }
        if (Build.VERSION.SDK_INT < 26) {
            return new Item("device_compat", "设备兼容性", detail, State.WARN,
                    "当前 Android 版本低于支持的 Android 8.0；部分系统 API 可能不可用，建议升级系统",
                    "", "", false, false, false);
        }
        if (webMajor > 0 && webMajor < 100) {
            return new Item("device_compat", "设备兼容性", detail, State.WARN,
                    "系统 WebView 较旧（Chromium " + webMajor + "）。界面可能样式异常或白屏，请在应用商店更新 Android System WebView / Chrome",
                    "", "", false, false, false);
        }
        if (webView.length() == 0) {
            return new Item("device_compat", "设备兼容性", detail, State.WARN,
                    "无法读取系统 WebView 版本；如果界面白屏，请更新 Android System WebView / Chrome",
                    "", "", false, false, false);
        }
        return new Item("device_compat", "设备兼容性", detail, State.READY, "", "", "", false, false, false);
    }

    private static String webViewVersion(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return "";
        try {
            android.content.pm.PackageInfo pi = WebView.getCurrentWebViewPackage();
            return pi == null || pi.versionName == null ? "" : pi.versionName;
        } catch (Throwable ignored) {
            return "";
        }
    }

    private static int webViewMajor(String versionName) {
        if (versionName == null || versionName.length() == 0) return -1;
        int end = 0;
        while (end < versionName.length() && Character.isDigit(versionName.charAt(end))) end++;
        if (end == 0) return -1;
        try {
            return Integer.parseInt(versionName.substring(0, end));
        } catch (Throwable ignored) {
            return -1;
        }
    }

    private static Item probeStorage(Context ctx) {
        String title = "所有文件访问";
        String desc = "读写 /sdcard，AI 才能处理你的文件";
        int sdk = Build.VERSION.SDK_INT;
        if (sdk < 30) {
            boolean granted = hasPermission(ctx, "android.permission.WRITE_EXTERNAL_STORAGE");
            if (granted) {
                return new Item("storage", title, desc, State.READY, "", "", "",
                        true, false, false);
            }
            return new Item("storage", title, desc, State.NEED,
                    "未授予存储权限", "storage_request", "去授权", true, false, false);
        }

        boolean allFiles = false;
        try { allFiles = Environment.isExternalStorageManager(); } catch (Throwable ignored) {}
        if (allFiles) {
            return new Item("storage", title, desc, State.READY, "", "", "",
                    true, false, false);
        }

        boolean legacyTarget = false;
        try { legacyTarget = ctx.getApplicationInfo().targetSdkVersion < 30; } catch (Throwable ignored) {}
        if (legacyTarget) {
            // targetSdk < 30 在 Android 11+ 走 legacy 存储：设置项的值可能和实际可写能力不一致，
            // 用一次真实的临时文件写删来校准，避免把本来能写的情况误报成未授权。
            boolean writePerm = hasPermission(ctx, "android.permission.WRITE_EXTERNAL_STORAGE");
            if (!writePerm) {
                return new Item("storage", title, desc, State.NEED,
                        "未授予存储权限（/sdcard 不可写）", "storage_request", "去授权",
                        true, false, false);
            }
            if (externalStorageWritable()) {
                return new Item("storage", title, desc, State.READY,
                        "已可读写 /sdcard（兼容模式）", "", "", true, false, false);
            }
            return new Item("storage", title, desc, State.NEED,
                    "无法写入 /sdcard（未授予所有文件访问）", "storage_all", "去设置",
                    true, false, false);
        }
        return new Item("storage", title, desc, State.NEED,
                "未授予所有文件访问（/sdcard）", "storage_all", "去设置",
                true, false, false);
    }

    private static Item probeOverlay(Context ctx) {
        String desc = "小鲸鱼浮球与虚拟屏预览需要";
        if (Build.VERSION.SDK_INT < 23) {
            return new Item("overlay", "悬浮窗", desc, State.READY,
                    "本机系统无需单独授权", "", "", true, false, false);
        }
        boolean ok = false;
        try { ok = Settings.canDrawOverlays(ctx); } catch (Throwable ignored) {}
        if (ok) {
            return new Item("overlay", "悬浮窗", desc, State.READY, "", "", "",
                    true, false, false);
        }
        return new Item("overlay", "悬浮窗", desc, State.NEED,
                "未授予悬浮窗权限（小鲸鱼浮球/虚拟屏预览需要）", "overlay", "去设置",
                true, false, false);
    }

    private static Item probeNotifyAccess(Context ctx) {
        String desc = "读取通知（验证码、聊天消息、动账提醒）";
        ComponentName cn = new ComponentName(ctx, NotifyListenerService.class);
        boolean listed;
        try {
            listed = componentListed(Settings.Secure.getString(ctx.getContentResolver(),
                    "enabled_notification_listeners"), cn);
        } catch (Throwable t) {
            listed = false;
        }
        boolean connected = false;
        if (listed) {
            try { connected = PlatformHost.get(ctx).notifyStore().isConnected(); } catch (Throwable ignored) {}
        }
        if (listed && connected) {
            return new Item("notify_access", "通知使用权", desc, State.READY, "", "", "",
                    true, false, false);
        }
        if (listed) {
            return new Item("notify_access", "通知使用权", desc, State.NEED,
                    "已授权，但通知监听服务尚未连接（稍等或重新开启）",
                    "notify_access_wait", "去设置", true, false, false);
        }
        return new Item("notify_access", "通知使用权", desc, State.NEED,
                "未授予通知使用权", "notify_access", "去设置", true, false, false);
    }

    private static Item probeUsage(Context ctx) {
        String desc = "查看各应用使用时长";
        AppOpsManager ops;
        try {
            ops = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);
        } catch (Throwable t) {
            ops = null;
        }
        if (ops == null) {
            return new Item("usage", "使用情况访问", desc, State.WARN,
                    "无法读取使用情况访问状态", "usage", "去设置", true, false, false);
        }
        try {
            int mode = ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(), ctx.getPackageName());
            if (mode == AppOpsManager.MODE_ALLOWED) {
                return new Item("usage", "使用情况访问", desc, State.READY, "", "", "",
                        true, false, false);
            }
            return new Item("usage", "使用情况访问", desc, State.NEED,
                    "未授予使用情况访问", "usage", "去设置", true, false, false);
        } catch (SecurityException se) {
            return new Item("usage", "使用情况访问", desc, State.WARN,
                    "系统拒绝查询，请在系统设置手动确认", "usage", "去设置", true, false, false);
        } catch (Throwable t) {
            return new Item("usage", "使用情况访问", desc, State.WARN,
                    "无法查询使用情况访问状态", "usage", "去设置", true, false, false);
        }
    }

    private static Item permissionSummary(List<Item> automation, List<Item> background,
                                          List<Item> optional, Context ctx) {
        List<Item> all = new ArrayList<Item>();
        all.addAll(automation);
        all.addAll(background);
        all.addAll(optional);

        int total = 0;
        int ready = 0;
        List<Item> missing = new ArrayList<Item>();
        for (int i = 0; i < all.size(); i++) {
            Item it = all.get(i);
            if (!it.configurable) continue;
            total++;
            if (it.isReady()) ready++;
            else missing.add(it);
        }
        String firstMissingSegment = "";
        if (!missing.isEmpty()) {
            if (anyUnready(automation)) firstMissingSegment = OnboardingFlow.AUTOMATION;
            else if (anyUnready(background)) firstMissingSegment = OnboardingFlow.BACKGROUND;
            else if (anyUnready(optional)) firstMissingSegment = OnboardingFlow.OPTIONAL;
        }

        StringBuilder reason = new StringBuilder();
        reason.append("已就绪 ").append(ready).append(" / ").append(total).append(" 项（全部可选）");
        if (missing.isEmpty()) {
            reason.append("；全部已就绪");
        } else {
            reason.append("；未授权：");
            int show = Math.min(3, missing.size());
            for (int i = 0; i < show; i++) {
                if (i > 0) reason.append("、");
                reason.append(missing.get(i).title);
            }
            if (missing.size() > show) reason.append(" 等 ").append(missing.size()).append(" 项");
        }
        String acks = OnboardingState.manualAcks(ctx);
        if (OnboardingFlow.containsToken(acks, OnboardingState.ACK_AUTOSTART)) {
            reason.append("；自启动/后台管理已手动确认（无法自动检测）");
        } else {
            reason.append("；自启动/后台管理无法自动检测");
        }

        String fix = firstMissingSegment.length() > 0 ? "goto:" + firstMissingSegment : "";
        State st = missing.isEmpty() ? State.READY : State.WARN;
        return new Item("perm_summary", "权限摘要", "全部权限可选，不影响进入聊天",
                st, reason.toString(), fix, fix.length() > 0 ? "去补授权" : "",
                false, false, false);
    }

    private static boolean anyUnready(List<Item> items) {
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            if (it.configurable && !it.isReady()) return true;
        }
        return false;
    }

    // ==================== root ====================

    /**
     * 点「检测 root」后在后台线程调用：跑一次 su -c id 并缓存结果。
     * 默认探测不调用它，避免一进段就弹出 root 管理器授权框。
     */
    public static int runRootProbeNow(Context ctx) {
        String su = findSuPath();
        boolean granted = su != null && suIdGranted(su);
        synchronized (ROOT_LOCK) {
            rootProbed = true;
            rootGranted = granted;
            rootCheckedAt = System.currentTimeMillis();
        }
        if (su == null) return ROOT_NO_SU;
        return granted ? ROOT_GRANTED : ROOT_DENIED;
    }

    private static String findSuPath() {
        for (int i = 0; i < SU_CANDIDATES.length; i++) {
            String candidate = SU_CANDIDATES[i];
            if ("su".equals(candidate)) {
                String path = System.getenv("PATH");
                if (path != null) {
                    String[] dirs = path.split(File.pathSeparator);
                    for (int j = 0; j < dirs.length; j++) {
                        if (dirs[j] == null || dirs[j].length() == 0) continue;
                        File f = new File(dirs[j], "su");
                        if (f.isFile()) return f.getAbsolutePath();
                    }
                }
            } else {
                File f = new File(candidate);
                if (f.isFile()) return f.getAbsolutePath();
            }
        }
        return null;
    }

    /** 与 PrivilegeStatus 同判据：退出码 0 即 root；3 秒拿不到结果按未授权处理。 */
    private static boolean suIdGranted(String su) {
        java.lang.Process p = null;
        try {
            p = new ProcessBuilder(su, "-c", "id").redirectErrorStream(true).start();
            long deadline = System.currentTimeMillis() + 3_000L;
            while (System.currentTimeMillis() < deadline) {
                try {
                    int code = p.exitValue();
                    return code == 0;
                } catch (IllegalThreadStateException alive) {
                    try { Thread.sleep(50); } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        return false;
                    }
                }
            }
            return false;
        } catch (Throwable t) {
            return false;
        } finally {
            if (p != null) {
                try { p.destroy(); } catch (Throwable ignored) {}
            }
        }
    }

    // ==================== Shizuku 授权流 ====================

    public static boolean shizukuGranted() {
        try {
            return Shizuku.pingBinder()
                    && Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED;
        } catch (Throwable t) {
            return false;
        }
    }

    /** 反射调用 requestPermission：编译检查桩只暴露 pingBinder/checkSelfPermission，且版本间签名可能变。 */
    public static boolean requestShizukuPermission() {
        try {
            Class<?> cls = Class.forName("rikka.shizuku.Shizuku");
            cls.getMethod("requestPermission", int.class).invoke(null, SHIZUKU_REQUEST_CODE);
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    /**
     * 注册授权结果监听；真正拿到结果仍以 checkSelfPermission 为准（回调可能丢/重复）。
     * 返回的监听句柄由调用方在结束或销毁时移除。
     */
    public static Object addShizukuPermissionListener(final Runnable onResult) {
        if (onResult == null) return null;
        try {
            final Class<?> iface = Class.forName("rikka.shizuku.Shizuku$OnRequestPermissionResultListener");
            Object proxy = Proxy.newProxyInstance(iface.getClassLoader(), new Class<?>[]{iface},
                    new InvocationHandler() {
                        @Override
                        public Object invoke(Object p, Method m, Object[] args) {
                            if (m != null && "onRequestPermissionResult".equals(m.getName())) {
                                try { onResult.run(); } catch (Throwable ignored) {}
                            }
                            return null;
                        }
                    });
            Class<?> cls = Class.forName("rikka.shizuku.Shizuku");
            cls.getMethod("addRequestPermissionResultListener", iface).invoke(null, proxy);
            return proxy;
        } catch (Throwable t) {
            return null;
        }
    }

    public static void removeShizukuPermissionListener(Object handle) {
        if (handle == null) return;
        try {
            Class<?> iface = Class.forName("rikka.shizuku.Shizuku$OnRequestPermissionResultListener");
            Class<?> cls = Class.forName("rikka.shizuku.Shizuku");
            cls.getMethod("removeRequestPermissionResultListener", iface).invoke(null, handle);
        } catch (Throwable ignored) {}
    }

    /**
     * 用真实请求逼 Shizuku 弹授权框：requestPermission 在部分 ROM 上不弹，
     * 而 Shizuku 应用收到真实 binder/rish 请求时才会弹。这里只发起，不等待结果。
     */
    public static void triggerShizukuPrompt(final Context ctx) {
        if (ctx == null) return;
        final Context app = ctx.getApplicationContext();
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    Class<?> cls = Class.forName("rikka.shizuku.Shizuku");
                    cls.getMethod("getBinder").invoke(null);
                } catch (Throwable ignored) {}
            }
        }, "onboarding-shizuku-binder").start();

        new Thread(new Runnable() {
            @Override public void run() {
                java.lang.Process p = null;
                try {
                    File dex = SupportAssets.ensureRishDex(app);
                    if (dex == null || !dex.isFile()) {
                        FaultRecorder.logEvent(app, "ONBOARD", "rish dex unavailable");
                        return;
                    }
                    try { Os.chmod(dex.getAbsolutePath(), 0444); } catch (Throwable ignored) {}
                    ProcessBuilder pb = new ProcessBuilder(
                            "/system/bin/app_process",
                            "-Djava.class.path=" + dex.getAbsolutePath(),
                            "/system/bin",
                            "--nice-name=rish",
                            "rikka.shizuku.shell.ShizukuShellLoader",
                            "-c", "id");
                    Map<String, String> env = pb.environment();
                    env.remove("LD_LIBRARY_PATH");
                    env.remove("LD_PRELOAD");
                    env.remove("LD_DEBUG");
                    env.put("RISH_APPLICATION_ID", app.getPackageName());
                    pb.redirectErrorStream(true);
                    p = pb.start();
                    long deadline = System.currentTimeMillis() + 9_000L;
                    while (System.currentTimeMillis() < deadline) {
                        try {
                            p.exitValue();
                            return;
                        } catch (IllegalThreadStateException alive) {
                            try { Thread.sleep(100); } catch (InterruptedException ie) {
                                Thread.currentThread().interrupt();
                                return;
                            }
                        }
                    }
                } catch (Throwable t) {
                    FaultRecorder.logEvent(app, "ONBOARD", "rish prompt failed: " + t);
                } finally {
                    if (p != null) {
                        try { p.destroy(); } catch (Throwable ignored) {}
                    }
                }
            }
        }, "onboarding-shizuku-rish").start();
    }

    private static boolean shizukuInstalled(Context ctx) {
        String[] pkgs = {"moe.shizuku.privileged.api", "rikka.shizuku"};
        for (int i = 0; i < pkgs.length; i++) {
            try {
                ctx.getPackageManager().getPackageInfo(pkgs[i], 0);
                return true;
            } catch (Throwable ignored) {}
        }
        return false;
    }

    // ==================== 修复 Intent ====================

    /**
     * 打开某项的系统设置：统一 resolveActivity + try/catch，任何一步失败都回退到应用详情。
     * 返回 false 表示连应用详情也打不开，调用方提示手动路径而不是崩溃。
     */
    public static boolean launchFix(Activity activity, String fix) {
        if (activity == null) return false;
        Intent[] candidates = fixIntents(activity, fix);
        for (int i = 0; i < candidates.length; i++) {
            if (tryStart(activity, candidates[i])) return true;
        }
        return false;
    }

    private static boolean tryStart(Activity activity, Intent intent) {
        if (intent == null) return false;
        try {
            if (intent.resolveActivity(activity.getPackageManager()) == null) return false;
            activity.startActivity(intent);
            return true;
        } catch (Throwable t) {
            FaultRecorder.logEvent(activity, "ONBOARD", "intent failed: " + t.getClass().getSimpleName());
            return false;
        }
    }

    public static boolean openShizukuApp(Activity activity) {
        if (activity == null) return false;
        String[] pkgs = {"moe.shizuku.privileged.api", "rikka.shizuku"};
        for (int i = 0; i < pkgs.length; i++) {
            try {
                Intent launch = activity.getPackageManager().getLaunchIntentForPackage(pkgs[i]);
                if (tryStart(activity, launch)) return true;
            } catch (Throwable ignored) {}
        }
        return launchFix(activity, "app_details");
    }

    private static Intent[] fixIntents(Context ctx, String fix) {
        List<Intent> list = new ArrayList<Intent>();
        String pkg = ctx.getPackageName();
        if ("a11y".equals(fix) || "a11y_wait".equals(fix)) {
            list.add(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
        } else if ("install".equals(fix)) {
            if (Build.VERSION.SDK_INT >= 26) {
                list.add(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + pkg)));
            }
        } else if ("write_settings".equals(fix)) {
            if (Build.VERSION.SDK_INT >= 23) {
                list.add(new Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS,
                        Uri.parse("package:" + pkg)));
            }
        } else if ("notify".equals(fix)) {
            if (Build.VERSION.SDK_INT >= 26) list.add(appNotificationIntent(ctx));
        } else if ("notify_channel".equals(fix)) {
            if (Build.VERSION.SDK_INT >= 26) {
                Intent i = new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS);
                i.putExtra(Settings.EXTRA_APP_PACKAGE, pkg);
                i.putExtra(Settings.EXTRA_CHANNEL_ID, "dsh_core");
                list.add(i);
                list.add(appNotificationIntent(ctx));
            }
        } else if ("battery".equals(fix)) {
            // Manifest 已声明 REQUEST_IGNORE_BATTERY_OPTIMIZATIONS，否则直接请求会被系统拒绝；
            // 部分 ROM 不认直接请求页，再退系统电池优化列表。
            list.add(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                    Uri.parse("package:" + pkg)));
            list.add(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
        } else if ("autostart".equals(fix)) {
            String family = VendorHints.familyFor(Build.MANUFACTURER, Build.BRAND);
            String[] components = VendorHints.autostartComponents(family);
            for (int i = 0; i < components.length; i++) {
                int slash = components[i].indexOf('/');
                if (slash <= 0 || slash >= components[i].length() - 1) continue;
                Intent target = new Intent();
                target.setComponent(new ComponentName(
                        components[i].substring(0, slash), components[i].substring(slash + 1)));
                list.add(target);
            }
        } else if ("storage_all".equals(fix)) {
            if (Build.VERSION.SDK_INT >= 30) {
                list.add(new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                        Uri.parse("package:" + pkg)));
                list.add(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION));
            }
        } else if ("overlay".equals(fix)) {
            if (Build.VERSION.SDK_INT >= 23) {
                list.add(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + pkg)));
            }
        } else if ("notify_access".equals(fix) || "notify_access_wait".equals(fix)) {
            list.add(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
        } else if ("usage".equals(fix)) {
            list.add(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS));
        }
        list.add(appDetailsIntent(ctx));
        return list.toArray(new Intent[list.size()]);
    }

    private static Intent appNotificationIntent(Context ctx) {
        Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
        i.putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
        return i;
    }

    private static Intent appDetailsIntent(Context ctx) {
        return new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + ctx.getPackageName()));
    }

    // ==================== 工具 ====================

    private static boolean hasPermission(Context ctx, String permission) {
        try {
            return ctx.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
        } catch (Throwable t) {
            return false;
        }
    }

    private static boolean componentListed(String list, ComponentName component) {
        if (list == null || list.length() == 0 || component == null) return false;
        String full = component.flattenToString();
        String shortForm = component.flattenToShortString();
        String[] parts = list.split("[:;,]");
        for (int i = 0; i < parts.length; i++) {
            String s = parts[i] == null ? "" : parts[i].trim();
            if (s.length() == 0) continue;
            if (s.equalsIgnoreCase(full) || s.equalsIgnoreCase(shortForm)) return true;
        }
        return false;
    }

    private static boolean externalStorageWritable() {
        File dir = null;
        try {
            dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        } catch (Throwable ignored) {}
        if (dir == null || (!dir.isDirectory() && !dir.mkdirs())) {
            try { dir = Environment.getExternalStorageDirectory(); } catch (Throwable ignored) {}
        }
        if (dir == null || !dir.isDirectory()) return false;
        File probe = new File(dir, ".dsh_onboarding_probe_" + Process.myPid() + "_" + System.nanoTime());
        try {
            if (!probe.createNewFile()) return false;
            return probe.isFile();
        } catch (Throwable t) {
            return false;
        } finally {
            try { probe.delete(); } catch (Throwable ignored) {}
        }
    }

    private static String truncate(String s, int max) {
        if (s == null) return "";
        if (max <= 0 || s.length() <= max) return s;
        return s.substring(0, max - 1) + "…";
    }
}

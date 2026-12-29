package com.deepseek.harness.web;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.DocumentsContract;
import android.provider.Settings;
import android.widget.Toast;

import com.deepseek.harness.app.BuildEnvInstaller;
import com.deepseek.harness.app.CoreService;
import com.deepseek.harness.app.EngineEnvironment;
import com.deepseek.harness.app.EnginePorts;
import com.deepseek.harness.app.EngineSupervisor;
import com.deepseek.harness.app.PrivilegeStatus;
import com.deepseek.harness.backup.BackupOps;
import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.diag.FaultRecorder;
import com.deepseek.harness.platform.AndroidFileLauncher;
import com.deepseek.harness.platform.NotifyArchive;
import com.deepseek.harness.platform.OpenRoute;
import com.deepseek.harness.platform.ScheduleRoute;
import com.deepseek.harness.upgrade.PayloadLayout;
import com.deepseek.harness.upgrade.UpgradeFiles;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import rikka.shizuku.Shizuku;

import java.io.File;
import java.io.RandomAccessFile;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * 设置二级页的壳侧状态与动作：
 *   state  —— perm / workspace / plugins / rescue / schedules / buildEnv / log
 *   action —— perm.action / workspace.change / plugin.toggle / rescue.toggle /
 *             schedule.cancel / open.url / buildenv.install / buildenv.cancel /
 *             buildenv.resolve / log.view / log.share / log.clear /
 *             snapshot / backup.snapshotImport / backup.import / update.check /
 *             notification.history
 *
 * 线程边界：ctlStateJson 在 JavaBridge 线程被每 2 秒调用，本类所有状态读取都不碰视图、
 * 不跑 su（root 探测与 Shizuku 检查走带 TTL 的后台线程）；UI 相关动作一律 post 回主线程。
 * 所有返回沿用壳的 {ok,...} JSON 字符串风格，调用方负责拼进 ShellActivity 的桥响应。
 */
public final class CtlExtras {

    private static final String TAG = "CtlExtras";

    /** 系统目录选择器（SAF）的 requestCode；与 ShellActivity 的附件选择码错开。 */
    static final int REQ_WORKSPACE_TREE = 4002;
    private static final int REQ_STORAGE_PERMISSION = 4001;

    private static final String KEY_WORKSPACE = EngineEnvironment.KEY_WORKSPACE;
    // 安全模式标记放在新壳自己的键上，不沿用旧壳的 safe_mode_active / engine_boot_failures。
    private static final String KEY_SAFE_MODE = "shell_safe_mode_active";
    private static final String KEY_SAFE_STASH = "shell_safe_mode_stash";
    private static final Pattern SAFE_STASH_NAME =
            Pattern.compile("^web\\.userlayer-\\d{8}-\\d{6}(-\\d{1,3})?$");

    private static final String PROFILE_PATCH = "cordis.patch.yml";
    // 设置页宿主插件本身不放进开关列表：关掉它设置二级页就全没了。
    private static final String SETTINGS_HOST_PLUGIN = "android-console";

    private static final String[][] PERM_ROWS = {
            {"storage", "所有文件访问", "读写 /sdcard，AI 才能碰你的文件"},
            {"notify", "通知", "AI 发通知、定时任务提醒"},
            {"overlay", "悬浮窗", "黑鲸鱼悬浮窗 / 虚拟屏预览"},
            {"battery", "电池优化", "设为「不限制」，否则切后台引擎会被杀"},
            {"root", "root（超级用户）", "替代 Shizuku 跑特权命令：装应用 / 改设置 / 任意 shell"},
            {"shizuku", "Shizuku（免 root 特权通道）", "有 root 时用 root；没 root 时装 Shizuku 走同一套能力"},
            {"a11y", "无障碍服务（读屏 / 点屏）", "android_screen / tap / type / see（不需要 root 或 Shizuku）"},
            {"install", "安装未知应用", "android_package 装 APK 用"},
    };

    private static final String[][] PLUGIN_INFO = {
            {"ui-context-menu", "上下文菜单", "消息与文件的右键 / 长按菜单"},
            {"ui-file-drag", "文件拖拽", "把文件拖进输入区"},
            {"llm-deepseek-account", "DeepSeek 账号", "官方通道的账号与模型覆盖"},
            {"session-log-deepseek", "会话日志上报", "官方通道的会话日志上传"},
            {"plugin-market", "插件市场", "发现并安装社区插件"},
            {"toolbox", "工具盒", "常驻工具开关面板"},
            {"ui-entry-customization", "入口自定义", "自定义侧边栏与界面入口"},
            {"purge-toggle", "清理开关", "隐私清理面板入口"},
            {"memory-ui", "记忆面板", "侧边栏的记忆入口"},
            {"user-profile-ui", "用户资料面板", "昵称、称呼与说话语气"},
            {"session-rewind", "会话回滚", "长按消息回滚到此处"},
            {"turn-notify", "轮次通知", "一轮结束弹横幅并提醒"},
            {"auto-summary-policy-v2", "自动摘要策略", "提前触发上下文压缩"},
            {"doc-media", "文档媒体", "对话里的文档与图片展示"},
            {"doc-actions", "文件动作", "用系统应用打开与分享文件"},
            {"roundtable", "圆桌", "多模型讨论面板"},
            {"another-me", "另一个我", "侧边栏「另一个我」面板"},
            {"tool-gate", "工具闸门", "按需解锁工具，少占工具表与上下文"},
            {"neuron-hub", "神经中枢", "每条消息先检索记忆并注入"},
            {"self-card", "自述面板", "侧边栏自述与经历"},
            {"settings-extensions", "插件与技能设置", "设置里的插件与技能页"},
            {"voice-reader", "流式朗读", "助手正文边产出边朗读"},
            {"oauth-surface", "订阅登录入口", "在设置里补上各家登录流程"},
    };

    private static final String[] SU_CANDIDATES = {
            "su", "/system/bin/su", "/system/xbin/su", "/sbin/su",
            "/vendor/bin/su", "/vendor/xbin/su", "/su/bin/su"
    };

    // root 探测最坏会跑几秒 su；缓存 5 分钟，绝不放在状态调用线程里。
    // 设置页每 2 秒轮询 state，TTL 太短会在用户未授权时反复触发 root 管理器的授权框；
    // 用户真去授权时用 root 行的「去授权」动作，会主动清缓存并重探一次。
    private static final long ROOT_TTL_MS = 300_000L;
    private static final long SHIZUKU_TTL_MS = 5_000L;
    private static volatile boolean rootGranted;
    private static volatile boolean rootProbed;
    private static volatile long rootCheckedAt;
    private static volatile boolean rootProbing;
    private static volatile boolean shizukuGranted;
    private static volatile boolean shizukuProbed;
    private static volatile long shizukuCheckedAt;
    private static volatile boolean shizukuProbing;

    private static final Object SCHEDULE_LOCK = new Object();
    private static final long SCHEDULE_CACHE_MS = 3_000L;
    private static JSONObject scheduleCache;
    private static long scheduleCacheAt;

    private static final Object RESCUE_LOCK = new Object();
    private static volatile boolean rescueBusy;

    // 自建环境的安装状态由后台线程写、JavaBridge 线程读；Activity 重建不丢（与旧壳字段同义）。
    private static final Object BUILDENV_LOCK = new Object();
    private static volatile boolean beInstalling;
    private static volatile String beStage = "";
    private static volatile List<BuildEnvInstaller.Source> beSources;   // null=还没查
    private static volatile boolean beResolving;
    private static volatile String beResolveErr = "";

    private static final int LOG_VIEW_TAIL_LINES = 200;

    private CtlExtras() {}

    // ------------------------------------------------------------ 状态

    /** 往 ctlStateJson 的结果里补本批字段；单项失败不拖垮其它字段。 */
    static void appendState(Activity activity, JSONObject out) {
        if (activity == null || out == null) return;
        Context app = activity.getApplicationContext();
        try { appendPerm(activity, app, out); } catch (Throwable t) { log("perm", t); }
        try { appendWorkspace(app, out); } catch (Throwable t) { log("workspace", t); }
        try { appendPlugins(app, out); } catch (Throwable t) { log("plugins", t); }
        try { appendRescue(app, out); } catch (Throwable t) { log("rescue", t); }
        try { appendSchedules(app, out); } catch (Throwable t) { log("schedules", t); }
        try { appendBuildEnv(app, out); } catch (Throwable t) { log("buildEnv", t); }
        try { appendLog(app, out); } catch (Throwable t) { log("log", t); }
    }

    private static void appendPerm(Activity activity, Context app, JSONObject out) throws JSONException {
        ensureShizukuProbe();
        ensureRootProbe(app);
        boolean suPresent = suBinaryPresent();
        boolean rootKnown = rootProbed;
        boolean shizukuKnown = shizukuProbed;
        JSONArray rows = new JSONArray();
        int granted = 0;
        for (int i = 0; i < PERM_ROWS.length; i++) {
            String id = PERM_ROWS[i][0];
            boolean ok = permOk(activity, id, rootKnown && rootGranted, shizukuKnown && shizukuGranted);
            boolean disabled = "root".equals(id) && !suPresent;
            String state;
            if ("root".equals(id)) {
                state = ok ? "已授权" : (suPresent ? (rootKnown ? "未授权" : "检测中") : "本机无 root");
            } else if ("shizuku".equals(id)) {
                state = ok ? "已授权" : (shizukuKnown ? "未授权" : "检测中");
            } else {
                state = ok ? "已授权" : "未授权";
            }
            if (ok) granted++;
            JSONObject row = new JSONObject();
            row.put("id", id);
            row.put("title", PERM_ROWS[i][1]);
            row.put("desc", PERM_ROWS[i][2]);
            row.put("ok", ok);
            row.put("disabled", disabled);
            row.put("state", state);
            rows.put(row);
        }
        JSONObject pm = new JSONObject();
        pm.put("summary", "已授权 " + granted + " / " + PERM_ROWS.length);
        pm.put("rows", rows);
        out.put("perm", pm);
    }

    private static boolean permOk(Activity activity, String id, boolean rootOk, boolean shizukuOk) {
        try {
            if ("storage".equals(id)) {
                if (Build.VERSION.SDK_INT >= 30) return Environment.isExternalStorageManager();
                return activity.checkSelfPermission("android.permission.WRITE_EXTERNAL_STORAGE")
                        == PackageManager.PERMISSION_GRANTED;
            }
            if ("notify".equals(id)) {
                NotificationManager nm = (NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
                return nm != null && nm.areNotificationsEnabled();
            }
            if ("overlay".equals(id)) return Settings.canDrawOverlays(activity);
            if ("battery".equals(id)) {
                PowerManager pm = (PowerManager) activity.getSystemService(Context.POWER_SERVICE);
                return pm != null && pm.isIgnoringBatteryOptimizations(activity.getPackageName());
            }
            if ("root".equals(id)) return rootOk;
            if ("shizuku".equals(id)) return shizukuOk;
            if ("a11y".equals(id)) return a11yEnabled(activity);
            if ("install".equals(id)) {
                return Build.VERSION.SDK_INT < 26 || activity.getPackageManager().canRequestPackageInstalls();
            }
        } catch (Throwable ignored) {}
        return false;
    }

    private static boolean a11yEnabled(Context ctx) {
        try {
            String services = Settings.Secure.getString(ctx.getContentResolver(),
                    Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
            if (services == null) return false;
            String pkg = ctx.getPackageName().toLowerCase(Locale.US);
            return services.toLowerCase(Locale.US).contains(pkg + "/");
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static void appendWorkspace(Context app, JSONObject out) throws JSONException {
        String path = workspacePath(app);
        JSONObject ws = new JSONObject();
        ws.put("path", path);
        ws.put("unset", path.isEmpty());
        out.put("workspace", ws);
    }

    private static String workspacePath(Context app) {
        try {
            SharedPreferences sp = app.getSharedPreferences(EnginePorts.PREFS, Context.MODE_PRIVATE);
            String p = sp.getString(KEY_WORKSPACE, "");
            return p == null ? "" : p;
        } catch (Throwable ignored) {
            return "";
        }
    }

    private static void appendPlugins(Context app, JSONObject out) throws JSONException {
        File f = profilePatchFile(app);
        List<PluginRow> rows = new ArrayList<PluginRow>();
        if (f.isFile()) {
            try {
                rows = parsePlugins(splitLines(normalizeText(UpgradeFiles.readText(f))));
            } catch (Throwable t) {
                log("read profile patch", t);
            }
        }
        JSONArray arr = new JSONArray();
        Set<String> seen = new HashSet<String>();
        int on = 0;
        for (int i = 0; i < rows.size(); i++) {
            PluginRow r = rows.get(i);
            if (r.id == null || r.id.isEmpty() || SETTINGS_HOST_PLUGIN.equals(r.id)) continue;
            if (!seen.add(r.id)) continue;
            String[] info = pluginInfo(r.id);
            String title = info[0] != null ? info[0] : (r.name.isEmpty() ? r.id : r.name);
            String desc = info[1] != null ? info[1]
                    : (r.name.isEmpty() ? "profile 里的插件条目" : "插件 " + r.name);
            JSONObject row = new JSONObject();
            row.put("id", r.id);
            row.put("title", title);
            row.put("desc", desc);
            row.put("on", !r.disabled);
            if (!r.disabled) on++;
            arr.put(row);
        }
        JSONObject pg = new JSONObject();
        pg.put("summary", "已启用 " + on + " / " + arr.length());
        pg.put("rows", arr);
        out.put("plugins", pg);
    }

    private static void appendRescue(Context app, JSONObject out) throws JSONException {
        boolean safe = safeModeActive(app);
        JSONObject rs = new JSONObject();
        rs.put("safeMode", safe);
        // 新壳的守护计数是「重拉次数」，不是旧壳的「连续启动失败」，不拿来冒充 fails。
        rs.put("fails", 0);
        rs.put("warn", false);
        rs.put("desc", safe
                ? "已旁置 profile 的用户层（cordis.patch.yml），引擎现在跑在出厂配置上；会话、凭据、设置都还在。修好后再退出安全模式，把用户层还回去。"
                : "引擎跑在你自己的配置上。怀疑插件把配置写坏了时，从这里进一次安全模式：只旁置 profile 的 cordis.patch.yml，用出厂配置启动。");
        out.put("rescue", rs);
    }

    private static void appendSchedules(Context app, JSONObject out) throws JSONException {
        JSONObject list;
        try {
            list = schedules(app);
        } catch (Throwable t) {
            list = new JSONObject();
            list.put("ok", false);
            list.put("items", new JSONArray());
            list.put("history", new JSONArray());
            list.put("lifeError", "读取定时任务失败: " + t.getMessage());
        }
        out.put("schedules", list);
    }

    /**
     * 自建环境状态，字段与旧壳同形（installed/summary/statusText/installing/stage/
     * resolving/err/sources）。这里只做本地文件判断，网络查询与安装都在动作的后台线程里。
     */
    private static void appendBuildEnv(Context app, JSONObject out) throws JSONException {
        boolean installed = BuildEnvInstaller.isInstalled(app);
        boolean installing = beInstalling;
        List<BuildEnvInstaller.Source> sources = beSources;
        JSONArray arr = new JSONArray();
        if (sources != null) {
            for (int i = 0; i < sources.size(); i++) {
                JSONObject s = new JSONObject();
                s.put("index", i);
                s.put("label", sources.get(i).label);
                arr.put(s);
            }
        }
        JSONObject be = new JSONObject();
        be.put("installed", installed);
        be.put("summary", installing ? "安装中…" : (installed ? "已就绪" : "未安装"));
        be.put("statusText", BuildEnvInstaller.statusText(app));
        be.put("installing", installing);
        String stage = beStage;
        be.put("stage", stage == null ? "" : stage);
        be.put("resolving", beResolving);
        String err = beResolveErr;
        be.put("err", err == null ? "" : err);
        be.put("sources", arr);
        out.put("buildEnv", be);
    }

    /** 日志页顶部一行摘要 + 文件路径；面板本身走引擎的 /console-log，不经壳。 */
    private static void appendLog(Context app, JSONObject out) throws JSONException {
        File f = EngineEnvironment.engineLogFile(app);
        String summary;
        try {
            if (!f.isFile()) {
                summary = "还没有日志（引擎没启动过）";
            } else {
                summary = "dsh-web.log · " + (f.length() / 1024) + " KB · "
                        + new SimpleDateFormat("MM-dd HH:mm", Locale.US).format(new Date(f.lastModified()));
            }
        } catch (Throwable t) {
            summary = "日志不可读";
        }
        JSONObject lg = new JSONObject();
        lg.put("summary", summary);
        lg.put("path", f.getAbsolutePath());
        out.put("log", lg);
    }

    // ------------------------------------------------------------ 动作分发

    /** 返回 JSON 字符串；不认识的 action 返回 null，交回 ShellActivity 保持原行为。 */
    static String action(Activity activity, String id, String arg) {
        if (activity == null || id == null) return null;
        try {
            if ("perm.action".equals(id)) return permAction(activity, arg);
            if ("workspace.change".equals(id)) return workspaceChange(activity);
            if ("plugin.toggle".equals(id)) return pluginToggle(activity, arg);
            if ("rescue.toggle".equals(id)) return rescueToggle(activity);
            if ("schedule.cancel".equals(id)) return scheduleCancel(activity, arg);
            if ("open.url".equals(id)) return openUrl(activity, arg);
            if ("buildenv.install".equals(id)) return buildEnvInstall(activity, arg);
            if ("buildenv.cancel".equals(id)) return buildEnvCancel(activity);
            if ("buildenv.resolve".equals(id)) return buildEnvResolve(activity);
            if ("log.view".equals(id)) return logView(activity);
            if ("log.share".equals(id)) return logShare(activity);
            if ("log.clear".equals(id)) return logClear(activity);
            if ("snapshot".equals(id)) return BackupOps.snapshot(activity);
            if ("backup.snapshotImport".equals(id)) {
                if (rescueBusy) return fail("安全模式正在切换，请稍候再还原备份");
                return BackupOps.openSnapshotPicker(activity);
            }
            if ("backup.import".equals(id)) return BackupOps.zipImportRefused(activity);
            if ("update.check".equals(id)) return UpdateChecker.check(activity);
            if ("notification.history".equals(id)) return notificationHistory(activity);
        } catch (Throwable t) {
            return fail("动作执行失败：" + t.getMessage());
        }
        return null;
    }

    /**
     * 通知历史：只读 filesDir/notification-history（旧壳同一份文件格式）。
     * 走 dshshell 受信文档桥，不新开网络路由；读不出来也回 ok:false，不抛。
     */
    private static String notificationHistory(Activity activity) {
        try {
            List<Map<String, Object>> items = NotifyArchive.list(activity.getFilesDir());
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            out.put("items", items);
            out.put("count", Integer.valueOf(items.size()));
            return MiniJson.stringify(out);
        } catch (Throwable t) {
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.FALSE);
            out.put("error", "读取通知历史失败：" + t.getMessage());
            return MiniJson.stringify(out);
        }
    }

    // ------------------------------------------------------------ 权限动作

    private static String permAction(final Activity activity, String id) {
        String pid = id == null ? "" : id.trim();
        try {
            if ("storage".equals(pid)) {
                if (Build.VERSION.SDK_INT >= 30) {
                    Intent i = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                            Uri.parse("package:" + activity.getPackageName()));
                    if (postSettings(activity, i, null)) return ok("已打开所有文件访问设置");
                    i = new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION);
                    if (postSettings(activity, i, "无法打开所有文件访问设置")) return ok("已打开所有文件访问设置");
                    return fail("无法打开所有文件访问设置");
                }
                activity.runOnUiThread(new Runnable() {
                    public void run() {
                        try {
                            activity.requestPermissions(
                                    new String[]{"android.permission.WRITE_EXTERNAL_STORAGE"},
                                    REQ_STORAGE_PERMISSION);
                        } catch (Throwable t) {
                            toast(activity, "无法申请存储权限");
                        }
                    }
                });
                return ok("请在系统弹窗里允许存储权限");
            }
            if ("notify".equals(pid)) {
                Intent i;
                if (Build.VERSION.SDK_INT >= 26) {
                    i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                    i.putExtra(Settings.EXTRA_APP_PACKAGE, activity.getPackageName());
                } else {
                    i = appDetailsIntent(activity);
                }
                if (!postSettings(activity, i, "无法打开通知设置")) return fail("无法打开通知设置");
                return ok("已打开通知设置");
            }
            if ("overlay".equals(pid)) {
                Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + activity.getPackageName()));
                if (!postSettings(activity, i, null)
                        && !postSettings(activity, appDetailsIntent(activity), "无法打开悬浮窗设置")) {
                    return fail("无法打开悬浮窗设置");
                }
                return ok("已打开悬浮窗设置");
            }
            if ("battery".equals(pid)) {
                Intent i;
                if (activity.checkSelfPermission("android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS")
                        == PackageManager.PERMISSION_GRANTED) {
                    i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                            Uri.parse("package:" + activity.getPackageName()));
                } else {
                    i = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                }
                if (!postSettings(activity, i, "无法打开电池优化设置")) return fail("无法打开电池优化设置");
                return ok("请在电池优化里把本应用设为「不限制」");
            }
            if ("root".equals(pid)) {
                if (!suBinaryPresent()) return fail("本机没有 root（未找到 su）");
                boolean already = rootProbed && rootGranted;
                rootProbed = false;
                rootCheckedAt = 0L;
                ensureRootProbe(activity.getApplicationContext());
                toast(activity, already ? "root 已授权"
                        : "正在请求 root 授权，请在 root 管理器（Magisk / KernelSU）弹窗中允许");
                return ok(already ? "root 已授权" : "已发起 root 授权请求");
            }
            if ("shizuku".equals(pid)) return shizukuAction(activity);
            if ("a11y".equals(pid)) {
                Intent i = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
                if (!postSettings(activity, i, "无法打开无障碍设置")) return fail("无法打开无障碍设置");
                return ok("已打开无障碍设置");
            }
            if ("install".equals(pid)) {
                if (Build.VERSION.SDK_INT < 26) return ok("本机系统无需单独授权");
                Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + activity.getPackageName()));
                if (!postSettings(activity, i, "无法打开安装未知应用设置")) return fail("无法打开安装未知应用设置");
                return ok("已打开安装未知应用设置");
            }
            return fail("未知权限项: " + pid);
        } catch (Throwable t) {
            return fail("打开系统页失败：" + t.getMessage());
        }
    }

    private static String shizukuAction(final Activity activity) {
        boolean binder = false;
        boolean granted = false;
        try {
            binder = Shizuku.pingBinder();
            granted = binder && Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED;
        } catch (Throwable ignored) {}
        shizukuGranted = granted;
        shizukuProbed = true;
        shizukuCheckedAt = System.currentTimeMillis();
        if (granted) {
            openShizukuApp(activity);
            toast(activity, "Shizuku 已授权");
            return ok("Shizuku 已授权");
        }
        if (binder) {
            boolean asked = requestShizukuPermission();
            shizukuProbed = false;
            shizukuCheckedAt = 0L;
            ensureShizukuProbe();
            if (asked) {
                toast(activity, "已向 Shizuku 发起授权请求，请在弹窗中允许");
                return ok("已向 Shizuku 发起授权请求");
            }
            openShizukuApp(activity);
            toast(activity, "请在 Shizuku 里允许本应用使用特权通道");
            return ok("请在 Shizuku 里允许本应用");
        }
        if (shizukuInstalled(activity)) {
            openShizukuApp(activity);
            toast(activity, "Shizuku 未运行：请先启动 Shizuku 并允许本应用");
            return ok("请先启动 Shizuku 并允许本应用");
        }
        return fail("未安装 Shizuku：装好并启动后，在 Shizuku 里允许本应用；或改用 root");
    }

    private static boolean requestShizukuPermission() {
        try {
            Class<?> cls = Class.forName("rikka.shizuku.Shizuku");
            cls.getMethod("requestPermission", int.class).invoke(null, 0x7103);
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static boolean shizukuInstalled(Context app) {
        String[] pkgs = {"moe.shizuku.privileged.api", "rikka.shizuku"};
        for (int i = 0; i < pkgs.length; i++) {
            try {
                app.getPackageManager().getPackageInfo(pkgs[i], 0);
                return true;
            } catch (Throwable ignored) {}
        }
        return false;
    }

    private static void openShizukuApp(final Activity activity) {
        activity.runOnUiThread(new Runnable() {
            public void run() {
                String[] pkgs = {"moe.shizuku.privileged.api", "rikka.shizuku"};
                for (int i = 0; i < pkgs.length; i++) {
                    try {
                        Intent launch = activity.getPackageManager().getLaunchIntentForPackage(pkgs[i]);
                        if (launch != null) {
                            activity.startActivity(launch);
                            return;
                        }
                    } catch (Throwable ignored) {}
                }
                toast(activity, "未找到 Shizuku 应用");
            }
        });
    }

    private static Intent appDetailsIntent(Context ctx) {
        return new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + ctx.getPackageName()));
    }

    /** 先在调用线程确认系统页能解析，再 post 到主线程启动；返回是否已排队。 */
    private static boolean postSettings(final Activity activity, final Intent intent, final String failToast) {
        try {
            if (intent.resolveActivity(activity.getPackageManager()) == null) return false;
        } catch (Throwable t) {
            return false;
        }
        activity.runOnUiThread(new Runnable() {
            public void run() {
                try {
                    activity.startActivity(intent);
                } catch (Throwable t) {
                    if (failToast != null) toast(activity, failToast);
                }
            }
        });
        return true;
    }

    // ------------------------------------------------------------ 工作区

    private static String workspaceChange(final Activity activity) {
        final String cur = workspacePath(activity);
        if (cur.isEmpty()) {
            activity.runOnUiThread(new Runnable() {
                public void run() { launchWorkspacePicker(activity); }
            });
            return ok("已打开目录选择器");
        }
        activity.runOnUiThread(new Runnable() {
            public void run() {
                try {
                    new AlertDialog.Builder(activity)
                            .setTitle("AI 工作区")
                            .setMessage("当前工作区：\n" + cur
                                    + "\n\n选择其他文件夹，或恢复默认（AI 文件操作回到内部目录）？")
                            .setPositiveButton("重新选择", new DialogInterface.OnClickListener() {
                                public void onClick(DialogInterface d, int w) {
                                    launchWorkspacePicker(activity);
                                }
                            })
                            .setNegativeButton("恢复默认", new DialogInterface.OnClickListener() {
                                public void onClick(DialogInterface d, int w) {
                                    clearWorkspace(activity);
                                }
                            })
                            .setNeutralButton("取消", null)
                            .show();
                } catch (Throwable t) {
                    toast(activity, "打不开工作区对话框");
                }
            }
        });
        return ok("请选择操作");
    }

    private static void launchWorkspacePicker(final Activity activity) {
        try {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                    | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
            activity.startActivityForResult(i, REQ_WORKSPACE_TREE);
        } catch (Throwable t) {
            log("open document tree", t);
            toast(activity, "打不开目录选择器");
        }
    }

    private static void clearWorkspace(Activity activity) {
        try {
            SharedPreferences sp = activity.getSharedPreferences(EnginePorts.PREFS, Context.MODE_PRIVATE);
            sp.edit().remove(KEY_WORKSPACE).apply();
            toast(activity, "已恢复默认；重启引擎后生效");
        } catch (Throwable t) {
            toast(activity, "恢复默认失败");
        }
    }

    /** ShellActivity.onActivityResult 的回调入口；返回 true 表示已消费。 */
    static boolean onActivityResult(Activity activity, int requestCode, int resultCode, Intent data) {
        if (BackupOps.onActivityResult(activity, requestCode, resultCode, data)) return true;
        if (requestCode != REQ_WORKSPACE_TREE) return false;
        if (resultCode != Activity.RESULT_OK || data == null || data.getData() == null) return true;
        Uri tree = data.getData();
        try {
            activity.getContentResolver().takePersistableUriPermission(tree,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        } catch (Throwable ignored) {}
        String path = treeUriToPath(tree);
        if (path != null && !path.isEmpty()) {
            try {
                SharedPreferences sp = activity.getSharedPreferences(EnginePorts.PREFS, Context.MODE_PRIVATE);
                sp.edit().putString(KEY_WORKSPACE, path).apply();
                toast(activity, "已设置工作区：" + path + "（重启引擎后生效）");
            } catch (Throwable t) {
                toast(activity, "保存工作区失败");
            }
        } else {
            try {
                new AlertDialog.Builder(activity)
                        .setTitle("无法使用该目录")
                        .setMessage("无法解析所选文件夹的真实路径，请选择手机存储（内部存储或 SD 卡）内的文件夹。")
                        .setPositiveButton("知道了", null)
                        .show();
            } catch (Throwable t) {
                toast(activity, "无法解析所选文件夹的真实路径");
            }
        }
        return true;
    }

    /** SAF 树 URI → 真实路径；docId 与挂载路径不是简单拼接，按卷名映射。 */
    private static String treeUriToPath(Uri uri) {
        try {
            String docId = DocumentsContract.getTreeDocumentId(uri);
            if (docId == null || docId.isEmpty()) return null;
            if (docId.startsWith("raw:")) {
                String raw = docId.substring(4);
                return raw.isEmpty() ? null : raw;
            }
            int colon = docId.indexOf(':');
            String volume = colon > 0 ? docId.substring(0, colon) : docId;
            String rest = colon > 0 ? docId.substring(colon + 1) : "";
            File base;
            if ("primary".equals(volume)) {
                base = Environment.getExternalStorageDirectory();
            } else if ("downloads".equals(volume)) {
                base = new File(Environment.getExternalStorageDirectory(), "Download");
            } else if ("home".equals(volume)) {
                base = Environment.getExternalStorageDirectory();
            } else {
                return "/storage/" + volume + (rest.isEmpty() ? "" : "/" + rest);
            }
            File out = rest.isEmpty() ? base : new File(base, rest.replace('\\', '/'));
            return out.getAbsolutePath();
        } catch (Throwable t) {
            log("treeUriToPath", t);
            return null;
        }
    }

    // ------------------------------------------------------------ 插件开关

    private static final class PluginRow {
        String id = "";
        String name = "";
        boolean disabled;
        int line;
        int indent;
    }

    private static String pluginToggle(Activity activity, String arg) {
        if (arg == null) return fail("缺少插件参数");
        int c = arg.lastIndexOf(':');
        if (c <= 0 || c == arg.length() - 1) return fail("参数格式应为 id:0|1");
        String id = arg.substring(0, c).trim();
        String flag = arg.substring(c + 1).trim();
        if (!"0".equals(flag) && !"1".equals(flag)) return fail("参数格式应为 id:0|1");
        if (SETTINGS_HOST_PLUGIN.equals(id)) return fail("这个插件不提供开关");
        boolean wantDisabled = "0".equals(flag);
        Context app = activity.getApplicationContext();
        File f = profilePatchFile(app);
        if (!f.isFile()) return fail("找不到 profile 配置: " + f.getAbsolutePath());
        try {
            String text = UpgradeFiles.readText(f);
            String nl = text.contains("\r\n") ? "\r\n" : "\n";
            List<String> lines = splitLines(normalizeText(text));
            PluginRow target = findPlugin(parsePlugins(lines), id);
            if (target == null) return fail("未找到插件: " + id);
            if (target.disabled == wantDisabled) return ok(null);
            setPluginDisabled(lines, target, wantDisabled);
            // 保留最近一次开关前的版本，出问题可从旁边这行找回。
            File bak = new File(f.getParentFile(), PROFILE_PATCH + ".bak-before-shell-toggle");
            try { UpgradeFiles.copyFile(f, bak); } catch (Throwable ignored) {}
            UpgradeFiles.writeTextAtomic(f, joinLines(lines, nl));
            PluginRow verify = findPlugin(parsePlugins(splitLines(normalizeText(UpgradeFiles.readText(f)))), id);
            if (verify == null || verify.disabled != wantDisabled) {
                return fail("写入后校验未通过，插件配置可能未生效");
            }
            return ok(null);
        } catch (Throwable t) {
            log("plugin toggle", t);
            return fail("写入插件配置失败：" + t.getMessage());
        }
    }

    private static File profilePatchFile(Context app) {
        File profiles = new File(EngineEnvironment.dshHome(app), "profiles");
        return new File(new File(profiles, "web"), PROFILE_PATCH);
    }

    private static List<PluginRow> parsePlugins(List<String> lines) {
        List<PluginRow> rows = new ArrayList<PluginRow>();
        int i = 0;
        while (i < lines.size()) {
            String raw = lines.get(i);
            String t = raw.trim();
            if (t.length() == 0 || t.startsWith("#")) { i++; continue; }
            if (indentOf(raw) == 0 && t.startsWith("- insert:")) {
                int entryIndent = -1;
                PluginRow cur = null;
                int j = i + 1;
                while (j < lines.size()) {
                    String lr = lines.get(j);
                    String tr = lr.trim();
                    if (tr.length() == 0) { j++; continue; }
                    if (tr.startsWith("#")) { j++; continue; }
                    int ij = indentOf(lr);
                    if (ij == 0) break;
                    if (tr.startsWith("- id:")) {
                        if (entryIndent < 0) entryIndent = ij;
                        if (ij == entryIndent) {
                            if (cur != null) rows.add(cur);
                            cur = new PluginRow();
                            cur.id = unquote(tr.substring(5).trim());
                            cur.line = j;
                            cur.indent = ij;
                        }
                    } else if (cur != null && ij == entryIndent + 2) {
                        if (tr.startsWith("name:")) cur.name = unquote(tr.substring(5).trim());
                        else if (tr.startsWith("disabled:")) cur.disabled = tr.indexOf("true") >= 0;
                    }
                    j++;
                }
                if (cur != null) rows.add(cur);
                i = j;
                continue;
            }
            i++;
        }
        return rows;
    }

    private static PluginRow findPlugin(List<PluginRow> rows, String id) {
        for (int i = 0; i < rows.size(); i++) {
            PluginRow r = rows.get(i);
            if (r.id != null && r.id.equals(id)) return r;
        }
        return null;
    }

    private static void setPluginDisabled(List<String> lines, PluginRow row, boolean disabled) {
        int end = pluginRowEnd(lines, row.line, row.indent);
        int at = -1;
        for (int j = row.line + 1; j <= end; j++) {
            if (indentOf(lines.get(j)) == row.indent + 2
                    && lines.get(j).trim().startsWith("disabled:")) {
                at = j;
                break;
            }
        }
        if (disabled) {
            String indent = spaces(row.indent + 2);
            if (at >= 0) lines.set(at, indent + "disabled: true");
            else lines.add(row.line + 1, indent + "disabled: true");
        } else if (at >= 0) {
            lines.remove(at);
        }
    }

    private static int pluginRowEnd(List<String> lines, int idIdx, int base) {
        int end = idIdx;
        for (int j = idIdx + 1; j < lines.size(); j++) {
            String t = lines.get(j).trim();
            if (t.length() == 0) break;
            if (t.startsWith("#")) continue;
            if (indentOf(lines.get(j)) <= base) break;
            end = j;
        }
        return end;
    }

    private static String[] pluginInfo(String id) {
        for (int i = 0; i < PLUGIN_INFO.length; i++) {
            if (PLUGIN_INFO[i][0].equals(id)) return new String[]{PLUGIN_INFO[i][1], PLUGIN_INFO[i][2]};
        }
        return new String[]{null, null};
    }

    // ------------------------------------------------------------ 安全模式

    private static String rescueToggle(final Activity activity) {
        final Context app = activity.getApplicationContext();
        final SharedPreferences sp = prefs(app);
        final boolean safe = sp.getBoolean(KEY_SAFE_MODE, false);
        if (!safe) {
            String err = precheckEnter(app);
            if (err != null) return fail(err);
        } else {
            String stash = sp.getString(KEY_SAFE_STASH, "");
            if (stash != null && !stash.isEmpty() && !SAFE_STASH_NAME.matcher(stash).matches()) {
                return fail("旁置目录名异常（" + stash + "），已拒绝还原");
            }
        }
        synchronized (RESCUE_LOCK) {
            if (rescueBusy) return fail("安全模式正在切换，请稍候");
            rescueBusy = true;
        }
        Thread t = new Thread(new Runnable() {
            public void run() {
                String err = null;
                try {
                    try { EngineSupervisor.get(app).stopByUser(); } catch (Throwable ignored) {}
                    err = safe ? exitSafeMode(app) : enterSafeMode(app);
                } catch (Throwable t) {
                    err = "安全模式切换失败：" + t;
                } finally {
                    try { CoreService.restartEngine(app); } catch (Throwable ignored) {}
                    rescueBusy = false;
                }
                if (err != null) {
                    FaultRecorder.logEvent(app, "RESCUE", err);
                    toast(activity, err);
                }
            }
        }, "rescue-toggle");
        t.setDaemon(true);
        t.start();
        return ok(safe ? "正在退出安全模式…" : "正在进入安全模式…");
    }

    private static String precheckEnter(Context app) {
        if (shippedProfilePatch(app) == null) return "找不到出厂 profile 配置（当前 generation 不完整）";
        File profileDir = new File(new File(EngineEnvironment.dshHome(app), "profiles"), "web");
        if (!profileDir.isDirectory() && !profileDir.mkdirs()) return "无法创建 profile 目录";
        return null;
    }

    /** 当前生效 generation 里的出厂 profile 补丁（安全模式用它替换用户层）。 */
    private static File shippedProfilePatch(Context app) {
        try {
            PayloadLayout layout = new PayloadLayout(app.getFilesDir());
            String gen = layout.activeGeneration();
            if (gen == null) return null;
            File seed = new File(layout.genDir(gen), "dshhome/profiles/web/" + PROFILE_PATCH);
            return seed.isFile() ? seed : null;
        } catch (Throwable ignored) {
            return null;
        }
    }

    /** 旁置用户 profile 并切到出厂配置；返回 null 表示成功，否则是给用户看的失败原因。 */
    public static String enterSafeMode(Context app) {
        File seed = shippedProfilePatch(app);
        if (seed == null) return "找不到出厂 profile 配置，无法进入安全模式";
        File profilesDir = new File(EngineEnvironment.dshHome(app), "profiles");
        File profileDir = new File(profilesDir, "web");
        if (!profileDir.isDirectory() && !profileDir.mkdirs()) return "无法创建 profile 目录";
        String stamp = new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(new Date());
        File stashDir = new File(profilesDir, "web.userlayer-" + stamp);
        int n = 2;
        while (stashDir.exists()) {
            stashDir = new File(profilesDir, "web.userlayer-" + stamp + "-" + n);
            n++;
        }
        if (!stashDir.mkdirs()) return "无法创建旁置目录：" + stashDir;
        File live = new File(profileDir, PROFILE_PATCH);
        File stashed = new File(stashDir, PROFILE_PATCH);
        boolean hadLive = live.isFile();
        boolean moved = false;
        try {
            if (hadLive) {
                if (live.renameTo(stashed)) {
                    moved = true;
                } else {
                    UpgradeFiles.copyFile(live, stashed);
                    moved = true;
                    if (!live.delete()) {
                        // 原文件仍保留在旁置目录；出厂副本覆盖它即可。
                    }
                }
            }
            UpgradeFiles.copyFile(seed, live);
            prefs(app).edit().putBoolean(KEY_SAFE_MODE, true)
                    .putString(KEY_SAFE_STASH, stashDir.getName()).apply();
            return null;
        } catch (Throwable t) {
            try {
                if (hadLive) {
                    if (moved && stashed.isFile()) {
                        if (live.exists()) live.delete();
                        if (!stashed.renameTo(live)) UpgradeFiles.copyFile(stashed, live);
                    }
                } else if (live.isFile()) {
                    live.delete();
                }
                if (stashDir.isDirectory()) {
                    File[] kids = stashDir.listFiles();
                    if (kids == null || kids.length == 0) stashDir.delete();
                }
            } catch (Throwable ignored) {}
            log("enter safe mode", t);
            return "进入安全模式失败：" + t.getMessage();
        }
    }

    private static String exitSafeMode(Context app) {
        SharedPreferences sp = prefs(app);
        String stashName = sp.getString(KEY_SAFE_STASH, "");
        File profilesDir = new File(EngineEnvironment.dshHome(app), "profiles");
        File profileDir = new File(profilesDir, "web");
        if (stashName == null || stashName.isEmpty()) {
            clearSafeMode(sp);
            return "没有找到旁置的用户层，已关闭安全模式";
        }
        if (!SAFE_STASH_NAME.matcher(stashName).matches()) {
            clearSafeMode(sp);
            return "旁置目录名异常（" + stashName + "），已关闭安全模式，未还原文件";
        }
        File stashDir = new File(profilesDir, stashName);
        try {
            File stashParent = stashDir.getCanonicalFile().getParentFile();
            File profileParent = profileDir.getCanonicalFile().getParentFile();
            if (stashParent == null || profileParent == null || !stashParent.equals(profileParent)) {
                clearSafeMode(sp);
                return "旁置目录不在 profile 同级，已关闭安全模式";
            }
        } catch (Throwable t) {
            clearSafeMode(sp);
            return "无法核对旁置目录位置，已关闭安全模式";
        }
        File stashed = new File(stashDir, PROFILE_PATCH);
        if (!stashDir.isDirectory() || !stashed.isFile()) {
            clearSafeMode(sp);
            return "旁置的用户层已不存在（" + stashName + "），已关闭安全模式";
        }
        File live = new File(profileDir, PROFILE_PATCH);
        try {
            if (!profileDir.isDirectory() && !profileDir.mkdirs()) return "无法创建 profile 目录";
            // 安全模式期间可能改过出厂配置：留一份在旁置目录里，别让退出吃掉它。
            if (live.isFile()) {
                String bs = new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(new Date());
                File keep = new File(stashDir, PROFILE_PATCH + ".safe-mode-" + bs);
                if (!keep.exists()) {
                    try { UpgradeFiles.copyFile(live, keep); } catch (Throwable ignored) {}
                }
            }
            UpgradeFiles.copyFile(stashed, live);
            clearSafeMode(sp);
            return null;
        } catch (Throwable t) {
            log("exit safe mode", t);
            return "退出安全模式失败：" + t.getMessage();
        }
    }

    public static boolean safeModeActive(Context app) {
        try {
            return prefs(app).getBoolean(KEY_SAFE_MODE, false);
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static void clearSafeMode(SharedPreferences sp) {
        try {
            sp.edit().remove(KEY_SAFE_MODE).remove(KEY_SAFE_STASH).apply();
        } catch (Throwable ignored) {}
    }

    // ------------------------------------------------------------ 定时任务

    /** 复用 ScheduleRoute 的 /schedule/list，保持与 HTTP 返回同一份形状。 */
    private static JSONObject schedules(Context app) throws JSONException {
        synchronized (SCHEDULE_LOCK) {
            long now = System.currentTimeMillis();
            if (scheduleCache != null && now - scheduleCacheAt < SCHEDULE_CACHE_MS) return scheduleCache;
            BridgeRequest req = new BridgeRequest("GET", "/schedule/list",
                    new HashMap<String, String>(), null);
            BridgeResponse resp = new ScheduleRoute(app).handle(req);
            JSONObject parsed = null;
            try {
                parsed = new JSONObject(new String(resp.body, "UTF-8"));
            } catch (Throwable ignored) {}
            if (parsed == null || !parsed.optBoolean("ok", false)) {
                JSONObject fb = new JSONObject();
                fb.put("ok", false);
                fb.put("items", new JSONArray());
                fb.put("history", new JSONArray());
                fb.put("lifeError", parsed == null ? "定时任务列表解析失败"
                        : parsed.optString("error", "定时任务读取失败"));
                parsed = fb;
            }
            scheduleCache = parsed;
            scheduleCacheAt = now;
            return parsed;
        }
    }

    private static void invalidateSchedules() {
        synchronized (SCHEDULE_LOCK) {
            scheduleCache = null;
            scheduleCacheAt = 0L;
        }
    }

    private static String scheduleCancel(Activity activity, String arg) {
        if (arg == null || arg.trim().isEmpty()) return fail("缺少取消参数");
        final String body = arg.trim();
        try {
            try {
                new JSONObject(body);
            } catch (JSONException bad) {
                return fail("参数不是合法 JSON");
            }
            HashMap<String, String> headers = new HashMap<String, String>();
            headers.put("content-type", "application/json");
            BridgeRequest req = new BridgeRequest("POST", "/schedule/cancel", headers,
                    body.getBytes("UTF-8"));
            BridgeResponse resp = new ScheduleRoute(activity.getApplicationContext()).handle(req);
            JSONObject out = null;
            try {
                out = new JSONObject(new String(resp.body, "UTF-8"));
            } catch (Throwable ignored) {}
            if (out == null) return fail("取消定时任务失败");
            invalidateSchedules();
            if (!out.optBoolean("ok", false) && !out.has("msg")) {
                out.put("msg", out.optString("error", "取消失败"));
            }
            return out.toString();
        } catch (Throwable t) {
            return fail("取消定时任务失败：" + t.getMessage());
        }
    }

    // ------------------------------------------------------------ 外链

    private static String openUrl(final Activity activity, String arg) {
        if (arg == null) return fail("缺少链接");
        final String url = arg.trim();
        if (url.isEmpty()) return fail("缺少链接");
        String lower = url.toLowerCase(Locale.US);
        if (!(lower.startsWith("http://") || lower.startsWith("https://")
                || lower.startsWith("mqqapi://"))) {
            return fail("不支持的链接类型");
        }
        final Intent intent;
        try {
            intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
        } catch (Throwable t) {
            return fail("链接格式不对");
        }
        try {
            if (intent.resolveActivity(activity.getPackageManager()) == null) {
                return fail("未找到可打开该链接的应用");
            }
        } catch (Throwable ignored) {}
        activity.runOnUiThread(new Runnable() {
            public void run() {
                try {
                    activity.startActivity(intent);
                } catch (Throwable t) {
                    toast(activity, "无法打开链接");
                }
            }
        });
        return ok(null);
    }

    // ------------------------------------------------------------ 自建环境

    /**
     * 查 GitHub / Gitee 两个 release 列表。网络请求在后台线程，动作立即返回；
     * 结果写进 state.buildEnv（sources / resolving / err），页面靠轮询看到。
     */
    private static String buildEnvResolve(final Activity activity) {
        final Context app = activity.getApplicationContext();
        synchronized (BUILDENV_LOCK) {
            if (beResolving) return ok("正在查询两个仓库…");
            beResolving = true;
            beResolveErr = "";
        }
        Thread t = new Thread(new Runnable() {
            public void run() {
                List<BuildEnvInstaller.Source> got = new ArrayList<BuildEnvInstaller.Source>();
                try {
                    List<BuildEnvInstaller.Source> r = BuildEnvInstaller.resolveSources();
                    if (r != null) got = r;
                } catch (Throwable ignored) {}
                String err = "";
                if (got.isEmpty()) err = "两个仓库都没查到自建环境（可能是网络不通，或还没发布）。";
                synchronized (BUILDENV_LOCK) {
                    beSources = got;
                    beResolving = false;
                    beResolveErr = err;
                }
                if (got.isEmpty()) {
                    toastOnMain(app, "没查到自建环境来源：网络不通或还没发布");
                } else {
                    toastOnMain(app, "查到 " + got.size() + " 个来源");
                }
            }
        }, "buildenv-resolve");
        t.setDaemon(true);
        t.start();
        return ok("正在查询两个仓库…");
    }

    /** 按下标取之前查到的 Source 开始安装；重复点击/来源失效都明确失败，不静默。 */
    private static String buildEnvInstall(final Activity activity, String arg) {
        final Context app = activity.getApplicationContext();
        int idx = -1;
        try {
            idx = Integer.parseInt(arg == null ? "" : arg.trim());
        } catch (Throwable ignored) {}
        final BuildEnvInstaller.Source src;
        synchronized (BUILDENV_LOCK) {
            if (beInstalling) return fail("正在安装中，先等它完成或取消");
            List<BuildEnvInstaller.Source> sources = beSources;
            if (sources == null || idx < 0 || idx >= sources.size()) {
                return fail("来源已失效，请先重新查询两个仓库");
            }
            src = sources.get(idx);
            beInstalling = true;
            beStage = "准备中…";
            beResolveErr = "";
        }
        try {
            BuildEnvInstaller.install(app, src, new BuildEnvInstaller.Cb() {
                public void onStage(String stage, int pct) {
                    beStage = stage == null ? "" : stage;
                }

                public void onDone(boolean ok, String msg) {
                    String m = msg == null ? "" : msg;
                    boolean cancelled = !ok && m.contains("已取消");
                    beInstalling = false;
                    beStage = "";
                    if (!ok && !cancelled) beResolveErr = m;
                    else beResolveErr = "";
                    toastOnMain(app, cancelled ? "已取消安装"
                            : (m.isEmpty() ? (ok ? "自建环境已就绪" : "安装失败") : m));
                }
            });
        } catch (Throwable t) {
            // install() 只起后台线程；启动线程本身失败时别把 installing 卡在 true。
            beInstalling = false;
            beStage = "";
            beResolveErr = "启动安装失败：" + t.getMessage();
            return fail(beResolveErr);
        }
        return ok("已开始下载安装…");
    }

    /** 取消只在下载/合并/解压的检查点生效；线程收尾时通过 onDone 把状态清回。 */
    private static String buildEnvCancel(Activity activity) {
        boolean active;
        synchronized (BUILDENV_LOCK) {
            active = beInstalling;
            if (active) beStage = "正在取消…";
        }
        BuildEnvInstaller.cancel();
        if (!active) return ok("当前没有在安装");
        toastOnMain(activity.getApplicationContext(), "正在取消安装…");
        return ok("正在取消安装…");
    }

    // ------------------------------------------------------------ 日志动作

    /** 先交给系统文本查看器打开全文；系统没有查看器时退回应用内 AlertDialog 显示末尾 200 行。 */
    private static String logView(final Activity activity) {
        final File f = EngineEnvironment.engineLogFile(activity);
        if (!f.isFile()) return fail("还没有日志（引擎没启动过）");
        if (f.length() == 0L) return fail("日志文件是空的，还没有内容");
        String canonical = canonicalPath(f);
        if (canonical == null) return fail("日志路径无法解析");
        OpenRoute.Launch res = new AndroidFileLauncher(activity).view(canonical, "text/plain");
        if (res != null && res.ok) {
            toast(activity, "已用系统查看器打开日志");
            return ok("已用系统查看器打开日志");
        }
        String err = launchError(res, "系统里没有能打开日志的应用");
        if (err.contains("前台")) {
            // 后台启动不了外部界面，应用内弹窗同样看不见；把真实原因带回去。
            return fail(err);
        }
        final String tail = tailOf(f, LOG_VIEW_TAIL_LINES);
        if (tail == null || tail.trim().isEmpty()) return fail(err);
        activity.runOnUiThread(new Runnable() {
            public void run() {
                try {
                    new AlertDialog.Builder(activity)
                            .setTitle("dsh-web.log（末尾 " + LOG_VIEW_TAIL_LINES + " 行）")
                            .setMessage(tail)
                            .setPositiveButton("关闭", null)
                            .show();
                } catch (Throwable t) {
                    toast(activity, "无法显示日志");
                }
            }
        });
        return ok("系统里没有文本查看器，已在应用内显示日志末尾");
    }

    /** 直接用 OpenFileProvider 分享 files/dsh-web.log（OpenPathPolicy 放行这个路径，不用拷文件）。 */
    private static String logShare(final Activity activity) {
        File f = EngineEnvironment.engineLogFile(activity);
        if (!f.isFile() || f.length() == 0L) return fail("没有可分享的日志（引擎还没启动过）");
        String canonical = canonicalPath(f);
        if (canonical == null) return fail("日志路径无法解析");
        OpenRoute.Launch res = new AndroidFileLauncher(activity).share(canonical, "text/plain");
        if (res != null && res.ok) {
            toast(activity, "已打开系统分享");
            return ok("已打开系统分享");
        }
        return fail(launchError(res, "系统里没有能接收分享的应用"));
    }

    /**
     * 截断日志文件到 0，不删文件也不停引擎：引擎与壳的日志句柄都是追加写，截断后自然从 0 续写。
     * 落点见 logTargets()；清不掉的文件如实列出，dsh-web.log 本身清不掉则整体失败。
     */
    private static String logClear(final Activity activity) {
        Context app = activity.getApplicationContext();
        File[] targets = logTargets(app);
        File main = EngineEnvironment.engineLogFile(app);
        int cleared = 0;
        long freed = 0L;
        List<String> failed = new ArrayList<String>();
        String mainError = null;
        for (int i = 0; i < targets.length; i++) {
            File f = targets[i];
            try {
                if (!f.isFile() || f.length() == 0L) continue;
                long len = f.length();
                RandomAccessFile raf = null;
                try {
                    raf = new RandomAccessFile(f, "rw");
                    raf.setLength(0L);
                } finally {
                    if (raf != null) try { raf.close(); } catch (Throwable ignored) {}
                }
                cleared++;
                freed += len;
            } catch (Throwable t) {
                failed.add(f.getName());
                if (sameAbsolute(f, main) && mainError == null) {
                    mainError = t.getMessage() == null ? t.toString() : t.getMessage();
                }
            }
        }
        String msg;
        boolean okFlag;
        if (mainError != null) {
            okFlag = false;
            msg = "清空 dsh-web.log 失败：" + mainError;
        } else if (cleared == 0 && failed.isEmpty()) {
            okFlag = true;
            msg = "日志已经是空的";
        } else if (cleared == 0) {
            okFlag = false;
            msg = "日志清空失败：" + joinNames(failed);
        } else {
            okFlag = true;
            msg = "已清空 " + cleared + " 个日志文件，释放 " + (freed / 1024L) + " KB";
            if (!failed.isEmpty()) msg += "；" + failed.size() + " 个没清掉（" + joinNames(failed) + "）";
        }
        toast(activity, msg);
        try {
            JSONObject o = new JSONObject();
            o.put("ok", okFlag);
            o.put("msg", msg);
            o.put("cleared", cleared);
            o.put("freedBytes", freed);
            if (!failed.isEmpty()) {
                JSONArray arr = new JSONArray();
                for (int i = 0; i < failed.size(); i++) arr.put(failed.get(i));
                o.put("failed", arr);
            }
            return o.toString();
        } catch (Throwable t) {
            return okFlag ? ok(msg) : fail(msg);
        }
    }

    /**
     * 「清空日志」的对象：引擎日志 + 它的轮转份 + 新壳自己的 diag 日志，以及旧壳留下的
     * 内部 startup-diag.txt。都是追加写，截断不会和正在写的句柄打架。
     * 不清：diag 里的故障快照 JSON、安装日志、会话/记忆/生活库；也不清 /sdcard 上旧壳的
     * 外置镜像（新壳不写它，清了反而受存储权限影响）。
     */
    private static File[] logTargets(Context app) {
        File files = app.getFilesDir();
        File diag = new File(files, "diag");
        return new File[]{
                new File(files, "dsh-web.log"),
                new File(files, "dsh-web.old.log"),
                new File(files, "startup-diag.txt"),
                new File(diag, "shell.log"),
                new File(diag, "shell.old.log"),
                new File(diag, "bridge.log"),
                new File(diag, "bridge.log.old"),
                new File(diag, "boot-trace.log"),
                new File(diag, "boot-trace.old.log"),
                new File(diag, "engine-fault.log"),
                new File(diag, "engine-fault.old.log"),
        };
    }

    /** 文件末尾 maxLines 行，最多读最后 64KB；读不到返回 null。 */
    private static String tailOf(File f, int maxLines) {
        RandomAccessFile raf = null;
        try {
            raf = new RandomAccessFile(f, "r");
            long len = raf.length();
            long start = Math.max(0L, len - 65536L);
            raf.seek(start);
            byte[] buf = new byte[(int) (len - start)];
            raf.readFully(buf);
            String s = new String(buf, "UTF-8");
            String[] lines = s.split("\n", -1);
            if (lines.length <= maxLines) return s;
            StringBuilder sb = new StringBuilder();
            for (int i = lines.length - maxLines; i < lines.length; i++) {
                if (sb.length() > 0) sb.append('\n');
                sb.append(lines[i]);
            }
            return sb.toString();
        } catch (Throwable t) {
            return null;
        } finally {
            if (raf != null) try { raf.close(); } catch (Throwable ignored) {}
        }
    }

    private static String canonicalPath(File f) {
        try {
            return f.getCanonicalPath();
        } catch (Throwable t) {
            return f.getAbsolutePath();
        }
    }

    private static String launchError(OpenRoute.Launch res, String fallback) {
        if (res != null && res.error != null && !res.error.isEmpty()) return res.error;
        return fallback;
    }

    private static boolean sameAbsolute(File a, File b) {
        return a != null && b != null && a.getAbsolutePath().equals(b.getAbsolutePath());
    }

    private static String joinNames(List<String> names) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < names.size(); i++) {
            if (i > 0) sb.append("、");
            sb.append(names.get(i));
        }
        return sb.toString();
    }

    // ------------------------------------------------------------ 探测缓存

    private static void ensureRootProbe(final Context app) {
        long now = System.currentTimeMillis();
        if (rootProbing) return;
        if (rootProbed && now - rootCheckedAt < ROOT_TTL_MS) return;
        rootProbing = true;
        Thread t = new Thread(new Runnable() {
            public void run() {
                boolean root = false;
                try {
                    PrivilegeStatus p = PrivilegeStatus.probe(app);
                    root = p.rootAvailable;
                } catch (Throwable ignored) {}
                rootGranted = root;
                rootProbed = true;
                rootCheckedAt = System.currentTimeMillis();
                rootProbing = false;
            }
        }, "root-probe");
        t.setDaemon(true);
        t.start();
    }

    private static void ensureShizukuProbe() {
        long now = System.currentTimeMillis();
        if (shizukuProbing) return;
        if (shizukuProbed && now - shizukuCheckedAt < SHIZUKU_TTL_MS) return;
        shizukuProbing = true;
        Thread t = new Thread(new Runnable() {
            public void run() {
                boolean ok = false;
                try {
                    ok = Shizuku.pingBinder()
                            && Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED;
                } catch (Throwable ignored) {}
                shizukuGranted = ok;
                shizukuProbed = true;
                shizukuCheckedAt = System.currentTimeMillis();
                shizukuProbing = false;
            }
        }, "shizuku-probe");
        t.setDaemon(true);
        t.start();
    }

    private static boolean suBinaryPresent() {
        for (int i = 0; i < SU_CANDIDATES.length; i++) {
            String candidate = SU_CANDIDATES[i];
            if (!"su".equals(candidate)) {
                if (new File(candidate).isFile()) return true;
                continue;
            }
            String path = System.getenv("PATH");
            if (path == null) continue;
            String[] dirs = path.split(File.pathSeparator);
            for (int j = 0; j < dirs.length; j++) {
                if (dirs[j] == null || dirs[j].length() == 0) continue;
                if (new File(dirs[j], "su").isFile()) return true;
            }
        }
        return false;
    }

    // ------------------------------------------------------------ 小工具

    private static SharedPreferences prefs(Context app) {
        return app.getSharedPreferences(EnginePorts.PREFS, Context.MODE_PRIVATE);
    }

    private static String normalizeText(String text) {
        return text == null ? "" : text.replace("\r\n", "\n");
    }

    private static List<String> splitLines(String text) {
        String norm = normalizeText(text);
        String[] arr = norm.split("\n", -1);
        List<String> out = new ArrayList<String>(arr.length);
        for (int i = 0; i < arr.length; i++) out.add(arr[i]);
        return out;
    }

    private static String joinLines(List<String> lines, String nl) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < lines.size(); i++) {
            if (i > 0) sb.append(nl);
            sb.append(lines.get(i));
        }
        return sb.toString();
    }

    private static int indentOf(String line) {
        int n = 0;
        while (n < line.length() && (line.charAt(n) == ' ' || line.charAt(n) == '\t')) n++;
        return n;
    }

    private static String spaces(int n) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < n; i++) sb.append(' ');
        return sb.toString();
    }

    private static String unquote(String value) {
        if (value == null) return "";
        String v = value;
        if (v.length() >= 2) {
            char first = v.charAt(0);
            char last = v.charAt(v.length() - 1);
            if ((first == '"' && last == '"') || (first == '\'' && last == '\'')) {
                v = v.substring(1, v.length() - 1);
            }
        }
        return v;
    }

    private static void toast(final Activity activity, final String msg) {
        if (activity == null || msg == null || msg.isEmpty()) return;
        activity.runOnUiThread(new Runnable() {
            public void run() {
                try {
                    com.deepseek.harness.i18n.NativeText.toast(activity, msg, Toast.LENGTH_SHORT);
                } catch (Throwable ignored) {}
            }
        });
    }

    /** 后台线程（安装/解析）用 Application Context 弹 Toast，不依赖 Activity 还活着。 */
    private static void toastOnMain(final Context app, final String msg) {
        if (app == null || msg == null || msg.isEmpty()) return;
        try {
            new Handler(Looper.getMainLooper()).post(new Runnable() {
                public void run() {
                    try {
                        com.deepseek.harness.i18n.NativeText.toast(app, msg, Toast.LENGTH_SHORT);
                    } catch (Throwable ignored) {}
                }
            });
        } catch (Throwable ignored) {}
    }

    private static String ok(String msg) {
        try {
            JSONObject o = new JSONObject();
            o.put("ok", true);
            if (msg != null && msg.length() > 0) o.put("msg", msg);
            return o.toString();
        } catch (Throwable ignored) {
            return "{\"ok\":true}";
        }
    }

    private static String fail(String msg) {
        try {
            JSONObject o = new JSONObject();
            o.put("ok", false);
            o.put("msg", msg == null || msg.isEmpty() ? "操作失败" : msg);
            return o.toString();
        } catch (Throwable ignored) {
            return "{\"ok\":false,\"msg\":\"操作失败\"}";
        }
    }

    private static void log(String where, Throwable t) {
        try {
            android.util.Log.w(TAG, where + ": " + t);
        } catch (Throwable ignored) {}
    }
}

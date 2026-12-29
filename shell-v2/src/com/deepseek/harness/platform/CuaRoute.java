package com.deepseek.harness.platform;

import android.accessibilityservice.AccessibilityService.ScreenshotResult;
import android.accessibilityservice.AccessibilityService.TakeScreenshotCallback;
import android.app.KeyguardManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Rect;
import android.hardware.HardwareBuffer;
import android.hardware.display.DisplayManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.util.SparseArray;
import android.view.Display;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.SystemBridge;
import com.deepseek.harness.i18n.NativeText;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executor;
import java.util.concurrent.TimeUnit;

/**
 * 系统桥的 CUA 命名空间。观察与动作共用 X-DSH-Token；动作目标是应用当前的前台窗口，
 * 主屏 display:0 与已存在的 DSH 虚拟屏都可选，虚拟屏仍必须仍是当前核心显示。
 *
 * 事件线程上的无障碍读取仍走 AccessibilityService 单例的公开 API；本类不缓存节点，
 * 快照只在 CuaSnapshotStore 里留元数据与树文本，用于过期校验与重新读取提示。
 */
public final class CuaRoute implements SystemBridge.Route {

    public static final String PREFIX = "/cua";
    public static final int MAX_ELEMENTS_DEFAULT = 2000;
    public static final int MAX_ELEMENTS_LIMIT = 10000;
    public static final int MAX_DEPTH_DEFAULT = 25;
    public static final int MAX_DEPTH_LIMIT = 100;
    public static final long SNAPSHOT_TTL_MS = CuaSnapshotStore.DEFAULT_TTL_MS;
    /** 启动命令返回后等待应用真正进入前台的时长（启动命令本身另有 8 秒上限）。 */
    private static final long LAUNCH_CONFIRM_TIMEOUT_MS = 6000L;

    private static final String A11Y_HINT = "无障碍服务未开启：请在手机系统设置 → 无障碍 →（已下载的服务）→ 开启「DeepSeek Harness 屏幕助手」";

    private final Context app;
    private final CuaSnapshotStore snapshots = new CuaSnapshotStore(SNAPSHOT_TTL_MS);
    private static final CuaInputPolicy.Gate actions = new CuaInputPolicy.Gate();

    public CuaRoute(Context context) {
        this.app = context.getApplicationContext();
    }

    @Override
    public BridgeResponse handle(BridgeRequest request) {
        try {
            if (request == null || request.path == null) return error(400, "INVALID", "bad request");
            String path = request.path;
            if ("/cua/status".equals(path)) {
                if (!"GET".equals(request.method)) return error(405, "METHOD_NOT_ALLOWED", "GET required");
                return status();
            }
            if ("/cua/apps".equals(path)) {
                if (!"GET".equals(request.method)) return error(405, "METHOD_NOT_ALLOWED", "GET required");
                return apps(CuaParams.from(request));
            }
            if ("/cua/app/get".equals(path)) {
                if (!"GET".equals(request.method)) return error(405, "METHOD_NOT_ALLOWED", "GET required");
                return appGet(CuaParams.from(request));
            }
            if ("/cua/windows".equals(path)) {
                if (!"GET".equals(request.method)) return error(405, "METHOD_NOT_ALLOWED", "GET required");
                return windows(CuaParams.from(request));
            }
            if ("/cua/snapshot".equals(path)) {
                if (!"GET".equals(request.method) && !"POST".equals(request.method)) {
                    return error(405, "METHOD_NOT_ALLOWED", "GET or POST required");
                }
                return snapshot(CuaParams.from(request));
            }
            if ("/cua/screenshot".equals(path)) {
                if (!"GET".equals(request.method)) return error(405, "METHOD_NOT_ALLOWED", "GET required");
                return screenshot(CuaParams.from(request));
            }
            if ("/cua/action".equals(path)) {
                if (!"POST".equals(request.method)) return error(405, "METHOD_NOT_ALLOWED", "POST required");
                if (!request.query.isEmpty()) return error(400, "INVALID_ARGUMENT", "JSON body only");
                try {
                    CuaParams p = CuaParams.from(request);
                    String id = p.str("actionId");
                    if (id == null || !id.matches("[a-f0-9-]{36}")) return failure("INVALID_ARGUMENT", "操作编号无效");
                    if ("cancel".equals(p.str("action"))) {
                        actions.cancel(id);
                        return json(new JSONObject().put("ok", true));
                    }
                    Long issued = p.integer("issuedAt");
                    if (issued == null) return failure("INVALID_ARGUMENT", "缺少操作时间");
                    String denied = actions.begin(id, issued, System.currentTimeMillis());
                    if (denied != null) return failure(denied, "请求已过期、已取消或有操作尚未结束");
                    try {
                        return action(p);
                    } finally {
                        actions.end();
                    }
                } catch (IllegalArgumentException bad) {
                    return failure("INVALID_ARGUMENT", "操作参数无效");
                } catch (Exception failed) {
                    return failure("INPUT_FAILED", "操作结果未确认，请先重新读取窗口");
                }
            }
            return error(404, "NOT_FOUND", "未知 /cua 路由: " + path);
        } catch (IllegalArgumentException bad) {
            return failure("INVALID_ARGUMENT", bad.getMessage());
        } catch (Throwable t) {
            return error(500, "INTERNAL", "/cua 处理失败: " + t);
        }
    }

    // ---------------- /cua/status ----------------

    private BridgeResponse status() throws Exception {
        int api = Build.VERSION.SDK_INT;
        AccessibilityService a11y = liveA11y();
        boolean running = a11y != null;
        JSONObject o = new JSONObject();
        o.put("ok", true);
        o.put("platform", "android");
        o.put("apiLevel", api);
        o.put("accessibility", running);
        o.put("screenRecording", running && api >= 30);
        Boolean locked = sessionLocked();
        o.put("sessionLocked", locked == null ? JSONObject.NULL : locked);
        int[] size = displaySize(0);
        JSONObject screen = new JSONObject();
        screen.put("width", size[0]);
        screen.put("height", size[1]);
        o.put("screen", screen);
        o.put("displays", displaysJson());
        o.put("activePackage", running && AccessibilityService.activePackage != null
                ? AccessibilityService.activePackage : "");
        return json(o);
    }

    private Boolean sessionLocked() {
        try {
            KeyguardManager km = (KeyguardManager) app.getSystemService(Context.KEYGUARD_SERVICE);
            if (km == null) return null;
            return Boolean.valueOf(km.isKeyguardLocked());
        } catch (Throwable ignored) {
            return null;
        }
    }

    private JSONArray displaysJson() throws Exception {
        JSONArray arr = new JSONArray();
        Set<Integer> seen = new LinkedHashSet<Integer>();
        try {
            DisplayManager dm = (DisplayManager) app.getSystemService(Context.DISPLAY_SERVICE);
            Display[] displays = dm == null ? null : dm.getDisplays();
            if (displays != null) {
                for (int i = 0; i < displays.length; i++) {
                    Display display = displays[i];
                    if (display == null) continue;
                    int id = display.getDisplayId();
                    if (!seen.add(Integer.valueOf(id))) continue;
                    arr.put(displayJson(id, display.getName()));
                }
            }
        } catch (Throwable ignored) {
        }
        if (!seen.contains(Integer.valueOf(0))) arr.put(displayJson(0, ""));
        return arr;
    }

    private JSONObject displayJson(int id, CharSequence name) throws Exception {
        int[] size = displaySize(id);
        JSONObject item = new JSONObject();
        item.put("id", id);
        item.put("name", name == null ? "" : name.toString());
        item.put("width", size[0]);
        item.put("height", size[1]);
        return item;
    }

    /** display 的指针坐标空间像素；非主屏查不到时返回 0（不拿主屏尺寸冒充）。 */
    private int[] displaySize(int displayId) {
        try {
            DisplayManager dm = (DisplayManager) app.getSystemService(Context.DISPLAY_SERVICE);
            Display display = dm == null ? null : dm.getDisplay(displayId);
            if (display != null) {
                DisplayMetrics metrics = new DisplayMetrics();
                display.getRealMetrics(metrics);
                if (metrics.widthPixels > 0 && metrics.heightPixels > 0) {
                    return new int[]{metrics.widthPixels, metrics.heightPixels};
                }
            }
        } catch (Throwable ignored) {
        }
        if (displayId != 0) return new int[]{0, 0};
        try {
            WindowManager wm = (WindowManager) app.getSystemService(Context.WINDOW_SERVICE);
            if (wm != null && wm.getDefaultDisplay() != null) {
                DisplayMetrics metrics = new DisplayMetrics();
                wm.getDefaultDisplay().getRealMetrics(metrics);
                if (metrics.widthPixels > 0 && metrics.heightPixels > 0) {
                    return new int[]{metrics.widthPixels, metrics.heightPixels};
                }
            }
        } catch (Throwable ignored) {
        }
        try {
            DisplayMetrics metrics = app.getResources().getDisplayMetrics();
            return new int[]{metrics.widthPixels, metrics.heightPixels};
        } catch (Throwable ignored) {
            return new int[]{0, 0};
        }
    }

    private boolean displayKnown(int displayId) {
        try {
            DisplayManager dm = (DisplayManager) app.getSystemService(Context.DISPLAY_SERVICE);
            Display[] displays = dm == null ? null : dm.getDisplays();
            if (displays != null) {
                for (int i = 0; i < displays.length; i++) {
                    if (displays[i] != null && displays[i].getDisplayId() == displayId) return true;
                }
            }
        } catch (Throwable ignored) {
        }
        return displayId == 0;
    }

    // ---------------- /cua/apps ----------------

    private BridgeResponse apps(CuaParams params) throws Exception {
        String query = params.strAny("q", "query");
        if (query != null && !query.isEmpty() && query.trim().isEmpty()) {
            throw new IllegalArgumentException("query 不能只是空白");
        }
        Set<String> running = runningPackages(liveA11y());
        List<CuaApps.Entry> matched = CuaApps.filter(CuaApps.launchable(app), query);
        JSONArray arr = new JSONArray();
        for (int i = 0; i < matched.size(); i++) {
            CuaApps.Entry entry = matched.get(i);
            JSONObject a = new JSONObject();
            a.put("id", entry.pkg);
            a.put("identity", JSONObject.NULL);
            a.put("package", entry.pkg);
            a.put("name", entry.label);
            a.put("displayName", entry.label);
            a.put("bundleId", entry.pkg);
            a.put("isRunning", running.contains(entry.pkg));
            arr.put(a);
        }
        JSONObject o = new JSONObject();
        o.put("ok", true);
        o.put("query", query == null ? JSONObject.NULL : query);
        o.put("count", matched.size());
        o.put("apps", arr);
        return json(o);
    }

    // ---------------- /cua/app/get ----------------

    private BridgeResponse appGet(CuaParams params) throws Exception {
        String selector = params.str("selector");
        if (selector == null || selector.isEmpty()) throw new IllegalArgumentException("selector 必填");
        Boolean wantIcon = params.bool("icon");
        CuaApps.Entry entry;
        try {
            entry = CuaApps.find(app, selector);
        } catch (IllegalArgumentException ambiguous) {
            return failure("INVALID_ARGUMENT", ambiguous.getMessage());
        }
        if (entry == null) return failure("APP_NOT_FOUND", "找不到匹配的应用: " + selector);
        AccessibilityService a11y = liveA11y();
        List<DisplayWindow> foreground = collectDisplayWindows(a11y, entry.pkg);
        int[] foregroundDisplays = new int[foreground.size()];
        for (int i = 0; i < foreground.size(); i++) foregroundDisplays[i] = foreground.get(i).displayId;
        int currentVirtual = currentVirtualDisplay();
        // running 只表示“有可直接操作的前台窗口”。后台进程没有前台窗口时必须让上游自动 launchApp。
        boolean operable = CuaInputPolicy.getAppRunning(foregroundDisplays, currentVirtual);
        String signer = CuaApps.signerSha256(app, entry.pkg);
        JSONArray packages = new JSONArray();
        packages.put(entry.pkg);
        JSONObject attributes = new JSONObject();
        attributes.put("android.package", packages);
        JSONObject authorization = new JSONObject();
        authorization.put("id", CuaInputPolicy.authorizationId(entry.pkg, signer));
        authorization.put("name", entry.label);
        authorization.put("attributes", attributes);
        JSONObject o = new JSONObject();
        o.put("ok", true);
        o.put("appHandle", CuaIdentity.appHandle(entry.pkg));
        o.put("package", entry.pkg);
        o.put("id", entry.pkg);
        o.put("name", entry.label);
        o.put("bundleId", entry.pkg);
        o.put("running", operable);
        o.put("authorization", authorization);
        // 主屏或当前虚拟屏前台时给出该 windowId；没有可操作前台窗口时回主屏，供 launchApp 使用。
        String targetWindow = CuaInputPolicy.getAppWindow(foregroundDisplays, currentVirtual);
        o.put("windowId", targetWindow);
        if ("display:0".equals(targetWindow)) showMainStatus(a11y, 0, entry.pkg, "正在请求");
        if (currentVirtual > 0) o.put("virtualWindowId", CuaParams.windowIdOf(currentVirtual));
        if (wantIcon != null && wantIcon.booleanValue()) {
            String icon = CuaApps.iconDataUrl(app, entry.pkg);
            if (icon != null) o.put("applicationIcon", icon);
        }
        return json(o);
    }

    /** 只查询正在运行的核心，不经会隐式拉起核心的代理，也不把投屏当成自动化虚拟屏。 */
    private int currentVirtualDisplay() {
        if (Build.VERSION.SDK_INT < 30) return -1;
        try {
            DisplayManager dm = (DisplayManager) app.getSystemService(Context.DISPLAY_SERVICE);
            if (dm == null) return -1;
            for (Display display : dm.getDisplays()) {
                if (display.getDisplayId() <= 0 || !display.isValid() || !display.getName().startsWith("DSHVscreen-")) continue;
                String raw = VscreenCore.coreGet(app, "/vscreen/status", 1000);
                if (raw == null) return -1;
                JSONObject status = new JSONObject(raw);
                if (status.optBoolean("ok") && status.optBoolean("running")
                        && VscreenCoreSpec.isExpectedBuild(status.optString("build"))
                        && status.optInt("displayId", -1) == display.getDisplayId()) return display.getDisplayId();
            }
        } catch (Exception ignored) {}
        return -1;
    }

    private BridgeResponse action(CuaParams p) throws Exception {
        String pkg = p.str("package");
        String window = p.str("windowId");
        if (!CuaParams.isWindowIdFormat(window)) return failure("INVALID_ARGUMENT", "窗口编号无效");
        int display = CuaParams.displayOfWindowId(window);
        if (!CuaParams.windowIdOf(display).equals(window)) return failure("INVALID_ARGUMENT", "窗口编号无效");
        AccessibilityService service = liveA11y();
        if (service == null) return failure("ACCESSIBILITY_UNAVAILABLE", A11Y_HINT);
        if (!Boolean.FALSE.equals(sessionLocked())) return failure("SESSION_LOCKED", "锁屏状态下不执行操作");
        if (pkg == null || pkg.equals(app.getPackageName())) return failure("INVALID_ARGUMENT", "不能操作宿主应用");
        String signer = CuaApps.signerSha256(app, pkg);
        // 主屏不依赖虚拟屏状态；虚拟屏仍必须是当前核心显示。
        int currentVirtual = display == 0 ? 0 : currentVirtualDisplay();
        if (!CuaInputPolicy.matches(display, currentVirtual, pkg, signer, p.str("authorizationId"), sessionLocked())) {
            return failure("WINDOW_CHANGED", "目标显示或应用身份已变化，请重新选择并授权");
        }
        String method = p.str("action");
        showMainStatus(service, display, pkg, actionStatus(method, p));
        JSONObject response = new JSONObject().put("ok", true).put("package", pkg).put("windowId", window);
        if ("launchApp".equals(method)) return launchOnDisplay(service, display, pkg, signer, response);

        DisplayWindow target = foregroundTarget(service, display, pkg);
        if (target == null) return failure("APP_NOT_FOREGROUND", "目标应用不在该显示前台或窗口不唯一");
        if (p.limit("width", -1, 1, 32768) != target.screenW || p.limit("height", -1, 1, 32768) != target.screenH) {
            return failure("WINDOW_CHANGED", "窗口尺寸改变，请重新读取");
        }
        String snapshotId = p.str("snapshotId");
        boolean element = "invoke".equals(method) || "setValue".equals(method);
        if (element && snapshotId == null) return failure("STALE_SNAPSHOT", "需要最新元素快照");
        AccessibilityNodeInfo[] picked = new AccessibilityNodeInfo[1];
        try {
            if (snapshotId != null) {
                CuaSnapshotStore.Snapshot s = snapshots.current(window, System.currentTimeMillis());
                if (s == null || !s.id.equals(snapshotId) || !pkg.equals(s.packageName)) {
                    return failure("STALE_SNAPSHOT", "快照已失效，请重新读取");
                }
                int wanted = element ? CuaInputPolicy.required(p, "element", 1, MAX_ELEMENTS_LIMIT) : -1;
                CuaTreeBuilder tree = new CuaTreeBuilder(s.maxElements, s.maxDepth, s.details);
                walkNode(target.roots.get(0), 0, tree, new boolean[1], wanted, picked);
                if (!s.tree.equals(tree.tree()) || snapshots.current(window, System.currentTimeMillis()) != s
                        || (element && picked[0] == null)) return failure("STALE_SNAPSHOT", "界面已变化，请重新读取");
            }
            if ("insert".equals(method)) picked[0] = target.roots.get(0).findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
            if (element || "insert".equals(method)) {
                AccessibilityNodeInfo node = picked[0];
                if (node == null || !stillTarget(service, target, pkg, signer, p) || !node.refresh()
                        || node.getPackageName() == null || !pkg.contentEquals(node.getPackageName())
                        || node.getWindowId() != target.roots.get(0).getWindowId() || !node.isEnabled() || !node.isVisibleToUser()) {
                    return failure("WINDOW_CHANGED", "目标控件不可用或已离开当前窗口");
                }
                if (!actions.ready(System.currentTimeMillis())) return failure("NATIVE_CANCELLED", "操作已取消或超时");
                if ("invoke".equals(method)) return json(response.put("dispatched", node.performAction(AccessibilityNodeInfo.ACTION_CLICK)));
                return editNode(node, p.str("text"), !element, response);
            }
            String command = CuaInputPolicy.input(display, target.screenW, target.screenH, p);
            ShellExecutor.Outcome result = PlatformHost.get(app).shellExecutor().runOnce(command, 9000,
                    new java.util.concurrent.Callable<Boolean>() {
                        public Boolean call() { return stillTarget(service, target, pkg, signer, p); }
                    });
            if (result == null) return failure("WINDOW_CHANGED", "窗口、触点或授权状态已改变，未发送输入");
            if (!commandOk(result)) return failure("INPUT_FAILED", "输入未确认，请检查目标显示与特权状态后重新读取");
            return json(response.put("dispatched", true));
        } finally {
            if (picked[0] != null) picked[0].recycle();
        }
    }

    private static boolean commandOk(ShellExecutor.Outcome out) {
        return out != null && out.ok && !out.timedOut && out.error == null && out.exitCode == 0
                && out.stderr.trim().isEmpty() && !out.stdout.contains("Error:") && !out.stdout.contains("Exception");
    }

    private boolean stillTarget(AccessibilityService service, DisplayWindow previous, String pkg, String signer, CuaParams p) {
        if (!displayAlive(previous.displayId) || !signer.equals(CuaApps.signerSha256(app, pkg))) return false;
        DisplayWindow now = foregroundTarget(service, previous.displayId, pkg);
        if (now == null || now.screenW != previous.screenW || now.screenH != previous.screenH
                || now.roots.get(0).getWindowId() != previous.roots.get(0).getWindowId()) return false;
        if (("click".equals(p.str("action")) || "drag".equals(p.str("action"))) && !insideApplication(now, p)) return false;
        if (p.str("snapshotId") != null && snapshots.check(now.windowId, p.str("snapshotId"), System.currentTimeMillis()) != null) return false;
        return liveA11y() == service && Boolean.FALSE.equals(sessionLocked()) && actions.ready(System.currentTimeMillis());
    }

    private BridgeResponse launchOnDisplay(AccessibilityService service, int display, String pkg, String signer, JSONObject response) throws Exception {
        PackageManager pm = app.getPackageManager();
        Intent intent = pm.getLaunchIntentForPackage(pkg);
        ComponentName name = intent == null ? null : intent.getComponent();
        boolean main = display == 0;
        if (!main) {
            // 虚拟屏保留既有约束：不启动浏览器/无明确入口应用，不迁移已打开的应用。
            Intent web = new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.invalid/"))
                    .addCategory(Intent.CATEGORY_BROWSABLE).setPackage(pkg);
            Intent http = new Intent(web).setData(Uri.parse("http://example.invalid/"));
            if (name == null || !pkg.equals(name.getPackageName()) || pm.resolveActivity(web, 0) != null || pm.resolveActivity(http, 0) != null) {
                return failure("UNSUPPORTED_OPERATION", "不在虚拟屏启动浏览器或无明确入口的应用");
            }
            if (runningPackages(service).contains(pkg)) return failure("APP_ALREADY_VISIBLE", "禁止迁移已打开的应用");
        }
        String command;
        if (name != null && pkg.equals(name.getPackageName())) {
            command = CuaInputPolicy.launch(display, pkg, name.flattenToString());
        } else if (main) {
            command = CuaInputPolicy.launchPackage(display, pkg);
        } else {
            return failure("UNSUPPORTED_OPERATION", "应用没有可用的启动入口");
        }
        ShellExecutor.Outcome result = PlatformHost.get(app).shellExecutor().runOnce(command, 8000,
                new java.util.concurrent.Callable<Boolean>() {
                    public Boolean call() {
                        return displayAlive(display) && signer.equals(CuaApps.signerSha256(app, pkg))
                                && (main || absentFromWindows(service, pkg)) && liveA11y() == service && Boolean.FALSE.equals(sessionLocked())
                                && actions.ready(System.currentTimeMillis());
                    }
                });
        if (result == null) return failure("WINDOW_CHANGED", "启动前显示、应用窗口或授权状态已变化");
        if (!commandOk(result)) return failure("LAUNCH_FAILED", "启动未确认，请检查目标显示与特权状态后重新读取");
        long deadline = System.currentTimeMillis() + LAUNCH_CONFIRM_TIMEOUT_MS;
        while (System.currentTimeMillis() < deadline) {
            if (!actions.ready(System.currentTimeMillis())) return failure("NATIVE_CANCELLED", "启动确认已取消");
            if (liveA11y() != service || !Boolean.FALSE.equals(sessionLocked())) break;
            if (displayAlive(display) && foregroundTarget(service, display, pkg) != null) {
                return json(response.put("dispatched", true).put("running", true));
            }
            Thread.sleep(100);
        }
        return failure("APP_NOT_FOREGROUND", "尚未确认应用在前台，请重新读取窗口");
    }

    /** 主屏始终存在；虚拟屏必须仍是当前由核心拥有的 DSH 虚拟屏。 */
    private boolean displayAlive(int display) {
        return display == 0 || currentVirtualDisplay() == display;
    }

    /** 应用发现允许近似结果，启动判断则不能把读取失败当成未运行。 */
    private static boolean absentFromWindows(AccessibilityService service, String pkg) {
        SparseArray<List<AccessibilityWindowInfo>> all = service.getWindowsOnAllDisplays();
        if (all == null || all.get(0) == null || all.get(0).isEmpty()) return false;
        for (int i = 0; i < all.size(); i++) {
            List<AccessibilityWindowInfo> list = all.valueAt(i);
            if (list == null) return false;
            for (AccessibilityWindowInfo w : list) {
                if (w.getType() != AccessibilityWindowInfo.TYPE_APPLICATION) continue;
                AccessibilityNodeInfo root = rootOf(w);
                if (root == null || root.getPackageName() == null || pkg.contentEquals(root.getPackageName())) return false;
            }
        }
        return true;
    }

    /** 目标应用在指定 display 的前台窗口；主屏与虚拟屏共用同一检查。 */
    private DisplayWindow foregroundTarget(AccessibilityService service, int display, String pkg) {
        SparseArray<List<AccessibilityWindowInfo>> all = service.getWindowsOnAllDisplays();
        List<AccessibilityWindowInfo> list = all == null ? null : all.get(display);
        if (list == null) return null;
        DisplayWindow target = buildDisplayWindow(service, display, list, pkg);
        if (target == null || target.roots.size() != 1) return null;
        boolean focusedApp = false;
        for (A11yWin w : target.a11yWindows) {
            if (w.type != AccessibilityWindowInfo.TYPE_APPLICATION && !w.focused) continue;
            if (w.type != AccessibilityWindowInfo.TYPE_APPLICATION || !pkg.equals(w.pkg) || !w.focused || focusedApp) return null;
            focusedApp = true;
        }
        return focusedApp ? target : null;
    }

    private boolean insideApplication(DisplayWindow target, CuaParams p) {
        int x = p.integer("x").intValue(), y = p.integer("y").intValue();
        int tx = p.limit("toX", x, 0, target.screenW - 1), ty = p.limit("toY", y, 0, target.screenH - 1);
        Rect area = new Rect(Math.min(x, tx), Math.min(y, ty), Math.max(x, tx) + 1, Math.max(y, ty) + 1);
        Rect bounds = new Rect();
        target.roots.get(0).getBoundsInScreen(bounds);
        if (!bounds.contains(area)) return false;
        String host = app.getPackageName();
        for (A11yWin w : target.a11yWindows) {
            if (w.root == target.roots.get(0)) continue;
            // 自家主屏 CUA 状态条是只读提示，不能挡住/否决下面的真实触点。
            if (host.equals(w.pkg) && w.type == AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY) continue;
            if (Rect.intersects(w.bounds, area)) return false;
        }
        return true;
    }

    private static BridgeResponse editNode(AccessibilityNodeInfo node, String text, boolean insert, JSONObject response) throws Exception {
        if (!node.isEditable() || node.isPassword() || (insert && !node.isFocused())) {
            return failure("UNSUPPORTED_OPERATION", "需要可编辑的非密码控件，插入时必须聚焦");
        }
        if (text == null || text.length() > 8192 || text.indexOf('\0') >= 0) return failure("INVALID_ARGUMENT", "文本无效或过长");
        if (insert) {
            CharSequence current = node.getText();
            String old = current == null || node.isShowingHintText() ? "" : current.toString();
            text = CuaInputPolicy.insert(old, node.getTextSelectionStart(), node.getTextSelectionEnd(), text);
            if (text == null) return failure("UNSUPPORTED_OPERATION", "无法确认选区，已取消输入");
        }
        Bundle args = new Bundle();
        args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text);
        return json(response.put("dispatched", node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)));
    }

    // ---------------- /cua/windows ----------------

    private BridgeResponse windows(CuaParams params) throws Exception {
        String pkg = params.strAny("package", "app", "pkg");
        if (pkg == null || pkg.isEmpty()) throw new IllegalArgumentException("package 必填");
        Long displayFilter = params.integer("display");
        if (displayFilter != null && (displayFilter.longValue() < 0 || displayFilter.longValue() > 999999L)) {
            throw new IllegalArgumentException("display 非法");
        }
        AccessibilityService a11y = liveA11y();
        if (a11y == null) return failure("ACCESSIBILITY_UNAVAILABLE", A11Y_HINT);
        String appName = CuaApps.label(app, pkg);
        JSONArray arr = new JSONArray();
        List<DisplayWindow> wins = collectDisplayWindows(a11y, pkg);
        boolean shownOnMain = false;
        for (int i = 0; i < wins.size(); i++) {
            DisplayWindow w = wins.get(i);
            if (displayFilter != null && w.displayId != displayFilter.intValue()) continue;
            arr.put(windowJson(w, appName));
            if (w.displayId == 0) shownOnMain = true;
        }
        if (shownOnMain) showMainStatus(a11y, 0, pkg, "读取窗口");
        JSONObject o = new JSONObject();
        o.put("ok", true);
        o.put("package", pkg);
        o.put("appName", appName);
        o.put("count", arr.length());
        o.put("windows", arr);
        return json(o);
    }

    // ---------------- /cua/snapshot ----------------

    private BridgeResponse snapshot(CuaParams params) throws Exception {
        String pkg = params.strAny("package", "app", "pkg");
        if (pkg == null || pkg.isEmpty()) throw new IllegalArgumentException("package 必填");
        String requestWindowId = params.str("windowId");
        Long displayRaw = params.integer("display");
        if (displayRaw != null && (displayRaw.longValue() < 0 || displayRaw.longValue() > 999999L)) {
            throw new IllegalArgumentException("display 非法");
        }
        int maxElements = params.limit("maxElements", MAX_ELEMENTS_DEFAULT, 1, MAX_ELEMENTS_LIMIT);
        int maxDepth = params.limit("maxDepth", MAX_DEPTH_DEFAULT, 1, MAX_DEPTH_LIMIT);
        boolean details = Boolean.TRUE.equals(params.bool("details"));
        String expectedSnapshot = params.str("snapshotId");
        AccessibilityService a11y = liveA11y();
        if (a11y == null) return failure("ACCESSIBILITY_UNAVAILABLE", A11Y_HINT);

        Integer wantDisplay = null;
        if (requestWindowId != null && !requestWindowId.isEmpty()) {
            wantDisplay = Integer.valueOf(CuaParams.displayOfWindowId(requestWindowId));
        } else if (displayRaw != null) {
            wantDisplay = Integer.valueOf(displayRaw.intValue());
        }
        List<DisplayWindow> wins = collectDisplayWindows(a11y, pkg);
        DisplayWindow target = null;
        for (int i = 0; i < wins.size(); i++) {
            DisplayWindow w = wins.get(i);
            if (wantDisplay == null || w.displayId == wantDisplay.intValue()) {
                target = w;
                break;
            }
        }
        if (target == null) {
            if (wantDisplay != null) {
                if (requestWindowId != null && !displayKnown(wantDisplay.intValue())) {
                    return failure("WINDOW_CHANGED", "窗口不存在或显示已关闭: " + requestWindowId + "；请重新 listWindows");
                }
                return failure("APP_NOT_FOREGROUND", "应用 " + pkg + " 不在 "
                        + (requestWindowId != null ? requestWindowId : "display " + wantDisplay) + " 前台");
            }
            return failure("APP_NOT_FOREGROUND", "应用 " + pkg + " 不在任何显示器的前台");
        }
        long now = System.currentTimeMillis();
        showMainStatus(a11y, target.displayId, pkg, "读取界面");
        String stale = snapshots.check(target.windowId, expectedSnapshot, now);
        if (stale != null) return failure("STALE_SNAPSHOT", stale);

        CuaTreeBuilder builder = new CuaTreeBuilder(maxElements, maxDepth, details);
        boolean[] stopped = new boolean[]{false};
        for (int i = 0; i < target.roots.size(); i++) {
            walkNode(target.roots.get(i), 0, builder, stopped, -1, null);
            if (stopped[0]) break;
        }
        String tree = builder.tree();
        int count = builder.elementCount();
        boolean truncated = builder.truncated();
        CuaSnapshotStore.Snapshot snapshot = snapshots.record(target.windowId, pkg, tree, count, truncated,
                maxElements, maxDepth, details, now);
        String appName = CuaApps.label(app, pkg);
        JSONArray winsJson = new JSONArray();
        for (int i = 0; i < wins.size(); i++) winsJson.put(windowJson(wins.get(i), appName));
        JSONObject o = new JSONObject();
        o.put("ok", true);
        o.put("snapshotId", snapshot.id);
        o.put("snapshotVersion", snapshot.version);
        o.put("snapshotExpiresInMs", SNAPSHOT_TTL_MS);
        o.put("windowId", target.windowId);
        o.put("displayId", target.displayId);
        o.put("package", pkg);
        o.put("title", titleOf(target, appName));
        o.put("tree", tree);
        o.put("elementCount", count);
        o.put("truncated", truncated);
        o.put("maxElements", maxElements);
        o.put("maxDepth", maxDepth);
        o.put("details", details);
        o.put("focusedWindowId", target.windowId);
        o.put("windows", winsJson);
        o.put("hasUnreadableElements", target.roots.isEmpty());
        return json(o);
    }

    private void walkNode(AccessibilityNodeInfo node, int depth, CuaTreeBuilder builder, boolean[] stopped,
                          int wanted, AccessibilityNodeInfo[] picked) {
        if (node == null || stopped[0]) return;
        if (depth > builder.maxDepth()) {
            builder.markTruncated();
            return;
        }
        if (builder.atLimit()) {
            builder.markTruncated();
            stopped[0] = true;
            return;
        }
        int childCount = 0;
        try {
            String text = "";
            String desc = "";
            String cls = "";
            boolean clickable = false;
            boolean editable = false;
            boolean scrollable = false;
            boolean checkable = false;
            boolean checked = false;
            boolean selected = false;
            boolean enabled = true;
            boolean focused = false;
            CharSequence textCs = node.isPassword() ? null : node.getText();
            if (textCs != null) text = textCs.toString().trim();
            CharSequence descCs = node.getContentDescription();
            if (descCs != null) desc = descCs.toString().trim();
            CharSequence clsCs = node.getClassName();
            if (clsCs != null) cls = clsCs.toString();
            clickable = node.isClickable();
            editable = node.isEditable() || "android.widget.EditText".equals(cls);
            scrollable = node.isScrollable();
            checkable = node.isCheckable();
            checked = node.isChecked();
            selected = node.isSelected();
            enabled = node.isEnabled();
            focused = node.isFocused();
            Rect bounds = new Rect();
            node.getBoundsInScreen(bounds);
            boolean useful = !text.isEmpty() || !desc.isEmpty() || clickable || editable || scrollable || checkable;
            if (useful && bounds.width() > 0 && bounds.height() > 0) {
                List<String> actions = builder.details() ? actionNames(node) : null;
                String viewId = null;
                try {
                    viewId = node.getViewIdResourceName();
                } catch (Throwable ignored) {
                }
                CharSequence nodePkg = node.getPackageName();
                int element = builder.add(depth, cls, text, desc, bounds.left, bounds.top,
                        bounds.width(), bounds.height(), clickable, editable, scrollable, checkable,
                        checked, selected, enabled, focused, actions, viewId,
                        nodePkg == null ? "" : nodePkg.toString());
                if (element < 0) {
                    stopped[0] = true;
                    return;
                }
                if (element == wanted && picked != null) picked[0] = AccessibilityNodeInfo.obtain(node);
            }
            childCount = node.getChildCount();
        } catch (Throwable ignored) {
        }
        if (depth >= builder.maxDepth()) {
            if (childCount > 0) builder.markTruncated();
            return;
        }
        for (int i = 0; i < childCount; i++) {
            if (stopped[0]) break;
            AccessibilityNodeInfo child = null;
            try {
                child = node.getChild(i);
            } catch (Throwable ignored) {
            }
            if (child == null) continue;
            walkNode(child, depth + 1, builder, stopped, wanted, picked);
            try {
                child.recycle();
            } catch (Throwable ignored) {
            }
        }
    }

    private List<String> actionNames(AccessibilityNodeInfo node) {
        List<String> out = new ArrayList<String>();
        try {
            List<AccessibilityNodeInfo.AccessibilityAction> list = node.getActionList();
            if (list != null) {
                for (int i = 0; i < list.size(); i++) {
                    AccessibilityNodeInfo.AccessibilityAction action = list.get(i);
                    if (action != null) out.add(actionName(action));
                }
            }
        } catch (Throwable ignored) {
        }
        return out;
    }

    private String actionName(AccessibilityNodeInfo.AccessibilityAction action) {
        int id = action.getId();
        String name = null;
        if (id == AccessibilityNodeInfo.ACTION_CLICK) name = "click";
        else if (id == AccessibilityNodeInfo.ACTION_LONG_CLICK) name = "longClick";
        else if (id == AccessibilityNodeInfo.ACTION_FOCUS) name = "focus";
        else if (id == AccessibilityNodeInfo.ACTION_CLEAR_FOCUS) name = "clearFocus";
        else if (id == AccessibilityNodeInfo.ACTION_SELECT) name = "select";
        else if (id == AccessibilityNodeInfo.ACTION_CLEAR_SELECTION) name = "clearSelection";
        else if (id == AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS) name = "accessibilityFocus";
        else if (id == AccessibilityNodeInfo.ACTION_CLEAR_ACCESSIBILITY_FOCUS) name = "clearAccessibilityFocus";
        else if (id == AccessibilityNodeInfo.ACTION_SCROLL_FORWARD) name = "scrollForward";
        else if (id == AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD) name = "scrollBackward";
        else if (id == AccessibilityNodeInfo.ACTION_COPY) name = "copy";
        else if (id == AccessibilityNodeInfo.ACTION_CUT) name = "cut";
        else if (id == AccessibilityNodeInfo.ACTION_PASTE) name = "paste";
        else if (id == AccessibilityNodeInfo.ACTION_SET_SELECTION) name = "setSelection";
        else if (id == AccessibilityNodeInfo.ACTION_EXPAND) name = "expand";
        else if (id == AccessibilityNodeInfo.ACTION_COLLAPSE) name = "collapse";
        else if (id == AccessibilityNodeInfo.ACTION_DISMISS) name = "dismiss";
        else if (id == AccessibilityNodeInfo.ACTION_SET_TEXT) name = "setText";
        if (name != null) return name;
        CharSequence label = action.getLabel();
        if (label != null && label.length() > 0) return label.toString();
        return "action#" + id;
    }

    // ---------------- /cua/screenshot ----------------

    private BridgeResponse screenshot(CuaParams params) throws Exception {
        String pkg = params.strAny("package", "app", "pkg");
        if (pkg == null || pkg.isEmpty()) throw new IllegalArgumentException("package 必填");
        String windowId = params.str("windowId");
        if (windowId == null || windowId.isEmpty()) throw new IllegalArgumentException("windowId 必填（形如 display:<id>）");
        int displayId = CuaParams.displayOfWindowId(windowId);
        AccessibilityService a11y = liveA11y();
        if (a11y == null) return failure("ACCESSIBILITY_UNAVAILABLE", A11Y_HINT);
        if (Build.VERSION.SDK_INT < 30) {
            return failure("UNSUPPORTED_OPERATION", "截图需要 Android 11+（当前 API " + Build.VERSION.SDK_INT + "）");
        }
        List<DisplayWindow> wins = collectDisplayWindows(a11y, pkg);
        boolean foreground = false;
        for (int i = 0; i < wins.size(); i++) {
            if (wins.get(i).displayId == displayId) {
                foreground = true;
                break;
            }
        }
        if (!foreground) {
            if (!displayKnown(displayId)) {
                return failure("WINDOW_CHANGED", "窗口不存在或显示已关闭: " + windowId + "；请重新 listWindows");
            }
            return failure("APP_NOT_FOREGROUND", "应用 " + pkg + " 不在 " + windowId + " 前台");
        }
        showMainStatus(a11y, displayId, pkg, "读取画面");
        Shot shot = capturePng(a11y, displayId);
        if (shot.errorCode != null) return failure(shot.errorCode, shot.errorMessage);
        int[] size = displaySize(displayId);
        int screenW = size[0] > 0 ? size[0] : shot.width;
        int screenH = size[1] > 0 ? size[1] : shot.height;
        JSONObject bounds = new JSONObject();
        bounds.put("x", 0);
        bounds.put("y", 0);
        bounds.put("width", screenW);
        bounds.put("height", screenH);
        JSONObject o = new JSONObject();
        o.put("ok", true);
        o.put("mimeType", "image/png");
        o.put("data", shot.base64);
        o.put("pixelWidth", shot.width);
        o.put("pixelHeight", shot.height);
        o.put("windowId", windowId);
        o.put("displayId", displayId);
        o.put("package", pkg);
        o.put("bounds", bounds);
        o.put("coordinateSpace", "window-pixels");
        o.put("bytes", shot.bytes);
        return json(o);
    }

    private static final class Shot {
        byte[] png;
        String base64;
        int width;
        int height;
        long bytes;
        String errorCode;
        String errorMessage;
    }

    /** 无障碍截图 → PNG bytes/base64；不写文件，不给共享存储留长期文件。 */
    private Shot capturePng(AccessibilityService a11y, int displayId) {
        final Shot shot = new Shot();
        final CountDownLatch latch = new CountDownLatch(1);
        Executor executor = new Executor() {
            public void execute(Runnable r) {
                new Handler(Looper.getMainLooper()).post(r);
            }
        };
        try {
            a11y.takeScreenshot(displayId, executor, new TakeScreenshotCallback() {
                @Override
                public void onSuccess(ScreenshotResult screenshotResult) {
                    HardwareBuffer hb = null;
                    Bitmap bmp = null;
                    Bitmap soft = null;
                    try {
                        hb = screenshotResult.getHardwareBuffer();
                        bmp = Bitmap.wrapHardwareBuffer(hb, screenshotResult.getColorSpace());
                        if (bmp == null) {
                            shot.errorCode = "SCREENSHOT_FAILED";
                            shot.errorMessage = "截图位图为空";
                            return;
                        }
                        soft = bmp.copy(Bitmap.Config.ARGB_8888, true);
                        if (soft == null) {
                            shot.errorCode = "SCREENSHOT_FAILED";
                            shot.errorMessage = "截图位图转换失败";
                            return;
                        }
                        ByteArrayOutputStream out = new ByteArrayOutputStream();
                        soft.compress(Bitmap.CompressFormat.PNG, 100, out);
                        byte[] png = out.toByteArray();
                        shot.png = png;
                        shot.base64 = Base64.encodeToString(png, Base64.NO_WRAP);
                        shot.width = soft.getWidth();
                        shot.height = soft.getHeight();
                        shot.bytes = png.length;
                    } catch (Throwable t) {
                        shot.errorCode = "SCREENSHOT_FAILED";
                        shot.errorMessage = "截图处理失败: " + t;
                    } finally {
                        try { if (soft != null) soft.recycle(); } catch (Throwable ignored) {}
                        try { if (bmp != null) bmp.recycle(); } catch (Throwable ignored) {}
                        try { if (hb != null) hb.close(); } catch (Throwable ignored) {}
                        latch.countDown();
                    }
                }

                @Override
                public void onFailure(int errorCode) {
                    shot.errorCode = "SCREENSHOT_FAILED";
                    shot.errorMessage = "截图失败（错误码 " + errorCode + "，安全页面/未授权截图时常见）";
                    latch.countDown();
                }
            });
        } catch (Throwable t) {
            shot.errorCode = "SCREENSHOT_FAILED";
            shot.errorMessage = "截图调用失败: " + t;
            return shot;
        }
        try {
            if (!latch.await(6000, TimeUnit.MILLISECONDS)) {
                shot.errorCode = "SCREENSHOT_FAILED";
                shot.errorMessage = "截图超时";
            }
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            shot.errorCode = "SCREENSHOT_FAILED";
            shot.errorMessage = "截图被中断";
        }
        if (shot.errorCode == null && (shot.base64 == null || shot.base64.isEmpty())) {
            shot.errorCode = "SCREENSHOT_FAILED";
            shot.errorMessage = "截图无结果";
        }
        return shot;
    }

    // ---------------- 窗口枚举（display 级） ----------------

    private static final class A11yWin {
        final Rect bounds = new Rect();
        int type;
        int layer;
        boolean active;
        boolean focused;
        String pkg = "";
        String title = "";
        int x;
        int y;
        int w;
        int h;
        AccessibilityNodeInfo root;
    }

    private static final class DisplayWindow {
        int displayId;
        String windowId;
        String title = "";
        int screenW;
        int screenH;
        final List<A11yWin> a11yWindows = new ArrayList<A11yWin>();
        final List<AccessibilityNodeInfo> roots = new ArrayList<AccessibilityNodeInfo>();
    }

    private AccessibilityService liveA11y() {
        AccessibilityService a11y = AccessibilityService.getInstance();
        return a11y != null && AccessibilityService.isRunning ? a11y : null;
    }

    private Set<String> runningPackages(AccessibilityService a11y) {
        Set<String> pkgs = new LinkedHashSet<String>();
        if (a11y == null) return pkgs;
        String active = AccessibilityService.activePackage;
        if (active != null && !active.isEmpty()) pkgs.add(active);
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                SparseArray<List<AccessibilityWindowInfo>> all = a11y.getWindowsOnAllDisplays();
                if (all != null) {
                    for (int i = 0; i < all.size(); i++) {
                        List<AccessibilityWindowInfo> ws = all.valueAt(i);
                        if (ws == null) continue;
                        for (int j = 0; j < ws.size(); j++) {
                            AccessibilityNodeInfo root = rootOf(ws.get(j));
                            if (root == null) continue;
                            CharSequence p = root.getPackageName();
                            if (p != null && p.length() > 0) pkgs.add(p.toString());
                        }
                    }
                }
            } else {
                AccessibilityNodeInfo root = a11y.getRootInActiveWindow();
                if (root != null && root.getPackageName() != null) pkgs.add(root.getPackageName().toString());
            }
        } catch (Throwable ignored) {
        }
        return pkgs;
    }

    private static AccessibilityNodeInfo rootOf(AccessibilityWindowInfo window) {
        if (window == null) return null;
        try {
            return window.getRoot();
        } catch (Throwable ignored) {
            return null;
        }
    }

    /** 列出目标应用处于前台的 display 级窗口（每个 display 一条）。 */
    private List<DisplayWindow> collectDisplayWindows(AccessibilityService a11y, String pkg) {
        List<DisplayWindow> out = new ArrayList<DisplayWindow>();
        if (a11y == null || pkg == null || pkg.isEmpty()) return out;
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                SparseArray<List<AccessibilityWindowInfo>> all = a11y.getWindowsOnAllDisplays();
                if (all != null) {
                    for (int i = 0; i < all.size(); i++) {
                        int displayId = all.keyAt(i);
                        List<AccessibilityWindowInfo> ws = all.valueAt(i);
                        if (ws == null) continue;
                        DisplayWindow dw = buildDisplayWindow(a11y, displayId, ws, pkg);
                        if (dw != null) out.add(dw);
                    }
                }
                boolean hasMain = false;
                for (int i = 0; i < out.size(); i++) {
                    if (out.get(i).displayId == 0) { hasMain = true; break; }
                }
                if (!hasMain) {
                    // 窗口列表偶发缺主屏活动窗口时，用 getRootInActiveWindow 兜底（仍要求目标在前台）。
                    DisplayWindow legacy = buildDisplayWindowLegacy(a11y, pkg);
                    if (legacy != null) out.add(legacy);
                }
            } else {
                DisplayWindow dw = buildDisplayWindowLegacy(a11y, pkg);
                if (dw != null) out.add(dw);
            }
        } catch (Throwable ignored) {
        }
        Collections.sort(out, new Comparator<DisplayWindow>() {
            public int compare(DisplayWindow a, DisplayWindow b) {
                if (a.displayId == b.displayId) return 0;
                return a.displayId < b.displayId ? -1 : 1;
            }
        });
        return out;
    }

    private DisplayWindow buildDisplayWindow(AccessibilityService a11y, int displayId,
                                             List<AccessibilityWindowInfo> ws, String pkg) {
        List<A11yWin> wins = new ArrayList<A11yWin>();
        for (int i = 0; i < ws.size(); i++) {
            AccessibilityWindowInfo w = ws.get(i);
            if (w == null) continue;
            A11yWin info = new A11yWin();
            w.getBoundsInScreen(info.bounds);
            info.type = w.getType();
            info.layer = w.getLayer();
            info.active = w.isActive();
            info.focused = w.isFocused();
            info.root = rootOf(w);
            try {
                CharSequence title = w.getTitle();
                if (title != null) info.title = title.toString().trim();
            } catch (Throwable ignored) {
            }
            if (info.root != null) {
                try {
                    CharSequence p = info.root.getPackageName();
                    if (p != null) info.pkg = p.toString();
                } catch (Throwable ignored) {
                }
                try {
                    Rect bounds = new Rect();
                    info.root.getBoundsInScreen(bounds);
                    info.x = bounds.left;
                    info.y = bounds.top;
                    info.w = bounds.width();
                    info.h = bounds.height();
                } catch (Throwable ignored) {
                }
            }
            wins.add(info);
        }
        String foreground = null;
        A11yWin focusWin = null;
        AccessibilityNodeInfo activeRoot = null;
        for (int i = 0; i < wins.size(); i++) {
            A11yWin w = wins.get(i);
            if (w.focused && !w.pkg.isEmpty()) {
                foreground = w.pkg;
                focusWin = w;
                break;
            }
        }
        if (foreground == null) {
            for (int i = 0; i < wins.size(); i++) {
                A11yWin w = wins.get(i);
                if (w.active && !w.pkg.isEmpty()) {
                    foreground = w.pkg;
                    focusWin = w;
                    break;
                }
            }
        }
        if (foreground == null && displayId == 0) {
            try {
                activeRoot = a11y.getRootInActiveWindow();
                if (activeRoot != null && activeRoot.getPackageName() != null) {
                    foreground = activeRoot.getPackageName().toString();
                }
            } catch (Throwable ignored) {
            }
        }
        if (foreground == null || !foreground.equals(pkg)) return null;
        DisplayWindow dw = new DisplayWindow();
        dw.displayId = displayId;
        dw.windowId = CuaParams.windowIdOf(displayId);
        int[] size = displaySize(displayId);
        dw.screenW = size[0];
        dw.screenH = size[1];
        // 非主屏尺寸拿不到时（例如未接入的虚拟屏）不伪装成 0x0 窗口，交给上层按窗口不存在处理。
        if (displayId != 0 && (dw.screenW <= 0 || dw.screenH <= 0)) return null;
        dw.a11yWindows.addAll(wins);
        if (focusWin != null && !focusWin.title.isEmpty()) dw.title = focusWin.title;
        if (dw.title.isEmpty()) {
            for (int i = 0; i < wins.size(); i++) {
                A11yWin w = wins.get(i);
                if (w.pkg.equals(pkg) && !w.title.isEmpty()) {
                    dw.title = w.title;
                    break;
                }
            }
        }
        for (int i = 0; i < wins.size(); i++) {
            A11yWin w = wins.get(i);
            if (w.pkg.equals(pkg) && w.root != null) dw.roots.add(w.root);
        }
        // getWindowsOnAllDisplays 偶发拿不到窗口（或无活动窗口记录）时，主屏活动根仍可作为树来源。
        if (dw.roots.isEmpty() && activeRoot != null) {
            try {
                CharSequence p = activeRoot.getPackageName();
                if (p != null && pkg.equals(p.toString())) {
                    A11yWin info = new A11yWin();
                    info.pkg = pkg;
                    info.root = activeRoot;
                    info.focused = true;
                    info.active = true;
                    dw.a11yWindows.add(info);
                    dw.roots.add(activeRoot);
                }
            } catch (Throwable ignored) {
            }
        }
        return dw;
    }

    private DisplayWindow buildDisplayWindowLegacy(AccessibilityService a11y, String pkg) {
        AccessibilityNodeInfo root = null;
        try {
            root = a11y.getRootInActiveWindow();
        } catch (Throwable ignored) {
        }
        if (root == null) return null;
        String foreground = "";
        try {
            CharSequence p = root.getPackageName();
            if (p != null) foreground = p.toString();
        } catch (Throwable ignored) {
        }
        if (!pkg.equals(foreground)) return null;
        DisplayWindow dw = new DisplayWindow();
        dw.displayId = 0;
        dw.windowId = CuaParams.windowIdOf(0);
        int[] size = displaySize(0);
        dw.screenW = size[0];
        dw.screenH = size[1];
        A11yWin info = new A11yWin();
        info.pkg = pkg;
        info.root = root;
        info.focused = true;
        info.active = true;
        dw.a11yWindows.add(info);
        dw.roots.add(root);
        return dw;
    }

    private JSONObject windowJson(DisplayWindow w, String appName) throws Exception {
        JSONObject bounds = new JSONObject();
        bounds.put("x", 0);
        bounds.put("y", 0);
        bounds.put("width", w.screenW);
        bounds.put("height", w.screenH);
        JSONObject o = new JSONObject();
        o.put("windowId", w.windowId);
        o.put("appName", appName);
        o.put("title", titleOf(w, appName));
        o.put("bounds", bounds);
        o.put("isOnScreen", true);
        o.put("onCurrentSpace", JSONObject.NULL);
        o.put("displayId", w.displayId);
        return o;
    }

    private String titleOf(DisplayWindow w, String appName) {
        if (w.title != null && !w.title.isEmpty()) return w.title;
        return appName == null ? "" : appName;
    }

    /** 主屏 CUA 操作时更新状态条；虚拟屏不占物理屏，不显示。 */
    private void showMainStatus(AccessibilityService service, int display, String pkg, String action) {
        if (service == null || display != 0 || pkg == null || action == null) return;
        String appName = CuaApps.label(app, pkg);
        String prefix = NativeText.translateStringExact(app, "主屏 CUA");
        String act = NativeText.translateStringExact(app, action);
        if (prefix == null || prefix.isEmpty()) prefix = "主屏 CUA";
        if (act == null || act.isEmpty()) act = action;
        service.showCuaStatus(prefix + " · " + appName + " · " + act);
    }

    private static String actionStatus(String method, CuaParams p) {
        if ("click".equals(method)) return "点击";
        if ("drag".equals(method)) return "拖动/滚动";
        if ("insert".equals(method)) return "输入";
        if ("pressKey".equals(method)) {
            return "back".equals(p.str("key")) ? "返回" : "按键操作";
        }
        if ("invoke".equals(method)) return "点击控件";
        if ("setValue".equals(method)) return "设置文本";
        if ("launchApp".equals(method)) return "正在启动";
        if ("cancel".equals(method)) return "取消操作";
        return "操作中";
    }

    // ---------------- 响应封装 ----------------

    private static BridgeResponse json(JSONObject o) {
        return BridgeResponse.json(200, o.toString());
    }

    private static BridgeResponse failure(String code, String message) {
        return BridgeResponse.json(200, "{\"ok\":false,\"code\":" + BridgeResponse.q(code)
                + ",\"error\":" + BridgeResponse.q(message == null ? "" : message) + "}");
    }

    private static BridgeResponse error(int status, String code, String message) {
        return BridgeResponse.json(status, "{\"ok\":false,\"code\":" + BridgeResponse.q(code)
                + ",\"error\":" + BridgeResponse.q(message == null ? "" : message) + "}");
    }
}

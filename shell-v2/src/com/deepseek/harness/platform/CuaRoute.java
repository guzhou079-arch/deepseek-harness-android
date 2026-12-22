package com.deepseek.harness.platform;

import android.accessibilityservice.AccessibilityService.ScreenshotResult;
import android.accessibilityservice.AccessibilityService.TakeScreenshotCallback;
import android.app.KeyguardManager;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Rect;
import android.hardware.HardwareBuffer;
import android.hardware.display.DisplayManager;
import android.os.Build;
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
 * 系统桥 3081 上的 CUA 只读命名空间（/cua/*）。
 *
 * P0 只提供观察：状态、应用列表/身份、窗口（display 级）、无障碍快照、截图（base64，不落共享存储）。
 * 不提供任何输入、launch/activate 或元素动作；未注册的方法一律 404 / 405，
 * 3181 别名口不登记本前缀，鉴权沿用 PlatformHost 的 X-DSH-Token。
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

    private static final String A11Y_HINT = "无障碍服务未开启：请在手机系统设置 → 无障碍 →（已下载的服务）→ 开启「DeepSeek Harness 屏幕助手」";

    private final Context app;
    private final CuaSnapshotStore snapshots = new CuaSnapshotStore(SNAPSHOT_TTL_MS);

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
        Set<String> running = runningPackages(liveA11y());
        String signer = CuaApps.signerSha256(app, entry.pkg);
        JSONArray packages = new JSONArray();
        packages.put(entry.pkg);
        JSONObject attributes = new JSONObject();
        attributes.put("android.package", packages);
        JSONObject authorization = new JSONObject();
        authorization.put("id", CuaIdentity.authorizationId(entry.pkg, signer));
        authorization.put("name", entry.label);
        authorization.put("attributes", attributes);
        JSONObject o = new JSONObject();
        o.put("ok", true);
        o.put("appHandle", CuaIdentity.appHandle(entry.pkg));
        o.put("package", entry.pkg);
        o.put("id", entry.pkg);
        o.put("name", entry.label);
        o.put("bundleId", entry.pkg);
        o.put("running", running.contains(entry.pkg));
        o.put("authorization", authorization);
        if (wantIcon != null && wantIcon.booleanValue()) {
            String icon = CuaApps.iconDataUrl(app, entry.pkg);
            if (icon != null) o.put("applicationIcon", icon);
        }
        return json(o);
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
        for (int i = 0; i < wins.size(); i++) {
            DisplayWindow w = wins.get(i);
            if (displayFilter != null && w.displayId != displayFilter.intValue()) continue;
            arr.put(windowJson(w, appName));
        }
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
            return failure("APP_NOT_FOREGROUND", "应用 " + pkg + " 不在任何显示器的前台；P0 只能观察前台应用");
        }
        long now = System.currentTimeMillis();
        String stale = snapshots.check(target.windowId, expectedSnapshot, now);
        if (stale != null) return failure("STALE_SNAPSHOT", stale);

        CuaTreeBuilder builder = new CuaTreeBuilder(maxElements, maxDepth, details);
        boolean[] stopped = new boolean[]{false};
        for (int i = 0; i < target.roots.size(); i++) {
            walkNode(target.roots.get(i), 0, builder, stopped);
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

    private void walkNode(AccessibilityNodeInfo node, int depth, CuaTreeBuilder builder, boolean[] stopped) {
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
            CharSequence textCs = node.getText();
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
            walkNode(child, depth + 1, builder, stopped);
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
            return failure("APP_NOT_FOREGROUND", "应用 " + pkg + " 不在 " + windowId + " 前台；P0 只能截取前台应用");
        }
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

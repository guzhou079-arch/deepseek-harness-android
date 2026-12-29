package com.deepseek.harness.platform;

import android.accessibilityservice.AccessibilityServiceInfo;
import android.accessibilityservice.GestureDescription;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.DisplayMetrics;
import android.util.Log;
import android.util.SparseArray;
import android.view.Display;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executor;
import java.util.concurrent.TimeUnit;

/**
 * 无障碍服务（t070 精简重写，从旧壳 101KB 服务里只保留屏幕操作能力；通知/NFC 拆到各自服务）。
 *
 * 保留常用能力：读屏节点树 / 多屏 dump-display / 点按 / 输入 / 全局返回主页 / 滚动 /
 * 手势（含多指时间轴与按住跨请求延续）/ 长按 / 滑动 / 无障碍截图。
 * open-file 与文件打开走平台桥的 /open-file、/open；通知事件捕获在 NotificationListenerService。
 *
 * 行为与旧壳一致：所有会改屏幕的动作由 HTTP 路由层先进 ScreenOpsBar；用户按停止后 5 秒内
 * 路由层返回 USER_ABORTED。本类只做动作与读屏。
 */
public final class AccessibilityService extends android.accessibilityservice.AccessibilityService {

    private static final String TAG = "dsh-a11y";

    public static volatile boolean isRunning = false;
    private static volatile AccessibilityService instance = null;
    public static volatile String activePackage = "";
    private final Handler cuaStatusHandler = new Handler(Looper.getMainLooper());
    private CuaStatusOverlay cuaStatusBar;

    public static AccessibilityService getInstance() {
        return instance;
    }

    /** 主屏 CUA 状态条；跨进程调用会切回主线程。 */
    public void showCuaStatus(final String text) {
        cuaStatusHandler.post(new Runnable() {
            public void run() {
                if (!isRunning) return;
                if (cuaStatusBar == null) cuaStatusBar = new CuaStatusOverlay(AccessibilityService.this);
                cuaStatusBar.showNow(text);
            }
        });
    }

    /** 在无障碍服务主线程直接收起，避免服务销毁后窗口挂在屏幕上。 */
    public void hideCuaStatusNow() {
        cuaStatusHandler.removeCallbacksAndMessages(null);
        if (cuaStatusBar != null) {
            cuaStatusBar.hideNow();
            cuaStatusBar = null;
        }
    }

    private static final int MAX_NODES = 250;
    private static final int MAX_DEPTH = 40;
    private static final int MAX_TEXT_LEN = 120;
    private static final int MAX_FINGERS = 8;
    private static final long HOLD_TIMEOUT_MS = 30000L;
    private static final long MAX_GESTURE_TOTAL_MS = 120000L;

    private final Object gestureLock = new Object();
    private final boolean[] fingerDown = new boolean[MAX_FINGERS];
    private final float[] fingerX = new float[MAX_FINGERS];
    private final float[] fingerY = new float[MAX_FINGERS];
    private final long[] fingerDownAt = new long[MAX_FINGERS];
    private int screenW = 0;
    private int screenH = 0;

    private static class StrokeDesc {
        Path path;
        long startTime;
        long duration;
        boolean willContinue;

        StrokeDesc(Path p, long s, long d, boolean wc) {
            path = p;
            startTime = s;
            duration = d;
            willContinue = wc;
        }
    }

    @Override
    public void onServiceConnected() {
        super.onServiceConnected();
        isRunning = true;
        instance = this;
        Log.i(TAG, "accessibility service connected");
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event != null && event.getPackageName() != null) {
            activePackage = event.getPackageName().toString();
        }
    }

    @Override
    public void onInterrupt() {
        releaseAllFingers();
    }

    @Override
    public boolean onUnbind(Intent intent) {
        isRunning = false;
        instance = null;
        hideCuaStatusNow();
        releaseAllFingers();
        return super.onUnbind(intent);
    }

    @Override
    public void onDestroy() {
        isRunning = false;
        instance = null;
        hideCuaStatusNow();
        super.onDestroy();
    }

    /** 供只读 /status 汇总当前活动窗口节点数。 */
    public int nodeCount() {
        try {
            AccessibilityNodeInfo root = getRootInActiveWindow();
            return root == null ? 0 : countNodes(root);
        } catch (Throwable ignored) {
            return 0;
        }
    }

    /** 按已归一化的 base 路径分发（/status、/dump…；query 在 target 里，body 给 /gesture）。 */
    public String dispatch(String base, String target, String body) throws Exception {
        if ("/status".equals(base)) return handleStatus();
        if ("/dump".equals(base)) return handleDump();
        if ("/tap".equals(base)) return handleTap(target);
        if ("/input".equals(base)) return handleInput(target);
        if ("/back".equals(base)) return handleGlobalAction(GLOBAL_ACTION_BACK);
        if ("/home".equals(base)) return handleGlobalAction(GLOBAL_ACTION_HOME);
        if ("/scroll".equals(base)) return handleScroll(target);
        if ("/screenshot".equals(base)) return handleScreenshot(target);
        if ("/swipe".equals(base)) return handleSwipe(target);
        if ("/hold".equals(base)) return handleHold(target);
        if ("/touch".equals(base)) return handleTouch(target);
        if ("/touch-release".equals(base)) return handleTouchRelease();
        if ("/touch-status".equals(base)) return handleTouchStatus();
        if ("/gesture".equals(base)) return handleGesture(body);
        if ("/dump-display".equals(base)) return handleDumpDisplay(target);
        if ("/selfbuild-ping".equals(base)) {
            return "{\"ok\":true,\"build\":\"shell-v2-t070\",\"pid\":" + android.os.Process.myPid()
                    + ",\"uptimeMs\":" + android.os.SystemClock.elapsedRealtime() + "}";
        }
        return jsonError("未知路由: " + base);
    }

    private String jsonError(String msg) {
        try {
            JSONObject o = new JSONObject();
            o.put("ok", false);
            o.put("error", msg == null ? "未知错误" : msg);
            return o.toString();
        } catch (Throwable t) {
            return "{\"ok\":false,\"error\":\"json error\"}";
        }
    }

    private String queryParam(String path, String key) {
        if (path == null) return "";
        int q = path.indexOf('?');
        if (q < 0) return "";
        String query = path.substring(q + 1);
        for (String pair : query.split("&")) {
            int eq = pair.indexOf('=');
            if (eq > 0) {
                String k = pair.substring(0, eq);
                if (k.equals(key)) {
                    try {
                        return java.net.URLDecoder.decode(pair.substring(eq + 1), "UTF-8");
                    } catch (Exception ignored) {
                        return pair.substring(eq + 1);
                    }
                }
            }
        }
        return "";
    }

    private double parseDoubleSafe(String s, double def) {
        try {
            return Double.parseDouble(s);
        } catch (Throwable t) {
            return def;
        }
    }

    private long parseLongSafe(String s, long def) {
        if (s == null) return def;
        try {
            return Long.parseLong(s.trim());
        } catch (Throwable t) {
            return def;
        }
    }

    private int[] screenSize() {
        try {
            WindowManager wm = (WindowManager) getSystemService(WINDOW_SERVICE);
            DisplayMetrics dm = new DisplayMetrics();
            wm.getDefaultDisplay().getRealMetrics(dm);
            return new int[]{dm.widthPixels, dm.heightPixels};
        } catch (Throwable t) {
            try {
                DisplayMetrics dm = getResources().getDisplayMetrics();
                return new int[]{dm.widthPixels, dm.heightPixels};
            } catch (Throwable t2) {
                return new int[]{0, 0};
            }
        }
    }

    /** JSON 坐标解析：fx/fy（0~1 分数）优先，x/y（像素）兜底。 */
    private int resolveInt(JSONObject op, String fracKey, String pxKey, int screenLen, int def) {
        try {
            if (op.has(fracKey)) {
                double f = op.optDouble(fracKey, -1);
                if (f >= 0 && f <= 1) return (int) Math.round(f * screenLen);
            }
            if (op.has(pxKey)) return op.optInt(pxKey, -1);
        } catch (Throwable ignored) {
        }
        return def;
    }

    /** GET 查询参数坐标解析：fx/fy 优先，x/y 兜底。 */
    private int coordFromParams(String path, String pxKey, String fKey, int screenLen) {
        String p = queryParam(path, pxKey);
        String f = queryParam(path, fKey);
        if (!f.isEmpty()) {
            double d = parseDoubleSafe(f, -1);
            if (d >= 0 && d <= 1) return (int) Math.round(d * screenLen);
        }
        if (!p.isEmpty()) return (int) parseDoubleSafe(p, -1);
        return -1;
    }

    // ===================== 通用触摸手势引擎 =====================

    /** 把单个 op 的坐标（x/y 或 fx/fy）解析为 JSONObject，供合成单步手势用。 */
    private void putCoord(JSONObject op, String pxX, String pxY, String fX, String fY, int sx, int sy) {
        try {
            if (sx >= 0) op.put(pxX, sx);
            if (sy >= 0) op.put(pxY, sy);
        } catch (Throwable ignored) {
        }
    }

    /** 抬起全部按住中的手指（加锁入口，供服务生命周期调用）。 */
    private void releaseAllFingers() {
        synchronized (gestureLock) {
            releaseAllFingersUnlocked();
        }
    }

    /** 抬起全部按住中的手指（调用方必须已持有 gestureLock）。 */
    private void releaseAllFingersUnlocked() {
        boolean any = false;
        for (int f = 0; f < MAX_FINGERS; f++) {
            if (fingerDown[f]) {
                any = true;
                fingerDown[f] = false;
            }
        }
        if (!any) return;
        try {
            GestureDescription.Builder gb = new GestureDescription.Builder();
            for (int f = 0; f < MAX_FINGERS; f++) {
                if (fingerX[f] >= 0 && fingerY[f] >= 0) {
                    // 注意：上面已把 fingerDown 全部置 false，这里用坐标数组判断即可
                    Path p = new Path();
                    p.moveTo(fingerX[f], fingerY[f]);
                    gb.addStroke(new GestureDescription.StrokeDescription(p, 0, 80, false));
                }
            }
            dispatchGesture(gb.build(), null, null);
        } catch (Throwable t) {
            Log.w(TAG, "release all failed", t);
        }
    }

    /**
     * 执行一组手势笔（时间轴编排，全部同时注入）。op 结构：
     *   { "kind": "down"|"move"|"up"|"tap"|"swipe"|"hold"|"wait",
     *     "finger": 0..7,
     *     "x"/"y" 或 "fx"/"fy"（0~1 分数）,
     *     "x2"/"y2" 或 "fx2"/"fy2"（swipe 终点）,
     *     "durationMs": 笔时长（wait=等待毫秒；tap 默认 60；swipe 默认 300；
     *                    hold 默认 500；move 默认 100；up 默认 100） }
     * down 后未 up 的手指保持按住，可跨请求延续；下次请求自动带上延续笔。
     */

    private String executeGesture(JSONArray ops) {
        synchronized (gestureLock) {
            try {
                int[] size = screenSize();
                if (size[0] <= 0 || size[1] <= 0) return jsonError("无法获取屏幕尺寸");
                // 屏幕尺寸变化（旋转/分辨率切换）→ 旧手指坐标失效，全部复位
                if (screenW != 0 && (size[0] != screenW || size[1] != screenH)) {
                    releaseAllFingersUnlocked();
                }
                screenW = size[0];
                screenH = size[1];

                int n = ops == null ? 0 : ops.length();
                if (n == 0) return jsonError("手势列表为空");

                // ===== 第一遍：解析 + 校验 + 时间轴（此时不修改任何真实状态）=====
                // 虚拟手指状态：模拟本请求内 down/move/up 的演化，用于校验（真实状态不动）
                boolean[] virtualDown = new boolean[MAX_FINGERS];
                System.arraycopy(fingerDown, 0, virtualDown, 0, MAX_FINGERS);
                long now = System.currentTimeMillis();
                boolean[] expired = new boolean[MAX_FINGERS];
                for (int f = 0; f < MAX_FINGERS; f++) {
                    if (fingerDown[f] && now - fingerDownAt[f] > HOLD_TIMEOUT_MS) expired[f] = true;
                }
                String[] kinds = new String[n];
                int[] fings = new int[n];
                int[] xs = new int[n];
                int[] ys = new int[n];
                int[] x2s = new int[n];
                int[] y2s = new int[n];
                long[] starts = new long[n];
                long[] ends = new long[n];
                // 真实按住且被本请求接管的手指 → 其首个 op 开始时刻（补「保持到 op 开始」的延续笔）
                long[] firstOpStart = new long[MAX_FINGERS];
                for (int f = 0; f < MAX_FINGERS; f++) firstOpStart[f] = -1;
                long t = 0;
                for (int i = 0; i < n; i++) {
                    JSONObject op = ops.getJSONObject(i);
                    String kind = op.optString("kind", "");
                    int finger = op.has("finger") ? op.optInt("finger", -1) : -1;
                    int x = resolveInt(op, "fx", "x", screenW, -1);
                    int y = resolveInt(op, "fy", "y", screenH, -1);
                    int x2 = resolveInt(op, "fx2", "x2", screenW, -1);
                    int y2 = resolveInt(op, "fy2", "y2", screenH, -1);
                    long dur = op.optLong("durationMs", -1);
                    long seg;
                    boolean held = finger >= 0 && finger < MAX_FINGERS && virtualDown[finger];
                    if ("wait".equals(kind)) {
                        seg = Math.max(0, op.optLong("ms", 0));
                    } else if ("down".equals(kind)) {
                        seg = 40;
                        if (finger < 0 || finger >= MAX_FINGERS) return jsonError("down 的 finger 越界（0~7）");
                        if (x < 0 || y < 0) return jsonError("down 需要 x/y 或 fx/fy");
                        if (expired[finger]) return jsonError("down 的手指 " + finger + " 已超时自动抬起，请重新 down");
                        if (held && firstOpStart[finger] < 0) firstOpStart[finger] = t;
                        virtualDown[finger] = true;
                    } else if ("move".equals(kind)) {
                        seg = dur >= 0 ? dur : 100;
                        if (finger < 0 || finger >= MAX_FINGERS) return jsonError("move 的 finger 越界（0~7）");
                        if (!held) return jsonError("move 的手指 " + finger + " 未按住（先 down）");
                        if (expired[finger]) return jsonError("move 的手指 " + finger + " 已超时自动抬起，请重新 down");
                        if (x < 0 || y < 0) return jsonError("move 需要 x/y 或 fx/fy");
                        if (firstOpStart[finger] < 0) firstOpStart[finger] = t;
                    } else if ("up".equals(kind)) {
                        seg = dur >= 0 ? dur : 100;
                        if (finger < 0 || finger >= MAX_FINGERS) return jsonError("up 的 finger 越界（0~7）");
                        if (!held) return jsonError("up 的手指 " + finger + " 未按住（先 down）");
                        if (expired[finger]) return jsonError("up 的手指 " + finger + " 已超时自动抬起，请重新 down");
                        if (firstOpStart[finger] < 0) firstOpStart[finger] = t;
                        virtualDown[finger] = false;
                    } else if ("tap".equals(kind)) {
                        seg = dur >= 0 ? dur : 60;
                        if (x < 0 || y < 0) return jsonError("tap 需要 x/y 或 fx/fy");
                        if (held) {
                            if (expired[finger]) return jsonError("tap 的手指 " + finger + " 已超时自动抬起，请重新 down");
                            if (firstOpStart[finger] < 0) firstOpStart[finger] = t;
                            virtualDown[finger] = false;
                        }
                    } else if ("swipe".equals(kind)) {
                        seg = dur >= 0 ? dur : 300;
                        if (x < 0 || y < 0 || x2 < 0 || y2 < 0) {
                            return jsonError("swipe 需要起点(x/y 或 fx/fy)和终点(x2/y2 或 fx2/fy2)");
                        }
                        if (held) {
                            if (expired[finger]) return jsonError("swipe 的手指 " + finger + " 已超时自动抬起，请重新 down");
                            if (firstOpStart[finger] < 0) firstOpStart[finger] = t;
                            virtualDown[finger] = false;
                        }
                    } else if ("hold".equals(kind)) {
                        seg = dur >= 0 ? dur : 500;
                        if (x < 0 || y < 0) return jsonError("hold 需要 x/y 或 fx/fy");
                        if (held) {
                            if (expired[finger]) return jsonError("hold 的手指 " + finger + " 已超时自动抬起，请重新 down");
                            if (firstOpStart[finger] < 0) firstOpStart[finger] = t;
                            virtualDown[finger] = false;
                        }
                    } else {
                        return jsonError("未知手势 kind: " + kind);
                    }
                    kinds[i] = kind;
                    fings[i] = finger;
                    xs[i] = x;
                    ys[i] = y;
                    x2s[i] = x2;
                    y2s[i] = y2;
                    starts[i] = t;
                    ends[i] = t + seg;
                    t += seg;
                }
                long totalT = t;
                if (totalT <= 0) return jsonError("手势时间轴为空");
                if (totalT > MAX_GESTURE_TOTAL_MS) {
                    return jsonError("手势总时长超限（>" + (MAX_GESTURE_TOTAL_MS / 1000) + "s）；长按请用 down 保持，不要用长 wait");
                }

                // ===== 第二遍准备：生成笔（所有校验已通过，不会中途返回）=====
                GestureDescription.Builder gb = new GestureDescription.Builder();
                List<StrokeDesc> strokes = new ArrayList<StrokeDesc>();

                // 保持中的手指：
                //  - 未接管 → 全程延续笔（保持到手势结束）
                //  - 被接管 → 保持到其首个 op 开始（op 笔接同一指针，避免等待期被系统误抬起）
                //  - 已过期 → 原地抬起笔
                for (int f = 0; f < MAX_FINGERS; f++) {
                    if (!fingerDown[f]) continue;
                    if (expired[f]) {
                        Path p = new Path();
                        p.moveTo(fingerX[f], fingerY[f]);
                        strokes.add(new StrokeDesc(p, 0, 80, false));
                    } else if (firstOpStart[f] < 0) {
                        Path p = new Path();
                        p.moveTo(fingerX[f], fingerY[f]);
                        strokes.add(new StrokeDesc(p, 0, totalT, true));
                    } else if (firstOpStart[f] > 0) {
                        Path p = new Path();
                        p.moveTo(fingerX[f], fingerY[f]);
                        strokes.add(new StrokeDesc(p, 0, firstOpStart[f], true));
                    }
                    // firstOpStart==0：op 笔从 0 开始，无需保持笔
                }

                // 第二遍：逐 op 生成笔（cur 为手指当前坐标；所有校验已通过，不会中途返回）
                float[] curX = new float[MAX_FINGERS];
                float[] curY = new float[MAX_FINGERS];
                System.arraycopy(fingerX, 0, curX, 0, MAX_FINGERS);
                System.arraycopy(fingerY, 0, curY, 0, MAX_FINGERS);

                for (int i = 0; i < n; i++) {
                    String kind = kinds[i];
                    int finger = fings[i];
                    int x = xs[i];
                    int y = ys[i];
                    int x2 = x2s[i];
                    int y2 = y2s[i];
                    long start = starts[i];
                    long end = ends[i];
                    long seg = end - start;
                    boolean held = finger >= 0 && finger < MAX_FINGERS && fingerDown[finger];

                    if ("wait".equals(kind)) {
                        // 无笔，仅占时间轴
                    } else if ("down".equals(kind)) {
                        if (held) {
                            // 已按住 → 视为滑到新位置并继续保持
                            Path path = new Path();
                            path.moveTo(curX[finger], curY[finger]);
                            path.lineTo(x, y);
                            strokes.add(new StrokeDesc(path, start, seg, true));
                        } else {
                            Path path = new Path();
                            path.moveTo(x, y);
                            strokes.add(new StrokeDesc(path, start, totalT - start, true));
                            fingerDownAt[finger] = now;
                        }
                        fingerDown[finger] = true;
                        fingerX[finger] = x;
                        fingerY[finger] = y;
                        curX[finger] = x;
                        curY[finger] = y;
                    } else if ("move".equals(kind)) {
                        Path path = new Path();
                        path.moveTo(curX[finger], curY[finger]);
                        path.lineTo(x, y);
                        strokes.add(new StrokeDesc(path, start, seg, true));
                        fingerX[finger] = x;
                        fingerY[finger] = y;
                        curX[finger] = x;
                        curY[finger] = y;
                    } else if ("up".equals(kind)) {
                        Path path = new Path();
                        path.moveTo(curX[finger], curY[finger]);
                        if (x >= 0 && y >= 0) {
                            path.lineTo(x, y); // 先滑到目标位置再抬起
                            fingerX[finger] = x;
                            fingerY[finger] = y;
                        }
                        strokes.add(new StrokeDesc(path, start, seg, false));
                        fingerDown[finger] = false;
                    } else if ("tap".equals(kind)) {
                        if (held) {
                            // 已按住的手指 tap → 滑到目标并抬起
                            Path path = new Path();
                            path.moveTo(curX[finger], curY[finger]);
                            path.lineTo(x, y);
                            strokes.add(new StrokeDesc(path, start, seg, false));
                            fingerDown[finger] = false;
                            fingerX[finger] = x;
                            fingerY[finger] = y;
                        } else {
                            // 新手指点按（按下即抬起）
                            Path path = new Path();
                            path.moveTo(x, y);
                            strokes.add(new StrokeDesc(path, start, seg, false));
                        }
                    } else if ("swipe".equals(kind)) {
                        if (held) {
                            // 已按住的手指 swipe → 从当前位置滑到终点并抬起
                            Path path = new Path();
                            path.moveTo(curX[finger], curY[finger]);
                            path.lineTo(x2, y2);
                            strokes.add(new StrokeDesc(path, start, seg, false));
                            fingerDown[finger] = false;
                            fingerX[finger] = x2;
                            fingerY[finger] = y2;
                        } else {
                            Path path = new Path();
                            path.moveTo(x, y);
                            path.lineTo(x2, y2);
                            strokes.add(new StrokeDesc(path, start, seg, false));
                        }
                    } else if ("hold".equals(kind)) {
                        if (held) {
                            // 已按住的手指 hold → 滑到目标位置按住到结束再抬起
                            Path path = new Path();
                            path.moveTo(curX[finger], curY[finger]);
                            path.lineTo(x, y);
                            strokes.add(new StrokeDesc(path, start, seg, false));
                            fingerDown[finger] = false;
                            fingerX[finger] = x;
                            fingerY[finger] = y;
                        } else {
                            // 新手指：按下 → 保持 duration → 抬起
                            Path path = new Path();
                            path.moveTo(x, y);
                            strokes.add(new StrokeDesc(path, start, seg, false));
                        }
                    }
                }

                if (strokes.isEmpty()) return jsonError("手势没有可执行的笔");
                // 注：getMaxStrokeCount() 是 @hide API，public android.jar 没有；固定 8 指远低于设备上限（通常 ≥10）
                if (strokes.size() > MAX_FINGERS + 2) {
                    releaseAllFingersUnlocked();
                    return jsonError("笔画数超限（单次最多 " + (MAX_FINGERS + 2) + " 笔）");
                }
                for (StrokeDesc sd : strokes) {
                    gb.addStroke(new GestureDescription.StrokeDescription(sd.path, sd.startTime, sd.duration, sd.willContinue));
                }
                final GestureDescription gesture = gb.build();

                final CountDownLatch latch = new CountDownLatch(1);
                final boolean[] success = {false};
                dispatchGesture(gesture, new GestureResultCallback() {
                    @Override
                    public void onCompleted(GestureDescription g) {
                        success[0] = true;
                        latch.countDown();
                    }

                    @Override
                    public void onCancelled(GestureDescription g) {
                        latch.countDown();
                    }
                }, null);
                boolean done = latch.await(totalT + 5000, TimeUnit.MILLISECONDS);
                if (!done) {
                    releaseAllFingersUnlocked();
                    return jsonError("手势执行超时，已复位所有手指");
                }
                if (!success[0]) {
                    releaseAllFingersUnlocked();
                    return jsonError("手势被系统取消（可能被新手势或手动触摸打断），已复位所有手指");
                }

                // 返回当前按住的手指
                JSONArray held = new JSONArray();
                for (int f = 0; f < MAX_FINGERS; f++) {
                    if (fingerDown[f]) {
                        JSONObject h = new JSONObject();
                        h.put("finger", f);
                        h.put("x", (int) fingerX[f]);
                        h.put("y", (int) fingerY[f]);
                        h.put("fx", fingerX[f] / screenW);
                        h.put("fy", fingerY[f] / screenH);
                        held.put(h);
                    }
                }
                JSONObject o = new JSONObject();
                o.put("ok", true);
                o.put("durationMs", totalT);
                o.put("held", held);
                return o.toString();
            } catch (Throwable t) {
                releaseAllFingersUnlocked();
                return jsonError("gesture error: " + t.getMessage());
            }
        }
    }

    /** /gesture：POST JSON 数组（或 {"strokes": [...]}），执行一组手势笔。 */
    private String handleGesture(String body) {
        try {
            if (body == null || body.trim().isEmpty()) return jsonError("gesture 需要 POST JSON body");
            String s = body.trim();
            JSONArray ops;
            if (s.startsWith("[")) {
                ops = new JSONArray(s);
            } else {
                JSONObject o = new JSONObject(s);
                ops = o.optJSONArray("strokes");
                if (ops == null) return jsonError("gesture body 需要是数组或 {\"strokes\":[...]}");
            }
            return executeGesture(ops);
        } catch (Throwable t) {
            return jsonError("gesture 参数解析失败: " + t.getMessage());
        }
    }


    private String handleTouch(String path) {
        try {
            String action = queryParam(path, "action");
            String fStr = queryParam(path, "finger");
            if (action.isEmpty()) return jsonError("touch 需要 action=down|move|up|release");
            if (fStr.isEmpty()) return jsonError("touch 需要 finger=0~7");
            int finger = (int) parseDoubleSafe(fStr, -1);
            if (finger < 0 || finger >= MAX_FINGERS) return jsonError("finger 越界（0~7）");
            JSONObject op = new JSONObject();
            op.put("kind", "release".equals(action) ? "up" : action);
            op.put("finger", finger);
            if (!"up".equals(action) && !"release".equals(action)) {
                int x = coordFromParams(path, "x", "fx", screenW == 0 ? screenSize()[0] : screenW);
                int y = coordFromParams(path, "y", "fy", screenH == 0 ? screenSize()[1] : screenH);
                if (x < 0 || y < 0) return jsonError("touch 需要 x/y 或 fx/fy");
                op.put("x", x);
                op.put("y", y);
            }
            JSONArray ops = new JSONArray();
            ops.put(op);
            return executeGesture(ops);
        } catch (Throwable t) {
            return jsonError("touch error: " + t.getMessage());
        }
    }

    /** /touch-release：抬起全部按住的手指。 */
    private String handleTouchRelease() {
        synchronized (gestureLock) {
            try {
                releaseAllFingersUnlocked();
                JSONObject o = new JSONObject();
                o.put("ok", true);
                o.put("held", new JSONArray());
                return o.toString();
            } catch (Throwable t) {
                return jsonError("touch-release error: " + t.getMessage());
            }
        }
    }

    /** /touch-status：查询当前按住的手指。 */
    private String handleTouchStatus() {
        try {
            int[] size = screenSize();
            JSONObject o = new JSONObject();
            o.put("ok", true);
            o.put("screenW", size[0]);
            o.put("screenH", size[1]);
            o.put("maxFingers", MAX_FINGERS);
            o.put("holdTimeoutMs", HOLD_TIMEOUT_MS);
            JSONArray held = new JSONArray();
            long now = System.currentTimeMillis();
            for (int f = 0; f < MAX_FINGERS; f++) {
                if (fingerDown[f]) {
                    JSONObject h = new JSONObject();
                    h.put("finger", f);
                    h.put("x", (int) fingerX[f]);
                    h.put("y", (int) fingerY[f]);
                    h.put("fx", screenW > 0 ? fingerX[f] / screenW : 0);
                    h.put("fy", screenH > 0 ? fingerY[f] / screenH : 0);
                    h.put("elapsedMs", now - fingerDownAt[f]);
                    held.put(h);
                }
            }
            o.put("held", held);
            return o.toString();
        } catch (Throwable t) {
            return jsonError("touch-status error: " + t.getMessage());
        }
    }

    /** /swipe：x1/y1→x2/y2（或 fx1/fy1→fx2/fy2），duration 毫秒。 */
    private String handleSwipe(String path) {
        try {
            int[] size = screenSize();
            if (screenW == 0) {
                screenW = size[0];
                screenH = size[1];
            }
            int x1 = coordFromParams(path, "x1", "fx1", screenW);
            int y1 = coordFromParams(path, "y1", "fy1", screenH);
            int x2 = coordFromParams(path, "x2", "fx2", screenW);
            int y2 = coordFromParams(path, "y2", "fy2", screenH);
            if (x1 < 0 || y1 < 0 || x2 < 0 || y2 < 0) {
                return jsonError("swipe 需要起点(x1/y1 或 fx1/fy1)和终点(x2/y2 或 fx2/fy2)");
            }
            // 起点压在指示条上时让开：否则滑动从条上起手，落不到目标 App。
            long dur = (long) parseDoubleSafe(queryParam(path, "duration"), 300);
            JSONObject op = new JSONObject();
            op.put("kind", "swipe");
            op.put("x", x1);
            op.put("y", y1);
            op.put("x2", x2);
            op.put("y2", y2);
            op.put("durationMs", dur);
            if (!queryParam(path, "finger").isEmpty()) {
                op.put("finger", (int) parseDoubleSafe(queryParam(path, "finger"), 0));
            }
            JSONArray ops = new JSONArray();
            ops.put(op);
            return executeGesture(ops);
        } catch (Throwable t) {
            return jsonError("swipe error: " + t.getMessage());
        }
    }

    /** /hold：x/y（或 fx/fy）按住 duration 毫秒后自动抬起。 */
    private String handleHold(String path) {
        try {
            int[] size = screenSize();
            if (screenW == 0) {
                screenW = size[0];
                screenH = size[1];
            }
            int x = coordFromParams(path, "x", "fx", screenW);
            int y = coordFromParams(path, "y", "fy", screenH);
            if (x < 0 || y < 0) return jsonError("hold 需要 x/y 或 fx/fy");
            long dur = (long) parseDoubleSafe(queryParam(path, "duration"), 500);
            JSONObject op = new JSONObject();
            op.put("kind", "hold");
            op.put("x", x);
            op.put("y", y);
            op.put("durationMs", dur);
            if (!queryParam(path, "finger").isEmpty()) {
                op.put("finger", (int) parseDoubleSafe(queryParam(path, "finger"), 0));
            }
            JSONArray ops = new JSONArray();
            ops.put(op);
            return executeGesture(ops);
        } catch (Throwable t) {
            return jsonError("hold error: " + t.getMessage());
        }
    }

    // ===================== 原有路由（保留 + 增强） =====================


    private String handleStatus() {
        try {
            JSONObject o = new JSONObject();
            o.put("ok", true);
            o.put("running", isRunning);
            o.put("package", activePackage);
            AccessibilityNodeInfo root = getRootInActiveWindow();
            o.put("nodeCount", root == null ? 0 : countNodes(root));
            o.put("apiLevel", Build.VERSION.SDK_INT);
            o.put("canScreenshot", Build.VERSION.SDK_INT >= 30);
            return o.toString();
        } catch (Throwable t) {
            return jsonError("status error: " + t.getMessage());
        }
    }

    private int countNodes(AccessibilityNodeInfo root) {
        final int[] count = {0};
        walk(root, new NodeVisitor() {
            @Override
            public void visit(AccessibilityNodeInfo node, int depth) {
                count[0]++;
            }
        }, 0);
        return count[0];
    }

    private interface NodeVisitor {
        void visit(AccessibilityNodeInfo node, int depth);
    }

    private void walk(AccessibilityNodeInfo node, NodeVisitor visitor, int depth) {
        if (node == null || depth > MAX_DEPTH) return;
        visitor.visit(node, depth);
        for (int i = 0; i < node.getChildCount(); i++) {
            try {
                AccessibilityNodeInfo child = node.getChild(i);
                if (child != null) {
                    walk(child, visitor, depth + 1);
                    child.recycle();
                }
            } catch (Throwable ignored) {
            }
        }
    }

    /** 读取屏幕节点树，转 JSON（过滤：只保留有文本/描述/可点击/可输入/可滚动节点）。 */
    private String handleDump() {
        try {
            final AccessibilityNodeInfo root = getRootInActiveWindow();
            JSONObject o = new JSONObject();
            o.put("ok", true);
            if (root == null) {
                o.put("package", activePackage);
                o.put("count", 0);
                o.put("truncated", false);
                o.put("nodes", new JSONArray());
                o.put("note", "当前没有可读取的活动窗口（可能处于锁屏或安全页面）");
                return o.toString();
            }
            final JSONArray nodes = new JSONArray();
            final int[] emitted = {0};
            final boolean[] truncated = {false};
            walk(root, new NodeVisitor() {
                @Override
                public void visit(AccessibilityNodeInfo node, int depth) {
                    if (emitted[0] >= MAX_NODES) {
                        truncated[0] = true;
                        return;
                    }
                    if (node == null) return;
                    try {
                        CharSequence textCs = node.getText();
                        CharSequence descCs = node.getContentDescription();
                        String text = textCs == null ? "" : textCs.toString().trim();
                        String desc = descCs == null ? "" : descCs.toString().trim();
                        boolean clickable = node.isClickable();
                        boolean input = node.isEditable() || "android.widget.EditText".equals(node.getClassName() != null ? node.getClassName().toString() : "");
                        boolean scrollable = node.isScrollable();
                        if (text.isEmpty() && desc.isEmpty() && !clickable && !input && !scrollable) return;
                        Rect bounds = new Rect();
                        node.getBoundsInScreen(bounds);
                        if (bounds.width() <= 0 || bounds.height() <= 0) return;
                        if (text.length() > MAX_TEXT_LEN) text = text.substring(0, MAX_TEXT_LEN) + "…";
                        if (desc.length() > MAX_TEXT_LEN) desc = desc.substring(0, MAX_TEXT_LEN) + "…";
                        JSONObject n = new JSONObject();
                        n.put("text", text);
                        n.put("desc", desc);
                        n.put("cls", node.getClassName() == null ? "" : node.getClassName().toString());
                        n.put("x", bounds.left);
                        n.put("y", bounds.top);
                        n.put("w", bounds.width());
                        n.put("h", bounds.height());
                        n.put("clickable", clickable);
                        n.put("input", input);
                        n.put("checked", node.isChecked());
                        n.put("selected", node.isSelected());
                        n.put("scrollable", scrollable);
                        n.put("depth", depth);
                        nodes.put(n);
                        emitted[0]++;
                    } catch (Throwable ignored) {
                    }
                }
            }, 0);
            o.put("package", root.getPackageName() == null ? "" : root.getPackageName().toString());
            o.put("count", emitted[0]);
            o.put("truncated", truncated[0]);
            o.put("nodes", nodes);
            // v1.7.3：无节点界面（Unity 游戏/自绘 UI）引导 AI 改用截图 + 分数坐标
            if (emitted[0] == 0) {
                o.put("hint", "当前界面没有可读控件（常见于 Unity/游戏/自绘界面）。请改用 android_see 截屏看图，" +
                        "并优先用分数坐标（fx/fy，0~1）点击/滑动——截图会被模型查看器缩放，绝对像素坐标会点偏。");
            }
            return o.toString();
        } catch (Throwable t) {
            return jsonError("dump error: " + t.getMessage());
        }
    }


    private AccessibilityNodeInfo closestClickable(AccessibilityNodeInfo node) {
        Rect nb = new Rect();
        try { node.getBoundsInScreen(nb); } catch (Throwable t) { return null; }
        long nArea = (long) Math.max(1, nb.width()) * Math.max(1, nb.height());
        AccessibilityNodeInfo cur = node;
        for (int i = 0; i < 12 && cur != null; i++) {
            try {
                if (cur.isClickable() && cur.isEnabled()) {
                    if (i == 0) return cur;
                    // 面积护栏：祖先比自己大太多（WebView / 整页容器）时不能当目标，否则 ACTION_CLICK
                    // 会打在该容器中心（点错位置）；这种情况宁可返回 null 走手势。
                    Rect cb = new Rect();
                    cur.getBoundsInScreen(cb);
                    long cArea = (long) Math.max(1, cb.width()) * Math.max(1, cb.height());
                    if (cArea <= nArea * 6) return cur;
                    return null;
                }
                cur = cur.getParent();
            } catch (Throwable t) {
                return null;
            }
        }
        return null;
    }

    /**
     * 指定 display 的窗口根节点列表。display &lt; 0 时退回主屏（getRootInActiveWindow）。
     *
     * 虚拟屏上的窗口不在 active window 里，必须按 displayId 从 getWindowsOnAllDisplays() 取，
     * 否则查找/点击/输入全都只作用在主屏 —— 这是虚拟屏只能靠 input 注入的根因。
     */
    private List<AccessibilityNodeInfo> rootsForDisplay(int displayId) {
        List<AccessibilityNodeInfo> roots = new ArrayList<>();
        if (displayId < 0 || Build.VERSION.SDK_INT < 30) {
            AccessibilityNodeInfo r = getRootInActiveWindow();
            if (r != null) roots.add(r);
            return roots;
        }
        SparseArray<List<AccessibilityWindowInfo>> all = getWindowsOnAllDisplays();
        List<AccessibilityWindowInfo> ws = all == null ? null : all.get(displayId);
        if (ws == null) return roots;
        for (int i = 0; i < ws.size(); i++) {
            AccessibilityWindowInfo w = ws.get(i);
            if (w == null) continue;
            try {
                AccessibilityNodeInfo r = w.getRoot();
                if (r != null) roots.add(r);
            } catch (Throwable ignored) {}
        }
        return roots;
    }

    /**
     * 读取指定 display 的窗口节点树（旧壳 v1.40 行为，原样移植）。
     *
     * 虚拟屏（display != 0）上的 App 窗口不算 active window，getRootInActiveWindow() 永远
     * 只返回主屏那个；getWindowsOnAllDisplays()（API 30+）按 displayId 取窗口，前提是服务
     * 开了 flagRetrieveInteractiveWindows（accessibility_config 已开）。
     *
     * 路由：/dump-display              → 只列有哪些 display、各有几个窗口
     *       /dump-display?display=N    → dump 该 display 上所有窗口的节点（带屏幕坐标）
     */
    private String handleDumpDisplay(String path) {
        try {
            if (Build.VERSION.SDK_INT < 30) {
                return jsonError("getWindowsOnAllDisplays 需要 Android 11+（当前 API " + Build.VERSION.SDK_INT + "）");
            }
            final int want = DumpDisplayQuery.displayFilter(queryParam(path, "display"));
            final SparseArray<List<AccessibilityWindowInfo>> all = getWindowsOnAllDisplays();
            JSONObject o = new JSONObject();
            o.put("ok", true);
            JSONArray displays = new JSONArray();
            if (all != null) {
                for (int i = 0; i < all.size(); i++) {
                    int did = all.keyAt(i);
                    List<AccessibilityWindowInfo> ws = all.valueAt(i);
                    if (want >= 0 && did != want) continue;
                    JSONObject d = new JSONObject();
                    d.put("display", did);
                    d.put("windowCount", ws == null ? 0 : ws.size());
                    displays.put(d);
                }
            }
            o.put("displays", displays);
            if (want < 0) {
                o.put("note", "未指定 display；带 ?display=N 可读该屏幕的节点");
                return o.toString();
            }
            List<AccessibilityWindowInfo> windows = all == null ? null : all.get(want);
            if (windows == null) windows = new ArrayList<AccessibilityWindowInfo>();
            final JSONArray nodes = new JSONArray();
            final JSONArray winMeta = new JSONArray();
            final int[] emitted = {0};
            final boolean[] truncated = {false};
            String pkg = "";
            for (int wi = 0; wi < windows.size(); wi++) {
                AccessibilityWindowInfo w = windows.get(wi);
                if (w == null) continue;
                AccessibilityNodeInfo root = null;
                try { root = w.getRoot(); } catch (Throwable ignored) {}
                JSONObject m = new JSONObject();
                m.put("index", wi);
                m.put("type", w.getType());
                m.put("layer", w.getLayer());
                m.put("active", w.isActive());
                m.put("focused", w.isFocused());
                m.put("hasRoot", root != null);
                if (root != null) {
                    CharSequence p = root.getPackageName();
                    if (p != null) {
                        m.put("package", p.toString());
                        if (pkg.isEmpty()) pkg = p.toString();
                    }
                }
                winMeta.put(m);
                if (root == null) continue;
                final int winIndex = wi;
                walk(root, new NodeVisitor() {
                    @Override
                    public void visit(AccessibilityNodeInfo node, int depth) {
                        if (emitted[0] >= MAX_NODES) { truncated[0] = true; return; }
                        if (node == null) return;
                        try {
                            CharSequence textCs = node.getText();
                            CharSequence descCs = node.getContentDescription();
                            String text = textCs == null ? "" : textCs.toString().trim();
                            String desc = descCs == null ? "" : descCs.toString().trim();
                            boolean clickable = node.isClickable();
                            String cls = node.getClassName() == null ? "" : node.getClassName().toString();
                            boolean input = node.isEditable() || "android.widget.EditText".equals(cls);
                            boolean scrollable = node.isScrollable();
                            if (text.isEmpty() && desc.isEmpty() && !clickable && !input && !scrollable) return;
                            Rect bounds = new Rect();
                            node.getBoundsInScreen(bounds);
                            if (bounds.width() <= 0 || bounds.height() <= 0) return;
                            if (text.length() > MAX_TEXT_LEN) text = text.substring(0, MAX_TEXT_LEN) + "…";
                            if (desc.length() > MAX_TEXT_LEN) desc = desc.substring(0, MAX_TEXT_LEN) + "…";
                            JSONObject n = new JSONObject();
                            n.put("text", text);
                            n.put("desc", desc);
                            n.put("cls", cls);
                            n.put("x", bounds.left);
                            n.put("y", bounds.top);
                            n.put("w", bounds.width());
                            n.put("h", bounds.height());
                            n.put("clickable", clickable);
                            n.put("input", input);
                            n.put("checked", node.isChecked());
                            n.put("selected", node.isSelected());
                            n.put("scrollable", scrollable);
                            n.put("win", winIndex);
                            n.put("depth", depth);
                            nodes.put(n);
                            emitted[0]++;
                        } catch (Throwable ignored) {}
                    }
                }, 0);
            }
            o.put("display", want);
            o.put("package", pkg);
            o.put("windows", winMeta);
            o.put("count", emitted[0]);
            o.put("truncated", truncated[0]);
            o.put("nodes", nodes);
            if (emitted[0] == 0) {
                o.put("hint", "该屏幕没有可读控件（WebView 未暴露 a11y / 自绘界面 / 窗口未就绪），可改用截图。");
            }
            return o.toString();
        } catch (Throwable t) {
            return jsonError("dump-display error: " + t.getMessage());
        }
    }

    /** 解析 display 参数：缺省 -1 表示主屏；其它值表示指定 display（虚拟屏用）。 */
    private int displayParam(String path) {
        return DumpDisplayQuery.displayFilter(queryParam(path, "display"));
    }

    private AccessibilityNodeInfo findNodeByText(String needle, int display) {
        if (needle == null || needle.isEmpty()) return null;
        final String target = needle.trim().toLowerCase();
        final List<AccessibilityNodeInfo> roots = rootsForDisplay(display);
        if (roots.isEmpty()) return null;
        final AccessibilityNodeInfo[] best = {null};
        final int[] bestRank = {-1};   // 4=精确且可点击 3=包含且可点击 2=精确 1=包含
        NodeVisitor visitor = new NodeVisitor() {
            @Override
            public void visit(AccessibilityNodeInfo node, int depth) {
                if (node == null || bestRank[0] == 4) return;
                CharSequence textCs = node.getText();
                CharSequence descCs = node.getContentDescription();
                String text = textCs == null ? "" : textCs.toString().trim().toLowerCase();
                String desc = descCs == null ? "" : descCs.toString().trim().toLowerCase();
                boolean exact = text.equals(target) || desc.equals(target);
                boolean partial = !exact && ((!text.isEmpty() && text.contains(target))
                        || (!desc.isEmpty() && desc.contains(target)));
                if (!exact && !partial) return;
                AccessibilityNodeInfo clickable = closestClickable(node);
                int rank = exact ? (clickable != null ? 4 : 2) : (clickable != null ? 3 : 1);
                if (clickable != null) {
                    if (rank > bestRank[0]) { bestRank[0] = rank; best[0] = clickable; }
                } else if (best[0] == null && rank > bestRank[0]) {
                    bestRank[0] = rank;
                    best[0] = node;
                }
            }
        };
        for (int i = 0; i < roots.size(); i++) {
            if (bestRank[0] == 4) break;
            walk(roots.get(i), visitor, 0);
        }
        return best[0];
    }

    /** 包含该坐标的**最深可点击节点**（无则退回最深节点）。 */
    private AccessibilityNodeInfo findNodeByPoint(final int x, final int y, int display) {
        final List<AccessibilityNodeInfo> roots = rootsForDisplay(display);
        if (roots.isEmpty()) return null;
        final AccessibilityNodeInfo[] best = {null};
        final int[] bestDepth = {-1};
        NodeVisitor visitor = new NodeVisitor() {
            @Override
            public void visit(AccessibilityNodeInfo node, int depth) {
                if (node == null) return;
                Rect bounds = new Rect();
                try { node.getBoundsInScreen(bounds); } catch (Throwable t) { return; }
                if (!bounds.contains(x, y)) return;
                AccessibilityNodeInfo clickable = closestClickable(node);
                if (clickable == null) {
                    if (best[0] == null && depth > bestDepth[0]) { bestDepth[0] = depth; best[0] = node; }
                    return;
                }
                if (depth >= bestDepth[0]) { bestDepth[0] = depth; best[0] = clickable; }
            }
        };
        for (int i = 0; i < roots.size(); i++) {
            walk(roots.get(i), visitor, 0);
        }
        return best[0];
    }

    /** /tap：text/desc 按文本查找点击；x/y 或 fx/fy 按坐标点击（优先节点 ACTION_CLICK，失败手势）。 */
    private String handleTap(String path) {
        try {
            String text = queryParam(path, "text");
            String desc = queryParam(path, "desc");
            String xStr = queryParam(path, "x");
            String yStr = queryParam(path, "y");
            int[] size = screenSize();
            if (screenW == 0) {
                screenW = size[0];
                screenH = size[1];
            }
            int tapX = coordFromParams(path, "x", "fx", screenW);
            int tapY = coordFromParams(path, "y", "fy", screenH);
            final int display = displayParam(path);
            JSONObject o = new JSONObject();
            o.put("ok", true);
            if (display >= 0) o.put("display", display);

            AccessibilityNodeInfo target = null;
            String method = "";
            if (!text.isEmpty() || !desc.isEmpty()) {
                target = findNodeByText(!text.isEmpty() ? text : desc, display);
                method = "node-text";
            } else if (tapX >= 0 && tapY >= 0) {
                target = findNodeByPoint(tapX, tapY, display);
                method = "node-coord";
            } else {
                return jsonError("tap 需要 text/desc 或 x/y（或 fx/fy）参数");
            }

            if (target != null && target.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                o.put("found", true);
                o.put("method", method);
                target.recycle();
                return o.toString();
            }
            if (tapX >= 0 && tapY >= 0) {
                // 落点正好压在指示条上：先把条切成不可触摸，否则点到的是条而不是下面的 App。
                boolean gestureOk = gestureTap(tapX, tapY);
                o.put("found", gestureOk);
                o.put("method", gestureOk ? "gesture" : "none");
                return o.toString();
            }
            o.put("found", false);
            o.put("error", "未找到可点击的目标元素（text/desc 未匹配，或元素不可点击）");
            return o.toString();
        } catch (Throwable t) {
            return jsonError("tap error: " + t.getMessage());
        }
    }

    private boolean gestureTap(final int x, final int y) {
        if (Build.VERSION.SDK_INT < 24) return false;
        try {
            Path path = new Path();
            path.moveTo(x, y);
            GestureDescription.StrokeDescription stroke =
                    new GestureDescription.StrokeDescription(path, 0, 60);
            GestureDescription gesture = new GestureDescription.Builder()
                    .addStroke(stroke)
                    .build();
            return dispatchGesture(gesture, null, null);
        } catch (Throwable t) {
            Log.w(TAG, "gesture tap failed", t);
            return false;
        }
    }

    /** /input：text= 输入到当前聚焦输入框。mode=set（默认，ACTION_SET_TEXT）或 mode=paste（剪贴板粘贴，
     * 适合 WebView/contenteditable 输入框——setText 只改无障碍节点、不触发前端 input 事件，界面不刷新）。 */
    private String handleInput(String path) {
        try {
            String text = queryParam(path, "text");
            String mode = queryParam(path, "mode");
            JSONObject o = new JSONObject();
            o.put("ok", true);
            final int display = displayParam(path);
            o.put("display", display);
            List<AccessibilityNodeInfo> roots = rootsForDisplay(display);
            if (roots.isEmpty()) return jsonError("当前没有活动窗口（display=" + display + "）");
            AccessibilityNodeInfo target = null;
            for (int i = 0; i < roots.size(); i++) {
                target = roots.get(i).findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
                if (target != null) break;
            }
            if (target == null) {
                for (int i = 0; i < roots.size() && target == null; i++) {
                    final AccessibilityNodeInfo[] editable = {null};
                    walk(roots.get(i), new NodeVisitor() {
                        @Override
                        public void visit(AccessibilityNodeInfo node, int depth) {
                            if (editable[0] != null) return;
                            if (node != null && (node.isEditable() || node.isFocusable())) editable[0] = node;
                        }
                    }, 0);
                    target = editable[0];
                }
            }
            if (target == null) return jsonError("未找到可输入的文本框（display=" + display + "）");
            boolean ok;
            if (!target.isFocused()) {
                target.performAction(AccessibilityNodeInfo.ACTION_FOCUS);
            }
            if ("paste".equals(mode)) {
                // WebView/contenteditable：setText 不触发前端 input 事件 → 用剪贴板粘贴
                android.content.ClipboardManager cm =
                        (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                cm.setPrimaryClip(android.content.ClipData.newPlainText("dsh-input", text));
                ok = target.performAction(AccessibilityNodeInfo.ACTION_PASTE);
                o.put("method", "paste");
            } else {
                android.os.Bundle args = new android.os.Bundle();
                args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text);
                ok = target.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
                o.put("method", "set");
            }
            o.put("focused", target.isFocused());
            o.put("error", ok ? "" : ("输入失败（" + ("paste".equals(mode) ? "粘贴未执行" : "setText 未执行") + "）"));
            return o.toString();
        } catch (Throwable t) {
            return jsonError("input error: " + t.getMessage());
        }
    }

    /** /scroll：direction=up/down/left/right（优先节点滚动）。 */
    private String handleScroll(String path) {
        try {
            String direction = queryParam(path, "direction");
            JSONObject o = new JSONObject();
            o.put("ok", true);
            o.put("direction", direction);
            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root == null) return jsonError("当前没有活动窗口");
            final int[] action = {AccessibilityNodeInfo.ACTION_SCROLL_FORWARD};
            if ("up".equals(direction)) action[0] = AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD;
            else if ("down".equals(direction)) action[0] = AccessibilityNodeInfo.ACTION_SCROLL_FORWARD;
            else if ("left".equals(direction)) action[0] = AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD;
            else if ("right".equals(direction)) action[0] = AccessibilityNodeInfo.ACTION_SCROLL_FORWARD;
            else return jsonError("direction 需要 up/down/left/right");
            final AccessibilityNodeInfo[] scroller = {null};
            walk(root, new NodeVisitor() {
                @Override
                public void visit(AccessibilityNodeInfo node, int depth) {
                    if (scroller[0] != null) return;
                    if (node != null && node.isScrollable()) scroller[0] = node;
                }
            }, 0);
            if (scroller[0] != null && scroller[0].performAction(action[0])) {
                o.put("method", "node");
                return o.toString();
            }
            o.put("method", "none");
            o.put("error", "未找到可滚动的区域");
            return o.toString();
        } catch (Throwable t) {
            return jsonError("scroll error: " + t.getMessage());
        }
    }

    private String handleGlobalAction(int action) {
        try {
            JSONObject o = new JSONObject();
            o.put("ok", performGlobalAction(action));
            return o.toString();
        } catch (Throwable t) {
            return jsonError("global action error: " + t.getMessage());
        }
    }


    private File screenshotDir() {
        try {
            File ext = android.os.Environment.getExternalStorageDirectory();
            if (ext != null) {
                String p = getPackageName();
                String root = p.contains("beta") ? "DeepSeekHarnessLite"
                        : p.contains("compat") ? "DeepSeekHarnessCompat"
                        : "DeepSeekHarness";
                File d = new File(new File(ext, root), "screenshots");
                if (d.exists() || d.mkdirs()) return d;
            }
        } catch (Throwable ignored) {}
        File fallback = new File(getFilesDir(), "screenshots");
        if (!fallback.exists()) fallback.mkdirs();
        return fallback;
    }

    /** /screenshot：Android 11+ 无障碍截图，存 PNG 到外部共享目录 <sdcard>/<pkgRoot>/screenshots/，返回路径。
     *  grid=4/8 叠加网格线（帮模型按行列定位）；返回屏幕/图片尺寸与换算系数。 */
    private String handleScreenshot(String path) {
        if (Build.VERSION.SDK_INT < 30) {
            return jsonError("截图需要 Android 11+（当前 API " + Build.VERSION.SDK_INT + "）；低版本请用 /dump 读屏幕文本");
        }
        final String gridStr = queryParam(path, "grid");
        final int grid = "8".equals(gridStr) ? 8 : ("4".equals(gridStr) || "true".equals(gridStr) ? 4 : 0);
        // 虚拟屏支持（v1.8）：?display=N 截指定显示（overlay 虚拟屏等）；缺省截主屏
        final String displayStr = queryParam(path, "display");
        int displayId = Display.DEFAULT_DISPLAY;
        if (displayStr != null && !displayStr.isEmpty()) {
            try {
                displayId = Integer.parseInt(displayStr.trim());
            } catch (NumberFormatException e) {
                displayId = Display.DEFAULT_DISPLAY;
            }
        }
        final CountDownLatch latch = new CountDownLatch(1);
        final String[] result = {null};
        Executor executor = new Executor() {
            @Override
            public void execute(Runnable r) {
                new Handler(Looper.getMainLooper()).post(r);
            }
        };
        try {
            takeScreenshot(displayId, executor, new TakeScreenshotCallback() {
                @Override
                public void onSuccess(ScreenshotResult screenshotResult) {
                    try {
                        // API 30-33：ScreenshotResult 提供 HardwareBuffer（+ColorSpace），包成 Bitmap 再转软件位图
                        android.hardware.HardwareBuffer hb = screenshotResult.getHardwareBuffer();
                        Bitmap bmp = Bitmap.wrapHardwareBuffer(hb, screenshotResult.getColorSpace());
                        if (bmp == null) {
                            result[0] = jsonError("截图位图为空");
                        } else {
                            Bitmap soft = bmp.copy(Bitmap.Config.ARGB_8888, true); // isMutable=true：后面要叠网格（new Canvas 需要可变位图）
                            bmp.recycle();
                            if (hb != null) hb.close();
                            // 网格叠加（半透明细线，帮模型按行列定位）
                            if (grid > 0 && soft.getWidth() > 0) {
                                Canvas cv = new Canvas(soft);
                                Paint paint = new Paint();
                                paint.setColor(0x66FFFFFF);
                                paint.setStrokeWidth(2f);
                                for (int i = 1; i < grid; i++) {
                                    float gx = soft.getWidth() * i / (float) grid;
                                    cv.drawLine(gx, 0, gx, soft.getHeight(), paint);
                                    float gy = soft.getHeight() * i / (float) grid;
                                    cv.drawLine(0, gy, soft.getWidth(), gy, paint);
                                }
                            }
                            File dir = screenshotDir();
                            File out = new File(dir, "screen-" + System.currentTimeMillis() + ".png");
                            FileOutputStream fos = new FileOutputStream(out);
                            soft.compress(Bitmap.CompressFormat.PNG, 100, fos);
                            fos.flush();
                            fos.close();
                            int[] size = screenSize();
                            JSONObject o = new JSONObject();
                            o.put("ok", true);
                            o.put("path", out.getAbsolutePath());
                            o.put("width", soft.getWidth());
                            o.put("height", soft.getHeight());
                            // 坐标系对齐：屏幕物理尺寸 / 截图尺寸 / 换算系数
                            o.put("screenW", size[0]);
                            o.put("screenH", size[1]);
                            o.put("imageW", soft.getWidth());
                            o.put("imageH", soft.getHeight());
                            o.put("scaleX", soft.getWidth() > 0 ? (double) size[0] / soft.getWidth() : 1.0);
                            o.put("scaleY", soft.getHeight() > 0 ? (double) size[1] / soft.getHeight() : 1.0);
                            o.put("grid", grid);
                            o.put("bytes", out.length());
                            result[0] = o.toString();
                        }
                    } catch (Throwable t) {
                        result[0] = jsonError("截图保存失败: " + t.getMessage());
                    } finally {
                        latch.countDown();
                    }
                }

                @Override
                public void onFailure(int errorCode) {
                    result[0] = jsonError("截图失败（错误码 " + errorCode + "，安全页面/未授权截图时常见）");
                    latch.countDown();
                }
            });
        } catch (Throwable t) {
            return jsonError("截图调用失败: " + t.getMessage());
        }
        try {
            if (!latch.await(6000, TimeUnit.MILLISECONDS)) {
                return jsonError("截图超时");
            }
        } catch (InterruptedException e) {
            return jsonError("截图被中断");
        }
        return result[0] == null ? jsonError("截图无结果") : result[0];
    }

}

package com.deepseek.harness.app;

import android.content.Context;
import android.os.Build;
import android.os.Environment;

import com.deepseek.harness.bridge.BridgeAuth;
import com.deepseek.harness.bridge.BridgeLog;
import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.SystemBridge;
import com.deepseek.harness.lock.LockRoute;
import com.deepseek.harness.lock.LockService;
import com.deepseek.harness.media.AndroidMediaEngine;
import com.deepseek.harness.media.MediaCache;
import com.deepseek.harness.media.MediaRoute;
import com.deepseek.harness.media.MediaService;
import com.deepseek.harness.platform.PlatformHost;
import com.deepseek.harness.platform.AccessibilityService;
import com.deepseek.harness.pty.PtyRoute;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * 系统桥的壳内装配点：把 3081 系统桥 + /media、/lock、/pty 三组路由在 App 进程里启动，
 * 生命周期挂进程（不随 CoreService 销毁而停）——引擎还在跑时桥不能先没了。
 *
 * 其余命名空间（通知/无障碍/悬浮窗/虚拟屏/剪贴板/语音/定时……）留给后续平台桥任务；
 * 这里只登记本批三组和只读 /status。
 */
public final class BridgeHost {

    public static final long MEDIA_CACHE_MAX_BYTES = 200L * 1024 * 1024;
    /** 与 t065 §4.1「默认 32MB」一致（§3.1 的 16MB 是文件类通用值，图像输入按 32MB）。 */
    public static final int MEDIA_MAX_BODY = 32 * 1024 * 1024;
    public static final int JSON_MAX_BODY = 64 * 1024;

    private static final Object LOCK = new Object();
    private static SystemBridge bridge;
    private static SystemBridge aliasBridge;
    private static SystemBridge vscreenBridge;
    private static int bridgePort = -1;
    private static int aliasPort = -1;
    private static int vscreenPort = -1;
    private static LockService lockService;

    private BridgeHost() {}

    /** 幂等：同一端口已启动直接返回；端口变了（设置页改引擎口）则停旧起新。 */
    public static void start(Context ctx, int enginePort) {
        Context app = ctx.getApplicationContext();
        int port = enginePort + 1;
        synchronized (LOCK) {
            if (bridge != null && bridge.isRunning() && bridgePort == port) return;
            if (bridge != null) {
                bridge.stop();
                bridge = null;
            }
            if (aliasBridge != null) {
                aliasBridge.stop();
                aliasBridge = null;
                aliasPort = -1;
            }
            if (vscreenBridge != null) {
                vscreenBridge.stop();
                vscreenBridge = null;
                vscreenPort = -1;
            }
            if (lockService != null) {
                lockService.close();
                lockService = null;
            }
            String token = LocalToken.get(app);
            if (token == null || token.length() < 16) {
                logBridge(app, "BRIDGE start refused: local token unavailable");
                return;
            }
            try {
                BridgeLog log = new FileBridgeLog(new File(new File(app.getFilesDir(), "diag"), "bridge.log"));
                File cacheDir = new File(app.getFilesDir(), "media-cache");
                MediaCache cache = new MediaCache(cacheDir, MEDIA_CACHE_MAX_BYTES);
                MediaService media = new MediaService(new AndroidMediaEngine(), cache);
                lockService = new LockService(new File(app.getFilesDir(), "locks"));
                List<SystemBridge.Registration> routes = new ArrayList<SystemBridge.Registration>();
                routes.add(new SystemBridge.Registration("/status", new StatusRoute(app, enginePort, token), 0, true));
                routes.add(new SystemBridge.Registration("/media", new MediaRoute(media, log,
                        Environment.getExternalStorageDirectory().getAbsolutePath(),
                        app.getFilesDir().getAbsolutePath()), MEDIA_MAX_BODY, false));
                routes.add(new SystemBridge.Registration("/lock", new LockRoute(lockService, log), JSON_MAX_BODY, false));
                // /pty 的 python/broker 在请求时按 active generation 解析并惰性探测；此处不再提前拼旧布局路径。
                routes.add(new SystemBridge.Registration("/pty", PtyRoute.forApp(app.getFilesDir()), JSON_MAX_BODY, false));
                routes.addAll(PlatformHost.get(app).registrations(log));
                SystemBridge created = new SystemBridge(port, enginePort, token, log, routes);
                int bound = created.start();
                bridge = created;
                bridgePort = bound;
                logBridge(app, "BRIDGE started on 127.0.0.1:" + bound + " enginePort=" + enginePort
                        + " mediaCache=" + cacheDir.getAbsolutePath());
                // 过渡别名：3181（enginePort+101）只挂旧插件仍在用的路由前缀（见 LegacyAliasPolicy），
                // 不再复制 3081 的 /shell /schedule /setting 等全量路由；旧插件切到 3081 后整个下线。
                int legacy = enginePort + 101;
                try {
                    aliasBridge = new SystemBridge(legacy, enginePort, token, log,
                            LegacyAliasPolicy.filter(routes));
                    aliasPort = aliasBridge.start();
                    logBridge(app, "BRIDGE alias started on 127.0.0.1:" + aliasPort + " (legacy a11y port)");
                } catch (Throwable aliasFailed) {
                    aliasBridge = null;
                    aliasPort = -1;
                    logBridge(app, "BRIDGE alias failed port=" + legacy + ": " + aliasFailed);
                }
                // 虚拟屏代理口 8999（与引擎口无关）：旧插件 dsh-tool-vscreen 写死读它，只挂 /vscreen/*
                try {
                    vscreenBridge = new SystemBridge(8999, enginePort, token, log,
                            PlatformHost.get(app).vscreenRegistrations(log));
                    vscreenPort = vscreenBridge.start();
                    logBridge(app, "BRIDGE vscreen started on 127.0.0.1:" + vscreenPort);
                } catch (Throwable vscreenFailed) {
                    vscreenBridge = null;
                    vscreenPort = -1;
                    logBridge(app, "BRIDGE vscreen failed port=8999: " + vscreenFailed);
                }
            } catch (Throwable failed) {
                bridge = null;
                bridgePort = -1;
                logBridge(app, "BRIDGE start failed: " + failed + " (enginePort=" + enginePort + ", port=" + port + ")");
            }
        }
    }

    /** 停止系统桥（进程退出前/测试用；正常保活由进程生命周期决定）。 */
    public static void stop() {
        synchronized (LOCK) {
            if (bridge != null) {
                bridge.stop();
                bridge = null;
            }
            if (aliasBridge != null) {
                aliasBridge.stop();
                aliasBridge = null;
            }
            if (vscreenBridge != null) {
                vscreenBridge.stop();
                vscreenBridge = null;
            }
            aliasPort = -1;
            vscreenPort = -1;
            bridgePort = -1;
            if (lockService != null) {
                lockService.close();
                lockService = null;
            }
        }
    }

    public static boolean isRunning() {
        SystemBridge b = bridge;
        return b != null && b.isRunning();
    }

    public static int boundPort() {
        return bridgePort;
    }

    public static int aliasPort() {
        return aliasPort;
    }

    public static int vscreenPort() {
        return vscreenPort;
    }

    /**
     * 只读状态（免 token）：公开只给桥/端口/协议，方便设置页和诊断脚本探活；
     * 带有效 X-DSH-Token 时才附带无障碍运行态（running/package/nodeCount 等旧工具字段）。
     */
    private static final class StatusRoute implements SystemBridge.Route {
        private final Context app;
        private final int enginePort;
        private final String token;

        StatusRoute(Context app, int enginePort, String token) {
            this.app = app;
            this.enginePort = enginePort;
            this.token = token;
        }

        public BridgeResponse handle(BridgeRequest request) {
            if (!"GET".equals(request.method)) return BridgeResponse.error(405, "METHOD_NOT_ALLOWED", "GET required");
            boolean authorized = BridgeAuth.authorized(token, request);
            boolean running = false;
            String pkg = "";
            int nodeCount = 0;
            // 公开请求不去查无障碍服务，既省开销也不让未鉴权方通过响应时间摸状态。
            if (authorized) {
                AccessibilityService a11y = AccessibilityService.getInstance();
                running = a11y != null;
                pkg = running ? AccessibilityService.activePackage : "";
                if (running) {
                    try { nodeCount = a11y.nodeCount(); } catch (Throwable ignored) {}
                }
            }
            return BridgeResponse.json(200, StatusView.body(authorized, enginePort, running, pkg,
                    nodeCount, Build.VERSION.SDK_INT, MEDIA_CACHE_MAX_BYTES));
        }
    }

    private static void logBridge(Context ctx, String line) {
        try {
            new FileBridgeLog(new File(new File(ctx.getFilesDir(), "diag"), "bridge.log")).log(line);
        } catch (Throwable ignored) {
        }
    }

    /** 追加到 diag/bridge.log；>1MB 轮转到 bridge.log.old。调用方保证不写 token/body。 */
    static final class FileBridgeLog implements BridgeLog {
        private final File file;
        private final SimpleDateFormat format = new SimpleDateFormat("MM-dd HH:mm:ss.SSS", Locale.US);

        FileBridgeLog(File file) {
            this.file = file;
        }

        public synchronized void log(String line) {
            try {
                File dir = file.getParentFile();
                if (dir != null && !dir.isDirectory() && !dir.mkdirs()) return;
                if (file.isFile() && file.length() > 1024 * 1024) {
                    File old = new File(file.getParentFile(), file.getName() + ".old");
                    if (old.exists()) old.delete();
                    file.renameTo(old);
                }
                FileOutputStream out = new FileOutputStream(file, true);
                try {
                    String text = format.format(new Date()) + " " + (line == null ? "" : line) + "\n";
                    out.write(text.getBytes("UTF-8"));
                } finally {
                    out.close();
                }
            } catch (IOException ignored) {
            }
        }
    }
}

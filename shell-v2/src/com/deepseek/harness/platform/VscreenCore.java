package com.deepseek.harness.platform;

import android.content.Context;
import android.os.Environment;
import android.util.Base64;
import android.util.Log;

import com.deepseek.harness.app.EngineEnvironment;
import com.deepseek.harness.app.LocalToken;
import com.deepseek.harness.app.SupportAssets;
import com.deepseek.harness.diag.FaultRecorder;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * 虚拟屏特权 core（app_process，8998）的 App 侧客户端/拉起器。
 *
 * 安全边界：
 *  - 执行源只能是 App 私有目录里、sha256 与 VscreenCoreSpec 一致的副本；共享存储只做同步镜像；
 *  - 每次拉起都把校验过的私有副本内容经 base64 送到 /data/local/tmp 再启动，不在 shell 里读外部 jar；
 *  - 8998 上已跑的 core 若 build 与 EXPECTED_BUILD 不符（旧包/旧 token），先终止该 core 进程再重拉，
 *    拒绝复用旧进程；清理失败时明确报错，不做纯等待。
 */
public final class VscreenCore {

    public static final int CORE_PORT = VscreenCoreSpec.CORE_PORT;
    public static final String EXPECTED_BUILD = VscreenCoreSpec.EXPECTED_BUILD;

    private static final String TAG = "VscreenCore";
    private static final String REMOTE_JAR = "/data/local/tmp/vscreen_shizuku.jar";
    private static final String REMOTE_LOG = "/data/local/tmp/vscreen.log";
    private static final String CORE_CLASS = "com.deepseek.harness.vscreen.Main";
    /** Linux MAX_ARG_STRLEN 约 128KB；base64 后的 shell 命令必须留在安全范围内。 */
    private static final int MAX_JAR_BYTES = 96 * 1024;
    private static final Object START_LOCK = new Object();

    private static volatile String lastError = "";

    private VscreenCore() {}

    public static String lastError() {
        return lastError;
    }

    /** 向 core 发 GET（带 X-DSH-Token）；失败返回 null。 */
    public static String coreGet(Context app, String path, int timeoutMs) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL("http://127.0.0.1:" + CORE_PORT + path).openConnection();
            c.setConnectTimeout(Math.min(timeoutMs, 3000));
            c.setReadTimeout(timeoutMs);
            c.setRequestProperty("X-DSH-Token", LocalToken.get(app));
            c.setInstanceFollowRedirects(false);
            int code = c.getResponseCode();
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            if (in == null) return null;
            ByteArrayOutputStream body = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) != -1) {
                body.write(buf, 0, n);
                if (body.size() > 2 * 1024 * 1024) break;
            }
            in.close();
            return new String(body.toByteArray(), "UTF-8");
        } catch (Throwable ignored) {
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    public static boolean coreAlive(Context app) {
        return VscreenCoreSpec.isExpectedPing(coreGet(app, "/vscreen/ping", 1200));
    }

    /**
     * App 启动时的旧 core 清理：只有 8998 上已经有一个 build 不匹配的 core 时才重拉；
     * 没在跑就不主动拉起（避免每次启动都 spawn shell 进程）。必须在后台线程调用。
     */
    public static void reconcileRunningCore(Context app, ShellExecutor executor) {
        try {
            String ping = coreGet(app, "/vscreen/ping", 1200);
            if (ping == null || VscreenCoreSpec.isExpectedPing(ping)) return;
            String build = VscreenCoreSpec.pingBuild(ping);
            FaultRecorder.logEvent(app, "VSCREEN", "startup found mismatched core on 8998 build="
                    + (build.isEmpty() ? "unauthenticated/unknown" : build) + "; replacing");
            ensureCore(app, executor);
        } catch (Throwable t) {
            FaultRecorder.logEvent(app, "VSCREEN", "core reconcile failed: " + t);
        }
    }

    /** core 没活就拉起（尊重 Shizuku/root 可用性）；返回是否已可用。 */
    public static boolean ensureCore(Context app, ShellExecutor executor) {
        if (coreAlive(app)) return true;
        synchronized (START_LOCK) {
            if (coreAlive(app)) return true;
            if (executor == null) {
                fail(app, "特权执行器不可用，无法拉起虚拟屏 core");
                return false;
            }
            String before = coreGet(app, "/vscreen/ping", 1000);
            if (before != null && !VscreenCoreSpec.isExpectedPing(before)) {
                String build = VscreenCoreSpec.pingBuild(before);
                FaultRecorder.logEvent(app, "VSCREEN", "mismatched core on 8998 build="
                        + (build.isEmpty() ? "unauthenticated/unknown" : build)
                        + " expected=" + EXPECTED_BUILD + "; terminate and relaunch");
            }

            File jar = SupportAssets.ensureVscreenJar(app);
            if (jar == null || !jar.isFile()) {
                fail(app, "虚拟屏 core jar 缺失或 sha256 与随包清单不一致，已拒绝执行");
                return false;
            }
            byte[] jarBytes;
            try {
                jarBytes = readAll(jar, MAX_JAR_BYTES);
            } catch (Throwable t) {
                fail(app, "读取虚拟屏 core jar 失败: " + t);
                return false;
            }
            if (!VscreenCoreSpec.matchesJar(jarBytes)) {
                fail(app, "虚拟屏 core jar sha256 校验失败，已拒绝执行");
                return false;
            }
            String token = LocalToken.get(app);
            if (token == null || token.length() < 16) {
                fail(app, "本地桥 token 不可用，拒绝拉起虚拟屏 core");
                return false;
            }
            String encoded;
            try {
                encoded = Base64.encodeToString(jarBytes, Base64.NO_WRAP);
            } catch (Throwable t) {
                fail(app, "编码虚拟屏 core jar 失败: " + t);
                return false;
            }
            if (encoded.length() > 100000) {
                fail(app, "虚拟屏 core jar 过大（" + jarBytes.length + "B），超出 app_process 启动命令承载范围");
                return false;
            }
            String rootDir = new File(Environment.getExternalStorageDirectory(),
                    EngineEnvironment.pkgRoot(app)).getAbsolutePath();
            String cmd = "echo \"--- core start $(date)\" >> " + REMOTE_LOG + " 2>&1; "
                    // 旧 core（旧版不会自行退出，卸载/重装也不会杀它）必须先杀掉，否则新进程绑不上 8998。
                    + "PID=$(ps -A -o PID,ARGS | grep 'com.deepseek.harness.vscreen.Mai[n]' "
                    + "| grep -v grep | awk '{print $1}'); "
                    + "if [ -n \"$PID\" ]; then kill -9 $PID 2>/dev/null; sleep 1; fi; "
                    // 校验过的私有副本内容直接经 base64 写入 /data/local/tmp，不从共享存储复制执行源。
                    + "printf '%s' '" + encoded + "' | base64 -d > " + REMOTE_JAR + " 2>>" + REMOTE_LOG + "; "
                    + "chmod 644 " + REMOTE_JAR + " 2>/dev/null; "
                    + "APP_LOCAL_TOKEN='" + token + "' CLASSPATH=" + REMOTE_JAR + " "
                    + "nohup /system/bin/app_process /system/bin " + CORE_CLASS + " --port " + CORE_PORT
                    + " --dir '" + shellQuote(rootDir) + "' >> " + REMOTE_LOG + " 2>&1 &";
            ShellExecutor.Outcome out = executor.run(cmd, 15000);
            if (out != null && out.error != null && out.error.length() > 0) {
                FaultRecorder.logEvent(app, "VSCREEN", "core launch command error: " + out.error);
            }
            for (int i = 0; i < 40; i++) {
                String ping = coreGet(app, "/vscreen/ping", 800);
                if (VscreenCoreSpec.isExpectedPing(ping)) {
                    lastError = "";
                    FaultRecorder.logEvent(app, "VSCREEN", "core ready build=" + EXPECTED_BUILD);
                    return true;
                }
                // 2 秒后仍回不匹配 build：说明旧 core 没被清理掉或 8998 被其它进程占着，立即失败而不是等满 10 秒。
                if (i >= 8 && ping != null) {
                    String build = VscreenCoreSpec.pingBuild(ping);
                    if (!build.isEmpty() && !VscreenCoreSpec.isExpectedBuild(build)) {
                        fail(app, "8998 仍由旧/不匹配 core 占用（build=" + build + "），拒绝复用");
                        return false;
                    }
                }
                try {
                    Thread.sleep(250);
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                    break;
                }
            }
            String after = coreGet(app, "/vscreen/ping", 1000);
            if (after != null) {
                String build = VscreenCoreSpec.pingBuild(after);
                fail(app, "虚拟屏 core 未就绪（8998 返回 build="
                        + (build.isEmpty() ? "unauthenticated/unknown" : build) + "），拒绝复用");
            } else {
                fail(app, "虚拟屏 core 启动超时（8998 无响应）");
            }
            return false;
        }
    }

    private static void fail(Context app, String message) {
        lastError = message == null ? "" : message;
        Log.w(TAG, message);
        FaultRecorder.logEvent(app, "VSCREEN", message);
    }

    private static byte[] readAll(File file, int maxBytes) throws Exception {
        if (file.length() > maxBytes) throw new IllegalStateException("jar too large: " + file.length());
        FileInputStream in = new FileInputStream(file);
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            int total = 0;
            while ((n = in.read(buf)) > 0) {
                total += n;
                if (total > maxBytes) throw new IllegalStateException("jar too large");
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        } finally {
            try { in.close(); } catch (Throwable ignored) {}
        }
    }

    private static String shellQuote(String s) {
        return s == null ? "" : s.replace("'", "'\\''");
    }
}

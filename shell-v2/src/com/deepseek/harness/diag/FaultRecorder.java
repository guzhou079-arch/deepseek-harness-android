package com.deepseek.harness.diag;

import android.content.Context;
import android.util.Log;

import java.io.File;
import java.io.FileOutputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * 独立故障取证（Android 胶水层）：不依赖 dsh-web.log 的「日志盲区」——引擎卡死期间
 * dsh-web.log 一行不增，logcat 又被高频日志冲掉。
 *
 * 每次看门狗决定重拉/强杀/熔断前调用 {@link #record}，真正的解析/采样逻辑在纯 Java 的
 * {@link FaultRecorderCore}（可在 proot JDK17 用假 /proc 目录单测）：
 *   - 写一条独立摘要到 files/diag/engine-fault.log；
 *   - 写完整 JSON 快照 files/diag/engine-fault-<ts>.json：
 *     进程 pid（Process.pid() 反射失败时按 /proc 扫描兜底）、/proc 总 CPU ticks 与两次采样
 *     的 utime/stime 增量、线程列表（按 CPU 排序前 32）、进程级 /proc/<pid>/status 内存、
 *     /proc/meminfo 头部、本次 spawn 之后的引擎日志尾部 + shell.log/bridge.log 尾部、最近状态；
 *   - 轮转：快照保留最近 20 份；engine-fault.log 超过 1MB 轮转成 .old.log。
 */
public final class FaultRecorder {

    private static final String TAG = "FaultRecorder";
    private static final long SHELL_LOG_MAX_BYTES = 1024L * 1024L;

    private FaultRecorder() {}

    public static File diagDir(Context ctx) {
        return new File(ctx.getFilesDir(), "diag");
    }

    public static File record(Context ctx, String reason, Process process, int enginePort,
                              boolean everUp, long spawnAt, EngineStateStoreSnap state) {
        return record(ctx, reason, process, enginePort, everUp, spawnAt, state, -1L);
    }

    /** 记录一次故障快照；返回 JSON 文件（失败返回 null，不抛异常）。 */
    public static File record(Context ctx, String reason, Process process, int enginePort,
                              boolean everUp, long spawnAt, EngineStateStoreSnap state,
                              long engineLogOffset) {
        try {
            FaultRecorderCore.Request req = new FaultRecorderCore.Request();
            req.filesDir = ctx.getFilesDir();
            req.procRoot = new File("/proc");
            req.reason = reason == null ? "" : reason;
            req.enginePort = enginePort;
            req.everUp = everUp;
            req.spawnAt = spawnAt;
            req.state = state;
            req.engineLogOffset = engineLogOffset;
            req.now = System.currentTimeMillis();
            req.selfPid = android.os.Process.myPid();
            req.selfUid = android.os.Process.myUid();
            req.pid = FaultRecorderCore.pidOf(process);
            if (req.pid <= 0 && enginePort > 0) {
                // Android 16 上 Process 反射可能被隐藏 API 限制；同 uid + 端口扫 /proc 是可靠兜底。
                req.pid = FaultRecorderCore.findEnginePid(new File("/proc"),
                        req.selfPid, req.selfUid, enginePort);
            }
            boolean alive = false;
            if (process != null) {
                try { alive = process.isAlive(); } catch (Throwable ignored) {}
            }
            req.processAlive = alive;
            return FaultRecorderCore.record(req);
        } catch (Throwable t) {
            Log.w(TAG, "fault snapshot failed", t);
            return null;
        }
    }

    /** 一般诊断事件（壳自己的日志，不混进 dsh-web.log）。 */
    public static void logEvent(Context ctx, String tag, String message) {
        try {
            File dir = diagDir(ctx);
            if (!dir.isDirectory() && !dir.mkdirs()) return;
            File f = new File(dir, "shell.log");
            FaultRecorderCore.rotateIfBig(f, SHELL_LOG_MAX_BYTES, new File(dir, "shell.old.log"));
            String line = new SimpleDateFormat("MM-dd HH:mm:ss.SSS", Locale.US).format(new Date())
                    + " " + tag + " " + message + "\n";
            FileOutputStream out = new FileOutputStream(f, true);
            try { out.write(line.getBytes("UTF-8")); out.flush(); } finally { out.close(); }
        } catch (Throwable ignored) {}
    }

    /** 避免 diag 包反向依赖 app 包的 EngineStateStore：用一个只读视图承载。 */
    public static final class EngineStateStoreSnap extends FaultRecorderCore.StateSnap {}
}

package com.deepseek.harness.diag;

import android.content.Context;
import android.os.Process;
import android.os.SystemClock;

import java.io.File;
import java.io.FileOutputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * 冷启动基线打点（t069）。
 *
 * 每一行都带「自本进程创建起的毫秒数」，以 android.os.Process.getStartUptimeMillis() 为零点，
 * 不依赖 logcat（高频日志会被冲掉），采集脚本只读 files/diag/boot-trace.log 就能还原：
 *   L0 payload 解包 = prepare.start -> prepare.done（看 changedGeneration 区分首装/热启）
 *   L1 壳加载       = process start -> skeleton.firstDraw / webview.created
 *   冷启到首屏       = process start -> skeleton.firstDraw
 *   首屏到引擎可用   = skeleton.firstDraw -> engine.ready
 *   首屏到聊天可用   = skeleton.firstDraw -> ui.composer（页面内探测，近似值）
 *
 * 打点本身只 catch-all + 一行 append，不参与启动决策，失败不影响主流程。
 */
public final class StartupTrace {

    private static final long LOG_MAX_BYTES = 512L * 1024L;
    private static final long PROCESS_START_UPTIME_MS = readProcessStartUptime();
    private static final Object LOCK = new Object();

    private StartupTrace() {}

    private static long readProcessStartUptime() {
        try {
            return Process.getStartUptimeMillis();
        } catch (Throwable ignored) {
            return SystemClock.uptimeMillis();
        }
    }

    /** 自本进程创建起的毫秒数；早于调用时不可信。 */
    public static long sinceProcessStartMs() {
        long now = SystemClock.uptimeMillis();
        long start = PROCESS_START_UPTIME_MS;
        return now > start ? now - start : 0L;
    }

    public static File traceFile(Context ctx) {
        return new File(new File(ctx.getFilesDir(), "diag"), "boot-trace.log");
    }

    public static void mark(Context ctx, String event, String detail) {
        if (ctx == null || event == null || event.isEmpty()) return;
        try {
            File f = traceFile(ctx);
            File dir = f.getParentFile();
            if (dir != null && !dir.isDirectory() && !dir.mkdirs()) return;
            synchronized (LOCK) {
                if (f.isFile() && f.length() > LOG_MAX_BYTES) {
                    File old = new File(dir, "boot-trace.old.log");
                    if (old.exists()) old.delete();
                    f.renameTo(old);
                }
                String line = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss.SSS", Locale.US).format(new Date())
                        + " +" + sinceProcessStartMs() + "ms " + event
                        + (detail == null || detail.isEmpty() ? "" : " " + detail)
                        + "\n";
                FileOutputStream out = new FileOutputStream(f, true);
                try {
                    out.write(line.getBytes("UTF-8"));
                    out.flush();
                } finally {
                    out.close();
                }
            }
        } catch (Throwable ignored) {
        }
    }
}

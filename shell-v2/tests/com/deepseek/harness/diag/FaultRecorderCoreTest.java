package com.deepseek.harness.diag;

import com.deepseek.harness.bridge.MiniJson;

import java.io.File;
import java.io.FileOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.FileInputStream;
import java.util.List;
import java.util.Map;

/**
 * FaultRecorderCore 单测：用假 /proc 目录、假日志与可注入 Sleeper 覆盖取证修复：
 *   - pid 反射返回 Long 时不再变 -1；反射失败由 /proc 扫描兜底；
 *   - utime/stime 两次采样增量、线程数、/proc/<pid>/status 内存字段；
 *   - 引擎日志只取本次 spawn 偏移之后（不混旧日志/噪音）；
 *   - 真实 /proc 冒烟样本确实有 CPU/线程/内存数据。
 */
public final class FaultRecorderCoreTest {

    private static final long NOW = 1_700_000_000_000L;
    private static int checks = 0;
    private static int failures = 0;

    private static void check(String name, boolean ok) {
        checks++;
        if (ok) System.out.println("ok   " + name);
        else {
            failures++;
            System.out.println("FAIL " + name);
        }
    }

    private static void eq(String name, Object actual, Object expected) {
        check(name + " (got=" + actual + ", want=" + expected + ")",
                actual == null ? expected == null : actual.equals(expected));
    }

    public static void main(String[] args) throws Exception {
        File base = new File(args.length > 0 ? args[0]
                : new File(System.getProperty("java.io.tmpdir"), "dsh-fault-test-" + System.nanoTime()).getAbsolutePath());
        deleteRecursive(base);
        File procRoot = new File(base, "proc");
        File filesDir = new File(base, "files");
        mkdirs(new File(procRoot, "4242/task/4242"));
        mkdirs(new File(procRoot, "4242/task/4250"));
        mkdirs(new File(procRoot, "5555/task/5555"));
        mkdirs(new File(procRoot, "7777"));
        mkdirs(new File(filesDir, "diag"));

        // ---- 假 /proc：引擎 pid=4242（ppid=1000、uid=10628、port 3080） ----
        writeBytes(new File(procRoot, "4242/cmdline"), bytes("/data/node\u0000/app/bin.js\u0000web\u0000--host\u0000127.0.0.1\u0000--port\u00003080\u0000"));
        writeText(new File(procRoot, "4242/stat"), procStat(4242, "node", 1000, 123, 45, 4, 5000));
        writeText(new File(procRoot, "4242/status"), procStatus(4242, 1000, 10628,
                1111111, 255800, 300000, 120000, 130000, 5000, 5));
        writeText(new File(procRoot, "4242/task/4242/stat"), procStat(4242, "node", 1000, 10, 2, 4, 5000));
        writeText(new File(procRoot, "4242/task/4250/stat"), procStat(4250, "Worker", 1000, 100, 50, 4, 5000));
        // 另一个端口上的引擎、以及非引擎进程，扫描时必须忽略
        writeBytes(new File(procRoot, "5555/cmdline"), bytes("/data/node\u0000/app/bin.js\u0000web\u0000--port\u00003099\u0000"));
        writeText(new File(procRoot, "5555/stat"), procStat(5555, "node", 1000, 1, 2, 3, 4));
        writeText(new File(procRoot, "5555/status"), procStatus(5555, 1000, 10628,
                1, 2, 3, 4, 5, 6, 1));
        writeBytes(new File(procRoot, "7777/cmdline"), bytes("/system/bin/sleep\u000030\u0000"));
        writeText(new File(procRoot, "7777/stat"), procStat(7777, "sleep", 1000, 1, 1, 1, 1));
        writeText(new File(procRoot, "7777/status"), procStatus(7777, 1000, 10628,
                1, 1, 1, 1, 1, 1, 1));
        writeText(new File(procRoot, "meminfo"),
                "MemTotal:        8000000 kB\nMemFree:         1000000 kB\nMemAvailable:    2000000 kB\n"
                        + "Buffers:          100000 kB\nCached:           200000 kB\nSwapTotal:       1000000 kB\n");

        // ---- 日志：旧内容不混进本次 spawn 的尾部 ----
        File engineLog = new File(filesDir, "dsh-web.log");
        writeText(engineLog, "old-run-noise line\nDebugger listening on ws://127.0.0.1:9235/old\n");
        long offset = engineLog.length();
        appendText(engineLog, "current-run-line-1\ncurrent-run-line-2\n");
        writeText(new File(filesDir, "diag/shell.log"), "shell recent line\n");
        writeText(new File(filesDir, "diag/bridge.log"), "bridge recent line\n");

        // ---- 扫描与 pid 工具 ----
        eq("findEnginePid by port 3080", Integer.valueOf(FaultRecorderCore.findEnginePid(procRoot, 1000, 10628, 3080)),
                Integer.valueOf(4242));
        eq("findEnginePid by port 3099", Integer.valueOf(FaultRecorderCore.findEnginePid(procRoot, 1000, 10628, 3099)),
                Integer.valueOf(5555));
        eq("findEnginePid wrong port", Integer.valueOf(FaultRecorderCore.findEnginePid(procRoot, 1000, 10628, 3999)),
                Integer.valueOf(-1));
        eq("findEnginePid wrong uid", Integer.valueOf(FaultRecorderCore.findEnginePid(procRoot, 1000, 99999, 3080)),
                Integer.valueOf(-1));

        // Process.pid() 在 JDK17（以及 Android 16 的返回类型）是 long：旧实现只认 Integer 会返回 -1
        Process real = new ProcessBuilder("sleep", "2").start();
        try {
            long realPid = real.pid();
            eq("pidOf accepts long pid()", Integer.valueOf(FaultRecorderCore.pidOf(real)), Integer.valueOf((int) realPid));
            check("pidOf real pid positive", realPid > 0L);
        } finally {
            real.destroyForcibly();
        }

        // ---- 故障快照 ----
        FaultRecorderCore.Request req = new FaultRecorderCore.Request();
        req.filesDir = filesDir;
        req.procRoot = procRoot;
        req.reason = "half-dead: pid alive, port 3080 unresponsive for 240s (everUp=false)";
        req.pid = -1; // 强制走 /proc 扫描
        req.selfPid = 1000;
        req.selfUid = 10628;
        req.processAlive = true;
        req.enginePort = 3080;
        req.everUp = false;
        req.spawnAt = NOW - 240_000L;
        req.engineLogOffset = offset;
        req.now = NOW;
        req.sampleWindowMs = 300L;
        FaultRecorderCore.StateSnap state = new FaultRecorderCore.StateSnap();
        state.state = "BACKOFF";
        state.reason = "half-dead";
        state.halted = false;
        state.respawnCount = 2;
        state.lastReadyAt = NOW - 500_000L;
        state.consecutiveFailures = 1;
        req.state = state;
        req.sleeper = new FaultRecorderCore.Sleeper() {
            public void sleep(long ms) {
                // 模拟 300ms 采样窗口里 CPU ticks 从 123/45 涨到 150/50、线程数从 4 变成 5
                writeTextQuiet(new File(procRoot, "4242/stat"), procStat(4242, "node", 1000, 150, 50, 5, 5000));
            }
        };
        File snap = FaultRecorderCore.record(req);
        check("snapshot file created", snap != null && snap.isFile());
        if (snap != null) {
            check("snapshot file name", snap.getName().startsWith("engine-fault-")
                    && snap.getName().endsWith(".json"));
            Map<String, Object> o = MiniJson.parseObject(readText(snap));
            eq("snapshot resolves child pid", Long.valueOf(num(o, "pid")), Long.valueOf(4242L));
            check("snapshot processAlive", Boolean.TRUE.equals(o.get("processAlive")));
            check("snapshot everUp false", Boolean.FALSE.equals(o.get("everUp")));
            eq("snapshot utime", Long.valueOf(num(o, "utimeTicks")), Long.valueOf(123L));
            eq("snapshot stime", Long.valueOf(num(o, "stimeTicks")), Long.valueOf(45L));
            eq("snapshot threadCount", Long.valueOf(num(o, "threadCount")), Long.valueOf(4L));
            eq("snapshot rssPages", Long.valueOf(num(o, "rssPages")), Long.valueOf(5000L));
            eq("snapshot utime delta", Long.valueOf(num(o, "utimeTicksDelta")), Long.valueOf(27L));
            eq("snapshot stime delta", Long.valueOf(num(o, "stimeTicksDelta")), Long.valueOf(5L));
            eq("snapshot cpu ticks delta", Long.valueOf(num(o, "cpuTicksDelta")), Long.valueOf(32L));
            eq("snapshot sampleWindowMs", Long.valueOf(num(o, "sampleWindowMs")), Long.valueOf(300L));
            eq("snapshot threadCountAfter", Long.valueOf(num(o, "threadCountAfter")), Long.valueOf(5L));
            eq("snapshot cpuPercentApprox", Long.valueOf(num(o, "cpuPercentApprox")), Long.valueOf(107L));

            Object threadsObj = o.get("threads");
            check("snapshot threads array", threadsObj instanceof List);
            if (threadsObj instanceof List) {
                List<?> threads = (List<?>) threadsObj;
                eq("snapshot threads length", Integer.valueOf(threads.size()), Integer.valueOf(2));
                if (threads.size() >= 1 && threads.get(0) instanceof Map) {
                    Map<?, ?> top = (Map<?, ?>) threads.get(0);
                    eq("snapshot hottest thread name", top.get("name"), "Worker");
                    eq("snapshot hottest thread tid", Long.valueOf(((Number) top.get("tid")).longValue()), Long.valueOf(4250L));
                }
            }
            Object memObj = o.get("procStatusMem");
            check("snapshot procStatusMem object", memObj instanceof Map);
            if (memObj instanceof Map) {
                Map<?, ?> mem = (Map<?, ?>) memObj;
                eq("snapshot VmRSS", Long.valueOf(memNumber(mem, "VmRSS")), Long.valueOf(255800L));
                eq("snapshot VmHWM", Long.valueOf(memNumber(mem, "VmHWM")), Long.valueOf(300000L));
                eq("snapshot RssAnon", Long.valueOf(memNumber(mem, "RssAnon")), Long.valueOf(120000L));
                eq("snapshot RssFile", Long.valueOf(memNumber(mem, "RssFile")), Long.valueOf(130000L));
                eq("snapshot status Threads", Long.valueOf(memNumber(mem, "Threads")), Long.valueOf(5L));
            }
            String meminfo = str(o.get("meminfoHead"));
            check("snapshot meminfoHead first line", meminfo.startsWith("MemTotal:"));
            String engineTail = str(o.get("engineLogTail"));
            check("snapshot engine log tail has current line", engineTail.contains("current-run-line-2"));
            check("snapshot engine log tail excludes old run", !engineTail.contains("old-run-noise"));
            check("snapshot engine log tail excludes debugger noise", !engineTail.contains("Debugger listening"));
            check("snapshot shell log tail", str(o.get("shellLogTail")).contains("shell recent line"));
            check("snapshot bridge log tail", str(o.get("bridgeLogTail")).contains("bridge recent line"));
            Object esObj = o.get("engineState");
            check("snapshot engineState", esObj instanceof Map);
            if (esObj instanceof Map) {
                Map<?, ?> es = (Map<?, ?>) esObj;
                eq("snapshot state consecutiveFailures", Long.valueOf(((Number) es.get("consecutiveFailures")).longValue()), Long.valueOf(1L));
                eq("snapshot state lastState", es.get("lastState"), "BACKOFF");
            }
        }
        File summary = new File(filesDir, "diag/engine-fault.log");
        check("fault summary exists", summary.isFile());
        if (summary.isFile()) {
            String text = readText(summary);
            check("fault summary has pid", text.contains("pid=4242"));
            check("fault summary has utime/stime/threads", text.contains("utime=123") && text.contains("stime=45") && text.contains("threads=4"));
            check("fault summary has consecutive", text.contains("consecutive=1"));
        }

        // ---- 真实 /proc 冒烟：样本必须有数据（不是全空/-1） ----
        int myPid = (int) ProcessHandle.current().pid();
        FaultRecorderCore.Request live = new FaultRecorderCore.Request();
        live.filesDir = new File(base, "live");
        live.procRoot = new File("/proc");
        live.reason = "live-smoke";
        live.pid = myPid;
        live.processAlive = true;
        live.enginePort = 0;
        live.now = System.currentTimeMillis();
        live.sampleWindowMs = 20L;
        File liveSnap = FaultRecorderCore.record(live);
        check("live snapshot created", liveSnap != null && liveSnap.isFile());
        if (liveSnap != null) {
            Map<String, Object> lo = MiniJson.parseObject(readText(liveSnap));
            eq("live pid", Long.valueOf(num(lo, "pid")), Long.valueOf((long) myPid));
            check("live has utimeTicks", lo.containsKey("utimeTicks"));
            check("live has stimeTicks", lo.containsKey("stimeTicks"));
            check("live threadCount > 0", num(lo, "threadCount") > 0L);
            check("live rssPages > 0", num(lo, "rssPages") > 0L);
            check("live cpu sample present", lo.containsKey("cpuTicksDelta"));
            check("live procStatusMem VmRSS > 0", lo.get("procStatusMem") instanceof Map
                    && memNumber((Map<?, ?>) lo.get("procStatusMem"), "VmRSS") > 0L);
            check("live threads array non-empty", lo.get("threads") instanceof List
                    && ((List<?>) lo.get("threads")).size() > 0);
            check("live meminfoHead present", str(lo.get("meminfoHead")).startsWith("MemTotal:"));
        }

        deleteRecursive(base);
        System.out.println(failures == 0 ? "FaultRecorderCoreTest ALL PASS (" + checks + " checks)"
                : "FaultRecorderCoreTest FAILURES " + failures + "/" + checks);
        if (failures != 0) System.exit(1);
    }

    private static String procStat(long pid, String comm, int ppid, long utime, long stime, int threads, long rss) {
        return pid + " (" + comm + ") S " + ppid + " 1 1 0 -1 4194304 100 0 0 0 " + utime + " " + stime
                + " 0 0 20 0 " + threads + " 0 1000 123456 " + rss + " 0 0\n";
    }

    private static String procStatus(long pid, int ppid, int uid, long vmSize, long vmRss, long vmHwm,
                                     long rssAnon, long rssFile, long rssShmem, int threads) {
        return "Name:\tnode\nState:\tS (sleeping)\nPid:\t" + pid + "\nPPid:\t" + ppid
                + "\nUid:\t" + uid + "\t" + uid + "\t" + uid + "\t" + uid
                + "\nVmPeak:\t" + (vmSize + 1000L) + " kB\nVmSize:\t" + vmSize + " kB\n"
                + "VmRSS:\t" + vmRss + " kB\nVmHWM:\t" + vmHwm + " kB\n"
                + "RssAnon:\t" + rssAnon + " kB\nRssFile:\t" + rssFile + " kB\n"
                + "RssShmem:\t" + rssShmem + " kB\nThreads:\t" + threads + "\n";
    }

    private static long num(Map<String, Object> o, String key) {
        Object v = o.get(key);
        return v instanceof Number ? ((Number) v).longValue() : Long.MIN_VALUE;
    }

    private static long memNumber(Map<?, ?> m, String key) {
        Object v = m.get(key);
        return v instanceof Number ? ((Number) v).longValue() : Long.MIN_VALUE;
    }

    private static String str(Object v) {
        return v instanceof String ? (String) v : "";
    }

    private static byte[] bytes(String s) throws Exception {
        return s.getBytes("UTF-8");
    }

    private static void mkdirs(File d) {
        if (!d.isDirectory()) d.mkdirs();
    }

    private static void writeText(File f, String text) throws Exception {
        File parent = f.getParentFile();
        if (parent != null && !parent.isDirectory()) parent.mkdirs();
        FileOutputStream out = new FileOutputStream(f, false);
        try {
            out.write(text.getBytes("UTF-8"));
            out.flush();
        } finally {
            try { out.close(); } catch (Throwable ignored) {}
        }
    }

    private static void writeTextQuiet(File f, String text) {
        try { writeText(f, text); } catch (Throwable ignored) {}
    }

    private static void writeBytes(File f, byte[] data) throws Exception {
        File parent = f.getParentFile();
        if (parent != null && !parent.isDirectory()) parent.mkdirs();
        FileOutputStream out = new FileOutputStream(f, false);
        try {
            out.write(data);
            out.flush();
        } finally {
            try { out.close(); } catch (Throwable ignored) {}
        }
    }

    private static void appendText(File f, String text) throws Exception {
        FileOutputStream out = new FileOutputStream(f, true);
        try {
            out.write(text.getBytes("UTF-8"));
            out.flush();
        } finally {
            try { out.close(); } catch (Throwable ignored) {}
        }
    }

    private static String readText(File f) throws Exception {
        FileInputStream in = new FileInputStream(f);
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return new String(out.toByteArray(), "UTF-8");
        } finally {
            try { in.close(); } catch (Throwable ignored) {}
        }
    }

    private static void deleteRecursive(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) {
            for (int i = 0; i < kids.length; i++) deleteRecursive(kids[i]);
        }
        f.delete();
    }
}

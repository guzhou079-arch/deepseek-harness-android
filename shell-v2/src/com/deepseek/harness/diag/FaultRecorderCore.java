package com.deepseek.harness.diag;

import com.deepseek.harness.bridge.MiniJson;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.RandomAccessFile;
import java.lang.reflect.Method;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * 故障取证的纯 Java 核心（不依赖 Android），便于在 proot JDK17 用假 /proc 目录、
 * 假时钟和可注入的采样等待做单测。Android 胶水在 {@link FaultRecorder}。
 *
 * 取证缺口修复（t083 §2.4 / §6 P0-B）：
 *   - pid：优先用 Process.pid() 反射（返回值可能是 Long，旧代码只认 Integer 导致 pid=-1），
 *     失败再按 /proc 扫描「同 uid + bin.js + web + --port <port>」找引擎进程；
 *   - CPU：两次 /proc/&lt;pid&gt;/stat 采样，除总 delta 外单列 utime/stime 增量与采样后线程数；
 *   - 内存：进程级 /proc/&lt;pid&gt;/status（VmRSS/VmHWM/RssAnon/RssFile 等）+ /proc/meminfo 头部；
 *   - 日志尾部：引擎日志只取「本次 spawn 之后」的字节（engineLogOffset），不把上一轮/别的
 *     实验进程的旧日志混进来；读取时清洗 NUL 等控制字符。
 */
public final class FaultRecorderCore {

    public static final int MAX_SNAPSHOTS = 20;
    public static final long FAULT_LOG_MAX_BYTES = 1024L * 1024L;
    public static final int ENGINE_TAIL_LINES = 300;
    public static final int DIAG_TAIL_LINES = 100;
    public static final long CLK_TCK = 100L; // Linux 常见 USER_HZ；Android 为 100
    public static final long SAMPLE_WINDOW_MS = 300L;
    private static final int TAIL_MAX_BYTES = 256 * 1024;

    private FaultRecorderCore() {}

    /** 可注入的采样等待：测试用它模拟 300ms 期间 CPU ticks 增长，不真睡。 */
    public interface Sleeper {
        void sleep(long ms) throws InterruptedException;
    }

    /** 避免 diag 包反向依赖 app 包的 EngineStateStore：用一个只读视图承载。 */
    public static class StateSnap {
        public String state = "";
        public String reason = "";
        public boolean halted;
        public int respawnCount;
        public long lastReadyAt;
        public int consecutiveFailures;
    }

    /** 一次取证请求。字段默认值与旧行为兼容；测试可直接构造。 */
    public static final class Request {
        public File filesDir;
        public File procRoot = new File("/proc");
        public String reason = "";
        /** 调用方已经拿到的 pid；<=0 时尝试从 /proc 扫描。 */
        public int pid = -1;
        public int selfPid = -1;
        public int selfUid = -1;
        public boolean processAlive;
        public int enginePort;
        public boolean everUp;
        public long spawnAt;
        public StateSnap state;
        /** 引擎日志起始偏移：-1=整份尾部（旧行为）；>=0=只取该偏移之后的内容（本次 spawn）。 */
        public long engineLogOffset = -1L;
        public long now;
        public long sampleWindowMs = SAMPLE_WINDOW_MS;
        public Sleeper sleeper;
    }

    /**
     * 取进程 pid。Android 16 的 Process.pid() 返回 long（不是 Integer），旧实现只认 Integer
     * 导致恒为 -1；这里接受 Number，并且多试一次公开的 Process.class.pid()。
     * 反射失败返回 -1，由调用方用 /proc 扫描兜底（见 findEnginePid）。
     */
    public static int pidOf(Process p) {
        if (p == null) return -1;
        try {
            Method m = p.getClass().getMethod("pid");
            int pid = numberToPid(m.invoke(p));
            if (pid > 0) return pid;
        } catch (Throwable ignored) {}
        try {
            Method m = Process.class.getMethod("pid");
            int pid = numberToPid(m.invoke(p));
            if (pid > 0) return pid;
        } catch (Throwable ignored) {}
        return -1;
    }

    private static int numberToPid(Object v) {
        if (!(v instanceof Number)) return -1;
        long l = ((Number) v).longValue();
        if (l <= 0L || l > Integer.MAX_VALUE) return -1;
        return (int) l;
    }

    /**
     * 在 procRoot 下找引擎 node 进程：同 uid + cmdline 含 bin.js / " web" / "--port <port>"。
     * 优先直接子进程（ppid == selfPid），找不到再退而求其次（CoreService 重启后可能是孤儿）。
     */
    public static int findEnginePid(File procRoot, int selfPid, int selfUid, int enginePort) {
        if (procRoot == null || enginePort <= 0) return -1;
        File[] kids;
        try {
            kids = procRoot.listFiles();
        } catch (Throwable t) {
            return -1;
        }
        if (kids == null) return -1;
        String portNeedle = "--port " + enginePort;
        int fallback = -1;
        for (int i = 0; i < kids.length; i++) {
            File d = kids[i];
            String name = d == null ? null : d.getName();
            if (name == null || name.isEmpty() || !Character.isDigit(name.charAt(0))) continue;
            int pid;
            try { pid = Integer.parseInt(name); } catch (Throwable t) { continue; }
            if (pid == selfPid) continue;
            if (selfUid >= 0 && !sameUid(procRoot, pid, selfUid)) continue;
            String cmd = readProcCmdline(procRoot, pid);
            if (cmd == null || cmd.isEmpty()) continue;
            if (cmd.indexOf("bin.js") < 0) continue;
            if (cmd.indexOf(" web") < 0) continue;
            if (cmd.indexOf(portNeedle) < 0) continue;
            if (selfPid > 0 && readPpid(procRoot, pid) == selfPid) return pid;
            if (fallback < 0) fallback = pid;
        }
        return fallback;
    }

    /** 记录一次故障快照；返回 JSON 文件（失败返回 null，不抛异常）。 */
    public static File record(Request req) {
        if (req == null || req.filesDir == null) return null;
        try {
            File dir = new File(req.filesDir, "diag");
            if (!dir.isDirectory() && !dir.mkdirs()) return null;
            long now = req.now > 0L ? req.now : System.currentTimeMillis();
            String stamp = new SimpleDateFormat("yyyyMMdd-HHmmss-SSS", Locale.US).format(new Date(now));
            File procRoot = req.procRoot == null ? new File("/proc") : req.procRoot;

            int pid = req.pid;
            if (pid <= 0 && req.selfPid > 0 && req.enginePort > 0) {
                try {
                    pid = findEnginePid(procRoot, req.selfPid, req.selfUid, req.enginePort);
                } catch (Throwable ignored) {
                    pid = -1;
                }
            }
            boolean alive = req.processAlive;

            Map<String, Object> o = new LinkedHashMap<String, Object>();
            o.put("recordedAt", Long.valueOf(now));
            o.put("recordedAtText", new SimpleDateFormat("yyyy-MM-dd HH:mm:ss.SSS", Locale.US).format(new Date(now)));
            o.put("reason", req.reason == null ? "" : req.reason);
            o.put("enginePort", Integer.valueOf(req.enginePort));
            o.put("pid", Integer.valueOf(pid));
            o.put("processAlive", Boolean.valueOf(alive));
            o.put("everUp", Boolean.valueOf(req.everUp));
            o.put("spawnAt", Long.valueOf(req.spawnAt));
            o.put("spawnAgeMs", Long.valueOf(req.spawnAt > 0L ? now - req.spawnAt : -1L));
            if (req.state != null) {
                Map<String, Object> st = new LinkedHashMap<String, Object>();
                st.put("lastState", req.state.state == null ? "" : req.state.state);
                st.put("lastReason", req.state.reason == null ? "" : req.state.reason);
                st.put("halted", Boolean.valueOf(req.state.halted));
                st.put("respawnCount", Integer.valueOf(req.state.respawnCount));
                st.put("lastReadyAt", Long.valueOf(req.state.lastReadyAt));
                st.put("consecutiveFailures", Integer.valueOf(req.state.consecutiveFailures));
                o.put("engineState", st);
            }

            // ---- CPU / 线程：两次采样，算增量 ----
            long[] s1 = pid > 0 ? readProcStat(procRoot, pid) : null;
            if (s1 != null) {
                o.put("utimeTicks", Long.valueOf(s1[0]));
                o.put("stimeTicks", Long.valueOf(s1[1]));
                o.put("threadCount", Long.valueOf(s1[2]));
                o.put("rssPages", Long.valueOf(s1[3]));
            }
            List<Object> threads = pid > 0 ? readThreads(procRoot, pid) : new ArrayList<Object>();
            o.put("threads", threads);
            Map<String, Object> procMem = pid > 0 ? readProcMem(procRoot, pid) : new LinkedHashMap<String, Object>();
            o.put("procStatusMem", procMem);

            long windowMs = req.sampleWindowMs;
            if (s1 != null && pid > 0 && windowMs > 0L) {
                try {
                    if (req.sleeper != null) req.sleeper.sleep(windowMs);
                    else Thread.sleep(windowMs);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                }
                long[] s2 = readProcStat(procRoot, pid);
                if (s2 != null) {
                    long dUtime = s2[0] - s1[0];
                    long dStime = s2[1] - s1[1];
                    long dTicks = dUtime + dStime;
                    o.put("sampleWindowMs", Long.valueOf(windowMs));
                    o.put("utimeTicksDelta", Long.valueOf(dUtime));
                    o.put("stimeTicksDelta", Long.valueOf(dStime));
                    o.put("cpuTicksDelta", Long.valueOf(dTicks));
                    long pct = Math.round(Math.max(0L, dTicks) * 100.0 * 1000.0 / CLK_TCK / windowMs);
                    o.put("cpuPercentApprox", Long.valueOf(pct));
                    o.put("threadCountAfter", Long.valueOf(s2[2]));
                }
            }

            // ---- 内存 ----
            o.put("meminfoHead", headLines(new File(procRoot, "meminfo"), 5));

            // ---- 日志尾部（引擎日志只取本次 spawn 之后的内容） ----
            o.put("engineLogOffset", Long.valueOf(req.engineLogOffset));
            o.put("engineLogTail", tailLines(new File(req.filesDir, "dsh-web.log"),
                    ENGINE_TAIL_LINES, req.engineLogOffset));
            o.put("shellLogTail", tailLines(new File(dir, "shell.log"), DIAG_TAIL_LINES, -1L));
            o.put("bridgeLogTail", tailLines(new File(dir, "bridge.log"), DIAG_TAIL_LINES, -1L));

            File snapshot = new File(dir, "engine-fault-" + stamp + ".json");
            FileOutputStream out = new FileOutputStream(snapshot, false);
            try {
                out.write(MiniJson.stringify(o).getBytes("UTF-8"));
                out.flush();
            } finally {
                try { out.close(); } catch (Throwable ignored) {}
            }

            appendFaultSummary(dir, now, req.reason, pid, alive, s1, snapshot.getName(), req.state);
            rotateSnapshots(dir);
            return snapshot;
        } catch (Throwable t) {
            return null;
        }
    }

    private static void appendFaultSummary(File dir, long now, String reason, int pid, boolean alive,
                                           long[] s1, String snapshotName, StateSnap state) {
        try {
            File f = new File(dir, "engine-fault.log");
            rotateIfBig(f, FAULT_LOG_MAX_BYTES, new File(dir, "engine-fault.old.log"));
            String line = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss.SSS", Locale.US).format(new Date(now))
                    + " reason=" + (reason == null ? "" : reason)
                    + " pid=" + pid
                    + " alive=" + alive
                    + (s1 != null ? " utime=" + s1[0] + " stime=" + s1[1] + " threads=" + s1[2] : "")
                    + (state != null ? " consecutive=" + state.consecutiveFailures
                    + " halted=" + state.halted : "")
                    + " snapshot=" + snapshotName + "\n";
            FileOutputStream out = new FileOutputStream(f, true);
            try { out.write(line.getBytes("UTF-8")); out.flush(); } finally { out.close(); }
        } catch (Throwable ignored) {}
    }

    static void rotateIfBig(File f, long maxBytes, File old) {
        try {
            if (f.isFile() && f.length() > maxBytes) {
                if (old.exists()) old.delete();
                f.renameTo(old);
            }
        } catch (Throwable ignored) {}
    }

    static void rotateSnapshots(File dir) {
        try {
            File[] files = dir.listFiles();
            if (files == null) return;
            List<File> snaps = new ArrayList<File>();
            for (int i = 0; i < files.length; i++) {
                String n = files[i].getName();
                if (n.startsWith("engine-fault-") && n.endsWith(".json")) snaps.add(files[i]);
            }
            if (snaps.size() <= MAX_SNAPSHOTS) return;
            Collections.sort(snaps, new Comparator<File>() {
                public int compare(File a, File b) { return a.getName().compareTo(b.getName()); }
            });
            for (int i = 0; i < snaps.size() - MAX_SNAPSHOTS; i++) {
                try { snaps.get(i).delete(); } catch (Throwable ignored) {}
            }
        } catch (Throwable ignored) {}
    }

    private static boolean sameUid(File procRoot, int pid, int myUid) {
        try {
            String text = readSmall(new File(procRoot, pid + "/status"), 4096);
            if (text == null) return false;
            String[] lines = text.split("\n");
            for (int i = 0; i < lines.length; i++) {
                if (lines[i].startsWith("Uid:")) {
                    String rest = lines[i].substring(4).trim();
                    // /proc/<pid>/status 的字段常用 tab 分隔，别只按空格切。
                    String[] parts = rest.split("\\s+");
                    return parts.length > 0 && Integer.parseInt(parts[0]) == myUid;
                }
            }
            return false;
        } catch (Throwable t) {
            return false;
        }
    }

    private static int readPpid(File procRoot, int pid) {
        try {
            String text = readSmall(new File(procRoot, pid + "/stat"), 4096);
            if (text == null) return -1;
            int close = text.lastIndexOf(')');
            if (close < 0 || close + 2 >= text.length()) return -1;
            String[] f = text.substring(close + 2).trim().split("\\s+");
            return f.length > 1 ? Integer.parseInt(f[1]) : -1;
        } catch (Throwable t) {
            return -1;
        }
    }

    private static String readProcCmdline(File procRoot, int pid) {
        try {
            String text = readSmall(new File(procRoot, pid + "/cmdline"), 2048);
            if (text == null) return "";
            return text.replace('\0', ' ');
        } catch (Throwable t) {
            return "";
        }
    }

    /**
     * /proc/&lt;pid&gt;/stat → {utime(14), stime(15), num_threads(20), rss(24)}。
     * 注意 comm 字段可能含空格与括号，必须从最后一个 ')' 之后开始切分。
     */
    static long[] readProcStat(File procRoot, int pid) {
        try {
            String text = readSmall(new File(procRoot, pid + "/stat"), 4096);
            if (text == null) return null;
            int close = text.lastIndexOf(')');
            if (close < 0 || close + 2 >= text.length()) return null;
            String[] f = text.substring(close + 2).trim().split("\\s+");
            // f[0] 是 field3(state)；field14 bound = 14 - 3 = 11
            if (f.length < 22) return null;
            long utime = parseLong(f[11]);
            long stime = parseLong(f[12]);
            long threads = parseLong(f[17]);
            long rss = parseLong(f[21]);
            return new long[]{utime, stime, threads, rss};
        } catch (Throwable t) {
            return null;
        }
    }

    private static final class ThreadRow {
        final long tid;
        final String name;
        final long utime;
        final long stime;

        ThreadRow(long tid, String name, long utime, long stime) {
            this.tid = tid;
            this.name = name;
            this.utime = utime;
            this.stime = stime;
        }
    }

    /** 每个线程：tid + comm + utime/stime，按 CPU 总和降序取前 32。 */
    private static List<Object> readThreads(File procRoot, int pid) {
        List<Object> arr = new ArrayList<Object>();
        try {
            File[] tasks = new File(procRoot, pid + "/task").listFiles();
            if (tasks == null) return arr;
            List<ThreadRow> rows = new ArrayList<ThreadRow>();
            for (int i = 0; i < tasks.length; i++) {
                String tidName = tasks[i].getName();
                int tid;
                try { tid = Integer.parseInt(tidName); } catch (Throwable t) { continue; }
                try {
                    String text = readSmall(new File(tasks[i], "stat"), 4096);
                    if (text == null) continue;
                    int open = text.indexOf('(');
                    int close = text.lastIndexOf(')');
                    String comm = (open >= 0 && close > open) ? text.substring(open + 1, close) : "";
                    String[] f = text.substring(close + 2).trim().split("\\s+");
                    if (f.length < 13) continue;
                    long utime = parseLong(f[11]);
                    long stime = parseLong(f[12]);
                    rows.add(new ThreadRow(tid, comm, utime, stime));
                } catch (Throwable ignored) {}
            }
            Collections.sort(rows, new Comparator<ThreadRow>() {
                public int compare(ThreadRow a, ThreadRow b) {
                    return Long.compare(b.utime + b.stime, a.utime + a.stime);
                }
            });
            for (int i = 0; i < Math.min(rows.size(), 32); i++) {
                ThreadRow r = rows.get(i);
                Map<String, Object> t = new LinkedHashMap<String, Object>();
                t.put("tid", Long.valueOf(r.tid));
                t.put("name", r.name);
                t.put("utime", Long.valueOf(r.utime));
                t.put("stime", Long.valueOf(r.stime));
                arr.add(t);
            }
        } catch (Throwable ignored) {}
        return arr;
    }

    private static final String[] PROC_MEM_KEYS = {
            "VmPeak", "VmSize", "VmRSS", "VmHWM", "RssAnon", "RssFile", "RssShmem", "Threads"
    };

    /** /proc/&lt;pid&gt;/status 里的进程级内存字段（单位 kB，Threads 是线程数）。 */
    private static Map<String, Object> readProcMem(File procRoot, int pid) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        try {
            String text = readSmall(new File(procRoot, pid + "/status"), 16384);
            if (text == null) return out;
            String[] lines = text.split("\n");
            for (int i = 0; i < lines.length; i++) {
                String line = lines[i];
                int colon = line.indexOf(':');
                if (colon <= 0) continue;
                String key = line.substring(0, colon).trim();
                boolean wanted = false;
                for (int k = 0; k < PROC_MEM_KEYS.length; k++) {
                    if (PROC_MEM_KEYS[k].equals(key)) { wanted = true; break; }
                }
                if (!wanted) continue;
                String rest = line.substring(colon + 1).trim();
                int sp = rest.indexOf(' ');
                String num = sp < 0 ? rest : rest.substring(0, sp);
                try {
                    out.put(key, Long.valueOf(Long.parseLong(num)));
                } catch (Throwable ignored) {}
            }
        } catch (Throwable ignored) {}
        return out;
    }

    private static long parseLong(String s) {
        try { return Long.parseLong(s.trim()); } catch (Throwable t) { return 0L; }
    }

    static String readSmall(File f, int max) {
        FileInputStream in = null;
        try {
            in = new FileInputStream(f);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[1024];
            int n;
            int total = 0;
            while ((n = in.read(buf)) > 0 && total < max) {
                int take = Math.min(n, max - total);
                out.write(buf, 0, take);
                total += take;
            }
            return new String(out.toByteArray(), "UTF-8");
        } catch (Throwable t) {
            return null;
        } finally {
            try { if (in != null) in.close(); } catch (Throwable ignored) {}
        }
    }

    /** 文件前 maxLines 行（/proc/meminfo 这类头部信息）。 */
    static String headLines(File f, int maxLines) {
        if (f == null || !f.isFile()) return "";
        try {
            String text = readSmall(f, 8192);
            if (text == null) return "";
            text = sanitize(text);
            String[] lines = text.split("\n", -1);
            StringBuilder sb = new StringBuilder();
            int count = 0;
            for (int i = 0; i < lines.length && count < maxLines; i++) {
                sb.append(lines[i]);
                count++;
                if (count < maxLines && i < lines.length - 1) sb.append('\n');
            }
            return sb.toString();
        } catch (Throwable t) {
            return "";
        }
    }

    /**
     * 取文件尾部最多 maxLines 行。fromOffset &lt; 0 表示整份文件的尾部；
     * fromOffset &gt;= 0 时只读该偏移之后的内容（流式日志取本次 spawn 之后的行），
     * 并从第一个换行后开始，避免半行。
     */
    static String tailLines(File f, int maxLines, long fromOffset) {
        if (f == null || !f.isFile() || f.length() == 0 || maxLines <= 0) return "";
        RandomAccessFile raf = null;
        try {
            raf = new RandomAccessFile(f, "r");
            long len = raf.length();
            long floor = fromOffset < 0L ? 0L : Math.min(fromOffset, len);
            long start = Math.max(floor, len - TAIL_MAX_BYTES);
            int want = (int) Math.max(0L, len - start);
            if (want == 0) return "";
            byte[] buf = new byte[want];
            raf.seek(start);
            raf.readFully(buf);
            String text = sanitize(new String(buf, "UTF-8"));
            if (start > floor) {
                // 从尾部窗口中间开始读时，首行可能不完整，丢弃到第一个换行之后。
                int nl = text.indexOf('\n');
                if (nl >= 0) text = text.substring(nl + 1);
            }
            String[] lines = text.split("\n", -1);
            if (lines.length <= maxLines) return text;
            StringBuilder sb = new StringBuilder();
            for (int i = lines.length - maxLines; i < lines.length; i++) {
                sb.append(lines[i]);
                if (i < lines.length - 1) sb.append('\n');
            }
            return sb.toString();
        } catch (Throwable t) {
            return "";
        } finally {
            try { if (raf != null) raf.close(); } catch (Throwable ignored) {}
        }
    }

    private static String sanitize(String text) {
        if (text == null) return "";
        StringBuilder sb = new StringBuilder(text.length());
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c == '\n' || c == '\r' || c == '\t' || c >= 0x20) sb.append(c);
        }
        return sb.toString();
    }
}

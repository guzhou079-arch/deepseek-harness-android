package com.deepseek.harness.app;

import android.content.Context;
import android.os.Process;

import java.io.File;
import java.io.FileInputStream;

/**
 * 找/清残留引擎进程的独立实现（旧壳 MainActivity.findEnginePid/killEngineNow）。
 * 为什么不只靠 Process 句柄：安装包/系统杀进程会留下孤儿 node 占着引擎端口，
 * 新进程 listen EADDRINUSE；句柄丢了就永远停不掉旧引擎。
 *
 * 认人条件：同 uid + cmdline 同时含 bin.js、web、--port <enginePort>。
 */
public final class EngineProcess {

    private EngineProcess() {}

    public static int findEnginePid(Context ctx, int enginePort) {
        File[] kids;
        try {
            kids = new File("/proc").listFiles();
        } catch (Throwable t) {
            return -1;
        }
        if (kids == null) return -1;
        int self = Process.myPid();
        int myUid = Process.myUid();
        String portNeedle = "--port " + enginePort;
        for (int i = 0; i < kids.length; i++) {
            File d = kids[i];
            String name = d.getName();
            if (name == null || name.isEmpty() || !Character.isDigit(name.charAt(0))) continue;
            int pid;
            try { pid = Integer.parseInt(name); } catch (Throwable t) { continue; }
            if (pid == self) continue;
            if (!sameUid(pid, myUid)) continue;
            String cmd = readProcCmdline(pid);
            if (cmd == null || cmd.length() == 0) continue;
            if (cmd.indexOf("bin.js") < 0) continue;
            if (cmd.indexOf(" web") < 0) continue;
            if (cmd.indexOf(portNeedle) < 0) continue;
            return pid;
        }
        return -1;
    }

    /**
     * SIGTERM（让 node 释放端口）→ 最多等 6 秒 → 还在就 SIGKILL。
     * 必须在后台线程调用（内部有等待）。
     */
    public static void reap(Context ctx, int enginePort, java.lang.Process owned) {
        int pid = findEnginePid(ctx, enginePort);
        if (pid > 0) {
            try { Process.sendSignal(pid, 15); } catch (Throwable ignored) {}
        }
        if (owned != null) {
            try { owned.destroy(); } catch (Throwable ignored) {}
        }
        long deadline = System.currentTimeMillis() + 6_000L;
        while (System.currentTimeMillis() < deadline) {
            if (findEnginePid(ctx, enginePort) <= 0) break;
            try { Thread.sleep(200); } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            }
        }
        int still = findEnginePid(ctx, enginePort);
        if (still > 0) {
            try { Process.killProcess(still); } catch (Throwable ignored) {}
            try { Thread.sleep(600); } catch (InterruptedException ignored) {}
        }
    }

    private static String readProcCmdline(int pid) {
        FileInputStream in = null;
        try {
            in = new FileInputStream("/proc/" + pid + "/cmdline");
            byte[] buf = new byte[2048];
            int n = in.read(buf);
            if (n <= 0) return "";
            for (int i = 0; i < n; i++) if (buf[i] == 0) buf[i] = ' ';
            return new String(buf, 0, n, "UTF-8");
        } catch (Throwable t) {
            return null;
        } finally {
            try { if (in != null) in.close(); } catch (Throwable ignored) {}
        }
    }

    /** /proc/<pid>/status 的 Uid 行第一列（真实 uid），读不到按不同 uid 处理（不误杀）。 */
    private static boolean sameUid(int pid, int myUid) {
        FileInputStream in = null;
        try {
            in = new FileInputStream("/proc/" + pid + "/status");
            byte[] buf = new byte[2048];
            int n = in.read(buf);
            if (n <= 0) return false;
            String text = new String(buf, 0, n, "UTF-8");
            String[] lines = text.split("\n");
            for (int i = 0; i < lines.length; i++) {
                if (lines[i].startsWith("Uid:")) {
                    String rest = lines[i].substring(4).trim();
                    int sp = rest.indexOf(' ');
                    String first = sp < 0 ? rest : rest.substring(0, sp);
                    return Integer.parseInt(first) == myUid;
                }
            }
            return false;
        } catch (Throwable t) {
            return false;
        } finally {
            try { if (in != null) in.close(); } catch (Throwable ignored) {}
        }
    }
}

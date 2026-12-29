package com.deepseek.harness.platform;

import android.content.Context;
import android.content.pm.PackageManager;
import android.os.ParcelFileDescriptor;

import com.deepseek.harness.app.PrivilegeStatus;

import moe.shizuku.server.IRemoteProcess;
import moe.shizuku.server.IShizukuService;
import rikka.shizuku.Shizuku;

import java.io.InputStream;

/**
 * /shell 的 Android 实现：优先 App 进程内 Shizuku API（不走 rish 子进程——ColorOS 会冻结
 * Shizuku 应用导致 rish 超时），root su 作为备用。
 *
 * Shizuku 的服务端接口（moe.shizuku.server.IShizukuService / IRemoteProcess）直接按随包的
 * AIDL 编译；newProcess 的第三个参数是工作目录 String，不是 String[]。调用点必须和 AIDL
 * 保持同一签名，不能再用反射猜签名。
 */
public final class AndroidShellExecutor implements ShellExecutor {

    private static final int MAX_OUTPUT = 8000;
    private final Context app;
    private long lastRootProbeAt = 0L;
    private PrivilegeStatus rootProbe;
    private static final long ROOT_PROBE_TTL_MS = 30_000L;

    public AndroidShellExecutor(Context context) {
        this.app = context.getApplicationContext();
    }

    /** 通道探测可能阻塞，必须在探测后复核目标。输入不是幂等操作，不能换通道重放。 */
    Outcome runOnce(String command, int timeoutMs, java.util.concurrent.Callable<Boolean> ready) throws Exception {
        boolean shizuku = shizukuAvailable();
        PrivilegeStatus probe = shizuku ? null : rootStatus();
        if (!shizuku && (probe == null || !probe.rootAvailable)) return new Outcome(false, -1, "", "", false, "无可用特权通道");
        if (!ready.call()) return null;
        return shizuku ? viaShizuku(command, timeoutMs) : viaRoot(probe.suPath, command, timeoutMs);
    }

    public Outcome run(String command, int timeoutMs) {
        boolean shizuku = shizukuAvailable();
        Outcome shizukuOutcome = null;
        if (shizuku) {
            shizukuOutcome = viaShizuku(command, timeoutMs);
            if (shizukuOutcome != null && shizukuOutcome.error == null) return shizukuOutcome;
        }
        PrivilegeStatus probe = rootStatus();
        if (probe != null && probe.rootAvailable) {
            Outcome root = viaRoot(probe.suPath, command, timeoutMs);
            if (root != null) return root;
        }
        if (shizukuOutcome != null) return shizukuOutcome;
        return new Outcome(false, -1, "", "", false,
                "Shizuku 未授权且 root 不可用（App 内 pingBinder/checkSelfPermission 与 su 探测都失败）");
    }

    private boolean shizukuAvailable() {
        try {
            return rikka.shizuku.Shizuku.pingBinder()
                    && rikka.shizuku.Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private synchronized PrivilegeStatus rootStatus() {
        long now = System.currentTimeMillis();
        if (rootProbe == null || now - lastRootProbeAt > ROOT_PROBE_TTL_MS) {
            try {
                rootProbe = PrivilegeStatus.probe(app);
            } catch (Throwable ignored) {
                rootProbe = null;
            }
            lastRootProbeAt = now;
        }
        return rootProbe;
    }

    // ---- Shizuku（反射） ----

    private Outcome viaShizuku(String command, int timeoutMs) {
        IRemoteProcess proc = null;
        try {
            IShizukuService service = IShizukuService.Stub.asInterface(Shizuku.getBinder());
            if (service == null) return new Outcome(false, -1, "", "", false, "Shizuku service 为空");
            proc = service.newProcess(new String[]{"/system/bin/sh", "-c", command}, null, null);
            if (proc == null) return new Outcome(false, -1, "", "", false, "Shizuku newProcess 返回空");

            final StringBuilder out = new StringBuilder();
            final StringBuilder err = new StringBuilder();
            InputStream stdout = autoClose(proc, true);
            InputStream stderr = autoClose(proc, false);
            Thread to = pump(stdout, out, "priv-out");
            Thread te = pump(stderr, err, "priv-err");
            final int[] code = {-1};
            final IRemoteProcess waitProc = proc;
            Thread waiter = new Thread(new Runnable() {
                public void run() {
                    try {
                        code[0] = waitProc.waitFor();
                    } catch (Throwable ignored) {
                    }
                }
            }, "priv-wait");
            waiter.start();
            waiter.join(timeoutMs);
            if (waiter.isAlive()) {
                try { proc.destroy(); } catch (Throwable ignored) {}
                waiter.join(1500);
                joinQuietly(to);
                joinQuietly(te);
                return new Outcome(false, -1, clip(out), clip(err), true, null);
            }
            joinQuietly(to);
            joinQuietly(te);
            return new Outcome(code[0] == 0, code[0], clip(out), clip(err), false, null);
        } catch (Throwable failure) {
            if (proc != null) {
                try { proc.destroy(); } catch (Throwable ignored) {}
            }
            return new Outcome(false, -1, "", "", false, "Shizuku 执行失败：" + rootMessage(failure));
        }
    }

    private static InputStream autoClose(IRemoteProcess proc, boolean stdout) throws Exception {
        ParcelFileDescriptor value = stdout ? proc.getInputStream() : proc.getErrorStream();
        return value == null ? null : new ParcelFileDescriptor.AutoCloseInputStream(value);
    }

    private static Thread pump(final InputStream in, final StringBuilder sb, String name) {
        Thread t = new Thread(new Runnable() {
            public void run() {
                if (in == null) return;
                try {
                    byte[] buf = new byte[4096];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        if (sb.length() < 65536) sb.append(new String(buf, 0, n, "UTF-8"));
                    }
                } catch (Throwable ignored) {
                } finally {
                    try { in.close(); } catch (Throwable ignored) {}
                }
            }
        }, name);
        t.setDaemon(true);
        t.start();
        return t;
    }

    // ---- root su 备用 ----

    private Outcome viaRoot(String suPath, String command, int timeoutMs) {
        Process process = null;
        try {
            ProcessBuilder pb = new ProcessBuilder(suPath, "-c", command);
            process = pb.start();
            final StringBuilder out = new StringBuilder();
            final StringBuilder err = new StringBuilder();
            Thread to = pump(process.getInputStream(), out, "root-out");
            Thread te = pump(process.getErrorStream(), err, "root-err");
            final Process p = process;
            final int[] code = {-1};
            Thread waiter = new Thread(new Runnable() {
                public void run() {
                    try { code[0] = p.waitFor(); } catch (Throwable ignored) {}
                }
            }, "root-wait");
            waiter.start();
            waiter.join(timeoutMs);
            if (waiter.isAlive()) {
                try { process.destroy(); } catch (Throwable ignored) {}
                waiter.join(1500);
                joinQuietly(to);
                joinQuietly(te);
                return new Outcome(false, -1, clip(out), clip(err), true, null);
            }
            joinQuietly(to);
            joinQuietly(te);
            return new Outcome(code[0] == 0, code[0], clip(out), clip(err), false, null);
        } catch (Throwable failure) {
            if (process != null) {
                try { process.destroy(); } catch (Throwable ignored) {}
            }
            return new Outcome(false, -1, "", "", false, "root 执行失败：" + rootMessage(failure));
        }
    }

    private static void joinQuietly(Thread t) {
        try {
            if (t != null) t.join(800);
        } catch (Throwable ignored) {
        }
    }

    private static String clip(StringBuilder sb) {
        String s = sb.toString().trim();
        return s.length() > MAX_OUTPUT ? s.substring(0, MAX_OUTPUT) : s;
    }

    private static String rootMessage(Throwable t) {
        Throwable cur = t;
        while (cur.getCause() != null && cur.getCause() != cur) cur = cur.getCause();
        String m = cur.getMessage();
        return cur.getClass().getSimpleName() + (m == null ? "" : ": " + m);
    }

}

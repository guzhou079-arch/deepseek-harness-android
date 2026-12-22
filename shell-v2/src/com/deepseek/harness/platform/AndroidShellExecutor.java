package com.deepseek.harness.platform;

import android.content.Context;
import android.content.pm.PackageManager;
import android.os.ParcelFileDescriptor;

import com.deepseek.harness.app.PrivilegeStatus;

import java.io.InputStream;
import java.lang.reflect.Method;

/**
 * /shell 的 Android 实现：优先 App 进程内 Shizuku API（不走 rish 子进程——ColorOS 会冻结
 * Shizuku 应用导致 rish 超时），root su 作为备用。
 *
 * Shizuku 的服务端接口（moe.shizuku.server.IShizukuService / IRemoteProcess）用反射调用：
 * 壳的编译检查只带 android.jar + 极简 Shizuku 桩，反射让「能编过」与「真机上按 Shizuku API 跑」
 * 解耦；运行时 Shizuku 的类在包里（与原壳同一依赖）。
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
        Object proc = null;
        try {
            Class<?> shizuku = Class.forName("rikka.shizuku.Shizuku");
            Method getBinder = shizuku.getMethod("getBinder");
            Object binder = getBinder.invoke(null);
            if (binder == null) return new Outcome(false, -1, "", "", false, "Shizuku binder 为空");
            Class<?> stub = Class.forName("moe.shizuku.server.IShizukuService$Stub");
            Method asInterface = stub.getMethod("asInterface", Class.forName("android.os.IBinder"));
            Object service = asInterface.invoke(null, binder);
            if (service == null) return new Outcome(false, -1, "", "", false, "Shizuku service 为空");
            Method newProcess = service.getClass().getMethod("newProcess",
                    String[].class, String[].class, String[].class);
            proc = newProcess.invoke(service,
                    new Object[]{new String[]{"/system/bin/sh", "-c", command}, null, null});
            if (proc == null) return new Outcome(false, -1, "", "", false, "Shizuku newProcess 返回空");

            final StringBuilder out = new StringBuilder();
            final StringBuilder err = new StringBuilder();
            InputStream stdout = autoClose(proc, "getInputStream");
            InputStream stderr = autoClose(proc, "getErrorStream");
            Thread to = pump(stdout, out, "priv-out");
            Thread te = pump(stderr, err, "priv-err");
            final int[] code = {-1};
            final Method waitFor = proc.getClass().getMethod("waitFor");
            final Object waitProc = proc;
            Thread waiter = new Thread(new Runnable() {
                public void run() {
                    try {
                        code[0] = ((Integer) waitFor.invoke(waitProc)).intValue();
                    } catch (Throwable ignored) {
                    }
                }
            }, "priv-wait");
            waiter.start();
            waiter.join(timeoutMs);
            if (waiter.isAlive()) {
                try { proc.getClass().getMethod("destroy").invoke(proc); } catch (Throwable ignored) {}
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
                try { proc.getClass().getMethod("destroy").invoke(proc); } catch (Throwable ignored) {}
            }
            return new Outcome(false, -1, "", "", false, "Shizuku 执行失败：" + rootMessage(failure));
        }
    }

    private static InputStream autoClose(Object proc, String method) throws Exception {
        Object value = proc.getClass().getMethod(method).invoke(proc);
        if (value instanceof ParcelFileDescriptor) {
            return new ParcelFileDescriptor.AutoCloseInputStream((ParcelFileDescriptor) value);
        }
        if (value instanceof InputStream) return (InputStream) value;
        return null;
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

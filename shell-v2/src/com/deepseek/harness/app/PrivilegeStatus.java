package com.deepseek.harness.app;

import android.content.Context;
import android.content.pm.PackageManager;

import java.io.File;
import java.io.InputStream;

/**
 * 探测 Shizuku / root 是否可用，只用于引擎 env（SHIZUKU_AVAILABLE / ROOT_AVAILABLE / ROOT_SU）
 * 与后续平台桥的开关；本类不执行任何命令、不申请权限。
 * 判据与旧壳 MainActivity.shizukuAvailable()/RootShell.probe() 一致：pingBinder + 已授权；
 * su 以 `su -c id` 退出码 0 为准。
 */
public final class PrivilegeStatus {

    private static final long PROBE_TIMEOUT_MS = 3_000L;
    private static final String[] SU_CANDIDATES = {
            "su", "/system/bin/su", "/system/xbin/su", "/sbin/su",
            "/vendor/bin/su", "/vendor/xbin/su", "/su/bin/su"
    };

    public final boolean shizukuAvailable;
    public final boolean rootAvailable;
    public final String suPath;

    private PrivilegeStatus(boolean shizukuAvailable, boolean rootAvailable, String suPath) {
        this.shizukuAvailable = shizukuAvailable;
        this.rootAvailable = rootAvailable;
        this.suPath = suPath;
    }

    public static PrivilegeStatus probe(Context ctx) {
        boolean shizuku = false;
        try {
            shizuku = rikka.shizuku.Shizuku.pingBinder()
                    && rikka.shizuku.Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED;
        } catch (Throwable ignored) {
            // 没装 Shizuku / binder 未就绪：按不可用处理
        }
        String found = "su";
        boolean root = false;
        for (int i = 0; i < SU_CANDIDATES.length; i++) {
            String resolved = resolve(SU_CANDIDATES[i]);
            if (resolved == null) continue;
            if (probeSu(resolved)) {
                root = true;
                found = resolved;
                break;
            }
        }
        return new PrivilegeStatus(shizuku, root, found);
    }

    private static String resolve(String candidate) {
        if (!"su".equals(candidate)) {
            File f = new File(candidate);
            return f.isFile() ? f.getAbsolutePath() : null;
        }
        String path = System.getenv("PATH");
        if (path != null) {
            String[] dirs = path.split(File.pathSeparator);
            for (int i = 0; i < dirs.length; i++) {
                if (dirs[i] == null || dirs[i].length() == 0) continue;
                File f = new File(dirs[i], "su");
                if (f.isFile()) return f.getAbsolutePath();
            }
        }
        return null;
    }

    private static boolean probeSu(String executable) {
        Process p = null;
        try {
            p = new ProcessBuilder(executable, "-c", "id").redirectErrorStream(true).start();
            InputStream in = p.getInputStream();
            long deadline = System.currentTimeMillis() + PROBE_TIMEOUT_MS;
            while (System.currentTimeMillis() < deadline) {
                try {
                    byte[] buf = new byte[256];
                    while (in.available() > 0) {
                        if (in.read(buf) < 0) break;
                    }
                    int code = p.exitValue();
                    return code == 0;
                } catch (IllegalThreadStateException alive) {
                    try { Thread.sleep(50); } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        return false;
                    }
                }
            }
            return false;
        } catch (Throwable t) {
            return false;
        } finally {
            if (p != null) {
                try { p.destroy(); } catch (Throwable ignored) {}
            }
        }
    }
}

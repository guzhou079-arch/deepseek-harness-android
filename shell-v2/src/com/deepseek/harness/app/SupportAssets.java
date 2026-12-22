package com.deepseek.harness.app;

import android.content.Context;
import android.system.Os;
import android.util.Log;

import com.deepseek.harness.diag.FaultRecorder;
import com.deepseek.harness.platform.VscreenCoreSpec;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;

/**
 * 随包附件的落盘（rish dex / 虚拟屏 core jar）。
 *
 * 旧壳在启动时从 assets 提取，新壳也必须做：新壳 /shell 走 Shizuku/root 反射不依赖 rish，
 * 但插件仍会读 SHIZUKU_DEX；虚拟屏 core 需要 jar 才能被 app_process 拉起。
 *
 * 失败只记日志、不抛异常：附件缺失不能让引擎起不来。
 */
public final class SupportAssets {

    private static final String TAG = "SupportAssets";
    private static final String RISH_ASSET = "rish_shizuku.dex";
    private static final String VSCREEN_ASSET = "vscreen_shizuku.jar";

    private SupportAssets() {}

    /** assets/rish_shizuku.dex → files/rish/rish_shizuku.dex（0444：Android 14+ 拒绝可写 dex）。 */
    public static File ensureRishDex(Context ctx) {
        try {
            File dir = new File(ctx.getFilesDir(), "rish");
            File dex = new File(dir, RISH_ASSET);
            copyAsset(ctx, RISH_ASSET, dex);
            if (!dex.isFile() || dex.length() <= 0) return null;
            secureDex(dex);
            return dex;
        } catch (Throwable t) {
            Log.w(TAG, "ensureRishDex failed", t);
            return null;
        }
    }

    /**
     * assets/vscreen_shizuku.jar → files/vscreen/vscreen_shizuku.jar（App 私有副本）。
     *
     * 只有 sha256 与 VscreenCoreSpec.EXPECTED_JAR_SHA256 一致才返回私有路径；
     * 不匹配/读不到就拒绝并留痕，绝不退回共享存储或旧的私有残留。
     * 外部 /sdcard/<pkgRoot>/vscreen/ 仍同步一份供旧工具读取，但 VscreenCore 不以它为执行源。
     */
    public static File ensureVscreenJar(Context ctx) {
        File internal = null;
        try {
            File dir = new File(ctx.getFilesDir(), "vscreen");
            File jar = new File(dir, VSCREEN_ASSET);
            copyAsset(ctx, VSCREEN_ASSET, jar);
            if (jar.isFile() && jar.length() > 0) internal = jar;
        } catch (Throwable t) {
            Log.w(TAG, "ensureVscreenJar: private copy failed", t);
        }
        if (internal == null || !VscreenCoreSpec.matchesJar(internal)) {
            String actual = internal == null ? "missing" : VscreenCoreSpec.sha256Hex(internal);
            Log.w(TAG, "ensureVscreenJar: rejected sha256=" + actual
                    + " expected=" + VscreenCoreSpec.EXPECTED_JAR_SHA256);
            FaultRecorder.logEvent(ctx, "VSCREEN", "vscreen jar rejected: sha256=" + actual
                    + " expected=" + VscreenCoreSpec.EXPECTED_JAR_SHA256);
            if (internal != null) {
                try { internal.delete(); } catch (Throwable ignored) {}
            }
            return null;
        }
        try {
            File extDir = new File(new File(android.os.Environment.getExternalStorageDirectory(),
                    EngineEnvironment.pkgRoot(ctx)), "vscreen");
            if ((extDir.exists() || extDir.mkdirs()) && extDir.isDirectory()) {
                File ext = new File(extDir, VSCREEN_ASSET);
                if (!copyAsset(ctx, VSCREEN_ASSET, ext)) {
                    Log.w(TAG, "ensureVscreenJar: external mirror copy failed (not used for execution)");
                }
            }
        } catch (Throwable t) {
            Log.w(TAG, "ensureVscreenJar: external mirror failed (not used for execution)", t);
        }
        return internal;
    }

    private static boolean copyAsset(Context ctx, String assetName, File out) {
        File dir = out.getParentFile();
        if (dir == null || !(dir.isDirectory() || dir.mkdirs())) {
            Log.w(TAG, "asset dir unavailable: " + dir);
            return false;
        }
        File tmp = new File(dir, out.getName() + ".tmp-" + android.os.Process.myPid());
        InputStream in = null;
        FileOutputStream fos = null;
        try {
            in = ctx.getAssets().open(assetName);
            fos = new FileOutputStream(tmp);
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) fos.write(buf, 0, n);
            try { fos.getFD().sync(); } catch (Throwable ignored) {}
            fos.close();
            fos = null;
            in.close();
            in = null;
            if (tmp.renameTo(out)) return true;
            if (out.exists() && out.delete() && tmp.renameTo(out)) return true;
            Log.w(TAG, "asset rename failed: " + out);
            return false;
        } catch (Throwable t) {
            Log.w(TAG, "asset copy failed: " + assetName + " -> " + out, t);
            return false;
        } finally {
            if (in != null) try { in.close(); } catch (Throwable ignored) {}
            if (fos != null) try { fos.close(); } catch (Throwable ignored) {}
            if (tmp.exists()) tmp.delete();
        }
    }

    private static void secureDex(File dex) {
        try { Os.chmod(dex.getAbsolutePath(), 0444); } catch (Throwable ignored) {}
        try { dex.setReadable(true, false); dex.setWritable(false, false); } catch (Throwable ignored) {}
    }
}

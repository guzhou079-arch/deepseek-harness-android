package com.deepseek.harness.app;

import android.content.Context;
import android.system.Os;
import android.system.OsConstants;
import android.system.StructStat;

import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.upgrade.FileJournal;
import com.deepseek.harness.upgrade.LinkOps;
import com.deepseek.harness.upgrade.PayloadInstaller;
import com.deepseek.harness.upgrade.PayloadLayout;
import com.deepseek.harness.upgrade.ProfileMigrator;
import com.deepseek.harness.upgrade.UpgradeCoordinator;
import com.deepseek.harness.upgrade.UpgradeStateStore;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 新壳的升级入口（Android 胶水层）：素材来自 assets/payload.zip，路径来自 filesDir，
 * 真正的解包/校验/迁移/回滚逻辑都在纯 Java 的 com.deepseek.harness.upgrade 包里（桌面可测）。
 *
 * 生命周期钩子：
 *   - EngineSupervisor 在拉起引擎前调 ensurePrepared()；失败（含迁移失败）不得启动引擎；
 *   - 引擎首次 READY 调 markReady() 打 known-good 并收敛代数量；
 *   - 看门狗熔断调 tryAutoRollback() 回切上一代 known-good；
 *   - 兜底页可调 rollbackToPrevious()/restoreProfileBackup() 手动恢复。
 */
public final class ShellUpgrade {

    private static final Object LOCK = new Object();
    private static final String ASSET_PAYLOAD = "payload.zip";

    private ShellUpgrade() {}

    public static PayloadLayout layout(Context ctx) {
        return new PayloadLayout(ctx.getFilesDir());
    }

    public static UpgradeCoordinator coordinator(Context ctx) {
        PayloadLayout layout = layout(ctx);
        return new UpgradeCoordinator(layout, new UpgradeStateStore(layout.shellDir()), new AndroidLinkOps());
    }

    /** 幂等；同代同 manifest 且迁移到表尾时快速返回（热启动）。会阻塞，务必在后台线程调。 */
    public static UpgradeCoordinator.PrepareResult ensurePrepared(final Context ctx)
            throws UpgradeCoordinator.Failure {
        synchronized (LOCK) {
            UpgradeCoordinator coord = coordinator(ctx);
            PayloadInstaller.Source source = new PayloadInstaller.Source() {
                public InputStream open() throws IOException {
                    return ctx.getAssets().open(ASSET_PAYLOAD);
                }
            };
            return coord.prepare(source);
        }
    }

    public static boolean markReady(Context ctx) {
        synchronized (LOCK) {
            return coordinator(ctx).markReady();
        }
    }

    /** 引擎熔断时的自动回切：只回到带 .known-good 的上一代。 */
    public static boolean tryAutoRollback(Context ctx, String reason) {
        synchronized (LOCK) {
            return coordinator(ctx).rollbackToPrevious(true, reason == null ? "engine fuse" : reason);
        }
    }

    public static boolean rollbackToPrevious(Context ctx, boolean requireKnownGood, String reason) {
        synchronized (LOCK) {
            return coordinator(ctx).rollbackToPrevious(requireKnownGood, reason);
        }
    }

    public static int restoreProfileBackup(Context ctx) {
        synchronized (LOCK) {
            return coordinator(ctx).restoreLatestProfileBackup();
        }
    }

    public static void clearBlocked(Context ctx) {
        synchronized (LOCK) {
            coordinator(ctx).clearBlocked();
        }
    }

    public static boolean hasActiveGeneration(Context ctx) {
        return layout(ctx).activeGeneration() != null;
    }

    /** 兜底页/诊断用的升级状态（不含 token）。 */
    public static String statusJson(Context ctx) {
        try {
            PayloadLayout layout = layout(ctx);
            UpgradeStateStore.Snapshot st = new UpgradeStateStore(layout.shellDir()).load();
            PayloadLayout.Pointer p = layout.readPointer();
            String active = layout.activeGeneration();
            String profileVersion = "";
            try {
                File vf = new File(layout.dshHome(), ProfileMigrator.VERSION_FILE);
                if (vf.isFile()) profileVersion = com.deepseek.harness.upgrade.UpgradeFiles.readText(vf).trim();
            } catch (Throwable ignored) {}
            File backupDir = st.migrationBackupDir.isEmpty() ? null : new File(st.migrationBackupDir);
            Map<String, Object> m = new LinkedHashMap<String, Object>();
            m.put("ok", Boolean.valueOf(true));
            m.put("activeGeneration", active == null ? "" : active);
            m.put("pointerGeneration", p == null ? "" : p.generation);
            m.put("previousGeneration", p == null ? "" : p.previousGeneration);
            m.put("kernelVersion", p == null ? "" : p.kernelVersion);
            m.put("layoutVersion", Integer.valueOf(p == null ? 0 : p.layoutVersion));
            m.put("profileVersion", profileVersion);
            m.put("appliedGeneration", st.appliedGeneration);
            m.put("lastErrorStage", st.lastErrorStage);
            m.put("lastError", st.lastError.length() > 500 ? st.lastError.substring(0, 500) : st.lastError);
            m.put("knownGoodGeneration", st.knownGoodGeneration);
            m.put("rollbackAvailable", Boolean.valueOf(layout.rollbackCandidate(true) != null));
            m.put("rollbackAnyAvailable", Boolean.valueOf(layout.rollbackCandidate(false) != null));
            m.put("backupAvailable", Boolean.valueOf(backupDir != null && FileJournal.hasJournal(backupDir)));
            m.put("rolledBackFrom", st.rolledBackFrom);
            m.put("blockedGeneration", st.blockedGeneration);
            m.put("blockedReason", st.blockedReason);
            return MiniJson.stringify(m);
        } catch (Throwable t) {
            return "{\"ok\":false,\"error\":\"status unavailable\"}";
        }
    }

    /** Android 侧软链实现：纯 Java 没有 readlink/symlink，走 android.system.Os。 */
    static final class AndroidLinkOps implements LinkOps {
        public boolean isSymlink(File f) {
            try {
                StructStat st = Os.lstat(f.getAbsolutePath());
                return OsConstants.S_ISLNK(st.st_mode);
            } catch (Throwable t) {
                return false;
            }
        }

        public boolean isBrokenSymlink(File f) {
            if (!isSymlink(f)) return false;
            try {
                Os.stat(f.getAbsolutePath());
                return false;
            } catch (Throwable t) {
                return true;
            }
        }

        public String readLink(File f) {
            try {
                return Os.readlink(f.getAbsolutePath());
            } catch (Throwable t) {
                return null;
            }
        }

        public boolean createSymlink(File link, String target) {
            try {
                File parent = link.getParentFile();
                if (parent != null && !parent.isDirectory()) parent.mkdirs();
                Os.symlink(target, link.getAbsolutePath());
                return true;
            } catch (Throwable t) {
                return false;
            }
        }

        public boolean deleteLink(File f) {
            try {
                Os.remove(f.getAbsolutePath());
                return true;
            } catch (Throwable t) {
                return f.delete();
            }
        }
    }
}

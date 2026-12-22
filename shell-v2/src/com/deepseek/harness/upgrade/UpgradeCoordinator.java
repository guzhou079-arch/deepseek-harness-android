package com.deepseek.harness.upgrade;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/**
 * 升级/回滚协调器（纯 Java）：安装 -> profile 迁移 -> dshhome overlay -> 切 current 指针
 * -> 内核软链修复；并在引擎熔断时回切到上一代 known-good、还原 profile 备份。
 *
 * 事务顺序（为什么这样排）：
 *   1. 新代先解到 staging 并校验，失败不动任何现状；
 *   2. 先把 dshhome overlay 与 profile 迁移写进同一个 FileJournal（备份在 files/backup/）；
 *   3. commit 备份后原子写 current 指针；指针写失败就用备份还原；
 *   4. 指针切换成功后，失败不再回滚（否则会出现「指针新、数据旧」），交给引擎看门狗/下层报错。
 * 迁移失败时 current 仍是旧代、profile 已回滚，协调器抛 Failure；调用方不得启动引擎。
 */
public final class UpgradeCoordinator {

    public static final class Failure extends Exception {
        public final String stage;
        public final boolean rollbackAvailable;
        public final File backupDir;

        public Failure(String stage, String message, boolean rollbackAvailable, File backupDir) {
            super(message);
            this.stage = stage;
            this.rollbackAvailable = rollbackAvailable;
            this.backupDir = backupDir;
        }
    }

    public static final class PrepareResult {
        public PayloadInstaller.Outcome outcome;
        public String generation = "";
        public String manifestSha256 = "";
        public String kernelVersion = "";
        public int layoutVersion;
        public boolean changedGeneration;
        public boolean profileMigrated;
        public int profileVersion;
        public File backupDir;
        public final List<String> notes = new ArrayList<String>();
    }

    private final PayloadLayout layout;
    private final UpgradeStateStore stateStore;
    private final LinkOps links;

    public UpgradeCoordinator(PayloadLayout layout, UpgradeStateStore stateStore, LinkOps links) {
        if (layout == null) throw new IllegalArgumentException("layout is null");
        this.layout = layout;
        this.stateStore = stateStore == null ? new UpgradeStateStore(layout.shellDir()) : stateStore;
        this.links = links;
    }

    public PayloadLayout layout() { return layout; }

    public PrepareResult prepare(PayloadInstaller.Source source) throws Failure {
        return prepare(source, null);
    }

    public PrepareResult prepare(PayloadInstaller.Source source, PayloadInstaller.Listener listener) throws Failure {
        UpgradeStateStore.Snapshot st = stateStore.load();
        PayloadInstaller installer = new PayloadInstaller(layout, links);

        // 0. 若 current 丢了但还有 known-good，先把指针修回去（不凭 mtime 猜）。
        if (layout.readPointer() == null) {
            String recovered = layout.recoverActiveGeneration();
            if (recovered != null) {
                PayloadLayout.GenerationInfo ri = layout.inspect(recovered);
                PayloadLayout.Pointer rp = new PayloadLayout.Pointer(recovered, ri.manifestSha256,
                        ri.kernelVersion, ri.layoutVersion, System.currentTimeMillis(), "");
                layout.writePointer(rp);
            }
        }

        // 0.6 无变更快路径：APK 清单字节的 sha256 等于已装当前代的清单 sha、overlay 已应用、profile 在表尾
        //     → 不再解析 3.9MB 清单 JSON（prepare 阻塞 spawn 的主要开销），直接按已装代返回 SKIPPED。
        try {
            PayloadLayout.Pointer fp = layout.readPointer();
            if (fp != null && fp.generation.length() > 0 && fp.manifestSha256.length() > 0) {
                PayloadLayout.GenerationInfo fi = layout.inspect(fp.generation);
                File shipped = new File(layout.genDir(fp.generation), PayloadManifest.FILE_NAME);
                if (fi.complete && fp.manifestSha256.equals(fi.manifestSha256) && shipped.isFile()) {
                    String srcSha = installer.readManifestSha(source);
                    if (srcSha.equals(fp.manifestSha256)
                            && srcSha.equals(UpgradeFiles.sha256Hex(shipped))
                            && fp.generation.equals(st.appliedGeneration)
                            && srcSha.equals(st.appliedManifestSha)) {
                        ProfileMigrator fm = new ProfileMigrator(layout.dshHome(), layout.payloadRoot(),
                                fp.generation, layout.genDir(fp.generation), layout.backupRoot(),
                                ProfileMigrator.standardMigrations(), links);
                        int fv = fm.readVersion();
                        if (fv >= fm.targetVersion()) {
                            PrepareResult fout = new PrepareResult();
                            fout.outcome = PayloadInstaller.Outcome.SKIPPED;
                            fout.generation = fp.generation;
                            fout.manifestSha256 = srcSha;
                            fout.kernelVersion = fp.kernelVersion;
                            fout.layoutVersion = fp.layoutVersion;
                            fout.changedGeneration = false;
                            fout.profileMigrated = false;
                            fout.profileVersion = fv;
                            fout.notes.add("hot start (fast): manifest unchanged, overlay applied, profile at table max");
                            return fout;
                        }
                    }
                }
            }
        } catch (Throwable ignored) {
            // 快路径只省时间；任何异常或不一致都落回下面的完整校验。
        }

        // 0.5 上次回滚拉黑的 generation：只要 current 还在另一代，就不自动再切回去
        // （否则每次冷启动都会把失败代重新装上、又崩一次）。用户点「重试新版」或换新包才解除。
        PayloadManifest peek;
        try {
            peek = installer.readManifest(source);
        } catch (PayloadInstaller.Failure f) {
            recordFailure(st, "INSTALL:" + f.code, f.getMessage());
            throw new Failure("INSTALL:" + f.code, f.getMessage(), hasAnyRollback(), null);
        } catch (IOException e) {
            recordFailure(st, "INSTALL:IO", e.getMessage());
            throw new Failure("INSTALL:IO", String.valueOf(e.getMessage()), hasAnyRollback(), null);
        }
        String activeBefore = layout.activeGeneration();
        boolean blocked = st.blockedGeneration.equals(peek.generation)
                && st.blockedManifestSha.equals(peek.rawSha256);
        boolean failedMarked = layout.inspect(peek.generation).failed;
        if (activeBefore != null && !peek.generation.equals(activeBefore) && (blocked || failedMarked)) {
            PayloadLayout.GenerationInfo ai = layout.inspect(activeBefore);
            if (!blocked) {
                st.blockedGeneration = peek.generation;
                st.blockedManifestSha = peek.rawSha256;
                st.blockedReason = "generation marked failed";
                stateStore.save(st);
            }
            PrepareResult out = new PrepareResult();
            out.outcome = PayloadInstaller.Outcome.SKIPPED;
            out.generation = activeBefore;
            out.manifestSha256 = ai.manifestSha256;
            out.kernelVersion = ai.kernelVersion;
            out.layoutVersion = ai.layoutVersion;
            out.changedGeneration = false;
            out.profileMigrated = false;
            try {
                ProfileMigrator pm = new ProfileMigrator(layout.dshHome(), layout.payloadRoot(),
                        activeBefore, layout.genDir(activeBefore), layout.backupRoot(),
                        ProfileMigrator.standardMigrations(), links);
                out.profileVersion = pm.readVersion();
            } catch (Throwable ignored) {}
            out.notes.add("generation " + peek.generation + " is blocked after rollback; staying on "
                    + activeBefore + " (clear block to retry)");
            return out;
        }

        // 1. 安装/校验新代（同代同 manifest 时不重解）。
        PayloadInstaller.Result ir;
        try {
            ir = installer.install(source, listener);
        } catch (PayloadInstaller.Failure f) {
            recordFailure(st, "INSTALL:" + f.code, f.getMessage());
            throw new Failure("INSTALL:" + f.code, f.getMessage(), hasAnyRollback(), null);
        } catch (IOException e) {
            recordFailure(st, "INSTALL:IO", e.getMessage());
            throw new Failure("INSTALL:IO", String.valueOf(e.getMessage()), hasAnyRollback(), null);
        }
        PayloadManifest manifest = ir.manifest;
        File genDir = ir.genDir;
        String gen = manifest.generation;

        String active = layout.activeGeneration();
        String activeSha = "";
        if (active != null) {
            activeSha = layout.inspect(active).manifestSha256;
        }
        boolean same = gen.equals(active) && manifest.rawSha256.equals(activeSha);
        boolean appliedMatches = gen.equals(st.appliedGeneration)
                && manifest.rawSha256.equals(st.appliedManifestSha);

        ProfileMigrator migrator = new ProfileMigrator(layout.dshHome(), layout.payloadRoot(), gen,
                genDir, layout.backupRoot(), ProfileMigrator.standardMigrations(), links);
        boolean needMigration;
        try {
            needMigration = migrator.readVersion() < migrator.targetVersion();
        } catch (IOException e) {
            recordFailure(st, "MIGRATION:VERSION", e.getMessage());
            throw new Failure("MIGRATION:VERSION", e.getMessage(), hasAnyRollback(), null);
        }

        PrepareResult out = new PrepareResult();
        out.outcome = ir.outcome;
        out.generation = gen;
        out.manifestSha256 = manifest.rawSha256;
        out.kernelVersion = manifest.kernelVersion;
        out.layoutVersion = manifest.layoutVersion;

        if (same && appliedMatches && !needMigration) {
            out.changedGeneration = false;
            out.profileMigrated = false;
            try { out.profileVersion = migrator.readVersion(); } catch (IOException ignored) {}
            out.notes.add("hot start: generation unchanged, overlay applied, profile at table max");
            return out;
        }

        File backupDir = newBackupDir("upgrade-" + gen);
        FileJournal journal = new FileJournal(layout.dshHome(), backupDir);
        ProfileMigrator.Result mr;
        boolean committed = false;
        try {
            if (!appliedMatches) {
                DshHomeOverlay.apply(genDir, manifest, layout.dshHome(), journal);
            }
            mr = migrator.migrateUsing(journal);
            journal.commit(gen, mr.fromVersion, mr.toVersion, mr.appliedIds);
            committed = true;
        } catch (ProfileMigrator.Failure f) {
            journal.rollbackInMemory();
            recordFailure(st, "MIGRATION:" + f.stepId, f.getMessage());
            throw new Failure("MIGRATION:" + f.stepId, f.getMessage(), hasAnyRollback(), backupDir);
        } catch (Throwable t) {
            if (committed) {
                try { FileJournal.restoreFromBackup(backupDir, layout.dshHome()); } catch (Throwable ignored) {}
            } else {
                journal.rollbackInMemory();
            }
            recordFailure(st, "OVERLAY", String.valueOf(t));
            throw new Failure("OVERLAY", String.valueOf(t), hasAnyRollback(), backupDir);
        }

        if (!same) {
            PayloadLayout.Pointer before = layout.readPointer();
            String prev = before == null ? "" : before.generation;
            if (prev.equals(gen)) prev = "";
            if (prev.isEmpty() && before != null && !before.previousGeneration.isEmpty()) {
                prev = before.previousGeneration;
            }
            PayloadLayout.Pointer np = new PayloadLayout.Pointer(gen, manifest.rawSha256,
                    manifest.kernelVersion, manifest.layoutVersion, System.currentTimeMillis(), prev);
            if (!layout.writePointer(np)) {
                try { FileJournal.restoreFromBackup(backupDir, layout.dshHome()); } catch (Throwable ignored) {}
                recordFailure(st, "POINTER", "cannot write current pointer");
                throw new Failure("POINTER", "cannot write current pointer", true, backupDir);
            }
            out.changedGeneration = true;
        }

        // 指针已切；后续步骤失败不整体回滚（链路可自愈，状态文件下次启动会重放幂等的 overlay/migrate）。
        ProfileLinkRepair.Result linkResult = new ProfileLinkRepair.Result();
        if (links != null) {
            try {
                linkResult = ProfileLinkRepair.repair(layout.dshHome(), genDir, links);
            } catch (Throwable t) {
                out.notes.add("link repair failed: " + t);
            }
            if (!linkResult.notes.isEmpty()) out.notes.addAll(linkResult.notes);
        }

        st.appliedGeneration = gen;
        st.appliedManifestSha = manifest.rawSha256;
        st.migrationBackupDir = backupDir.getAbsolutePath();
        st.profileVersionBefore = mr.fromVersion;
        st.lastErrorStage = "";
        st.lastError = "";
        st.lastFailureAt = 0L;
        if (!gen.equals(st.blockedGeneration)) {
            st.blockedGeneration = "";
            st.blockedManifestSha = "";
            st.blockedReason = "";
        }
        if (!gen.equals(st.knownGoodGeneration) && !st.knownGoodGeneration.isEmpty()) {
            // 保留上一代 known-good 记录；当前代要等引擎 READY 后才打标
        }
        stateStore.save(st);

        out.profileMigrated = mr.changed;
        out.profileVersion = mr.toVersion;
        out.backupDir = backupDir;
        out.notes.addAll(mr.notes);
        if (linkResult.created > 0 || linkResult.relinked > 0 || linkResult.pruned > 0) {
            out.notes.add("kernel links: created=" + linkResult.created + " relinked=" + linkResult.relinked
                    + " pruned=" + linkResult.pruned);
        }
        return out;
    }

    /** 引擎首次 READY：给当前代打 known-good，并把代数量收敛到最多 2 个。 */
    public boolean markReady() {
        String gen = layout.activeGeneration();
        if (gen == null) return false;
        boolean ok = layout.markKnownGood(gen);
        if (ok) {
            layout.pruneGenerations();
            UpgradeStateStore.Snapshot st = stateStore.load();
            st.knownGoodGeneration = gen;
            if (gen.equals(st.blockedGeneration)) {
                st.blockedGeneration = "";
                st.blockedManifestSha = "";
                st.blockedReason = "";
            }
            st.lastErrorStage = "";
            st.lastError = "";
            stateStore.save(st);
        }
        return ok;
    }

    public boolean hasRollbackCandidate(boolean requireKnownGood) {
        return layout.rollbackCandidate(requireKnownGood) != null;
    }

    /**
     * 回滚到上一代：还原本次切换时的 profile/overlay 备份 -> 重新应用上一代 overlay
     * -> 标失败 -> 切 current。requireKnownGood=true 用于引擎熔断自动回切。
     */
    public boolean rollbackToPrevious(boolean requireKnownGood, String reason) {
        PayloadLayout.Pointer p = layout.readPointer();
        if (p == null) return false;
        String current = p.generation;
        String candidate = layout.rollbackCandidate(requireKnownGood);
        if (candidate == null) {
            UpgradeStateStore.Snapshot st = stateStore.load();
            recordFailure(st, "ROLLBACK", "no rollback candidate (requireKnownGood=" + requireKnownGood + ")");
            return false;
        }
        UpgradeStateStore.Snapshot st = stateStore.load();
        String restoreNote = "";
        if (!st.migrationBackupDir.isEmpty()) {
            File bdir = new File(st.migrationBackupDir);
            if (FileJournal.hasJournal(bdir)) {
                try {
                    int n = ProfileMigrator.restoreBackup(bdir, layout.dshHome());
                    restoreNote = "profile restored ops=" + n;
                } catch (Throwable t) {
                    restoreNote = "profile restore failed: " + t;
                }
            }
        }
        try {
            PayloadManifest prevManifest = layout.readManifest(candidate);
            DshHomeOverlay.apply(layout.genDir(candidate), prevManifest, layout.dshHome());
        } catch (Throwable t) {
            restoreNote += "; overlay previous failed: " + t;
        }
        layout.markFailed(current, "rolled back to " + candidate + ": " + reason);
        PayloadLayout.GenerationInfo ci = layout.inspect(candidate);
        PayloadLayout.Pointer np = new PayloadLayout.Pointer(candidate, ci.manifestSha256,
                ci.kernelVersion, ci.layoutVersion, System.currentTimeMillis(), "");
        if (!layout.writePointer(np)) {
            recordFailure(st, "ROLLBACK", "cannot write rolled-back pointer");
            return false;
        }
        if (links != null) {
            try {
                ProfileLinkRepair.repair(layout.dshHome(), layout.genDir(candidate), links);
            } catch (Throwable ignored) {}
        }
        st.appliedGeneration = candidate;
        st.appliedManifestSha = ci.manifestSha256;
        st.migrationBackupDir = "";
        st.rolledBackFrom = current;
        st.rolledBackAt = System.currentTimeMillis();
        st.lastErrorStage = "ROLLBACK";
        st.lastError = (reason == null ? "" : reason) + ("".equals(restoreNote) ? "" : " [" + restoreNote + "]");
        st.knownGoodGeneration = ci.knownGood ? candidate : "";
        st.blockedGeneration = current;
        st.blockedManifestSha = p.manifestSha256 == null ? "" : p.manifestSha256;
        st.blockedReason = reason == null ? "" : reason;
        stateStore.save(st);
        return true;
    }

    /** 「重试新版」：解除回滚拉黑，下次 prepare 允许重新切到新 generation。 */
    public void clearBlocked() {
        UpgradeStateStore.Snapshot st = stateStore.load();
        if (!st.blockedGeneration.isEmpty() && PayloadLayout.isValidGenerationId(st.blockedGeneration)) {
            File failed = new File(layout.genDir(st.blockedGeneration), PayloadLayout.FAILED_NAME);
            if (failed.isFile()) failed.delete();
        }
        st.blockedGeneration = "";
        st.blockedManifestSha = "";
        st.blockedReason = "";
        stateStore.save(st);
    }

    /** 手工恢复最近一次 profile/overlay 备份；返回恢复的操作数，-1 表示没有可用备份。 */
    public int restoreLatestProfileBackup() {
        UpgradeStateStore.Snapshot st = stateStore.load();
        if (st.migrationBackupDir.isEmpty()) return -1;
        File bdir = new File(st.migrationBackupDir);
        if (!FileJournal.hasJournal(bdir)) return -1;
        try {
            return ProfileMigrator.restoreBackup(bdir, layout.dshHome());
        } catch (Throwable t) {
            recordFailure(st, "RESTORE", String.valueOf(t));
            return -1;
        }
    }

    public UpgradeStateStore.Snapshot state() {
        return stateStore.load();
    }

    private void recordFailure(UpgradeStateStore.Snapshot st, String stage, String message) {
        st.lastErrorStage = stage == null ? "" : stage;
        st.lastError = message == null ? "" : message;
        st.lastFailureAt = System.currentTimeMillis();
        stateStore.save(st);
    }

    private boolean hasAnyRollback() {
        return layout.rollbackCandidate(false) != null;
    }

    private File newBackupDir(String prefix) {
        File root = layout.backupRoot();
        if (!root.isDirectory() && !root.mkdirs()) {
            throw new IllegalStateException("cannot create backup root: " + root);
        }
        long ts = System.currentTimeMillis();
        File dir = new File(root, prefix + "-" + ts);
        int n = 2;
        while (dir.exists()) dir = new File(root, prefix + "-" + ts + "-" + n++);
        if (!dir.mkdirs()) throw new IllegalStateException("cannot create backup dir: " + dir);
        return dir;
    }
}

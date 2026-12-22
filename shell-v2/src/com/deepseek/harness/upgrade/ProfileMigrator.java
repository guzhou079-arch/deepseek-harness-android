package com.deepseek.harness.upgrade;

import com.deepseek.harness.bridge.MiniJson;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * profile 迁移（读 dshhome/.profile-version，按内嵌迁移表只增不删地执行）。
 *
 * 规则：
 *   - 迁移表条目按 version 单调递增，已发布的条目 id/version 永不改、永不删（只增不删）；
 *   - 每条迁移必须幂等：重复执行结果一致；
 *   - 迁移前把将被改动的文件备份到 files/backup/profile-v<from>-to-v<to>-<ts>/，
 *     任何一条失败按逆序恢复并保持 .profile-version 不变；
 *   - 成功后才写 .profile-version=target；成功后备份仍保留，供 generation 回滚时还原。
 *
 * 旧的一次性脚本（prepare-upgrade-030.sh）只做人工准备；这里把其中可幂等落地的步骤
 * 搬进迁移表，禁止假设「人工已经跑过」。
 */
public final class ProfileMigrator {

    public static final String VERSION_FILE = ".profile-version";
    public static final String RETIRED_AGENT_TEAM_BUNDLE = "@deepseek-ai/dsh-experimental-agent-team-profile";

    public interface Migration {
        int version();

        String id();

        String description();

        void apply(Context ctx) throws Exception;
    }

    public static final class Context {
        public final File dshHome;
        public final File payloadRoot;
        public final String generation;
        public final File genDir;
        public final FileJournal journal;
        public final LinkOps links;
        public final List<String> notes = new ArrayList<String>();

        Context(File dshHome, File payloadRoot, String generation, File genDir,
                FileJournal journal, LinkOps links) {
            this.dshHome = dshHome;
            this.payloadRoot = payloadRoot;
            this.generation = generation;
            this.genDir = genDir;
            this.journal = journal;
            this.links = links;
        }
    }

    public static final class Result {
        public int fromVersion;
        public int toVersion;
        public boolean changed;
        public File backupDir;
        public final List<String> appliedIds = new ArrayList<String>();
        public final List<String> notes = new ArrayList<String>();
    }

    public static final class Failure extends Exception {
        public final int version;
        public final String stepId;
        public final File backupDir;
        public final boolean rolledBack;

        Failure(int version, String stepId, File backupDir, boolean rolledBack, String message) {
            super(message);
            this.version = version;
            this.stepId = stepId;
            this.backupDir = backupDir;
            this.rolledBack = rolledBack;
        }
    }

    private final File dshHome;
    private final File payloadRoot;
    private final String generation;
    private final File genDir;
    private final File backupRoot;
    private final List<Migration> migrations;
    private final LinkOps links;

    public ProfileMigrator(File dshHome, File payloadRoot, String generation, File genDir,
                           File backupRoot, List<Migration> migrations, LinkOps links) {
        if (dshHome == null) throw new IllegalArgumentException("dshHome is null");
        this.dshHome = dshHome;
        this.payloadRoot = payloadRoot;
        this.generation = generation == null ? "" : generation;
        this.genDir = genDir;
        this.backupRoot = backupRoot;
        List<Migration> list = new ArrayList<Migration>();
        if (migrations != null) list.addAll(migrations);
        Collections.sort(list, new Comparator<Migration>() {
            public int compare(Migration a, Migration b) {
                return Integer.compare(a.version(), b.version());
            }
        });
        this.migrations = Collections.unmodifiableList(list);
        this.links = links;
    }

    public static List<Migration> standardMigrations() {
        List<Migration> out = new ArrayList<Migration>();
        out.add(new RetireAgentTeamBundle());
        out.add(new RetireSelfmadeOfficeKit());
        out.add(new CleanProfileLinks());
        return out;
    }

    public static ProfileMigrator standard(File dshHome, File payloadRoot, String generation,
                                           File genDir, File backupRoot, LinkOps links) {
        return new ProfileMigrator(dshHome, payloadRoot, generation, genDir, backupRoot,
                standardMigrations(), links);
    }

    public File versionFile() {
        return new File(dshHome, VERSION_FILE);
    }

    public int targetVersion() {
        int max = 0;
        for (Migration m : migrations) if (m.version() > max) max = m.version();
        return max;
    }

    /** 缺失视为 0（老装机/首次升级）；文件存在但内容非法则抛 IOException，不猜。 */
    public int readVersion() throws IOException {
        File f = versionFile();
        if (!f.isFile()) return 0;
        String text = UpgradeFiles.readText(f).trim();
        if (text.isEmpty()) throw new IOException("empty " + VERSION_FILE);
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c < '0' || c > '9') throw new IOException("bad " + VERSION_FILE + ": " + text);
        }
        try {
            return Integer.parseInt(text);
        } catch (NumberFormatException e) {
            throw new IOException("bad " + VERSION_FILE + ": " + text);
        }
    }

    public Result migrate() throws Failure {
        int current;
        try {
            current = readVersion();
        } catch (IOException e) {
            throw new Failure(0, "read-version", null, false, e.getMessage());
        }
        int target = targetVersion();
        if (current == target || current > target) {
            Result r = new Result();
            r.fromVersion = current;
            r.toVersion = current;
            if (current > target) {
                r.notes.add("profile-version=" + current + " is newer than embedded table " + target
                        + "; left untouched");
            }
            return r;
        }
        File backupDir = newBackupDir(current, target);
        FileJournal journal = new FileJournal(dshHome, backupDir);
        try {
            Result r = migrateUsing(journal);
            if (r.changed) journal.commit(generation, r.fromVersion, r.toVersion, r.appliedIds);
            return r;
        } catch (Failure f) {
            int restored = journal.rollbackInMemory();
            throw new Failure(f.version, f.stepId, backupDir, true, f.getMessage() + " (restored=" + restored + ")");
        } catch (Throwable t) {
            int restored = journal.rollbackInMemory();
            throw new Failure(current, "commit", backupDir, true,
                    "commit profile migration failed: " + t + " (restored=" + restored + ")");
        }
    }

    /**
     * 用调用方给的撤销日志执行迁移（协调器会把 dshhome overlay 与迁移放进同一个日志事务，
     * 失败时一起回滚）。本方法不 commit、不主动 rollback：异常抛给调用方处理。
     */
    public Result migrateUsing(FileJournal journal) throws Failure {
        int current;
        try {
            current = readVersion();
        } catch (IOException e) {
            throw new Failure(0, "read-version", journal == null ? null : journal.backupDir(), false, e.getMessage());
        }
        int target = targetVersion();
        Result r = new Result();
        r.fromVersion = current;
        r.toVersion = current;
        if (current == target) return r;
        if (current > target) {
            r.notes.add("profile-version=" + current + " is newer than embedded table " + target
                    + "; left untouched");
            return r;
        }
        if (journal == null) throw new IllegalArgumentException("journal required for migration");
        Context ctx = new Context(dshHome, payloadRoot, generation, genDir, journal, links);
        List<String> applied = new ArrayList<String>();
        for (Migration m : migrations) {
            if (m.version() <= current) continue;
            try {
                m.apply(ctx);
                applied.add(m.version() + ":" + m.id());
            } catch (Throwable t) {
                throw new Failure(m.version(), m.id(), journal.backupDir(), false,
                        "migration " + m.version() + ":" + m.id() + " failed: " + t);
            }
        }
        try {
            journal.writeText(versionFile(), target + "\n");
        } catch (Throwable t) {
            throw new Failure(target, "write-version", journal.backupDir(), false,
                    "cannot write " + VERSION_FILE + ": " + t);
        }
        r.toVersion = target;
        r.changed = true;
        r.backupDir = journal.backupDir();
        r.appliedIds.addAll(applied);
        r.notes.addAll(ctx.notes);
        return r;
    }

    private File newBackupDir(int from, int to) {
        File root = backupRoot != null ? backupRoot : new File(dshHome, "../backup");
        if (!root.isDirectory() && !root.mkdirs()) {
            throw new IllegalStateException("cannot create backup root: " + root);
        }
        long ts = System.currentTimeMillis();
        File dir = new File(root, "profile-v" + from + "-to-v" + to + "-" + ts);
        int n = 2;
        while (dir.exists()) {
            dir = new File(root, "profile-v" + from + "-to-v" + to + "-" + ts + "-" + n++);
        }
        if (!dir.mkdirs()) throw new IllegalStateException("cannot create backup dir: " + dir);
        return dir;
    }

    public static int restoreBackup(File backupDir, File dshHome) throws IOException {
        return FileJournal.restoreFromBackup(backupDir, dshHome);
    }

    // ---- 内嵌迁移表（version 只增不删） ----

    /** v1：摘掉 0.3.0 已收编的 retired agent-team profile bundle 与同名依赖。 */
    static final class RetireAgentTeamBundle implements Migration {
        public int version() { return 1; }

        public String id() { return "retire-agent-team-bundle"; }

        public String description() { return "remove retired agent-team profile bundle/dependency"; }

        public void apply(Context ctx) throws Exception {
            File profiles = new File(ctx.dshHome, "profiles");
            File[] ps = profiles.listFiles();
            if (ps == null) return;
            for (File prof : ps) {
                File pj = new File(prof, "package.json");
                if (!pj.isFile()) continue;
                Map<String, Object> root;
                try {
                    root = MiniJson.parseObject(UpgradeFiles.readText(pj));
                } catch (RuntimeException e) {
                    throw new IOException("cannot parse " + pj + ": " + e.getMessage());
                }
                boolean changed = false;
                Object depsObj = root.get("dependencies");
                if (depsObj instanceof Map) {
                    Map<String, Object> deps = castMap(depsObj);
                    if (deps.remove(RETIRED_AGENT_TEAM_BUNDLE) != null) changed = true;
                }
                Object dshObj = root.get("dsh");
                if (dshObj instanceof Map) {
                    Map<String, Object> dsh = castMap(dshObj);
                    Object profileObj = dsh.get("profile");
                    if (profileObj instanceof Map) {
                        Map<String, Object> profile = castMap(profileObj);
                        Object bundlesObj = profile.get("bundles");
                        if (bundlesObj instanceof List) {
                            List<Object> bundles = castList(bundlesObj);
                            while (bundles.remove(RETIRED_AGENT_TEAM_BUNDLE)) changed = true;
                        }
                    }
                }
                if (changed) ctx.journal.writeText(pj, JsonPretty.write(root));
            }
        }
    }

    /** v2：把自研 office-kit（0.1.0）移出 profile node_modules，避免遮住 0.3.0 官方包。 */
    static final class RetireSelfmadeOfficeKit implements Migration {
        public int version() { return 2; }

        public String id() { return "retire-selfmade-office-kit"; }

        public String description() { return "move self-made dsh-office-kit out of profile node_modules"; }

        public void apply(Context ctx) throws Exception {
            File profiles = new File(ctx.dshHome, "profiles");
            File[] ps = profiles.listFiles();
            if (ps == null) return;
            for (File prof : ps) {
                File src = new File(prof, "node_modules/@deepseek-ai/dsh-office-kit");
                if (!src.exists()) continue;
                File dst = new File(prof, "dsh-office-kit.bak-before-030");
                int n = 2;
                while (dst.exists()) dst = new File(prof, "dsh-office-kit.bak-before-030-" + n++);
                ctx.journal.move(src, dst);
            }
        }
    }

    /** v3：清理 profile node_modules 里坏掉的/指向旧内核树的软链（避免换核后模块混代解析）。 */
    static final class CleanProfileLinks implements Migration {
        public int version() { return 3; }

        public String id() { return "clean-profile-links"; }

        public String description() { return "remove broken/retired profile kernel symlinks"; }

        public void apply(Context ctx) throws Exception {
            if (ctx.links == null) {
                ctx.notes.add("clean-profile-links skipped: no LinkOps");
                return;
            }
            File profiles = new File(ctx.dshHome, "profiles");
            File[] ps = profiles.listFiles();
            if (ps == null) return;
            int removed = 0;
            for (File prof : ps) {
                File nm = new File(prof, "node_modules");
                if (!nm.isDirectory() || ctx.links.isSymlink(nm)) continue;
                removed += cleanUnder(nm, ctx, 0);
            }
            if (removed > 0) ctx.notes.add("clean-profile-links removed " + removed + " links");
        }

        private int cleanUnder(File dir, Context ctx, int depth) {
            if (depth > 12) return 0;
            int removed = 0;
            File[] kids = dir.listFiles();
            if (kids == null) return 0;
            for (File f : kids) {
                if (ctx.links.isSymlink(f)) {
                    String name = f.getName();
                    boolean retired = "dsh-credentials".equals(name) || "dsh-tools".equals(name);
                    boolean broken = ctx.links.isBrokenSymlink(f);
                    String target = ctx.links.readLink(f);
                    boolean staleKernel = target != null && (target.contains("/payload/dshroot/")
                            || target.contains("/payload/gen/"));
                    if (staleKernel && ctx.genDir != null) {
                        String cur = ctx.genDir.getAbsolutePath();
                        if (target.startsWith(cur + File.separator)) staleKernel = false;
                    }
                    if (retired || broken || staleKernel) {
                        if (ctx.links.deleteLink(f)) removed++;
                    }
                    continue;
                }
                if (f.isDirectory()) removed += cleanUnder(f, ctx, depth + 1);
            }
            return removed;
        }
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> castMap(Object o) {
        return (Map<String, Object>) o;
    }

    @SuppressWarnings("unchecked")
    private static List<Object> castList(Object o) {
        return (List<Object>) o;
    }
}

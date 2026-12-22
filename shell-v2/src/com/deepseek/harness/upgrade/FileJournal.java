package com.deepseek.harness.upgrade;

import com.deepseek.harness.bridge.MiniJson;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * profile 迁移的撤销日志：改任何文件前先把原文件存进 files/backup/profile-.../files/，
 * 记录「改前是否存在」；迁移失败或事后回滚 generation 时按逆序恢复。
 *
 * 只记本迁移真正碰过的文件，不做整个 profiles/ 的整树拷贝（node_modules 动辄几百 MB，
 * 每次升级拷一遍既慢又占空间）。目录移动用 move 记录，回滚时反向 rename。
 */
public final class FileJournal {

    public static final String JOURNAL_NAME = "journal.json";
    public static final String FILES_DIR = "files";

    private static final class Entry {
        String kind;          // restore | move
        String rel;           // restore 目标（相对 dshHome）
        String backup;        // backupDir/files/<n>
        boolean existed;
        String fromRel;
        String toRel;
    }

    private final File dshHome;
    private final File backupDir;
    private final List<Entry> entries = new ArrayList<Entry>();
    private final Map<String, Entry> restoreByRel = new LinkedHashMap<String, Entry>();
    private int seq = 0;

    public FileJournal(File dshHome, File backupDir) {
        if (dshHome == null || backupDir == null) throw new IllegalArgumentException("dshHome/backupDir required");
        this.dshHome = dshHome;
        this.backupDir = backupDir;
    }

    public File dshHome() { return dshHome; }

    public File backupDir() { return backupDir; }

    public int size() { return entries.size(); }

    public List<String> touchedPaths() {
        List<String> out = new ArrayList<String>();
        for (Entry e : entries) {
            if ("move".equals(e.kind)) out.add(e.fromRel + " -> " + e.toRel);
            else out.add(e.rel);
        }
        return out;
    }

    private File abs(String rel) {
        if (!UpgradeFiles.isSafeRelativePath(rel)) throw new IllegalArgumentException("bad rel path: " + rel);
        return new File(dshHome, rel);
    }

    private String rel(File f) {
        String base = dshHome.getAbsolutePath();
        String target = f.getAbsolutePath();
        if (!target.startsWith(base + File.separator)) {
            throw new IllegalArgumentException("path outside dshHome: " + target);
        }
        String r = target.substring(base.length() + 1);
        if (File.separatorChar != '/') r = r.replace(File.separatorChar, '/');
        if (!UpgradeFiles.isSafeRelativePath(r)) throw new IllegalArgumentException("bad rel path: " + r);
        return r;
    }

    private void beforeRestore(File target) throws IOException {
        String r = rel(target);
        if (restoreByRel.containsKey(r)) return;
        Entry e = new Entry();
        e.kind = "restore";
        e.rel = r;
        e.existed = target.exists();
        if (e.existed) {
            File files = new File(backupDir, FILES_DIR);
            if (!files.isDirectory() && !files.mkdirs()) throw new IOException("cannot create " + files);
            File bak = new File(files, String.valueOf(seq++));
            UpgradeFiles.copyFile(target, bak);
            // 内存里记绝对路径（rollbackInMemory 直接拿来用）；写 journal 时再转成相对 backupDir。
            e.backup = bak.getAbsolutePath();
        }
        entries.add(e);
        restoreByRel.put(r, e);
    }

    public void beforeWrite(File target) throws IOException {
        beforeRestore(target);
    }

    public void writeBytes(File target, byte[] data) throws IOException {
        beforeRestore(target);
        UpgradeFiles.writeAtomic(target, data);
    }

    public void writeText(File target, String text) throws IOException {
        writeBytes(target, text.getBytes("UTF-8"));
    }

    /** 删除普通文件（不用于目录；目录请用 move）。 */
    public void deleteFile(File target) throws IOException {
        if (!target.exists()) return;
        if (target.isDirectory()) throw new IOException("deleteFile called on directory: " + target);
        beforeRestore(target);
        if (!target.delete()) throw new IOException("cannot delete " + target);
    }

    public void move(File src, File dst) throws IOException {
        if (!src.exists()) return;
        if (dst.exists()) throw new IOException("move target already exists: " + dst);
        String fromRel = rel(src);
        String toRel = rel(dst);
        File parent = dst.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) {
            throw new IOException("cannot create " + parent);
        }
        if (!src.renameTo(dst)) {
            // 跨目录/瞬时失败时退化为 copy+delete（回滚仍按 move 处理）
            UpgradeFiles.copyRecursive(src, dst);
            UpgradeFiles.deleteRecursive(src);
        }
        Entry e = new Entry();
        e.kind = "move";
        e.fromRel = fromRel;
        e.toRel = toRel;
        entries.add(e);
    }

    /** 同一进程内失败回滚（迁移步骤抛异常时由 ProfileMigrator 调用）。 */
    public int rollbackInMemory() {
        return rollbackEntries(entries, dshHome);
    }

    private static int rollbackEntries(List<Entry> list, File dshHome) {
        int restored = 0;
        for (int i = list.size() - 1; i >= 0; i--) {
            Entry e = list.get(i);
            try {
                if ("move".equals(e.kind)) {
                    File src = new File(dshHome, e.fromRel);
                    File dst = new File(dshHome, e.toRel);
                    if (dst.exists()) {
                        File parent = src.getParentFile();
                        if (parent != null && !parent.isDirectory()) parent.mkdirs();
                        if (src.exists()) UpgradeFiles.deleteRecursive(src);
                        if (!dst.renameTo(src)) {
                            UpgradeFiles.copyRecursive(dst, src);
                            UpgradeFiles.deleteRecursive(dst);
                        }
                        restored++;
                    }
                } else if ("restore".equals(e.kind)) {
                    File target = new File(dshHome, e.rel);
                    if (e.existed && e.backup != null) {
                        // backup 路径记录为相对 backupDir 的路径，但 rollbackEntries 需要 backupDir；
                        // 由调用方保证 e.backup 已解析成绝对路径（见 resolveBackup）。
                        File bak = new File(e.backup);
                        if (bak.isFile()) {
                            UpgradeFiles.copyFile(bak, target);
                            restored++;
                        }
                    } else if (target.exists()) {
                        UpgradeFiles.deleteRecursive(target);
                        restored++;
                    }
                }
            } catch (Throwable ignored) {}
        }
        return restored;
    }

    public void commit(String generation, int fromVersion, int toVersion, List<String> appliedIds) throws IOException {
        writeJournal(backupDir, generation, fromVersion, toVersion, appliedIds, entries, dshHome);
    }

    private static void writeJournal(File backupDir, String generation, int fromVersion, int toVersion,
                                     List<String> appliedIds, List<Entry> list, File dshHome) throws IOException {
        Map<String, Object> root = new LinkedHashMap<String, Object>();
        root.put("schema", Integer.valueOf(1));
        root.put("generation", generation == null ? "" : generation);
        root.put("fromVersion", Integer.valueOf(fromVersion));
        root.put("toVersion", Integer.valueOf(toVersion));
        root.put("appliedIds", new ArrayList<String>(appliedIds));
        root.put("createdAt", Long.valueOf(System.currentTimeMillis()));
        List<Object> es = new ArrayList<Object>();
        for (Entry e : list) {
            Map<String, Object> m = new LinkedHashMap<String, Object>();
            m.put("kind", e.kind);
            if ("move".equals(e.kind)) {
                m.put("fromRel", e.fromRel);
                m.put("toRel", e.toRel);
            } else {
                m.put("rel", e.rel);
                m.put("existed", Boolean.valueOf(e.existed));
                if (e.backup != null) m.put("backup", relativeTo(backupDir, new File(e.backup)));
            }
            es.add(m);
        }
        root.put("entries", es);
        UpgradeFiles.writeTextAtomic(new File(backupDir, JOURNAL_NAME), JsonPretty.write(root));
    }

    private static String relativeTo(File baseDir, File f) {
        String base = baseDir.getAbsolutePath();
        String target = f.getAbsolutePath();
        if (!target.startsWith(base + File.separator)) {
            throw new IllegalArgumentException("backup path outside backup dir: " + target);
        }
        String r = target.substring(base.length() + 1);
        if (File.separatorChar != '/') r = r.replace(File.separatorChar, '/');
        return r;
    }

    /**
     * 从备份目录恢复（跨进程/事后回滚）。备份里的 backup 路径相对于 backupDir，
     * 这里解析成绝对路径后复用 rollbackEntries。
     */
    public static int restoreFromBackup(File backupDir, File dshHome) throws IOException {
        File jf = new File(backupDir, JOURNAL_NAME);
        if (!jf.isFile()) throw new IOException("backup journal missing: " + jf);
        Map<String, Object> root = MiniJson.parseObject(UpgradeFiles.readText(jf));
        Object esObj = root.get("entries");
        if (!(esObj instanceof List)) throw new IOException("backup journal has no entries");
        List<Entry> list = new ArrayList<Entry>();
        for (Object o : (List<?>) esObj) {
            if (!(o instanceof Map)) continue;
            Map<?, ?> m = (Map<?, ?>) o;
            Entry e = new Entry();
            e.kind = String.valueOf(m.get("kind"));
            if ("move".equals(e.kind)) {
                e.fromRel = String.valueOf(m.get("fromRel"));
                e.toRel = String.valueOf(m.get("toRel"));
                if (!UpgradeFiles.isSafeRelativePath(e.fromRel) || !UpgradeFiles.isSafeRelativePath(e.toRel)) {
                    throw new IOException("unsafe move path in journal");
                }
            } else {
                e.rel = String.valueOf(m.get("rel"));
                if (!UpgradeFiles.isSafeRelativePath(e.rel)) throw new IOException("unsafe path in journal");
                e.existed = Boolean.TRUE.equals(m.get("existed"));
                Object b = m.get("backup");
                if (b instanceof String) {
                    if (!UpgradeFiles.isSafeRelativePath((String) b)) throw new IOException("unsafe backup path");
                    e.backup = new File(backupDir, (String) b).getAbsolutePath();
                }
            }
            list.add(e);
        }
        return rollbackEntries(list, dshHome);
    }

    public static boolean hasJournal(File backupDir) {
        return backupDir != null && new File(backupDir, JOURNAL_NAME).isFile();
    }
}

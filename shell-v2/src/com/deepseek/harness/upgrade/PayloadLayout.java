package com.deepseek.harness.upgrade;

import com.deepseek.harness.bridge.MiniJson;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * payload 多代布局与指针（纯 Java，可桌面单测）。
 *
 * 目录：
 *   files/payload/gen/<id>/         一代完整 payload（dshroot/runtime/bin/... + dshhome 种子）
 *   files/payload/gen/<id>/.complete  该代解包并校验通过的标记（含 manifest sha）
 *   files/payload/gen/<id>/.known-good  这一代曾成功拉起过引擎
 *   files/payload/current           当前代指针（JSON，tmp+rename 原子替换）
 *   files/payload/dshhome           用户数据根（DSH_HOME，语义路径不变，跨代共享）
 *   files/backup/                   升级前 profile 备份
 *
 * current 是唯一权威指针；它缺失/损坏时只回退到带 .known-good 的完整代，
 * 不凭目录 mtime 猜，避免把「解到一半的新代」当活的起引擎。
 */
public final class PayloadLayout {

    public static final String GEN_DIR_NAME = "gen";
    public static final String CURRENT_NAME = "current";
    public static final String COMPLETE_NAME = ".complete";
    public static final String KNOWN_GOOD_NAME = ".known-good";
    public static final String FAILED_NAME = ".failed";
    public static final String STAGING_PREFIX = ".staging-";
    public static final int DEFAULT_MAX_GENERATIONS = 2;

    private static final Pattern ID = Pattern.compile("^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$");

    public static final class Pointer {
        public String generation = "";
        public String manifestSha256 = "";
        public String kernelVersion = "";
        public int layoutVersion;
        public long activatedAt;
        public String previousGeneration = "";

        public Pointer() {}

        public Pointer(String generation, String manifestSha256, String kernelVersion,
                       int layoutVersion, long activatedAt, String previousGeneration) {
            this.generation = generation;
            this.manifestSha256 = manifestSha256;
            this.kernelVersion = kernelVersion;
            this.layoutVersion = layoutVersion;
            this.activatedAt = activatedAt;
            this.previousGeneration = previousGeneration == null ? "" : previousGeneration;
        }
    }

    public static final class GenerationInfo {
        public String id = "";
        public File dir;
        public boolean complete;
        public String manifestSha256 = "";
        public String kernelVersion = "";
        public int layoutVersion;
        public long completedAt;
        public boolean knownGood;
        public long knownGoodAt;
        public boolean failed;
        public String failureReason = "";
        public long modifiedAt;

        public boolean usable() {
            return complete && !failed;
        }
    }

    private final File filesDir;
    private final File payloadRoot;
    private final File genRoot;
    private final File currentFile;
    private final int maxGenerations;

    public PayloadLayout(File filesDir) {
        this(filesDir, DEFAULT_MAX_GENERATIONS);
    }

    public PayloadLayout(File filesDir, int maxGenerations) {
        if (filesDir == null) throw new IllegalArgumentException("filesDir is null");
        this.filesDir = filesDir;
        this.payloadRoot = new File(filesDir, "payload");
        this.genRoot = new File(payloadRoot, GEN_DIR_NAME);
        this.currentFile = new File(payloadRoot, CURRENT_NAME);
        this.maxGenerations = maxGenerations < 1 ? 1 : maxGenerations;
    }

    public File filesDir() { return filesDir; }

    public File payloadRoot() { return payloadRoot; }

    public File genRoot() { return genRoot; }

    public File currentFile() { return currentFile; }

    public File dshHome() { return new File(payloadRoot, "dshhome"); }

    public File backupRoot() { return new File(filesDir, "backup"); }

    public File shellDir() { return new File(filesDir, "shell"); }

    public int maxGenerations() { return maxGenerations; }

    public static boolean isValidGenerationId(String id) {
        return id != null && ID.matcher(id).matches() && !id.equals(".") && !id.equals("..")
                && id.indexOf("..") < 0;
    }

    public File genDir(String id) {
        if (!isValidGenerationId(id)) throw new IllegalArgumentException("bad generation id: " + id);
        return new File(genRoot, id);
    }

    public File stagingDir(String id, long nonce) {
        if (!isValidGenerationId(id)) throw new IllegalArgumentException("bad generation id: " + id);
        return new File(genRoot, STAGING_PREFIX + id + "-" + nonce);
    }

    public File newStagingDir(String id) {
        File dir = stagingDir(id, System.nanoTime());
        if (!dir.isDirectory() && !dir.mkdirs()) {
            throw new IllegalStateException("cannot create staging dir: " + dir);
        }
        return dir;
    }

    public void cleanStaging() {
        File[] kids = genRoot.listFiles();
        if (kids == null) return;
        for (File kid : kids) {
            if (kid.getName().startsWith(STAGING_PREFIX)) UpgradeFiles.deleteRecursive(kid);
        }
    }

    // ---- 指针 ----

    public Pointer readPointer() {
        if (!currentFile.isFile()) return null;
        try {
            Map<String, Object> m = MiniJson.parseObject(UpgradeFiles.readText(currentFile));
            Pointer p = new Pointer();
            p.generation = str(m, "generation");
            p.manifestSha256 = str(m, "manifestSha256");
            p.kernelVersion = str(m, "kernelVersion");
            p.layoutVersion = (int) num(m, "layoutVersion", 0L);
            p.activatedAt = num(m, "activatedAt", 0L);
            p.previousGeneration = str(m, "previousGeneration");
            if (p.generation.isEmpty()) return null;
            return p;
        } catch (Throwable t) {
            return null;
        }
    }

    /** 原子写指针：同一个临时目录 rename，失败抛 IOException，旧指针保持不变。 */
    public boolean writePointer(Pointer p) {
        try {
            if (!genRoot.isDirectory() && !genRoot.mkdirs()) return false;
            Map<String, Object> m = new LinkedHashMap<String, Object>();
            m.put("schema", Integer.valueOf(1));
            m.put("generation", p.generation);
            m.put("manifestSha256", p.manifestSha256);
            m.put("kernelVersion", p.kernelVersion);
            m.put("layoutVersion", Integer.valueOf(p.layoutVersion));
            m.put("activatedAt", Long.valueOf(p.activatedAt));
            m.put("previousGeneration", p.previousGeneration == null ? "" : p.previousGeneration);
            UpgradeFiles.writeTextAtomic(currentFile, MiniJson.stringify(m) + "\n");
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    /**
     * 当前生效代：只认 current 指针，并且该代必须完整、manifest 哈希对得上。
     * 返回 null 时引擎不能启动（由升级协调器决定装新代或停在兜底页）。
     */
    public String activeGeneration() {
        Pointer p = readPointer();
        if (p == null || !isValidGenerationId(p.generation)) return null;
        GenerationInfo info = inspect(p.generation);
        if (!info.complete || info.failed) return null;
        if (!p.manifestSha256.isEmpty() && !p.manifestSha256.equals(info.manifestSha256)) return null;
        return p.generation;
    }

    /** 当前生效代的目录；指针缺失/损坏时返回 null。 */
    public File activeGenerationDir() {
        String active = activeGeneration();
        return active == null ? null : genDir(active);
    }

    /**
     * 运行时根目录：优先当前生效的 gen/<id>，没有可用代时退回旧布局根（仅过渡兜底）。
     * EngineEnvironment / LifeDb / OverlayService 等所有「找运行时 node/python」的地方
     * 都应走这里，避免新壳主路径又拼回 files/payload/runtime。
     */
    public static File resolveRuntimeRoot(File filesDir, File legacyRoot) {
        if (filesDir != null) {
            try {
                File gen = new PayloadLayout(filesDir).activeGenerationDir();
                if (gen != null) return gen;
            } catch (Throwable ignored) {
            }
        }
        if (legacyRoot != null) return legacyRoot;
        return filesDir == null ? null : new File(filesDir, "payload");
    }

    /** 指针坏了以后的兜底：最近一次 known-good。不写指针，由协调器修复。 */
    public String recoverActiveGeneration() {
        String active = activeGeneration();
        if (active != null) return active;
        GenerationInfo best = null;
        for (GenerationInfo info : listGenerations()) {
            if (!info.usable() || !info.knownGood) continue;
            if (best == null || info.knownGoodAt > best.knownGoodAt
                    || (info.knownGoodAt == best.knownGoodAt && info.id.compareTo(best.id) > 0)) {
                best = info;
            }
        }
        return best == null ? null : best.id;
    }

    // ---- 代元数据 ----

    public GenerationInfo inspect(String id) {
        GenerationInfo info = new GenerationInfo();
        info.id = id;
        File dir = genDir(id);
        info.dir = dir;
        if (!dir.isDirectory()) return info;
        info.modifiedAt = dir.lastModified();
        File complete = new File(dir, COMPLETE_NAME);
        if (complete.isFile()) {
            try {
                Map<String, Object> m = MiniJson.parseObject(UpgradeFiles.readText(complete));
                info.manifestSha256 = str(m, "manifestSha256");
                info.kernelVersion = str(m, "kernelVersion");
                info.layoutVersion = (int) num(m, "layoutVersion", 0L);
                info.completedAt = num(m, "completedAt", 0L);
                info.complete = !info.manifestSha256.isEmpty();
            } catch (Throwable ignored) {
                info.complete = false;
            }
        }
        File kg = new File(dir, KNOWN_GOOD_NAME);
        if (kg.isFile()) {
            info.knownGood = true;
            try {
                Map<String, Object> m = MiniJson.parseObject(UpgradeFiles.readText(kg));
                info.knownGoodAt = num(m, "at", kg.lastModified());
            } catch (Throwable ignored) {
                info.knownGoodAt = kg.lastModified();
            }
        }
        File failed = new File(dir, FAILED_NAME);
        if (failed.isFile()) {
            info.failed = true;
            try {
                Map<String, Object> m = MiniJson.parseObject(UpgradeFiles.readText(failed));
                info.failureReason = str(m, "reason");
            } catch (Throwable ignored) {}
        }
        return info;
    }

    public void writeComplete(File dir, PayloadManifest manifest) throws IOException {
        Map<String, Object> m = new LinkedHashMap<String, Object>();
        m.put("schema", Integer.valueOf(1));
        m.put("generation", manifest.generation);
        m.put("manifestSha256", manifest.rawSha256);
        m.put("kernelVersion", manifest.kernelVersion);
        m.put("layoutVersion", Integer.valueOf(manifest.layoutVersion));
        m.put("completedAt", Long.valueOf(System.currentTimeMillis()));
        UpgradeFiles.writeTextAtomic(new File(dir, COMPLETE_NAME), MiniJson.stringify(m) + "\n");
    }

    public boolean markKnownGood(String id) {
        try {
            File dir = genDir(id);
            if (!dir.isDirectory()) return false;
            Map<String, Object> m = new LinkedHashMap<String, Object>();
            m.put("at", Long.valueOf(System.currentTimeMillis()));
            UpgradeFiles.writeTextAtomic(new File(dir, KNOWN_GOOD_NAME), MiniJson.stringify(m) + "\n");
            File failed = new File(dir, FAILED_NAME);
            if (failed.exists()) failed.delete();
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    public boolean markFailed(String id, String reason) {
        try {
            File dir = genDir(id);
            if (!dir.isDirectory()) return false;
            File kg = new File(dir, KNOWN_GOOD_NAME);
            if (kg.exists()) kg.delete();
            Map<String, Object> m = new LinkedHashMap<String, Object>();
            m.put("at", Long.valueOf(System.currentTimeMillis()));
            m.put("reason", reason == null ? "" : reason);
            UpgradeFiles.writeTextAtomic(new File(dir, FAILED_NAME), MiniJson.stringify(m) + "\n");
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    /** 读回某代内的 manifest（自描述；用于回滚时重新应用该代的 dshhome overlay）。 */
    public PayloadManifest readManifest(String id) throws IOException {
        File f = new File(genDir(id), PayloadManifest.FILE_NAME);
        if (!f.isFile()) throw new IOException("manifest missing in generation " + id);
        byte[] data = readBytes(f);
        PayloadManifest m = PayloadManifest.parse(data);
        return m;
    }

    public List<GenerationInfo> listGenerations() {
        List<GenerationInfo> out = new ArrayList<GenerationInfo>();
        File[] kids = genRoot.listFiles();
        if (kids == null) return out;
        for (File kid : kids) {
            String name = kid.getName();
            if (!kid.isDirectory() || name.startsWith(".")) continue;
            if (!isValidGenerationId(name)) continue;
            out.add(inspect(name));
        }
        return out;
    }

    /** 候选回滚代：优先 known-good；显式 allowUnverified 时才看指针记录的上代。 */
    public String rollbackCandidate(boolean requireKnownGood) {
        Pointer p = readPointer();
        String current = p == null ? "" : p.generation;
        GenerationInfo best = null;
        for (GenerationInfo info : listGenerations()) {
            if (info.id.equals(current) || !info.usable()) continue;
            if (requireKnownGood && !info.knownGood) continue;
            if (best == null || info.knownGoodAt > best.knownGoodAt
                    || (info.knownGoodAt == best.knownGoodAt && info.id.compareTo(best.id) > 0)) {
                best = info;
            }
        }
        if (best != null) return best.id;
        if (!requireKnownGood && p != null && !p.previousGeneration.isEmpty()
                && !p.previousGeneration.equals(current)) {
            GenerationInfo prev = inspect(p.previousGeneration);
            if (prev.usable()) return prev.id;
        }
        return null;
    }

    /**
     * 保留 current + 一个上一代（优先 known-good），删除其余。
     * 只有在 current 已经 known-good 后才调用，否则会把唯一能回滚的上一代删掉。
     */
    public List<String> pruneGenerations() {
        List<String> deleted = new ArrayList<String>();
        Pointer p = readPointer();
        if (p == null) return deleted;
        String current = p.generation;
        String keepOther = null;
        GenerationInfo best = null;
        for (GenerationInfo info : listGenerations()) {
            if (info.id.equals(current) || !info.usable() || !info.knownGood) continue;
            if (best == null || info.knownGoodAt > best.knownGoodAt
                    || (info.knownGoodAt == best.knownGoodAt && info.id.compareTo(best.id) > 0)) {
                best = info;
            }
        }
        if (best != null && maxGenerations >= 2) keepOther = best.id;
        for (GenerationInfo info : listGenerations()) {
            if (info.id.equals(current) || info.id.equals(keepOther)) continue;
            if (info.id.equals(p.previousGeneration) && keepOther == null && maxGenerations >= 2) {
                // 上一代还没跑出 known-good，保留它用于回滚
                keepOther = info.id;
                continue;
            }
            UpgradeFiles.deleteRecursive(info.dir);
            deleted.add(info.id);
        }
        return deleted;
    }

    private static byte[] readBytes(File f) throws IOException {
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        java.io.FileInputStream in = new java.io.FileInputStream(f);
        try {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        } finally {
            try { in.close(); } catch (Throwable ignored) {}
        }
        return out.toByteArray();
    }

    private static String str(Map<String, Object> m, String key) {
        Object v = m.get(key);
        return v instanceof String ? (String) v : "";
    }

    private static long num(Map<String, Object> m, String key, long fallback) {
        Object v = m.get(key);
        return v instanceof Long ? (Long) v : fallback;
    }
}

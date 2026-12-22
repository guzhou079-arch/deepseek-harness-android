package com.deepseek.harness.upgrade;

import com.deepseek.harness.bridge.MiniJson;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 把一代 payload 里的 dshhome 种子/托管文件应用到用户数据根（DSH_HOME，路径跨代不变）。
 *
 * 规则（与旧壳硬编码清单等价，但来自 manifest）：
 *   1. 用户数据路径（settings.yaml / .credentials.yaml / profiles/web/cordis.patch.yml）
 *      只在不存在时补种子，永不覆盖；
 *   2. manifest.managedPrefixes 命中的路径是包方托管文件，整文件覆盖
 *      （profiles/web/package.json 例外：按旧壳语义合并 plugins 依赖与 bundles，不吞掉用户装的插件）；
 *   3. 其余 dshhome 文件只在缺失时补种子。
 *
 * 会话、凭据、storages 等用户数据不在 files 表里，或不在托管前缀下，overlay 不会碰。
 */
public final class DshHomeOverlay {

    private static final String PREFIX = "dshhome/";
    private static final String PROFILE_MANIFEST = "profiles/web/package.json";

    public static final class Result {
        public int copied = 0;
        public int merged = 0;
        public int seeded = 0;
        public int skipped = 0;
        public final List<String> written = new ArrayList<String>();
    }

    private DshHomeOverlay() {}

    public static boolean isUserProtected(String rel) {
        return "settings.yaml".equals(rel)
                || ".credentials.yaml".equals(rel)
                || "profiles/web/cordis.patch.yml".equals(rel);
    }

    public static Result apply(File genDir, PayloadManifest manifest, File dshHome) throws IOException {
        return apply(genDir, manifest, dshHome, null);
    }

    /**
     * journal 非空时，每个被覆盖/新建的目标都先记入撤销日志（新建记 existed=false），
     * 协调器失败或回滚 generation 时可用同一份日志把 overlay 和 profile 迁移一起还原。
     */
    public static Result apply(File genDir, PayloadManifest manifest, File dshHome,
                               FileJournal journal) throws IOException {
        if (genDir == null || manifest == null || dshHome == null) {
            throw new IllegalArgumentException("genDir/manifest/dshHome required");
        }
        if (!dshHome.isDirectory() && !dshHome.mkdirs()) {
            throw new IOException("cannot create DSH_HOME: " + dshHome);
        }
        Result result = new Result();
        for (PayloadManifest.FileEntry e : manifest.files.values()) {
            String path = e.path;
            if (!path.startsWith(PREFIX)) continue;
            String rel = path.substring(PREFIX.length());
            if (rel.equals("profiles/web/package.json")) {
                File ship = new File(genDir, path);
                File target = new File(dshHome, rel);
                if (!ship.isFile()) throw new IOException("ship profile manifest missing: " + ship);
                String shipText = UpgradeFiles.readText(ship);
                if (target.isFile()) {
                    String mineText = UpgradeFiles.readText(target);
                    String merged = mergeProfileManifest(shipText, mineText);
                    if (journal != null) journal.writeText(target, merged);
                    else UpgradeFiles.writeTextAtomic(target, merged);
                    result.merged++;
                    result.written.add(rel);
                } else if (!target.exists()) {
                    copyInto(ship, target, journal);
                    result.seeded++;
                    result.written.add(rel);
                } else {
                    result.skipped++;
                }
                continue;
            }
            boolean managed = manifest.isManaged(path);
            File source = new File(genDir, path);
            File target = new File(dshHome, rel);
            if (isUserProtected(rel)) {
                if (target.exists()) {
                    result.skipped++;
                    continue;
                }
                if (!source.isFile()) throw new IOException("generation file missing: " + source);
                copyInto(source, target, journal);
                result.seeded++;
                result.written.add(rel);
                continue;
            }
            if (!managed && target.exists()) {
                result.skipped++;
                continue;
            }
            if (!source.isFile()) throw new IOException("generation file missing: " + source);
            copyInto(source, target, journal);
            if (managed) result.copied++; else result.seeded++;
            result.written.add(rel);
        }
        return result;
    }

    private static void copyInto(File source, File target, FileJournal journal) throws IOException {
        if (journal != null) journal.beforeWrite(target);
        UpgradeFiles.copyFile(source, target);
    }

    /**
     * 合并 profile 的 package.json：
     *   - dependencies：以包内为底，用户额外装的插件依赖保留；
     *   - dsh.profile.bundles：并集，包内顺序在前；
     *   - 其余字段以包内为准（与旧壳 writeMergedProfileManifest 一致）。
     */
    public static String mergeProfileManifest(String shipJson, String mineJson) {
        Map<String, Object> ship;
        Map<String, Object> mine;
        try {
            ship = MiniJson.parseObject(shipJson);
        } catch (RuntimeException e) {
            return shipJson;
        }
        try {
            mine = MiniJson.parseObject(mineJson);
        } catch (RuntimeException e) {
            return JsonPretty.write(ship);
        }
        Object shipDepsObj = ship.get("dependencies");
        Map<String, Object> shipDeps = shipDepsObj instanceof Map
                ? castMap(shipDepsObj) : new LinkedHashMap<String, Object>();
        Object mineDepsObj = mine.get("dependencies");
        if (mineDepsObj instanceof Map) {
            for (Map.Entry<String, Object> e : castMap(mineDepsObj).entrySet()) {
                if (!shipDeps.containsKey(e.getKey())) shipDeps.put(e.getKey(), e.getValue());
            }
        }
        if (!shipDeps.isEmpty()) ship.put("dependencies", shipDeps);

        Map<String, Object> shipDsh = ship.get("dsh") instanceof Map
                ? castMap(ship.get("dsh")) : new LinkedHashMap<String, Object>();
        Map<String, Object> shipProfile = shipDsh.get("profile") instanceof Map
                ? castMap(shipDsh.get("profile")) : new LinkedHashMap<String, Object>();
        List<Object> shipBundles = shipProfile.get("bundles") instanceof List
                ? castList(shipProfile.get("bundles")) : new ArrayList<Object>();
        List<Object> merged = new ArrayList<Object>(shipBundles);
        Map<String, Object> mineDsh = mine.get("dsh") instanceof Map
                ? castMap(mine.get("dsh")) : null;
        Map<String, Object> mineProfile = mineDsh != null && mineDsh.get("profile") instanceof Map
                ? castMap(mineDsh.get("profile")) : null;
        List<Object> mineBundles = mineProfile != null && mineProfile.get("bundles") instanceof List
                ? castList(mineProfile.get("bundles")) : null;
        if (mineBundles != null) {
            for (Object b : mineBundles) {
                if (!merged.contains(b)) merged.add(b);
            }
        }
        shipProfile.put("bundles", merged);
        shipDsh.put("profile", shipProfile);
        ship.put("dsh", shipDsh);
        return JsonPretty.write(ship);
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

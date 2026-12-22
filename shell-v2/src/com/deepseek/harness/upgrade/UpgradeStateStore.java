package com.deepseek.harness.upgrade;

import com.deepseek.harness.bridge.MiniJson;

import java.io.File;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 壳升级状态（files/shell/upgrade.json）：记录当前代是否已把 dshhome overlay / profile
 * 迁移做完、对应的备份目录、最近一次失败原因与回滚记录。
 *
 * 与 t066 的 EngineStateStore（引擎运行状态）分文件：升级状态由纯 Java 协调器读写，
 * 不依赖 Android 的 org.json，也避免看门狗频繁写引擎状态时把升级标记覆盖掉。
 */
public final class UpgradeStateStore {

    public static final class Snapshot {
        public String appliedGeneration = "";
        public String appliedManifestSha = "";
        public String migrationBackupDir = "";
        public int profileVersionBefore;
        public String lastErrorStage = "";
        public String lastError = "";
        public long lastFailureAt;
        public String rolledBackFrom = "";
        public long rolledBackAt;
        public String knownGoodGeneration = "";
        /** 自动/手工回滚后，这个 generation 在用户点「重试新版」或换新包前不再自动切换。 */
        public String blockedGeneration = "";
        public String blockedManifestSha = "";
        public String blockedReason = "";
    }

    private final File file;

    public UpgradeStateStore(File shellDir) {
        this.file = new File(shellDir, "upgrade.json");
    }

    public File file() { return file; }

    public Snapshot load() {
        Snapshot s = new Snapshot();
        try {
            if (!file.isFile()) return s;
            Map<String, Object> m = MiniJson.parseObject(UpgradeFiles.readText(file));
            s.appliedGeneration = str(m, "appliedGeneration");
            s.appliedManifestSha = str(m, "appliedManifestSha");
            s.migrationBackupDir = str(m, "migrationBackupDir");
            s.profileVersionBefore = (int) num(m, "profileVersionBefore", 0);
            s.lastErrorStage = str(m, "lastErrorStage");
            s.lastError = str(m, "lastError");
            s.lastFailureAt = num(m, "lastFailureAt", 0);
            s.rolledBackFrom = str(m, "rolledBackFrom");
            s.rolledBackAt = num(m, "rolledBackAt", 0);
            s.knownGoodGeneration = str(m, "knownGoodGeneration");
            s.blockedGeneration = str(m, "blockedGeneration");
            s.blockedManifestSha = str(m, "blockedManifestSha");
            s.blockedReason = str(m, "blockedReason");
        } catch (Throwable ignored) {}
        return s;
    }

    public void save(Snapshot s) {
        try {
            Map<String, Object> m = new LinkedHashMap<String, Object>();
            m.put("schema", Integer.valueOf(1));
            m.put("appliedGeneration", s.appliedGeneration);
            m.put("appliedManifestSha", s.appliedManifestSha);
            m.put("migrationBackupDir", s.migrationBackupDir);
            m.put("profileVersionBefore", Integer.valueOf(s.profileVersionBefore));
            m.put("lastErrorStage", s.lastErrorStage);
            m.put("lastError", s.lastError);
            m.put("lastFailureAt", Long.valueOf(s.lastFailureAt));
            m.put("rolledBackFrom", s.rolledBackFrom);
            m.put("rolledBackAt", Long.valueOf(s.rolledBackAt));
            m.put("knownGoodGeneration", s.knownGoodGeneration);
            m.put("blockedGeneration", s.blockedGeneration);
            m.put("blockedManifestSha", s.blockedManifestSha);
            m.put("blockedReason", s.blockedReason);
            UpgradeFiles.writeTextAtomic(file, JsonPretty.write(m));
        } catch (IOException ignored) {}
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

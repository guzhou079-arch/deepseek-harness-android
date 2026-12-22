package com.deepseek.harness.app;

import com.deepseek.harness.bridge.MiniJson;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 引擎守护状态的持久化：files/shell/state.json。
 * 解决旧壳「看门狗一轮轮重启但原因只留在被冲掉的 logcat 里」：
 * 重启原因、熔断计数、连续失败预算与重拉时间窗落盘，供兜底页/诊断/下次启动读取。
 *
 * 纯 Java（用 bridge.MiniJson，不依赖 org.json / android），所以桌面 JDK17 单测能直接
 * 覆盖「写入 → 进程重启 → 读回」这条熔断恢复路径。写入必须原子（tmp + rename），
 * 避免进程被杀留下半个 JSON。
 */
public final class EngineStateStore {

    public static final String KEY_LAST_STATE = "lastState";
    public static final String KEY_LAST_REASON = "lastReason";
    public static final String KEY_HALTED = "halted";
    public static final String KEY_RESPAWN_COUNT = "respawnCount";
    public static final String KEY_ENGINE_PORT = "enginePort";
    public static final String KEY_UPDATED_AT = "updatedAt";
    public static final String KEY_LAST_READY_AT = "lastReadyAt";
    public static final String KEY_CONSECUTIVE_FAILURES = "consecutiveFailures";
    public static final String KEY_RESPAWN_ATTEMPTS = "respawnAttempts";
    public static final String KEY_AUTO_ROLLBACK_GENERATION = "autoRollbackGeneration";

    public static final class Snapshot {
        public String state = "";
        public String reason = "";
        public boolean halted;
        public int respawnCount;
        public int enginePort;
        public long updatedAt;
        public long lastReadyAt;
        /** 连续失败次数：没有稳定健康间隔就不清零，第 RESPAWN_CONSECUTIVE_MAX+1 次失败熔断。 */
        public int consecutiveFailures;
        /** 时间窗账本里的重拉尝试时间戳（毫秒）。 */
        public long[] respawnAttempts = new long[0];
        /** 已经自动回滚过的「当前代」id；同一代不再自动回切，避免 generation 乒乓。 */
        public String autoRollbackGeneration = "";
    }

    private final File dir;
    private final File file;

    /** 测试/纯 Java 入口：状态目录由调用方给出（正式包是 files/shell）。 */
    public EngineStateStore(File dir) {
        this.dir = dir;
        this.file = new File(dir, "state.json");
    }

    public File file() { return file; }

    public synchronized void save(String state, String reason, boolean halted,
                                  int respawnCount, int enginePort, long lastReadyAt) {
        save(state, reason, halted, respawnCount, enginePort, lastReadyAt, 0, null, "");
    }

    public synchronized void save(String state, String reason, boolean halted,
                                  int respawnCount, int enginePort, long lastReadyAt,
                                  int consecutiveFailures, long[] respawnAttempts,
                                  String autoRollbackGeneration) {
        try {
            if (!dir.isDirectory() && !dir.mkdirs()) return;
            Map<String, Object> o = new LinkedHashMap<String, Object>();
            o.put(KEY_LAST_STATE, state == null ? "" : state);
            o.put(KEY_LAST_REASON, reason == null ? "" : reason);
            o.put(KEY_HALTED, Boolean.valueOf(halted));
            o.put(KEY_RESPAWN_COUNT, Integer.valueOf(respawnCount));
            o.put(KEY_ENGINE_PORT, Integer.valueOf(enginePort));
            o.put(KEY_UPDATED_AT, Long.valueOf(System.currentTimeMillis()));
            o.put(KEY_LAST_READY_AT, Long.valueOf(lastReadyAt));
            o.put(KEY_CONSECUTIVE_FAILURES, Integer.valueOf(Math.max(0, consecutiveFailures)));
            List<Object> attempts = new ArrayList<Object>();
            if (respawnAttempts != null) {
                for (int i = 0; i < respawnAttempts.length; i++) {
                    if (respawnAttempts[i] > 0L) attempts.add(Long.valueOf(respawnAttempts[i]));
                }
            }
            o.put(KEY_RESPAWN_ATTEMPTS, attempts);
            o.put(KEY_AUTO_ROLLBACK_GENERATION, autoRollbackGeneration == null ? "" : autoRollbackGeneration);
            writeAtomic(MiniJson.stringify(o));
        } catch (Throwable ignored) {
            // 状态落盘失败不能拖垮引擎守护；下次状态变化还会重试。
        }
    }

    public synchronized Snapshot load() {
        Snapshot s = new Snapshot();
        try {
            if (!file.isFile()) return s;
            String text = readFile(file);
            if (text == null || text.length() == 0) return s;
            Map<String, Object> o = MiniJson.parseObject(text);
            s.state = str(o, KEY_LAST_STATE);
            s.reason = str(o, KEY_LAST_REASON);
            s.halted = bool(o, KEY_HALTED, false);
            s.respawnCount = (int) num(o, KEY_RESPAWN_COUNT, 0L);
            s.enginePort = (int) num(o, KEY_ENGINE_PORT, 0L);
            s.updatedAt = num(o, KEY_UPDATED_AT, 0L);
            s.lastReadyAt = num(o, KEY_LAST_READY_AT, 0L);
            s.consecutiveFailures = (int) num(o, KEY_CONSECUTIVE_FAILURES, 0L);
            s.respawnAttempts = longArray(o.get(KEY_RESPAWN_ATTEMPTS));
            s.autoRollbackGeneration = str(o, KEY_AUTO_ROLLBACK_GENERATION);
        } catch (Throwable t) {
            // 损坏/旧版本文件按空状态处理，下次状态变化会覆盖写回。
        }
        return s;
    }

    private void writeAtomic(String text) throws Exception {
        File tmp = new File(dir, "state.json.tmp");
        FileOutputStream out = new FileOutputStream(tmp, false);
        try {
            out.write(text.getBytes("UTF-8"));
            out.flush();
        } finally {
            try { out.close(); } catch (Throwable ignored) {}
        }
        if (!tmp.renameTo(file)) {
            // 目标已存在时某些实现 rename 会失败：先删再改名，失败就抛出
            if (file.exists() && !file.delete()) throw new IllegalStateException("cannot replace state.json");
            if (!tmp.renameTo(file)) throw new IllegalStateException("cannot rename state.json.tmp");
        }
    }

    private static String readFile(File f) throws Exception {
        FileInputStream in = new FileInputStream(f);
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return new String(out.toByteArray(), "UTF-8");
        } finally {
            try { in.close(); } catch (Throwable ignored) {}
        }
    }

    private static String str(Map<String, Object> o, String key) {
        Object v = o.get(key);
        return v instanceof String ? (String) v : "";
    }

    private static boolean bool(Map<String, Object> o, String key, boolean fallback) {
        Object v = o.get(key);
        return v instanceof Boolean ? ((Boolean) v).booleanValue() : fallback;
    }

    private static long num(Map<String, Object> o, String key, long fallback) {
        Object v = o.get(key);
        if (v instanceof Number) return ((Number) v).longValue();
        return fallback;
    }

    private static long[] longArray(Object v) {
        if (!(v instanceof List)) return new long[0];
        List<?> list = (List<?>) v;
        long[] out = new long[list.size()];
        int n = 0;
        for (int i = 0; i < list.size(); i++) {
            Object item = list.get(i);
            if (item instanceof Number) out[n++] = ((Number) item).longValue();
        }
        if (n == out.length) return out;
        long[] trimmed = new long[n];
        System.arraycopy(out, 0, trimmed, 0, n);
        return trimmed;
    }
}

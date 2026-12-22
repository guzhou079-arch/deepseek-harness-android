package com.deepseek.harness.app;

import java.io.File;
import java.io.FileOutputStream;

/** EngineStateStore 纯 Java 单测：写入/读回、原子替换、旧 schema、熔断字段跨实例恢复。 */
public final class EngineStateStoreTest {

    private static int checks = 0;
    private static int failures = 0;

    private static void check(String name, boolean ok) {
        checks++;
        if (ok) System.out.println("ok   " + name);
        else {
            failures++;
            System.out.println("FAIL " + name);
        }
    }

    private static void eq(String name, Object actual, Object expected) {
        check(name + " (got=" + actual + ", want=" + expected + ")",
                actual == null ? expected == null : actual.equals(expected));
    }

    public static void main(String[] args) throws Exception {
        File base = new File(args.length > 0 ? args[0]
                : new File(System.getProperty("java.io.tmpdir"), "dsh-state-store-test-" + System.nanoTime()).getAbsolutePath());
        deleteRecursive(base);
        File dir = new File(base, "shell");
        EngineStateStore store = new EngineStateStore(dir);

        EngineStateStore.Snapshot empty = store.load();
        check("missing file -> empty state", empty.state.isEmpty() && !empty.halted);
        eq("missing file -> zero attempts", Integer.valueOf(empty.respawnAttempts.length), Integer.valueOf(0));
        check("missing file -> empty autoRollbackGeneration", empty.autoRollbackGeneration.isEmpty());

        // 完整字段往返：中文、引号、换行都要能原样读回
        String reason = "连续启动失败已熔断（half-dead: \"pid alive\"）\n第二行";
        long[] attempts = {1_000_001L, 1_000_002L, 1_000_003L};
        store.save("STOPPED", reason, true, 3, 3080, 1_234_567L,
                3, attempts, "gen-prev");
        EngineStateStore.Snapshot s = new EngineStateStore(dir).load();
        eq("state roundtrip", s.state, "STOPPED");
        eq("reason roundtrip with quotes/newline", s.reason, reason);
        check("halted roundtrip", s.halted);
        eq("respawnCount roundtrip", Integer.valueOf(s.respawnCount), Integer.valueOf(3));
        eq("enginePort roundtrip", Integer.valueOf(s.enginePort), Integer.valueOf(3080));
        eq("lastReadyAt roundtrip", Long.valueOf(s.lastReadyAt), Long.valueOf(1_234_567L));
        eq("consecutiveFailures roundtrip", Integer.valueOf(s.consecutiveFailures), Integer.valueOf(3));
        eq("respawnAttempts length", Integer.valueOf(s.respawnAttempts.length), Integer.valueOf(3));
        check("respawnAttempts values",
                s.respawnAttempts[0] == 1_000_001L
                        && s.respawnAttempts[1] == 1_000_002L
                        && s.respawnAttempts[2] == 1_000_003L);
        eq("autoRollbackGeneration roundtrip", s.autoRollbackGeneration, "gen-prev");
        check("state.json exists", store.file().isFile());
        check("atomic tmp not left behind", !new File(dir, "state.json.tmp").exists());

        // 覆盖写：旧值不能残留
        store.save("READY", "", false, 0, 3080, 2_000_000L, 0, new long[0], "");
        EngineStateStore.Snapshot cleared = new EngineStateStore(store.file().getParentFile()).load();
        eq("overwrite state", cleared.state, "READY");
        check("overwrite clears halted", !cleared.halted);
        eq("overwrite clears attempts", Integer.valueOf(cleared.respawnAttempts.length), Integer.valueOf(0));
        eq("overwrite clears consecutive", Integer.valueOf(cleared.consecutiveFailures), Integer.valueOf(0));
        check("overwrite clears autoRollbackGeneration", cleared.autoRollbackGeneration.isEmpty());

        // 旧版只写了 7 个字段的 state.json 仍可读，新字段给默认值
        writeText(store.file(), "{\"lastState\":\"READY\",\"lastReason\":\"\",\"halted\":true,"
                + "\"respawnCount\":2,\"enginePort\":3080,\"updatedAt\":123,\"lastReadyAt\":456}");
        EngineStateStore.Snapshot legacy = store.load();
        eq("legacy state", legacy.state, "READY");
        check("legacy halted", legacy.halted);
        eq("legacy respawnCount", Integer.valueOf(legacy.respawnCount), Integer.valueOf(2));
        eq("legacy lastReadyAt", Long.valueOf(legacy.lastReadyAt), Long.valueOf(456L));
        eq("legacy default consecutive", Integer.valueOf(legacy.consecutiveFailures), Integer.valueOf(0));
        eq("legacy default attempts", Integer.valueOf(legacy.respawnAttempts.length), Integer.valueOf(0));

        // 损坏 JSON 按空状态处理，不抛异常
        writeText(store.file(), "{not-json");
        EngineStateStore.Snapshot corrupt = store.load();
        check("corrupt file treated as empty", corrupt.state.isEmpty() && !corrupt.halted);
        store.save("READY", "recovered", false, 0, 3080, 0L, 0, null, null);
        eq("save after corrupt recovers", new EngineStateStore(dir).load().state, "READY");

        deleteRecursive(base);
        System.out.println(failures == 0 ? "EngineStateStoreTest ALL PASS (" + checks + " checks)"
                : "EngineStateStoreTest FAILURES " + failures + "/" + checks);
        if (failures != 0) System.exit(1);
    }

    private static void writeText(File f, String text) throws Exception {
        FileOutputStream out = new FileOutputStream(f, false);
        try {
            out.write(text.getBytes("UTF-8"));
            out.flush();
        } finally {
            try { out.close(); } catch (Throwable ignored) {}
        }
    }

    private static void deleteRecursive(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) {
            for (int i = 0; i < kids.length; i++) deleteRecursive(kids[i]);
        }
        f.delete();
    }
}

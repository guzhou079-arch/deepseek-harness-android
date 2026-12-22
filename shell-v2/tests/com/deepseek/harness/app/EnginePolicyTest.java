package com.deepseek.harness.app;

/** EnginePolicy 纯逻辑单测（proot JDK17 直接跑，不依赖 Android）。 */
public final class EnginePolicyTest {

    private static int checks = 0;
    private static int failures = 0;

    private static void check(String name, boolean ok) {
        checks++;
        if (ok) {
            System.out.println("ok   " + name);
        } else {
            failures++;
            System.out.println("FAIL " + name);
        }
    }

    private static void eq(String name, Object actual, Object expected) {
        check(name + " (got=" + actual + ", want=" + expected + ")",
                actual == null ? expected == null : actual.equals(expected));
    }

    public static void main(String[] args) {
        // 健康判据：0.3.0 两种 401 文案都要认
        eq("401 old marker", EnginePolicy.classifyProbe(401, "dsh web authentication required"), EnginePolicy.ProbeKind.AUTH_REQUIRED);
        eq("401 0.3.0 marker", EnginePolicy.classifyProbe(401, "xxx Connect to this Host yyy"), EnginePolicy.ProbeKind.AUTH_REQUIRED);
        eq("401 foreign body", EnginePolicy.classifyProbe(401, "Unauthorized nginx"), EnginePolicy.ProbeKind.NOT_ENGINE);
        eq("200 title", EnginePolicy.classifyProbe(200, "<html><title>DeepSeek Harness</title></html>"), EnginePolicy.ProbeKind.READY);
        eq("200 title + plugins failed", EnginePolicy.classifyProbe(200,
                "<title>DeepSeek Harness</title>Failed to load plugins"), EnginePolicy.ProbeKind.PLUGIN_FAILED);
        eq("200 required entries failed", EnginePolicy.classifyProbe(200,
                "<title>DeepSeek Harness</title>3 required entries did not activate"), EnginePolicy.ProbeKind.PLUGIN_FAILED);
        eq("200 without title", EnginePolicy.classifyProbe(200, "hello"), EnginePolicy.ProbeKind.NOT_ENGINE);
        eq("303 redirect = engine", EnginePolicy.classifyProbe(303, ""), EnginePolicy.ProbeKind.READY);
        eq("connection refused", EnginePolicy.classifyProbe(-1, ""), EnginePolicy.ProbeKind.DOWN);
        check("DOWN not answers", !EnginePolicy.engineAnswers(EnginePolicy.ProbeKind.DOWN));
        check("AUTH_REQUIRED answers", EnginePolicy.engineAnswers(EnginePolicy.ProbeKind.AUTH_REQUIRED));

        // 公告解析
        EnginePolicy.Announcement a = EnginePolicy.findLastAnnouncement(
                "noise\ndsh web: http://127.0.0.1:3080/?token=abc_123-DEF\nmore noise");
        check("announce found", a != null);
        if (a != null) {
            eq("announce url", a.url, "http://127.0.0.1:3080/?token=abc_123-DEF");
            eq("announce port", Integer.valueOf(a.port), Integer.valueOf(3080));
            eq("announce token", a.token, "abc_123-DEF");
        }
        EnginePolicy.Announcement last = EnginePolicy.findLastAnnouncement(
                "dsh web: http://127.0.0.1:3080/?token=first\n"
                        + "dsh web: http://127.0.0.1:3080/?token=second");
        eq("last announcement wins", last == null ? null : last.token, "second");
        EnginePolicy.Announcement none = EnginePolicy.findLastAnnouncement("dsh web: http://127.0.0.1:3080/");
        check("no token -> no announcement", none == null);
        EnginePolicy.Announcement lan = EnginePolicy.findLastAnnouncement(
                "dsh web: http://0.0.0.0:3080/?token=lan123");
        eq("lan url port", lan == null ? null : Integer.valueOf(lan.port), Integer.valueOf(3080));

        // R7：端口已应答但超时没等到 token 公告时，跨阈值只告警一次
        EnginePolicy.TokenWait wait = new EnginePolicy.TokenWait();
        long wt = 5_000_000L;
        check("token wait not before timeout", !wait.notePortAnsweredWithoutToken(wt));
        eq("token wait waited 0 at first answer", Long.valueOf(wait.waitedMs(wt)), Long.valueOf(0L));
        check("token wait still not at threshold-1",
                !wait.notePortAnsweredWithoutToken(wt + EnginePolicy.TOKEN_ANNOUNCE_TIMEOUT_MS - 1L));
        check("token wait fires at threshold",
                wait.notePortAnsweredWithoutToken(wt + EnginePolicy.TOKEN_ANNOUNCE_TIMEOUT_MS));
        eq("token wait waited ms", Long.valueOf(wait.waitedMs(wt + EnginePolicy.TOKEN_ANNOUNCE_TIMEOUT_MS)),
                Long.valueOf(EnginePolicy.TOKEN_ANNOUNCE_TIMEOUT_MS));
        check("token wait is one-shot",
                !wait.notePortAnsweredWithoutToken(wt + EnginePolicy.TOKEN_ANNOUNCE_TIMEOUT_MS + 1L));
        check("token wait detail carries explicit code",
                EnginePolicy.tokenNotAnnouncedDetail(EnginePolicy.TOKEN_ANNOUNCE_TIMEOUT_MS)
                        .startsWith(EnginePolicy.TOKEN_NOT_ANNOUNCED));
        wait.reset();
        check("token wait reset restarts timer", !wait.notePortAnsweredWithoutToken(wt));
        check("token wait reset fires again after threshold",
                wait.notePortAnsweredWithoutToken(wt + EnginePolicy.TOKEN_ANNOUNCE_TIMEOUT_MS));

        // 宽限期 / 退避
        check("grace first", EnginePolicy.graceMs(false) == 240_000L);
        check("grace after up", EnginePolicy.graceMs(true) == 60_000L);
        check("backoff 1", EnginePolicy.backoffMs(1) == 20_000L);
        check("backoff 2", EnginePolicy.backoffMs(2) == 40_000L);
        check("backoff 3", EnginePolicy.backoffMs(3) == 80_000L);
        check("backoff 4", EnginePolicy.backoffMs(4) == 160_000L);
        check("backoff cap 5", EnginePolicy.backoffMs(5) == 300_000L);
        check("backoff cap 9", EnginePolicy.backoffMs(9) == 300_000L);
        check("respawn gap floor", EnginePolicy.respawnGapMs(1) == EnginePolicy.RESPAWN_MIN_GAP_MS);
        check("respawn gap grows", EnginePolicy.respawnGapMs(3) == 80_000L);
        check("consecutive max", EnginePolicy.RESPAWN_CONSECUTIVE_MAX == 3);
        check("healthy stable window", EnginePolicy.HEALTHY_STABLE_MS == 60_000L);

        // 熔断升级判定：自动回滚只切一次未证明代 → 安全模式 → 停住
        eq("fuse rollback eligible", EnginePolicy.fuseAction(true, false, false, false),
                EnginePolicy.FuseAction.AUTO_ROLLBACK);
        eq("fuse no rollback from known-good", EnginePolicy.fuseAction(true, true, false, false),
                EnginePolicy.FuseAction.SAFE_MODE);
        eq("fuse no rollback twice", EnginePolicy.fuseAction(true, false, true, false),
                EnginePolicy.FuseAction.SAFE_MODE);
        eq("fuse no rollback without candidate", EnginePolicy.fuseAction(false, false, false, false),
                EnginePolicy.FuseAction.SAFE_MODE);
        eq("fuse safe mode active + rollback tried -> HALT",
                EnginePolicy.fuseAction(true, false, true, true), EnginePolicy.FuseAction.HALT);
        eq("fuse safe mode active + current known-good -> HALT",
                EnginePolicy.fuseAction(true, true, false, true), EnginePolicy.FuseAction.HALT);
        eq("fuse safe active still rolls back unproven gen once",
                EnginePolicy.fuseAction(true, false, false, true), EnginePolicy.FuseAction.AUTO_ROLLBACK);

        // 熔断账本：窗口内最多 6 次，第 7 次拒绝；过期后可再试；健康后清零
        EnginePolicy.RespawnLedger ledger = new EnginePolicy.RespawnLedger();
        long t0 = 1_000_000L;
        for (int i = 0; i < 6; i++) {
            check("ledger allow #" + (i + 1), ledger.allow(t0 + i * 1000L));
        }
        check("ledger denies 7th", !ledger.allow(t0 + 7_000L));
        eq("ledger count stays 6", Integer.valueOf(ledger.count(t0 + 7_000L)), Integer.valueOf(6));
        check("ledger allows after window", ledger.allow(t0 + 7_000L + EnginePolicy.RESPAWN_WINDOW_MS + 1L));
        ledger.onHealthy();
        eq("healthy clears ledger", Integer.valueOf(ledger.count(t0 + 8_000L)), Integer.valueOf(0));

        // 账本跨进程快照/恢复
        EnginePolicy.RespawnLedger saved = new EnginePolicy.RespawnLedger();
        check("saved allow 1", saved.allow(t0));
        check("saved allow 2", saved.allow(t0 + 1_000L));
        long[] snapshot = saved.attempts();
        eq("attempts snapshot length", Integer.valueOf(snapshot.length), Integer.valueOf(2));
        EnginePolicy.RespawnLedger restored = new EnginePolicy.RespawnLedger();
        restored.restore(snapshot);
        eq("restored ledger count", Integer.valueOf(restored.count(t0 + 2_000L)), Integer.valueOf(2));
        for (int i = 0; i < 4; i++) {
            check("restored ledger allow #" + (i + 3), restored.allow(t0 + 2_000L + i * 1_000L));
        }
        check("restored ledger denies 7th", !restored.allow(t0 + 9_000L));
        EnginePolicy.RespawnLedger blank = new EnginePolicy.RespawnLedger();
        blank.restore(new long[]{-5L, 0L, t0});
        eq("restore ignores invalid timestamps", Integer.valueOf(blank.count(t0 + 1_000L)), Integer.valueOf(1));

        System.out.println(failures == 0 ? "EnginePolicyTest ALL PASS (" + checks + " checks)"
                : "EnginePolicyTest FAILURES " + failures + "/" + checks);
        if (failures != 0) System.exit(1);
    }
}

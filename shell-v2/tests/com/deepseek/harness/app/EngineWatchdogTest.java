package com.deepseek.harness.app;

import com.deepseek.harness.app.EnginePolicy.ProbeKind;

import java.io.File;

/**
 * EngineWatchdog（看门狗纯判定核心）单测：注入时钟（方法参数）、进程存活、探测结果，
 * 覆盖进程死、进程活着端口不答、连续失败退避、4 分钟 half-dead 循环刹车、稳定健康清零、
 * 以及熔断状态落盘后「CoreService/进程重启 → 读回」的恢复路径。
 */
public final class EngineWatchdogTest {

    private static final long T = 2_000_000L;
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

    public static void main(String[] args) {
        testDeadProcess();
        testRapidCrashBackoffAndConsecutiveFuse();
        testStartupFailureBackoffAndFuse();
        testHalfDeadGraceAndStuckKillGap();
        testFourMinuteHalfDeadLoopIsBraked();
        testStableHealthyResetsFailures();
        testPersistenceAndRestartRecovery(args);

        System.out.println(failures == 0 ? "EngineWatchdogTest ALL PASS (" + checks + " checks)"
                : "EngineWatchdogTest FAILURES " + failures + "/" + checks);
        if (failures != 0) System.exit(1);
    }

    private static void testDeadProcess() {
        EngineWatchdog w = new EngineWatchdog();
        w.noteSpawned(T);
        EngineWatchdog.TickResult r = w.tick(T + 5_000L, false, ProbeKind.DOWN, 3080, "READY");
        eq("dead process -> RESPAWN", r.action, EngineWatchdog.TickAction.RESPAWN);
        eq("dead process reason", r.reason, "node died (state=READY)");
        check("dead process not half-dead", !r.halfDead);

        EngineWatchdog.FailureDecision d = w.onFailure(T + 5_000L, false);
        eq("first failure -> RETRY", d.kind, EngineWatchdog.FailureKind.RETRY);
        eq("first failure immediate retry", Long.valueOf(d.delayMs), Long.valueOf(0L));
        eq("first failure consecutive=1", Integer.valueOf(d.consecutiveFailures), Integer.valueOf(1));
        eq("first failure window=1", Integer.valueOf(d.windowCount), Integer.valueOf(1));
        check("not halted after first failure", !w.isHalted());
    }

    private static void testRapidCrashBackoffAndConsecutiveFuse() {
        EngineWatchdog w = new EngineWatchdog();
        w.noteSpawned(T);
        long f1 = T + 1_000L;
        EngineWatchdog.FailureDecision d1 = w.onFailure(f1, false);
        eq("rapid d1 delay", Long.valueOf(d1.delayMs), Long.valueOf(0L));
        eq("rapid d1 consecutive", Integer.valueOf(d1.consecutiveFailures), Integer.valueOf(1));
        w.noteSpawned(f1);

        // 第 2 次失败：距上次重拉 1s，gap(2)=40s → 还要等 39s
        EngineWatchdog.FailureDecision d2 = w.onFailure(f1 + 1_000L, false);
        eq("rapid d2 backoff delay", Long.valueOf(d2.delayMs), Long.valueOf(39_000L));
        eq("rapid d2 consecutive", Integer.valueOf(d2.consecutiveFailures), Integer.valueOf(2));
        eq("rapid d2 window", Integer.valueOf(d2.windowCount), Integer.valueOf(2));
        // onFailure 把 lastRespawnAt 排到 f1+40s；进程在 f1+41s 又挂
        EngineWatchdog.FailureDecision d3 = w.onFailure(f1 + 41_000L, false);
        eq("rapid d3 backoff delay", Long.valueOf(d3.delayMs), Long.valueOf(79_000L));
        eq("rapid d3 consecutive", Integer.valueOf(d3.consecutiveFailures), Integer.valueOf(3));
        // 第 4 次连续失败：连续预算耗尽，直接熔断
        EngineWatchdog.FailureDecision d4 = w.onFailure(f1 + 42_000L, false);
        eq("rapid d4 FUSE", d4.kind, EngineWatchdog.FailureKind.FUSE);
        eq("rapid d4 cause consecutive", d4.fuseCause, "consecutive");
        check("rapid d4 halted", w.isHalted());
        eq("rapid d4 window still below old cap", Boolean.valueOf(d4.windowCount < 6), Boolean.TRUE);

        EngineWatchdog.TickResult after = w.tick(f1 + 50_000L, false, ProbeKind.DOWN, 3080, "READY");
        eq("halted tick WAIT", after.action, EngineWatchdog.TickAction.WAIT);
        EngineWatchdog.FailureDecision again = w.onFailure(f1 + 50_000L, false);
        eq("halted failure FUSE", again.kind, EngineWatchdog.FailureKind.FUSE);
        eq("halted failure cause", again.fuseCause, "halted");
    }

    private static void testStartupFailureBackoffAndFuse() {
        EngineWatchdog w = new EngineWatchdog();
        long t = T;
        EngineWatchdog.FailureDecision s1 = w.onFailure(t, true);
        eq("startup s1 RETRY", s1.kind, EngineWatchdog.FailureKind.RETRY);
        eq("startup s1 delay 20s", Long.valueOf(s1.delayMs), Long.valueOf(20_000L));
        eq("startup s1 consecutive", Integer.valueOf(s1.consecutiveFailures), Integer.valueOf(1));
        EngineWatchdog.FailureDecision s2 = w.onFailure(t + 20_000L, true);
        eq("startup s2 delay 40s", Long.valueOf(s2.delayMs), Long.valueOf(40_000L));
        eq("startup s2 consecutive", Integer.valueOf(s2.consecutiveFailures), Integer.valueOf(2));
        EngineWatchdog.FailureDecision s3 = w.onFailure(t + 60_000L, true);
        eq("startup s3 delay 80s", Long.valueOf(s3.delayMs), Long.valueOf(80_000L));
        eq("startup s3 consecutive", Integer.valueOf(s3.consecutiveFailures), Integer.valueOf(3));
        EngineWatchdog.FailureDecision s4 = w.onFailure(t + 140_000L, true);
        eq("startup s4 FUSE", s4.kind, EngineWatchdog.FailureKind.FUSE);
        eq("startup s4 cause", s4.fuseCause, "consecutive");
        check("startup fuse halted", w.isHalted());
    }

    private static void testHalfDeadGraceAndStuckKillGap() {
        // 从未起来过：240s 宽限，期间不误杀；边界上刚好超时才算 half-dead
        EngineWatchdog w = new EngineWatchdog();
        w.noteSpawned(T);
        EngineWatchdog.TickResult before = w.tick(T + 239_000L, true, ProbeKind.DOWN, 3080, "WAITING_HTTP");
        eq("first boot grace holds", before.action, EngineWatchdog.TickAction.WAIT);
        EngineWatchdog.TickResult boundary = w.tick(T + 240_000L, true, ProbeKind.DOWN, 3080, "WAITING_HTTP");
        eq("first boot grace boundary waits", boundary.action, EngineWatchdog.TickAction.WAIT);
        EngineWatchdog.TickResult kill = w.tick(T + 240_001L, true, ProbeKind.DOWN, 3080, "WAITING_HTTP");
        eq("first boot grace exceeded -> RESPAWN", kill.action, EngineWatchdog.TickAction.RESPAWN);
        check("half-dead flagged", kill.halfDead);
        check("half-dead reason has port", kill.reason.contains("port 3080"));
        check("half-dead reason has everUp=false", kill.reason.contains("(everUp=false)"));

        // 起来过再掉线：60s 宽限 + 两次强杀间隔 120s
        EngineWatchdog w2 = new EngineWatchdog();
        w2.noteSpawned(T);
        EngineWatchdog.TickResult up = w2.tick(T + 1_000L, true, ProbeKind.AUTH_REQUIRED, 3080, "WAITING_HTTP");
        eq("auth required counts as healthy", up.action, EngineWatchdog.TickAction.HEALTHY);
        EngineWatchdog.TickResult hold = w2.tick(T + 61_000L, true, ProbeKind.DOWN, 3080, "READY");
        eq("after-up grace holds at 60s", hold.action, EngineWatchdog.TickAction.WAIT);
        EngineWatchdog.TickResult kill2 = w2.tick(T + 61_001L, true, ProbeKind.DOWN, 3080, "READY");
        eq("after-up grace exceeded -> RESPAWN", kill2.action, EngineWatchdog.TickAction.RESPAWN);
        check("second half-dead reason everUp=true", kill2.reason.contains("(everUp=true)"));
        EngineWatchdog.FailureDecision d = w2.onFailure(T + 61_001L, false);
        eq("half-dead failure allowed", d.kind, EngineWatchdog.FailureKind.RETRY);
        w2.noteSpawned(T + 61_001L);
        // 再起来一次，然后 60s 后又掉线：此时距上次强杀才 61s，受 120s 强杀最小间隔保护
        EngineWatchdog.TickResult up2 = w2.tick(T + 62_001L, true, ProbeKind.AUTH_REQUIRED, 3080, "READY");
        eq("second up healthy", up2.action, EngineWatchdog.TickAction.HEALTHY);
        EngineWatchdog.TickResult gapHold = w2.tick(T + 122_002L, true, ProbeKind.DOWN, 3080, "READY");
        eq("stuck kill min gap holds", gapHold.action, EngineWatchdog.TickAction.WAIT);
        EngineWatchdog.TickResult gapPass = w2.tick(T + 181_002L, true, ProbeKind.DOWN, 3080, "READY");
        eq("stuck kill min gap passed -> RESPAWN", gapPass.action, EngineWatchdog.TickAction.RESPAWN);
    }

    private static void testFourMinuteHalfDeadLoopIsBraked() {
        EngineWatchdog w = new EngineWatchdog();
        long spawn = T;
        w.noteSpawned(spawn);
        int allowed = 0;
        boolean fused = false;
        for (int i = 0; i < 4; i++) {
            long killAt = spawn + 240_001L;
            EngineWatchdog.TickResult tr = w.tick(killAt, true, ProbeKind.DOWN, 3080, "WAITING_HTTP");
            eq("loop #" + (i + 1) + " half-dead tick", tr.action, EngineWatchdog.TickAction.RESPAWN);
            EngineWatchdog.FailureDecision d = w.onFailure(killAt, false);
            if (d.kind == EngineWatchdog.FailureKind.RETRY) {
                allowed++;
                check("loop #" + (i + 1) + " window below old cap 6", d.windowCount < 6);
                w.noteSpawned(killAt);
                spawn = killAt;
            } else {
                fused = true;
                eq("loop fuse cause consecutive", d.fuseCause, "consecutive");
                eq("loop fused on 4th failure", Integer.valueOf(i + 1), Integer.valueOf(4));
                eq("loop consecutive at fuse", Integer.valueOf(d.consecutiveFailures), Integer.valueOf(3));
                check("loop window never reached old cap", d.windowCount < 6);
            }
        }
        check("4-minute half-dead loop braked after 3 respawns", fused && allowed == 3);
        check("loop watchdog halted", w.isHalted());
    }

    private static void testStableHealthyResetsFailures() {
        EngineWatchdog w = new EngineWatchdog();
        w.noteSpawned(T);
        w.onFailure(T + 1_000L, false);
        w.noteSpawned(T + 1_000L);
        EngineWatchdog.TickResult up1 = w.tick(T + 2_000L, true, ProbeKind.AUTH_REQUIRED, 3080, "WAITING_HTTP");
        eq("healthy tick 1", up1.action, EngineWatchdog.TickAction.HEALTHY);
        eq("brief health keeps consecutive", Integer.valueOf(up1.consecutiveFailures), Integer.valueOf(1));
        EngineWatchdog.TickResult up2 = w.tick(T + 2_000L + 59_999L, true, ProbeKind.AUTH_REQUIRED, 3080, "READY");
        eq("59.999s health keeps consecutive", Integer.valueOf(up2.consecutiveFailures), Integer.valueOf(1));
        check("59.999s health keeps window", up2.windowCount == 1);
        EngineWatchdog.TickResult up3 = w.tick(T + 2_000L + 60_000L, true, ProbeKind.AUTH_REQUIRED, 3080, "READY");
        eq("60s stable health resets consecutive", Integer.valueOf(up3.consecutiveFailures), Integer.valueOf(0));
        eq("60s stable health resets window", Integer.valueOf(up3.windowCount), Integer.valueOf(0));

        // PLUGIN_FAILED 不算稳定健康，不清失败预算
        EngineWatchdog w2 = new EngineWatchdog();
        w2.noteSpawned(T);
        w2.onFailure(T + 1_000L, false);
        EngineWatchdog.TickResult pf = w2.tick(T + 120_000L, true, ProbeKind.PLUGIN_FAILED, 3080, "READY");
        eq("plugin failed still answers", pf.action, EngineWatchdog.TickAction.HEALTHY);
        eq("plugin failed does not reset consecutive", Integer.valueOf(pf.consecutiveFailures), Integer.valueOf(1));
    }

    private static void testPersistenceAndRestartRecovery(String[] args) {
        File base = new File(args.length > 0 ? args[0]
                : new File(System.getProperty("java.io.tmpdir"), "dsh-watchdog-test-" + System.nanoTime()).getAbsolutePath());
        deleteRecursive(base);
        File dir = new File(base, "shell");
        EngineStateStore store = new EngineStateStore(dir);

        // 制造一次连续失败熔断
        EngineWatchdog w = new EngineWatchdog();
        long t = T;
        for (int i = 0; i < 3; i++) {
            EngineWatchdog.FailureDecision d = w.onFailure(t, true);
            eq("pre-fuse retry #" + (i + 1), d.kind, EngineWatchdog.FailureKind.RETRY);
            t += d.delayMs;
        }
        EngineWatchdog.FailureDecision fuse = w.onFailure(t, true);
        eq("pre-fuse 4th FUSE", fuse.kind, EngineWatchdog.FailureKind.FUSE);
        store.save("STOPPED", "连续启动失败已熔断（test）", w.isHalted(), w.windowCount(t),
                3080, w.lastServerOkAt(), w.consecutiveFailures(), w.respawnAttempts(), "gen-old");

        // 模拟 CoreService/进程重启：重新构造 store 与 watchdog，只从 state.json 恢复
        EngineStateStore.Snapshot restored = new EngineStateStore(dir).load();
        EngineWatchdog restarted = new EngineWatchdog(restored);
        check("restart restores halted", restarted.isHalted());
        eq("restart restores consecutive", Integer.valueOf(restarted.consecutiveFailures()), Integer.valueOf(3));
        eq("restart restores attempts", Integer.valueOf(restarted.respawnAttempts().length), Integer.valueOf(3));
        EngineWatchdog.TickResult dead = restarted.tick(t + 10_000L, false, ProbeKind.DOWN, 3080, "READY");
        eq("restored halt blocks tick respawn", dead.action, EngineWatchdog.TickAction.WAIT);
        EngineWatchdog.FailureDecision haltedFailure = restarted.onFailure(t + 10_000L, false);
        eq("restored halt blocks failure retry", haltedFailure.kind, EngineWatchdog.FailureKind.FUSE);
        eq("restored halt cause", haltedFailure.fuseCause, "halted");

        // 用户手动恢复（兜底页「重新启动」）：resetAll 解除熔断、清空账本，可再次重拉
        restarted.resetAll();
        check("manual reset clears halted", !restarted.isHalted());
        eq("manual reset clears consecutive", Integer.valueOf(restarted.consecutiveFailures()), Integer.valueOf(0));
        eq("manual reset clears attempts", Integer.valueOf(restarted.respawnAttempts().length), Integer.valueOf(0));
        EngineWatchdog.TickResult canRetry = restarted.tick(t + 20_000L, false, ProbeKind.DOWN, 3080, "READY");
        eq("after manual reset dead -> RESPAWN", canRetry.action, EngineWatchdog.TickAction.RESPAWN);
        EngineWatchdog.FailureDecision afterReset = restarted.onFailure(t + 20_000L, false);
        eq("after manual reset failure allowed", afterReset.kind, EngineWatchdog.FailureKind.RETRY);
        eq("after manual reset immediate", Long.valueOf(afterReset.delayMs), Long.valueOf(0L));

        // 非熔断状态的账本/连续失败也要跨进程恢复：重启后只差一次失败就再次熔断
        EngineStateStore store2 = new EngineStateStore(new File(base, "shell2"));
        store2.save("READY", "", false, 2, 3080, 0L, 2, new long[]{t, t + 20_000L}, "");
        EngineWatchdog resumed = new EngineWatchdog(store2.load());
        check("resumed not halted", !resumed.isHalted());
        eq("resumed consecutive", Integer.valueOf(resumed.consecutiveFailures()), Integer.valueOf(2));
        EngineWatchdog.FailureDecision next = resumed.onFailure(t + 200_000L, false);
        eq("resumed failure allowed (3rd)", next.kind, EngineWatchdog.FailureKind.RETRY);
        eq("resumed consecutive becomes 3", Integer.valueOf(next.consecutiveFailures), Integer.valueOf(3));
        EngineWatchdog.FailureDecision over = resumed.onFailure(t + 400_000L, false);
        eq("resumed next failure FUSE", over.kind, EngineWatchdog.FailureKind.FUSE);
        eq("resumed fuse cause consecutive", over.fuseCause, "consecutive");

        deleteRecursive(base);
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

package com.deepseek.harness.app;

/**
 * 引擎看门狗的纯判定核心（不依赖 Android，可在 proot JDK17 直接单测）。
 *
 * 调用方（EngineSupervisor）负责真正的 HTTP 探测、进程句柄、杀进程/拉起/取证；
 * 这里只决定「这一拍该等、该算健康、还是该重拉」以及「这次失败还能不能再拉」。
 * 所有时间都由调用方传入（可注入时钟），进程存活与探测结果也由调用方作为入参传进来。
 *
 * 失败语义（与 EnginePolicy 常量配套）：
 *   1. 宽限：进程活着但端口不答话时，从未起来过给 GRACE_FIRST_BOOT_MS(240s)，起来过给
 *      GRACE_AFTER_UP_MS(60s)；两次强杀间隔至少 STUCK_KILL_MIN_GAP_MS(120s)。宽限内不误杀。
 *   2. 重拉：进程死了/强杀后，第 n 次「连续失败」允许重拉时给出退避等待：
 *      首次失败立即重拉；之后下一次重拉尝试不早于「上次重拉尝试 + respawnGapMs(n)」
 *      （n=1:20s, 2:40s, 3:80s, 4:160s, 5+:300s；与 20s 最小间隔取大值）。
 *   3. 连续失败预算：没有稳定健康间隔时最多连续重拉 RESPAWN_CONSECUTIVE_MAX(3) 次，
 *      第 4 次连续失败直接熔断（halted=true）。这解决「每 4 分钟一次 half-dead」在
 *      6 次/600s 时间窗账本里永远到不了熔断的问题；时间窗账本继续保留作为突发兜底。
 *   4. 稳定健康：引擎连续应答（非 PLUGIN_FAILED）满 HEALTHY_STABLE_MS(60s) 才清零连续失败与账本；
 *      短暂应答一下又挂（抖动）不会把失败预算清掉。
 *   5. 手动恢复（restart/自动回滚/自动安全模式）调用 resetAll() 清零全部失败状态。
 */
public final class EngineWatchdog {

    public enum TickAction { WAIT, HEALTHY, RESPAWN }

    public static final class TickResult {
        public final TickAction action;
        public final String reason;
        public final boolean halfDead;
        public final boolean everUp;
        public final int consecutiveFailures;
        public final int windowCount;

        TickResult(TickAction action, String reason, boolean halfDead, boolean everUp,
                   int consecutiveFailures, int windowCount) {
            this.action = action;
            this.reason = reason == null ? "" : reason;
            this.halfDead = halfDead;
            this.everUp = everUp;
            this.consecutiveFailures = consecutiveFailures;
            this.windowCount = windowCount;
        }
    }

    public enum FailureKind { RETRY, FUSE }

    public static final class FailureDecision {
        public final FailureKind kind;
        /** 允许重拉时，距离下一次拉起还要等多久（毫秒；0 表示立即）。 */
        public final long delayMs;
        public final int consecutiveFailures;
        public final int windowCount;
        /** 熔断原因：consecutive（连续失败预算）/ window（600s 账本）/ halted（已熔断）。 */
        public final String fuseCause;

        FailureDecision(FailureKind kind, long delayMs, int consecutiveFailures,
                        int windowCount, String fuseCause) {
            this.kind = kind;
            this.delayMs = Math.max(0L, delayMs);
            this.consecutiveFailures = consecutiveFailures;
            this.windowCount = windowCount;
            this.fuseCause = fuseCause == null ? "" : fuseCause;
        }
    }

    private final EnginePolicy.RespawnLedger ledger = new EnginePolicy.RespawnLedger();
    private int consecutiveFailures;
    private boolean halted;
    private long engineSpawnAt;
    private long lastServerOkAt;
    private long lastStuckKillAt;
    /** 上一次重拉尝试（或被排期的重拉）的时间点；0 表示本次运行还没有重拉过。 */
    private long lastRespawnAt;
    private long healthySince;

    public EngineWatchdog() {}

    /** 从 state.json 恢复熔断/连续失败/时间窗账本（CoreService 或进程重启后）。 */
    public EngineWatchdog(EngineStateStore.Snapshot restored) {
        if (restored == null) return;
        this.halted = restored.halted;
        this.consecutiveFailures = Math.max(0, restored.consecutiveFailures);
        this.ledger.restore(restored.respawnAttempts);
        long[] times = restored.respawnAttempts;
        if (times != null) {
            for (int i = 0; i < times.length; i++) {
                if (times[i] > lastRespawnAt) lastRespawnAt = times[i];
            }
        }
    }

    /** 手动重启 / 自动回滚 / 自动安全模式 / 端口切换：清零失败、账本、熔断与计时。 */
    public synchronized void resetAll() {
        ledger.onHealthy();
        consecutiveFailures = 0;
        halted = false;
        engineSpawnAt = 0L;
        lastServerOkAt = 0L;
        lastStuckKillAt = 0L;
        lastRespawnAt = 0L;
        healthySince = 0L;
    }

    public synchronized void setHalted(boolean value) { halted = value; }

    public synchronized boolean isHalted() { return halted; }

    public synchronized int consecutiveFailures() { return consecutiveFailures; }

    public synchronized int windowCount(long now) {
        return ledger.count(now);
    }

    public synchronized long[] respawnAttempts() {
        return ledger.attempts();
    }

    public synchronized long lastServerOkAt() { return lastServerOkAt; }

    public synchronized long engineSpawnAt() { return engineSpawnAt; }

    public synchronized long lastRespawnAt() { return lastRespawnAt; }

    /** 新进程已拉起：记录启动时间，重置「连续健康」计时。 */
    public synchronized void noteSpawned(long now) {
        engineSpawnAt = now;
        healthySince = 0L;
    }

    /**
     * 引擎端口已应答（readiness watcher / token 公告 / 看门狗探测都走这里）。
     * 只有连续应答满 HEALTHY_STABLE_MS 才清失败预算；PLUGIN_FAILED 不算健康。
     */
    public synchronized void noteHealthyAnswer(long now, EnginePolicy.ProbeKind kind) {
        if (EnginePolicy.engineAnswers(kind)) noteUp(now, kind);
    }

    private void noteUp(long now, EnginePolicy.ProbeKind kind) {
        lastServerOkAt = now;
        if (kind == EnginePolicy.ProbeKind.PLUGIN_FAILED) {
            healthySince = 0L;
            return;
        }
        if (healthySince == 0L) healthySince = now;
        if (now - healthySince >= EnginePolicy.HEALTHY_STABLE_MS) {
            consecutiveFailures = 0;
            ledger.onHealthy();
            lastRespawnAt = 0L;
            healthySince = now;
        }
    }

    /**
     * 看门狗一拍：由调用方给出当前时间、进程是否活着、无 token 探测结果与状态名。
     * 返回 RESPAWN 时调用方应走失败处理（onFailure → 快照 → 清场 → 按返回延迟重拉）。
     */
    public synchronized TickResult tick(long now, boolean processAlive, EnginePolicy.ProbeKind kind,
                                        int enginePort, String stateName) {
        if (EnginePolicy.engineAnswers(kind)) {
            noteUp(now, kind);
            if (halted) {
                // 引擎其实已经恢复应答：解除熔断并清掉失败预算（保留最近的恢复机会）。
                halted = false;
                consecutiveFailures = 0;
                ledger.onHealthy();
                lastRespawnAt = 0L;
            }
            return new TickResult(TickAction.HEALTHY, "", false, lastServerOkAt > 0L,
                    consecutiveFailures, windowCount(now));
        }
        healthySince = 0L;
        if (halted) {
            return new TickResult(TickAction.WAIT, "", false, lastServerOkAt > 0L,
                    consecutiveFailures, windowCount(now));
        }
        if (!processAlive) {
            String reason = "node died (state=" + (stateName == null ? "" : stateName) + ")";
            return new TickResult(TickAction.RESPAWN, reason, false, lastServerOkAt > 0L,
                    consecutiveFailures, windowCount(now));
        }
        // 进程活着但端口不答话：按「是否曾经起来过」给宽限；宽限内视为还在启动，不误杀。
        boolean everUp = lastServerOkAt > 0L;
        long base = Math.max(engineSpawnAt, lastServerOkAt);
        long grace = EnginePolicy.graceMs(everUp);
        if (now - base > grace && now - lastStuckKillAt > EnginePolicy.STUCK_KILL_MIN_GAP_MS) {
            lastStuckKillAt = now;
            lastServerOkAt = 0L; // 强杀后重新计 everUp 基线（与旧壳一致）
            String reason = "half-dead: pid alive, port " + enginePort + " unresponsive for "
                    + ((now - base) / 1000L) + "s (everUp=" + everUp + ")";
            return new TickResult(TickAction.RESPAWN, reason, true, everUp,
                    consecutiveFailures, windowCount(now));
        }
        return new TickResult(TickAction.WAIT, "", false, everUp,
                consecutiveFailures, windowCount(now));
    }

    /**
     * 记一次失败并判定还能不能重拉：
     *   - 先看连续失败预算（RESPAWN_CONSECUTIVE_MAX），再看 600s 时间窗账本；
     *   - 都不拒绝才记入账本、连续失败 +1，并按 respawnGapMs(n) 算出本次重拉延迟；
     *   - 任一拒绝则立刻 halted=true（熔断），调用方再走「回滚/安全模式/停住」升级。
     *
     * @param startupFailure true 表示这次失败发生在「还没有进程在跑」的启动阶段（prepare/spawn 失败），
     *                       首次也至少等一个退避间隔，避免瞬间死循环重试。
     */
    public synchronized FailureDecision onFailure(long now, boolean startupFailure) {
        int window = ledger.count(now);
        if (halted) {
            return new FailureDecision(FailureKind.FUSE, 0L, consecutiveFailures, window, "halted");
        }
        if (consecutiveFailures >= EnginePolicy.RESPAWN_CONSECUTIVE_MAX) {
            halted = true;
            return new FailureDecision(FailureKind.FUSE, 0L, consecutiveFailures, window, "consecutive");
        }
        if (!ledger.allow(now)) {
            halted = true;
            return new FailureDecision(FailureKind.FUSE, 0L, consecutiveFailures, window, "window");
        }
        consecutiveFailures++;
        healthySince = 0L;
        long gap = EnginePolicy.respawnGapMs(consecutiveFailures);
        long delay;
        if (lastRespawnAt <= 0L) {
            // 本次运行第一次失败：普通守护失败立即重拉（保持原「单次崩溃快速恢复」）；
            // 启动阶段失败则先等一个退避间隔，避免 prepare/spawn 立即失败时紧循环。
            delay = startupFailure ? gap : 0L;
        } else {
            delay = Math.max(0L, lastRespawnAt + gap - now);
        }
        lastRespawnAt = now + delay;
        return new FailureDecision(FailureKind.RETRY, delay, consecutiveFailures,
                ledger.count(now), "");
    }
}

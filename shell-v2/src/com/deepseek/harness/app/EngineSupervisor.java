package com.deepseek.harness.app;

import android.content.Context;
import android.util.Log;

import com.deepseek.harness.diag.FaultRecorder;
import com.deepseek.harness.diag.StartupTrace;
import com.deepseek.harness.upgrade.UpgradeCoordinator;
import com.deepseek.harness.upgrade.PayloadLayout;
import com.deepseek.harness.web.CtlExtras;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * 新壳引擎守护（t066）：状态机 + 启动 + token 获取 + 看门狗熔断 + 重启前取证。
 *
 * 与旧壳的区别：
 *   1. 启停、健康、看门狗、ScheduleExecutor 的「确保引擎在跑」收敛到这一个类；
 *   2. readiness 全部是条件判断（HTTP 探测 + stdout token 公告事件），没有固定 sleep 等就绪；
 *   3. token 从自己持有的 stdout 流上按行解析，不读日志尾部猜「最后一次」（避免新旧 token 混用）；
 *   4. 健康探测永远不带 token（一次性 token 不能被探测消耗）；
 *   5. 每次重拉/强杀前写独立故障快照（FaultRecorder），失败原因持久化（EngineStateStore）。
 */
public final class EngineSupervisor {

    private static final String TAG = "EngineSupervisor";

    public enum State {
        IDLE, PREPARING, SPAWNING, WAITING_HTTP, WAITING_TOKEN,
        READY, DEGRADED, FAILED, BACKOFF, STOPPED
    }

    public interface Listener {
        void onState(State state, String detail);

        /** 引擎 HTTP 可用且拿到 token（可直接给 WebView 加载）。 */
        void onReady(String tokenizedUrl);

        /** 重拉/强杀前生成的故障快照；可能为 null（取证失败不影响重启流程）。 */
        void onFault(File snapshot, String reason);
    }

    private static volatile EngineSupervisor instance;

    public static EngineSupervisor get(Context ctx) {
        EngineSupervisor s = instance;
        if (s != null) return s;
        synchronized (EngineSupervisor.class) {
            if (instance == null) instance = new EngineSupervisor(ctx.getApplicationContext());
            return instance;
        }
    }

    private final Context ctx;
    private volatile int enginePort;
    private final EngineStateStore stateStore;
    private final EngineWatchdog watchdog;
    private final CopyOnWriteArrayList<Listener> listeners = new CopyOnWriteArrayList<Listener>();
    private final Object lock = new Object();
    /** 串行化停止/重启：避免“划掉退出”的后台线程撞上“重开即启动”的线程。 */
    private final Object controlLock = new Object();
    private int stopGeneration;
    private final Object spawnLock = new Object();
    private final Object retryLock = new Object();

    private volatile State state = State.IDLE;
    private volatile String stateDetail = "";
    private volatile Process process;
    private volatile String tokenizedUrl;
    private volatile boolean userStopped;
    /** 最近任务划掉触发的停止：重新打开 App 时按正常冷启动自动恢复，不落兜底页。 */
    private volatile boolean stoppedByExit;
    private volatile boolean ensureQueued;
    /** 失败处理（取证/清场/升级切换）进行中：不让并发 ensure 抢跑，避免把新拉起的引擎当旧进程清掉。 */
    private volatile boolean failureInProgress;
    private final EnginePolicy.TokenWait tokenWait = new EnginePolicy.TokenWait();
    private volatile Thread watchdogThread;
    private volatile Thread retryThread;
    private volatile long retryToken;
    private volatile boolean retryScheduled;
    /** 本次 spawn 开始时引擎日志的长度；故障快照只取这之后的行，不混旧日志。 */
    private volatile long engineLogOffset = -1L;
    /** 最近一次自动回滚所离开的 generation；同一代不再自动回切，避免 generation 乒乓。 */
    private volatile String autoRollbackGeneration = "";

    private EngineSupervisor(Context ctx) {
        this.ctx = ctx;
        this.enginePort = EnginePorts.current(ctx);
        this.stateStore = new EngineStateStore(new File(ctx.getFilesDir(), "shell"));
        EngineStateStore.Snapshot restored = stateStore.load();
        this.watchdog = new EngineWatchdog(restored);
        this.autoRollbackGeneration = restored.autoRollbackGeneration == null
                ? "" : restored.autoRollbackGeneration;
        if (watchdog.isHalted()) {
            // 熔断跨进程恢复：CoreService/进程重启后不自动再拉，等用户从兜底页手动恢复。
            this.state = State.STOPPED;
            this.stateDetail = restored.reason == null || restored.reason.isEmpty()
                    ? "上次连续启动失败已熔断，等待手动恢复" : restored.reason;
            FaultRecorder.logEvent(ctx, "SUPERVISOR", "restored fuse from state.json: " + stateDetail);
        }
    }

    // ---- 只读视图（Activity / 兜底页 / 诊断） ----

    public State state() { return state; }

    public String stateDetail() { return stateDetail; }

    public int enginePort() { return enginePort; }

    public String tokenizedUrl() { return tokenizedUrl; }

    public boolean userStopped() { return userStopped; }

    public boolean stoppedByExit() { return stoppedByExit; }

    public boolean halted() { return watchdog.isHalted(); }

    public EngineStateStore.Snapshot lastPersistedState() { return stateStore.load(); }

    public void addListener(Listener l) {
        if (l != null && !listeners.contains(l)) listeners.add(l);
    }

    public void removeListener(Listener l) {
        if (l != null) listeners.remove(l);
    }

    // ---- 对外动作 ----

    /** 确保引擎在跑（幂等）。可被 Activity、CoreService、闹钟唤醒、系统桥重复调用。 */
    public void ensureRunning(final String reason) {
        if (userStopped || failureInProgress) return;
        synchronized (lock) {
            if (watchdog.isHalted()) return;
            if (ensureQueued) return;
            if (process != null && process.isAlive() && isActiveState(state)) return;
            ensureQueued = true;
        }
        cancelScheduledRetry();
        Thread t = new Thread(new Runnable() {
            public void run() {
                try {
                    doEnsureRunning(reason);
                } catch (Throwable t) {
                    onSpawnFailure("UNEXPECTED: " + t);
                } finally {
                    synchronized (lock) { ensureQueued = false; }
                }
            }
        }, "engine-ensure");
        t.setDaemon(true);
        t.start();
    }

    /** 用户停止：不再自动拉起。会阻塞最多约 6 秒等旧进程退出，请在后台线程调用。 */
    public void stopByUser() {
        synchronized (controlLock) {
            synchronized (lock) {
                userStopped = true;
                stoppedByExit = false;
                stopGeneration++;
            }
            stopEngine("stop by user", "用户停止了引擎");
        }
    }

    /** 最近任务划掉：在主线程同步落停止标记，重开 App 的 onCreate 立刻能看见。 */
    public int markExitStop() {
        synchronized (lock) {
            userStopped = true;
            stoppedByExit = true;
            return ++stopGeneration;
        }
    }

    /** 真正执行划掉退出：若期间用户已重开/手动恢复（代次变了），放弃这次停止并返回 false。 */
    public boolean finishExitStop(int mark, Runnable afterStop) {
        synchronized (controlLock) {
            synchronized (lock) {
                if (stopGeneration != mark) return false;
            }
            stopEngine("stop by task removal", "退出应用，引擎已停止");
            if (afterStop != null) afterStop.run();
            return true;
        }
    }

    private void stopEngine(String event, String detail) {
        cancelScheduledRetry();
        FaultRecorder.logEvent(ctx, "SUPERVISOR", event);
        try {
            EngineProcess.reap(ctx, enginePort, process);
        } catch (Throwable t) {
            FaultRecorder.logEvent(ctx, "SUPERVISOR", "stop reap failed: " + t);
        }
        process = null;
        tokenizedUrl = null;
        transition(State.STOPPED, detail);
    }

    /** 手动恢复/重启：解除用户停止与熔断，清残留后重新拉起。会阻塞，后台线程调用。 */
    public void restart() {
        FaultRecorder.logEvent(ctx, "SUPERVISOR", "manual restart");
        synchronized (controlLock) {
            synchronized (lock) {
                userStopped = false;
                stoppedByExit = false;
                stopGeneration++;
            }
            cancelScheduledRetry();
            watchdog.resetAll();
            try {
                EngineProcess.reap(ctx, enginePort, process);
            } catch (Throwable t) {
                FaultRecorder.logEvent(ctx, "SUPERVISOR", "restart reap failed: " + t);
            }
            process = null;
            tokenizedUrl = null;
            transition(State.IDLE, "手动重启");
            ensureRunning("manual-restart");
        }
    }

    /**
     * 切换引擎端口：先停掉旧端口上的引擎，把系统桥挪到新端口，再在新端口重拉。
     * 端口本身由调用方用 EnginePorts.save 落盘；这里只管运行态。会阻塞等旧进程退出，须在后台线程调用。
     */
    public void switchPort(final int newPort) {
        if (!EnginePorts.valid(newPort) || newPort == enginePort) return;
        final int oldPort = enginePort;
        synchronized (lock) {
            userStopped = true;   // 切换期间别让看门狗按旧端口重拉
        }
        cancelScheduledRetry();
        FaultRecorder.logEvent(ctx, "SUPERVISOR", "port switch " + oldPort + " -> " + newPort);
        try {
            EngineProcess.reap(ctx, oldPort, process);
        } catch (Throwable t) {
            FaultRecorder.logEvent(ctx, "SUPERVISOR", "port switch reap failed: " + t);
        }
        process = null;
        tokenizedUrl = null;
        enginePort = newPort;
        try {
            BridgeHost.start(ctx, newPort);
        } catch (Throwable t) {
            FaultRecorder.logEvent(ctx, "SUPERVISOR", "port switch bridge failed: " + t);
        }
        restart();
    }

    // ---- 启动流程 ----

    private void doEnsureRunning(String reason) {
        synchronized (spawnLock) {
            synchronized (lock) {
                if (userStopped || watchdog.isHalted()) return;
            }
            if (process != null && process.isAlive() && isActiveState(state)) return;
            // 失败前的 prepare/spawn 错误不想把上一轮引擎日志混进快照：先把偏移定在当前文件尾。
            try {
                engineLogOffset = EngineEnvironment.engineLogFile(ctx).length();
            } catch (Throwable ignored) {
                engineLogOffset = -1L;
            }

            transition(State.PREPARING, reason == null ? "" : reason);
            // 拉起引擎前先完成 payload 安装/校验与 profile 迁移。迁移或校验失败不启动引擎，
            // 直接进 FAILED（ShellActivity 据此停在兜底页并给出回滚入口）。
            StartupTrace.mark(ctx, "prepare.start", "");
            try {
                UpgradeCoordinator.PrepareResult prepared = ShellUpgrade.ensurePrepared(ctx);
                StartupTrace.mark(ctx, "prepare.done", "outcome=" + prepared.outcome
                        + " changedGeneration=" + prepared.changedGeneration
                        + " profileMigrated=" + prepared.profileMigrated
                        + " gen=" + prepared.generation);
            } catch (UpgradeCoordinator.Failure f) {
                StartupTrace.mark(ctx, "prepare.failed", "stage=" + f.stage);
                FaultRecorder.logEvent(ctx, "UPGRADE", "prepare failed stage=" + f.stage
                        + " rollbackAvailable=" + f.rollbackAvailable + " msg=" + f.getMessage());
                onSpawnFailure("UPGRADE_" + f.stage + ": " + f.getMessage());
                return;
            } catch (Throwable t) {
                FaultRecorder.logEvent(ctx, "UPGRADE", "prepare unexpected: " + t);
                onSpawnFailure("UPGRADE_UNEXPECTED: " + t);
                return;
            }
            final EngineEnvironment.SpawnSpec spec;
            try {
                spec = EngineEnvironment.build(ctx, enginePort);
            } catch (Throwable t) {
                onSpawnFailure("ENV_FAILED: " + t);
                return;
            }
            if (!spec.nodeFile.isFile() || !spec.binJsFile.isFile() || !spec.dshHome.isDirectory()) {
                onSpawnFailure("PAYLOAD_MISSING node=" + spec.nodeFile.isFile()
                        + " binjs=" + spec.binJsFile.isFile() + " home=" + spec.dshHome.isDirectory());
                return;
            }
            if (!spec.nodeFile.canExecute()) spec.nodeFile.setExecutable(true, false);

            // 起之前先清残留（安装包/系统杀进程留下的孤儿 node 会占端口 → EADDRINUSE）
            try {
                int stale = EngineProcess.findEnginePid(ctx, enginePort);
                if (stale > 0) {
                    FaultRecorder.logEvent(ctx, "SUPERVISOR", "reap stale engine pid=" + stale + " before spawn reason=" + reason);
                    EngineProcess.reap(ctx, enginePort, process);
                    process = null;
                }
            } catch (Throwable t) {
                FaultRecorder.logEvent(ctx, "SUPERVISOR", "pre-spawn reap failed: " + t);
            }

            synchronized (lock) {
                if (userStopped || watchdog.isHalted()) return;
            }

            rotateEngineLog(spec.engineLog);
            engineLogOffset = spec.engineLog.isFile() ? spec.engineLog.length() : 0L;
            transition(State.SPAWNING, reason == null ? "" : reason);
            final Process p;
            try {
                ProcessBuilder pb = new ProcessBuilder(spec.command);
                pb.directory(ctx.getFilesDir());
                pb.redirectErrorStream(true);
                Map<String, String> env = pb.environment();
                env.clear();
                env.putAll(spec.env);
                p = pb.start();
            } catch (Throwable t) {
                onSpawnFailure("SPAWN_FAILED: " + t);
                return;
            }

            process = p;
            tokenizedUrl = null;
            tokenWait.reset();
            watchdog.noteSpawned(System.currentTimeMillis());
            StartupTrace.mark(ctx, "engine.spawned", "port=" + enginePort);
            FaultRecorder.logEvent(ctx, "SUPERVISOR", "spawned engine port=" + enginePort + " reason=" + reason);

            startLogReader(p, spec.engineLog);
            startWatchdog();
            startReadinessWatcher(p);
            transition(State.WAITING_HTTP, "等待端口 " + enginePort + " 应答");
        }
    }

    private boolean isActiveState(State s) {
        return s == State.PREPARING || s == State.SPAWNING || s == State.WAITING_HTTP
                || s == State.WAITING_TOKEN || s == State.READY || s == State.DEGRADED;
    }

    private void rotateEngineLog(File log) {
        try {
            if (log.isFile() && log.length() > 8L * 1024L * 1024L) {
                File old = new File(log.getParentFile(), "dsh-web.old.log");
                if (old.exists()) old.delete();
                log.renameTo(old);
            }
        } catch (Throwable ignored) {}
    }

    // ---- stdout：落盘 + 解析 token 公告 ----

    private void startLogReader(final Process p, final File logFile) {
        Thread t = new Thread(new Runnable() {
            public void run() {
                BufferedReader reader = null;
                FileOutputStream log = null;
                try {
                    reader = new BufferedReader(new InputStreamReader(p.getInputStream(), "UTF-8"));
                    log = new FileOutputStream(logFile, true);
                    String line;
                    while ((line = reader.readLine()) != null) {
                        try {
                            log.write((line + "\n").getBytes("UTF-8"));
                            log.flush();
                        } catch (Throwable ignored) {}
                        EnginePolicy.Announcement a = EnginePolicy.findLastAnnouncement(line);
                        if (a != null && a.port == enginePort && process == p) {
                            onAnnouncement(p, a);
                        }
                    }
                } catch (Throwable t) {
                    FaultRecorder.logEvent(ctx, "ENGINE-LOG", "reader failed: " + t);
                } finally {
                    try { if (reader != null) reader.close(); } catch (Throwable ignored) {}
                    try { if (log != null) log.close(); } catch (Throwable ignored) {}
                }
            }
        }, "engine-log");
        t.setDaemon(true);
        t.start();
    }

    private void onAnnouncement(Process p, EnginePolicy.Announcement a) {
        if (process != p) return;
        tokenizedUrl = a.url;
        StartupTrace.mark(ctx, "engine.announce", "port=" + a.port);
        FaultRecorder.logEvent(ctx, "SUPERVISOR", "engine announced token url-port=" + a.port);
        // token 只在整棵树 settle + audit 通过后才打出，打出时 HTTP 端口早就能应答（watcher 已见过）。
        // URL 刚出时引擎 HTTP 还会再忙 0.4–1s，同步探测只会把 WebView 的起点往后拖；这里直接 READY，
        // 把 PLUGIN_FAILED 的兜底探测挪到后台补一次，真发现再转 DEGRADED 切兜底页。
        watchdog.noteHealthyAnswer(System.currentTimeMillis(), EnginePolicy.ProbeKind.READY);
        markReady(a.url);
        final Process expect = p;
        Thread verify = new Thread(new Runnable() {
            public void run() {
                try { Thread.sleep(400L); } catch (InterruptedException e) { return; }
                if (process != expect || state != State.READY) return;
                EngineHealthProbe.Result r = EngineHealthProbe.probe(enginePort, 1_500);
                if (r.kind == EnginePolicy.ProbeKind.PLUGIN_FAILED
                        && process == expect && state == State.READY) {
                    transition(State.DEGRADED, "插件未装配（Failed to load plugins / required entries）");
                }
            }
        }, "engine-announce-verify");
        verify.setDaemon(true);
        verify.start();
    }

    /**
     * 启动后的就绪等待：条件轮询 HTTP + 等待 stdout 公告，不是固定 sleep 等一个时长。
     * 只负责把状态推到 READY/DEGRADED；进程死亡交给看门狗重拉。
     */
    private void startReadinessWatcher(final Process p) {
        Thread t = new Thread(new Runnable() {
            public void run() {
                while (!Thread.currentThread().isInterrupted()) {
                    if (userStopped || watchdog.isHalted() || process != p) return;
                    State s = state;
                    if (s == State.READY || s == State.DEGRADED) return;
                    EngineHealthProbe.Result r = EngineHealthProbe.probe(enginePort, 1_500);
                    if (EnginePolicy.engineAnswers(r.kind)) {
                        watchdog.noteHealthyAnswer(System.currentTimeMillis(), r.kind);
                        if (r.kind == EnginePolicy.ProbeKind.PLUGIN_FAILED) {
                            transition(State.DEGRADED, "插件未装配（Failed to load plugins / required entries）");
                            return;
                        }
                        String url = tokenizedUrl;
                        if (url != null) {
                            markReady(url);
                            return;
                        }
                        notePortAnsweredWithoutToken();
                    } else if (!p.isAlive()) {
                        return;
                    }
                    try {
                        Thread.sleep(250L);
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                        return;
                    }
                }
            }
        }, "engine-ready-wait");
        t.setDaemon(true);
        t.start();
    }

    /** 端口已应答但还没有 token 公告：正常态保持等待；超过阈值只写一次显式 state/fault 告警。 */
    private void notePortAnsweredWithoutToken() {
        long now = System.currentTimeMillis();
        boolean timedOut = tokenWait.notePortAnsweredWithoutToken(now);
        if (timedOut) {
            String detail = EnginePolicy.tokenNotAnnouncedDetail(tokenWait.waitedMs(now));
            transition(State.WAITING_TOKEN, detail);
            FaultRecorder.logEvent(ctx, "SUPERVISOR", detail + " port=" + enginePort);
        } else if (state != State.WAITING_TOKEN) {
            transition(State.WAITING_TOKEN, EnginePolicy.TOKEN_WAIT_DETAIL);
        }
    }

    private void markReady(String url) {
        boolean notify;
        synchronized (lock) {
            notify = state != State.READY || !url.equals(tokenizedUrl);
            state = State.READY;
            stateDetail = "";
        }
        tokenWait.reset();
        tokenizedUrl = url;
        watchdog.noteHealthyAnswer(System.currentTimeMillis(), EnginePolicy.ProbeKind.READY);
        StartupTrace.mark(ctx, "engine.ready", "port=" + enginePort);
        if (notify) {
            persist();
            FaultRecorder.logEvent(ctx, "SUPERVISOR", "READY port=" + enginePort);
            for (Listener l : listeners) {
                try {
                    l.onState(State.READY, "");
                    l.onReady(url);
                } catch (Throwable t) {
                    Log.w(TAG, "listener onReady failed", t);
                }
            }
        }
        // known-good 标记与旧代清理放到通知之后：pruneGenerations 要递归删除几万个文件
        // （实测 2.4s），放在 onReady 之前会把 WebView 加载整体推迟。
        try {
            if (ShellUpgrade.markReady(ctx)) {
                FaultRecorder.logEvent(ctx, "UPGRADE", "generation marked known-good");
            }
        } catch (Throwable t) {
            FaultRecorder.logEvent(ctx, "UPGRADE", "markReady failed: " + t);
        }
    }

    // ---- 看门狗：健康探测 / 半死强杀 / 熔断 / 取证 / 重拉 ----

    private void startWatchdog() {
        synchronized (lock) {
            if (watchdogThread != null && watchdogThread.isAlive()) return;
            Thread t = new Thread(new Runnable() {
                public void run() { watchdogLoop(); }
            }, "engine-watchdog");
            t.setDaemon(true);
            watchdogThread = t;
            t.start();
        }
    }

    private void watchdogLoop() {
        while (!Thread.currentThread().isInterrupted()) {
            try {
                Thread.sleep(EnginePolicy.PROBE_INTERVAL_MS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return;
            }
            try {
                watchdogTick();
            } catch (Throwable t) {
                FaultRecorder.logEvent(ctx, "WATCHDOG", "tick error: " + t);
            }
        }
    }

    private void watchdogTick() {
        if (userStopped || retryScheduled) return;
        State st = state;
        // 只有在「有进程/正在等端口」的状态下才探测重拉；启动前/等待重拉/启动失败交给 ensure 或 retry 线程。
        if (st == State.IDLE || st == State.PREPARING || st == State.SPAWNING
                || st == State.BACKOFF || st == State.FAILED) return;
        Process p = process;
        if (watchdog.isHalted() && p == null) return;
        EngineHealthProbe.Result r = EngineHealthProbe.probe(enginePort, 1_500);
        boolean up = EnginePolicy.engineAnswers(r.kind);
        long now = System.currentTimeMillis();

        if (up) {
            boolean wasHalted = watchdog.isHalted();
            int failuresBefore = watchdog.consecutiveFailures();
            int windowBefore = watchdog.windowCount(now);
            watchdog.tick(now, true, r.kind, enginePort, st.name());
            if (wasHalted) {
                FaultRecorder.logEvent(ctx, "WATCHDOG", "halt cleared by healthy engine");
            }
            if (wasHalted || failuresBefore != watchdog.consecutiveFailures()
                    || windowBefore != watchdog.windowCount(now)) {
                // 稳定健康会清零连续失败/时间窗账本；不落盘的话进程重启会读回旧预算，提前误熔断。
                persist();
            }
            if (r.kind == EnginePolicy.ProbeKind.PLUGIN_FAILED) {
                if (state != State.DEGRADED) transition(State.DEGRADED, "插件未装配（Failed to load plugins / required entries）");
                return;
            }
            String url = tokenizedUrl;
            if (url != null) {
                if (state != State.READY) markReady(url);
            } else {
                notePortAnsweredWithoutToken();
            }
            return;
        }

        if (watchdog.isHalted()) return;
        boolean alive = p != null && p.isAlive();
        EngineWatchdog.TickResult tick = watchdog.tick(now, alive, r.kind, enginePort, st.name());
        if (tick.action == EngineWatchdog.TickAction.RESPAWN) respawn(tick.reason);
    }

    /** 看门狗判定失败（进程死 / 活着端口不答）后的重拉入口。 */
    private void respawn(String reason) {
        handleFailure(reason, false);
    }

    private void onSpawnFailure(String reason) {
        FaultRecorder.logEvent(ctx, "SUPERVISOR", "spawn failure: " + reason);
        handleFailure(reason, true);
    }

    /**
     * 统一失败处理（进程死 / 活着端口不答 / prepare/spawn 失败）：
     *   1) EngineWatchdog.onFailure 判定连续失败预算与 600s 时间窗账本，并算出下次重拉延迟；
     *   2) 无论是否熔断都先落一份 FaultRecorder 快照（旧实现熔断分支不落快照）；
     *   3) 熔断交给 escalateFuse；否则清场、转 FAILED/BACKOFF，并按退避延迟调度重拉。
     */
    private void handleFailure(String reason, boolean startupFailure) {
        if (userStopped || watchdog.isHalted()) return;
        failureInProgress = true;
        try {
            handleFailureBody(reason, startupFailure);
        } finally {
            failureInProgress = false;
        }
    }

    private void handleFailureBody(String reason, boolean startupFailure) {
        long now = System.currentTimeMillis();
        EngineWatchdog.FailureDecision decision = watchdog.onFailure(now, startupFailure);
        File snapshot = FaultRecorder.record(ctx, reason, process, enginePort,
                watchdog.lastServerOkAt() > 0L, watchdog.engineSpawnAt(), diagState(),
                engineLogOffset);
        if (snapshot != null) {
            for (Listener l : listeners) {
                try { l.onFault(snapshot, reason); } catch (Throwable ignored) {}
            }
        }
        FaultRecorder.logEvent(ctx, "WATCHDOG", "failure reason=" + reason
                + " decision=" + decision.kind
                + " cause=" + decision.fuseCause
                + " consecutive=" + decision.consecutiveFailures
                + " window=" + decision.windowCount
                + " delayMs=" + decision.delayMs
                + " snapshot=" + (snapshot == null ? "-" : snapshot.getName()));
        if (decision.kind == EngineWatchdog.FailureKind.FUSE) {
            escalateFuse(reason, decision);
            return;
        }
        if (startupFailure) {
            transition(State.FAILED, reason);
        } else {
            try {
                EngineProcess.reap(ctx, enginePort, process);
            } catch (Throwable t) {
                FaultRecorder.logEvent(ctx, "WATCHDOG", "reap failed: " + t);
            }
            process = null;
            tokenizedUrl = null;
            transition(State.BACKOFF, reason);
        }
        persist();
        scheduleRetry(decision.delayMs, startupFailure ? "auto-retry" : "respawn");
    }

    /**
     * 熔断升级：自动回滚（只从没跑出 known-good 的当前代切一次到上一代 known-good）→
     * 自动安全模式（只旁置 profile 的 cordis.patch.yml，不丢会话/凭据）→ 停住等手动恢复。
     */
    private void escalateFuse(String reason, EngineWatchdog.FailureDecision decision) {
        cancelScheduledRetry();
        String currentGen = "";
        boolean currentKnownGood = false;
        boolean rollbackCandidate = false;
        try {
            PayloadLayout layout = ShellUpgrade.layout(ctx);
            currentGen = layout.activeGeneration();
            if (currentGen == null) currentGen = "";
            if (!currentGen.isEmpty()) currentKnownGood = layout.inspect(currentGen).knownGood;
            rollbackCandidate = layout.rollbackCandidate(true) != null;
        } catch (Throwable t) {
            FaultRecorder.logEvent(ctx, "UPGRADE", "fuse inspect failed: " + t);
        }
        boolean rollbackTried = !currentGen.isEmpty() && currentGen.equals(autoRollbackGeneration);
        boolean safeActive = false;
        try {
            safeActive = CtlExtras.safeModeActive(ctx);
        } catch (Throwable ignored) {}
        EnginePolicy.FuseAction action = EnginePolicy.fuseAction(
                rollbackCandidate, currentKnownGood, rollbackTried, safeActive);
        FaultRecorder.logEvent(ctx, "WATCHDOG", "fuse escalation action=" + action
                + " gen=" + currentGen + " knownGood=" + currentKnownGood
                + " rollbackCandidate=" + rollbackCandidate + " rollbackTried=" + rollbackTried
                + " safeMode=" + safeActive + " cause=" + decision.fuseCause
                + " consecutive=" + decision.consecutiveFailures
                + " window=" + decision.windowCount);
        if (action == EnginePolicy.FuseAction.AUTO_ROLLBACK) {
            boolean swapped = false;
            try {
                swapped = ShellUpgrade.tryAutoRollback(ctx, "engine fuse: " + reason);
            } catch (Throwable t) {
                FaultRecorder.logEvent(ctx, "UPGRADE", "auto rollback failed: " + t);
            }
            if (swapped) {
                autoRollbackGeneration = currentGen;
                watchdog.resetAll();
                try {
                    EngineProcess.reap(ctx, enginePort, process);
                } catch (Throwable t) {
                    FaultRecorder.logEvent(ctx, "WATCHDOG", "rollback reap failed: " + t);
                }
                process = null;
                tokenizedUrl = null;
                transition(State.BACKOFF, "已自动回滚到上一代 known-good，重新拉起引擎");
                persist();
                FaultRecorder.logEvent(ctx, "UPGRADE",
                        "auto rolled back to previous known-good generation from=" + currentGen);
                scheduleRetry(0L, "auto-rollback");
                return;
            }
            // 候选检查通过但实际切换失败：不反复试回滚，直接落到安全模式/停住。
            action = safeActive ? EnginePolicy.FuseAction.HALT : EnginePolicy.FuseAction.SAFE_MODE;
        }
        if (action == EnginePolicy.FuseAction.SAFE_MODE) {
            String err;
            try {
                err = CtlExtras.enterSafeMode(ctx);
            } catch (Throwable t) {
                err = "进入安全模式失败：" + t;
            }
            if (err == null) {
                watchdog.resetAll();
                try {
                    EngineProcess.reap(ctx, enginePort, process);
                } catch (Throwable t) {
                    FaultRecorder.logEvent(ctx, "WATCHDOG", "safe-mode reap failed: " + t);
                }
                process = null;
                tokenizedUrl = null;
                transition(State.BACKOFF, "连续启动失败，已自动进入安全模式（用户 profile 已旁置）");
                persist();
                FaultRecorder.logEvent(ctx, "RESCUE", "auto entered safe mode after "
                        + decision.consecutiveFailures + " consecutive failures: " + reason);
                scheduleRetry(0L, "auto-safe-mode");
                return;
            }
            FaultRecorder.logEvent(ctx, "RESCUE", "auto safe mode failed: " + err);
        }
        // 停住：保留手动重启 / 进入安全模式 / 回滚 generation 入口。
        watchdog.setHalted(true);
        cancelScheduledRetry();
        try {
            EngineProcess.reap(ctx, enginePort, process);
        } catch (Throwable t) {
            FaultRecorder.logEvent(ctx, "WATCHDOG", "fuse reap failed: " + t);
        }
        process = null;
        tokenizedUrl = null;
        String detail = "连续启动失败已熔断（" + reason + "）；"
                + (safeActive ? "当前已在安全模式，请手动重启或回滚 generation"
                : "可手动重启、进入安全模式或回滚 generation");
        transition(State.STOPPED, detail);
        FaultRecorder.logEvent(ctx, "WATCHDOG", "brake tripped: reason=" + reason
                + " cause=" + decision.fuseCause
                + " consecutive=" + decision.consecutiveFailures
                + " window=" + decision.windowCount + " halted=true");
    }

    /** 延迟重拉：等待期间 retryScheduled 挡住看门狗重复触发；token/中断用于取消。 */
    private void scheduleRetry(final long delayMs, final String reason) {
        synchronized (retryLock) {
            retryToken++;
            retryScheduled = true;
            if (retryThread != null) retryThread.interrupt();
            final long token = retryToken;
            Thread t = new Thread(new Runnable() {
                public void run() {
                    try {
                        Thread.sleep(Math.max(0L, delayMs));
                    } catch (InterruptedException e) {
                        return;
                    }
                    synchronized (retryLock) {
                        if (token != retryToken || !retryScheduled) return;
                        retryScheduled = false;
                        if (retryThread == Thread.currentThread()) retryThread = null;
                    }
                    if (userStopped || watchdog.isHalted()) return;
                    // 直接拉，不经过 ensureQueued：启动失败时 ensure 线程可能还没收尾。
                    try {
                        doEnsureRunning(reason);
                    } catch (Throwable e) {
                        onSpawnFailure("RETRY_UNEXPECTED: " + e);
                    }
                }
            }, "engine-retry");
            t.setDaemon(true);
            retryThread = t;
            t.start();
        }
    }

    private void cancelScheduledRetry() {
        synchronized (retryLock) {
            retryToken++;
            retryScheduled = false;
            Thread t = retryThread;
            retryThread = null;
            if (t != null) t.interrupt();
        }
    }

    // ---- 状态 / 持久化 / 工具 ----

    private void transition(State next, String detail) {
        boolean changed;
        synchronized (lock) {
            String d = detail == null ? "" : detail;
            changed = state != next || !d.equals(stateDetail);
            state = next;
            stateDetail = d;
        }
        if (!changed) return;
        persist();
        FaultRecorder.logEvent(ctx, "STATE", next.name() + (stateDetail.isEmpty() ? "" : " " + stateDetail));
        for (Listener l : listeners) {
            try { l.onState(next, stateDetail); } catch (Throwable t) { Log.w(TAG, "listener onState failed", t); }
        }
    }

    private void persist() {
        long now = System.currentTimeMillis();
        stateStore.save(state.name(), stateDetail, watchdog.isHalted(), watchdog.windowCount(now),
                enginePort, watchdog.lastServerOkAt(), watchdog.consecutiveFailures(),
                watchdog.respawnAttempts(), autoRollbackGeneration);
    }

    private FaultRecorder.EngineStateStoreSnap diagState() {
        FaultRecorder.EngineStateStoreSnap s = new FaultRecorder.EngineStateStoreSnap();
        s.state = state.name();
        s.reason = stateDetail;
        s.halted = watchdog.isHalted();
        s.respawnCount = watchdog.windowCount(System.currentTimeMillis());
        s.lastReadyAt = watchdog.lastServerOkAt();
        s.consecutiveFailures = watchdog.consecutiveFailures();
        return s;
    }
}

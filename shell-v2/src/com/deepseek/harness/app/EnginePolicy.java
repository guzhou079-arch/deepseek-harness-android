package com.deepseek.harness.app;

import java.util.ArrayDeque;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 引擎生命周期的纯逻辑（不依赖 Android，可在 proot JDK17 直接单测）：
 *   - 启动公告（dsh web: <url>?token=...）的解析；
 *   - 健康探测响应的分类（0.3.0 的 401 文案兼容）；
 *   - 重拉熔断账本、宽限期与退避常量。
 * 这些判据在旧壳里散落在 MainActivity / ScheduleExecutor 两处，曾因 0.3.0 换 401 文案一起过期；
 * 新壳只在这里定义一次，所有调用方共用。
 */
public final class EnginePolicy {

    public enum ProbeKind {
        /** 引擎应答且是 DSH（200 + 正常首页 / 302、303）。 */
        READY,
        /** 引擎应答，缺 token（401 且正文是 DSH 专属文案）。 */
        AUTH_REQUIRED,
        /** 端口上是某服务，但不是 DSH 引擎。 */
        NOT_ENGINE,
        /** 引擎应答但插件没装配上（200 但页面是失败页）。 */
        PLUGIN_FAILED,
        /** 连不上/超时/被重置。 */
        DOWN
    }

    /** 从未起来过时的宽限期：首启解包/profile 初始化可能很慢（旧壳实测可超过 90s）。 */
    public static final long GRACE_FIRST_BOOT_MS = 240_000L;
    /** 曾经起来过再掉线的宽限期。 */
    public static final long GRACE_AFTER_UP_MS = 60_000L;
    /** 时间窗内允许的重拉次数（第 7 次触发熔断）。 */
    public static final int RESPAWN_STREAK_MAX = 6;
    /** 熔断/重拉计数窗口。 */
    public static final long RESPAWN_WINDOW_MS = 600_000L;
    /**
     * 连续自动重拉上限（没有一次「稳定健康」间隔时，最多连续重拉 3 次；第 4 次失败熔断）。
     * 时间窗账本对「每 4 分钟一次 half-dead」这类慢循环失效（10 分钟最多 2—3 次，永远到不了 6），
     * 所以用这个不随时间窗清空的连续失败预算来刹车。健康持续满 HEALTHY_STABLE_MS 或手动恢复才清零。
     */
    public static final int RESPAWN_CONSECUTIVE_MAX = 3;
    /** 引擎连续健康应答多久才算「稳定健康」，此时才清零连续失败/账本。 */
    public static final long HEALTHY_STABLE_MS = 60_000L;
    /** 连续失败退避的起步值与上限。 */
    public static final long BACKOFF_BASE_MS = 20_000L;
    public static final long BACKOFF_MAX_MS = 300_000L;
    /** 看门狗健康探测间隔。 */
    public static final long PROBE_INTERVAL_MS = 2_000L;
    /** 两次重拉之间最小间隔（防风车重启）。 */
    public static final long RESPAWN_MIN_GAP_MS = 20_000L;
    /** 两次「进程活着但端口不答话」强杀之间最小间隔。 */
    public static final long STUCK_KILL_MIN_GAP_MS = 120_000L;
    /** 探测 socket 超时。 */
    public static final int PROBE_TIMEOUT_MS = 4_000;
    /** 探测正文读取上限：首页 title 在末尾，0.3.0 的 401 页涨到 ~13.5KB，必须读完整页。 */
    public static final int PROBE_BODY_LIMIT = 262_144;
    /** 端口已应答后等待 stdout token 公告的阈值：超时只做显式告警，不改变公告解析逻辑。 */
    public static final long TOKEN_ANNOUNCE_TIMEOUT_MS = 20_000L;
    public static final String TOKEN_NOT_ANNOUNCED = "TOKEN_NOT_ANNOUNCED";
    public static final String TOKEN_WAIT_DETAIL = "端口已应答，等待引擎打印 token 公告";

    private static final String AUTH_MARK_OLD = "dsh web authentication required";
    private static final String AUTH_MARK_030 = "Connect to this Host";
    private static final String TITLE = "<title>DeepSeek Harness</title>";
    private static final String PLUGIN_FAIL_A = "Failed to load plugins";
    private static final String PLUGIN_FAIL_B = "required entries did not activate";

    private static final Pattern ANNOUNCE = Pattern.compile("dsh web:\\s*(https?://\\S+)");
    private static final Pattern TOKEN = Pattern.compile("[?&]token=([A-Za-z0-9_\\-]+)");
    private static final Pattern PORT = Pattern.compile("^https?://(?:\\[[^\\]]*\\]|[^/:\\s]+):(\\d+)");

    private EnginePolicy() {}

    /** 探测响应分类。status&lt;0 表示连接层失败（调用方在 catch 里传 -1）。 */
    public static ProbeKind classifyProbe(int status, String body) {
        if (status < 0) return ProbeKind.DOWN;
        String b = body == null ? "" : body;
        if (status == 302 || status == 303) return ProbeKind.READY;
        if (status == 401) {
            return (b.contains(AUTH_MARK_OLD) || b.contains(AUTH_MARK_030))
                    ? ProbeKind.AUTH_REQUIRED : ProbeKind.NOT_ENGINE;
        }
        if (status >= 200 && status < 500) {
            if (b.contains(PLUGIN_FAIL_A) || b.contains(PLUGIN_FAIL_B)) return ProbeKind.PLUGIN_FAILED;
            if (b.contains(TITLE)) return ProbeKind.READY;
        }
        return ProbeKind.NOT_ENGINE;
    }

    /** 端口上是否确认有 DSH 引擎在应答（健康 或 只差 token）。 */
    public static boolean engineAnswers(ProbeKind kind) {
        return kind == ProbeKind.READY || kind == ProbeKind.AUTH_REQUIRED || kind == ProbeKind.PLUGIN_FAILED;
    }

    /** 启动公告：引擎 stdout 打印的带一次性 token 的 URL。 */
    public static final class Announcement {
        public final String url;
        public final int port;
        public final String token;

        Announcement(String url, int port, String token) {
            this.url = url;
            this.port = port;
            this.token = token;
        }
    }

    /**
     * 从一段文本里取**最后一条**可用的 dsh web 公告（引擎可能因重载/重启打印多次）。
     * URL 里的 token 只接受 [A-Za-z0-9_-]，与旧壳从日志尾部抓取的正则一致。
     */
    public static Announcement findLastAnnouncement(String text) {
        if (text == null || text.isEmpty()) return null;
        Matcher m = ANNOUNCE.matcher(text);
        Announcement last = null;
        while (m.find()) {
            String url = trimTrailingPunctuation(m.group(1));
            Matcher tok = TOKEN.matcher(url);
            if (!tok.find()) continue;
            int port = 80;
            Matcher pm = PORT.matcher(url);
            if (pm.find()) {
                try { port = Integer.parseInt(pm.group(1)); } catch (NumberFormatException ignored) {}
            }
            last = new Announcement(url, port, tok.group(1));
        }
        return last;
    }

    private static String trimTrailingPunctuation(String url) {
        int end = url.length();
        while (end > 0) {
            char c = url.charAt(end - 1);
            if (c == '.' || c == ',' || c == ';' || c == ')' || c == ']' || c == '}' || c == '"' || c == '\'') {
                end--;
            } else {
                break;
            }
        }
        return url.substring(0, end);
    }

    /** 端口应答后长时间没等到 stdout token 公告时的显式 state detail。 */
    public static String tokenNotAnnouncedDetail(long waitedMs) {
        return TOKEN_NOT_ANNOUNCED + ": 端口已应答 " + Math.max(0L, waitedMs / 1000L)
                + "s 仍未收到 stdout token 公告";
    }

    /**
     * 「端口已应答但还没拿到 token 公告」的计时器：只负责在跨过阈值时返回一次 true，
     * 由调用方写显式 fault/state detail；公告解析本身仍由 findLastAnnouncement 负责。
     */
    public static final class TokenWait {
        private long firstAnsweredAt;
        private boolean warned;

        public synchronized boolean notePortAnsweredWithoutToken(long now) {
            if (firstAnsweredAt == 0L) firstAnsweredAt = now;
            if (!warned && now - firstAnsweredAt >= TOKEN_ANNOUNCE_TIMEOUT_MS) {
                warned = true;
                return true;
            }
            return false;
        }

        public synchronized long waitedMs(long now) {
            return firstAnsweredAt == 0L ? 0L : Math.max(0L, now - firstAnsweredAt);
        }

        public synchronized void reset() {
            firstAnsweredAt = 0L;
            warned = false;
        }
    }

    /** 依据是否曾经起来过，给「活着但端口不答话」的宽限时长。 */
    public static long graceMs(boolean everUp) {
        return everUp ? GRACE_AFTER_UP_MS : GRACE_FIRST_BOOT_MS;
    }

    /**
     * 连续失败后的重拉退避：20s → 40s → 80s → 160s → 300s 封顶。
     * 与 RESPAWN_MIN_GAP_MS 取大值后使用（见 respawnGapMs）。
     * 语义：第 n 次连续失败后，下一次重拉尝试不早于「上一次重拉尝试 + respawnGapMs(n)」；
     * 首次失败（此前没有重拉记录）立即重拉，不人为拖慢单次崩溃的恢复。
     */
    public static long backoffMs(int consecutiveFailures) {
        int n = Math.max(1, consecutiveFailures);
        long delay = BACKOFF_BASE_MS;
        for (int i = 1; i < n && delay < BACKOFF_MAX_MS; i++) {
            delay *= 2L;
        }
        return Math.min(delay, BACKOFF_MAX_MS);
    }

    /** 第 n 次连续失败后的重拉最小间隔（退避与固定最小间隔取大值）。 */
    public static long respawnGapMs(int consecutiveFailures) {
        return Math.max(RESPAWN_MIN_GAP_MS, backoffMs(consecutiveFailures));
    }

    /** 熔断时的升级动作：自动回滚 → 安全模式 → 停住等手动恢复。 */
    public enum FuseAction {
        /** 当前代还没跑出 known-good，且存在上一代 known-good：只自动回切一次。 */
        AUTO_ROLLBACK,
        /** 没有可切或已切过：自动进入安全模式（旁置用户 profile，不丢会话/凭据）。 */
        SAFE_MODE,
        /** 已经在安全模式：停住，保留手动重启/回滚/退出安全模式入口。 */
        HALT
    }

    /**
     * 熔断升级判定（纯函数，便于单测）：
     *   - 只从「未证明过的当前代」自动回切到上一代 known-good，且同一代只切一次（防 generation 乒乓）；
     *   - 当前代已是 known-good 时不自动回切（它本来就是稳定版，问题更可能在环境/用户层）；
     *   - 已在安全模式仍失败则停住，不再自动折腾，保留手动入口。
     */
    public static FuseAction fuseAction(boolean rollbackCandidateKnownGood,
                                        boolean currentGenerationKnownGood,
                                        boolean autoRollbackAlreadyTried,
                                        boolean safeModeActive) {
        if (rollbackCandidateKnownGood && !currentGenerationKnownGood && !autoRollbackAlreadyTried) {
            return FuseAction.AUTO_ROLLBACK;
        }
        if (!safeModeActive) return FuseAction.SAFE_MODE;
        return FuseAction.HALT;
    }

    /**
     * 重拉熔断账本：时间窗内最多 RESPAWN_STREAK_MAX 次，第 max+1 次开始拒绝。
     * 健康应答后 onHealthy() 清零；用户手动重启也应调用 onHealthy() 解除熔断。
     */
    public static final class RespawnLedger {
        private final ArrayDeque<Long> attempts = new ArrayDeque<Long>();

        /** 返回 true 表示允许这一次重拉，并记一次。 */
        public boolean allow(long now) {
            prune(now);
            if (attempts.size() >= RESPAWN_STREAK_MAX) return false;
            attempts.addLast(Long.valueOf(now));
            return true;
        }

        public int count(long now) {
            prune(now);
            return attempts.size();
        }

        /** 引擎答话过，或用户手动解除熔断。 */
        public void onHealthy() {
            attempts.clear();
        }

        /** 当前账本里的重拉时间戳快照（供跨进程持久化）。 */
        public long[] attempts() {
            long[] out = new long[attempts.size()];
            int i = 0;
            for (Long at : attempts) {
                if (at != null) out[i++] = at.longValue();
            }
            return out;
        }

        /** 从持久化时间戳恢复；无效值忽略，窗口过期由 allow/count 时的 prune 处理。 */
        public void restore(long[] times) {
            attempts.clear();
            if (times == null) return;
            for (int i = 0; i < times.length; i++) {
                if (times[i] > 0L) attempts.addLast(Long.valueOf(times[i]));
            }
        }

        private void prune(long now) {
            while (!attempts.isEmpty() && now - attempts.peekFirst().longValue() > RESPAWN_WINDOW_MS) {
                attempts.pollFirst();
            }
        }
    }
}

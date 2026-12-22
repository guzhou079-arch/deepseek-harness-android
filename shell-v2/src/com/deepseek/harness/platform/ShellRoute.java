package com.deepseek.harness.platform;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.bridge.SystemBridge;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * POST /shell：经特权通道以 shell 身份执行一条命令（Shizuku 优先、root 兜底）。
 *
 * 响应保持旧壳形状 {ok, exit_code, stdout, stderr, error?}，不在此加 exitCode/timedOut/code：
 * 当前内置插件 dsh-tool-android 把 /shell 的返回对象**原样**交给工具输出校验
 * （additionalProperties:false），多一个字段整次调用会被判成非法输出。失败也用 exit_code:-1
 * 表达，避免插件把它当成「没结论」回退到 rish 再执行一遍（尤其是 USER_ABORTED）。
 */
public final class ShellRoute implements SystemBridge.Route {

    /** 屏幕操作条（Android：OpsBar）；纯测试可为 null 或假实现。 */
    public interface ScreenGuard {
        boolean begin(String label);
        void passThrough(long ms);
        void end(boolean ok);
    }

    public static final String PREFIX = "/shell";
    public static final int DEFAULT_TIMEOUT_MS = 30_000;
    public static final int MIN_TIMEOUT_MS = 1_000;
    public static final int MAX_TIMEOUT_MS = 120_000;
    private static final long PASS_THROUGH_MS = 1_800L;

    private final ShellExecutor executor;
    private final ScreenGuard guard;

    public ShellRoute(ShellExecutor executor, ScreenGuard guard) {
        this.executor = executor;
        this.guard = guard;
    }

    public BridgeResponse handle(BridgeRequest request) {
        if (!"/shell".equals(request.path)) {
            return error("未知 shell 路径: " + request.path);
        }
        if (!"POST".equals(request.method)) {
            return BridgeResponse.error(405, "METHOD_NOT_ALLOWED", "执行命令必须用 POST");
        }
        Map<String, Object> body = body(request);
        String command = body == null ? null : stringField(body, "command");
        if (command == null || command.length() == 0) command = request.queryParam("command");
        if (command == null || command.length() == 0) return error("缺少 command 参数");

        int timeoutMs = DEFAULT_TIMEOUT_MS;
        long requested = longField(body, "timeout_ms", -1L);
        if (requested < 0) requested = longField(body, "timeoutMs", -1L);
        if (requested < 0) {
            String q = request.queryParam("timeout_ms");
            if (q != null) requested = parseLong(q, -1L);
        }
        if (requested > 0) {
            timeoutMs = (int) Math.max(MIN_TIMEOUT_MS, Math.min(MAX_TIMEOUT_MS, requested));
        }

        String label = ShellOps.label(command);
        boolean guarded = guard != null && label != null;
        if (guarded && !guard.begin(label)) {
            return shellResult(false, -1, "", "", "用户按了屏幕操作条上的「停止」，本次操作没有执行");
        }
        if (guarded) guard.passThrough(PASS_THROUGH_MS);

        ShellExecutor.Outcome outcome = null;
        try {
            outcome = executor == null ? null : executor.run(command, timeoutMs);
        } catch (RuntimeException failure) {
            outcome = new ShellExecutor.Outcome(false, -1, "", "",
                    false, "特权命令执行失败: " + failure);
        } finally {
            if (guarded) guard.end(outcome != null && outcome.ok);
        }
        if (outcome == null) {
            return shellResult(false, -1, "", "", "特权执行器不可用");
        }
        if (outcome.timedOut) {
            return shellResult(false, -1, outcome.stdout, outcome.stderr,
                    "命令超时（" + timeoutMs + "ms）已终止");
        }
        return shellResult(outcome.ok, outcome.exitCode, outcome.stdout, outcome.stderr, outcome.error);
    }

    private static Map<String, Object> body(BridgeRequest request) {
        if (request.body == null || request.body.length == 0) return new LinkedHashMap<String, Object>();
        String text = request.bodyText().trim();
        if (text.isEmpty()) return new LinkedHashMap<String, Object>();
        if (!text.startsWith("{")) return null;
        try {
            return MiniJson.parseObject(text);
        } catch (IllegalArgumentException bad) {
            return null;
        }
    }

    private static String stringField(Map<String, Object> body, String key) {
        if (body == null) return null;
        Object v = body.get(key);
        return v instanceof String ? (String) v : null;
    }

    private static long longField(Map<String, Object> body, String key, long fallback) {
        if (body == null) return fallback;
        Object v = body.get(key);
        if (v instanceof Long) return ((Long) v).longValue();
        if (v instanceof Double) return (long) ((Double) v).doubleValue();
        if (v instanceof String) return parseLong((String) v, fallback);
        return fallback;
    }

    private static long parseLong(String raw, long fallback) {
        try {
            return Long.parseLong(raw.trim());
        } catch (NumberFormatException bad) {
            return fallback;
        }
    }

    private static BridgeResponse error(String message) {
        return shellResult(false, -1, "", "", message);
    }

    /** 旧壳返回形状（字段名与顺序保持；不新增字段）。 */
    private static BridgeResponse shellResult(boolean ok, int exitCode, String stdout, String stderr, String error) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.valueOf(ok));
        out.put("exit_code", Long.valueOf(exitCode));
        out.put("stdout", stdout == null ? "" : stdout);
        out.put("stderr", stderr == null ? "" : stderr);
        if (error != null && error.length() > 0) out.put("error", error);
        return BridgeResponse.json(200, MiniJson.stringify(out));
    }
}

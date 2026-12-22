package com.deepseek.harness.pty;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.SystemBridge;
import com.deepseek.harness.upgrade.PayloadLayout;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.util.concurrent.TimeUnit;

/**
 * /pty/* 路由：终端会话的可用性探测与会话视图。
 *
 * 终端字节流不走 HTTP：每个终端都是引擎进程里的一对本地管道（node-pty 兼容包直接 spawn
 * Python broker，帧协议 [4字节长度][type][payload]）。把终端塞进桥会多两次拷贝和一轮
 * 轮询，还多一个「桥重启就丢会话」的故障面，所以桥侧只回答「这台机器上能不能开 PTY」，
 * 会话归引擎进程所有（仍在 /pty 命名空间下，给以后的托管式会话留位）。
 *
 * 探测是惰性的（首次 /pty/status 才起 Python），并带 TTL + 路径变化失效：BridgeHost 在
 * CoreService.onCreate 里早于 ensurePrepared 启动，此时 active generation 可能还没准备好；
 * 等首启/payload 解包完成、路径落定后，下一次请求会自动按新路径重探。
 */
public final class PtyRoute implements SystemBridge.Route {

    public interface Paths {
        File python();
        File broker();
    }

    public interface Probe {
        Result probe(File python);
    }

    public static final class Result {
        public final boolean ok;
        public final String detail;

        public Result(boolean ok, String detail) {
            this.ok = ok;
            this.detail = detail;
        }
    }

    private static final long DEFAULT_TTL_MS = 30_000L;

    private final Paths paths;
    private final Probe prober;
    private final long ttlMs;
    private final Object lock = new Object();
    private volatile Snapshot snapshot;

    private static final class Snapshot {
        final String pythonPath;
        final String brokerPath;
        final boolean brokerPresent;
        final boolean available;
        final String detail;
        final long at;

        Snapshot(String pythonPath, String brokerPath, boolean brokerPresent,
                 boolean available, String detail, long at) {
            this.pythonPath = pythonPath;
            this.brokerPath = brokerPath;
            this.brokerPresent = brokerPresent;
            this.available = available;
            this.detail = detail;
            this.at = at;
        }

        boolean samePaths(File python, File broker) {
            String p = python == null ? "" : python.getAbsolutePath();
            String b = broker == null ? "" : broker.getAbsolutePath();
            return pythonPath.equals(p) && brokerPath.equals(b);
        }
    }

    /** 显式路径构造（设备侧 E2E 测试用）；探测仍是惰性的。 */
    public PtyRoute(File python, File broker) {
        this(fixedPaths(python, broker), defaultProbe(), DEFAULT_TTL_MS);
    }

    /** 测试/装配用：paths 每次解析，prober 可注入，ttlMs<=0 表示每次都重探。 */
    public PtyRoute(Paths paths, Probe prober, long ttlMs) {
        if (paths == null) throw new IllegalArgumentException("paths is null");
        if (prober == null) throw new IllegalArgumentException("prober is null");
        this.paths = paths;
        this.prober = prober;
        this.ttlMs = ttlMs;
    }

    /** App 装配：python3 与 node-pty broker 都从当前 active generation 解析。 */
    public static PtyRoute forApp(File filesDir) {
        return new PtyRoute(appPaths(filesDir), defaultProbe(), DEFAULT_TTL_MS);
    }

    public static Paths appPaths(final File filesDir) {
        final File legacyRoot = new File(filesDir, "payload");
        return new Paths() {
            public File python() {
                return new File(PayloadLayout.resolveRuntimeRoot(filesDir, legacyRoot), "bin/python3");
            }

            public File broker() {
                return brokerIn(PayloadLayout.resolveRuntimeRoot(filesDir, legacyRoot));
            }
        };
    }

    private static File brokerIn(File payloadRoot) {
        File nodePty = new File(new File(new File(new File(payloadRoot, "dshroot"),
                "lib/node_modules/@deepseek-ai/dsh/node_modules"), "node-pty"), "lib");
        return new File(nodePty, "pty_broker.py");
    }

    private static Paths fixedPaths(final File python, final File broker) {
        return new Paths() {
            public File python() { return python; }
            public File broker() { return broker; }
        };
    }

    private static Probe defaultProbe() {
        return new Probe() {
            public Result probe(File python) {
                return probePython(python);
            }
        };
    }

    private static Result probePython(File python) {
        if (python == null || !python.isFile()) {
            return new Result(false, "payload python3 not found");
        }
        Process process = null;
        try {
            ProcessBuilder pb = new ProcessBuilder(python.getAbsolutePath(), "-c",
                    "import pty,os;m,s=pty.openpty();os.close(m);os.close(s);print('ok')");
            pb.redirectErrorStream(true);
            process = pb.start();
            if (!process.waitFor(5, TimeUnit.SECONDS)) {
                process.destroyForcibly();
                return new Result(false, "pty probe timed out");
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            InputStream in = process.getInputStream();
            byte[] buf = new byte[512];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            String text = new String(out.toByteArray(), "UTF-8").trim();
            boolean ok = process.exitValue() == 0 && text.contains("ok");
            return new Result(ok, ok ? "pty.openpty ok" : ("probe failed: " + trim(text, 200)));
        } catch (InterruptedException stop) {
            Thread.currentThread().interrupt();
            return new Result(false, "probe interrupted");
        } catch (Throwable failed) {
            return new Result(false, "probe failed: " + failed);
        } finally {
            if (process != null && process.isAlive()) process.destroyForcibly();
        }
    }

    private Snapshot snapshot() {
        long now = System.currentTimeMillis();
        File python = paths.python();
        File broker = paths.broker();
        Snapshot cached = snapshot;
        if (cached != null && ttlMs > 0 && now - cached.at < ttlMs && cached.samePaths(python, broker)) {
            return cached;
        }
        synchronized (lock) {
            now = System.currentTimeMillis();
            cached = snapshot;
            python = paths.python();
            broker = paths.broker();
            if (cached != null && ttlMs > 0 && now - cached.at < ttlMs && cached.samePaths(python, broker)) {
                return cached;
            }
            String pythonPath = python == null ? "" : python.getAbsolutePath();
            String brokerPath = broker == null ? "" : broker.getAbsolutePath();
            boolean brokerPresent = broker != null && broker.isFile();
            Result result;
            if (python == null || !python.isFile()) result = new Result(false, "payload python3 not found");
            else result = prober.probe(python);
            Snapshot fresh = new Snapshot(pythonPath, brokerPath, brokerPresent,
                    result.ok, result.detail, now);
            snapshot = fresh;
            return fresh;
        }
    }

    public boolean available() {
        return snapshot().available;
    }

    public String detail() {
        return snapshot().detail;
    }

    public BridgeResponse handle(BridgeRequest req) {
        String path = req.path;
        if ("/pty/status".equals(path)) {
            Snapshot s = snapshot();
            StringBuilder sb = new StringBuilder();
            sb.append("{\"ok\":true,\"hosted\":false,\"available\":").append(s.available)
                    .append(",\"python\":").append(BridgeResponse.q(s.pythonPath))
                    .append(",\"broker\":").append(BridgeResponse.q(s.brokerPath))
                    .append(",\"brokerPresent\":").append(s.brokerPresent)
                    .append(",\"detail\":").append(BridgeResponse.q(s.detail))
                    .append(",\"transport\":\"node-pty adapter spawns the python broker directly; frames [4-byte len][type][payload]\"")
                    .append('}');
            return BridgeResponse.json(200, sb.toString());
        }
        if ("/pty/sessions".equals(path)) {
            return BridgeResponse.json(200, "{\"ok\":true,\"hosted\":false,\"sessions\":[]}");
        }
        return BridgeResponse.error(404, "NOT_FOUND", "unknown pty route");
    }

    private static String trim(String text, int max) {
        if (text == null) return "";
        return text.length() <= max ? text : text.substring(0, max);
    }
}

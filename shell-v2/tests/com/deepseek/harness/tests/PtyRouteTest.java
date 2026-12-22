package com.deepseek.harness.tests;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.pty.PtyRoute;
import com.deepseek.harness.upgrade.PayloadLayout;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.Charset;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * /pty 路由回归：active generation 解析、惰性探测、TTL/路径变化后刷新。
 * 不依赖 android.jar，也不起真实 Python 进程（探测实现由测试注入）。
 */
public final class PtyRouteTest {

    private static int checks = 0;
    private static int failed = 0;
    private static final Charset UTF8 = Charset.forName("UTF-8");

    private static void check(boolean ok, String what) {
        checks++;
        if (!ok) {
            failed++;
            System.out.println("FAIL " + what);
        }
    }

    private static void eq(Object a, Object b, String what) {
        check(a == null ? b == null : a.equals(b), what + " expected=" + b + " actual=" + a);
    }

    public static void main(String[] args) throws Exception {
        activeGenerationResolution();
        lazyProbeAndRefresh();
        System.out.println("PtyRouteTest: " + checks + " checks, " + (failed == 0 ? "ALL PASS" : failed + " FAILED"));
        if (failed != 0) System.exit(1);
    }

    private static void activeGenerationResolution() throws Exception {
        File files = tempDir("pty-gen-");
        File payload = new File(files, "payload");
        File gen = new File(payload, "gen/gen-test");
        mkdirs(new File(gen, "bin"));
        mkdirs(new File(gen, "dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/node-pty/lib"));
        mkdirs(new File(payload, "bin"));
        write(new File(gen, "bin/python3"), "gen-python");
        write(new File(payload, "bin/python3"), "legacy-python");
        write(new File(gen, ".complete"), "{\"manifestSha256\":\"abc\"}");
        write(new File(payload, "current"), "{\"generation\":\"gen-test\",\"manifestSha256\":\"abc\"}");

        File resolved = PayloadLayout.resolveRuntimeRoot(files, payload);
        eq(gen.getCanonicalFile(), resolved.getCanonicalFile(), "active generation wins over legacy root");
        PtyRoute.Paths paths = PtyRoute.appPaths(files);
        eq(new File(gen, "bin/python3").getPath(), paths.python().getPath(), "pty python from active generation");
        eq(new File(gen, "dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/node-pty/lib/pty_broker.py").getPath(),
                paths.broker().getPath(), "pty broker from active generation");

        // 指针缺失时只做旧布局兜底，不能反过来盖过 active generation。
        delete(new File(payload, "current"));
        eq(payload.getCanonicalFile(), PayloadLayout.resolveRuntimeRoot(files, payload).getCanonicalFile(),
                "missing pointer falls back to legacy root");
        eq(new File(payload, "bin/python3").getPath(), paths.python().getPath(), "pty python legacy fallback");
        deleteTree(files);
    }

    private static void lazyProbeAndRefresh() throws Exception {
        File dir = tempDir("pty-probe-");
        final File python = new File(dir, "python3");
        final File broker = new File(dir, "pty_broker.py");
        write(python, "fake");
        write(broker, "fake");
        final int[] calls = {0};
        PtyRoute.Paths fixed = new PtyRoute.Paths() {
            public File python() { return python; }
            public File broker() { return broker; }
        };
        PtyRoute.Probe probe = new PtyRoute.Probe() {
            public PtyRoute.Result probe(File p) {
                calls[0]++;
                return new PtyRoute.Result(true, "ok");
            }
        };

        PtyRoute route = new PtyRoute(fixed, probe, 60_000L);
        eq(Integer.valueOf(0), Integer.valueOf(calls[0]), "constructor does not probe");
        Map<String, Object> st = json(route.handle(req("/pty/status")));
        eq(Boolean.TRUE, st.get("ok"), "pty status ok");
        eq(Boolean.TRUE, st.get("available"), "pty available after lazy probe");
        eq(Boolean.TRUE, st.get("brokerPresent"), "brokerPresent true");
        eq("ok", st.get("detail"), "detail from probe");
        eq(Integer.valueOf(1), Integer.valueOf(calls[0]), "first status probes once");
        route.handle(req("/pty/status"));
        eq(Integer.valueOf(1), Integer.valueOf(calls[0]), "cached within ttl");

        PtyRoute always = new PtyRoute(fixed, probe, 0L);
        always.handle(req("/pty/status"));
        int afterFirst = calls[0];
        always.handle(req("/pty/status"));
        eq(Integer.valueOf(afterFirst + 1), Integer.valueOf(calls[0]), "ttl=0 re-probes each request");

        // 路径变化（例如 active generation 切换）必须让缓存失效并重探。
        final File python2 = new File(dir, "python3-other");
        write(python2, "fake2");
        final File[] current = {python};
        PtyRoute.Paths mutable = new PtyRoute.Paths() {
            public File python() { return current[0]; }
            public File broker() { return broker; }
        };
        PtyRoute changing = new PtyRoute(mutable, probe, 600_000L);
        changing.handle(req("/pty/status"));
        int base = calls[0];
        current[0] = python2;
        Map<String, Object> st2 = json(changing.handle(req("/pty/status")));
        eq(Integer.valueOf(base + 1), Integer.valueOf(calls[0]), "path change invalidates cache");
        check(String.valueOf(st2.get("python")).endsWith("python3-other"), "status reports new python path");
        deleteTree(dir);
    }

    private static BridgeRequest req(String target) {
        return new BridgeRequest("GET", target, new LinkedHashMap<String, String>(), null);
    }

    private static Map<String, Object> json(BridgeResponse response) {
        return MiniJson.parseObject(new String(response.body, UTF8));
    }

    private static File tempDir(String prefix) throws Exception {
        File dir = File.createTempFile(prefix, "");
        if (!dir.delete() || !dir.mkdirs()) throw new IllegalStateException("cannot create " + dir);
        return dir;
    }

    private static void mkdirs(File dir) {
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IllegalStateException("mkdir fail " + dir);
    }

    private static void write(File file, String text) throws Exception {
        File parent = file.getParentFile();
        if (parent != null) mkdirs(parent);
        FileOutputStream out = new FileOutputStream(file);
        try {
            out.write(text.getBytes(UTF8));
        } finally {
            out.close();
        }
    }

    private static void delete(File f) {
        if (f != null && f.exists() && !f.delete()) throw new IllegalStateException("delete fail " + f);
    }

    private static void deleteTree(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (int i = 0; i < kids.length; i++) deleteTree(kids[i]);
        f.delete();
    }
}

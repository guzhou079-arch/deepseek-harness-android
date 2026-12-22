package com.deepseek.harness.tests;

import com.deepseek.harness.bridge.BridgeAuth;
import com.deepseek.harness.bridge.BridgeFence;
import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.bridge.SystemBridge;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * SystemBridge 纯逻辑 + 真实 socket 测试：
 * fence（Host/Origin/Referer/Sec-Fetch/Transfer-Encoding/路径/畸形头）、认证 401、路由 404、
 * 方法 405、body 413、公开只读 /status，以及 MiniJson 的解析/序列化边界。
 */
public final class BridgeTest {

    private static int checks = 0;
    private static int failures = 0;
    private static final String TOKEN = "test-token-0123456789";
    private static final int ENGINE_PORT = 3080;
    private static int port;

    public static void main(String[] args) throws Exception {
        String mode = args.length > 1 ? args[1] : "all";
        if ("fence".equals(mode)) {
            fenceUnitCases();
        } else {
            fenceUnitCases();
            jsonCases();
            socketCases();
        }
        System.out.println(failures == 0
                ? "BridgeTest ALL PASS (" + checks + " checks)"
                : "BridgeTest FAILED (" + failures + " of " + checks + ")");
        if (failures > 0) System.exit(1);
    }

    private static void check(String name, boolean ok) {
        checks++;
        if (ok) System.out.println("ok   " + name);
        else {
            failures++;
            System.out.println("FAIL " + name);
        }
    }

    private static void eq(String name, Object expected, Object actual) {
        boolean ok = expected == null ? actual == null : expected.equals(actual);
        check(name + (ok ? "" : " (expected " + expected + ", got " + actual + ")"), ok);
    }

    private static Map<String, String> headers(String... kv) {
        Map<String, String> m = new LinkedHashMap<String, String>();
        for (int i = 0; i + 1 < kv.length; i += 2) m.put(kv[i].toLowerCase(java.util.Locale.US), kv[i + 1]);
        return m;
    }

    private static void fenceUnitCases() {
        Map<String, String> base = headers("host", "127.0.0.1:" + ENGINE_PORT);
        // 桥口按 3081 算；这里直接拿 enginePort 当"桥口"和"引擎口"来测语义（端口不同也可）
        int bp = 3081;
        int ep = 3080;
        Map<String, String> host = headers("host", "127.0.0.1:" + bp);
        eq("fence plain GET passes", Integer.valueOf(0), Integer.valueOf(BridgeFence.check("GET", "/lock/status?path=x", host, bp, ep)));
        eq("fence localhost passes", Integer.valueOf(0), Integer.valueOf(BridgeFence.check("GET", "/x", headers("host", "localhost:" + bp), bp, ep)));
        eq("fence Host wrong port 403", Integer.valueOf(403), Integer.valueOf(BridgeFence.check("GET", "/x", headers("host", "127.0.0.1:" + ep), bp, ep)));
        eq("fence Host external 403", Integer.valueOf(403), Integer.valueOf(BridgeFence.check("GET", "/x", headers("host", "evil.example"), bp, ep)));
        eq("fence Host missing 403", Integer.valueOf(403), Integer.valueOf(BridgeFence.check("GET", "/x", new LinkedHashMap<String, String>(), bp, ep)));
        eq("fence Host userinfo 403", Integer.valueOf(403), Integer.valueOf(BridgeFence.check("GET", "/x", headers("host", "a@127.0.0.1:" + bp), bp, ep)));
        eq("fence path // 400", Integer.valueOf(400), Integer.valueOf(BridgeFence.check("GET", "//x", host, bp, ep)));
        eq("fence path # 400", Integer.valueOf(400), Integer.valueOf(BridgeFence.check("GET", "/x#y", host, bp, ep)));
        eq("fence path relative 400", Integer.valueOf(400), Integer.valueOf(BridgeFence.check("GET", "x", host, bp, ep)));
        eq("fence DELETE 405", Integer.valueOf(405), Integer.valueOf(BridgeFence.check("DELETE", "/x", host, bp, ep)));
        eq("fence PUT 405", Integer.valueOf(405), Integer.valueOf(BridgeFence.check("PUT", "/x", host, bp, ep)));
        eq("fence HEAD 405", Integer.valueOf(405), Integer.valueOf(BridgeFence.check("HEAD", "/x", host, bp, ep)));
        eq("fence OPTIONS 405", Integer.valueOf(405), Integer.valueOf(BridgeFence.check("OPTIONS", "/x", host, bp, ep)));
        eq("fence transfer-encoding 400", Integer.valueOf(400), Integer.valueOf(BridgeFence.check("POST", "/x", headers("host", "127.0.0.1:" + bp, "transfer-encoding", "chunked"), bp, ep)));
        eq("fence content-length non-digit 400", Integer.valueOf(400), Integer.valueOf(BridgeFence.check("POST", "/x", headers("host", "127.0.0.1:" + bp, "content-length", "1e3"), bp, ep)));

        Map<String, String> goodOrigin = headers("host", "127.0.0.1:" + bp, "origin", "http://127.0.0.1:" + ep);
        eq("fence engine origin passes", Integer.valueOf(0), Integer.valueOf(BridgeFence.check("POST", "/media/transform", goodOrigin, bp, ep)));
        eq("fence wrong-port origin 403", Integer.valueOf(403), Integer.valueOf(BridgeFence.check("POST", "/x", headers("host", "127.0.0.1:" + bp, "origin", "http://127.0.0.1:" + bp), bp, ep)));
        eq("fence https origin 403", Integer.valueOf(403), Integer.valueOf(BridgeFence.check("POST", "/x", headers("host", "127.0.0.1:" + bp, "origin", "https://127.0.0.1:" + ep), bp, ep)));
        eq("fence origin with path 403", Integer.valueOf(403), Integer.valueOf(BridgeFence.check("POST", "/x", headers("host", "127.0.0.1:" + bp, "origin", "http://127.0.0.1:" + ep + "/app"), bp, ep)));
        eq("fence origin with query 403", Integer.valueOf(403), Integer.valueOf(BridgeFence.check("POST", "/x", headers("host", "127.0.0.1:" + bp, "origin", "http://127.0.0.1:" + ep + "?token=x"), bp, ep)));
        eq("fence referer engine path passes", Integer.valueOf(0), Integer.valueOf(BridgeFence.check("POST", "/x", headers("host", "127.0.0.1:" + bp, "referer", "http://127.0.0.1:" + ep + "/session/1"), bp, ep)));
        eq("fence referer external 403", Integer.valueOf(403), Integer.valueOf(BridgeFence.check("POST", "/x", headers("host", "127.0.0.1:" + bp, "referer", "http://evil.example/"), bp, ep)));
        eq("fence sec-fetch-site cross-site 403", Integer.valueOf(403), Integer.valueOf(BridgeFence.check("GET", "/x", headers("host", "127.0.0.1:" + bp, "sec-fetch-site", "cross-site"), bp, ep)));
        eq("fence sec-fetch-mode navigate 403", Integer.valueOf(403), Integer.valueOf(BridgeFence.check("GET", "/x", headers("host", "127.0.0.1:" + bp, "sec-fetch-mode", "navigate"), bp, ep)));
        eq("fence sec-fetch same-origin without origin 403", Integer.valueOf(403), Integer.valueOf(BridgeFence.check("GET", "/x", headers("host", "127.0.0.1:" + bp, "sec-fetch-site", "same-origin"), bp, ep)));
        eq("fence native node fetch (sec-fetch-mode cors, no origin) passes", Integer.valueOf(0), Integer.valueOf(BridgeFence.check("POST", "/open-file", headers("host", "127.0.0.1:" + bp, "sec-fetch-mode", "cors"), bp, ep)));
        eq("fence native (no origin/referer/sec-fetch) passes", Integer.valueOf(0), Integer.valueOf(BridgeFence.check("POST", "/lock/acquire", host, bp, ep)));
        eq("fence ::1 Host passes", Integer.valueOf(0), Integer.valueOf(BridgeFence.check("GET", "/x", headers("host", "[::1]:" + bp), bp, ep)));
        eq("loopback url https rejected", Boolean.FALSE, Boolean.valueOf(BridgeFence.isLoopbackUrl("https://127.0.0.1:3080", 3080)));
        eq("loopback url suffix host rejected", Boolean.FALSE, Boolean.valueOf(BridgeFence.isLoopbackUrl("http://127.0.0.1.evil.example:3080", 3080)));
        eq("loopback url default port 80", Boolean.FALSE, Boolean.valueOf(BridgeFence.isLoopbackUrl("http://127.0.0.1", 3080)));
    }

    private static void jsonCases() {
        Map<String, Object> m = MiniJson.parseObject("{\"path\":\"/a/b c\",\"mode\":\"ex\",\"ownerPid\":123,\"ownerFd\":-1,\"timeoutMs\":0}");
        eq("json str", "/a/b c", MiniJson.str(m, "path"));
        eq("json num", Long.valueOf(123), Long.valueOf(MiniJson.num(m, "ownerPid", -1)));
        eq("json negative num", Long.valueOf(-1), Long.valueOf(MiniJson.num(m, "ownerFd", 0)));
        eq("json missing default", Long.valueOf(7), Long.valueOf(MiniJson.num(m, "nope", 7)));
        eq("json stringify roundtrip", "{\"a\":\"x\\\"y\\n\",\"b\":2,\"c\":true,\"d\":null}",
                MiniJson.stringify(MiniJson.parseObject("{\"a\":\"x\\\"y\\n\",\"b\":2,\"c\":true,\"d\":null}")));
        boolean rejected = false;
        try { MiniJson.parseObject("{\"a\":}"); } catch (IllegalArgumentException bad) { rejected = true; }
        check("json rejects malformed", rejected);
        rejected = false;
        try { MiniJson.parseObject("{\"a\":1} trailing"); } catch (IllegalArgumentException bad) { rejected = true; }
        check("json rejects trailing data", rejected);
        rejected = false;
        try { MiniJson.parseObject("[1,2]"); } catch (IllegalArgumentException bad) { rejected = true; }
        check("json parseObject rejects array", rejected);
    }

    private static final class EchoRoute implements SystemBridge.Route {
        volatile String lastMethod;
        volatile String lastPath;
        volatile String lastToken;
        volatile String lastOrigin;
        volatile int calls;

        public BridgeResponse handle(BridgeRequest request) {
            calls++;
            lastMethod = request.method;
            lastPath = request.path;
            lastToken = request.header("x-dsh-token");
            lastOrigin = request.header("origin");
            return BridgeResponse.ok("\"echo\":true");
        }
    }

    private static final class StatusRoute implements SystemBridge.Route {
        public BridgeResponse handle(BridgeRequest request) {
            return BridgeResponse.json(200, "{\"ok\":true,\"bridge\":true}");
        }
    }

    private static void socketCases() throws Exception {
        EchoRoute echo = new EchoRoute();
        List<SystemBridge.Registration> routes = new ArrayList<SystemBridge.Registration>();
        routes.add(new SystemBridge.Registration("/echo", echo, 1024, false));
        routes.add(new SystemBridge.Registration("/status", new StatusRoute(), 0, true));
        SystemBridge bridge = new SystemBridge(0, ENGINE_PORT, TOKEN, null, routes);
        port = bridge.start();
        check("bridge bound ephemeral loopback port", port > 0);
        try {
            TestHttp.Res r = TestHttp.get(port, "/status", null);
            eq("public /status without token -> 200", Integer.valueOf(200), Integer.valueOf(r.status));

            r = TestHttp.get(port, "/echo", null);
            eq("private route without token -> 401", Integer.valueOf(401), Integer.valueOf(r.status));
            check("401 body has code UNAUTHORIZED", r.text().contains("\"UNAUTHORIZED\""));

            r = TestHttp.get(port, "/echo", "wrong-token-0000000000");
            eq("private route wrong token -> 401", Integer.valueOf(401), Integer.valueOf(r.status));

            r = TestHttp.get(port, "/echo?token=" + TOKEN, null);
            eq("query token is NOT accepted -> 401", Integer.valueOf(401), Integer.valueOf(r.status));

            r = TestHttp.get(port, "/echo", TOKEN);
            eq("private route with header token -> 200", Integer.valueOf(200), Integer.valueOf(r.status));
            eq("echo route invoked", Integer.valueOf(1), Integer.valueOf(echo.calls));
            eq("echo saw path without query", "/echo", echo.lastPath);

            Map<String, String> h = new LinkedHashMap<String, String>();
            h.put("Host", "evil.example");
            h.put("X-DSH-Token", TOKEN);
            r = TestHttp.request(port, "GET", "/echo", h, null);
            eq("bad Host -> 403", Integer.valueOf(403), Integer.valueOf(r.status));

            h = new LinkedHashMap<String, String>();
            h.put("Host", "127.0.0.1:" + port);
            h.put("Origin", "http://127.0.0.1:" + ENGINE_PORT);
            h.put("X-DSH-Token", TOKEN);
            r = TestHttp.request(port, "POST", "/echo", h, "x".getBytes(TestHttp.UTF8));
            eq("engine Origin -> 200", Integer.valueOf(200), Integer.valueOf(r.status));

            h = new LinkedHashMap<String, String>();
            h.put("Host", "127.0.0.1:" + port);
            h.put("Origin", "http://127.0.0.1:" + (ENGINE_PORT + 5));
            h.put("X-DSH-Token", TOKEN);
            r = TestHttp.request(port, "POST", "/echo", h, "x".getBytes(TestHttp.UTF8));
            eq("wrong Origin -> 403", Integer.valueOf(403), Integer.valueOf(r.status));

            h = new LinkedHashMap<String, String>();
            h.put("Host", "127.0.0.1:" + port);
            h.put("Sec-Fetch-Site", "cross-site");
            h.put("X-DSH-Token", TOKEN);
            r = TestHttp.request(port, "POST", "/echo", h, new byte[0]);
            eq("cross-site fetch -> 403", Integer.valueOf(403), Integer.valueOf(r.status));

            h = new LinkedHashMap<String, String>();
            h.put("Host", "127.0.0.1:" + port);
            h.put("Transfer-Encoding", "chunked");
            h.put("X-DSH-Token", TOKEN);
            r = TestHttp.request(port, "POST", "/echo", h, new byte[0]);
            eq("Transfer-Encoding -> 400", Integer.valueOf(400), Integer.valueOf(r.status));

            h = new LinkedHashMap<String, String>();
            h.put("Host", "127.0.0.1:" + port);
            h.put("X-DSH-Token", TOKEN);
            byte[] big = new byte[2048];
            r = TestHttp.request(port, "POST", "/echo", h, big);
            eq("body over route limit -> 413", Integer.valueOf(413), Integer.valueOf(r.status));

            r = TestHttp.get(port, "/nope", TOKEN);
            eq("unknown route -> 404", Integer.valueOf(404), Integer.valueOf(r.status));

            h = new LinkedHashMap<String, String>();
            h.put("Host", "127.0.0.1:" + port);
            h.put("X-DSH-Token", TOKEN);
            r = TestHttp.request(port, "DELETE", "/echo", h, null);
            eq("DELETE -> 405", Integer.valueOf(405), Integer.valueOf(r.status));

            r = TestHttp.raw(port, "GET //echo HTTP/1.1\r\nHost: 127.0.0.1:" + port + "\r\nX-DSH-Token: " + TOKEN + "\r\n\r\n");
            eq("path // -> 400", Integer.valueOf(400), Integer.valueOf(r.status));
            r = TestHttp.raw(port, "GET /echo#x HTTP/1.1\r\nHost: 127.0.0.1:" + port + "\r\nX-DSH-Token: " + TOKEN + "\r\n\r\n");
            eq("path with # -> 400", Integer.valueOf(400), Integer.valueOf(r.status));

            r = TestHttp.raw(port, "GET /echo HTTP/1.1\r\nHost: 127.0.0.1:" + port + "\r\nX-DSH-Token: " + TOKEN
                    + "\r\nX-DSH-Token: " + TOKEN + "\r\n\r\n");
            eq("duplicate header -> 400", Integer.valueOf(400), Integer.valueOf(r.status));

            r = TestHttp.raw(port, "GARBAGE\r\n\r\n");
            eq("bad request line -> 400", Integer.valueOf(400), Integer.valueOf(r.status));

            // 不完整 body：客户端半关闭写端后，服务端读到 EOF 回 400（不能无限等剩下的字节）
            java.net.Socket half = new java.net.Socket("127.0.0.1", port);
            try {
                half.setSoTimeout(8000);
                half.getOutputStream().write(("GET /echo HTTP/1.1\r\nHost: 127.0.0.1:" + port + "\r\nX-DSH-Token: " + TOKEN
                        + "\r\nContent-Length: 3\r\n\r\nab").getBytes(TestHttp.UTF8));
                half.getOutputStream().flush();
                half.shutdownOutput();
                byte[] got = new byte[256];
                int n = half.getInputStream().read(got);
                String first = n <= 0 ? "" : new String(got, 0, n, TestHttp.UTF8);
                check("incomplete body -> 400", first.startsWith("HTTP/1.1 400"));
            } finally {
                half.close();
            }

            h = new LinkedHashMap<String, String>();
            h.put("Host", "127.0.0.1:" + port);
            h.put("X-DSH-Token", "123456789012345");
            r = TestHttp.get(port, "/echo", "123456789012345");
            eq("short configured token never matches", Integer.valueOf(401), Integer.valueOf(r.status));

            check("constant time compare equal", BridgeAuth.matches("abcdefghijklmnop", "abcdefghijklmnop"));
            check("constant time compare different", !BridgeAuth.matches("abcdefghijklmnop", "abcdefghijklmnoX"));
            check("constant time compare prefix", !BridgeAuth.matches("abcdefghijklmnop", "abcdefghijklmno"));
        } finally {
            bridge.stop();
        }
    }
}

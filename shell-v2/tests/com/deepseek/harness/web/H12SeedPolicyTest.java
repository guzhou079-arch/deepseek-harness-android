package com.deepseek.harness.web;

import java.io.IOException;

/** H12SeedPolicy 纯逻辑单测。 */
public final class H12SeedPolicyTest {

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

    private static String[] split(String type) {
        try {
            return H12SeedPolicy.splitContentType(type);
        } catch (IOException e) {
            throw new AssertionError("unexpected IOException for " + type, e);
        }
    }

    private static boolean throwsIo(String type) {
        try {
            H12SeedPolicy.splitContentType(type);
            return false;
        } catch (IOException e) {
            return true;
        }
    }

    public static void main(String[] args) {
        check("GET", H12SeedPolicy.isGet("GET"));
        check("get lower", H12SeedPolicy.isGet("get"));
        check("POST rejected", !H12SeedPolicy.isGet("POST"));
        check("null method rejected", !H12SeedPolicy.isGet(null));
        check("empty method rejected", !H12SeedPolicy.isGet(""));

        check("http loopback", H12SeedPolicy.isLoopbackHttp("http", "127.0.0.1"));
        check("HTTP loopback", H12SeedPolicy.isLoopbackHttp("HTTP", "127.0.0.1"));
        check("https rejected", !H12SeedPolicy.isLoopbackHttp("https", "127.0.0.1"));
        check("localhost rejected", !H12SeedPolicy.isLoopbackHttp("http", "localhost"));
        check("host suffix rejected", !H12SeedPolicy.isLoopbackHttp("http", "127.0.0.1.evil.example"));
        check("null scheme rejected", !H12SeedPolicy.isLoopbackHttp(null, "127.0.0.1"));

        check("same port", H12SeedPolicy.matchesEnginePort(3080, 3080));
        check("wrong port", !H12SeedPolicy.matchesEnginePort(3081, 3080));
        check("no port", !H12SeedPolicy.matchesEnginePort(-1, 3080));
        check("zero engine port", !H12SeedPolicy.matchesEnginePort(3080, 0));

        check("key without query", "/assets/a.js".equals(H12SeedPolicy.key("/assets/a.js", null)));
        check("key with raw query",
                "/plugins/??@deepseek-ai/x&rev=1".equals(H12SeedPolicy.key("/plugins/", "?@deepseek-ai/x&rev=1")));
        check("key encoded query",
                "/plugins/??@deepseek-ai/x%2Fy&rev=1".equals(H12SeedPolicy.key("/plugins/", "?@deepseek-ai/x%2Fy&rev=1")));
        check("key null path", H12SeedPolicy.key(null, "x") == null);

        check("root main frame", H12SeedPolicy.allows("/", true));
        check("root non-main frame rejected", !H12SeedPolicy.allows("/", false));
        check("asset non-main frame", H12SeedPolicy.allows("/assets/a.js", false));
        check("plugin main frame", H12SeedPolicy.allows("/plugins/x", true));

        check("payload sha matches", H12SeedPolicy.payloadMatches("a".repeat(64), "a".repeat(64)));
        check("payload sha differs", !H12SeedPolicy.payloadMatches("a".repeat(64), "b".repeat(64)));
        check("payload sha missing expected", !H12SeedPolicy.payloadMatches(null, "a".repeat(64)));
        check("payload sha missing actual", !H12SeedPolicy.payloadMatches("a".repeat(64), null));
        check("payload sha empty", !H12SeedPolicy.payloadMatches("", ""));

        check("safe file", H12SeedPolicy.safeFile("res-0001.bin"));
        check("safe manifest", H12SeedPolicy.safeFile("seed-manifest.json"));
        check("slash rejected", !H12SeedPolicy.safeFile("a/b"));
        check("backslash rejected", !H12SeedPolicy.safeFile("a\\b"));
        check("dotdot rejected", !H12SeedPolicy.safeFile("a..b"));
        check("absolute rejected", !H12SeedPolicy.safeFile("/a"));
        check("null file rejected", !H12SeedPolicy.safeFile(null));
        check("empty file rejected", !H12SeedPolicy.safeFile(""));

        String[] html = split("text/html; charset=utf-8");
        check("html mime", "text/html".equals(html[0]));
        check("html encoding", "utf-8".equals(html[1]));
        String[] js = split("text/javascript");
        check("js default utf8", "utf-8".equals(js[1]));
        check("png encoding null", split("image/png")[1] == null);
        check("woff2 encoding null", split("font/woff2")[1] == null);
        check("manifest json utf8", "utf-8".equals(split("application/manifest+json")[1]));
        check("svg utf8", "utf-8".equals(split("image/svg+xml")[1]));
        check("application js utf8", "utf-8".equals(split("application/javascript")[1]));
        check("quoted charset", "UTF-8".equals(split("text/css; charset=\"UTF-8\"")[1]));
        check("single quoted charset", "GBK".equals(split("text/css; charset='GBK'")[1]));
        check("null content type rejected", throwsIo(null));
        check("empty mime rejected", throwsIo("; charset=utf-8"));

        check("textual css", H12SeedPolicy.isTextual("text/css"));
        check("textual svg", H12SeedPolicy.isTextual("image/svg+xml"));
        check("textual json", H12SeedPolicy.isTextual("application/json"));
        check("textual +json", H12SeedPolicy.isTextual("application/manifest+json"));
        check("non-text png", !H12SeedPolicy.isTextual("image/png"));
        check("non-text font", !H12SeedPolicy.isTextual("font/woff2"));

        System.out.println(failures == 0 ? "H12SeedPolicyTest ALL PASS (" + checks + " checks)"
                : "H12SeedPolicyTest FAILURES " + failures + "/" + checks);
        if (failures != 0) System.exit(1);
    }
}

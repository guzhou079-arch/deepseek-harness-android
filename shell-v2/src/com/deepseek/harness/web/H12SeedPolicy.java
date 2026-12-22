package com.deepseek.harness.web;

import java.io.IOException;

/** H12Seed 的纯判定部分；不依赖 Android，可在 JVM 上直接单测。 */
final class H12SeedPolicy {
    private static final String LOOPBACK_HOST = "127.0.0.1";

    private H12SeedPolicy() {
    }

    static boolean isGet(String method) {
        return method != null && "GET".equalsIgnoreCase(method);
    }

    static boolean isLoopbackHttp(String scheme, String host) {
        return "http".equalsIgnoreCase(scheme) && LOOPBACK_HOST.equals(host);
    }

    static boolean matchesEnginePort(int requestPort, int enginePort) {
        return enginePort > 0 && requestPort == enginePort;
    }

    /** 拼接 path 与 query；query 以 ? 开头时拼出来就是 /plugins/??... 这种原始形状。 */
    static String key(String path, String query) {
        if (path == null) return null;
        return query == null ? path : path + "?" + query;
    }

    /** 根文档只放给主框架；页面自己的 verify fetch 必须落到真实引擎。 */
    static boolean allows(String key, boolean mainFrame) {
        return !"/".equals(key) || mainFrame;
    }

    /** 种子写下的 payload 清单 SHA 必须等于当前活动代；缺任一都不算匹配。 */
    static boolean payloadMatches(String expected, String actual) {
        return expected != null && !expected.isEmpty() && expected.equals(actual);
    }

    static boolean safeFile(String file) {
        if (file == null || file.isEmpty()) return false;
        if (file.indexOf('/') >= 0 || file.indexOf('\\') >= 0) return false;
        return !file.contains("..");
    }

    /** 拆出 MIME 与编码；文本资源没有显式 charset 时按 UTF-8 交给 WebView。 */
    static String[] splitContentType(String type) throws IOException {
        if (type == null) throw new IOException("seed row has no content type");
        String mime = type;
        String encoding = null;
        int semi = type.indexOf(';');
        if (semi >= 0) {
            mime = type.substring(0, semi).trim();
            String[] params = type.substring(semi + 1).split(";");
            for (String param : params) {
                int eq = param.indexOf('=');
                if (eq > 0 && "charset".equalsIgnoreCase(param.substring(0, eq).trim())) {
                    encoding = param.substring(eq + 1).trim();
                }
            }
        }
        if (encoding != null && encoding.length() >= 2) {
            char first = encoding.charAt(0);
            char last = encoding.charAt(encoding.length() - 1);
            if ((first == '"' && last == '"') || (first == '\'' && last == '\'')) {
                encoding = encoding.substring(1, encoding.length() - 1);
            }
        }
        if (mime.isEmpty()) throw new IOException("seed row has empty mime type");
        if (encoding == null && isTextual(mime)) encoding = "utf-8";
        return new String[]{mime, encoding};
    }

    static boolean isTextual(String mime) {
        return mime.startsWith("text/")
                || "image/svg+xml".equals(mime)
                || "application/javascript".equals(mime)
                || "application/json".equals(mime)
                || mime.endsWith("+json");
    }
}

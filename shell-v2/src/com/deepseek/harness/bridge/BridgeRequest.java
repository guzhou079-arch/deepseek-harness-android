package com.deepseek.harness.bridge;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/** 已解析、已过 fence 的一条桥请求。头名一律小写；target 保留原始 query。 */
public final class BridgeRequest {

    public final String method;
    public final String target;
    public final String path;
    public final String query;
    public final Map<String, String> headers;
    public final byte[] body;

    public BridgeRequest(String method, String target, Map<String, String> headers, byte[] body) {
        this.method = method;
        this.target = target;
        String p = target;
        String q = "";
        int at = target.indexOf('?');
        if (at >= 0) {
            p = target.substring(0, at);
            q = target.substring(at + 1);
        }
        this.path = p;
        this.query = q;
        this.headers = Collections.unmodifiableMap(new LinkedHashMap<String, String>(headers));
        this.body = body == null ? new byte[0] : body;
    }

    public String header(String lowerName) {
        return headers.get(lowerName);
    }

    public String bodyText() {
        try {
            return new String(body, "UTF-8");
        } catch (java.io.UnsupportedEncodingException impossible) {
            return "";
        }
    }

    /** 取 query 参数（不做 + → 空格转换：路径/文件名里的 + 要保留）。 */
    public String queryParam(String name) {
        if (query == null || query.isEmpty()) return null;
        for (String pair : query.split("&")) {
            int eq = pair.indexOf('=');
            String k = eq < 0 ? pair : pair.substring(0, eq);
            String v = eq < 0 ? "" : pair.substring(eq + 1);
            if (name.equals(percentDecode(k))) return percentDecode(v);
        }
        return null;
    }

    public static String percentDecode(String s) {
        if (s == null || s.indexOf('%') < 0) return s;
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream(s.length());
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '%' && i + 2 < s.length()) {
                int hi = Character.digit(s.charAt(i + 1), 16);
                int lo = Character.digit(s.charAt(i + 2), 16);
                if (hi >= 0 && lo >= 0) {
                    out.write((hi << 4) | lo);
                    i += 2;
                    continue;
                }
            }
            byte[] raw = String.valueOf(c).getBytes(java.nio.charset.Charset.forName("UTF-8"));
            out.write(raw, 0, raw.length);
        }
        return new String(out.toByteArray(), java.nio.charset.Charset.forName("UTF-8"));
    }
}

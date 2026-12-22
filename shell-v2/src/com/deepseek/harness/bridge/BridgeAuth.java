package com.deepseek.harness.bridge;

/** 桥的共享密钥比较。只认请求头 X-DSH-Token，不再接受 query/body 里的 token（避免 token 进 URL 和日志）。 */
public final class BridgeAuth {

    public static final String HEADER = "x-dsh-token";
    public static final int MIN_TOKEN_LENGTH = 16;

    private BridgeAuth() {}

    /**
     * 恒定时间比较：不因前缀命中而提前返回，避免同机进程按响应时间猜密钥。
     * 与长度混进 diff 一起算，长度不同也不提前短路。
     */
    public static boolean matches(String expected, String actual) {
        if (expected == null || actual == null) return false;
        byte[] a = expected.getBytes(java.nio.charset.Charset.forName("UTF-8"));
        byte[] b = actual.getBytes(java.nio.charset.Charset.forName("UTF-8"));
        int diff = a.length ^ b.length;
        int n = Math.min(a.length, b.length);
        for (int i = 0; i < n; i++) diff |= a[i] ^ b[i];
        return diff == 0;
    }

    /** 路由鉴权：密钥必须已配置（≥16 位）且请求头严格相等。 */
    public static boolean authorized(String expectedToken, BridgeRequest req) {
        if (expectedToken == null || expectedToken.length() < MIN_TOKEN_LENGTH) return false;
        return matches(expectedToken, req.header(HEADER));
    }
}

package com.deepseek.harness.bridge;

import java.net.URI;
import java.util.Locale;
import java.util.Map;

/**
 * 浏览器跨站 fence（沿用旧壳 LocalHttpFence 语义，独立成纯 Java 以便桌面单测）。
 *
 * 为什么单独一层：桥只绑 127.0.0.1，但用户浏览器里的任意网页也能访问 127.0.0.1——
 * 它不带 X-DSH-Token，却可能借 Host/Origin 不清的请求打进来；这里先把浏览器形状的
 * 跨站请求挡掉（403），再让认证层判 401。原生 Node 客户端不带 Origin/Sec-Fetch，按原生放行。
 *
 * 规则：
 *   - 只收 GET/POST；请求行必须 HTTP/1.0 或 1.1；path 以 / 开头、不以 // 开头、不含 #；
 *   - Host 必须精确等于桥口（127.0.0.1/localhost/::1 + 端口），拒绝 userinfo/路径/query；
 *   - 拒绝 Transfer-Encoding（只认 Content-Length，避免分块体绕过大小上限）；
 *   - Sec-Fetch-Site: cross-site 或 Sec-Fetch-Mode: navigate → 403；
 *   - Origin 若存在必须是引擎回环源（无路径/query/fragment）；Referer 若存在必须落在引擎源；
 *   - 两者都没有但出现 Sec-Fetch-Site → 403（浏览器导航没带 Origin 的兜底）；
 *     Sec-Fetch-Mode 不作判据：Node 的原生 fetch 也会带 mode=cors，不能把它当浏览器；
 *   - 头名重复、头行格式错、头部总量 > 16KB → 400。
 */
public final class BridgeFence {

    public static final int MAX_HEADER_BYTES = 16384;

    private BridgeFence() {}

    /** 返回 0 表示通过；否则是应回给客户端的 HTTP 状态（400/403/405）。 */
    public static int check(String method, String target, Map<String, String> headers,
                            int bridgePort, int enginePort) {
        if (method == null || target == null || headers == null) return 400;
        if (!target.startsWith("/") || target.startsWith("//") || target.indexOf('#') >= 0) return 400;
        if (!"GET".equals(method) && !"POST".equals(method)) return 405;
        String host = headers.get("host");
        if (host == null || host.indexOf('/') >= 0 || host.indexOf('?') >= 0 || host.indexOf('#') >= 0
                || !isLoopbackUrl("http://" + host, bridgePort)) return 403;
        if (headers.containsKey("transfer-encoding")) return 400;
        String contentLength = headers.get("content-length");
        if (contentLength != null && !contentLength.matches("[0-9]{1,9}")) return 400;
        if ("cross-site".equals(headers.get("sec-fetch-site"))
                || "navigate".equals(headers.get("sec-fetch-mode"))) return 403;
        String origin = headers.get("origin");
        if (origin != null) {
            if (!isLoopbackUrl(origin, enginePort)) return 403;
            try {
                URI source = new URI(origin);
                if ((source.getRawPath() != null && !source.getRawPath().isEmpty())
                        || source.getRawQuery() != null || source.getRawFragment() != null) return 403;
            } catch (Exception invalid) {
                return 403;
            }
        }
        String referer = headers.get("referer");
        if (referer != null && !isLoopbackUrl(referer, enginePort)) return 403;
        if (origin == null && referer == null && headers.containsKey("sec-fetch-site")) return 403;
        return 0;
    }

    /** 精确回环源：http + 回环 host + 精确端口，拒绝 https、userinfo、别名域名与别端口。 */
    public static boolean isLoopbackUrl(String value, int expectedPort) {
        if (value == null || expectedPort < 1) return false;
        try {
            URI uri = new URI(value);
            if (!"http".equalsIgnoreCase(uri.getScheme()) || uri.getRawUserInfo() != null) return false;
            String host = uri.getHost();
            if (host == null) return false;
            host = host.toLowerCase(Locale.US);
            if (!"127.0.0.1".equals(host) && !"localhost".equals(host) && !"[::1]".equals(host) && !"::1".equals(host)) return false;
            int port = uri.getPort() == -1 ? 80 : uri.getPort();
            return port == expectedPort;
        } catch (Exception invalid) {
            return false;
        }
    }
}

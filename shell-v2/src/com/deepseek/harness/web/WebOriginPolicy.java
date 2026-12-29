package com.deepseek.harness.web;

import java.net.URI;
import java.util.Locale;

/**
 * WebView 导航/受信文档的纯逻辑（不依赖 Android，可单测）。
 * 规则：
 *   - 只有「http + 回环 host + 精确等于引擎端口」的文档算受信引擎文档；
 *   - 壳自带的 file:///android_asset/fallback.html 只算「壳内部页」，不算受信引擎文档；
 *   - 其余 URL 一律外部处理（交给系统浏览器/Intent），绝不在本 WebView 里打开。
 */
public final class WebOriginPolicy {

    public enum Navigation { INTERNAL, EXTERNAL }

    private WebOriginPolicy() {}

    public static boolean isEngineOrigin(String url, int enginePort) {
        if (url == null || url.isEmpty() || enginePort <= 0) return false;
        try {
            URI u = new URI(url);
            if (!"http".equalsIgnoreCase(u.getScheme())) return false;
            if (u.getRawUserInfo() != null) return false;
            String host = u.getHost();
            if (host == null) return false;
            host = stripBrackets(host.toLowerCase(Locale.US));
            boolean loopback = "127.0.0.1".equals(host) || "localhost".equals(host) || "::1".equals(host);
            if (!loopback) return false;
            int port = u.getPort() == -1 ? 80 : u.getPort();
            return port == enginePort;
        } catch (Throwable t) {
            return false;
        }
    }

    public static boolean isFallbackAsset(String url) {
        return url != null && url.startsWith("file:///android_asset/");
    }

    /** 主文档是否允许留在本 WebView：引擎回环源 + 壳兜底页。 */
    public static boolean isAllowedMainFrame(String url, int enginePort) {
        return isEngineOrigin(url, enginePort) || isFallbackAsset(url);
    }

    /** 只有引擎回环源文档受信（能调用 dshshell/dshinput 等桥）。 */
    public static boolean isTrustedDocument(String url, int enginePort) {
        return isEngineOrigin(url, enginePort);
    }

    public static Navigation classify(String url, int enginePort) {
        return isAllowedMainFrame(url, enginePort) ? Navigation.INTERNAL : Navigation.EXTERNAL;
    }

    /** 子框架内部文档导航（文档预览的 blob:/about:/data: iframe）留在 WebView 内，不交给系统。 */
    public static boolean isSubframeInternalDocument(String url) {
        if (url == null) return false;
        String lower = url.toLowerCase(Locale.US);
        return lower.startsWith("blob:") || lower.startsWith("about:") || lower.startsWith("data:");
    }

    private static String stripBrackets(String host) {
        if (host != null && host.length() > 2 && host.charAt(0) == '[' && host.charAt(host.length() - 1) == ']') {
            return host.substring(1, host.length() - 1);
        }
        return host;
    }
}

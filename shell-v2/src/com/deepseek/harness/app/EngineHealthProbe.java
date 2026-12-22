package com.deepseek.harness.app;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * 健康探测的唯一实现（旧壳在 MainActivity.isDshEngine 与 ScheduleExecutor.engineReady
 * 各有一份，0.3.0 换 401 文案时一起过期）。判据全部委托 EnginePolicy.classifyProbe。
 *
 * 硬规矩：探测请求**绝不带 token**。0.1.5 起首页 token 是一次性的，若被探测消耗，
 * WebView 再拿同一个 URL 打开就会 401（旧壳踩过：用户看到白屏/认证页）。
 */
public final class EngineHealthProbe {

    public static final class Result {
        public final int status;
        public final EnginePolicy.ProbeKind kind;
        public final String body;

        Result(int status, EnginePolicy.ProbeKind kind, String body) {
            this.status = status;
            this.kind = kind;
            this.body = body;
        }
    }

    private EngineHealthProbe() {}

    public static Result probe(int port) {
        return probe(port, EnginePolicy.PROBE_TIMEOUT_MS);
    }

    public static Result probe(int port, int timeoutMs) {
        HttpURLConnection c = null;
        try {
            URL url = new URL("http://127.0.0.1:" + port + "/");
            c = (HttpURLConnection) url.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(timeoutMs);
            c.setReadTimeout(timeoutMs);
            c.setRequestProperty("User-Agent", "dsh-probe");
            int code = c.getResponseCode();
            InputStream in = null;
            try {
                in = (code >= 400) ? c.getErrorStream() : c.getInputStream();
            } catch (Throwable ignored) {
                in = null;
            }
            String body = readBounded(in, EnginePolicy.PROBE_BODY_LIMIT);
            return new Result(code, EnginePolicy.classifyProbe(code, body), body);
        } catch (Throwable t) {
            return new Result(-1, EnginePolicy.ProbeKind.DOWN, "");
        } finally {
            if (c != null) {
                try { c.disconnect(); } catch (Throwable ignored) {}
            }
        }
    }

    private static String readBounded(InputStream in, int max) {
        if (in == null) return "";
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int total = 0;
            int n;
            while ((n = in.read(buf)) > 0 && total < max) {
                int take = Math.min(n, max - total);
                out.write(buf, 0, take);
                total += take;
            }
            return new String(out.toByteArray(), "UTF-8");
        } catch (Throwable t) {
            return "";
        } finally {
            try { in.close(); } catch (Throwable ignored) {}
        }
    }
}

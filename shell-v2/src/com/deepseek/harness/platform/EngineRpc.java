package com.deepseek.harness.platform;

import com.deepseek.harness.bridge.MiniJson;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * 引擎 RPC 客户端（t070）。与旧壳 EngineRpc 同一协议（/?token → 303 + Set-Cookie，
 * POST /api/&lt;method&gt; 的 client-request/server-response 信封），但 token 由调用方从
 * EngineSupervisor 内存里的当前 tokenizedUrl 解析，不再去日志尾部捞「最后一次 token」
 * （新旧 token 竞态会让 RPC 带着过期 token 打 401）。
 */
public final class EngineRpc {

    private static final int MAX_RESPONSE = 2 * 1024 * 1024;
    private final int port;
    private final String base;
    private final String token;

    public EngineRpc(int port, String token) {
        if (port < 1 || port > 65535) throw new IllegalArgumentException("Invalid port");
        if (token == null || token.isEmpty()) throw new IllegalArgumentException("Engine token required");
        this.port = port;
        this.base = "http://127.0.0.1:" + port;
        this.token = token;
    }

    public String createSession() throws IOException {
        Map<String, Object> request = new LinkedHashMap<String, Object>();
        Map<String, Object> value = call("session/create", request);
        Object sid = value.get("sessionId");
        if (!(sid instanceof String) || ((String) sid).isEmpty()) {
            throw new IOException("session/create 未返回 sessionId");
        }
        return (String) sid;
    }

    public void prompt(String sessionId, String text) throws IOException {
        Map<String, Object> request = new LinkedHashMap<String, Object>();
        request.put("requestId", "android-task-" + UUID.randomUUID().toString());
        request.put("sessionId", sessionId);
        request.put("mode", "queue");
        List<Object> content = new ArrayList<Object>();
        Map<String, Object> block = new LinkedHashMap<String, Object>();
        block.put("type", "text");
        block.put("text", text);
        content.add(block);
        request.put("content", content);
        call("session/prompt", request);
    }

    /** 发一个 RPC 调用，返回 result.value（Map）。 */
    public Map<String, Object> call(String method, Map<String, Object> request) throws IOException {
        if (method == null || !method.matches("[A-Za-z][A-Za-z0-9]*/[A-Za-z][A-Za-z0-9]*")) {
            throw new IllegalArgumentException("Invalid RPC method");
        }
        String cookie = authenticate();
        String rpcId = "android-" + UUID.randomUUID().toString();
        Map<String, Object> wire = new LinkedHashMap<String, Object>();
        wire.put("type", "client-request");
        wire.put("rpcId", rpcId);
        wire.put("method", method);
        Map<String, Object> args = new LinkedHashMap<String, Object>();
        args.put("request", request);
        Map<String, Object> payload = new LinkedHashMap<String, Object>();
        payload.put("args", args);
        wire.put("payload", payload);
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(base + "/api/" + method).openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(5000);
            connection.setReadTimeout(30000);
            connection.setRequestMethod("POST");
            connection.setRequestProperty("Cookie", cookie);
            connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            connection.setDoOutput(true);
            byte[] body = MiniJson.stringify(wire).getBytes("UTF-8");
            connection.setFixedLengthStreamingMode(body.length);
            OutputStream out = connection.getOutputStream();
            try {
                out.write(body);
            } finally {
                out.close();
            }
            if (connection.getResponseCode() != 200) {
                throw new IOException("RPC HTTP " + connection.getResponseCode());
            }
            String type = connection.getContentType();
            if (type == null || !type.toLowerCase(Locale.US).startsWith("application/json")) {
                throw new IOException("RPC response is not JSON");
            }
            return parseResponse(readBounded(connection.getInputStream()), rpcId, method);
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private String authenticate() throws IOException {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(base + "/?token=" + token).openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(5000);
            connection.setReadTimeout(5000);
            int status = connection.getResponseCode();
            if (status != 303) throw new IOException("Engine authentication HTTP " + status);
            String cookie = connection.getHeaderField("Set-Cookie");
            if (cookie == null || cookie.indexOf('=') < 1) {
                throw new IOException("Engine authentication did not set a cookie");
            }
            int end = cookie.indexOf(';');
            return end < 0 ? cookie : cookie.substring(0, end);
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static Map<String, Object> parseResponse(String json, String rpcId, String method) throws IOException {
        Map<String, Object> response;
        try {
            response = MiniJson.parseObject(json);
        } catch (IllegalArgumentException bad) {
            throw new IOException("RPC response is not a JSON object");
        }
        if (!"server-response".equals(response.get("type")) || !rpcId.equals(response.get("rpcId"))) {
            throw new IOException("Unexpected RPC response envelope for " + method);
        }
        Object error = response.get("error");
        if (error instanceof Map) {
            Object code = ((Map<?, ?>) error).get("code");
            throw new IOException("RPC rejected: " + (code == null ? "unknown" : String.valueOf(code)));
        }
        Object resultRaw = response.get("result");
        if (!(resultRaw instanceof Map)) throw new IOException("RPC missing result");
        Map<?, ?> result = (Map<?, ?>) resultRaw;
        if (!Boolean.TRUE.equals(result.get("ok"))) throw new IOException("RPC result not ok");
        Object value = result.get("value");
        if (!(value instanceof Map)) throw new IOException("RPC did not return an object value");
        @SuppressWarnings("unchecked")
        Map<String, Object> valueMap = (Map<String, Object>) value;
        return valueMap;
    }

    private static String readBounded(InputStream stream) throws IOException {
        try {
            ByteArrayOutputStream body = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int n;
            while ((n = stream.read(buffer)) != -1) {
                if (body.size() + n > MAX_RESPONSE) throw new IOException("RPC response exceeds limit");
                body.write(buffer, 0, n);
            }
            return new String(body.toByteArray(), "UTF-8");
        } finally {
            stream.close();
        }
    }

    /** 从 Supervisor 的 tokenizedUrl 里取 token（`?token=...`，也可能是 `&token=`）。 */
    public static String tokenFromUrl(String url) {
        if (url == null) return null;
        int at = url.indexOf("token=");
        if (at < 0) return null;
        int start = at + "token=".length();
        int end = start;
        while (end < url.length()) {
            char c = url.charAt(end);
            if (c == '&' || c == '#' || c == ' ') break;
            end++;
        }
        String token = url.substring(start, end);
        return token.isEmpty() ? null : token;
    }
}

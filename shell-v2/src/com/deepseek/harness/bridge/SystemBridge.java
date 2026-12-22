package com.deepseek.harness.bridge;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * 统一系统桥的最小 HTTP 层：只绑 127.0.0.1，纯 java.net（不依赖 Android 的 com.sun.net.httpserver，
 * 矛盾的是 Android 上也没有后者），所以同一份实现能在桌面 JVM 单测和 ART 上跑。
 *
 * 一条请求的顺序：解析 → fence（400/403/405）→ 路由（404）→ 认证（401）→ body 上限（413）→ handler。
 * 所有拒绝/异常都写 BridgeLog；token 与请求体永不进日志。
 *
 * 路由用前缀注册（"/media" 匹配 "/media" 与 "/media/..."），最长前缀优先。公开只读路由（/status）
 * 显式标 publicRead；其余一律要求 X-DSH-Token。
 */
public final class SystemBridge {

    private static final Charset UTF8 = Charset.forName("UTF-8");
    private static final int SOCKET_TIMEOUT_MS = 15000;

    public interface Route {
        BridgeResponse handle(BridgeRequest request);
    }

    public static final class Registration {
        final String prefix;
        final Route route;
        final int maxBody;
        final boolean publicRead;

        public Registration(String prefix, Route route, int maxBody, boolean publicRead) {
            if (prefix == null || prefix.isEmpty() || prefix.charAt(0) != '/') {
                throw new IllegalArgumentException("route prefix must start with /");
            }
            this.prefix = prefix;
            this.route = route;
            this.maxBody = Math.max(0, maxBody);
            this.publicRead = publicRead;
        }

        public String prefix() {
            return prefix;
        }

        boolean matches(String path) {
            return path.equals(prefix) || (path.startsWith(prefix) && path.charAt(prefix.length()) == '/');
        }
    }

    private final int requestedPort;
    private final int enginePort;
    private final String token;
    private final List<Registration> routes = new ArrayList<Registration>();
    private final BridgeLog log;
    private volatile ServerSocket server;
    private volatile Thread acceptThread;
    private volatile ExecutorService workers;
    private volatile boolean stopped;

    public SystemBridge(int port, int enginePort, String token, BridgeLog log, List<Registration> routes) {
        if (port < 0 || port > 65535) throw new IllegalArgumentException("bad port");
        if (token == null || token.length() < BridgeAuth.MIN_TOKEN_LENGTH) {
            throw new IllegalArgumentException("bridge token must be >= 16 chars");
        }
        this.requestedPort = port;
        this.enginePort = enginePort;
        this.token = token;
        this.log = log == null ? new BridgeLog() {
            public void log(String line) { /* no-op */ }
        } : log;
        if (routes != null) this.routes.addAll(routes);
    }

    /** 绑定回环口并开始接受连接；port=0 时由内核分配（单测用）。可重复调用（幂等）。 */
    public synchronized int start() throws IOException {
        if (server != null) return boundPort();
        ServerSocket s = new ServerSocket();
        s.setReuseAddress(true);
        s.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), requestedPort), 64);
        server = s;
        final AtomicInteger seq = new AtomicInteger();
        workers = Executors.newCachedThreadPool(new ThreadFactory() {
            public Thread newThread(Runnable r) {
                Thread t = new Thread(r, "bridge-worker-" + seq.incrementAndGet());
                t.setDaemon(true);
                return t;
            }
        });
        Thread t = new Thread(new Runnable() {
            public void run() { acceptLoop(); }
        }, "system-bridge");
        t.setDaemon(true);
        acceptThread = t;
        t.start();
        log.log("BRIDGE listen 127.0.0.1:" + s.getLocalPort() + " enginePort=" + enginePort
                + " routes=" + routes.size());
        return boundPort();
    }

    public int boundPort() {
        ServerSocket s = server;
        return s == null ? -1 : s.getLocalPort();
    }

    public boolean isRunning() {
        return server != null && !stopped;
    }

    public synchronized void stop() {
        stopped = true;
        ServerSocket s = server;
        server = null;
        if (s != null) {
            try { s.close(); } catch (IOException ignored) {}
        }
        ExecutorService pool = workers;
        if (pool != null) pool.shutdownNow();
    }

    private void acceptLoop() {
        ServerSocket s = server;
        while (!stopped && s != null && !s.isClosed()) {
            Socket socket;
            try {
                socket = s.accept();
            } catch (IOException closed) {
                if (!stopped) log.log("BRIDGE accept failed: " + closed);
                break;
            }
            final Socket client = socket;
            try {
                workers.execute(new Runnable() {
                    public void run() { serve(client); }
                });
            } catch (RuntimeException rejected) {
                try { client.close(); } catch (IOException ignored) {}
            }
        }
    }

    // ---- 一条连接 ----

    private void serve(Socket socket) {
        try {
            socket.setSoTimeout(SOCKET_TIMEOUT_MS);
            InputStream in = new BufferedInputStream(socket.getInputStream());
            OutputStream out = socket.getOutputStream();
            byte[] headerBytes = readHeader(in);
            if (headerBytes == null) {
                reject(out, 400, "INVALID", "Bad request header");
                return;
            }
            String raw = new String(headerBytes, 0, headerBytes.length - 4, UTF8);
            String[] lines = raw.split("\r\n", -1);
            String[] requestLine = lines[0].split(" ", -1);
            if (requestLine.length != 3 || !requestLine[2].matches("HTTP/1\\.[01]")) {
                reject(out, 400, "INVALID", "Bad request line");
                return;
            }
            String method = requestLine[0];
            String target = requestLine[1];
            Map<String, String> headers = new LinkedHashMap<String, String>();
            for (int i = 1; i < lines.length; i++) {
                String line = lines[i];
                if (line.isEmpty()) continue;
                int colon = line.indexOf(':');
                if (colon < 1 || Character.isWhitespace(line.charAt(0))) {
                    reject(out, 400, "INVALID", "Bad header line");
                    return;
                }
                String key = line.substring(0, colon).toLowerCase(Locale.US);
                if (headers.containsKey(key)) {
                    reject(out, 400, "INVALID", "Duplicate header");
                    return;
                }
                headers.put(key, line.substring(colon + 1).trim());
            }

            int fence = BridgeFence.check(method, target, headers, boundPort(), enginePort);
            if (fence != 0) {
                log.log("FENCE " + fence + " " + method + " " + stripQuery(target));
                reject(out, fence, fence == 405 ? "METHOD_NOT_ALLOWED" : (fence == 403 ? "FORBIDDEN" : "INVALID"),
                        fence == 405 ? "Only GET/POST are allowed" : "Request rejected before bridge dispatch");
                return;
            }
            BridgeRequest probe = new BridgeRequest(method, target, headers, null);
            Registration reg = match(probe.path);
            if (reg == null) {
                log.log("ROUTE 404 " + method + " " + probe.path);
                reject(out, 404, "NOT_FOUND", "Unknown bridge route");
                return;
            }
            if (!reg.publicRead && !BridgeAuth.authorized(token, probe)) {
                log.log("AUTH 401 " + method + " " + probe.path);
                reject(out, 401, "UNAUTHORIZED", "X-DSH-Token required");
                return;
            }
            int contentLength = 0;
            String cl = headers.get("content-length");
            if (cl != null) {
                try {
                    contentLength = Integer.parseInt(cl);
                } catch (NumberFormatException bad) {
                    reject(out, 400, "INVALID", "Bad Content-Length");
                    return;
                }
            }
            if (contentLength > reg.maxBody) {
                log.log("BODY 413 " + method + " " + probe.path + " length=" + contentLength + " limit=" + reg.maxBody);
                reject(out, 413, "TOO_LARGE", "Request body exceeds route limit");
                return;
            }
            byte[] body = readBody(in, contentLength);
            if (body == null) {
                reject(out, 400, "INVALID", "Incomplete request body");
                return;
            }
            BridgeResponse response;
            try {
                response = reg.route.handle(new BridgeRequest(method, target, headers, body));
            } catch (RuntimeException failure) {
                log.log("HANDLER 500 " + reg.prefix + " " + failure);
                response = BridgeResponse.error(500, "INTERNAL", "bridge handler failed");
            }
            if (response == null) response = BridgeResponse.error(500, "INTERNAL", "empty bridge response");
            write(out, response);
        } catch (Throwable failure) {
            log.log("CONN failed: " + failure);
        } finally {
            try { socket.close(); } catch (IOException ignored) {}
        }
    }

    private Registration match(String path) {
        Registration best = null;
        for (Registration r : routes) {
            if (!r.matches(path)) continue;
            if (best == null || r.prefix.length() > best.prefix.length()) best = r;
        }
        return best;
    }

    private static String stripQuery(String target) {
        int at = target.indexOf('?');
        return at < 0 ? target : target.substring(0, at);
    }

    private static byte[] readHeader(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream(512);
        int state = 0;
        int c;
        while ((c = in.read()) != -1) {
            buf.write(c);
            if (buf.size() > BridgeFence.MAX_HEADER_BYTES) return null;
            // 找 \r\n\r\n
            if (state == 0 && c == '\r') state = 1;
            else if (state == 1 && c == '\n') state = 2;
            else if (state == 2 && c == '\r') state = 3;
            else if (state == 3 && c == '\n') return buf.toByteArray();
            else state = (c == '\r') ? 1 : 0;
        }
        return null;
    }

    private static byte[] readBody(InputStream in, int length) throws IOException {
        byte[] body = new byte[length];
        int got = 0;
        while (got < length) {
            int n = in.read(body, got, length - got);
            if (n < 0) return null;
            got += n;
        }
        return body;
    }

    private void reject(OutputStream out, int status, String code, String message) {
        try {
            write(out, BridgeResponse.error(status, code, message));
        } catch (IOException ignored) {}
    }

    private static void write(OutputStream out, BridgeResponse r) throws IOException {
        StringBuilder head = new StringBuilder();
        head.append("HTTP/1.1 ").append(r.status).append(' ').append(reason(r.status)).append("\r\n");
        head.append("Content-Type: ").append(r.contentType).append("\r\n");
        head.append("Content-Length: ").append(r.body.length).append("\r\n");
        head.append("Cache-Control: no-store\r\n");
        head.append("Connection: close\r\n");
        for (Map.Entry<String, String> e : r.headers.entrySet()) {
            String k = e.getKey();
            String v = e.getValue();
            if (k == null || v == null) continue;
            if (k.indexOf('\r') >= 0 || k.indexOf('\n') >= 0 || k.indexOf(':') >= 0) continue;
            if (v.indexOf('\r') >= 0 || v.indexOf('\n') >= 0) continue;
            if ("content-type".equalsIgnoreCase(k) || "content-length".equalsIgnoreCase(k)
                    || "connection".equalsIgnoreCase(k)) continue;
            head.append(k).append(": ").append(v).append("\r\n");
        }
        head.append("\r\n");
        out.write(head.toString().getBytes(UTF8));
        out.write(r.body);
        out.flush();
    }

    private static String reason(int status) {
        switch (status) {
            case 200: return "OK";
            case 400: return "Bad Request";
            case 401: return "Unauthorized";
            case 403: return "Forbidden";
            case 404: return "Not Found";
            case 405: return "Method Not Allowed";
            case 413: return "Payload Too Large";
            case 415: return "Unsupported Media Type";
            case 422: return "Unprocessable Content";
            case 503: return "Service Unavailable";
            default: return status >= 500 ? "Internal Server Error" : "Error";
        }
    }

    // 给测试用的等待工具：等端口可用（桥 start 后立刻可用，这里只做一次连接探测）。
    public static boolean waitReady(int port, long timeoutMs) {
        long deadline = System.currentTimeMillis() + timeoutMs;
        while (System.currentTimeMillis() < deadline) {
            Socket s = new Socket();
            try {
                s.connect(new InetSocketAddress("127.0.0.1", port), 300);
                return true;
            } catch (IOException notYet) {
                try { Thread.sleep(20); } catch (InterruptedException stop) { return false; }
            } finally {
                try { s.close(); } catch (IOException ignored) {}
            }
        }
        return false;
    }
}

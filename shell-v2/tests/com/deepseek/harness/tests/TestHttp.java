package com.deepseek.harness.tests;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Socket;
import java.nio.charset.Charset;
import java.util.LinkedHashMap;
import java.util.Map;

/** 测试用的极简 HTTP 客户端（真实 socket，能发原始字节以覆盖 fence 的畸形请求）。 */
public final class TestHttp {

    public static final Charset UTF8 = Charset.forName("UTF-8");

    public static final class Res {
        public int status;
        public Map<String, String> headers = new LinkedHashMap<String, String>();
        public byte[] body = new byte[0];

        public String text() {
            return new String(body, UTF8);
        }

        public String header(String name) {
            return headers.get(name.toLowerCase(java.util.Locale.US));
        }
    }

    private TestHttp() {}

    public static Res request(int port, String method, String target, Map<String, String> headers, byte[] body) throws Exception {
        StringBuilder sb = new StringBuilder();
        sb.append(method).append(' ').append(target).append(" HTTP/1.1\r\n");
        boolean hasHost = false;
        if (headers != null) {
            for (Map.Entry<String, String> e : headers.entrySet()) {
                if ("host".equalsIgnoreCase(e.getKey())) hasHost = true;
                sb.append(e.getKey()).append(": ").append(e.getValue()).append("\r\n");
            }
        }
        if (!hasHost) sb.append("Host: 127.0.0.1:").append(port).append("\r\n");
        if (body != null) sb.append("Content-Length: ").append(body.length).append("\r\n");
        sb.append("\r\n");
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] head = sb.toString().getBytes(UTF8);
        out.write(head, 0, head.length);
        if (body != null) out.write(body, 0, body.length);
        return raw(port, out.toByteArray());
    }

    public static Res raw(int port, String rawRequest) throws Exception {
        return raw(port, rawRequest.getBytes(UTF8));
    }

    public static Res raw(int port, byte[] rawRequest) throws Exception {
        Socket socket = new Socket("127.0.0.1", port);
        try {
            socket.setSoTimeout(8000);
            OutputStream out = socket.getOutputStream();
            out.write(rawRequest);
            out.flush();
            InputStream in = socket.getInputStream();
            ByteArrayOutputStream all = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) all.write(buf, 0, n);
            return parse(all.toByteArray());
        } finally {
            socket.close();
        }
    }

    public static Res json(int port, String path, String json, String token) throws Exception {
        Map<String, String> headers = new LinkedHashMap<String, String>();
        if (token != null) headers.put("X-DSH-Token", token);
        headers.put("Content-Type", "application/json");
        return request(port, "POST", path, headers, json == null ? new byte[0] : json.getBytes(UTF8));
    }

    public static Res get(int port, String target, String token) throws Exception {
        Map<String, String> headers = new LinkedHashMap<String, String>();
        if (token != null) headers.put("X-DSH-Token", token);
        return request(port, "GET", target, headers, null);
    }

    private static Res parse(byte[] all) throws Exception {
        Res res = new Res();
        int sep = -1;
        for (int i = 0; i + 3 < all.length; i++) {
            if (all[i] == '\r' && all[i + 1] == '\n' && all[i + 2] == '\r' && all[i + 3] == '\n') {
                sep = i;
                break;
            }
        }
        String head = sep < 0 ? new String(all, UTF8) : new String(all, 0, sep, UTF8);
        String[] lines = head.split("\r\n", -1);
        String[] status = lines[0].split(" ", -1);
        res.status = status.length >= 2 ? Integer.parseInt(status[1]) : 0;
        for (int i = 1; i < lines.length; i++) {
            int colon = lines[i].indexOf(':');
            if (colon > 0) res.headers.put(lines[i].substring(0, colon).trim().toLowerCase(java.util.Locale.US),
                    lines[i].substring(colon + 1).trim());
        }
        if (sep >= 0 && sep + 4 <= all.length) {
            res.body = new byte[all.length - sep - 4];
            System.arraycopy(all, sep + 4, res.body, 0, res.body.length);
        }
        return res;
    }
}

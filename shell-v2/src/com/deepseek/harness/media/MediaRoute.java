package com.deepseek.harness.media;

import com.deepseek.harness.bridge.BridgeLog;
import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.platform.OpenPathPolicy;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * /media/* 路由：
 *   POST /media/info      body=图片字节；可选头 X-DSH-Media-Decode: 1 做完整解码校验
 *   GET  /media/info?path= 同上，从磁盘读（路径由引擎给，token 已鉴权）
 *   POST /media/transform  body=图片字节 + X-DSH-Media-* 头；响应为二进制新图
 *
 * 失败码按契约：413 太大、415 不支持、422 解码失败、503 并发太高压掉（带 Retry-After）、
 * BUDGET_UNREACHABLE 是业务失败（HTTP 200 + ok:false code），让上层看到明确结论而不是卡死。
 */
public final class MediaRoute implements com.deepseek.harness.bridge.SystemBridge.Route {

    public static final int MAX_INPUT_BYTES = 32 * 1024 * 1024;

    private final MediaService service;
    private final BridgeLog log;
    private final String sharedRoot;
    private final String filesRoot;

    public MediaRoute(MediaService service, BridgeLog log, String sharedRoot, String filesRoot) {
        this.service = service;
        this.log = log;
        this.sharedRoot = sharedRoot;
        this.filesRoot = filesRoot;
    }

    public BridgeResponse handle(BridgeRequest req) {
        String path = req.path;
        try {
            if ("/media/info".equals(path)) return info(req);
            if ("/media/transform".equals(path)) return transform(req);
            return BridgeResponse.error(404, "NOT_FOUND", "unknown media route");
        } catch (MediaError failure) {
            return mapError(failure);
        } catch (RuntimeException unexpected) {
            if (log != null) log.log("MEDIA 500 " + path + ": " + unexpected);
            return BridgeResponse.error(500, "INTERNAL", "media handler failed");
        }
    }

    private BridgeResponse info(BridgeRequest req) throws MediaError {
        byte[] input;
        boolean wantDecode = "1".equals(req.header("x-dsh-media-decode"))
                || "1".equals(req.queryParam("decode"));
        if ("GET".equals(req.method)) {
            String path = req.queryParam("path");
            if (path == null || path.trim().isEmpty()) throw MediaError.invalid("path query parameter required");
            OpenPathPolicy.Verdict verdict = OpenPathPolicy.check(path.trim(), sharedRoot, filesRoot);
            if (!verdict.ok) {
                if (OpenPathPolicy.ERR_NOT_FOUND.equals(verdict.error)) {
                    throw new MediaError(404, "NOT_FOUND", "image file not found");
                }
                throw MediaError.invalid("path rejected: " + verdict.error);
            }
            input = readFile(verdict.path);
        } else if ("POST".equals(req.method)) {
            input = req.body;
        } else {
            return BridgeResponse.error(405, "METHOD_NOT_ALLOWED", "GET or POST required");
        }
        MediaService.InfoResult result = service.info(input, wantDecode);
        MediaSniff.Info s = result.info;
        StringBuilder sb = new StringBuilder();
        sb.append("{\"ok\":true,\"width\":").append(s.width)
                .append(",\"height\":").append(s.height)
                .append(",\"format\":").append(BridgeResponse.q(s.format))
                .append(",\"hasAlpha\":").append(s.hasAlpha)
                .append(",\"animated\":").append(s.animated)
                .append(",\"depth\":").append(BridgeResponse.q(s.depth))
                .append(",\"space\":\"srgb\"")
                .append(",\"bytes\":").append(result.bytes);
        if (s.orientation >= 2) sb.append(",\"orientation\":").append(s.orientation);
        sb.append('}');
        return BridgeResponse.json(200, sb.toString());
    }

    private BridgeResponse transform(BridgeRequest req) throws MediaError {
        if (!"POST".equals(req.method)) return BridgeResponse.error(405, "METHOD_NOT_ALLOWED", "POST required");
        MediaParams params = MediaParams.fromHeaders(req);
        MediaService.TransformResult result = service.transform(req.body, params);
        Map<String, String> headers = new LinkedHashMap<String, String>();
        headers.put("X-DSH-Media-Format", result.format);
        headers.put("X-DSH-Media-Width", String.valueOf(result.width));
        headers.put("X-DSH-Media-Height", String.valueOf(result.height));
        headers.put("X-DSH-Media-Bytes", String.valueOf(result.bytes.length));
        headers.put("X-DSH-Media-Cache", result.cacheHit ? "hit" : "miss");
        return BridgeResponse.bytes(200, mediaType(result.format), result.bytes, headers);
    }

    private BridgeResponse mapError(MediaError e) {
        if (log != null) log.log("MEDIA " + e.status + " " + e.code + ": " + e.getMessage());
        if (e.status == 200) return BridgeResponse.failure(e.code, e.getMessage());
        BridgeResponse base = BridgeResponse.error(e.status, e.code, e.getMessage());
        if (e.status == 503) {
            Map<String, String> headers = new LinkedHashMap<String, String>();
            headers.put("Retry-After", "1");
            return new BridgeResponse(e.status, base.contentType, headers, base.body);
        }
        return base;
    }

    private static String mediaType(String format) {
        if ("jpeg".equals(format)) return "image/jpeg";
        if ("webp".equals(format)) return "image/webp";
        if ("png".equals(format)) return "image/png";
        if ("gif".equals(format)) return "image/gif";
        return "application/octet-stream";
    }

    private static byte[] readFile(String path) throws MediaError {
        File f = new File(path);
        if (!f.isAbsolute()) throw MediaError.invalid("path must be absolute");
        if (!f.isFile()) {
            MediaError missing = new MediaError(404, "NOT_FOUND", "image file not found");
            throw missing;
        }
        if (f.length() > MAX_INPUT_BYTES) throw MediaError.tooLarge("image file exceeds 32MB");
        if (f.length() == 0) throw MediaError.decode("empty image file");
        try {
            FileInputStream in = new FileInputStream(f);
            try {
                byte[] buf = new byte[(int) f.length()];
                int got = 0;
                while (got < buf.length) {
                    int n = in.read(buf, got, buf.length - got);
                    if (n < 0) break;
                    got += n;
                }
                if (got != buf.length) {
                    byte[] shorter = new byte[got];
                    System.arraycopy(buf, 0, shorter, 0, got);
                    return shorter;
                }
                return buf;
            } finally {
                in.close();
            }
        } catch (IOException unreadable) {
            throw MediaError.decode("cannot read image file: " + unreadable.getMessage());
        }
    }
}

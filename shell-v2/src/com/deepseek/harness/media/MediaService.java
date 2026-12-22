package com.deepseek.harness.media;

import com.deepseek.harness.bridge.MiniJson;

import java.security.MessageDigest;
import java.util.concurrent.Semaphore;

/**
 * 媒体能力的编排层：探测 → 目标尺寸 → 缓存 → 解码/缩放/质量阶梯编码 → 再缓存。
 *
 * 有界性是这个类的重点：质量阶梯最多 5 次（90/80/70/60/50 起步），压不进 Max-Bytes
 * 就返回 BUDGET_UNREACHABLE，绝不无限重试——上层（附件归一化 / 请求图缩放）拿到明确
 * 失败比拿到一张「永远不缩小」的图强：旧 sharp 替身对 JPEG 谜样透传，曾让请求图缩放
 * 循环没有收敛条件，把引擎主线程钉死。
 *
 * 并发：最多 2 个编解码同时跑，超出直接 BUSY（503 + Retry-After），避免多张大图把
 * 进程内存打爆；不是队列——排队会让请求延迟不可预测。
 */
public final class MediaService {

    private static final int MAX_CONCURRENT = 2;

    public static final class InfoResult {
        public final MediaSniff.Info info;
        public final int bytes;

        InfoResult(MediaSniff.Info info, int bytes) {
            this.info = info;
            this.bytes = bytes;
        }
    }

    public static final class TransformResult {
        public final byte[] bytes;
        public final String format;
        public final int width;
        public final int height;
        public final boolean cacheHit;

        TransformResult(byte[] bytes, String format, int width, int height, boolean cacheHit) {
            this.bytes = bytes;
            this.format = format;
            this.width = width;
            this.height = height;
            this.cacheHit = cacheHit;
        }
    }

    private final MediaEngine engine;
    private final MediaCache cache;
    private final Semaphore permits = new Semaphore(MAX_CONCURRENT);

    public MediaService(MediaEngine engine, MediaCache cache) {
        this.engine = engine;
        this.cache = cache;
    }

    public MediaCache cache() {
        return cache;
    }

    /**
     * 元数据。fullDecode=true 时真的完整解码一遍（对应上层 raw().toBuffer() 的完整性校验），
     * 损坏图在这里报 DECODE_FAILED，而不是等到上传后被 provider 拒绝。
     */
    public InfoResult info(byte[] input, boolean fullDecode) throws MediaError {
        if (input == null || input.length == 0) throw MediaError.invalid("empty image body");
        MediaSniff.Info sniff = MediaSniff.probe(input);
        if (sniff == null || !sniff.supported()) throw MediaError.unsupported("unrecognized or unsupported image format");
        if (fullDecode) {
            Object decoded = engine.decode(input, 0);
            engine.dispose(decoded);
        }
        return new InfoResult(sniff, input.length);
    }

    public TransformResult transform(byte[] input, MediaParams params) throws MediaError {
        if (input == null || input.length == 0) throw MediaError.invalid("empty image body");
        MediaSniff.Info sniff = MediaSniff.probe(input);
        if (sniff == null || !sniff.supported()) throw MediaError.unsupported("unrecognized or unsupported image format");
        int[] target = params.targetSize(sniff);
        String format = params.effectiveFormat(sniff);
        String key = cacheKey(input, params, target[0], target[1], format);

        if (cache != null) {
            byte[] cached = cache.getBytes(key);
            String meta = cached == null ? null : cache.getMeta(key);
            if (cached != null && meta != null) {
                try {
                    java.util.Map<String, Object> m = MiniJson.parseObject(meta);
                    return new TransformResult(cached, MiniJson.str(m, "format"),
                            (int) MiniJson.num(m, "width", target[0]), (int) MiniJson.num(m, "height", target[1]), true);
                } catch (RuntimeException badMeta) {
                    // 元数据坏了就当没命中，重新编码覆盖
                }
            }
        }

        if (!permits.tryAcquire()) throw MediaError.busy();
        try {
            int hint = Math.max(target[0], target[1]) * 2;
            Object decoded = engine.decode(input, hint);
            Object resized = decoded;
            try {
                if (target[0] != 0 && target[1] != 0) {
                    // Android 引擎按目标尺寸缩放；若解码结果已经是目标尺寸则返回同一个 handle
                    Object candidate = engine.resize(decoded, target[0], target[1]);
                    resized = candidate;
                }
                int[] ladder;
                if (params.maxBytes > 0 && !"png".equals(format)) {
                    ladder = MediaParams.qualityLadder(params.quality);
                } else {
                    ladder = new int[]{params.quality};
                }
                byte[] best = null;
                for (int q : ladder) {
                    byte[] encoded = engine.encode(resized, format, q);
                    if (encoded == null || encoded.length == 0) throw MediaError.decode("encoder produced no bytes");
                    if (best == null || encoded.length < best.length) best = encoded;
                    if (params.maxBytes <= 0 || encoded.length <= params.maxBytes) {
                        best = encoded;
                        break;
                    }
                }
                if (params.maxBytes > 0 && (best == null || best.length > params.maxBytes)) {
                    throw MediaError.budget("still " + (best == null ? -1 : best.length) + " bytes after "
                            + ladder.length + " quality steps (budget " + params.maxBytes + ")");
                }
                String meta = "{\"format\":" + quote(format) + ",\"width\":" + target[0] + ",\"height\":" + target[1] + "}";
                if (cache != null) cache.put(key, best, meta);
                return new TransformResult(best, format, target[0], target[1], false);
            } finally {
                if (resized != decoded) engine.dispose(resized);
                engine.dispose(decoded);
            }
        } finally {
            permits.release();
        }
    }

    public static String cacheKey(byte[] input, MediaParams params, int width, int height, String format) {
        return sha256Hex(sha256Hex(input) + "|" + params.canonical() + "|" + width + "x" + height + "|" + format);
    }

    private static String quote(String s) {
        StringBuilder sb = new StringBuilder();
        MiniJson.quote(sb, s);
        return sb.toString();
    }

    public static String sha256Hex(byte[] data) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] d = md.digest(data);
            return hex(d);
        } catch (Exception impossible) {
            throw new IllegalStateException("SHA-256 unavailable", impossible);
        }
    }

    public static String sha256Hex(String text) {
        try {
            return sha256Hex(text.getBytes("UTF-8"));
        } catch (java.io.UnsupportedEncodingException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private static String hex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (int i = 0; i < bytes.length; i++) sb.append(String.format("%02x", Integer.valueOf(bytes[i] & 0xff)));
        return sb.toString();
    }
}

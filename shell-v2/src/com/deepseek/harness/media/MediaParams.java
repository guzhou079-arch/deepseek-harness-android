package com.deepseek.harness.media;

import com.deepseek.harness.bridge.BridgeRequest;

/**
 * /media/transform 的参数（全部走请求头，body 是纯二进制图像）：
 *   X-DSH-Media-Op: resize|rotate|auto-orient（缺省 resize）
 *   X-DSH-Media-Max-Edge: 长边上限（fit inside、不放大）
 *   X-DSH-Media-Width / X-DSH-Media-Height: 显式目标盒（sharp 兼容包需要精确尺寸）
 *   X-DSH-Media-Max-Bytes: 字节预算；触发 90→80→70→60→50 质量阶梯（≤5 次）
 *   X-DSH-Media-Target-Format: jpeg|png|webp（缺省沿用源格式）
 *   X-DSH-Media-Quality: 1..100（缺省 90；有 Max-Bytes 时作为阶梯起点）
 *
 * 与设计契约相比多了 Width/Height 两个可选头：Sharp 的 resize(width,height) 语义是
 * 「装进目标盒」而不是「只给长边」，只靠 Max-Edge 会因取整差 1px 被上层尺寸断言拒掉。
 * 不传时行为与设计一致。
 */
public final class MediaParams {

    public final String op;
    public final int maxEdge;
    public final long maxBytes;
    public final String targetFormat;
    public final int quality;
    public final int width;
    public final int height;

    private MediaParams(String op, int maxEdge, long maxBytes, String targetFormat, int quality, int width, int height) {
        this.op = op;
        this.maxEdge = maxEdge;
        this.maxBytes = maxBytes;
        this.targetFormat = targetFormat;
        this.quality = quality;
        this.width = width;
        this.height = height;
    }

    public static MediaParams fromHeaders(BridgeRequest req) throws MediaError {
        String op = norm(req.header("x-dsh-media-op"));
        if (op == null) op = "resize";
        if (!"resize".equals(op) && !"rotate".equals(op) && !"auto-orient".equals(op)) {
            throw MediaError.invalid("unsupported X-DSH-Media-Op: " + op);
        }
        int maxEdge = intHeader(req, "x-dsh-media-max-edge", 0, 1, 16384);
        long maxBytes = longHeader(req, "x-dsh-media-max-bytes", 0, 1, 64L * 1024 * 1024);
        int width = intHeader(req, "x-dsh-media-width", 0, 1, 16384);
        int height = intHeader(req, "x-dsh-media-height", 0, 1, 16384);
        int quality = intHeader(req, "x-dsh-media-quality", 90, 1, 100);
        String format = norm(req.header("x-dsh-media-target-format"));
        if (format != null) {
            if (!"jpeg".equals(format) && !"png".equals(format) && !"webp".equals(format)) {
                throw MediaError.unsupported("unsupported X-DSH-Media-Target-Format: " + format);
            }
        }
        return new MediaParams(op, maxEdge, maxBytes, format, quality, width, height);
    }

    /** 目标尺寸，与 sharp 的 fit:inside + withoutEnlargement 一致；先 Max-Edge 再显式盒。 */
    public int[] targetSize(MediaSniff.Info src) {
        int w = src.orientedWidth();
        int h = src.orientedHeight();
        if (maxEdge > 0) {
            int[] fitted = fitInside(w, h, maxEdge, maxEdge);
            w = fitted[0];
            h = fitted[1];
        }
        if (width > 0 || height > 0) {
            int boxW = width > 0 ? width : w;
            int boxH = height > 0 ? height : h;
            int[] fitted = fitInside(w, h, boxW, boxH);
            w = fitted[0];
            h = fitted[1];
        }
        return new int[]{Math.max(1, w), Math.max(1, h)};
    }

    /** 缩到盒内、绝不放大；返回 [w,h]。 */
    public static int[] fitInside(int w, int h, int boxW, int boxH) {
        if (w <= 0 || h <= 0) return new int[]{Math.max(1, w), Math.max(1, h)};
        double scale = Math.min((double) boxW / w, (double) boxH / h);
        if (scale >= 1.0) return new int[]{w, h};
        return new int[]{Math.max(1, (int) Math.round(w * scale)), Math.max(1, (int) Math.round(h * scale))};
    }

    public String effectiveFormat(MediaSniff.Info src) {
        if (targetFormat != null) return targetFormat;
        if ("png".equals(src.format) || "jpeg".equals(src.format) || "webp".equals(src.format)) return src.format;
        return "png"; // gif 等动图归一化默认落 PNG（保透明、单帧）
    }

    /** 质量阶梯：从起点开始每次 -10，最多 5 次，最低 50。仅在有 Max-Bytes 时使用。 */
    public static int[] qualityLadder(int start) {
        int q = Math.max(50, Math.min(100, start));
        int n = 0;
        for (int i = 0; i < 5; i++) {
            int v = q - i * 10;
            if (v < 50) break;
            n++;
        }
        int[] ladder = new int[n];
        for (int i = 0; i < n; i++) ladder[i] = q - i * 10;
        return ladder;
    }

    /** 缓存键的规范化参数串（顺序固定，含目标尺寸由 MediaService 追加）。 */
    public String canonical() {
        return "op=" + op + "|edge=" + maxEdge + "|bytes=" + maxBytes + "|fmt=" + (targetFormat == null ? "" : targetFormat)
                + "|q=" + quality + "|w=" + width + "|h=" + height;
    }

    private static String norm(String v) {
        if (v == null) return null;
        String s = v.trim().toLowerCase(java.util.Locale.US);
        return s.isEmpty() ? null : s;
    }

    private static int intHeader(BridgeRequest req, String name, int fallback, int min, int max) throws MediaError {
        String v = req.header(name);
        if (v == null || v.trim().isEmpty()) return fallback;
        try {
            int n = Integer.parseInt(v.trim());
            if (n < min || n > max) throw MediaError.invalid(name + " out of range");
            return n;
        } catch (NumberFormatException bad) {
            throw MediaError.invalid(name + " must be an integer");
        }
    }

    private static long longHeader(BridgeRequest req, String name, long fallback, long min, long max) throws MediaError {
        String v = req.header(name);
        if (v == null || v.trim().isEmpty()) return fallback;
        try {
            long n = Long.parseLong(v.trim());
            if (n < min || n > max) throw MediaError.invalid(name + " out of range");
            return n;
        } catch (NumberFormatException bad) {
            throw MediaError.invalid(name + " must be an integer");
        }
    }
}

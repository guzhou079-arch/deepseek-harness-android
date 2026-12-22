package com.deepseek.harness.media;

/**
 * 纯 Java 图像头探测：格式 / 固有尺寸 / alpha / 动图 / PNG 位深 / JPEG EXIF 方向。
 *
 * 为什么不用系统 API：元数据接口要能在没有 Android 的桌面单测里直接跑，也要在
 * ImageDecoder 之前回答「是否 16-bit / 带透明 / 有方向」——这些事实决定上层是否必须
 * 重编码归一化。只解析头部，不解码像素；损坏的像素由 MediaEngine 的完整解码负责报 422。
 *
 * 尺寸是「文件里存的固有宽高」（未按 EXIF 旋转）；上层拿到 orientation>=5 时自行交换。
 */
public final class MediaSniff {

    public static final class Info {
        public final String format;
        public final int width;
        public final int height;
        public final boolean hasAlpha;
        public final boolean animated;
        public final String depth;
        /** EXIF 方向 2..8；无方向或普通方向记为 0。 */
        public final int orientation;

        public Info(String format, int width, int height, boolean hasAlpha, boolean animated, String depth, int orientation) {
            this.format = format;
            this.width = width;
            this.height = height;
            this.hasAlpha = hasAlpha;
            this.animated = animated;
            this.depth = depth;
            this.orientation = orientation;
        }

        public boolean supported() {
            return "jpeg".equals(format) || "png".equals(format) || "webp".equals(format) || "gif".equals(format);
        }

        /** 看到的方向：按 EXIF 旋转后的可视宽高。 */
        public int orientedWidth() {
            return orientation >= 5 ? height : width;
        }

        public int orientedHeight() {
            return orientation >= 5 ? width : height;
        }
    }

    private MediaSniff() {}

    public static Info probe(byte[] b) {
        if (b == null || b.length < 12) return null;
        if (isPng(b)) return png(b);
        if (isJpeg(b)) return jpeg(b);
        if (isGif(b)) return gif(b);
        if (isWebp(b)) return webp(b);
        return null;
    }

    // ---- PNG ----

    private static boolean isPng(byte[] b) {
        return (b[0] & 0xff) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G';
    }

    private static Info png(byte[] b) {
        int off = 8;
        int width = 0, height = 0, bitDepth = 0, colorType = 0;
        boolean trns = false, animated = false;
        boolean haveIhdr = false;
        while (off + 8 <= b.length) {
            long len = readU32(b, off);
            if (len < 0 || len > 0x7fffffffL) break;
            String type = ascii(b, off + 4, 4);
            int data = off + 8;
            if (data + len > b.length) break;
            if ("IHDR".equals(type) && len >= 13) {
                width = (int) readU32(b, data);
                height = (int) readU32(b, data + 4);
                bitDepth = b[data + 8] & 0xff;
                colorType = b[data + 9] & 0xff;
                haveIhdr = true;
            } else if ("tRNS".equals(type)) {
                trns = true;
            } else if ("acTL".equals(type)) {
                animated = true;
            } else if ("IEND".equals(type)) {
                break;
            }
            off = data + (int) len + 4;
        }
        if (!haveIhdr || width <= 0 || height <= 0) return null;
        boolean hasAlpha = colorType == 4 || colorType == 6 || trns;
        String depth = bitDepth == 16 ? "ushort" : "uchar";
        return new Info("png", width, height, hasAlpha, animated, depth, 0);
    }

    // ---- JPEG ----

    private static boolean isJpeg(byte[] b) {
        return (b[0] & 0xff) == 0xff && (b[1] & 0xff) == 0xd8;
    }

    private static Info jpeg(byte[] b) {
        int i = 2;
        int width = 0, height = 0, orientation = 0;
        while (i + 3 < b.length) {
            if ((b[i] & 0xff) != 0xff) {
                i++;
                continue;
            }
            int marker = b[i + 1] & 0xff;
            if (marker == 0xff) {
                i++;
                continue;
            }
            if (marker == 0xd8 || marker == 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
                i += 2;
                continue;
            }
            if (marker == 0xd9 || marker == 0xda) break;
            if (i + 4 > b.length) break;
            int segLen = ((b[i + 2] & 0xff) << 8) | (b[i + 3] & 0xff);
            if (segLen < 2 || i + 2 + segLen > b.length) break;
            if (isSof(marker)) {
                if (segLen >= 7) {
                    height = ((b[i + 5] & 0xff) << 8) | (b[i + 6] & 0xff);
                    width = ((b[i + 7] & 0xff) << 8) | (b[i + 8] & 0xff);
                }
            } else if (marker == 0xe1) {
                int got = exifOrientation(b, i + 4, segLen - 2);
                if (got > 0) orientation = got;
            }
            i += 2 + segLen;
        }
        if (width <= 0 || height <= 0) return null;
        if (orientation == 1) orientation = 0;
        return new Info("jpeg", width, height, false, false, "uchar", orientation);
    }

    private static boolean isSof(int marker) {
        return marker >= 0xc0 && marker <= 0xcf && marker != 0xc4 && marker != 0xc8 && marker != 0xcc;
    }

    /** APP1 里找 EXIF 的 Orientation(0x0112)。返回 1..8；没有/看不了返回 0。 */
    private static int exifOrientation(byte[] b, int data, int len) {
        if (len < 14) return 0;
        if (!(b[data] == 'E' && b[data + 1] == 'x' && b[data + 2] == 'i' && b[data + 3] == 'f'
                && b[data + 4] == 0 && b[data + 5] == 0)) return 0;
        int tiff = data + 6;
        boolean little;
        if (b[tiff] == 'I' && b[tiff + 1] == 'I') little = true;
        else if (b[tiff] == 'M' && b[tiff + 1] == 'M') little = false;
        else return 0;
        int end = data + len;
        if (tiff + 8 > end) return 0;
        if (readU16(b, tiff + 2, little) != 42) return 0;
        long ifdOff = readU32(b, tiff + 4, little);
        if (ifdOff < 0 || tiff + ifdOff + 2 > end) return 0;
        int ifd = tiff + (int) ifdOff;
        int count = readU16(b, ifd, little);
        if (count < 0 || count > 512) return 0;
        int p = ifd + 2;
        for (int n = 0; n < count; n++) {
            if (p + 12 > end) break;
            int tag = readU16(b, p, little);
            int type = readU16(b, p + 2, little);
            long cnt = readU32(b, p + 4, little);
            if (tag == 0x0112 && type == 3 && cnt == 1) {
                int v = readU16(b, p + 8, little);
                return (v >= 1 && v <= 8) ? v : 0;
            }
            p += 12;
        }
        return 0;
    }

    // ---- GIF ----

    private static boolean isGif(byte[] b) {
        return b[0] == 'G' && b[1] == 'I' && b[2] == 'F' && b[3] == '8';
    }

    private static Info gif(byte[] b) {
        int width = (b[6] & 0xff) | ((b[7] & 0xff) << 8);
        int height = (b[8] & 0xff) | ((b[9] & 0xff) << 8);
        if (width <= 0 || height <= 0) return null;
        // GIF 可能有透明色；按「可能带 alpha」上报（转 webp 时若实际不透明，alpha 兼容检查也放行）。
        return new Info("gif", width, height, true, false, "uchar", 0);
    }

    // ---- WebP ----

    private static boolean isWebp(byte[] b) {
        return b.length >= 16 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P';
    }

    private static Info webp(byte[] b) {
        String chunk = ascii(b, 12, 4);
        boolean hasAlpha = false;
        boolean animated = false;
        int width = 0, height = 0;
        if ("VP8X".equals(chunk) && b.length >= 30) {
            int flags = b[20] & 0xff;
            hasAlpha = (flags & 0x10) != 0;
            animated = (flags & 0x02) != 0;
            width = 1 + ((b[24] & 0xff) | ((b[25] & 0xff) << 8) | ((b[26] & 0xff) << 16));
            height = 1 + ((b[27] & 0xff) | ((b[28] & 0xff) << 8) | ((b[29] & 0xff) << 16));
        } else if ("VP8 ".equals(chunk) && b.length >= 30) {
            width = ((b[26] & 0xff) | ((b[27] & 0xff) << 8)) & 0x3fff;
            height = ((b[28] & 0xff) | ((b[29] & 0xff) << 8)) & 0x3fff;
        } else if ("VP8L".equals(chunk) && b.length >= 25) {
            long bits = (b[21] & 0xffL) | ((b[22] & 0xffL) << 8) | ((b[23] & 0xffL) << 16) | ((b[24] & 0xffL) << 24);
            width = (int) (bits & 0x3fff) + 1;
            height = (int) ((bits >> 14) & 0x3fff) + 1;
            hasAlpha = ((bits >> 28) & 1) == 1;
        } else {
            return null;
        }
        if (!animated) animated = indexOf(b, "ANIM", 12, 64) >= 0;
        if (width <= 0 || height <= 0) return null;
        return new Info("webp", width, height, hasAlpha, animated, "uchar", 0);
    }

    // ---- 小工具 ----

    private static long readU32(byte[] b, int off) {
        if (off + 4 > b.length) return -1;
        return ((long) (b[off] & 0xff) << 24) | ((long) (b[off + 1] & 0xff) << 16)
                | ((long) (b[off + 2] & 0xff) << 8) | (long) (b[off + 3] & 0xff);
    }

    private static long readU32(byte[] b, int off, boolean little) {
        if (off + 4 > b.length) return -1;
        if (!little) return readU32(b, off);
        return (long) (b[off] & 0xff) | ((long) (b[off + 1] & 0xff) << 8)
                | ((long) (b[off + 2] & 0xff) << 16) | ((long) (b[off + 3] & 0xff) << 24);
    }

    private static int readU16(byte[] b, int off, boolean little) {
        if (off + 2 > b.length) return -1;
        if (little) return (b[off] & 0xff) | ((b[off + 1] & 0xff) << 8);
        return ((b[off] & 0xff) << 8) | (b[off + 1] & 0xff);
    }

    private static String ascii(byte[] b, int off, int len) {
        if (off + len > b.length) return "";
        return new String(b, off, len, java.nio.charset.Charset.forName("ISO-8859-1"));
    }

    private static int indexOf(byte[] b, String ascii, int from, int window) {
        byte[] needle = ascii.getBytes(java.nio.charset.Charset.forName("ISO-8859-1"));
        int end = Math.min(b.length, from + window);
        for (int i = from; i + needle.length <= end; i++) {
            boolean ok = true;
            for (int j = 0; j < needle.length; j++) {
                if (b[i + j] != needle[j]) {
                    ok = false;
                    break;
                }
            }
            if (ok) return i;
        }
        return -1;
    }
}

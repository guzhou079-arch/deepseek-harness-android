package com.deepseek.harness.platform;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.util.Locale;

/**
 * /open 与 OpenFileProvider 共用的扩展名 → MIME 表。
 *
 * 按文件名给类型（不读内容）：系统应用靠 MIME 选处理器，给错会让文件管理器/安装器收不到；
 * 不认识的类型退回 * / *，让系统自己挑（比硬编码错的好）。
 *
 * 聊天附件是 content-addressed 的无后缀文件名，只看扩展名会退化成 * / *，系统相册/查看器
 * 就不一定能被选成默认应用。因此扩展名未知或无后缀时再读文件头最多 32 字节嗅探常见
 * 图片/文档/压缩包/音视频容器；扩展名已知时保持原映射（优先文件名，重新编码/改后缀的文件
 * 交给系统嗅探器，避免用弱 magic 覆盖明确的扩展名）。
 */
public final class OpenMime {

    /** 系统文档目录类型（DocumentsContract.Document.MIME_TYPE_DIR 的字面值，纯 Java 侧也能用）。 */
    public static final String DIRECTORY = "vnd.android.document/directory";
    public static final String UNKNOWN = "*/*";
    /** 只读头这么多字节：ftyp/WebP 等最长需要 12 字节，32 足够且不把大文件拉进内存。 */
    private static final int SNIFF_BYTES = 32;

    private OpenMime() {}

    /** 先按扩展名；无后缀或未知扩展时回退 magic-byte 嗅探，任何读取失败都退回 * / *。 */
    public static String forFile(File file) {
        if (file == null) return UNKNOWN;
        String byName = forName(file.getName());
        if (!UNKNOWN.equals(byName)) return byName;
        return sniff(file);
    }

    /** 读文件头嗅探 MIME；只读前 SNIFF_BYTES 字节，异常/空文件/目录一律返回 * / *。 */
    public static String sniff(File file) {
        if (file == null || !file.isFile()) return UNKNOWN;
        byte[] head = new byte[SNIFF_BYTES];
        int got = 0;
        InputStream in = null;
        try {
            in = new FileInputStream(file);
            while (got < head.length) {
                int n = in.read(head, got, head.length - got);
                if (n < 0) break;
                got += n;
            }
            return sniffBytes(head, got);
        } catch (Throwable bad) {
            return UNKNOWN;
        } finally {
            if (in != null) {
                try {
                    in.close();
                } catch (Throwable ignored) {
                }
            }
        }
    }

    /** 纯字节表：不依赖 Android，便于单测；只认稳定的 magic，短数组/空输入返回 * / *。 */
    public static String sniffBytes(byte[] head, int length) {
        if (head == null || length <= 0) return UNKNOWN;
        int n = Math.min(length, head.length);
        if (n >= 3 && b(head, 0) == 0xFF && b(head, 1) == 0xD8 && b(head, 2) == 0xFF) return "image/jpeg";
        if (n >= 8 && b(head, 0) == 0x89 && b(head, 1) == 0x50 && b(head, 2) == 0x4E && b(head, 3) == 0x47
                && b(head, 4) == 0x0D && b(head, 5) == 0x0A && b(head, 6) == 0x1A && b(head, 7) == 0x0A) {
            return "image/png";
        }
        if (ascii(head, n, 0, "GIF87a") || ascii(head, n, 0, "GIF89a")) return "image/gif";
        if (ascii(head, n, 0, "RIFF")) {
            if (ascii(head, n, 8, "WEBP")) return "image/webp";
            if (ascii(head, n, 8, "WAVE")) return "audio/wav";
            if (ascii(head, n, 8, "AVI ")) return "video/x-msvideo";
        }
        if (ascii(head, n, 0, "%PDF-")) return "application/pdf";
        if (n >= 4 && b(head, 0) == 'P' && b(head, 1) == 'K'
                && ((b(head, 2) == 3 && b(head, 3) == 4) || (b(head, 2) == 5 && b(head, 3) == 6)
                || (b(head, 2) == 7 && b(head, 3) == 8))) {
            return "application/zip";
        }
        if (n >= 2 && b(head, 0) == 0x1F && b(head, 1) == 0x8B) return "application/gzip";
        if (n >= 6 && b(head, 0) == 0x37 && b(head, 1) == 0x7A && b(head, 2) == 0xBC
                && b(head, 3) == 0xAF && b(head, 4) == 0x27 && b(head, 5) == 0x1C) {
            return "application/x-7z-compressed";
        }
        if (n >= 7 && ascii(head, n, 0, "Rar!") && b(head, 4) == 0x1A && b(head, 5) == 0x07) {
            return "application/vnd.rar";
        }
        if (ascii(head, n, 0, "OggS")) return "audio/ogg";
        if (ascii(head, n, 0, "fLaC")) return "audio/flac";
        if (ascii(head, n, 0, "ID3")) return "audio/mpeg";
        if (ascii(head, n, 0, "II*\0") || ascii(head, n, 0, "MM\0*")) return "image/tiff";
        if (n >= 2 && b(head, 0) == 'B' && b(head, 1) == 'M') return "image/bmp";
        if (n >= 12 && ascii(head, n, 4, "ftyp")) {
            if (ascii(head, n, 8, "heic") || ascii(head, n, 8, "heix") || ascii(head, n, 8, "hevc")
                    || ascii(head, n, 8, "hevx") || ascii(head, n, 8, "mif1") || ascii(head, n, 8, "msf1")) {
                return "image/heic";
            }
            if (ascii(head, n, 8, "avif") || ascii(head, n, 8, "avis")) return "image/avif";
            if (ascii(head, n, 8, "qt  ")) return "video/quicktime";
            if (ascii(head, n, 8, "M4A ")) return "audio/mp4";
            if (ascii(head, n, 8, "3gp") || ascii(head, n, 8, "3g2")) return "video/3gpp";
            return "video/mp4";
        }
        return UNKNOWN;
    }

    private static int b(byte[] head, int index) {
        return head[index] & 0xFF;
    }

    private static boolean ascii(byte[] head, int length, int offset, String text) {
        if (text == null || offset < 0 || offset + text.length() > length) return false;
        for (int i = 0; i < text.length(); i++) {
            if (b(head, offset + i) != (text.charAt(i) & 0xFF)) return false;
        }
        return true;
    }

    public static String forName(String name) {
        String n = name == null ? "" : name.trim().toLowerCase(Locale.US);
        int slash = Math.max(n.lastIndexOf('/'), n.lastIndexOf('\\'));
        if (slash >= 0) n = n.substring(slash + 1);
        int dot = n.lastIndexOf('.');
        String ext = dot > 0 ? n.substring(dot + 1) : "";
        if (ext.isEmpty()) return UNKNOWN;

        if ("apk".equals(ext)) return "application/vnd.android.package-archive";
        if ("pdf".equals(ext)) return "application/pdf";
        if ("doc".equals(ext)) return "application/msword";
        if ("docx".equals(ext)) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        if ("xls".equals(ext)) return "application/vnd.ms-excel";
        if ("xlsx".equals(ext)) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        if ("ppt".equals(ext)) return "application/vnd.ms-powerpoint";
        if ("pptx".equals(ext)) return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
        if ("txt".equals(ext) || "md".equals(ext) || "log".equals(ext) || "csv".equals(ext)
                || "tsv".equals(ext) || "json".equals(ext) || "xml".equals(ext) || "yml".equals(ext)
                || "yaml".equals(ext) || "ini".equals(ext) || "conf".equals(ext) || "cfg".equals(ext)
                || "java".equals(ext) || "js".equals(ext) || "ts".equals(ext) || "py".equals(ext)
                || "sh".equals(ext)) return "text/plain";
        if ("html".equals(ext) || "htm".equals(ext)) return "text/html";
        if ("css".equals(ext)) return "text/css";

        if ("png".equals(ext)) return "image/png";
        if ("jpg".equals(ext) || "jpeg".equals(ext)) return "image/jpeg";
        if ("gif".equals(ext)) return "image/gif";
        if ("webp".equals(ext)) return "image/webp";
        if ("bmp".equals(ext)) return "image/bmp";
        if ("heic".equals(ext) || "heif".equals(ext)) return "image/heic";
        if ("svg".equals(ext)) return "image/svg+xml";
        if ("avif".equals(ext)) return "image/avif";

        if ("mp4".equals(ext) || "m4v".equals(ext)) return "video/mp4";
        if ("mkv".equals(ext)) return "video/x-matroska";
        if ("webm".equals(ext)) return "video/webm";
        if ("mov".equals(ext)) return "video/quicktime";
        if ("3gp".equals(ext)) return "video/3gpp";
        if ("avi".equals(ext)) return "video/x-msvideo";

        if ("mp3".equals(ext)) return "audio/mpeg";
        if ("m4a".equals(ext)) return "audio/mp4";
        if ("wav".equals(ext)) return "audio/wav";
        if ("flac".equals(ext)) return "audio/flac";
        if ("ogg".equals(ext)) return "audio/ogg";
        if ("aac".equals(ext)) return "audio/aac";
        if ("opus".equals(ext)) return "audio/opus";
        if ("amr".equals(ext)) return "audio/amr";

        if ("zip".equals(ext)) return "application/zip";
        if ("gz".equals(ext)) return "application/gzip";
        if ("tar".equals(ext)) return "application/x-tar";
        if ("7z".equals(ext)) return "application/x-7z-compressed";
        if ("rar".equals(ext)) return "application/vnd.rar";
        if ("epub".equals(ext)) return "application/epub+zip";
        return UNKNOWN;
    }
}

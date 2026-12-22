package com.deepseek.harness.platform;

import java.io.File;
import java.io.IOException;
import java.net.URI;
import java.util.LinkedHashSet;
import java.util.regex.Pattern;

/**
 * /open 文件动作的路径边界（纯 Java，便于没有 Android 运行时的单测）。
 *
 * 允许的根只有两个：共享存储（/sdcard、/storage/emulated/0，含 /storage/self/primary 别名）
 * 与 App 私有工作区（filesDir，兼容 /data/user/0 与 /data/data 两种写法）。校验分两段：
 * 先做纯字符串规范化并比对词法根（不碰文件系统，避免拿「存在与否」当探针），再用真实路径
 * 复查一遍，防止词法通过后被软链带出根外。
 *
 * 私有工作区里不是用户文件的子树照旧挡掉（内核 payload、会话、记忆、.claude、life.db、
 * 签名密钥目录 keys），唯一例外是聊天附件所在的 payload/dshhome/attachments；共享存储同样
 * 排掉记忆库真身。这套名单与插件侧 guardPath 保持一致，壳侧不会比插件放宽。
 */
public final class OpenPathPolicy {

    public static final int ROOT_NONE = 0;
    public static final int ROOT_SHARED = 1;
    public static final int ROOT_FILES = 2;

    public static final String ERR_MISSING = "缺少 path 参数";
    public static final String ERR_BAD_PATH = "路径非法";
    public static final String ERR_OUTSIDE = "路径不在允许的范围内";
    public static final String ERR_DENIED = "该路径不允许通过系统打开";
    public static final String ERR_NOT_FOUND = "文件不存在";
    public static final String ERR_UNRESOLVABLE = "路径无法解析";

    private static final String SHARED_CANONICAL = "/storage/emulated/0";
    private static final String ATTACHMENTS = "payload/dshhome/attachments";
    private static final Pattern SESSION_FILE =
            Pattern.compile("^session-[0-9a-f-]{8,}\\.jsonl$", Pattern.CASE_INSENSITIVE);

    private OpenPathPolicy() {}

    /** 校验结果：ok 时 path 为真实路径、root 为命中的根、relative 为相对该根的路径（无前导 /）。 */
    public static final class Verdict {
        public final boolean ok;
        public final String path;
        public final String error;
        public final int root;
        public final String relative;

        private Verdict(boolean ok, String path, String error, int root, String relative) {
            this.ok = ok;
            this.path = path;
            this.error = error;
            this.root = root;
            this.relative = relative;
        }
    }

    private static Verdict ok(String path, int root, String relative) {
        return new Verdict(true, path, null, root, relative);
    }

    private static Verdict fail(String error) {
        return new Verdict(false, null, error, ROOT_NONE, null);
    }

    /**
     * 校验并解析一个待打开/分享/定位的路径。
     *
     * @param rawPath   调用方给的绝对路径（也接受 file:// URI 与 /sdcard 等别名写法）
     * @param sharedRoot 共享存储根，通常是 Environment.getExternalStorageDirectory()
     * @param filesRoot  App 私有工作区根，通常是 Context.getFilesDir()
     */
    public static Verdict check(String rawPath, String sharedRoot, String filesRoot) {
        if (rawPath == null) return fail(ERR_MISSING);
        if (rawPath.indexOf('\0') >= 0) return fail(ERR_BAD_PATH);
        String raw = rawPath.trim();
        if (raw.isEmpty()) return fail(ERR_MISSING);
        if (raw.indexOf('\0') >= 0) return fail(ERR_BAD_PATH);

        if (raw.startsWith("file://")) {
            try {
                URI parsed = new URI(raw);
                if (!"file".equalsIgnoreCase(parsed.getScheme())) return fail(ERR_BAD_PATH);
                if (parsed.getHost() != null && !parsed.getHost().isEmpty()) return fail(ERR_BAD_PATH);
                String decoded = parsed.getPath();
                if (decoded == null || decoded.isEmpty()) return fail(ERR_BAD_PATH);
                raw = decoded;
            } catch (Exception bad) {
                return fail(ERR_BAD_PATH);
            }
        }
        if (!raw.startsWith("/")) return fail(ERR_BAD_PATH);

        String lexical = normalize(raw);
        if (lexical == null) return fail(ERR_BAD_PATH);

        Roots roots = Roots.of(sharedRoot, filesRoot);
        Hit lexicalHit = roots.match(lexical, false);
        if (lexicalHit == null) return fail(ERR_OUTSIDE);
        if (isDenied(lexicalHit.root, lexicalHit.relative)) return fail(ERR_DENIED);

        String canonical;
        try {
            canonical = new File(lexical).getCanonicalPath();
        } catch (IOException unresolved) {
            return fail(ERR_UNRESOLVABLE);
        }
        String canonicalNorm = normalize(canonical);
        if (canonicalNorm == null) return fail(ERR_BAD_PATH);
        Hit canonicalHit = roots.match(canonicalNorm, true);
        if (canonicalHit == null) return fail(ERR_OUTSIDE);
        if (isDenied(canonicalHit.root, canonicalHit.relative)) return fail(ERR_DENIED);
        if (!new File(canonicalNorm).exists()) return fail(ERR_NOT_FOUND);
        return ok(canonicalNorm, canonicalHit.root, canonicalHit.relative);
    }

    /** 词法规范化：折叠空段、. 与 ..；越出文件系统根的 .. 返回 null（不碰文件系统）。 */
    private static String normalize(String raw) {
        if (raw == null || raw.isEmpty() || raw.indexOf('\0') >= 0) return null;
        if (!raw.startsWith("/")) return null;
        String[] parts = raw.split("/", -1);
        String[] stack = new String[parts.length];
        int depth = 0;
        for (int i = 0; i < parts.length; i++) {
            String part = parts[i];
            if (part.isEmpty() || ".".equals(part)) continue;
            if ("..".equals(part)) {
                if (depth == 0) return null;
                depth--;
            } else {
                stack[depth++] = part;
            }
        }
        if (depth == 0) return "/";
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < depth; i++) sb.append('/').append(stack[i]);
        return sb.toString();
    }

    private static String canonicalOf(String path) {
        if (path == null || path.isEmpty()) return null;
        try {
            return normalize(new File(path).getCanonicalPath());
        } catch (IOException bad) {
            return null;
        }
    }

    /**
     * 禁区判定（相对根路径）。与插件 guardPath/isDenied 同一份名单与同一棵附件例外：
     * 只放开 payload/dshhome/attachments，payload 其余部分（内核、gen、运行时）照旧挡掉。
     */
    private static boolean isDenied(int root, String relative) {
        if (relative == null) return true;
        if (root == ROOT_FILES) {
            if (within(relative, "payload") && !within(relative, ATTACHMENTS)) return true;
            if (within(relative, "sessions")) return true;
            if (within(relative, "memory")) return true;
            if (within(relative, ".claude")) return true;
            if (within(relative, "life.db")) return true;
            // 签名密钥（dist.keystore / dist.keystore.pass / pkcs12.keystore）绝不交给系统应用。
            if (within(relative, "keys")) return true;
            return relative.indexOf('/') < 0 && SESSION_FILE.matcher(relative).matches();
        }
        if (root == ROOT_SHARED) {
            return within(relative, "DeepSeekHarness/memory");
        }
        return true;
    }

    private static boolean within(String candidate, String tree) {
        return candidate.equals(tree) || candidate.startsWith(tree + "/");
    }

    private static final class Hit {
        final int root;
        final String relative;

        Hit(int root, String relative) {
            this.root = root;
            this.relative = relative;
        }
    }

    /** 词法根与真实根各一组前缀；/data/user/0 ↔ /data/data 与 /sdcard 系列别名都补齐。 */
    private static final class Roots {
        final String[] sharedLexical;
        final String[] sharedCanonical;
        final String[] filesLexical;
        final String[] filesCanonical;

        private Roots(String[] sharedLexical, String[] sharedCanonical,
                      String[] filesLexical, String[] filesCanonical) {
            this.sharedLexical = sharedLexical;
            this.sharedCanonical = sharedCanonical;
            this.filesLexical = filesLexical;
            this.filesCanonical = filesCanonical;
        }

        static Roots of(String sharedRoot, String filesRoot) {
            LinkedHashSet<String> sharedLex = new LinkedHashSet<String>();
            LinkedHashSet<String> sharedCan = new LinkedHashSet<String>();
            String sharedLexical = normalize(sharedRoot == null ? null : sharedRoot.trim());
            if (sharedLexical != null) sharedLex.add(sharedLexical);
            String sharedReal = canonicalOf(sharedRoot);
            if (sharedReal != null) {
                sharedLex.add(sharedReal);
                sharedCan.add(sharedReal);
            }
            if (SHARED_CANONICAL.equals(sharedReal) || SHARED_CANONICAL.equals(sharedLexical)) {
                sharedLex.add("/sdcard");
                sharedLex.add(SHARED_CANONICAL);
                sharedLex.add("/storage/self/primary");
                sharedCan.add(SHARED_CANONICAL);
                sharedCan.add("/sdcard");
                sharedCan.add("/storage/self/primary");
            }

            LinkedHashSet<String> filesLex = new LinkedHashSet<String>();
            LinkedHashSet<String> filesCan = new LinkedHashSet<String>();
            String filesLexical = normalize(filesRoot == null ? null : filesRoot.trim());
            addWithDataAlias(filesLex, filesLexical);
            String filesReal = canonicalOf(filesRoot);
            addWithDataAlias(filesLex, filesReal);
            addWithDataAlias(filesCan, filesReal);
            addWithDataAlias(filesCan, filesLexical);
            return new Roots(sharedLex.toArray(new String[0]), sharedCan.toArray(new String[0]),
                    filesLex.toArray(new String[0]), filesCan.toArray(new String[0]));
        }

        private static void addWithDataAlias(LinkedHashSet<String> set, String path) {
            if (path == null || path.isEmpty()) return;
            set.add(path);
            String alias = dataAlias(path);
            if (alias != null) set.add(alias);
        }

        /** Android 上 /data/user/0/<pkg> 与 /data/data/<pkg> 是同一个目录的两种写法。 */
        private static String dataAlias(String path) {
            if (path.startsWith("/data/user/0/")) return "/data/data/" + path.substring("/data/user/0/".length());
            if ("/data/user/0".equals(path)) return "/data/data";
            if (path.startsWith("/data/data/")) return "/data/user/0/" + path.substring("/data/data/".length());
            if ("/data/data".equals(path)) return "/data/user/0";
            return null;
        }

        Hit match(String path, boolean canonical) {
            String[] files = canonical ? filesCanonical : filesLexical;
            String[] shared = canonical ? sharedCanonical : sharedLexical;
            Hit hit = first(path, files, ROOT_FILES);
            if (hit != null) return hit;
            return first(path, shared, ROOT_SHARED);
        }

        private static Hit first(String path, String[] prefixes, int root) {
            for (int i = 0; i < prefixes.length; i++) {
                String relative = relative(path, prefixes[i]);
                if (relative != null) return new Hit(root, relative);
            }
            return null;
        }

        private static String relative(String path, String prefix) {
            if (prefix == null || prefix.isEmpty()) return null;
            if ("/".equals(prefix)) return path.startsWith("/") ? path.substring(1) : null;
            if (path.equals(prefix)) return "";
            if (path.startsWith(prefix) && path.length() > prefix.length() && path.charAt(prefix.length()) == '/') {
                return path.substring(prefix.length() + 1);
            }
            return null;
        }
    }
}

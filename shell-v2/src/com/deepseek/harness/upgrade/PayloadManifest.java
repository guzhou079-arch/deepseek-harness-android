package com.deepseek.harness.upgrade;

import com.deepseek.harness.bridge.MiniJson;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * 包内 payload 的自描述清单（payload-manifest.json，schema 1）。
 *
 * 为什么要有它：旧壳每次启动靠「版本戳 + 硬编码白名单」猜哪些文件该覆盖，
 * 猜错就是「补丁进了包、设备上没生效」或「用户改的配置被覆盖」。改成清单后：
 *   - 每个发货文件带 sha256 + size，解包时逐个校验，坏包/半包在启动引擎前就停；
 *   - 哪些 dshhome 文件是包方托管（可覆盖）、哪些是用户数据（只补缺）由 manifest 声明；
 *   - generation 标识内核树与运行时，换核不混树。
 *
 * 约定：manifest 必须是 payload.zip 的第一个非目录条目（安装器只扫第一项，避免把
 * 143MB 的包读两遍找清单）；manifest 自身不进 files 表（它不含自己的哈希）。
 */
public final class PayloadManifest {

    public static final String FILE_NAME = "payload-manifest.json";
    public static final int SCHEMA = 1;

    private static final Pattern GENERATION = Pattern.compile("^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$");
    private static final Pattern SHA256 = Pattern.compile("^[0-9a-f]{64}$");

    public static final class FileEntry {
        public final String path;
        public final String sha256;
        public final long size;
        public final boolean executable;

        public FileEntry(String path, String sha256, long size, boolean executable) {
            this.path = path;
            this.sha256 = sha256;
            this.size = size;
            this.executable = executable;
        }
    }

    public final int schema;
    public final String generation;
    public final String kernelVersion;
    public final int layoutVersion;
    public final String createdAt;
    public final List<String> managedPrefixes;
    public final List<String> executables;
    public final Map<String, FileEntry> files;
    public final String rawSha256;

    public PayloadManifest(int schema, String generation, String kernelVersion, int layoutVersion,
                           String createdAt, List<String> managedPrefixes, List<String> executables,
                           Map<String, FileEntry> files) {
        this(schema, generation, kernelVersion, layoutVersion, createdAt,
                managedPrefixes, executables, files, "");
    }

    private PayloadManifest(int schema, String generation, String kernelVersion, int layoutVersion,
                            String createdAt, List<String> managedPrefixes, List<String> executables,
                            Map<String, FileEntry> files, String rawSha256) {
        this.schema = schema;
        this.generation = generation;
        this.kernelVersion = kernelVersion;
        this.layoutVersion = layoutVersion;
        this.createdAt = createdAt == null ? "" : createdAt;
        List<String> mp = new ArrayList<String>();
        if (managedPrefixes != null) mp.addAll(managedPrefixes);
        this.managedPrefixes = Collections.unmodifiableList(mp);
        List<String> ex = new ArrayList<String>();
        if (executables != null) ex.addAll(executables);
        this.executables = Collections.unmodifiableList(ex);
        Map<String, FileEntry> fm = new LinkedHashMap<String, FileEntry>();
        if (files != null) fm.putAll(files);
        this.files = Collections.unmodifiableMap(fm);
        this.rawSha256 = rawSha256 == null ? "" : rawSha256;
    }

    public static PayloadManifest parse(byte[] data) {
        if (data == null) throw new IllegalArgumentException("manifest bytes are null");
        String text;
        try {
            text = new String(data, "UTF-8");
        } catch (Exception e) {
            throw new IllegalArgumentException("manifest is not UTF-8");
        }
        return parse(text, UpgradeFiles.sha256Hex(data));
    }

    public static PayloadManifest parse(String json) {
        if (json == null) throw new IllegalArgumentException("manifest text is null");
        try {
            return parse(json, UpgradeFiles.sha256Hex(json.getBytes("UTF-8")));
        } catch (java.io.UnsupportedEncodingException e) {
            throw new IllegalStateException(e);
        }
    }

    public static PayloadManifest parse(String json, String rawSha256) {
        Map<String, Object> root;
        try {
            root = MiniJson.parseObject(json);
        } catch (RuntimeException e) {
            throw new IllegalArgumentException("manifest is not a JSON object: " + e.getMessage());
        }
        int schema = (int) requireLong(root, "schema", 0, Integer.MAX_VALUE);
        if (schema != SCHEMA) throw new IllegalArgumentException("unsupported manifest schema: " + schema);
        String generation = requireString(root, "generation");
        if (!GENERATION.matcher(generation).matches()) {
            throw new IllegalArgumentException("bad generation id: " + generation);
        }
        String kernelVersion = requireString(root, "kernelVersion");
        if (kernelVersion.length() > 96) throw new IllegalArgumentException("kernelVersion too long");
        for (int i = 0; i < kernelVersion.length(); i++) {
            if (kernelVersion.charAt(i) < 0x20) throw new IllegalArgumentException("kernelVersion has control char");
        }
        int layoutVersion = (int) requireLong(root, "layoutVersion", 1, 1_000_000);
        String createdAt = root.get("createdAt") == null ? "" : requireString(root, "createdAt");

        List<String> managed = new ArrayList<String>();
        Object mpObj = root.get("managedPrefixes");
        if (mpObj != null) {
            if (!(mpObj instanceof List)) throw new IllegalArgumentException("managedPrefixes must be an array");
            for (Object o : (List<?>) mpObj) {
                if (!(o instanceof String)) throw new IllegalArgumentException("managedPrefixes entries must be strings");
                String p = (String) o;
                if (!UpgradeFiles.isSafeRelativePath(stripTrailingSlash(p)) || !p.startsWith("dshhome/")) {
                    throw new IllegalArgumentException("bad managed prefix: " + p);
                }
                managed.add(p);
            }
        }

        List<String> ex = new ArrayList<String>();
        Object exObj = root.get("executables");
        if (exObj != null) {
            if (!(exObj instanceof List)) throw new IllegalArgumentException("executables must be an array");
            for (Object o : (List<?>) exObj) {
                if (!(o instanceof String)) throw new IllegalArgumentException("executables entries must be strings");
                String p = (String) o;
                if (!UpgradeFiles.isSafeRelativePath(p)) throw new IllegalArgumentException("bad executable path: " + p);
                ex.add(p);
            }
        }

        Object filesObj = root.get("files");
        if (!(filesObj instanceof Map)) throw new IllegalArgumentException("files must be an object");
        Map<?, ?> rawFiles = (Map<?, ?>) filesObj;
        if (rawFiles.isEmpty()) throw new IllegalArgumentException("files must not be empty");
        Map<String, FileEntry> files = new LinkedHashMap<String, FileEntry>();
        for (Map.Entry<?, ?> e : rawFiles.entrySet()) {
            String path = String.valueOf(e.getKey());
            if (!UpgradeFiles.isSafeRelativePath(path)) throw new IllegalArgumentException("bad file path: " + path);
            if (path.equals(FILE_NAME)) throw new IllegalArgumentException("manifest must not list itself");
            if (!(e.getValue() instanceof Map)) throw new IllegalArgumentException("file entry must be an object: " + path);
            Map<?, ?> fm = (Map<?, ?>) e.getValue();
            Object shaObj = fm.get("sha256");
            if (!(shaObj instanceof String) || !SHA256.matcher((String) shaObj).matches()) {
                throw new IllegalArgumentException("bad sha256 for " + path);
            }
            Object sizeObj = fm.get("size");
            if (!(sizeObj instanceof Long)) throw new IllegalArgumentException("size must be an integer for " + path);
            long size = (Long) sizeObj;
            if (size < 0) throw new IllegalArgumentException("negative size for " + path);
            files.put(path, new FileEntry(path, (String) shaObj, size, ex.contains(path)));
        }
        for (String p : ex) {
            if (!files.containsKey(p)) throw new IllegalArgumentException("executable not in files: " + p);
        }
        return new PayloadManifest(schema, generation, kernelVersion, layoutVersion, createdAt,
                managed, ex, files, rawSha256);
    }

    public FileEntry entry(String path) {
        return files.get(path);
    }

    public int size() {
        return files.size();
    }

    public long totalBytes() {
        long total = 0;
        for (FileEntry e : files.values()) total += e.size;
        return total;
    }

    /** dshhome 下的托管路径（包方拥有、可覆盖）。走 dshhome/ 之外的路径不参与 overlay。 */
    public boolean isManaged(String zipPath) {
        if (zipPath == null) return false;
        for (String p : managedPrefixes) {
            if (zipPath.startsWith(p)) return true;
        }
        return false;
    }

    public String toJson() {
        Map<String, Object> root = new LinkedHashMap<String, Object>();
        root.put("schema", Integer.valueOf(schema));
        root.put("generation", generation);
        root.put("kernelVersion", kernelVersion);
        root.put("layoutVersion", Integer.valueOf(layoutVersion));
        if (createdAt != null && !createdAt.isEmpty()) root.put("createdAt", createdAt);
        root.put("managedPrefixes", new ArrayList<String>(managedPrefixes));
        if (executables != null && !executables.isEmpty()) root.put("executables", new ArrayList<String>(executables));
        Map<String, Object> fs = new LinkedHashMap<String, Object>();
        for (FileEntry e : files.values()) {
            Map<String, Object> fe = new LinkedHashMap<String, Object>();
            fe.put("sha256", e.sha256);
            fe.put("size", Long.valueOf(e.size));
            fs.put(e.path, fe);
        }
        root.put("files", fs);
        return MiniJson.stringify(root);
    }

    public boolean verifyFile(File rootDir, FileEntry entry) throws IOException {
        File f = new File(rootDir, entry.path);
        if (!f.isFile() || f.length() != entry.size) return false;
        return entry.sha256.equals(UpgradeFiles.sha256Hex(f));
    }

    private static long requireLong(Map<String, Object> m, String key, long min, long max) {
        Object v = m.get(key);
        if (!(v instanceof Long)) throw new IllegalArgumentException(key + " must be an integer");
        long n = (Long) v;
        if (n < min || n > max) throw new IllegalArgumentException(key + " out of range: " + n);
        return n;
    }

    private static String requireString(Map<String, Object> m, String key) {
        Object v = m.get(key);
        if (!(v instanceof String)) throw new IllegalArgumentException(key + " must be a string");
        return (String) v;
    }

    private static String stripTrailingSlash(String s) {
        String out = s;
        while (out.length() > 1 && out.endsWith("/")) out = out.substring(0, out.length() - 1);
        return out;
    }
}

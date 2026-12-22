package com.deepseek.harness.upgrade;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * 把包内 payload.zip 解到 files/payload/gen/<id>/ 并逐文件校验 manifest。
 *
 * 与旧壳 `extractPayload` 的差别：
 *   - 不再原地覆盖当前树：新代先落 staging，校验通过、写 .complete 后才 rename 成正式代；
 *   - 每个文件哈希与大小都按 manifest 核对，未知文件/缺文件/哈希不符都在此中止；
 *   - 不碰 files/payload/dshhome（用户数据根）；dshhome 的包内种子由 DshHomeOverlay 按清单应用。
 *
 * 约定 manifest 是 zip 第一个非目录条目：Android AssetManager 不能随机 seek，
 * 若清单排在后面就得先扫完整包；直接要求构建脚本把它排第一。
 */
public final class PayloadInstaller {

    public interface Source {
        InputStream open() throws IOException;
    }

    public interface Listener {
        void onPhase(String phase, int processed, int total, long bytes, long totalBytes);
    }

    public enum Outcome { INSTALLED, REUSED, SKIPPED }

    public static final class Result {
        public Outcome outcome;
        public PayloadManifest manifest;
        public File genDir;
        public String manifestSha256;
        public int files;
        public long bytes;
    }

    public static final class Failure extends Exception {
        public final String code;

        public Failure(String code, String message) {
            super(message);
            this.code = code;
        }

        public Failure(String code, String message, Throwable cause) {
            super(message, cause);
            this.code = code;
        }
    }

    private static final long MAX_MANIFEST_BYTES = 32L * 1024L * 1024L;
    private static final long MIN_FREE_RESERVE = 32L * 1024L * 1024L;

    private final PayloadLayout layout;
    private final LinkOps links;

    public PayloadInstaller(PayloadLayout layout) {
        this(layout, null);
    }

    public PayloadInstaller(PayloadLayout layout, LinkOps links) {
        if (layout == null) throw new IllegalArgumentException("layout is null");
        this.layout = layout;
        this.links = links;
    }

    public Result install(Source source, Listener listener) throws IOException, Failure {
        if (source == null) throw new IllegalArgumentException("source is null");
        if (listener == null) listener = new Listener() {
            public void onPhase(String phase, int processed, int total, long bytes, long totalBytes) {}
        };

        byte[] manifestBytes = readManifestBytes(source);
        PayloadManifest manifest = parseManifest(manifestBytes);
        listener.onPhase("manifest", 0, manifest.size(), 0, manifest.totalBytes());

        File genDir = layout.genDir(manifest.generation);
        PayloadLayout.GenerationInfo existing = layout.inspect(manifest.generation);
        if (existing.complete) {
            if (!manifest.rawSha256.equals(existing.manifestSha256)) {
                throw new Failure("GENERATION_CONFLICT", "generation " + manifest.generation
                        + " already complete with different manifest sha");
            }
            File shippedManifest = new File(genDir, PayloadManifest.FILE_NAME);
            if (!shippedManifest.isFile()
                    || !manifest.rawSha256.equals(UpgradeFiles.sha256Hex(shippedManifest))) {
                throw new Failure("GENERATION_INCOMPLETE", "generation " + manifest.generation
                        + " is missing its manifest copy");
            }
            PayloadLayout.Pointer p = layout.readPointer();
            Result r = new Result();
            r.manifest = manifest;
            r.genDir = genDir;
            r.manifestSha256 = manifest.rawSha256;
            r.files = manifest.size();
            r.bytes = manifest.totalBytes();
            r.outcome = (p != null && manifest.generation.equals(p.generation)
                    && manifest.rawSha256.equals(p.manifestSha256)) ? Outcome.SKIPPED : Outcome.REUSED;
            return r;
        }

        long usable = layout.filesDir().getUsableSpace();
        if (usable > 0 && usable < manifest.totalBytes() + MIN_FREE_RESERVE) {
            throw new Failure("NO_SPACE", "need " + (manifest.totalBytes() / (1024 * 1024) + 32)
                    + "MB free, have " + (usable / (1024 * 1024)) + "MB");
        }

        File staging = layout.newStagingDir(manifest.generation);
        int processed = 0;
        long writtenBytes = 0;
        Set<String> seen = new HashSet<String>();
        boolean ok = false;
        try {
            ZipInputStream zis = new ZipInputStream(new BufferedInputStream(source.open(), 128 * 1024));
            try {
                byte[] buf = new byte[128 * 1024];
                ZipEntry e;
                while (true) {
                    try {
                        e = zis.getNextEntry();
                    } catch (IOException ge) {
                        throw new Failure("ZIP_CORRUPT", "zip stream broken after " + processed + " files: "
                                + ge.getMessage(), ge);
                    }
                    if (e == null) break;
                    String name = e.getName();
                    if (e.isDirectory()) {
                        zis.closeEntry();
                        continue;
                    }
                    if (name.startsWith("META-INF/") || name.startsWith("__MACOSX/")) {
                        zis.closeEntry();
                        continue;
                    }
                    if (PayloadManifest.FILE_NAME.equals(name)) {
                        zis.closeEntry();
                        continue;
                    }
                    PayloadManifest.FileEntry entry = manifest.entry(name);
                    if (entry == null) {
                        throw new Failure("UNLISTED_FILE", "zip entry not in manifest: " + name);
                    }
                    if (!seen.add(name)) {
                        throw new Failure("DUPLICATE_FILE", "duplicate zip entry: " + name);
                    }
                    File target = new File(staging, name);
                    File parent = target.getParentFile();
                    if (parent != null && !parent.isDirectory() && !parent.mkdirs()) {
                        throw new Failure("IO", "cannot create dir: " + parent);
                    }
                    MessageDigest md;
                    try {
                        md = MessageDigest.getInstance("SHA-256");
                    } catch (Exception ex) {
                        throw new IllegalStateException("SHA-256 unavailable", ex);
                    }
                    long size = 0;
                    OutputStream out = new FileOutputStream(target);
                    try {
                        int n;
                        while ((n = zis.read(buf)) > 0) {
                            out.write(buf, 0, n);
                            md.update(buf, 0, n);
                            size += n;
                            if (size > entry.size) {
                                throw new Failure("SIZE_MISMATCH", "entry larger than manifest: " + name);
                            }
                        }
                    } finally {
                        try { out.close(); } catch (Throwable ignored) {}
                    }
                    if (size != entry.size) {
                        throw new Failure("SIZE_MISMATCH", "size mismatch for " + name + ": got " + size
                                + " want " + entry.size);
                    }
                    String got = hex(md.digest());
                    if (!got.equals(entry.sha256)) {
                        throw new Failure("HASH_MISMATCH", "sha256 mismatch for " + name);
                    }
                    if (entry.executable) {
                        try { target.setExecutable(true, true); } catch (Throwable ignored) {}
                    }
                    if (name.endsWith(".dex")) {
                        try { target.setReadable(true, true); target.setWritable(false, true); } catch (Throwable ignored) {}
                    }
                    processed++;
                    writtenBytes += size;
                    if (processed == 1 || processed % 256 == 0) {
                        listener.onPhase("extract", processed, manifest.size(), writtenBytes, manifest.totalBytes());
                    }
                    zis.closeEntry();
                }
            } finally {
                try { zis.close(); } catch (Throwable ignored) {}
            }

            if (seen.size() != manifest.size()) {
                List<String> missing = new ArrayList<String>();
                for (String p : manifest.files.keySet()) {
                    if (!seen.contains(p)) {
                        missing.add(p);
                        if (missing.size() >= 4) break;
                    }
                }
                throw new Failure("MISSING_FILE", "manifest files absent from zip: " + missing);
            }

            // runtime/lib 的 soname 链是从 LINKS.txt 派生的（不在 manifest 文件表里），
            // 必须在 .complete 之前生成好，引擎才拿得到完整的运行时。
            try {
                RuntimeLinks.apply(staging, links);
            } catch (IOException e) {
                throw new Failure("RUNTIME_LINKS", "cannot apply runtime/lib/LINKS.txt: " + e.getMessage(), e);
            }

            UpgradeFiles.writeAtomic(new File(staging, PayloadManifest.FILE_NAME), manifestBytes);
            layout.writeComplete(staging, manifest);

            if (genDir.exists()) UpgradeFiles.deleteRecursive(genDir);
            if (!staging.renameTo(genDir)) {
                UpgradeFiles.deleteRecursive(genDir);
                if (!staging.renameTo(genDir)) {
                    throw new Failure("IO", "cannot move staging to " + genDir);
                }
            }
            ok = true;
            Result r = new Result();
            r.outcome = Outcome.INSTALLED;
            r.manifest = manifest;
            r.genDir = genDir;
            r.manifestSha256 = manifest.rawSha256;
            r.files = manifest.size();
            r.bytes = manifest.totalBytes();
            return r;
        } finally {
            if (!ok) UpgradeFiles.deleteRecursive(staging);
        }
    }

    private byte[] readManifestBytes(Source source) throws IOException, Failure {
        ZipInputStream zis = new ZipInputStream(new BufferedInputStream(source.open(), 64 * 1024));
        try {
            ZipEntry e;
            while (true) {
                try {
                    e = zis.getNextEntry();
                } catch (IOException ge) {
                    throw new Failure("ZIP_CORRUPT", "cannot read zip: " + ge.getMessage(), ge);
                }
                if (e == null) break;
                if (e.isDirectory()) continue;
                if (!PayloadManifest.FILE_NAME.equals(e.getName())) {
                    throw new Failure("MANIFEST_NOT_FIRST", "first zip entry is " + e.getName()
                            + ", expected " + PayloadManifest.FILE_NAME);
                }
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                byte[] buf = new byte[64 * 1024];
                int n;
                while ((n = zis.read(buf)) > 0) {
                    bos.write(buf, 0, n);
                    if (bos.size() > MAX_MANIFEST_BYTES) {
                        throw new Failure("MANIFEST_INVALID", "manifest too large");
                    }
                }
                return bos.toByteArray();
            }
            throw new Failure("MANIFEST_MISSING", "zip has no " + PayloadManifest.FILE_NAME);
        } finally {
            try { zis.close(); } catch (Throwable ignored) {}
        }
    }

    /** 只读清单、不解包：协调器用它先判断是否是上次失败被拉黑的 generation。 */
    public PayloadManifest readManifest(Source source) throws IOException, Failure {
        return parseManifest(readManifestBytes(source));
    }

    /** 冷启动快路径：只读清单首条字节并算 sha256，不解析 3.9MB JSON（解析由协调器按需才做）。 */
    public String readManifestSha(Source source) throws IOException, Failure {
        return UpgradeFiles.sha256Hex(readManifestBytes(source));
    }

    private static PayloadManifest parseManifest(byte[] manifestBytes) throws Failure {
        try {
            return PayloadManifest.parse(manifestBytes);
        } catch (IllegalArgumentException e) {
            throw new Failure("MANIFEST_INVALID", e.getMessage());
        }
    }

    private static String hex(byte[] b) {
        StringBuilder sb = new StringBuilder(b.length * 2);
        for (byte x : b) {
            sb.append(Character.forDigit((x >>> 4) & 0xf, 16));
            sb.append(Character.forDigit(x & 0xf, 16));
        }
        return sb.toString();
    }
}

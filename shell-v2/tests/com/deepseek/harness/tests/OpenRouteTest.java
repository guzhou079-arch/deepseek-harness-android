package com.deepseek.harness.tests;

import com.deepseek.harness.bridge.BridgeLog;
import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.platform.ConfigDocumentPolicy;
import com.deepseek.harness.platform.OpenMime;
import com.deepseek.harness.platform.OpenPathPolicy;
import com.deepseek.harness.platform.OpenRoute;

import java.io.File;
import java.io.IOException;
import java.nio.charset.Charset;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

/**
 * /open 纯逻辑回归（不依赖 Android 运行时，proot JDK17 直接跑）：
 * 路径边界（共享存储 + App 私有工作区、payload 附件例外、keys 禁区、软链逃逸）、
 * MIME 扩展名/magic-byte 嗅探、POST /open 的 JSON 契约与动作分发。
 *
 * 临时树放在 java.io.tmpdir：proot 里 /tmp 的 realpath 不会跳到 /host，软链用例才能稳定复现。
 * OpenFileProvider.getType 与本测试共用 OpenMime.forFile（同源），provider 本身需 Android 运行时，
 * 这里不实例化。
 */
public final class OpenRouteTest {

    private static final Charset UTF8 = Charset.forName("UTF-8");
    private static final List<String> logs = new ArrayList<String>();
    private static final BridgeLog LOG = new BridgeLog() {
        public void log(String line) {
            logs.add(line);
        }
    };

    private static final int[] JPEG_MAGIC = {
            0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 'J', 'F', 'I', 'F', 0x00, 0x01
    };
    private static final int[] PNG_MAGIC = {
            0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D
    };
    private static final int[] GIF_MAGIC = {
            'G', 'I', 'F', '8', '9', 'a', 0x01, 0x00, 0x01, 0x00
    };
    private static final int[] WEBP_MAGIC = {
            'R', 'I', 'F', 'F', 0x24, 0x00, 0x00, 0x00, 'W', 'E', 'B', 'P', 'V', 'P', '8', ' '
    };
    private static final int[] ZIP_MAGIC = {
            'P', 'K', 0x03, 0x04, 0x14, 0x00, 0x00, 0x00
    };
    private static final int[] GZIP_MAGIC = {0x1F, 0x8B, 0x08, 0x00};
    private static final int[] MP4_MAGIC = {
            0x00, 0x00, 0x00, 0x18, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm', 0x00, 0x00, 0x02, 0x00
    };

    private static int checks = 0;
    private static int failed = 0;

    private static void check(boolean ok, String what) {
        checks++;
        if (!ok) {
            failed++;
            System.out.println("FAIL " + what);
        }
    }

    private static void eq(Object actual, Object expected, String what) {
        check(actual == null ? expected == null : actual.equals(expected),
                what + " expected=" + expected + " actual=" + actual);
    }

    private static void touch(String path, String text) throws IOException {
        writeBytes(path, text.getBytes(UTF8));
    }

    private static void writeRaw(String path, int... values) throws IOException {
        byte[] bytes = new byte[values.length];
        for (int i = 0; i < values.length; i++) bytes[i] = (byte) values[i];
        writeBytes(path, bytes);
    }

    private static void writeBytes(String path, byte[] bytes) throws IOException {
        File f = new File(path);
        File parent = f.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) throw new IOException("mkdir " + parent);
        Files.write(f.toPath(), bytes);
    }

    private static void symlink(String link, String target) throws IOException {
        File f = new File(link);
        File parent = f.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) throw new IOException("mkdir " + parent);
        Files.deleteIfExists(f.toPath());
        Files.createSymbolicLink(f.toPath(), new File(target).getAbsoluteFile().toPath());
    }

    private static Map<String, Object> json(BridgeResponse response) {
        try {
            return MiniJson.parseObject(new String(response.body, UTF8));
        } catch (RuntimeException bad) {
            System.out.println("response not JSON: " + new String(response.body, UTF8));
            throw bad;
        }
    }

    private static BridgeRequest req(String method, String target, String body) {
        Map<String, String> headers = new LinkedHashMap<String, String>();
        headers.put("host", "127.0.0.1:3081");
        headers.put("content-type", "application/json");
        return new BridgeRequest(method, target, headers, body == null ? null : body.getBytes(UTF8));
    }

    private static final class FakeLauncher implements OpenRoute.Launcher {
        boolean viewOk = true;
        boolean shareOk = true;
        boolean revealOk = true;
        int viewCalls = 0;
        int shareCalls = 0;
        int revealCalls = 0;
        String lastViewPath = null;
        String lastViewMime = null;
        String lastSharePath = null;
        String lastShareMime = null;
        String lastRevealPath = null;
        String lastRevealRelative = null;
        String lastRevealMime = null;
        boolean lastRevealDirectory = false;

        public OpenRoute.Launch view(String canonicalPath, String mime) {
            viewCalls++;
            lastViewPath = canonicalPath;
            lastViewMime = mime;
            return viewOk ? OpenRoute.Launch.ok(OpenRoute.ACTION_VIEW, false) : OpenRoute.Launch.fail("假 view 失败");
        }

        public OpenRoute.Launch share(String canonicalPath, String mime) {
            shareCalls++;
            lastSharePath = canonicalPath;
            lastShareMime = mime;
            return shareOk ? OpenRoute.Launch.ok(OpenRoute.ACTION_SHARE, false) : OpenRoute.Launch.fail("假 share 失败");
        }

        public OpenRoute.Launch reveal(String canonicalPath, String sharedRelative, String mime, boolean directory) {
            revealCalls++;
            lastRevealPath = canonicalPath;
            lastRevealRelative = sharedRelative;
            lastRevealMime = mime;
            lastRevealDirectory = directory;
            return revealOk ? OpenRoute.Launch.ok(OpenRoute.ACTION_REVEAL, false) : OpenRoute.Launch.fail("假 reveal 失败");
        }

        int launches() {
            return viewCalls + shareCalls + revealCalls;
        }
    }

    private static void expectPolicy(String raw, String sharedRoot, String filesRoot,
                                     boolean ok, String error, int root, String what) {
        OpenPathPolicy.Verdict v = OpenPathPolicy.check(raw, sharedRoot, filesRoot);
        eq(v.ok, ok, what + " ok");
        if (!ok) {
            eq(v.error, error, what + " error");
        } else if (root != OpenPathPolicy.ROOT_NONE) {
            eq(Integer.valueOf(v.root), Integer.valueOf(root), what + " root");
        }
    }

    public static void main(String[] args) throws Exception {
        String tmp = System.getProperty("java.io.tmpdir");
        if (tmp == null || tmp.isEmpty()) tmp = "/tmp";
        File baseDir = new File(tmp, "dsh-open-route-test-" + System.nanoTime());
        mkdirs(baseDir);
        String base = baseDir.getCanonicalPath();
        String shared = base + "/shared";
        String files = base + "/files";
        String outside = base + "/outside";
        mkdirs(new File(shared));
        mkdirs(new File(files));
        mkdirs(new File(outside));

        // ---- 共享存储 / 私有工作区夹具 ----
        touch(shared + "/ok.txt", "hello");
        touch(shared + "/中文 文件.txt", "zh");
        touch(shared + "/DeepSeekHarness/memory/m.txt", "mem");
        touch(files + "/work/report.pdf", "%PDF-1.4");
        writeRaw(files + "/work/photo", JPEG_MAGIC);
        writeRaw(files + "/tmp/shot-2326/title3x.png", PNG_MAGIC);
        touch(files + "/work/session-1234abcd.jsonl", "{}");
        writeRaw(files + "/payload/dshhome/attachments/v1/a.png", PNG_MAGIC);
        writeRaw(files + "/payload/dshhome/attachments/v1/objects/fd/fd6743d3d65324b6692085acaa2c4ea1648358e98484106ee390e0ce9ba8618f", JPEG_MAGIC);
        touch(files + "/payload/dshhome/attachments2/b.png", "png");
        touch(files + "/payload/dshhome/cordis.patch.yml", "- id: a\n");
        touch(files + "/payload/dshhome/profiles/web/cordis.patch.yml", "- id: b\n");
        touch(files + "/payload/dshhome/profiles/web/cordis.yml", "- id: c\n");
        touch(files + "/payload/gen/v1/x", "gen");
        touch(files + "/sessions/s.jsonl", "{}");
        touch(files + "/memory/m", "m");
        touch(files + "/.claude/c", "c");
        touch(files + "/life.db", "db");
        touch(files + "/session-1234abcd.jsonl", "{}");
        touch(files + "/keys/k.keystore", "key");
        touch(files + "/keys/dist.keystore", "key");
        touch(files + "/keys/dist.keystore.pass", "pass");
        touch(files + "/keys/pkcs12.keystore", "key");
        touch(files + "/keys2/note.txt", "not a key");
        touch(outside + "/secret.txt", "secret");

        // ---- MIME 嗅探夹具（无后缀 / 未知扩展） ----
        writeRaw(shared + "/jpeg-noext", JPEG_MAGIC);
        writeRaw(shared + "/png-noext", PNG_MAGIC);
        writeRaw(shared + "/gif-noext", GIF_MAGIC);
        writeRaw(shared + "/webp-noext", WEBP_MAGIC);
        touch(shared + "/pdf-noext", "%PDF-1.7\n");
        writeRaw(shared + "/zip-noext", ZIP_MAGIC);
        writeRaw(shared + "/gzip-noext", GZIP_MAGIC);
        writeRaw(shared + "/mp4-noext", MP4_MAGIC);
        touch(shared + "/unknown-noext", "hello world");
        writeRaw(shared + "/empty-noext");
        writeRaw(shared + "/photo.bin", JPEG_MAGIC);
        writeRaw(shared + "/fake.txt", JPEG_MAGIC);

        // ---- 软链（跨根、逃逸、禁区） ----
        symlink(shared + "/link-escape", outside + "/secret.txt");
        symlink(shared + "/link-sessions", files + "/sessions/s.jsonl");
        symlink(shared + "/link-gen", files + "/payload/gen/v1/x");
        symlink(shared + "/link-keys", files + "/keys/k.keystore");
        symlink(files + "/work/link-shared", shared + "/ok.txt");
        symlink(files + "/work/link-outside", outside + "/secret.txt");
        symlink(files + "/work/link-keys", files + "/keys/pkcs12.keystore");
        symlink(files + "/payload/dshhome/attachments/v1/link-gen", files + "/payload/gen/v1/x");
        symlink(files + "/payload/dshhome/attachments/v1/link-keys", files + "/keys/pkcs12.keystore");

        // ---- OpenPathPolicy：允许的路径 ----
        expectPolicy(shared + "/ok.txt", shared, files, true, null, OpenPathPolicy.ROOT_SHARED, "shared file");
        expectPolicy(shared + "/中文 文件.txt", shared, files, true, null, OpenPathPolicy.ROOT_SHARED, "unicode+space file");
        expectPolicy(files + "/work/report.pdf", shared, files, true, null, OpenPathPolicy.ROOT_FILES, "files workspace file");
        expectPolicy(files + "/work/photo", shared, files, true, null, OpenPathPolicy.ROOT_FILES, "extensionless workspace file");
        expectPolicy(files + "/tmp/shot-2326/title3x.png", shared, files, true, null, OpenPathPolicy.ROOT_FILES, "workspace png");
        expectPolicy(files + "/keys2/note.txt", shared, files, true, null, OpenPathPolicy.ROOT_FILES, "keys2 is not keys");
        expectPolicy(files + "/payload/dshhome/attachments/v1/a.png", shared, files, true, null, OpenPathPolicy.ROOT_FILES, "attachment");
        expectPolicy(files + "/payload/dshhome/attachments/v1/objects/fd/fd6743d3d65324b6692085acaa2c4ea1648358e98484106ee390e0ce9ba8618f",
                shared, files, true, null, OpenPathPolicy.ROOT_FILES, "extensionless attachment");
        expectPolicy(files + "/payload/dshhome/attachments", shared, files, true, null, OpenPathPolicy.ROOT_FILES, "attachment dir");
        expectPolicy(files + "/work/session-1234abcd.jsonl", shared, files, true, null, OpenPathPolicy.ROOT_FILES, "nested session-looking file");
        expectPolicy(files + "/work/../work/report.pdf", shared, files, true, null, OpenPathPolicy.ROOT_FILES, "inner .. stays in root");
        expectPolicy(shared, shared, files, true, null, OpenPathPolicy.ROOT_SHARED, "shared root");
        expectPolicy(files, shared, files, true, null, OpenPathPolicy.ROOT_FILES, "files root");
        expectPolicy("file://" + files + "/work/report.pdf", shared, files, true, null, OpenPathPolicy.ROOT_FILES, "file:// form");
        expectPolicy(files + "/work/link-shared", shared, files, true, null, OpenPathPolicy.ROOT_SHARED, "symlink to other trusted root lands on shared root");

        // ---- OpenPathPolicy：词法/真实路径拒绝 ----
        expectPolicy(null, shared, files, false, OpenPathPolicy.ERR_MISSING, 0, "null path");
        expectPolicy("   ", shared, files, false, OpenPathPolicy.ERR_MISSING, 0, "blank path");
        expectPolicy("work/report.pdf", shared, files, false, OpenPathPolicy.ERR_BAD_PATH, 0, "relative path");
        expectPolicy(files + "/work/report.pdf\0", shared, files, false, OpenPathPolicy.ERR_BAD_PATH, 0, "NUL path");
        expectPolicy("/tmp/shell-open-other/x", shared, files, false, OpenPathPolicy.ERR_OUTSIDE, 0, "outside lexical root");
        expectPolicy(files + "/../outside/secret.txt", shared, files, false, OpenPathPolicy.ERR_OUTSIDE, 0, "dotdot out of root");
        expectPolicy(files + "/../../../../../../../../../../etc/passwd", shared, files, false, OpenPathPolicy.ERR_BAD_PATH, 0, "too many ..");
        expectPolicy(files + "/work/no-such-file.txt", shared, files, false, OpenPathPolicy.ERR_NOT_FOUND, 0, "missing file");
        expectPolicy(files + "/payload/gen/v1/x", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "payload gen denied");
        expectPolicy(files + "/payload", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "payload tree denied");
        expectPolicy(files + "/payload/dshhome", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "payload dshhome denied");
        expectPolicy(files + "/payload/dshhome/attachments2/b.png", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "attachments2 denied");
        expectPolicy(files + "/payload/dshhome/attachments/../attachments2/b.png", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "dotdot from attachments denied");
        expectPolicy(files + "/sessions/s.jsonl", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "sessions denied");
        expectPolicy(files + "/memory/m", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "memory denied");
        expectPolicy(files + "/.claude/c", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, ".claude denied");
        expectPolicy(files + "/life.db", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "life.db denied");
        expectPolicy(files + "/session-1234abcd.jsonl", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "top-level session file denied");
        expectPolicy(shared + "/DeepSeekHarness/memory/m.txt", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "shared memory denied");

        // ---- OpenPathPolicy：$F/keys 禁区（签名密钥） ----
        expectPolicy(files + "/keys", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "keys dir denied");
        expectPolicy(files + "/keys/k.keystore", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "keys file denied");
        expectPolicy(files + "/keys/dist.keystore", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "dist.keystore denied");
        expectPolicy(files + "/keys/dist.keystore.pass", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "dist.keystore.pass denied");
        expectPolicy(files + "/keys/pkcs12.keystore", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "pkcs12.keystore denied");
        expectPolicy(shared + "/link-keys", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "symlink from shared to keys denied");
        expectPolicy(files + "/work/link-keys", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "symlink in workspace to keys denied");
        expectPolicy(files + "/payload/dshhome/attachments/v1/link-keys", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "attachment symlink to keys denied");

        // ---- OpenPathPolicy：其他软链逃逸/越界仍拒 ----
        expectPolicy(shared + "/link-escape", shared, files, false, OpenPathPolicy.ERR_OUTSIDE, 0, "symlink out of roots");
        expectPolicy(shared + "/link-sessions", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "symlink into sessions denied");
        expectPolicy(shared + "/link-gen", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "symlink into payload denied");
        expectPolicy(files + "/work/link-outside", shared, files, false, OpenPathPolicy.ERR_OUTSIDE, 0, "symlink from files to outside");
        expectPolicy(files + "/payload/dshhome/attachments/v1/link-gen", shared, files, false, OpenPathPolicy.ERR_DENIED, 0, "attachment exception must not cover symlink escape");

        // ---- 真实 Android 根路径（条件检查：当前环境存在才断言实际文件） ----
        String realShared = "/storage/emulated/0";
        String realFiles = "/data/user/0/com.deepseek.harness/files";
        if (new File(realShared).isDirectory()) {
            expectPolicy("/sdcard", realShared, realFiles, true, null, OpenPathPolicy.ROOT_SHARED, "/sdcard alias root");
            expectPolicy(realShared, realShared, realFiles, true, null, OpenPathPolicy.ROOT_SHARED, "/storage/emulated/0 root");
            if (new File("/storage/self/primary").exists()) {
                expectPolicy("/storage/self/primary", realShared, realFiles, true, null, OpenPathPolicy.ROOT_SHARED, "/storage/self/primary alias root");
            } else {
                expectPolicy("/storage/self/primary", realShared, realFiles, false, OpenPathPolicy.ERR_NOT_FOUND, 0, "/storage/self/primary alias recognized");
            }
            expectPolicy("/sdcard/DeepSeekHarness/memory/x", realShared, realFiles, false, OpenPathPolicy.ERR_DENIED, 0, "/sdcard memory denied");
            expectPolicy(realShared + "/DeepSeekHarness/memory/x", realShared, realFiles, false, OpenPathPolicy.ERR_DENIED, 0, "/storage/emulated/0 memory denied");
        }
        if (new File(realFiles).isDirectory()) {
            expectPolicy(realFiles + "/keys/dist.keystore", realShared, realFiles, false, OpenPathPolicy.ERR_DENIED, 0, "real keys/dist.keystore denied");
            expectPolicy(realFiles + "/keys/pkcs12.keystore", realShared, realFiles, false, OpenPathPolicy.ERR_DENIED, 0, "real keys/pkcs12.keystore denied");
            expectPolicy("/data/data/com.deepseek.harness/files/keys/dist.keystore", realShared, realFiles, false, OpenPathPolicy.ERR_DENIED, 0, "/data/data alias keys denied");
            expectPolicy("/data/data/com.deepseek.harness/files/sessions/x", realShared, realFiles, false, OpenPathPolicy.ERR_DENIED, 0, "/data/data alias sessions denied");
            expectPolicy(realFiles + "/sessions/x", realShared, realFiles, false, OpenPathPolicy.ERR_DENIED, 0, "real $F sessions denied");
            expectPolicy(realFiles + "/payload/gen/x", realShared, realFiles, false, OpenPathPolicy.ERR_DENIED, 0, "real $F payload/gen denied");
            if (new File(realFiles + "/work/linux/run.sh").isFile()) {
                expectPolicy(realFiles + "/work/linux/run.sh", realShared, realFiles, true, null, OpenPathPolicy.ROOT_FILES, "real $F workspace file");
            }
            String realAttach = realFiles + "/payload/dshhome/attachments";
            if (new File(realAttach).isDirectory()) {
                expectPolicy(realAttach, realShared, realFiles, true, null, OpenPathPolicy.ROOT_FILES, "real attachments dir");
            }
        }

        // ---- OpenMime：扩展名表 ----
        eq(OpenMime.forName("a.apk"), "application/vnd.android.package-archive", "mime apk");
        eq(OpenMime.forName("A.JPG"), "image/jpeg", "mime upper jpg");
        eq(OpenMime.forName("report.docx"), "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "mime docx");
        eq(OpenMime.forName("img.png"), "image/png", "mime png");
        eq(OpenMime.forName("clip.mp4"), "video/mp4", "mime mp4");
        eq(OpenMime.forName("voice.mp3"), "audio/mpeg", "mime mp3");
        eq(OpenMime.forName("unknown.bin"), "*/*", "mime unknown");
        eq(OpenMime.forName("noext"), "*/*", "mime noext");

        // ---- OpenMime：无后缀/未知扩展 magic-byte 嗅探 ----
        eq(OpenMime.forFile(new File(shared + "/jpeg-noext")), "image/jpeg", "sniff jpeg noext");
        eq(OpenMime.forFile(new File(shared + "/png-noext")), "image/png", "sniff png noext");
        eq(OpenMime.forFile(new File(shared + "/gif-noext")), "image/gif", "sniff gif noext");
        eq(OpenMime.forFile(new File(shared + "/webp-noext")), "image/webp", "sniff webp noext");
        eq(OpenMime.forFile(new File(shared + "/pdf-noext")), "application/pdf", "sniff pdf noext");
        eq(OpenMime.forFile(new File(shared + "/zip-noext")), "application/zip", "sniff zip noext");
        eq(OpenMime.forFile(new File(shared + "/gzip-noext")), "application/gzip", "sniff gzip noext");
        eq(OpenMime.forFile(new File(shared + "/mp4-noext")), "video/mp4", "sniff mp4 noext");
        eq(OpenMime.forFile(new File(shared + "/unknown-noext")), "*/*", "sniff unknown content");
        eq(OpenMime.forFile(new File(shared + "/empty-noext")), "*/*", "sniff empty file");
        eq(OpenMime.forFile(new File(shared + "/photo.bin")), "image/jpeg", "sniff unknown extension");
        eq(OpenMime.forFile(new File(shared + "/fake.txt")), "text/plain", "known extension wins over sniff");
        eq(OpenMime.forFile(new File(shared + "/missing-noext")), "*/*", "sniff missing file");
        eq(OpenMime.forFile(new File(shared)), "*/*", "sniff directory");
        eq(OpenMime.forFile(null), "*/*", "forFile null");
        eq(OpenMime.sniff(null), "*/*", "sniff null");
        eq(OpenMime.sniff(new File(shared)), "*/*", "sniff directory direct");
        eq(OpenMime.sniffBytes(null, 0), "*/*", "sniffBytes null");
        eq(OpenMime.sniffBytes(new byte[0], 0), "*/*", "sniffBytes empty");
        eq(OpenMime.sniffBytes(new byte[]{(byte) 0xFF, (byte) 0xD8}, 2), "*/*", "sniffBytes truncated jpeg");
        eq(OpenMime.sniffBytes(new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF}, 3), "image/jpeg", "sniffBytes jpeg minimum");
        eq(OpenMime.sniffBytes(new byte[]{(byte) 0x50, 0x4B, 0x03, 0x04}, 4), "application/zip", "sniffBytes zip local file");
        eq(OpenMime.sniffBytes(new byte[]{(byte) 0x50, 0x4B, 0x05, 0x06}, 4), "application/zip", "sniffBytes zip empty");
        eq(OpenMime.sniffBytes(new byte[]{(byte) 0x50, 0x4B, 0x07, 0x08}, 4), "application/zip", "sniffBytes zip spanned");

        // ---- OpenRoute：请求契约 ----
        FakeLauncher launcher = new FakeLauncher();
        OpenRoute route = new OpenRoute(shared, files, launcher, LOG);

        BridgeResponse r = route.handle(req("GET", "/open", "{\"path\":\"" + shared + "/ok.txt\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(405), "GET -> 405");
        eq(Boolean.FALSE, json(r).get("ok"), "GET ok:false");
        check(json(r).get("error") != null, "GET has error");

        r = route.handle(req("POST", "/open", "not json"));
        eq(Integer.valueOf(r.status), Integer.valueOf(400), "bad json -> 400");
        eq(Boolean.FALSE, json(r).get("ok"), "bad json ok:false");

        r = route.handle(req("POST", "/open", ""));
        eq(Integer.valueOf(r.status), Integer.valueOf(400), "empty body -> 400");

        r = route.handle(req("POST", "/open", "[1,2]"));
        eq(Integer.valueOf(r.status), Integer.valueOf(400), "array body -> 400");

        r = route.handle(req("POST", "/open", "{\"path\":\"" + shared + "/ok.txt\",\"action\":33}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(400), "non-string action -> 400");
        eq(launcher.launches(), 0, "invalid requests never launch");

        r = route.handle(req("POST", "/open", "{\"action\":\"view\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(400), "missing path -> 400");
        eq(json(r).get("error"), "缺少 path 参数", "missing path error");

        r = route.handle(req("POST", "/open", "{\"path\":\"" + shared + "/ok.txt\",\"action\":\"bogus\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(400), "unknown action -> 400");
        eq(json(r).get("error"), "不认识的动作: bogus", "unknown action error");

        r = route.handle(req("POST", "/open", "{\"path\":\"" + shared + "/link-escape\",\"action\":\"view\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(400), "symlink escape -> 400");
        eq(launcher.launches(), 0, "symlink escape never launches");

        r = route.handle(req("POST", "/open/extra", "{\"path\":\"" + shared + "/ok.txt\",\"action\":\"view\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(404), "unknown subpath -> 404");

        // ---- OpenRoute：view / share ----
        r = route.handle(req("POST", "/open", "{\"path\":\"" + shared + "/ok.txt\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(200), "default view 200");
        eq(Boolean.TRUE, json(r).get("ok"), "default view ok");
        eq(json(r).get("action"), "view", "default action in response");
        eq(json(r).get("mime"), "text/plain", "default view mime");
        eq(launcher.viewCalls, 1, "view called once");
        eq(launcher.lastViewPath, new File(shared + "/ok.txt").getCanonicalPath(), "view receives canonical path");

        r = route.handle(req("POST", "/open", "{\"path\":\"" + files + "/work/report.pdf\",\"action\":\"share\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(200), "share 200");
        eq(json(r).get("action"), "share", "share action");
        eq(json(r).get("mime"), "application/pdf", "share mime");
        eq(launcher.shareCalls, 1, "share called once");
        eq(launcher.lastSharePath, new File(files + "/work/report.pdf").getCanonicalPath(), "share canonical path");

        r = route.handle(req("POST", "/open", "{\"path\":\"" + files + "/payload/dshhome/attachments/v1/a.png\",\"action\":\"view\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(200), "attachment view 200");
        eq(launcher.lastViewPath, new File(files + "/payload/dshhome/attachments/v1/a.png").getCanonicalPath(), "attachment canonical path");
        eq(launcher.lastViewMime, "image/png", "attachment mime");

        // 无后缀聊天附件：Intent/响应 MIME 必须来自嗅探而不是 * / *
        String sniffAttach = files + "/payload/dshhome/attachments/v1/objects/fd/fd6743d3d65324b6692085acaa2c4ea1648358e98484106ee390e0ce9ba8618f";
        r = route.handle(req("POST", "/open", "{\"path\":\"" + sniffAttach + "\",\"action\":\"view\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(200), "extensionless attachment view 200");
        eq(json(r).get("mime"), "image/jpeg", "extensionless attachment response mime");
        eq(launcher.lastViewMime, "image/jpeg", "extensionless attachment intent mime");

        r = route.handle(req("POST", "/open", "{\"path\":\"" + files + "/tmp/shot-2326/title3x.png\",\"action\":\"view\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(200), "workspace png view 200");
        eq(json(r).get("mime"), "image/png", "workspace png mime");
        eq(launcher.lastViewMime, "image/png", "workspace png intent mime");

        r = route.handle(req("POST", "/open", "{\"path\":\"" + files + "/work/photo\",\"action\":\"share\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(200), "extensionless workspace share 200");
        eq(json(r).get("mime"), "image/jpeg", "extensionless workspace share mime");
        eq(launcher.lastShareMime, "image/jpeg", "extensionless workspace share intent mime");

        // ---- OpenRoute：$F/keys 经 /open 打开/分享/定位全部拒绝 ----
        int beforeKeys = launcher.launches();
        String[] keyPaths = {
                files + "/keys/dist.keystore",
                files + "/keys/dist.keystore.pass",
                files + "/keys/pkcs12.keystore",
                files + "/keys",
                shared + "/link-keys",
                files + "/work/link-keys",
                files + "/payload/dshhome/attachments/v1/link-keys"
        };
        String[] keyActions = {"view", "share", "reveal"};
        for (int i = 0; i < keyPaths.length; i++) {
            String keyAction = keyActions[i % keyActions.length];
            r = route.handle(req("POST", "/open", "{\"path\":\"" + keyPaths[i] + "\",\"action\":\"" + keyAction + "\"}"));
            eq(Integer.valueOf(r.status), Integer.valueOf(400), "keys " + i + " -> 400");
            eq(json(r).get("ok"), Boolean.FALSE, "keys " + i + " ok:false");
            eq(json(r).get("error"), OpenPathPolicy.ERR_DENIED, "keys " + i + " denied message");
        }
        eq(launcher.launches(), beforeKeys, "keys paths never launch");

        // ---- OpenRoute：目录、缺失、失败路径 ----
        r = route.handle(req("POST", "/open", "{\"path\":\"" + files + "/work\",\"action\":\"view\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(400), "dir view -> 400");
        r = route.handle(req("POST", "/open", "{\"path\":\"" + shared + "\",\"action\":\"share\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(400), "dir share -> 400");

        r = route.handle(req("POST", "/open", "{\"path\":\"" + files + "/payload/gen/v1/x\",\"action\":\"view\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(400), "payload denied route");
        eq(json(r).get("error"), OpenPathPolicy.ERR_DENIED, "payload denied message");
        r = route.handle(req("POST", "/open", "{\"path\":\"" + files + "/payload/dshhome/attachments2/b.png\",\"action\":\"view\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(400), "attachments2 denied route");
        r = route.handle(req("POST", "/open", "{\"path\":\"" + files + "/work/no-such-file.txt\",\"action\":\"view\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(400), "missing file route");
        eq(json(r).get("error"), OpenPathPolicy.ERR_NOT_FOUND, "missing file message");

        // ---- OpenRoute：reveal ----
        r = route.handle(req("POST", "/open", "{\"path\":\"" + shared + "/ok.txt\",\"action\":\"reveal\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(200), "shared reveal 200");
        eq(json(r).get("action"), "reveal", "shared reveal action");
        eq(launcher.revealCalls, 1, "reveal called once");
        eq(launcher.lastRevealRelative, "ok.txt", "reveal relative path");
        eq(Boolean.valueOf(launcher.lastRevealDirectory), Boolean.FALSE, "reveal dir flag false for file");

        launcher.revealOk = false;
        r = route.handle(req("POST", "/open", "{\"path\":\"" + shared + "/ok.txt\",\"action\":\"reveal\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(200), "shared reveal fail status 200");
        eq(json(r).get("ok"), Boolean.FALSE, "shared reveal fail ok:false");
        eq(json(r).get("error"), "假 reveal 失败", "shared reveal fail error");
        launcher.revealOk = true;

        r = route.handle(req("POST", "/open", "{\"path\":\"" + shared + "\",\"action\":\"reveal\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(200), "shared dir reveal 200");
        eq(launcher.lastRevealRelative, "", "root dir reveal relative empty");
        eq(Boolean.valueOf(launcher.lastRevealDirectory), Boolean.TRUE, "reveal dir flag true");

        int beforeView = launcher.viewCalls;
        int beforePrivateReveal = launcher.revealCalls;
        r = route.handle(req("POST", "/open", "{\"path\":\"" + files + "/work/report.pdf\",\"action\":\"reveal\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(200), "private reveal fallback 200");
        Map<String, Object> obj = json(r);
        eq(obj.get("ok"), Boolean.TRUE, "private reveal fallback ok");
        eq(obj.get("action"), "view", "private reveal fallback action view");
        eq(obj.get("fallback"), Boolean.TRUE, "private reveal fallback flag");
        eq(launcher.viewCalls, beforeView + 1, "private reveal fallback calls view");
        eq(launcher.revealCalls, beforePrivateReveal, "private reveal never calls reveal");

        launcher.viewOk = false;
        r = route.handle(req("POST", "/open", "{\"path\":\"" + files + "/work/report.pdf\",\"action\":\"reveal\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(200), "private reveal view-fail 200");
        eq(json(r).get("ok"), Boolean.FALSE, "private reveal view-fail ok:false");
        eq(json(r).get("error"), "假 view 失败", "private reveal view-fail error");
        launcher.viewOk = true;

        r = route.handle(req("POST", "/open", "{\"path\":\"" + files + "/work\",\"action\":\"reveal\"}"));
        eq(json(r).get("ok"), Boolean.FALSE, "private dir reveal ok:false");
        check(String.valueOf(json(r).get("error")).contains("文件夹"), "private dir reveal error mentions folder");

        launcher.viewOk = false;
        r = route.handle(req("POST", "/open", "{\"path\":\"" + shared + "/ok.txt\",\"action\":\"view\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(200), "view fail status 200");
        eq(json(r).get("ok"), Boolean.FALSE, "view fail ok:false");
        eq(json(r).get("error"), "假 view 失败", "view fail error");
        launcher.viewOk = true;

        // ---- 日志脱敏 ----
        for (String line : logs) {
            check(!line.contains(base), "log line has no path: " + line);
            check(!line.toLowerCase().contains("token"), "log line has no token word: " + line);
        }
        check(logs.size() > 0, "route wrote logs");
        check(logs.toString().contains("OPEN view ok"), "log records view ok");

        // ---- ConfigDocumentPolicy：只有 dshhome 的补丁文件允许 App 内编辑 ----
        check(ConfigDocumentPolicy.isConfigDocument(files + "/payload/dshhome/cordis.patch.yml", files),
                "root patch is a config document");
        check(ConfigDocumentPolicy.isConfigDocument(files + "/payload/dshhome/profiles/web/cordis.patch.yml", files),
                "profile patch is a config document");
        check(!ConfigDocumentPolicy.isConfigDocument(files + "/payload/dshhome/profiles/web/cordis.yml", files),
                "profile patch sibling is not");
        check(!ConfigDocumentPolicy.isConfigDocument(files + "/payload/dshhome/profiles/a/b/cordis.patch.yml", files),
                "nested profile path is not");
        check(!ConfigDocumentPolicy.isConfigDocument(shared + "/cordis.patch.yml", files),
                "shared storage patch is not");
        check(!ConfigDocumentPolicy.isConfigDocument(null, files), "null path is not");
        check(!ConfigDocumentPolicy.isConfigDocument(files + "/payload/dshhome/cordis.patch.yml", null),
                "null files root is not");

        // ---- /open-file：旧壳原生打开约定；配置文档走 App 内编辑器，普通文件走系统 ----
        final List<String> configOpened = new ArrayList<String>();
        OpenRoute.ConfigDocumentOpener opener = new OpenRoute.ConfigDocumentOpener() {
            public void open(String canonicalPath) {
                configOpened.add(canonicalPath);
            }
        };
        OpenRoute openFile = new OpenRoute(shared, files, launcher, LOG, opener);
        int beforeOpenFile = launcher.launches();

        r = openFile.handle(req("GET", "/open-file", "{\"path\":\"" + shared + "/ok.txt\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(405), "open-file GET -> 405");

        r = openFile.handle(req("POST", "/open-file", "{\"path\":\"" + files + "/payload/dshhome/cordis.patch.yml\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(200), "root config open-file -> 200");
        eq(Boolean.TRUE, json(r).get("ok"), "root config ok");
        eq(Boolean.TRUE, json(r).get("config"), "root config flag");
        eq(Integer.valueOf(configOpened.size()), Integer.valueOf(1), "root config opener called once");
        eq(new File(files + "/payload/dshhome/cordis.patch.yml").getCanonicalPath(), configOpened.get(0),
                "root config canonical path");
        eq(Integer.valueOf(launcher.launches()), Integer.valueOf(beforeOpenFile), "config never launches system");

        r = openFile.handle(req("POST", "/open-file",
                "{\"path\":\"" + files + "/payload/dshhome/profiles/web/cordis.patch.yml\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(200), "profile config open-file -> 200");
        eq(Boolean.TRUE, json(r).get("config"), "profile config flag");
        eq(Integer.valueOf(configOpened.size()), Integer.valueOf(2), "profile config opener called once");

        r = openFile.handle(req("POST", "/open-file", "{\"path\":\"" + files + "/payload/dshhome/profiles/web/cordis.yml\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(400), "non-config payload file -> 400");
        eq(json(r).get("error"), OpenPathPolicy.ERR_DENIED, "non-config payload denied");
        eq(Integer.valueOf(configOpened.size()), Integer.valueOf(2), "denied doc never opens editor");

        int beforeOpenFileView = launcher.viewCalls;
        r = openFile.handle(req("POST", "/open-file", "{\"path\":\"" + files + "/work/report.pdf\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(200), "open-file workspace file -> 200");
        eq(json(r).get("action"), "view", "open-file file defaults to view");
        eq(Integer.valueOf(launcher.viewCalls), Integer.valueOf(beforeOpenFileView + 1), "open-file file view called");
        eq(new File(files + "/work/report.pdf").getCanonicalPath(), launcher.lastViewPath, "open-file canonical path");

        int beforeOpenFileReveal = launcher.revealCalls;
        r = openFile.handle(req("POST", "/open-file", "{\"path\":\"" + shared + "\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(200), "open-file directory -> 200");
        eq(json(r).get("action"), "reveal", "open-file directory reveals folder");
        eq(Integer.valueOf(launcher.revealCalls), Integer.valueOf(beforeOpenFileReveal + 1), "open-file reveal called");
        eq(Boolean.valueOf(launcher.lastRevealDirectory), Boolean.TRUE, "open-file reveal dir flag");

        r = openFile.handle(req("POST", "/open-file", "{\"path\":\"" + files + "/payload/gen/v1/x\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(400), "open-file payload still denied");
        r = openFile.handle(req("POST", "/open", "{\"path\":\"" + files + "/payload/dshhome/cordis.patch.yml\"}"));
        eq(Integer.valueOf(r.status), Integer.valueOf(400), "/open does not open config docs");
        eq(Integer.valueOf(configOpened.size()), Integer.valueOf(2), "/open never opens editor");

        deleteTree(baseDir.toPath());
        System.out.println("OpenRouteTest: " + checks + " checks, " + (failed == 0 ? "ALL PASS" : failed + " FAILED"));
        if (failed != 0) System.exit(1);
    }

    private static void mkdirs(File dir) throws IOException {
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("mkdir " + dir);
    }

    private static void deleteTree(Path root) throws IOException {
        if (!Files.exists(root)) return;
        try (Stream<Path> walk = Files.walk(root)) {
            List<Path> paths = new ArrayList<Path>();
            walk.forEach(paths::add);
            for (int i = paths.size() - 1; i >= 0; i--) Files.deleteIfExists(paths.get(i));
        }
    }
}

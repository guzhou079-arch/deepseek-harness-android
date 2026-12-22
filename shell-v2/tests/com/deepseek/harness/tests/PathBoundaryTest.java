package com.deepseek.harness.tests;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.media.MediaRoute;
import com.deepseek.harness.media.MediaService;
import com.deepseek.harness.platform.RestrictedPathPolicy;

import java.io.File;
import java.io.FileOutputStream;
import java.net.URLEncoder;
import java.nio.file.Files;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * R-12 路径边界的纯逻辑回归：/tts playAudio 与 /localstt 的白名单目录集必须覆盖
 * voice.js 的真实落盘位置并拒绝根外/敏感子树/软链逃逸；/media/info GET 走
 * OpenPathPolicy，不能再读任意绝对路径。
 */
public final class PathBoundaryTest {

    private static int checks = 0;
    private static int failures = 0;

    public static void main(String[] args) throws Exception {
        byte[] jpeg = Files.readAllBytes(new File(args[0]).toPath());
        File base = Files.createTempDirectory("dsh-path-boundary-").toFile();
        try {
            File shared = new File(base, "shared");
            File files = new File(base, "files");
            File cache = new File(base, "cache");
            File outside = new File(base, "outside");
            mkdirs(shared, files, cache, outside);

            File sharedVoice = write(new File(shared, "DeepSeekHarness/tmp-voice/tts.wav"), "wav");
            File filesVoice = write(new File(files, "tmp-voice/fallback.wav"), "wav");
            File sttWav = write(new File(files, "payload/dshhome/tmp/voice/stt.wav"), "wav");
            File cacheWav = write(new File(cache, "rec.wav"), "wav");
            File sensitive = write(new File(files, "payload/dshroot/secret.wav"), "secret");
            File keys = write(new File(files, "keys/k.wav"), "secret");
            File outsideWav = write(new File(outside, "out.wav"), "outside");
            File model = write(new File(files, "payload/dshhome/voice-models/sensevoice/model.int8.onnx"), "m");
            File tokens = write(new File(files, "payload/dshhome/voice-models/sensevoice/tokens.txt"), "t");
            File otherModel = write(new File(files, "payload/dshhome/voice-models-other/model.onnx"), "m");

            // ---- /tts playAudio 白名单 ----
            RestrictedPathPolicy audio = RestrictedPathPolicy.forVoiceAudio(
                    shared.getAbsolutePath(), files.getAbsolutePath(), cache.getAbsolutePath());
            check("voice allows shared tmp-voice", audio.check(sharedVoice.getAbsolutePath()) != null);
            check("voice allows files tmp-voice", audio.check(filesVoice.getAbsolutePath()) != null);
            check("voice allows dshhome tmp", audio.check(sttWav.getAbsolutePath()) != null);
            check("voice allows app cache", audio.check(cacheWav.getAbsolutePath()) != null);
            check("voice rejects payload dshroot", audio.check(sensitive.getAbsolutePath()) == null);
            check("voice rejects keys", audio.check(keys.getAbsolutePath()) == null);
            check("voice rejects outside root", audio.check(outsideWav.getAbsolutePath()) == null);
            check("voice rejects voice-models", audio.check(model.getAbsolutePath()) == null);

            // ---- /localstt 白名单 ----
            RestrictedPathPolicy stt = RestrictedPathPolicy.forLocalSttAudio(shared, files, cache);
            check("localstt allows dshhome tmp", stt.check(sttWav.getAbsolutePath()) != null);
            check("localstt allows app cache", stt.check(cacheWav.getAbsolutePath()) != null);
            check("localstt rejects files tmp-voice", stt.check(filesVoice.getAbsolutePath()) == null);
            check("localstt rejects payload dshroot", stt.check(sensitive.getAbsolutePath()) == null);
            check("localstt rejects outside root", stt.check(outsideWav.getAbsolutePath()) == null);

            RestrictedPathPolicy models = RestrictedPathPolicy.forLocalSttModels(files);
            check("localstt allows model", models.check(model.getAbsolutePath()) != null);
            check("localstt allows tokens", models.check(tokens.getAbsolutePath()) != null);
            check("localstt rejects sibling models dir", models.check(otherModel.getAbsolutePath()) == null);
            check("localstt rejects dshroot as model", models.check(sensitive.getAbsolutePath()) == null);

            // ---- 通用边界：相对路径、NUL、目录、.、软链逃逸 ----
            check("relative path rejected", audio.check("relative.wav") == null);
            check("NUL path rejected", audio.check(sharedVoice.getAbsolutePath() + "\0x") == null);
            check("directory rejected", audio.check(shared.getAbsolutePath()) == null);
            check("allowed root itself rejected", audio.check(cache.getAbsolutePath()) == null);
            check("dotdot traversal rejected", audio.check(new File(files, "tmp-voice/../payload/dshroot/secret.wav").getAbsolutePath()) == null);
            File escape = new File(cache, "escape.wav");
            Files.createSymbolicLink(escape.toPath(), outsideWav.toPath());
            check("symlink escape rejected", audio.check(escape.getAbsolutePath()) == null);

            // ---- /media/info GET 走 OpenPathPolicy ----
            File sharedImg = write(new File(shared, "DeepSeekHarness/attachments/img.jpg"), jpeg);
            File filesImg = write(new File(files, "payload/dshhome/attachments/img.jpg"), jpeg);
            File filesSensitive = write(new File(files, "payload/dshroot/secret.jpg"), jpeg);
            File keysImg = write(new File(files, "keys/k.jpg"), jpeg);
            File memoryImg = write(new File(shared, "DeepSeekHarness/memory/m.jpg"), jpeg);
            File outsideImg = write(new File(outside, "out.jpg"), jpeg);
            File attachedEscape = new File(files, "payload/dshhome/attachments/escape.jpg");
            Files.createSymbolicLink(attachedEscape.toPath(), outsideImg.toPath());

            MediaRoute route = new MediaRoute(new MediaService(null, null), null,
                    shared.getAbsolutePath(), files.getAbsolutePath());
            Map<String, String> headers = new LinkedHashMap<String, String>();

            BridgeResponse r = get(route, sharedImg, headers);
            eq("media GET shared attachment allowed", Integer.valueOf(200), Integer.valueOf(r.status));
            check("media GET shared attachment reports image", text(r).contains("\"ok\":true") && text(r).contains("\"width\":"));

            r = get(route, filesImg, headers);
            eq("media GET files attachment allowed", Integer.valueOf(200), Integer.valueOf(r.status));

            r = get(route, filesSensitive, headers);
            eq("media GET payload dshroot rejected", Integer.valueOf(400), Integer.valueOf(r.status));
            check("media GET payload rejection reason", text(r).contains("path rejected"));

            r = get(route, keysImg, headers);
            eq("media GET keys rejected", Integer.valueOf(400), Integer.valueOf(r.status));

            r = get(route, memoryImg, headers);
            eq("media GET shared memory rejected", Integer.valueOf(400), Integer.valueOf(r.status));

            r = get(route, outsideImg, headers);
            eq("media GET outside root rejected", Integer.valueOf(400), Integer.valueOf(r.status));

            r = get(route, attachedEscape, headers);
            eq("media GET symlink escape rejected", Integer.valueOf(400), Integer.valueOf(r.status));

            r = get(route, new File(files, "payload/dshhome/attachments/missing.jpg"), headers);
            eq("media GET missing file -> 404", Integer.valueOf(404), Integer.valueOf(r.status));

            r = route.handle(new BridgeRequest("GET", "/media/info", headers, null));
            eq("media GET without path -> 400", Integer.valueOf(400), Integer.valueOf(r.status));

            r = route.handle(new BridgeRequest("POST", "/media/info", headers, jpeg));
            eq("media POST body still allowed", Integer.valueOf(200), Integer.valueOf(r.status));
        } finally {
            deleteTree(base);
        }
        System.out.println("PathBoundaryTest " + (failures == 0 ? "ALL PASS" : "FAILED")
                + " (" + checks + " checks)");
        if (failures > 0) System.exit(1);
    }

    private static BridgeResponse get(MediaRoute route, File file, Map<String, String> headers) throws Exception {
        String target = "/media/info?path=" + URLEncoder.encode(file.getAbsolutePath(), "UTF-8");
        return route.handle(new BridgeRequest("GET", target, headers, null));
    }

    private static File write(File f, String content) throws Exception {
        return write(f, content.getBytes("UTF-8"));
    }

    private static File write(File f, byte[] content) throws Exception {
        if (!f.getParentFile().isDirectory() && !f.getParentFile().mkdirs()) {
            throw new IllegalStateException("cannot mkdir " + f.getParentFile());
        }
        FileOutputStream out = new FileOutputStream(f);
        try {
            out.write(content);
        } finally {
            out.close();
        }
        return f;
    }

    private static void mkdirs(File... dirs) {
        for (File d : dirs) {
            if (!d.isDirectory() && !d.mkdirs()) throw new IllegalStateException("cannot mkdir " + d);
        }
    }

    private static String text(BridgeResponse r) {
        try {
            return new String(r.body, "UTF-8");
        } catch (Exception impossible) {
            return "";
        }
    }

    private static void eq(String name, Integer actual, Integer expected) {
        check(name + (actual.equals(expected) ? "" : " (got " + actual + ", want " + expected + ")"),
                actual.equals(expected));
    }

    private static void check(String name, boolean ok) {
        checks++;
        if (ok) System.out.println("ok   " + name);
        else {
            failures++;
            System.out.println("FAIL " + name);
        }
    }

    private static void deleteTree(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteTree(k);
        f.delete();
    }
}

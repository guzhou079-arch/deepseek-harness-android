package com.deepseek.harness.tests;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.media.MediaCache;
import com.deepseek.harness.media.MediaEngine;
import com.deepseek.harness.media.MediaError;
import com.deepseek.harness.media.MediaParams;
import com.deepseek.harness.media.MediaService;
import com.deepseek.harness.media.MediaSniff;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * MediaService / MediaParams / MediaSniff / MediaCache 的纯逻辑测试（假引擎、真 JPEG 头）。
 * 真 Android 编解码在设备 E2E 里验；这里固定的是参数、预算阶梯、缓存命中与失败码。
 */
public final class MediaServiceTest {

    private static int checks = 0;
    private static int failures = 0;

    static final class Handle {
        final int w;
        final int h;

        Handle(int w, int h) {
            this.w = w;
            this.h = h;
        }
    }

    static final class FakeEngine implements MediaEngine {
        final List<Integer> qualities = new ArrayList<Integer>();
        int decodes = 0;
        int resizes = 0;
        int encodes = 0;
        boolean corrupt = false;
        long sizeDivisor = 1000;

        public Object decode(byte[] input, int maxEdgeHint) throws MediaError {
            decodes++;
            if (corrupt) throw MediaError.decode("fake decoder rejects bytes");
            MediaSniff.Info s = MediaSniff.probe(input);
            if (s == null) throw MediaError.unsupported("fake engine: unknown format");
            return new Handle(s.orientedWidth(), s.orientedHeight());
        }

        public Object resize(Object decoded, int width, int height) {
            resizes++;
            return new Handle(width, height);
        }

        public byte[] encode(Object image, String format, int quality) {
            encodes++;
            qualities.add(quality);
            Handle h = (Handle) image;
            long size = (long) h.w * h.h * quality / sizeDivisor;
            if ("png".equals(format)) size = (long) h.w * h.h; // PNG 不看质量
            return new byte[(int) Math.max(1, Math.min(size, 8 * 1024 * 1024))];
        }

        public void dispose(Object image) {
        }
    }

    public static void main(String[] args) throws Exception {
        byte[] jpeg = Files.readAllBytes(new File(args[0]).toPath());
        File base = Files.createTempDirectory("dsh-media-test").toFile();

        sniffCases(jpeg);
        paramsCases();
        ladderAndCacheCases(jpeg, base);
        cacheLruCases(base);
        errorCases(jpeg, base);

        System.out.println(failures == 0 ? "MediaServiceTest ALL PASS (" + checks + " checks)" : "MediaServiceTest FAILED (" + failures + " of " + checks + ")");
        if (failures > 0) System.exit(1);
    }

    private static void sniffCases(byte[] jpeg) {
        MediaSniff.Info s = MediaSniff.probe(jpeg);
        check("fixture is JPEG", s != null && "jpeg".equals(s.format));
        eq("fixture width", 1240, s.width);
        eq("fixture height", 2772, s.height);
        check("fixture has no alpha", !s.hasAlpha);
        check("fixture not animated", !s.animated);
        eq("fixture orientation none", 0, s.orientation);
        eq("oriented width same", 1240, s.orientedWidth());
        eq("oriented height same", 2772, s.orientedHeight());
        MediaSniff.Info bad = MediaSniff.probe("not an image".getBytes());
        check("garbage is not recognized", bad == null);
    }

    private static void paramsCases() throws Exception {
        MediaParams p = params(2000, 786432, "jpeg", 90, 0, 0);
        MediaSniff.Info s = new MediaSniff.Info("jpeg", 1240, 2772, false, false, "uchar", 0);
        int[] t = p.targetSize(s);
        eq("1240x2772 + maxEdge 2000 -> 895x2000 w", 895, t[0]);
        eq("1240x2772 + maxEdge 2000 -> 895x2000 h", 2000, t[1]);
        int[] box = params(0, 0, "jpeg", 90, 600, 600).targetSize(s);
        eq("fit inside 600x600 -> w", 268, box[0]);
        eq("fit inside 600x600 -> h", 600, box[1]);
        int[] noEnlarge = params(0, 0, "jpeg", 90, 5000, 5000).targetSize(s);
        eq("no enlargement w", 1240, noEnlarge[0]);
        eq("no enlargement h", 2772, noEnlarge[1]);
        MediaSniff.Info rotated = new MediaSniff.Info("jpeg", 2772, 1200, false, false, "uchar", 6);
        eq("orientation 6 swaps oriented width", 1200, rotated.orientedWidth());
        eq("orientation 6 swaps oriented height", 2772, rotated.orientedHeight());
        eq("effective format keeps jpeg", "jpeg", p.effectiveFormat(s));
        eq("effective format gif -> png", "png", params(0, 0, null, 90, 0, 0).effectiveFormat(new MediaSniff.Info("gif", 10, 10, true, false, "uchar", 0)));

        int[] l = MediaParams.qualityLadder(90);
        eq("ladder 90 length", 5, l.length);
        eq("ladder 90 first", 90, l[0]);
        eq("ladder 90 last", 50, l[4]);
        int[] l2 = MediaParams.qualityLadder(75);
        eq("ladder 75 length", 3, l2.length);
        eq("ladder 75 last", 55, l2[2]);
        int[] l3 = MediaParams.qualityLadder(45);
        eq("ladder below floor clamps to 50", 50, l3[0]);

        boolean invalid = false;
        try { params(0, 0, "gif", 90, 0, 0); } catch (MediaError e) { invalid = e.status == 415 && "UNSUPPORTED_FORMAT".equals(e.code); }
        check("target gif -> 415 UNSUPPORTED_FORMAT", invalid);
        invalid = false;
        try {
            Map<String, String> h = new LinkedHashMap<String, String>();
            h.put("x-dsh-media-max-edge", "0");
            MediaParams.fromHeaders(new BridgeRequest("POST", "/media/transform", h, null));
        } catch (MediaError e) { invalid = e.status == 400 && "INVALID".equals(e.code); }
        check("max-edge 0 -> 400 INVALID", invalid);
        invalid = false;
        try {
            Map<String, String> h = new LinkedHashMap<String, String>();
            h.put("x-dsh-media-quality", "101");
            MediaParams.fromHeaders(new BridgeRequest("POST", "/media/transform", h, null));
        } catch (MediaError e) { invalid = e.status == 400 && "INVALID".equals(e.code); }
        check("quality 101 -> 400 INVALID", invalid);
    }

    private static void ladderAndCacheCases(byte[] jpeg, File base) throws Exception {
        MediaCache cache = new MediaCache(new File(base, "cache1"), 64 * 1024 * 1024);
        FakeEngine engine = new FakeEngine();
        MediaService service = new MediaService(engine, cache);
        MediaService.InfoResult info = service.info(jpeg, false);
        eq("info width", 1240, info.info.width);
        eq("info bytes", jpeg.length, info.bytes);
        eq("info(false) does not decode", 0, engine.decodes);
        service.info(jpeg, true);
        eq("info(true) decodes once", 1, engine.decodes);

        MediaParams p = params(2000, 786432, "jpeg", 90, 0, 0);
        MediaService.TransformResult first = service.transform(jpeg, p);
        engine.qualities.clear();
        eq("transform width", 895, first.width);
        eq("transform height", 2000, first.height);
        check("transform jpeg format", "jpeg".equals(first.format));
        check("first call cache miss", !first.cacheHit);
        eq("fits at q90 -> one encode", 1, engine.encodes);
        check("bytes within fake budget", first.bytes.length <= 786432);

        int before = engine.encodes;
        MediaService.TransformResult second = service.transform(jpeg, p);
        check("second call cache hit", second.cacheHit);
        eq("cache hit does not encode", before, engine.encodes);
        check("cache hit returns same bytes", java.util.Arrays.equals(first.bytes, second.bytes));
        eq("cache hit reports dims", 895, second.width);
        long cacheFiles = countFiles(cache.dir());
        check("cache files written (bin+meta)", cacheFiles >= 2);

        // 阶梯：maxBytes 120000 → q90/q80/q70 超，q60 命中，共 4 次编码，顺序 90/80/70/60
        FakeEngine e2 = new FakeEngine();
        MediaService s2 = new MediaService(e2, new MediaCache(new File(base, "cache2"), 64 * 1024 * 1024));
        MediaService.TransformResult ladder = s2.transform(jpeg, params(2000, 120000, "jpeg", 90, 0, 0));
        eq("ladder used 4 encodes", 4, e2.encodes);
        eq("ladder q0", 90, e2.qualities.get(0));
        eq("ladder q1", 80, e2.qualities.get(1));
        eq("ladder q2", 70, e2.qualities.get(2));
        eq("ladder q3", 60, e2.qualities.get(3));
        check("ladder result within budget", ladder.bytes.length <= 120000);

        // 自定义起点 95：95/85/75/65/55
        FakeEngine e3 = new FakeEngine();
        MediaService s3 = new MediaService(e3, null);
        try { s3.transform(jpeg, params(2000, 100000, "jpeg", 95, 0, 0)); } catch (MediaError ignored) { }
        check("custom start ladder 5 tries", e3.encodes == 5);
        eq("custom start first", 95, e3.qualities.get(0));
        eq("custom start last", 55, e3.qualities.get(4));

        // PNG 忽略质量：只编一次，不空耗 5 次
        FakeEngine e4 = new FakeEngine();
        MediaService s4 = new MediaService(e4, null);
        try {
            s4.transform(jpeg, params(2000, 10, "png", 90, 0, 0));
        } catch (MediaError expected) {
            eq("png over budget -> BUDGET_UNREACHABLE", "BUDGET_UNREACHABLE", expected.code);
        }
        eq("png does one encode only", 1, e4.encodes);

        check("cache key changes with params", !MediaService.cacheKey(jpeg, p, 895, 2000, "jpeg")
                .equals(MediaService.cacheKey(jpeg, params(2000, 700000, "jpeg", 90, 0, 0), 895, 2000, "jpeg")));
        eq("cache key stable", MediaService.cacheKey(jpeg, p, 895, 2000, "jpeg"), MediaService.cacheKey(jpeg, p, 895, 2000, "jpeg"));
        check("cache key is sha256 hex", MediaService.cacheKey(jpeg, p, 895, 2000, "jpeg").matches("[0-9a-f]{64}"));
    }

    private static void cacheLruCases(File base) throws Exception {
        MediaCache cache = new MediaCache(new File(base, "lru"), 100);
        check("put A", cache.put("a", new byte[60], "{\"format\":\"jpeg\"}"));
        Thread.sleep(30);
        check("put B", cache.put("b", new byte[60], "{\"format\":\"jpeg\"}"));
        check("A evicted, B kept", cache.getBytes("a") == null && cache.getBytes("b") != null);
        check("total within budget", cache.totalBytes() <= 100);

        // 命中 touch：先取 A（旧），再放 C → 应淘汰 B
        MediaCache c2 = new MediaCache(new File(base, "lru2"), 130);
        c2.put("a", new byte[60], "m");
        Thread.sleep(30);
        c2.put("b", new byte[60], "m");
        Thread.sleep(30);
        Thread.sleep(30);
        c2.getBytes("a"); // touch a → 现在 b 更旧
        Thread.sleep(30);
        c2.put("c", new byte[60], "m");
        check("LRU keeps recently used A", c2.getBytes("a") != null);
        check("LRU evicts B", c2.getBytes("b") == null);
        check("LRU keeps new C", c2.getBytes("c") != null);
        check("oversize entry not cached", !new MediaCache(new File(base, "lru3"), 10).put("big", new byte[11], "m"));
        check("meta follows bin", new MediaCache(new File(base, "lru4"), 50).getMeta("none") == null);
    }

    private static void errorCases(byte[] jpeg, File base) throws Exception {
        FakeEngine engine = new FakeEngine();
        MediaService service = new MediaService(engine, new MediaCache(new File(base, "err"), 1024 * 1024));
        boolean ok = false;
        try {
            service.transform("hello world".getBytes(), params(2000, 0, "jpeg", 90, 0, 0));
        } catch (MediaError e) { ok = e.status == 415 && "UNSUPPORTED_FORMAT".equals(e.code); }
        check("garbage input -> 415 UNSUPPORTED_FORMAT", ok);

        ok = false;
        try {
            service.info("hello world".getBytes(), false);
        } catch (MediaError e) { ok = e.status == 415; }
        check("garbage info -> 415", ok);

        engine.corrupt = true;
        ok = false;
        try {
            service.transform(jpeg, params(2000, 0, "jpeg", 90, 0, 0));
        } catch (MediaError e) { ok = e.status == 422 && "DECODE_FAILED".equals(e.code); }
        check("decoder failure -> 422 DECODE_FAILED", ok);
        engine.corrupt = false;

        ok = false;
        try {
            service.transform(jpeg, params(2000, 1, "jpeg", 90, 0, 0));
        } catch (MediaError e) {
            ok = e.status == 200 && "BUDGET_UNREACHABLE".equals(e.code);
        }
        check("tiny budget -> business BUDGET_UNREACHABLE (200 ok:false)", ok);
        check("budget failure bounded to 5 encode attempts", engine.encodes == 5);
    }

    private static MediaParams params(int maxEdge, long maxBytes, String format, int quality, int width, int height)
            throws MediaError {
        Map<String, String> h = new LinkedHashMap<String, String>();
        if (maxEdge > 0) h.put("x-dsh-media-max-edge", String.valueOf(maxEdge));
        if (maxBytes > 0) h.put("x-dsh-media-max-bytes", String.valueOf(maxBytes));
        if (format != null) h.put("x-dsh-media-target-format", format);
        if (quality != 90) h.put("x-dsh-media-quality", String.valueOf(quality));
        if (width > 0) h.put("x-dsh-media-width", String.valueOf(width));
        if (height > 0) h.put("x-dsh-media-height", String.valueOf(height));
        return MediaParams.fromHeaders(new BridgeRequest("POST", "/media/transform", h, null));
    }

    private static long countFiles(File dir) {
        File[] files = dir.listFiles();
        return files == null ? 0 : files.length;
    }

    private static void check(String name, boolean ok) {
        checks++;
        if (ok) System.out.println("ok   " + name);
        else {
            failures++;
            System.out.println("FAIL " + name);
        }
    }

    private static void eq(String name, Object expected, Object actual) {
        boolean ok = expected == null ? actual == null : expected.equals(actual);
        check(name + (ok ? "" : " (expected " + expected + ", got " + actual + ")"), ok);
    }
}

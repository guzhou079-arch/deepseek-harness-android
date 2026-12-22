package com.deepseek.harness.tests;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.platform.ChangelogRoute;
import com.deepseek.harness.platform.NotifyRoute;
import com.deepseek.harness.platform.NotifyStore;
import com.deepseek.harness.platform.SettingKeyPolicy;
import com.deepseek.harness.platform.ShareStore;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 旧壳→新壳接口迁移的纯逻辑回归：/changelog 读取与版本解析、/setting key 白名单、
 * 分享批次过期清理、/notify 的 open 参数透传。不依赖 android.jar。
 */
public final class ContractMigrationTest {

    private static int checks = 0;
    private static int failed = 0;

    private static void check(boolean ok, String what) {
        checks++;
        if (!ok) {
            failed++;
            System.out.println("FAIL " + what);
        }
    }

    private static void eq(Object a, Object b, String what) {
        check(a == null ? b == null : a.equals(b), what + " expected=" + b + " actual=" + a);
    }

    private static final Charset UTF8 = Charset.forName("UTF-8");

    private static Map<String, String> headers() {
        Map<String, String> h = new LinkedHashMap<String, String>();
        h.put("host", "127.0.0.1:3081");
        return h;
    }

    private static BridgeRequest req(String method, String target, String jsonBody) {
        return new BridgeRequest(method, target, headers(),
                jsonBody == null ? null : jsonBody.getBytes(UTF8));
    }

    private static Map<String, Object> json(BridgeResponse response) {
        return MiniJson.parseObject(new String(response.body, UTF8));
    }

    private static void write(File file, String text) throws Exception {
        File dir = file.getParentFile();
        if (dir != null && !dir.isDirectory() && !dir.mkdirs()) throw new Exception("mkdir failed: " + dir);
        FileOutputStream out = new FileOutputStream(file);
        try {
            out.write(text.getBytes(UTF8));
        } finally {
            out.close();
        }
    }

    private static void deleteTree(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (int i = 0; i < kids.length; i++) deleteTree(kids[i]);
        f.delete();
    }

    public static void main(String[] args) throws Exception {
        changelog();
        settingWhitelist();
        shareCleanup();
        notifyOpenForwarding();
        System.out.println("ContractMigrationTest: " + checks + " checks, " + (failed == 0 ? "ALL PASS" : failed + " FAILED"));
        if (failed != 0) System.exit(1);
    }

    // ---- /changelog ----

    private static void changelog() throws Exception {
        File dir = new File(System.getProperty("java.io.tmpdir"), "dsh-changelog-test-" + System.nanoTime());
        check(dir.mkdirs(), "changelog temp dir");
        try {
            File missing = new File(dir, "missing/CHANGELOG.md");
            File active = new File(dir, "gen/dshroot/CHANGELOG.md");
            write(active, "# 更新日志\n## v1.2 测试版 —— 测试标题\n- 第一条\n## v1.1 旧版\n- 旧条目\n");
            File fallback = new File(dir, "dshhome/CHANGELOG.md");
            write(fallback, "## v0.1 兜底\n");
            ChangelogRoute route = new ChangelogRoute(missing, active, fallback);
            Map<String, Object> body = json(route.handle(req("GET", "/changelog", null)));
            eq(Boolean.TRUE, body.get("ok"), "changelog ok");
            eq("v1.2", body.get("version"), "changelog version from first heading");
            eq(active.getAbsolutePath(), body.get("path"), "changelog prefers first existing candidate");
            check(String.valueOf(body.get("text")).contains("## v1.2 测试版 —— 测试标题"),
                    "changelog text contains heading");

            Map<String, Object> badMethod = json(route.handle(req("POST", "/changelog", null)));
            eq("METHOD_NOT_ALLOWED", badMethod.get("code"), "changelog POST rejected");
            Map<String, Object> wrongPath = json(route.handle(req("GET", "/changelog/extra", null)));
            eq("NOT_FOUND", wrongPath.get("code"), "changelog unknown subpath");

            ChangelogRoute none = new ChangelogRoute(missing);
            Map<String, Object> absent = json(none.handle(req("GET", "/changelog", null)));
            eq(Boolean.FALSE, absent.get("ok"), "changelog missing is legacy failure");
            check(String.valueOf(absent.get("error")).contains("找不到 CHANGELOG.md"),
                    "changelog missing message");

            File big = new File(dir, "big/CHANGELOG.md");
            StringBuilder text = new StringBuilder("## v9.9 大文件 —— 限制\n");
            for (int i = 0; i < 3100; i++) text.append("line-").append(i).append('\n');
            write(big, text.toString());
            Map<String, Object> bigBody = json(new ChangelogRoute(big).handle(req("GET", "/changelog", null)));
            String read = String.valueOf(bigBody.get("text"));
            int newlines = 0;
            for (int i = 0; i < read.length(); i++) if (read.charAt(i) == '\n') newlines++;
            eq(Integer.valueOf(3000), Integer.valueOf(newlines), "changelog capped at 3000 lines");
            eq("v9.9", bigBody.get("version"), "changelog parses version from big file");
        } finally {
            deleteTree(dir);
        }
    }

    // ---- /setting 白名单 ----

    private static void settingWhitelist() {
        String[] expected = {
                "screen_brightness", "screen_brightness_mode", "screen_off_timeout",
                "accelerometer_rotation", "font_scale", "sound_effects_enabled",
                "haptic_feedback_enabled", "notification_light_pulse", "ringtone"
        };
        for (int i = 0; i < expected.length; i++) {
            check(SettingKeyPolicy.isGeneralKey(expected[i]), "setting whitelist allows " + expected[i]);
        }
        check(!SettingKeyPolicy.isGeneralKey("android_id"), "setting whitelist rejects android_id");
        check(!SettingKeyPolicy.isGeneralKey("screen_brightness_foo"), "setting whitelist rejects unknown key");
        check(!SettingKeyPolicy.isGeneralKey(null), "setting whitelist rejects null");
        check(!SettingKeyPolicy.isGeneralKey("volume_music"), "volume key not in system whitelist");
        check(SettingKeyPolicy.isVolumeKey("volume_music"), "volume whitelist allows music");
        check(SettingKeyPolicy.isVolumeKey("volume_voice_call"), "volume whitelist allows voice call");
        check(!SettingKeyPolicy.isVolumeKey("volume_evil"), "volume whitelist rejects unknown stream");
        check(SettingKeyPolicy.allowedLabel().contains("screen_brightness"), "whitelist label for errors");
    }

    // ---- 分享过期清理 ----

    private static void shareCleanup() throws Exception {
        File root = new File(System.getProperty("java.io.tmpdir"), "dsh-share-cleanup-test-" + System.nanoTime());
        check(root.mkdirs(), "share cleanup temp dir");
        try {
            long now = 1_800_000_000_000L;
            long maxAge = 7L * 24L * 3600L * 1000L;
            String staleId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
            String freshId = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
            String uncommittedId = "cccccccc-cccc-cccc-cccc-cccccccccccc";
            ShareStore store = new ShareStore(root);
            store.batchDir(staleId).mkdirs();
            Map<String, Object> stale = new LinkedHashMap<String, Object>();
            stale.put("id", staleId);
            stale.put("createdAt", Long.valueOf(now - maxAge - 1000L));
            store.writeManifest(staleId, stale);
            write(new File(store.batchDir(staleId), "file-0"), "old");

            store.batchDir(freshId).mkdirs();
            Map<String, Object> fresh = new LinkedHashMap<String, Object>();
            fresh.put("id", freshId);
            fresh.put("createdAt", Long.valueOf(now));
            store.writeManifest(freshId, fresh);

            store.batchDir(uncommittedId).mkdirs();
            write(new File(store.batchDir(uncommittedId), "file-0"), "partial");

            int removed = store.cleanup(maxAge, now);
            eq(Integer.valueOf(2), Integer.valueOf(removed), "cleanup removes stale + uncommitted");
            check(!store.batchDir(staleId).exists(), "stale batch directory removed");
            check(!store.batchDir(uncommittedId).exists(), "uncommitted batch directory removed");
            check(store.batchDir(freshId).isDirectory(), "fresh batch kept");
            eq(Long.valueOf(now), store.readManifest(freshId).get("createdAt"), "fresh manifest intact");
            eq(Integer.valueOf(1), Integer.valueOf(store.pending().size()), "one pending batch remains");
        } finally {
            deleteTree(root);
        }
    }

    // ---- /notify open 透传 ----

    private static void notifyOpenForwarding() {
        final List<String> opens = new ArrayList<String>();
        NotifyRoute route = new NotifyRoute(new NotifyStore(), new NotifyRoute.Sender() {
            public boolean canSend() { return true; }
            public String unavailableMessage() { return "通知权限未授予"; }
            public boolean send(String title, String text, String open) {
                opens.add(title + "|" + text + "|" + open);
                return true;
            }
        });
        json(route.handle(req("POST", "/notify", "{\"title\":\"T\",\"text\":\"B\",\"open\":\"app\"}")));
        json(route.handle(req("POST", "/notify", "{\"title\":\"T2\",\"text\":\"B2\"}")));
        eq(Integer.valueOf(2), Integer.valueOf(opens.size()), "notify sender called twice");
        eq("T|B|app", opens.get(0), "open=app forwarded to sender");
        eq("T2|B2|", opens.get(1), "missing open forwarded as empty");
    }
}

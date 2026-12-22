package com.deepseek.harness.tests;

import com.deepseek.harness.app.LegacyAliasPolicy;
import com.deepseek.harness.app.StatusView;
import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.bridge.SystemBridge;
import com.deepseek.harness.platform.NotifyIntentTag;
import com.deepseek.harness.platform.RestrictedPathPolicy;
import com.deepseek.harness.platform.ShellExecutor;
import com.deepseek.harness.platform.ShellOps;
import com.deepseek.harness.platform.ShellRoute;
import com.deepseek.harness.platform.VscreenCoreSpec;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/**
 * t060 审计修复的纯逻辑回归 + 静态收口断言：
 *  - R-01/02/03：VscreenCoreSpec 指纹/jar 哈希/8998 ping 判定，随包 asset dex 含加固标记；
 *  - R-05/06/07/08/09/10/12 + 旧壳→新壳路径适配：源码/Manifest 断言；
 *  - R-10：/shell 只收 POST；写路由的 POST 约束静态检查。
 * 不依赖 android.jar；repo root 由 run-platform-tests.sh 作为 argv[0] 传入。
 */
public final class ShellHardeningTest {

    private static int checks = 0;
    private static int failed = 0;
    private static final Charset UTF8 = Charset.forName("UTF-8");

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

    private static Map<String, Object> json(byte[] bytes) {
        return MiniJson.parseObject(new String(bytes, UTF8));
    }

    private static Map<String, String> headers() {
        Map<String, String> h = new LinkedHashMap<String, String>();
        h.put("host", "127.0.0.1:3081");
        return h;
    }

    public static void main(String[] args) throws Exception {
        File root = new File(args.length > 0 ? args[0] : "/sdcard/DeepSeekHarness/projects/dsh-android");
        statusView();
        legacyAlias();
        notifyTag();
        shellOps();
        shellPostOnly();
        restrictedPathPolicy();
        vscreenSpec(root);
        staticAudit(root);
        System.out.println("ShellHardeningTest: " + checks + " checks, " + (failed == 0 ? "ALL PASS" : failed + " FAILED"));
        if (failed != 0) System.exit(1);
    }

    // ---- R-06 /status 公开面收窄 ----

    private static void statusView() {
        String pub = StatusView.body(false, 3080, true, "com.secret.app", 42, 34, 123L);
        Map<String, Object> p = MiniJson.parseObject(pub);
        eq(Boolean.TRUE, p.get("ok"), "public status ok");
        eq(Boolean.TRUE, p.get("bridge"), "public status bridge");
        eq(Long.valueOf(3080), p.get("enginePort"), "public status enginePort");
        eq(Long.valueOf(3081), p.get("bridgePort"), "public status bridgePort");
        eq(Long.valueOf(3181), p.get("aliasPort"), "public status aliasPort");
        eq(Long.valueOf(8999), p.get("vscreenPort"), "public status vscreenPort");
        check(!p.containsKey("running"), "public status hides running");
        check(!p.containsKey("package"), "public status hides foreground package");
        check(!p.containsKey("nodeCount"), "public status hides nodeCount");
        check(!p.containsKey("canScreenshot"), "public status hides canScreenshot");
        check(!p.containsKey("apiLevel"), "public status hides apiLevel");

        Map<String, Object> auth = MiniJson.parseObject(
                StatusView.body(true, 3080, true, "com.secret.app", 42, 34, 123L));
        eq(Boolean.TRUE, auth.get("running"), "private status running");
        eq("com.secret.app", auth.get("package"), "private status package");
        eq(Long.valueOf(42), auth.get("nodeCount"), "private status nodeCount");
        eq(Boolean.TRUE, auth.get("canScreenshot"), "private status canScreenshot");
        eq(Long.valueOf(34), auth.get("apiLevel"), "private status apiLevel");
    }

    // ---- R-09 3181 别名路由收窄 ----

    private static void legacyAlias() {
        String[] kept = {"/status", "/dump", "/dump-display", "/tap", "/gesture", "/screenshot",
                "/selfbuild-ping", "/notifications", "/notifications-wait", "/notifications-clear",
                "/notifications-status", "/notify", "/nfc-arm", "/nfc-last", "/clipboard", "/open-file"};
        for (int i = 0; i < kept.length; i++) {
            check(LegacyAliasPolicy.accepts(kept[i]), "alias keeps " + kept[i]);
        }
        String[] dropped = {"/shell", "/schedule", "/setting", "/overlay", "/voice", "/tts",
                "/share", "/usage", "/media", "/lock", "/pty", "/changelog", "/open", "/vscreen"};
        for (int i = 0; i < dropped.length; i++) {
            check(!LegacyAliasPolicy.accepts(dropped[i]), "alias drops " + dropped[i]);
        }
        List<SystemBridge.Registration> all = new ArrayList<SystemBridge.Registration>();
        all.add(reg("/shell"));
        all.add(reg("/schedule"));
        all.add(reg("/status"));
        all.add(reg("/notifications"));
        all.add(reg("/clipboard"));
        all.add(reg("/open-file"));
        List<SystemBridge.Registration> filtered = LegacyAliasPolicy.filter(all);
        eq(Integer.valueOf(4), Integer.valueOf(filtered.size()), "alias filter keeps only legacy prefixes");
        List<String> prefixes = new ArrayList<String>();
        for (int i = 0; i < filtered.size(); i++) prefixes.add(filtered.get(i).prefix());
        check(prefixes.contains("/status") && prefixes.contains("/notifications")
                && prefixes.contains("/clipboard") && prefixes.contains("/open-file"), "alias filter content");
        check(!prefixes.contains("/shell") && !prefixes.contains("/schedule"), "alias filter excludes full routes");
    }

    private static SystemBridge.Registration reg(String prefix) {
        return new SystemBridge.Registration(prefix, new SystemBridge.Route() {
            public BridgeResponse handle(BridgeRequest request) {
                return BridgeResponse.failure("NOOP", "noop");
            }
        }, 64 * 1024, false);
    }

    // ---- R-07 通知 Intent 来源标记 ----

    private static void notifyTag() {
        String token = "0123456789abcdef0123456789abcdef";
        String tag = NotifyIntentTag.derive(token);
        eq(64, tag.length(), "notify tag is sha256 hex");
        check(NotifyIntentTag.matches(tag, tag), "notify tag matches");
        check(!NotifyIntentTag.matches(tag, NotifyIntentTag.derive("another-token-123456")),
                "notify tag differs by token");
        check(!NotifyIntentTag.matches(tag, null), "null tag rejected");
        check(!NotifyIntentTag.matches("", ""), "empty tag rejected");
        check(!NotifyIntentTag.matches(tag, tag.substring(0, 32)), "truncated tag rejected");
        eq("", NotifyIntentTag.derive(""), "missing local token yields empty tag");
    }

    // ---- R-08 操作条覆盖 ----

    private static void shellOps() {
        eq("点按 (10, 20)", ShellOps.label("input tap 10 20"), "tap label");
        eq("点按 (33, 44)", ShellOps.label("sh -c 'input tap 33 44'"), "sh -c wrapped tap");
        eq("点按 (5, 6)", ShellOps.label("echo x; input touchscreen tap 5 6"), "compound touchscreen tap");
        eq("滑动", ShellOps.label("echo x && input swipe 1 2 3 4"), "compound swipe");
        eq("输入文字", ShellOps.label("sh -c \"input text hello\""), "quoted input text");
        eq("返回上一屏", ShellOps.label("input keyevent 4"), "keyevent back");
        eq("回到桌面", ShellOps.label("input keyevent KEYCODE_HOME"), "keyevent home");
        eq("按键", ShellOps.label("input keyevent 26"), "keyevent other");
        eq("打开应用", ShellOps.label("am start -n com.example/.Main"), "am start");
        eq("打开应用", ShellOps.label("sh -c 'am start-activity -n com.example/.Main'"), "am start-activity");
        eq("打开应用", ShellOps.label("/system/bin/am start -n com.example/.Main"), "system am start");
        eq("打开应用", ShellOps.label("cmd activity start-activity -n com.example/.Main"), "cmd activity");
        eq("打开应用", ShellOps.label("monkey -p com.example 1"), "monkey");
        eq("操作屏幕", ShellOps.label("sendevent /dev/input/event0 1 1 1"), "sendevent");
        eq("操作屏幕", ShellOps.label("uiautomator dump /sdcard/ui.xml"), "uiautomator");
        eq(null, ShellOps.label("id"), "non-screen command ignored");
        eq(null, ShellOps.label(null), "null command ignored");
    }

    // ---- R-10 /shell 只收 POST ----

    private static void shellPostOnly() {
        ShellExecutor executor = new ShellExecutor() {
            public ShellExecutor.Outcome run(String command, int timeoutMs) {
                return new ShellExecutor.Outcome(true, 0, "done", "", false, null);
            }
        };
        ShellRoute route = new ShellRoute(executor, null);
        BridgeResponse get = route.handle(new BridgeRequest("GET", "/shell?command=id", headers(), null));
        eq(Integer.valueOf(405), Integer.valueOf(get.status), "GET /shell -> 405");
        Map<String, Object> body = json(get.body);
        eq("METHOD_NOT_ALLOWED", body.get("code"), "GET /shell error code");
        BridgeResponse post = route.handle(new BridgeRequest("POST", "/shell", headers(),
                "{\"command\":\"id\"}".getBytes(UTF8)));
        eq(Integer.valueOf(200), Integer.valueOf(post.status), "POST /shell -> 200");
        eq(Boolean.TRUE, json(post.body).get("ok"), "POST /shell ok");
    }

    // ---- R-12 音频/STT 路径白名单 ----

    private static void restrictedPathPolicy() throws Exception {
        File base = File.createTempFile("dsh-route-policy-", "");
        if (!base.delete() || !base.mkdirs()) throw new IllegalStateException("temp dir failed");
        try {
            File allowed = new File(base, "allowed");
            File denied = new File(base, "denied");
            if (!allowed.mkdirs() || !denied.mkdirs()) throw new IllegalStateException("sub dir failed");
            File okFile = new File(allowed, "audio.wav");
            File badFile = new File(denied, "secret.wav");
            java.io.FileOutputStream out = new java.io.FileOutputStream(okFile);
            out.write(1); out.close();
            out = new java.io.FileOutputStream(badFile);
            out.write(1); out.close();
            RestrictedPathPolicy policy = new RestrictedPathPolicy(allowed);
            check(policy.check(okFile.getAbsolutePath()) != null, "R-12 allowed dir passes");
            check(policy.check(badFile.getAbsolutePath()) == null, "R-12 denied dir rejected");
            check(policy.check(new File(allowed, "../denied/secret.wav").getAbsolutePath()) == null,
                    "R-12 .. traversal rejected");
            check(policy.check(null) == null, "R-12 null rejected");
        } finally {
            deleteTree(base);
        }
    }

    private static void deleteTree(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (int i = 0; i < kids.length; i++) deleteTree(kids[i]);
        f.delete();
    }

    // ---- R-01/02/03 VscreenCoreSpec / 随包 jar ----

    private static void vscreenSpec(File root) throws Exception {
        eq("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
                VscreenCoreSpec.sha256Hex("abc".getBytes(UTF8)), "sha256 vector");
        String goodPing = "{\"ok\":true,\"server\":true,\"build\":\"" + VscreenCoreSpec.EXPECTED_BUILD + "\"}";
        check(VscreenCoreSpec.isExpectedPing(goodPing), "expected ping accepted");
        check(!VscreenCoreSpec.isExpectedPing("{\"ok\":true,\"server\":true,\"build\":\"vs-audit-20261009-origin\"}"),
                "old build ping rejected");
        check(!VscreenCoreSpec.isExpectedPing("{\"ok\":false,\"error\":\"unauthorized\"}"), "401 body rejected");
        check(!VscreenCoreSpec.isExpectedPing("{\"ok\":true}"), "ping without build rejected");
        eq("vs-audit-20261009-origin",
                VscreenCoreSpec.pingBuild("{\"ok\":true,\"build\":\"vs-audit-20261009-origin\"}"),
                "ping build extracted");

        File jar = new File(root, "shell-v2/assets/vscreen_shizuku.jar");
        check(jar.isFile(), "asset vscreen_shizuku.jar exists");
        if (!jar.isFile()) return;
        byte[] jarBytes = readAll(new FileInputStream(jar));
        check(VscreenCoreSpec.matchesJar(jarBytes), "asset jar matches VscreenCoreSpec sha256");
        ZipFile zip = new ZipFile(jar);
        try {
            ZipEntry dex = zip.getEntry("classes.dex");
            check(dex != null, "asset jar contains classes.dex");
            if (dex != null) {
                byte[] dexBytes = readAll(zip.getInputStream(dex));
                check(contains(dexBytes, "LocalBridgeAuth"), "asset dex has LocalBridgeAuth");
                check(contains(dexBytes, "X-DSH-Token"), "asset dex has X-DSH-Token");
                check(contains(dexBytes, VscreenCoreSpec.EXPECTED_BUILD), "asset dex has expected build");
                check(!contains(dexBytes, "vs-audit-20261009-origin"), "asset dex is not pre-token build");
            }
        } finally {
            zip.close();
        }
    }

    // ---- 源码 / Manifest 收口断言 ----

    private static void staticAudit(File root) throws Exception {
        File shell = new File(root, "shell-v2");
        String manifest = read(new File(shell, "AndroidManifest.xml"));
        int wake = manifest.indexOf("android:name=\".schedule.WakeReceiver\"");
        check(wake > 0, "WakeReceiver declared in manifest");
        if (wake > 0) {
            int end = manifest.indexOf("</receiver>", wake);
            String block = manifest.substring(wake, end < 0 ? manifest.length() : end);
            check(block.contains("android:exported=\"false\""), "R-05 WakeReceiver exported=false");
            check(block.contains("android.intent.action.BOOT_COMPLETED"), "R-05 BOOT_COMPLETED retained");
            check(!block.contains("WAKE_TASK"), "R-05 WAKE_TASK removed from exported filter");
        }
        String activity = read(new File(shell, "src/com/deepseek/harness/web/ShellActivity.java"));
        check(activity.contains("NotifyIntentTag.matches("), "R-07 ShellActivity checks notification tag");
        check(activity.contains("NotifyIntentTag.EXTRA"), "R-07 ShellActivity reads tag extra");
        check(activity.contains("ignored unauthenticated notification extras"), "R-07 external extras ignored");
        posBefore(activity, "if (!trusted)", "showNotificationContent(", "R-07 trusted check before card");
        String sender = read(new File(shell, "src/com/deepseek/harness/platform/AndroidNotifySender.java"));
        check(sender.contains("NotifyIntentTag.EXTRA"), "R-07 sender writes tag extra");
        check(sender.contains("NotifyIntentTag.derive(LocalToken.get(app))"), "R-07 sender derives tag from local token");

        String life = read(new File(shell, "src/com/deepseek/harness/platform/LifeDb.java"));
        check(life.contains("PayloadLayout.resolveRuntimeRoot(app.getFilesDir(), EngineEnvironment.payloadDir(app))"),
                "R-04 LifeDb resolves active generation");
        check(life.contains("EngineEnvironment.dshHome(app)"), "R-04 life.js from shared DSH_HOME");
        check(!life.contains("File payload = EngineEnvironment.payloadDir(app);"), "R-04 old payload root removed");

        String configEditor = read(new File(shell, "src/com/deepseek/harness/web/ConfigEditorActivity.java"));
        check(configEditor.contains("PayloadLayout.resolveRuntimeRoot(getFilesDir(), new File(getFilesDir(), \"payload\"))"),
                "config editor yaml check uses active generation");
        check(!configEditor.contains("\"payload/runtime/bin/node\""), "config editor old node path removed");

        String bridge = read(new File(shell, "src/com/deepseek/harness/app/BridgeHost.java"));
        check(bridge.contains("PtyRoute.forApp(app.getFilesDir())"), "R-11 BridgeHost uses lazy active-generation PtyRoute");
        check(bridge.contains("LegacyAliasPolicy.filter(routes)"), "R-09 alias filtered");
        check(bridge.contains("StatusView.body(authorized"), "R-06 status uses authorized view");
        check(!bridge.contains("EngineEnvironment.dshrootDir"), "old dshrootDir projection removed from BridgeHost");
        check(!bridge.contains("vscreen/vscreen_shizuku.jar"), "R-03 external jar path not used in BridgeHost");

        String core = read(new File(shell, "src/com/deepseek/harness/platform/VscreenCore.java"));
        check(core.contains("SupportAssets.ensureVscreenJar(app)"), "R-03 VscreenCore uses verified private jar");
        check(core.contains("VscreenCoreSpec.matchesJar(jarBytes)"), "R-03 VscreenCore verifies jar bytes before launch");
        check(core.contains("base64 -d"), "R-03 jar transported from private copy via base64");
        check(core.contains("VscreenCoreSpec.isExpectedPing"), "R-02 ping build checked via single spec");
        check(core.contains("kill -9"), "R-01 stale core process is terminated");
        check(core.contains("reconcileRunningCore"), "R-01 startup reconciles mismatched core");
        check(!core.contains("vscreen/vscreen_shizuku.jar"), "R-03 external jar never read as execution source");

        String assets = read(new File(shell, "src/com/deepseek/harness/app/SupportAssets.java"));
        check(assets.contains("VscreenCoreSpec.matchesJar(internal)"), "R-03 asset/private jar hash checked");
        check(!assets.contains("return ext;"), "R-03 external mirror not returned as execution source");

        String env = read(new File(shell, "src/com/deepseek/harness/app/EngineEnvironment.java"));
        check(env.contains("PayloadLayout.resolveRuntimeRoot(app.getFilesDir(), payloadRoot)"),
                "EngineEnvironment uses shared active-generation resolver");
        check(!env.contains("activeGeneration == null ? payloadRoot : layout.genDir(activeGeneration)"),
                "EngineEnvironment old inline generation branch removed");

        String overlay = read(new File(shell, "src/com/deepseek/harness/platform/OverlayService.java"));
        check(overlay.contains("PayloadLayout.resolveRuntimeRoot(filesDir, new File(filesDir, \"payload\"))"),
                "OverlayService node lookup uses shared resolver");
        String voice = read(new File(shell, "src/com/deepseek/harness/platform/VoiceCapture.java"));
        check(voice.contains("EngineEnvironment.dshHome(context)"), "VoiceCapture uses EngineEnvironment DSH_HOME");
        check(!voice.contains("/data/user/0/com.deepseek.harness/files/payload/dshhome"),
                "VoiceCapture old hardcoded package path removed");

        String shellRoute = read(new File(shell, "src/com/deepseek/harness/platform/ShellRoute.java"));
        check(shellRoute.contains("\"POST\".equals(request.method)"), "R-10 /shell POST only");
        String schedule = read(new File(shell, "src/com/deepseek/harness/platform/ScheduleRoute.java"));
        check(schedule.contains("创建定时任务必须用 POST"), "R-10 /schedule create POST only");
        check(schedule.contains("取消定时任务必须用 POST"), "R-10 /schedule cancel POST only");
        String clipboard = read(new File(shell, "src/com/deepseek/harness/platform/ClipboardRoute.java"));
        check(clipboard.contains("写剪贴板必须用 POST"), "R-10 clipboard write POST only");
        String setting = read(new File(shell, "src/com/deepseek/harness/platform/SettingRoute.java"));
        check(setting.contains("修改设置必须用 POST"), "R-10 /setting POST only");

        String script = read(new File(root, "selfbuild/scripts/javac-vscreen-core.sh"));
        check(script.contains("VscreenCoreSpec.java"), "core build script reads single-source spec");
        check(script.contains("TZ=UTC jar cfM"), "core build jar is reproducible");
    }

    private static void posBefore(String text, String first, String second, String what) {
        int a = text.indexOf(first);
        int b = text.indexOf(second);
        check(a >= 0 && b >= 0 && a < b, what);
    }

    private static boolean contains(byte[] haystack, String needle) {
        byte[] n = needle.getBytes(UTF8);
        outer:
        for (int i = 0; i <= haystack.length - n.length; i++) {
            for (int j = 0; j < n.length; j++) {
                if (haystack[i + j] != n[j]) continue outer;
            }
            return true;
        }
        return false;
    }

    private static byte[] readAll(InputStream in) throws Exception {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toByteArray();
        } finally {
            try { in.close(); } catch (Throwable ignored) {}
        }
    }

    private static String read(File file) throws Exception {
        return new String(readAll(new FileInputStream(file)), UTF8);
    }
}

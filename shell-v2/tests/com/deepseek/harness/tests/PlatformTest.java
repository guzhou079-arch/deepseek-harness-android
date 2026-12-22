package com.deepseek.harness.tests;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.platform.DraftInputToken;
import com.deepseek.harness.platform.NfcRoute;
import com.deepseek.harness.platform.NfcState;
import com.deepseek.harness.platform.NotifyRoute;
import com.deepseek.harness.platform.NotifyStore;
import com.deepseek.harness.platform.ScheduleTime;
import com.deepseek.harness.platform.ScheduledStore;
import com.deepseek.harness.platform.ShareRoute;
import com.deepseek.harness.platform.ShareStore;
import com.deepseek.harness.platform.ShellExecutor;
import com.deepseek.harness.platform.ShellRoute;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * 平台桥纯逻辑回归（t070）：通知缓冲/路由、/shell 契约与操作条闸门、定时时间与登记表、
 * NFC 状态与路由、分享收件箱、dshinput 凭据轮换。不依赖 android.jar，proot JDK17 直接跑。
 */
public final class PlatformTest {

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
        try {
            return MiniJson.parseObject(new String(response.body, UTF8));
        } catch (RuntimeException bad) {
            System.out.println("response was not JSON: " + new String(response.body, UTF8));
            throw bad;
        }
    }

    public static void main(String[] args) throws Exception {
        draftInputToken();
        notifyStoreAndRoute();
        shellRoute();
        scheduleTime();
        scheduledStore();
        nfc();
        share();
        System.out.println("PlatformTest: " + checks + " checks, " + (failed == 0 ? "ALL PASS" : failed + " FAILED"));
        if (failed != 0) System.exit(1);
    }

    // ---- dshinput token ----

    private static void draftInputToken() {
        DraftInputToken token = new DraftInputToken();
        String first = token.current();
        check(first != null && first.length() == 64, "token length 64");
        check(token.admit(true, first), "admit trusted+current");
        check(!token.admit(false, first), "deny untrusted");
        check(!token.admit(true, "nope"), "deny wrong");
        String second = token.rotate();
        check(!second.equals(first), "rotate changes token");
        check(!token.admit(true, first), "old token rejected");
        check(token.bootstrapJs().contains(second), "bootstrap carries token");
        check(token.bootstrapJs().startsWith("window.__DSH_INPUT_TOKEN="), "bootstrap global");
    }

    // ---- notifications ----

    private static void notifyStoreAndRoute() {
        NotifyStore store = new NotifyStore();
        check(!store.isConnected(), "store starts disconnected");
        for (int i = 0; i < 55; i++) {
            store.record(1000L + i, "com.example." + (i % 2), "T" + i, "body" + i, "", "", "", "msg", false);
        }
        eq(Long.valueOf(55), store.currentSeq(), "seq monotonic");
        eq(Integer.valueOf(50), store.size(), "ring capped at 50");
        NotifyStore.Page all = store.pick(0L, 100, null, false);
        eq(Integer.valueOf(50), all.items.size(), "pick cap 50");
        eq(6L, all.items.get(0).seq, "oldest kept seq 6");
        eq(Long.valueOf(55), all.seq, "page seq current");
        NotifyStore.Page filtered = store.pick(50L, 10, "com.example.1", false);
        eq(Integer.valueOf(2), filtered.items.size(), "package filter + since");
        check(filtered.items.get(0).seq == 52 && filtered.items.get(1).seq == 54, "filtered seqs 52,54");
        Map<String, Object> item = filtered.items.get(0).toMap();
        eq("com.example.1", item.get("package"), "field package");
        eq("msg", item.get("category"), "field category");
        eq(Boolean.FALSE, item.get("ongoing"), "field ongoing");
        eq(Integer.valueOf(10), item.size(), "exactly 10 fields");

        NotifyStore.Page cleared = store.pick(0L, 50, null, true);
        eq(Integer.valueOf(50), cleared.items.size(), "clear returns read items");
        eq(Integer.valueOf(0), store.size(), "clear empties ring");
        eq(Long.valueOf(55), store.currentSeq(), "clear keeps seq");

        NotifyStore longStore = new NotifyStore();
        String longTitle = new String(new char[NotifyStore.MAX_TITLE + 100]).replace('\0', 't');
        String longText = new String(new char[NotifyStore.MAX_TEXT + 100]).replace('\0', 'x');
        longStore.record(1500L, "com.long", longTitle, longText, longText, longTitle, longTitle, "msg", false);
        NotifyStore.Entry capped = longStore.pick(0L, 5, "com.long", false).items.get(0);
        eq(Integer.valueOf(NotifyStore.MAX_TITLE), Integer.valueOf(capped.title.length()), "store caps title");
        eq(Integer.valueOf(NotifyStore.MAX_TEXT), Integer.valueOf(capped.text.length()), "store caps text");
        eq(Integer.valueOf(NotifyStore.MAX_TEXT), Integer.valueOf(capped.bigText.length()), "store caps bigText");
        eq(Integer.valueOf(NotifyStore.MAX_TITLE), Integer.valueOf(capped.ticker.length()), "store caps ticker");

        // waitFor: since 缺省 = 从现在起，后台 60ms 后新通知
        final NotifyStore waitStore = store;
        new Thread(new Runnable() {
            public void run() {
                try {
                    Thread.sleep(80);
                } catch (InterruptedException ignored) {
                }
                waitStore.record(2000L, "com.x", "new", "hi", "", "", "", "", false);
            }
        }).start();
        NotifyStore.Page waited = store.waitFor(false, 0L, 3000L, null);
        check(!waited.timedOut && waited.items.size() == 1 && "new".equals(waited.items.get(0).title), "waitFor wakes on new entry");
        NotifyStore.Page timeout = store.waitFor(true, store.currentSeq(), 120L, null);
        check(timeout.timedOut && timeout.items.isEmpty(), "waitFor timeout not error");

        // 路由层
        final AtomicBoolean canSend = new AtomicBoolean(true);
        final List<String> sent = new ArrayList<String>();
        NotifyRoute route = new NotifyRoute(store, new NotifyRoute.Sender() {
            public boolean canSend() { return canSend.get(); }
            public String unavailableMessage() { return "通知权限未授予"; }
            public boolean send(String title, String text, String open) { sent.add(title + "|" + text); return true; }
        });
        eq("PERMISSION_DENIED", json(route.handle(req("GET", "/notifications?since=0", null))).get("code"),
                "read without listener => PERMISSION_DENIED");
        Map<String, Object> status = json(route.handle(req("GET", "/notifications-status", null)));
        eq(Boolean.FALSE, status.get("enabled"), "status disabled");
        eq(Long.valueOf(50), status.get("max"), "status max 50");

        store.setConnected(true);
        eq(Boolean.TRUE, json(route.handle(req("GET", "/notifications-status", null))).get("enabled"), "status enabled after connect");

        Map<String, Object> send = json(route.handle(req("POST", "/notify", "{\"title\":\"Hi\",\"text\":\"there\"}")));
        eq(Boolean.TRUE, send.get("ok"), "notify ok");
        eq("Hi|there", sent.get(0), "notify delivered");
        Map<String, Object> skipped = json(route.handle(req("POST", "/notify", "{\"title\":\"\",\"text\":\"\"}")));
        eq(Boolean.TRUE, skipped.get("skipped"), "empty notify skipped");
        canSend.set(false);
        Map<String, Object> denied = json(route.handle(req("POST", "/notify", "{\"title\":\"a\"}")));
        check(String.valueOf(denied.get("error")).contains("权限"), "notify without permission uses legacy error shape");
        check(!denied.containsKey("code"), "notify keeps legacy shape (no code field)");
        canSend.set(true);

        store.record(3000L, "pkg", "alpha", "one", "", "", "", "", false);
        store.record(3001L, "pkg", "beta", "two", "", "", "", "", true);
        Map<String, Object> read = json(route.handle(req("GET", "/notifications?package=pkg&limit=1", null)));
        eq(Long.valueOf(1), read.get("count"), "read honours limit 1");
        Map<String, Object> readAll = json(route.handle(req("GET", "/notifications?package=pkg&limit=5", null)));
        eq(Long.valueOf(2), readAll.get("count"), "read package filter count 2");
        eq(Integer.valueOf(2), ((List<?>) readAll.get("items")).size(), "read items 2");
        Map<String, Object> clear = json(route.handle(req("GET", "/notifications-clear", null)));
        eq(Long.valueOf(3), clear.get("cleared"), "clear route cleared 3 (waited + two pkg)");
        Map<String, Object> waitedRoute = json(route.handle(req("GET", "/notifications-wait?since=0&timeout=100", null)));
        eq(Boolean.TRUE, waitedRoute.get("timeout"), "wait route timeout true");
    }

    // ---- /shell ----

    private static void shellRoute() {
        final List<String> seen = new ArrayList<String>();
        final int[] timeouts = new int[1];
        ShellExecutor executor = new ShellExecutor() {
            public ShellExecutor.Outcome run(String command, int timeoutMs) {
                seen.add(command);
                timeouts[0] = timeoutMs;
                if (command.contains("slow")) {
                    return new ShellExecutor.Outcome(false, -1, "partial", "err", true, null);
                }
                if (command.contains("boom")) {
                    return new ShellExecutor.Outcome(false, 3, "out", "bad", false, null);
                }
                return new ShellExecutor.Outcome(true, 0, "done", "", false, null);
            }
        };
        final List<String> guardEvents = new ArrayList<String>();
        final boolean[] allow = {true};
        ShellRoute.ScreenGuard guard = new ShellRoute.ScreenGuard() {
            public boolean begin(String label) { guardEvents.add("begin:" + label); return allow[0]; }
            public void passThrough(long ms) { guardEvents.add("pass:" + ms); }
            public void end(boolean ok) { guardEvents.add("end:" + ok); }
        };
        ShellRoute route = new ShellRoute(executor, guard);

        Map<String, Object> ok = json(route.handle(req("POST", "/shell", "{\"command\":\"id\",\"timeout_ms\":10}")));
        eq(Boolean.TRUE, ok.get("ok"), "shell ok");
        eq(Long.valueOf(0), ok.get("exit_code"), "legacy exit_code present");
        eq("done", ok.get("stdout"), "stdout");
        check(!ok.containsKey("exitCode") && !ok.containsKey("timedOut") && !ok.containsKey("code"),
                "legacy shape only (no schema-breaking extras)");
        eq(1000, timeouts[0], "timeout clamped to 1s min");
        check(guardEvents.isEmpty(), "non-screen command not guarded");

        Map<String, Object> screen = json(route.handle(req("POST", "/shell", "{\"command\":\"input tap 10 20\"}")));
        eq(Boolean.TRUE, screen.get("ok"), "screen op ok");
        eq("begin:点按 (10, 20)", guardEvents.get(0), "guard label");
        eq("pass:1800", guardEvents.get(1), "guard pass-through");
        eq("end:true", guardEvents.get(2), "guard end ok");

        guardEvents.clear();
        allow[0] = false;
        Map<String, Object> aborted = json(route.handle(req("POST", "/shell", "{\"command\":\"input swipe 1 2 3 4\"}")));
        eq(Boolean.FALSE, aborted.get("ok"), "aborted not ok");
        eq(Long.valueOf(-1), aborted.get("exit_code"), "aborted exit_code -1");
        check(String.valueOf(aborted.get("error")).contains("停止"), "aborted error mentions stop");
        eq(1, seen.size() - 1, "executor not called on abort");
        allow[0] = true;

        Map<String, Object> slow = json(route.handle(req("POST", "/shell", "{\"command\":\"slow\"}")));
        eq(Long.valueOf(-1), slow.get("exit_code"), "timeout exit -1");
        check(String.valueOf(slow.get("error")).contains("超时"), "timeout error");

        Map<String, Object> fail = json(route.handle(req("POST", "/shell", "{\"command\":\"boom\"}")));
        eq(Boolean.FALSE, fail.get("ok"), "nonzero exit not ok");
        eq(Long.valueOf(3), fail.get("exit_code"), "nonzero exit_code");
        eq("bad", fail.get("stderr"), "stderr kept");

        Map<String, Object> missing = json(route.handle(req("POST", "/shell", "{\"timeout_ms\":1}")));
        eq(Boolean.FALSE, missing.get("ok"), "missing command not ok");
        check(String.valueOf(missing.get("error")).contains("command"), "missing command message");

        Map<String, Object> max = json(route.handle(req("POST", "/shell", "{\"command\":\"id\",\"timeout_ms\":999999}")));
        eq(Boolean.TRUE, max.get("ok"), "big timeout ok");
        eq(120000, timeouts[0], "timeout clamped to 120s max");
    }

    // ---- schedule ----

    private static void scheduleTime() {
        long now = 1_700_000_000_000L;
        ScheduleTime.Parsed rel = ScheduleTime.parse("60", now);
        eq(now + 60_000L, rel.triggerAt, "relative seconds");
        check(!rel.hasDailyTime(), "relative has no daily time");
        try {
            ScheduleTime.parse("0", now);
            check(false, "zero seconds rejected");
        } catch (IllegalArgumentException expected) {
            check(true, "zero seconds rejected");
        }
        try {
            ScheduleTime.parse("2020-01-01 08:00", now);
            check(false, "past time rejected");
        } catch (IllegalArgumentException expected) {
            check(String.valueOf(expected.getMessage()).contains("已过"), "past time error");
        }
        try {
            ScheduleTime.parse("not a time", now);
            check(false, "bad format rejected");
        } catch (IllegalArgumentException expected) {
            check(true, "bad format rejected");
        }
        ScheduleTime.Parsed hhmm = ScheduleTime.parse("08:00", now);
        check(hhmm.triggerAt > now, "HH:mm is in the future");
        eq(Integer.valueOf(8), Integer.valueOf(hhmm.dailyHour), "HH:mm dailyHour");
        eq(Integer.valueOf(0), Integer.valueOf(hhmm.dailyMinute), "HH:mm dailyMinute");
        check(ScheduleTime.describeDelay(now + 3700_000L, now).contains("小时"), "delay description hours");
    }

    private static void scheduledStore() throws Exception {
        File dir = new File(System.getProperty("java.io.tmpdir"), "dsh-platform-test-" + System.nanoTime());
        check(dir.mkdirs(), "temp dir");
        ScheduledStore store = new ScheduledStore(dir);
        long now = 1_700_000_000_000L;
        ScheduledStore.Task once = new ScheduledStore.Task("task-1", now + 60_000L, "once", 0, "喝水");
        ScheduledStore.Task interval = new ScheduledStore.Task("task-2", now + 60_000L, "interval", 60, "整点");
        ScheduledStore.Task daily = new ScheduledStore.Task("task-3", now + 120_000L, "daily", 0, "晨会")
                .withDailyTime(8, 30, 0, 0);
        store.put(once);
        store.put(interval);
        store.put(daily);
        eq(3, store.list().size(), "list 3 tasks");
        eq("task-1", store.list().get(0).id, "sorted by triggerAt");

        ScheduledStore.Task claimed = store.claim("task-1", now + 60_000L, now + 61_000L);
        check(claimed != null && "task-1".equals(claimed.id), "once claimed");
        check(store.get("task-1") == null, "once removed after claim");
        check(store.claim("task-1", 0L, now + 62_000L) == null, "once cannot double-claim");

        ScheduledStore.Task intClaimed = store.claim("task-2", now + 60_000L, now + 61_000L);
        check(intClaimed != null, "interval claimed");
        ScheduledStore.Task intNext = store.get("task-2");
        eq(now + 60_000L + 3_600_000L, intNext.triggerAt, "interval advanced one 60-minute period");
        check(store.claim("task-2", now + 60_000L, now + 62_000L) == null, "same delivery deduped");

        ScheduledStore.Task dailyClaimed = store.claim("task-3", now + 120_000L, now + 121_000L);
        check(dailyClaimed != null, "daily claimed");
        ScheduledStore.Task dailyNext = store.get("task-3");
        check(dailyNext != null && dailyNext.triggerAt > now + 121_000L, "daily advanced");
        eq(Integer.valueOf(8), Integer.valueOf(dailyNext.dailyHour), "daily hour preserved");
        eq(Integer.valueOf(30), Integer.valueOf(dailyNext.dailyMinute), "daily minute preserved");

        store.cancel("task-2");
        check(store.get("task-2") == null, "cancel removes");
        check(store.isCancelled("task-2"), "cancel tombstone");
        try {
            store.put(new ScheduledStore.Task("task-2", now + 5000L, "once", 0, "x"));
            check(false, "cancelled id cannot be re-added");
        } catch (IllegalStateException expected) {
            check(true, "cancelled id cannot be re-added");
        }
        // 重新加载（模拟重启）：格式兼容、墓碑留存
        ScheduledStore reopened = new ScheduledStore(dir);
        eq(1, reopened.list().size(), "reloaded list keeps daily");
        check(reopened.isCancelled("task-2"), "reloaded tombstone");

        File bad = new File(dir, "scheduled-cancelled.txt");
        FileOutputStream out = new FileOutputStream(bad);
        out.write("legacy-task\n".getBytes("UTF-8"));
        out.close();
        check(reopened.isCancelled("legacy-task"), "legacy cancelled file read");
        deleteTree(dir);
    }

    // ---- NFC ----

    private static void nfc() {
        final NfcState state = new NfcState();
        final boolean[] hw = {true};
        final boolean[] reader = {false};
        NfcRoute route = new NfcRoute(state, new NfcRoute.Backend() {
            public Map<String, Object> baseStatus() {
                Map<String, Object> m = new LinkedHashMap<String, Object>();
                m.put("hardware", Boolean.valueOf(hw[0]));
                m.put("enabled", Boolean.TRUE);
                m.put("readerActive", Boolean.valueOf(reader[0]));
                m.put("appForeground", Boolean.TRUE);
                return m;
            }
            public boolean setArm(boolean on) { reader[0] = on; return hw[0]; }
        });
        long now = System.currentTimeMillis();
        Map<String, Object> status = json(route.handle(req("GET", "/nfc/status", null)));
        eq(Boolean.TRUE, status.get("ok"), "nfc status ok");
        eq(Boolean.TRUE, status.get("hardware"), "nfc hardware");
        eq(Boolean.FALSE, status.get("armed"), "nfc not armed by default");
        Map<String, Object> arm = json(route.handle(req("POST", "/nfc/arm", "{\"armed\":true}")));
        eq(Boolean.TRUE, arm.get("armed"), "nfc arm");
        check(reader[0], "reader mode requested");
        check(state.isArmed(now), "nfc state armed");
        check(state.armedLeftSec(now) > 0 && state.armedLeftSec(now) <= 600, "nfc armed left in 10min window");
        Map<String, Object> tag = new LinkedHashMap<String, Object>();
        tag.put("at", Long.valueOf(now));
        tag.put("idHex", "04aabbcc");
        long seq = state.record(tag);
        eq(1L, seq, "nfc seq 1");
        Map<String, Object> last = json(route.handle(req("GET", "/nfc/last", null)));
        eq(Boolean.TRUE, last.get("has"), "nfc last has");
        eq(Long.valueOf(1), last.get("count"), "nfc count 1");
        Map<String, Object> lastNoNew = json(route.handle(req("GET", "/nfc/last?sinceSeq=1", null)));
        eq(Boolean.FALSE, lastNoNew.get("has"), "nfc last since filter");
        Map<String, Object> history = json(route.handle(req("GET", "/nfc/history", null)));
        eq(Long.valueOf(1), history.get("count"), "nfc history count");
        eq(1, ((List<?>) history.get("items")).size(), "nfc history items");
        Map<String, Object> legacy = json(route.handle(req("GET", "/nfc-last?since=-1", null)));
        eq(Boolean.TRUE, legacy.get("has"), "legacy nfc-last alias");
        Map<String, Object> cleared = json(route.handle(req("GET", "/nfc-clear", null)));
        eq(Boolean.TRUE, cleared.get("ok"), "nfc clear");
        Map<String, Object> afterClear = json(route.handle(req("GET", "/nfc/last", null)));
        eq(Boolean.FALSE, afterClear.get("has"), "nfc last cleared");
        eq(Long.valueOf(1), afterClear.get("count"), "nfc seq not reset by clear");
        hw[0] = false;
        Map<String, Object> noHw = json(route.handle(req("POST", "/nfc/arm", "{\"armed\":true}")));
        eq("NO_NFC", noHw.get("code"), "nfc no hardware code");
    }

    // ---- share ----

    private static void share() throws Exception {
        File root = new File(System.getProperty("java.io.tmpdir"), "dsh-share-test-" + System.nanoTime());
        check(root.mkdirs(), "share temp dir");
        ShareStore store = new ShareStore(root);
        ShareRoute route = new ShareRoute(store);
        String id = "123e4567-e89b-12d3-a456-426614174000";
        File dir = store.batchDir(id);
        check(dir.mkdirs(), "batch dir");
        byte[] content = "hello share".getBytes("UTF-8");
        FileOutputStream out = new FileOutputStream(new File(dir, "file-0"));
        out.write(content);
        out.close();
        Map<String, Object> manifest = new LinkedHashMap<String, Object>();
        manifest.put("id", id);
        manifest.put("createdAt", Long.valueOf(1000L));
        manifest.put("text", "caption");
        List<Object> files = new ArrayList<Object>();
        Map<String, Object> file = new LinkedHashMap<String, Object>();
        file.put("index", Long.valueOf(0));
        file.put("name", "a.txt");
        file.put("mime", "text/plain");
        file.put("bytes", Long.valueOf(content.length));
        files.add(file);
        manifest.put("files", files);
        manifest.put("errors", new ArrayList<Object>());
        store.writeManifest(id, manifest);

        Map<String, Object> snap = json(route.handle(req("GET", "/share/state", null)));
        eq(Long.valueOf(1), snap.get("count"), "share snapshot count");
        eq("caption", ((Map<?, ?>) snap.get("batch")).get("text"), "share batch text");
        Map<String, Object> chunk = json(route.handle(req("GET", "/share/chunk?id=" + id + "&index=0&offset=0", null)));
        eq(Boolean.TRUE, chunk.get("eof"), "share chunk eof");
        eq(ShareStore.base64(content), chunk.get("data"), "share chunk base64");
        Map<String, Object> bad = json(route.handle(req("GET", "/share/chunk?id=not-a-uuid", null)));
        eq("INVALID_ID", bad.get("code"), "share invalid id");
        Map<String, Object> ack = json(route.handle(req("GET", "/share/ack?id=" + id, null)));
        eq(Boolean.TRUE, ack.get("ok"), "share ack ok");
        check(!dir.exists(), "share ack removes dir");
        Map<String, Object> after = json(route.handle(req("GET", "/share/state", null)));
        eq(Long.valueOf(0), after.get("count"), "share empty after ack");
    }

    private static void deleteTree(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (int i = 0; i < kids.length; i++) deleteTree(kids[i]);
        f.delete();
    }
}

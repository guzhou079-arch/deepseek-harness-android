package com.deepseek.harness.tests;

import com.deepseek.harness.app.LegacyAliasPolicy;
import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.SystemBridge;
import com.deepseek.harness.platform.CuaIdentity;
import com.deepseek.harness.platform.CuaParams;
import com.deepseek.harness.platform.CuaSnapshotStore;
import com.deepseek.harness.platform.CuaTreeBuilder;

import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * CUA 壳侧纯逻辑回归：身份哈希、参数解析、树文本、快照过期、3181 别名不扩。
 * 不依赖 android.jar；路由/无障碍/截图由 run-compile-check.sh 与真机验证覆盖。
 */
public final class CuaPolicyTest {

    private static final Charset UTF8 = Charset.forName("UTF-8");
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

    private static BridgeRequest req(String method, String target, String body) {
        Map<String, String> headers = new LinkedHashMap<String, String>();
        headers.put("host", "127.0.0.1:3081");
        return new BridgeRequest(method, target, headers, body == null ? null : body.getBytes(UTF8));
    }

    public static void main(String[] args) {
        identity();
        params();
        treeBuilder();
        snapshotStore();
        aliasPolicy();
        System.out.println("CuaPolicyTest: " + checks + " checks, " + (failed == 0 ? "ALL PASS" : failed + " FAILED"));
        if (failed != 0) System.exit(1);
    }

    private static void identity() {
        String a = CuaIdentity.authorizationId("com.example.app", "aa55");
        check(a.matches("[a-f0-9]{64}"), "authorizationId 64 hex");
        eq(a, CuaIdentity.authorizationId("com.example.app", "aa55"), "authorizationId stable");
        check(!a.equals(CuaIdentity.authorizationId("com.example.app", "bb66")), "signer change changes id");
        check(!a.equals(CuaIdentity.authorizationId("com.example.other", "aa55")), "package change changes id");
        eq(CuaIdentity.authorizationId("p", null), CuaIdentity.authorizationId("p", ""), "missing signer stable");
        eq("pkg:com.example.app", CuaIdentity.appHandle("com.example.app"), "appHandle");
        eq("com.example.app", CuaIdentity.packageFromHandle("pkg:com.example.app"), "packageFromHandle");
        eq(null, CuaIdentity.packageFromHandle("com.example.app"), "raw package is not a handle");
        eq(null, CuaIdentity.packageFromHandle("pkg:"), "empty handle rejected");
        eq(null, CuaIdentity.packageFromHandle(null), "null handle rejected");
    }

    private static void params() {
        CuaParams q = CuaParams.from(req("GET", "/cua/apps?q=%E8%AE%BE%E7%BD%AE&maxElements=123&details=1&neg=false", null));
        eq("设置", q.str("q"), "query percent decoded");
        eq(Long.valueOf(123), q.integer("maxElements"), "query integer");
        eq(Boolean.TRUE, q.bool("details"), "query bool 1");
        eq(Boolean.FALSE, q.bool("neg"), "query bool false");
        eq(null, q.str("missing"), "missing string is null");
        eq(null, q.integer("missing"), "missing integer is null");
        eq(2000, q.limit("maxDepth", 2000, 1, 10000), "limit fallback");
        eq("设置", q.strAny("q", "query"), "strAny first hit");

        CuaParams post = CuaParams.from(req("POST", "/cua/snapshot?maxElements=7",
                "{\"maxElements\":50,\"maxDepth\":5,\"details\":true,\"windowId\":\"display:3\",\"package\":\"com.example.app\"}"));
        eq("7", post.str("maxElements"), "query wins over body");
        eq(7, post.limit("maxElements", 2000, 1, 10000), "limit from query");
        eq(5, post.limit("maxDepth", 25, 1, 100), "limit from body");
        eq(Boolean.TRUE, post.bool("details"), "body bool");
        eq("display:3", post.str("windowId"), "body string");
        eq("com.example.app", post.strAny("package", "app"), "body strAny");
        eq("display:3", post.str("windowId"), "windowId read");

        boolean threw = false;
        try { post.limit("maxElements", 2000, 1, 5); } catch (IllegalArgumentException bad) { threw = true; }
        check(threw, "limit too large rejected");

        threw = false;
        try { q.limit("maxElements", 2000, 1, 10000); threw = false; } catch (IllegalArgumentException bad) { threw = true; }
        check(!threw, "valid limit passes");

        CuaParams badBool = CuaParams.from(req("GET", "/cua/apps?details=maybe", null));
        threw = false;
        try { badBool.bool("details"); } catch (IllegalArgumentException bad) { threw = true; }
        check(threw, "bad bool rejected");

        CuaParams badInt = CuaParams.from(req("GET", "/cua/snapshot?maxElements=1.5", null));
        threw = false;
        try { badInt.integer("maxElements"); } catch (IllegalArgumentException bad) { threw = true; }
        check(threw, "non-integer rejected");

        threw = false;
        try { CuaParams.from(req("POST", "/cua/snapshot", "[1,2]")); } catch (IllegalArgumentException bad) { threw = true; }
        check(threw, "non-object body rejected");

        eq(0, CuaParams.displayOfWindowId("display:0"), "display:0 parses");
        eq("display:0", CuaParams.windowIdOf(0), "windowIdOf display:0");
        eq(12, CuaParams.displayOfWindowId("display:12"), "display:12 parses");
        eq("display:12", CuaParams.windowIdOf(12), "windowIdOf");
        String[] badIds = {"0", "display:", "display:-1", "display:1x", "display: 1", "displayx:1", ""};
        for (int i = 0; i < badIds.length; i++) {
            threw = false;
            try { CuaParams.displayOfWindowId(badIds[i]); } catch (IllegalArgumentException bad) { threw = true; }
            check(threw, "bad windowId rejected: " + badIds[i]);
        }
        check(CuaParams.isWindowIdFormat("display:9"), "isWindowIdFormat true");
        check(!CuaParams.isWindowIdFormat("display:"), "isWindowIdFormat false");
        check(!CuaParams.isWindowIdFormat(null), "isWindowIdFormat null");
    }

    private static void treeBuilder() {
        CuaTreeBuilder b = new CuaTreeBuilder(10, 5, false);
        eq(1, b.add(0, "android.widget.Button", "Settings", "", 100, 200, 300, 80,
                true, false, false, false, false, false, true, false, null, "", "com.android.settings"), "first element id");
        eq(2, b.add(2, "android.widget.TextView", "Hello", "Greeting", 10, 20, 30, 40,
                false, false, false, false, false, false, false, false, null, "", "com.android.settings"), "second element id");
        String tree = b.tree();
        check(tree.startsWith("[e1] Button text=\"Settings\" clickable @100,200 300x80\n"), "root line format: " + tree);
        check(tree.contains("    [e2] TextView text=\"Hello\" desc=\"Greeting\" disabled @10,20 30x40\n"), "indented child line: " + tree);
        eq(2, b.elementCount(), "element count");
        check(!b.truncated(), "not truncated");

        CuaTreeBuilder d = new CuaTreeBuilder(10, 5, true);
        List<String> actions = Arrays.asList("click", "longClick", "custom,action");
        d.add(1, "android.widget.Switch", "Wi-Fi", "Wi-Fi switch", 10, 20, 30, 40,
                true, false, false, true, true, false, true, true, actions, "android:id/switch_widget", "com.android.settings");
        String detailTree = d.tree();
        check(detailTree.contains("  [e1] Switch text=\"Wi-Fi\" desc=\"Wi-Fi switch\" clickable checkable checked @10,20 30x40"), "details base line: " + detailTree);
        check(detailTree.contains("{class=\"android.widget.Switch\" pkg=\"com.android.settings\" id=\"android:id/switch_widget\" actions=[click,longClick,custom\\,action] enabled=true focused=true}"), "details suffix: " + detailTree);

        CuaTreeBuilder limited = new CuaTreeBuilder(2, 3, false);
        eq(1, limited.add(0, "A", "one", "", 0, 0, 1, 1, false, false, false, false, false, false, true, false, null, "", ""), "limit add 1");
        eq(2, limited.add(0, "A", "two", "", 0, 0, 1, 1, false, false, false, false, false, false, true, false, null, "", ""), "limit add 2");
        check(!limited.truncated(), "at exactly limit not truncated yet");
        check(limited.atLimit(), "atLimit true");
        eq(-1, limited.add(0, "A", "three", "", 0, 0, 1, 1, false, false, false, false, false, false, true, false, null, "", ""), "third rejected");
        check(limited.truncated(), "exceeding maxElements marks truncated");
        eq(2, limited.elementCount(), "count stays at limit");

        CuaTreeBuilder deep = new CuaTreeBuilder(10, 2, false);
        eq(-1, deep.add(3, "A", "deep", "", 0, 0, 1, 1, false, false, false, false, false, false, true, false, null, "", ""), "depth beyond maxDepth rejected");
        check(deep.truncated(), "depth overflow marks truncated");

        CuaTreeBuilder text = new CuaTreeBuilder(10, 2, false, 5);
        text.add(0, "A", "abcdefgh", "", 0, 0, 1, 1, false, false, false, false, false, false, true, false, null, "", "");
        check(text.tree().contains("text=\"abcde…\""), "text truncated with ellipsis: " + text.tree());

        eq("Button", CuaTreeBuilder.roleOf("android.widget.Button"), "roleOf strips package");
        eq("Custom", CuaTreeBuilder.roleOf("Custom"), "roleOf bare class");
        eq("Node", CuaTreeBuilder.roleOf(""), "roleOf empty");
        eq("Node", CuaTreeBuilder.roleOf(null), "roleOf null");

        boolean threw = false;
        try { new CuaTreeBuilder(0, 1, false); } catch (IllegalArgumentException bad) { threw = true; }
        check(threw, "maxElements 0 rejected");
        threw = false;
        try { new CuaTreeBuilder(1, 0, false); } catch (IllegalArgumentException bad) { threw = true; }
        check(threw, "maxDepth 0 rejected");
    }

    private static void snapshotStore() {
        CuaSnapshotStore store = new CuaSnapshotStore(100L);
        CuaSnapshotStore.Snapshot s1 = store.record("display:0", "com.a", "[e1] A\n", 1, false, 2000, 25, false, 1000L);
        eq("s1", s1.id, "first snapshot id");
        eq(1L, s1.version, "first snapshot version");
        check(s1.expiresAt == 1100L, "ttl applied");
        eq("s1", store.current("display:0", 1000L).id, "current fresh");
        eq("s1", store.current("display:0", 1099L).id, "fresh just before expiry");
        eq(null, store.current("display:0", 1100L), "expired at ttl boundary");
        eq(null, store.check("display:0", "s1", 1000L), "check current ok");
        eq(null, store.check("display:0", null, 1000L), "check null is no-op");

        String unknown = store.check("display:0", "nope", 1000L);
        check(unknown != null && unknown.contains("不存在"), "unknown snapshot reason");

        CuaSnapshotStore.Snapshot s2 = store.record("display:0", "com.a", "[e1] B\n", 1, false, 2000, 25, false, 1050L);
        eq("s2", s2.id, "second snapshot id");
        eq(2L, s2.version, "second snapshot version");
        String replaced = store.check("display:0", "s1", 1060L);
        check(replaced != null && replaced.contains("替换"), "replaced snapshot reason: " + replaced);
        eq(null, store.check("display:0", "s2", 1060L), "new current passes");
        eq("s2", store.current("display:0", 1060L).id, "current switched to s2");

        String otherWindow = store.check("display:3", "s2", 1060L);
        check(otherWindow != null && otherWindow.contains("另一个窗口"), "other window reason: " + otherWindow);

        String expired = store.check("display:0", "s2", 1200L);
        check(expired != null && expired.contains("过期"), "expired reason: " + expired);

        CuaSnapshotStore.Snapshot s3 = store.record("display:5", "com.b", "", 0, false, 10, 2, true, 1100L);
        eq(2, store.currentCount(), "two live windows");
        store.prune(2000L);
        eq(0, store.currentCount(), "prune drops expired current snapshots");
        eq(3L, s3.version, "version monotonic");

        CuaSnapshotStore bounded = new CuaSnapshotStore(60000L);
        for (int i = 0; i < 80; i++) bounded.record("display:0", "com.x", "", 0, false, 10, 2, false, 1000L + i);
        check(bounded.historyCount() <= CuaSnapshotStore.HISTORY_LIMIT, "history bounded: " + bounded.historyCount());
        eq(80L, bounded.version(), "80 reads increment version");
    }

    private static void aliasPolicy() {
        check(!LegacyAliasPolicy.accepts("/cua"), "3181 alias does not accept /cua");
        for (int i = 0; i < LegacyAliasPolicy.prefixes().length; i++) {
            check(!LegacyAliasPolicy.prefixes()[i].startsWith("/cua"), "3181 alias list has no /cua prefix");
        }
        List<SystemBridge.Registration> all = new ArrayList<SystemBridge.Registration>();
        all.add(new SystemBridge.Registration("/cua", new SystemBridge.Route() {
            public BridgeResponse handle(BridgeRequest request) { return null; }
        }, 1024, false));
        all.add(new SystemBridge.Registration("/status", new SystemBridge.Route() {
            public BridgeResponse handle(BridgeRequest request) { return null; }
        }, 1024, true));
        List<SystemBridge.Registration> filtered = LegacyAliasPolicy.filter(all);
        eq(1, filtered.size(), "alias filter keeps only whitelisted route");
        eq("/status", filtered.get(0).prefix(), "alias filter keeps /status");
    }
}

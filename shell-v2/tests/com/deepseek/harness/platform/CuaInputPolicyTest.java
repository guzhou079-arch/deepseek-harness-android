package com.deepseek.harness.platform;

import com.deepseek.harness.bridge.BridgeRequest;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

/** 仅验证映射、身份和取消边界，不执行任何系统命令。 */
public final class CuaInputPolicyTest {
    private static int checks;

    private static void check(boolean ok) {
        if (!ok) throw new AssertionError("check " + (checks + 1));
        checks++;
    }

    private static void rejects(Runnable op) {
        try { op.run(); } catch (IllegalArgumentException expected) { checks++; return; }
        throw new AssertionError("unexpected acceptance: " + (checks + 1));
    }

    private static String input(int id, String fields) {
        BridgeRequest request = new BridgeRequest("POST", "/cua/action", Collections.emptyMap(),
                ("{" + fields + "}").getBytes(StandardCharsets.UTF_8));
        return CuaInputPolicy.input(id, 720, 1280, CuaParams.from(request));
    }

    public static void main(String[] args) {
        String pkg = "com.example.test", signer = "ab".repeat(32);
        String auth = CuaInputPolicy.authorizationId(pkg, signer);
        // 主屏 display:0 是正常目标；虚拟屏 id 仍必须等于当前 DSH 虚拟屏。
        check(CuaInputPolicy.matches(0, -1, pkg, signer, auth, false));
        check(CuaInputPolicy.matches(0, 0, pkg, signer, auth, false));
        check(CuaInputPolicy.matches(0, 5, pkg, signer, auth, false));
        check(CuaInputPolicy.matches(5, 5, pkg, signer, auth, false));
        check(!CuaInputPolicy.matches(5, -1, pkg, signer, auth, false));
        check(!CuaInputPolicy.matches(-1, -1, pkg, signer, auth, false));
        check(!CuaInputPolicy.matches(5, 5, pkg, signer, CuaIdentity.authorizationId(pkg, signer), false));
        check(!CuaInputPolicy.matches(5, 6, pkg, signer, auth, false));
        check(!CuaInputPolicy.matches(0, 0, pkg, signer, auth, true));
        check(!CuaInputPolicy.matches(0, 0, pkg, signer, auth, null));
        check(!CuaInputPolicy.matches(5, 5, pkg, signer, auth, true));
        check(!CuaInputPolicy.matches(5, 5, pkg, signer, auth, null));
        check(!CuaInputPolicy.matches(5, 5, pkg, "cd".repeat(32), auth, false));
        check(!CuaInputPolicy.matches(5, 5, pkg, null, CuaInputPolicy.authorizationId(pkg, null), false));
        check(!CuaInputPolicy.matches(5, 5, "org.other", signer, auth, false));
        // getApp 目标四情形：主屏前台、虚拟屏前台、未运行、已运行但无前台窗口（后台）。
        check(CuaInputPolicy.getAppRunning(new int[]{0}, -1)
                && "display:0".equals(CuaInputPolicy.getAppWindow(new int[]{0}, -1)));
        check(CuaInputPolicy.getAppRunning(new int[]{0, 5}, 5)
                && "display:0".equals(CuaInputPolicy.getAppWindow(new int[]{0, 5}, 5)));
        check(CuaInputPolicy.getAppRunning(new int[]{5}, 5)
                && "display:5".equals(CuaInputPolicy.getAppWindow(new int[]{5}, 5)));
        check(!CuaInputPolicy.getAppRunning(new int[]{}, 5)
                && "display:0".equals(CuaInputPolicy.getAppWindow(new int[]{}, 5)));
        check(!CuaInputPolicy.getAppRunning(new int[]{}, -1)
                && "display:0".equals(CuaInputPolicy.getAppWindow(new int[]{}, -1)));
        // 其他/陈旧虚拟屏前台不算可直接操作，回主屏让上游重新拉起。
        check(!CuaInputPolicy.getAppRunning(new int[]{7}, 5)
                && "display:0".equals(CuaInputPolicy.getAppWindow(new int[]{7}, 5)));
        String tap = "\"action\":\"click\",\"x\":719,\"y\":0";
        String prefix = "/system/bin/input -d 5 ";
        check(input(5, tap).equals(prefix + "tap 719 0"));
        check(input(5, tap + ",\"holdMs\":600").equals(prefix + "swipe 719 0 719 0 600"));
        check(input(5, "\"action\":\"drag\",\"x\":0,\"y\":35,\"toX\":42,\"toY\":1279,\"durationMs\":300")
                .equals(prefix + "swipe 0 35 42 1279 300"));
        check(input(5, "\"action\":\"pressKey\",\"key\":\"enter\"").equals(prefix + "keyevent 66"));
        check(input(0, tap).equals("/system/bin/input -d 0 tap 719 0"));
        check(input(0, "\"action\":\"pressKey\",\"key\":\"back\"").equals("/system/bin/input -d 0 keyevent 4"));
        check(input(0, "\"action\":\"drag\",\"x\":0,\"y\":35,\"toX\":42,\"toY\":1279,\"durationMs\":300")
                .equals("/system/bin/input -d 0 swipe 0 35 42 1279 300"));
        rejects(() -> input(-1, tap));
        rejects(() -> input(5, tap.replace("719", "720")));
        rejects(() -> input(5, tap.replace("719", "0.8")));
        rejects(() -> input(5, tap.replace("719", "-1")));
        rejects(() -> input(5, tap + ",\"holdMs\":5001"));
        rejects(() -> input(5, tap.replace("click", "drag")));
        rejects(() -> input(5, tap.replace("click", "unknown")));
        rejects(() -> input(5, "\"action\":\"pressKey\",\"key\":\"home\""));
        rejects(() -> input(5, "\"action\":\"pressKey\",\"key\":\"enter; echo abc\""));
        String activity = pkg + "/.Main$Nested";
        check(CuaInputPolicy.launch(5, pkg, activity).equals("/system/bin/am start --display 5 --activity-exclude-from-recents -n '" + activity + "'"));
        check(CuaInputPolicy.launch(0, pkg, activity).equals("/system/bin/am start -n '" + activity + "'"));
        check(CuaInputPolicy.launchPackage(0, pkg).equals("/system/bin/am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p '" + pkg + "'"));
        rejects(() -> CuaInputPolicy.launch(-1, pkg, activity));
        rejects(() -> CuaInputPolicy.launchPackage(5, pkg));
        rejects(() -> CuaInputPolicy.launchPackage(0, "bad package"));
        rejects(() -> CuaInputPolicy.launch(5, pkg, "org.other/.Activity"));
        rejects(() -> CuaInputPolicy.launch(5, pkg, activity + "'"));
        check("a你b".equals(CuaInputPolicy.insert("ab", 1, 1, "你")));
        check("a你好b".equals(CuaInputPolicy.insert("a🙂b", 3, 1, "你好")));
        check(CuaInputPolicy.insert("a🙂b", 2, 3, "x") == null);
        check(CuaInputPolicy.insert("abcd", -1, -1, "x") == null);
        check("🙂".equals(CuaInputPolicy.insert("", -1, -1, "🙂")));
        CuaInputPolicy.Gate gate = new CuaInputPolicy.Gate();
        check(gate.begin("A", 10000, 10000) == null && gate.ready(10000));
        check("NATIVE_BUSY".equals(gate.begin("B", 10000, 10000)));
        gate.cancel("B");
        check(gate.ready(11000));
        gate.cancel("A");
        check(!gate.ready(11000));
        gate.end();
        check("NATIVE_CANCELLED".equals(gate.begin("B", 10000, 11000)));
        check("NATIVE_CANCELLED".equals(gate.begin("A", 10000, 11000)));
        check("NATIVE_CANCELLED".equals(gate.begin("stale", 4000, 11000)));
        // 活跃上限 20s：6s 时仍可轮询，超过上限后才判过期。
        check(gate.begin("C", 11000, 11000) == null && gate.ready(17000));
        check(gate.ready(31000));
        check(!gate.ready(31001));
        gate.end();
        check(!gate.ready(11000));
        System.out.println("CuaInputPolicyTest OK: " + checks + " checks");
    }
}

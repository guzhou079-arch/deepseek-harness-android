package com.deepseek.harness.tests;

import com.deepseek.harness.platform.OverlayPolicy;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * /overlay 布尔参数与 /dsh/vscreen-* 路由判定的纯逻辑回归。
 * 重点盯旧壳踩过的两个坑：JSON 布尔 / 字符串 / query 都要认，且 query 字段必须按边界匹配
 * （"action=fluid&on=0" 里的 "action=" 也含 "on="，旧实现就把 on 读成了 fluid）。
 */
public final class OverlayPolicyTest {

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

    public static void main(String[] args) {
        parseBool();
        boolParam();
        overlayPrefs();
        vscreenRoutes();
        System.out.println("OverlayPolicyTest: " + checks + " checks, " + (failed == 0 ? "ALL PASS" : failed + " FAILED"));
        if (failed != 0) System.exit(1);
    }

    private static void parseBool() {
        check(OverlayPolicy.parseBool("1", false), "parseBool 1");
        check(OverlayPolicy.parseBool("true", false), "parseBool true");
        check(OverlayPolicy.parseBool(" TRUE ", false), "parseBool TRUE with spaces");
        check(OverlayPolicy.parseBool("on", false), "parseBool on");
        check(!OverlayPolicy.parseBool("0", true), "parseBool 0");
        check(!OverlayPolicy.parseBool("false", true), "parseBool false");
        check(!OverlayPolicy.parseBool("off", true), "parseBool off");
        check(OverlayPolicy.parseBool("wat", true), "parseBool unknown falls back true");
        check(!OverlayPolicy.parseBool("wat", false), "parseBool unknown falls back false");
        eq(Boolean.TRUE, OverlayPolicy.onFlag("1"), "onFlag 1");
        eq(Boolean.FALSE, OverlayPolicy.onFlag("0"), "onFlag 0");
        eq(Boolean.TRUE, OverlayPolicy.onFlag("true"), "onFlag true");
        eq(Boolean.FALSE, OverlayPolicy.onFlag("false"), "onFlag false");
        eq(null, OverlayPolicy.onFlag(null), "onFlag null");
        eq(null, OverlayPolicy.onFlag("maybe"), "onFlag unknown");
    }

    private static void boolParam() {
        // 旧坑 1：设置页发 JSON 布尔 {"on":false}
        Map<String, Object> body = new LinkedHashMap<String, Object>();
        body.put("on", Boolean.FALSE);
        check(!OverlayPolicy.boolParam(body, null, "on", true), "JSON boolean false overrides fallback true");
        body.put("on", Boolean.TRUE);
        check(OverlayPolicy.boolParam(body, "0", "on", false), "JSON body wins over query");
        // 数字
        body.put("on", Long.valueOf(0));
        check(!OverlayPolicy.boolParam(body, "1", "on", true), "JSON number 0 false");
        body.put("on", Long.valueOf(2));
        check(OverlayPolicy.boolParam(body, null, "on", false), "JSON number 2 true");
        // 字符串
        body.put("on", "0");
        check(!OverlayPolicy.boolParam(body, "1", "on", true), "JSON string 0 false");
        body.put("on", "false");
        check(!OverlayPolicy.boolParam(body, null, "on", true), "JSON string false");
        body.put("on", "maybe");
        check(OverlayPolicy.boolParam(body, "0", "on", true), "unknown JSON string uses fallback, not query");
        // 没有 body 字段时走 query（边界由 BridgeRequest 拆好）
        check(!OverlayPolicy.boolParam(null, "0", "on", true), "query 0 false");
        check(OverlayPolicy.boolParam(null, "1", "on", false), "query 1 true");
        check(!OverlayPolicy.boolParam(null, null, "on", false), "missing falls back false");
        check(OverlayPolicy.boolParam(new LinkedHashMap<String, Object>(), "", "on", true), "empty falls back true");

        eq(42, OverlayPolicy.parseInt("42", 0), "parseInt 42");
        eq(-1, OverlayPolicy.parseInt("bad", -1), "parseInt bad fallback");
        eq(0, OverlayPolicy.parseInt(null, 0), "parseInt null fallback");
    }

    private static void overlayPrefs() {
        eq(OverlayPolicy.PREF_FLUID, OverlayPolicy.prefForOverlayAction("fluid"), "fluid pref key");
        eq(OverlayPolicy.PREF_VSCREEN, OverlayPolicy.prefForOverlayAction("vscreen"), "vscreen pref key");
        eq(null, OverlayPolicy.prefForOverlayAction("panel"), "panel has no pref key");
        check(OverlayPolicy.defaultForOverlayAction("fluid"), "fluid default on");
        check(!OverlayPolicy.defaultForOverlayAction("vscreen"), "vscreen default off");
        eq("ovl_fluid", OverlayPolicy.PREF_FLUID, "legacy pref ovl_fluid");
        eq("vscreen_preview_on", OverlayPolicy.PREF_VSCREEN, "legacy pref vscreen_preview_on");
        eq("overlay_wanted", OverlayPolicy.PREF_OVERLAY_WANTED, "legacy pref overlay_wanted");
    }

    private static void vscreenRoutes() {
        String[] paths = {
                "/dsh/vscreen-preview", "/dsh/vscreen-collapse", "/dsh/vscreen-close",
                "/dsh/vscreen-move", "/dsh/vscreen-expand", "/dsh/vscreen-fullscreen",
                "/dsh/vscreen-mode", "/dsh/vscreen-simtap", "/dsh/vscreen-snapshot"
        };
        String[] names = {
                "preview", "collapse", "close", "move", "expand",
                "fullscreen", "mode", "simtap", "snapshot"
        };
        for (int i = 0; i < paths.length; i++) {
            eq(names[i], OverlayPolicy.vscreenControlName(paths[i]), "control name " + paths[i]);
            check(OverlayPolicy.isVscreenControl(paths[i]), "is control " + paths[i]);
        }
        check(OverlayPolicy.isVscreenControl("/dsh/vscreen-preview/extra"), "control subpath still control");
        check(!OverlayPolicy.isVscreenControl("/vscreen/preview"), "/vscreen/preview is NOT a control");
        check(!OverlayPolicy.isVscreenControl("/vscreen/status"), "/vscreen/status is NOT a control");
        check(!OverlayPolicy.isVscreenControl("/overlay"), "/overlay is not a control");
        check(!OverlayPolicy.isVscreenControl(null), "null is not a control");
        eq(9, OverlayPolicy.VSCREEN_CONTROL_PATHS.length, "nine legacy control routes");
    }
}

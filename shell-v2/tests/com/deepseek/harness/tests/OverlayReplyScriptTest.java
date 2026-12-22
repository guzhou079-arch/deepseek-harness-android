package com.deepseek.harness.tests;

import com.deepseek.harness.platform.OverlayReplyScript;

import java.io.FileOutputStream;

/**
 * 悬浮窗回复读取脚本的静态契约检查：必须是有界尾部扫描，不能再出现整文件读入 +
 * 拼接 + 转换。功能与内存表现由 overlay-reply-reader.test.mjs 在真实 node 上跑。
 */
public final class OverlayReplyScriptTest {

    private static int checks = 0;
    private static int failures = 0;

    public static void main(String[] args) throws Exception {
        String js = OverlayReplyScript.js();
        check("script is non-empty", js != null && js.length() > 1000);
        check("no full-file readFileSync", js.indexOf("readFileSync") < 0);
        check("no whole-buffer Buffer.concat", js.indexOf("Buffer.concat") < 0);
        check("bounded tail constants present", js.indexOf("TAIL_WINDOW") >= 0 && js.indexOf("MAX_SCAN") >= 0);
        check("per-frame output cap present", js.indexOf("zstdDecompressSync") >= 0 && js.indexOf("maxOutputLength") >= 0);
        check("text cap present", js.indexOf("MAX_TEXT=4000") >= 0);
        check("reply contract fields kept", js.indexOf("sessionId") >= 0 && js.indexOf("userAt") >= 0
                && js.indexOf("replyAt") >= 0 && js.indexOf("no-session-file") >= 0);
        check("nested session id lookup present", js.indexOf("session-'+sid") >= 0);
        if (args.length > 0) {
            FileOutputStream out = new FileOutputStream(args[0]);
            try {
                out.write(js.getBytes("UTF-8"));
            } finally {
                out.close();
            }
            System.out.println("dumped script to " + args[0] + " (" + js.getBytes("UTF-8").length + " bytes)");
        }
        System.out.println("OverlayReplyScriptTest " + (failures == 0 ? "ALL PASS" : "FAILED")
                + " (" + checks + " checks)");
        if (failures > 0) System.exit(1);
    }

    private static void check(String name, boolean ok) {
        checks++;
        if (ok) {
            System.out.println("ok   " + name);
        } else {
            failures++;
            System.out.println("FAIL " + name);
        }
    }
}

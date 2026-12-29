package com.deepseek.harness.tests;

import com.deepseek.harness.platform.VendorHints;

/** 厂商映射的纯 JVM 回归；不依赖 android.jar。 */
public final class VendorHintsTest {
    private static int checks = 0;
    private static int failed = 0;

    private static void eq(Object actual, Object expected, String what) {
        checks++;
        if (actual == null ? expected != null : !actual.equals(expected)) {
            failed++;
            System.out.println("FAIL " + what + " expected=" + expected + " actual=" + actual);
        }
    }

    private static void check(boolean ok, String what) {
        checks++;
        if (!ok) {
            failed++;
            System.out.println("FAIL " + what);
        }
    }

    public static void main(String[] args) {
        eq(VendorHints.familyFor("OnePlus", "OnePlus"), VendorHints.COLOROS, "OnePlus 系列");
        eq(VendorHints.familyFor("OPPO", "OPPO"), VendorHints.COLOROS, "OPPO");
        eq(VendorHints.familyFor("realme", "realme"), VendorHints.COLOROS, "realme");
        eq(VendorHints.familyFor("Xiaomi", "Redmi"), VendorHints.HYPEROS, "小米/Redmi");
        eq(VendorHints.familyFor("Xiaomi", "POCO"), VendorHints.HYPEROS, "POCO");
        eq(VendorHints.familyFor("HUAWEI", "HUAWEI"), VendorHints.EMUI, "华为");
        eq(VendorHints.familyFor("HONOR", "HONOR"), VendorHints.EMUI, "荣耀");
        eq(VendorHints.familyFor("vivo", "iQOO"), VendorHints.ORIGINOS, "vivo/iQOO");
        eq(VendorHints.familyFor("samsung", "samsung"), VendorHints.ONEUI, "三星");
        eq(VendorHints.familyFor("Meizu", "Meizu"), VendorHints.FLYME, "魅族");
        eq(VendorHints.familyFor("Google", "Pixel"), VendorHints.GENERIC, "未知厂商");
        eq(VendorHints.familyFor(null, null), VendorHints.GENERIC, "空厂商");

        String[] families = {
                VendorHints.COLOROS, VendorHints.HYPEROS, VendorHints.EMUI, VendorHints.ORIGINOS,
                VendorHints.ONEUI, VendorHints.FLYME, VendorHints.GENERIC
        };
        for (int i = 0; i < families.length; i++) {
            String family = families[i];
            String text = VendorHints.autostartInstructions(family, "DeepSeek Harness");
            check(text.indexOf("DeepSeek Harness") >= 0, family + " 引导带应用名");
            check(text.indexOf("后台") >= 0, family + " 引导覆盖后台设置");
            check(VendorHints.familyLabel(family).length() > 0, family + " 厂商名");
            check(VendorHints.shizukuHint(family).indexOf("Shizuku") >= 0, family + " Shizuku 提示");
        }
        check(VendorHints.autostartInstructions(VendorHints.COLOROS, "").indexOf("DeepSeek Harness") >= 0, "空应用名回退");
        check(VendorHints.autostartComponents(VendorHints.COLOROS).length >= 1, "ColorOS 自启动入口");
        check(VendorHints.autostartComponents(VendorHints.HYPEROS).length >= 1, "HyperOS 自启动入口");
        check(VendorHints.autostartComponents(VendorHints.EMUI).length >= 1, "EMUI 自启动入口");
        check(VendorHints.autostartComponents(VendorHints.ORIGINOS).length >= 1, "OriginOS 自启动入口");
        check(VendorHints.autostartComponents(VendorHints.FLYME).length >= 1, "Flyme 自启动入口");
        check(VendorHints.autostartComponents(VendorHints.GENERIC).length == 0, "未知厂商不强猜入口");

        System.out.println("VendorHintsTest " + (failed == 0 ? "PASS" : "FAIL") + " " + (checks - failed) + "/" + checks);
        if (failed != 0) System.exit(1);
    }
}

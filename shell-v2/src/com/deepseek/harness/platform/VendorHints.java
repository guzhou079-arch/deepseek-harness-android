package com.deepseek.harness.platform;

import java.util.Locale;

/**
 * 厂商后台管理/自启动与 Shizuku 引导文案。
 *
 * 不直接依赖 Android API，便于在纯 JVM 测试里覆盖各厂商映射。
 * 自启动入口随系统版本变化很大：优先尝试可解析的厂商 Activity，失败后由调用方
 * 退回应用详情页，不假设某个入口一定存在。
 */
public final class VendorHints {

    public static final String COLOROS = "coloros";
    public static final String HYPEROS = "hyperos";
    public static final String EMUI = "emui";
    public static final String ORIGINOS = "originos";
    public static final String ONEUI = "oneui";
    public static final String FLYME = "flyme";
    public static final String GENERIC = "generic";

    private static final String[] NONE = new String[0];

    private VendorHints() {}

    public static String familyFor(String manufacturer, String brand) {
        String s = ((manufacturer == null ? "" : manufacturer) + " "
                + (brand == null ? "" : brand)).toLowerCase(Locale.ROOT);
        if (s.contains("xiaomi") || s.contains("redmi") || s.contains("poco")) return HYPEROS;
        if (s.contains("huawei") || s.contains("honor") || s.contains("hihonor")) return EMUI;
        if (s.contains("vivo") || s.contains("iqoo")) return ORIGINOS;
        if (s.contains("oppo") || s.contains("oneplus") || s.contains("realme")
                || s.contains("oplus") || s.contains("coloros")) return COLOROS;
        if (s.contains("samsung")) return ONEUI;
        if (s.contains("meizu")) return FLYME;
        return GENERIC;
    }

    public static String familyLabel(String family) {
        if (COLOROS.equals(family)) return "ColorOS / 一加 / realme";
        if (HYPEROS.equals(family)) return "小米 HyperOS / MIUI";
        if (EMUI.equals(family)) return "华为 / 荣耀";
        if (ORIGINOS.equals(family)) return "vivo / iQOO";
        if (ONEUI.equals(family)) return "三星 One UI";
        if (FLYME.equals(family)) return "魅族 Flyme";
        return "Android 通用";
    }

    public static String autostartInstructions(String family, String appLabel) {
        String app = appLabel == null || appLabel.isEmpty() ? "DeepSeek Harness" : appLabel;
        if (COLOROS.equals(family)) {
            return "设置 → 应用 → 应用管理 → " + app
                    + " → 耗电管理 / 应用启动管理 → 允许自启动、允许后台活动";
        }
        if (HYPEROS.equals(family)) {
            return "设置 → 应用设置 → 应用管理 → " + app
                    + " → 自启动，并把省电策略设为「无限制」，允许后台运行；最近任务里可长按 " + app + " 卡片加锁";
        }
        if (EMUI.equals(family)) {
            return "设置 → 应用 → 应用启动管理 → " + app
                    + " → 关闭自动管理，允许自启动、关联启动、后台活动";
        }
        if (ORIGINOS.equals(family)) {
            return "设置 → 应用与权限 → 应用管理 → " + app
                    + " → 权限 → 自启动 / 后台高耗电 → 允许";
        }
        if (ONEUI.equals(family)) {
            return "设置 → 应用 → " + app + " → 电池 → 不受限制；设备维护 → 电池 → 后台使用限制 → 从不休眠的应用里加入 "
                    + app;
        }
        if (FLYME.equals(family)) {
            return "手机管家 → 权限管理 → 后台管理 → " + app
                    + " → 允许后台运行；并在应用管理中允许自启动";
        }
        return "设置 → 应用 → " + app
                + " → 电池 / 后台 → 允许后台活动；若有手机管家 / 安全中心，再在其中允许自启动和后台运行";
    }

    /** 各厂商常见的自启动/后台管理页面；解析不到时调用方继续尝试下一个入口。 */
    public static String[] autostartComponents(String family) {
        if (COLOROS.equals(family)) {
            return new String[] {
                    "com.oplus.safecenter/com.oplus.safecenter.permission.startup.StartupAppListActivity",
                    "com.coloros.safecenter/com.coloros.safecenter.permission.startup.StartupAppListActivity"
            };
        }
        if (HYPEROS.equals(family)) {
            return new String[] {
                    "com.miui.securitycenter/com.miui.permcenter.autostart.AutoStartManagementActivity"
            };
        }
        if (EMUI.equals(family)) {
            return new String[] {
                    "com.huawei.systemmanager/com.huawei.systemmanager.appcontrol.activity.StartupAppControlActivity",
                    "com.huawei.systemmanager/com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity",
                    "com.hihonor.systemmanager/com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity"
            };
        }
        if (ORIGINOS.equals(family)) {
            return new String[] {
                    "com.vivo.permissionmanager/com.vivo.permissionmanager.activity.BgStartUpManagerActivity",
                    "com.iqoo.secure/com.iqoo.secure.ui.phoneoptimize.BgStartUpManager",
                    "com.iqoo.secure/com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity"
            };
        }
        if (FLYME.equals(family)) {
            return new String[] {
                    "com.meizu.safe/com.meizu.safe.permission.SmartBGActivity"
            };
        }
        return NONE;
    }

    public static String shizukuHint(String family) {
        if (HYPEROS.equals(family)) {
            return "小米 / Redmi：若系统拦截授权弹窗，可在开发者选项打开「USB 调试（安全设置）」并保持无线调试开启；也可以直接在 Shizuku 应用的「已授权的应用」里手动打开本应用。";
        }
        if (COLOROS.equals(family)) {
            return "ColorOS / 一加 / realme 可能拦截授权弹窗；请直接在 Shizuku 应用的「已授权的应用」里手动打开本应用。";
        }
        if (EMUI.equals(family)) {
            return "华为 / 荣耀：请先允许 Shizuku 自启动和后台运行，再在 Shizuku 应用里手动授权。";
        }
        if (ORIGINOS.equals(family)) {
            return "vivo / iQOO：请在 i 管家允许 Shizuku 和本应用后台运行，再在 Shizuku 应用里手动授权。";
        }
        return "部分系统会拦截或延迟 Shizuku 的授权弹窗；请直接在 Shizuku 应用的「已授权的应用」里手动打开本应用。";
    }
}

package com.deepseek.harness.app;

import com.deepseek.harness.bridge.SystemBridge;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * 3181 别名口（APP_A11Y_PORT）只保留旧插件/旧工具真正用到的命名空间。
 *
 * 旧壳里 3181 是无障碍服务的独立桥；迁到新壳后曾把 3081 的完整路由集整份挂上去，
 * 等于多开一个能 /shell、/schedule 的全量监听口。这里按现有调用方收窄：
 *  - dsh-tool-accessibility：/status /dump* /tap /input /back /home /scroll /screenshot /swipe
 *    /hold /touch* /gesture
 *  - dsh-tool-nfc：/nfc*
 *  - dsh-tool-accessibility 与 dsh-life：/notifications*
 *  - dsh-native-command：/open-file
 *  - lan-mesh.js：/clipboard
 *  - dsh-plugin-turn-notify、doctor：/status
 * 已迁完的旧调用方改走 3081；此清单只做兼容，不再随 3081 新增路由自动扩大。
 */
public final class LegacyAliasPolicy {

    private static final Set<String> PREFIXES = new HashSet<String>(Arrays.asList(
            "/status",
            "/accessibility", "/dump", "/dump-display", "/tap", "/input", "/back", "/home",
            "/scroll", "/screenshot", "/swipe", "/hold", "/touch", "/touch-release",
            "/touch-status", "/gesture", "/selfbuild-ping",
            "/notify", "/notifications", "/notifications-wait",
            "/notifications-clear", "/notifications-status",
            "/nfc", "/nfc-status", "/nfc-arm", "/nfc-last", "/nfc-history", "/nfc-clear",
            "/clipboard", "/open-file"
    ));

    private LegacyAliasPolicy() {}

    public static boolean accepts(String prefix) {
        return prefix != null && PREFIXES.contains(prefix);
    }

    public static List<SystemBridge.Registration> filter(List<SystemBridge.Registration> all) {
        List<SystemBridge.Registration> out = new ArrayList<SystemBridge.Registration>();
        if (all == null) return out;
        for (int i = 0; i < all.size(); i++) {
            SystemBridge.Registration r = all.get(i);
            if (r != null && accepts(r.prefix())) out.add(r);
        }
        return out;
    }

    public static String[] prefixes() {
        return PREFIXES.toArray(new String[PREFIXES.size()]);
    }
}

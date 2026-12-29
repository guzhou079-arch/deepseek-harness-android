package com.deepseek.harness.platform;

import java.util.LinkedHashSet;

/** 只生成固定动作和整型参数，不把输入文本、键名或自由格式的参数交给 shell。 */
final class CuaInputPolicy {
    private CuaInputPolicy() {}

    // 只读版本的历史授权不自动升级为控制授权；身份按应用+签名绑定，主屏与虚拟屏共用同一授权。
    static String authorizationId(String pkg, String signer) {
        return CuaIdentity.authorizationId("virtual-input-v1:" + pkg, signer);
    }

    /** 多个 NativeClient 共用一个入口。取消可能早于原请求到达，保留近期编号而不保留输入数据。 */
    static final class Gate {
        // 到达延迟上限与一次动作的活跃上限分开：启动确认需要数秒，不能按 5 秒判过期。
        private static final long ISSUED_WINDOW_MS = 5000L;
        private static final long ACTIVE_WINDOW_MS = 20000L;
        private final LinkedHashSet<String> recent = new LinkedHashSet<String>();
        private String active;
        private boolean cancelled;
        private long started;

        synchronized String begin(String id, long issuedAt, long now) {
            if (recent.contains(id) || issuedAt < now - ISSUED_WINDOW_MS || issuedAt > now + 1000) return "NATIVE_CANCELLED";
            if (active != null) return "NATIVE_BUSY";
            remember(id);
            active = id;
            started = issuedAt;
            cancelled = false;
            return null;
        }

        synchronized void cancel(String id) {
            remember(id);
            if (id.equals(active)) cancelled = true;
        }

        synchronized boolean ready(long now) {
            return active != null && !cancelled && started <= now + 1000 && started >= now - ACTIVE_WINDOW_MS;
        }

        synchronized void end() { active = null; }

        private void remember(String id) {
            recent.add(id);
            if (recent.size() > 256) recent.remove(recent.iterator().next());
        }
    }

    /**
     * @param id 目标 display；0 是主屏，大于 0 必须是当前核心拥有的虚拟屏
     * @param current 当前 DSH 虚拟屏 id，没有时为 -1（主屏不依赖它）
     */
    static boolean matches(int id, int current, String pkg, String signer, String authorizationId, Boolean locked) {
        return id >= 0 && (id == 0 || id == current) && Boolean.FALSE.equals(locked)
                && pkg != null && pkg.matches("[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z][A-Za-z0-9_]*)+")
                && signer != null && signer.matches("[a-f0-9]{64}")
                && authorizationId(pkg, signer).equals(authorizationId);
    }

    /**
     * 应用当前可操作的前台窗口：主屏优先，其次是当前 DSH 虚拟屏；其他/陈旧显示不算。
     * @param foregroundDisplays 该应用处于前台的 display id 列表
     * @param currentVirtual 当前 DSH 虚拟屏 id，没有时为 -1
     * @return windowId；没有可操作前台窗口时返回 null
     */
    static String operableWindow(int[] foregroundDisplays, int currentVirtual) {
        if (foregroundDisplays == null) return null;
        for (int i = 0; i < foregroundDisplays.length; i++) {
            if (foregroundDisplays[i] == 0) return "display:0";
        }
        if (currentVirtual > 0) {
            for (int i = 0; i < foregroundDisplays.length; i++) {
                if (foregroundDisplays[i] == currentVirtual) return "display:" + currentVirtual;
            }
        }
        return null;
    }

    /** getApp 的 running：只有前台窗口可直接操作才为 true；后台进程一律走上游 launchApp。 */
    static boolean getAppRunning(int[] foregroundDisplays, int currentVirtual) {
        return operableWindow(foregroundDisplays, currentVirtual) != null;
    }

    /** getApp 的目标/启动窗口：没有可操作前台窗口时指向主屏，供上游自动 launchApp 使用。 */
    static String getAppWindow(int[] foregroundDisplays, int currentVirtual) {
        String operable = operableWindow(foregroundDisplays, currentVirtual);
        return operable != null ? operable : "display:0";
    }

    static String launch(int display, String pkg, String component) {
        if (display < 0 || component == null || !component.startsWith(pkg + "/")
                || !component.matches("[A-Za-z0-9_.]+/[A-Za-z0-9_.$]+")) {
            throw new IllegalArgumentException("启动目标无效");
        }
        if (display == 0) return "/system/bin/am start -n '" + component + "'";
        return "/system/bin/am start --display " + display
                + " --activity-exclude-from-recents -n '" + component + "'";
    }

    /** 主屏没有明确 launcher 组件时用包名+LAUNCHER 意图交由系统解析；虚拟屏不走这条。 */
    static String launchPackage(int display, String pkg) {
        if (display != 0 || pkg == null || !pkg.matches("[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z][A-Za-z0-9_]*)+")) {
            throw new IllegalArgumentException("启动目标无效");
        }
        return "/system/bin/am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p '" + pkg + "'";
    }

    static int required(CuaParams p, String field, int min, int max) {
        if (p.integer(field) == null) throw new IllegalArgumentException(field + " 缺失");
        return p.limit(field, min, min, max);
    }

    static String input(int display, int width, int height, CuaParams p) {
        if (display < 0 || width <= 0 || height <= 0) throw new IllegalArgumentException("显示或窗口不可用");
        String prefix = "/system/bin/input -d " + display + " ";
        String method = p.str("action");
        if ("pressKey".equals(method)) {
            String key = p.str("key");
            String[] keys = {"back", "enter", "backspace", "tab", "arrowup", "arrowdown", "arrowleft", "arrowright"};
            int[] codes = {4, 66, 67, 61, 19, 20, 21, 22};
            for (int i = 0; i < keys.length; i++) {
                if (keys[i].equals(key)) return prefix + "keyevent " + codes[i];
            }
            throw new IllegalArgumentException("不支持的按键");
        }
        int x = required(p, "x", 0, width - 1);
        int y = required(p, "y", 0, height - 1);
        String start = x + " " + y;
        if ("click".equals(method)) {
            int ms = p.limit("holdMs", 0, 0, 5000);
            return prefix + (ms == 0 ? "tap " + start : "swipe " + start + " " + start + " " + ms);
        }
        if (!"drag".equals(method)) throw new IllegalArgumentException("不支持的手势");
        return prefix + "swipe " + start + " " + required(p, "toX", 0, width - 1) + " "
                + required(p, "toY", 0, height - 1) + " " + required(p, "durationMs", 1, 5000);
    }

    /** 没有可信选区时不以整段覆盖冒充插入。 */
    static String insert(String old, int start, int end, String text) {
        if (old.isEmpty() && start == -1 && end == -1) return text;
        if (start < 0 || end < 0 || start > old.length() || end > old.length()) return null;
        if (splitsPair(old, start) || splitsPair(old, end)) return null;
        return old.substring(0, Math.min(start, end)) + text + old.substring(Math.max(start, end));
    }

    private static boolean splitsPair(String text, int index) {
        return index > 0 && index < text.length() && Character.isSurrogatePair(text.charAt(index - 1), text.charAt(index));
    }
}

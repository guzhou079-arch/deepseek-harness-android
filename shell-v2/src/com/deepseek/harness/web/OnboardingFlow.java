package com.deepseek.harness.web;

/**
 * 首次引导的段表与流转规则（纯 Java，不依赖 Android）。
 *
 * 为什么把顺序/跳过规则独立出来：首启既要保证「首屏一键进聊天」，又要在任意一段能断点续跑；
 * 这些规则不该散在 Activity 的点击回调里，否则加段或改跳过语义时很容易两边对不上。
 */
public final class OnboardingFlow {

    public static final String INIT = "init";
    public static final String AUTOMATION = "automation";
    public static final String BACKGROUND = "background";
    public static final String OPTIONAL = "optional";
    public static final String SELFCHECK = "selfcheck";
    public static final String DONE = "done";
    /** 跳过全部时写入 onboarding_skipped_segments 的哨兵值。 */
    public static final String SKIP_ALL = "all";

    private static final String[] SEGMENTS = {
            INIT, AUTOMATION, BACKGROUND, OPTIONAL, SELFCHECK
    };

    private OnboardingFlow() {}

    public static int count() { return SEGMENTS.length; }

    /** 越界返回 null；调用方自己决定回退，段表本身不猜。 */
    public static String segmentAt(int index) {
        if (index < 0 || index >= SEGMENTS.length) return null;
        return SEGMENTS[index];
    }

    /** 返回副本，避免调用方改动段表。 */
    public static String[] segments() { return SEGMENTS.clone(); }

    public static int indexOf(String step) {
        if (step == null) return -1;
        for (int i = 0; i < SEGMENTS.length; i++) {
            if (SEGMENTS[i].equals(step)) return i;
        }
        return -1;
    }

    public static boolean isSegment(String step) { return indexOf(step) >= 0; }

    /**
     * 把持久化里的 step 收拢到当前段表：未知/空值回到首段，done 保持终态。
     * 未知值来自旧版本或损坏的 prefs，不能让它停在没有渲染分支的段上。
     */
    public static String normalizeStep(String step) {
        if (DONE.equals(step)) return DONE;
        return isSegment(step) ? step : INIT;
    }

    /** 没有 done 标记时的续跑落点：done 本身不是可显示段，缺失或损坏都从首段重来。 */
    public static String resumeStep(String step) {
        return isSegment(step) ? step : INIT;
    }

    public static String startStep() { return INIT; }

    /** 未知 step 回到首段而不是跳过首段；done 再点下一步仍是 done。 */
    public static String next(String step) {
        if (DONE.equals(step)) return DONE;
        int i = indexOf(step);
        if (i < 0) return INIT;
        return i >= SEGMENTS.length - 1 ? DONE : SEGMENTS[i + 1];
    }

    public static String previous(String step) {
        if (DONE.equals(step)) return null;
        int i = indexOf(step);
        return i <= 0 ? null : SEGMENTS[i - 1];
    }

    public static boolean canGoBack(String step) { return previous(step) != null; }

    /** 只有中间三段有「跳过本段」；首段用「先只聊天」，自检用「进入聊天」。 */
    public static boolean canSkipSegment(String step) {
        return AUTOMATION.equals(step) || BACKGROUND.equals(step) || OPTIONAL.equals(step);
    }

    /**
     * 某段左下退出动作的落点：首段「先只聊天」直接完成，中间段跳到下一段，
     * 自检「进入聊天」完成。只有明确的进入/跳过动作才会走到 done。
     */
    public static String exitStep(String step) {
        if (canSkipSegment(step)) return next(step);
        return DONE;
    }

    /** 完成标记：只有明确点了进入或跳过才为 true。 */
    public static boolean shouldShow(boolean done) { return !done; }

    /**
     * 只在首次安装的版本上展示：覆盖安装/更新会刷新 lastUpdateTime，使其晚于 firstInstallTime；
     * 新装（或卸载重装）两者同值。不看版本名，也不写 done。
     */
    public static boolean isFirstInstall(long firstInstallTime, long lastUpdateTime) {
        return lastUpdateTime <= firstInstallTime;
    }

    /** 首段「先只聊天」一次点击即进入聊天，不经过后面四段。 */
    public static int tapsFromFirstToChat() { return 1; }

    /** 记录主动跳过的段；只接受中间三段，跳过全部由哨兵值 all 表示。 */
    public static String addSkipped(String csv, String segment) {
        if (SKIP_ALL.equals(segment) || SKIP_ALL.equals(csv)) return SKIP_ALL;
        if (!canSkipSegment(segment)) return csv == null ? "" : csv.trim();
        return addToken(csv, segment);
    }

    /** 手动确认的不可实探项（如厂商自启动）；与真实授权状态严格分开。 */
    public static String addManualAck(String csv, String ack) {
        if (ack == null) return csv == null ? "" : csv.trim();
        String token = ack.trim();
        if (token.length() == 0 || SKIP_ALL.equals(token)) return csv == null ? "" : csv.trim();
        return addToken(csv, token);
    }

    public static boolean containsToken(String csv, String token) {
        if (csv == null || token == null || token.length() == 0) return false;
        String[] parts = csv.split(",");
        for (int i = 0; i < parts.length; i++) {
            if (token.equals(parts[i].trim())) return true;
        }
        return false;
    }

    private static String addToken(String csv, String token) {
        String base = csv == null ? "" : csv.trim();
        if (containsToken(base, token)) return base;
        return base.length() == 0 ? token : base + "," + token;
    }
}

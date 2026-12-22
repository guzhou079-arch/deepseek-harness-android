package com.deepseek.harness.web;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;

import com.deepseek.harness.app.EnginePorts;
import com.deepseek.harness.diag.FaultRecorder;

/**
 * 首次引导进度的持久化（dsh_prefs 的 onboarding_* 键）。
 *
 * 为什么只存进度不存权限：系统授权随时会被撤销、服务会被系统杀，权限状态必须每次实探；
 * 这里只记录手动选择（完成 / 已跳过 / 手动确认）用于断点续跑与诊断。
 * 写操作用 commit()：只在切段与完成时写，次数很少，完成标记不能因进程被杀而丢。
 */
public final class OnboardingState {

    public static final int SCHEMA = 1;

    public static final String KEY_SCHEMA = "onboarding_schema";
    public static final String KEY_DONE = "onboarding_done";
    public static final String KEY_STEP = "onboarding_step";
    public static final String KEY_SKIPPED = "onboarding_skipped_segments";
    public static final String KEY_MANUAL_ACKS = "onboarding_manual_acks";
    public static final String KEY_STARTED_AT = "onboarding_started_at";
    public static final String KEY_UPDATED_AT = "onboarding_updated_at";
    public static final String KEY_LAST_VERSION = "onboarding_last_version";

    /** 厂商自启动/后台管理的“手动确认”标记；不代表真实授权。 */
    public static final String ACK_AUTOSTART = "autostart";

    private OnboardingState() {}

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(EnginePorts.PREFS, Context.MODE_PRIVATE);
    }

    /** 唯一首启判据：只给首次安装的版本看；读取失败按已完成处理，避免启动时被引导反复拦住。 */
    public static boolean shouldShow(Context ctx) {
        if (ctx == null) return false;
        try {
            if (!OnboardingFlow.shouldShow(prefs(ctx).getBoolean(KEY_DONE, false))) return false;
            PackageInfo pi = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            return OnboardingFlow.isFirstInstall(pi.firstInstallTime, pi.lastUpdateTime);
        } catch (Throwable t) {
            FaultRecorder.logEvent(ctx, "ONBOARD", "state read failed: " + t);
            return false;
        }
    }

    public static boolean isDone(Context ctx) {
        try {
            return prefs(ctx).getBoolean(KEY_DONE, false);
        } catch (Throwable t) {
            return false;
        }
    }

    /** 断点续跑落点：未知值或孤立的 done 都回首段。 */
    public static String savedStep(Context ctx) {
        if (ctx == null) return OnboardingFlow.startStep();
        try {
            return OnboardingFlow.resumeStep(prefs(ctx).getString(KEY_STEP, OnboardingFlow.startStep()));
        } catch (Throwable t) {
            FaultRecorder.logEvent(ctx, "ONBOARD", "step read failed: " + t);
            return OnboardingFlow.startStep();
        }
    }

    public static String skippedSegments(Context ctx) {
        try {
            return prefs(ctx).getString(KEY_SKIPPED, "");
        } catch (Throwable t) {
            return "";
        }
    }

    public static String manualAcks(Context ctx) {
        try {
            return prefs(ctx).getString(KEY_MANUAL_ACKS, "");
        } catch (Throwable t) {
            return "";
        }
    }

    public static String lastVersion(Context ctx) {
        try {
            return prefs(ctx).getString(KEY_LAST_VERSION, "");
        } catch (Throwable t) {
            return "";
        }
    }

    public static long startedAt(Context ctx) {
        try {
            return prefs(ctx).getLong(KEY_STARTED_AT, 0L);
        } catch (Throwable t) {
            return 0L;
        }
    }

    /** 进入引导时写 schema / started_at / last_version；已存在的 step 不覆盖，保证续跑。 */
    public static void begin(Context ctx) {
        if (ctx == null) return;
        try {
            SharedPreferences sp = prefs(ctx);
            long now = System.currentTimeMillis();
            SharedPreferences.Editor e = sp.edit();
            fillBase(ctx, sp, e, now);
            if (!sp.contains(KEY_STEP)) e.putString(KEY_STEP, OnboardingFlow.startStep());
            commit(ctx, e, "begin");
        } catch (Throwable t) {
            log(ctx, "begin", t);
        }
    }

    /** 切段时写 step；done 由 markDone/skipAll 单独写，避免只写 step 造成“已完成却被重弹”。 */
    public static void saveStep(Context ctx, String step) {
        if (ctx == null) return;
        String normalized = OnboardingFlow.normalizeStep(step);
        if (OnboardingFlow.DONE.equals(normalized)) return;
        try {
            SharedPreferences sp = prefs(ctx);
            SharedPreferences.Editor e = sp.edit();
            e.putString(KEY_STEP, normalized);
            e.putLong(KEY_UPDATED_AT, System.currentTimeMillis());
            if (sp.getInt(KEY_SCHEMA, 0) < SCHEMA) e.putInt(KEY_SCHEMA, SCHEMA);
            if (sp.getLong(KEY_STARTED_AT, 0L) == 0L) e.putLong(KEY_STARTED_AT, System.currentTimeMillis());
            commit(ctx, e, "saveStep");
        } catch (Throwable t) {
            log(ctx, "saveStep", t);
        }
    }

    /** 进入聊天 / 先只聊天：只有明确点了进入才写 done。 */
    public static void markDone(Context ctx) {
        if (ctx == null) return;
        try {
            SharedPreferences sp = prefs(ctx);
            long now = System.currentTimeMillis();
            SharedPreferences.Editor e = sp.edit();
            e.putBoolean(KEY_DONE, true);
            e.putString(KEY_STEP, OnboardingFlow.DONE);
            fillBase(ctx, sp, e, now);
            commit(ctx, e, "markDone");
        } catch (Throwable t) {
            log(ctx, "markDone", t);
        }
    }

    /** 跳过全部：done + skipped=all；已记录的手动确认保留（它记录的是手动意愿）。 */
    public static void skipAll(Context ctx) {
        if (ctx == null) return;
        try {
            SharedPreferences sp = prefs(ctx);
            long now = System.currentTimeMillis();
            SharedPreferences.Editor e = sp.edit();
            e.putBoolean(KEY_DONE, true);
            e.putString(KEY_STEP, OnboardingFlow.DONE);
            e.putString(KEY_SKIPPED, OnboardingFlow.SKIP_ALL);
            fillBase(ctx, sp, e, now);
            commit(ctx, e, "skipAll");
        } catch (Throwable t) {
            log(ctx, "skipAll", t);
        }
    }

    /** 跳过本段：记录段 id 并推进到下一段；只接受中间三段。 */
    public static void skipSegment(Context ctx, String segment) {
        if (ctx == null || !OnboardingFlow.canSkipSegment(segment)) return;
        try {
            SharedPreferences sp = prefs(ctx);
            String csv = OnboardingFlow.addSkipped(sp.getString(KEY_SKIPPED, ""), segment);
            SharedPreferences.Editor e = sp.edit();
            e.putString(KEY_SKIPPED, csv);
            e.putString(KEY_STEP, OnboardingFlow.next(segment));
            e.putLong(KEY_UPDATED_AT, System.currentTimeMillis());
            commit(ctx, e, "skipSegment");
        } catch (Throwable t) {
            log(ctx, "skipSegment", t);
        }
    }

    /** 记录“手动确认”（不可实探的厂商项）；不改 done，也不被当成真实授权。 */
    public static void markManualAck(Context ctx, String ack) {
        if (ctx == null) return;
        try {
            SharedPreferences sp = prefs(ctx);
            String csv = OnboardingFlow.addManualAck(sp.getString(KEY_MANUAL_ACKS, ""), ack);
            SharedPreferences.Editor e = sp.edit();
            e.putString(KEY_MANUAL_ACKS, csv);
            e.putLong(KEY_UPDATED_AT, System.currentTimeMillis());
            commit(ctx, e, "markManualAck");
        } catch (Throwable t) {
            log(ctx, "markManualAck", t);
        }
    }

    /** 开始/完成时补齐结构版本、起始时间与版本名（仅诊断，不参与首启判断）。 */
    private static void fillBase(Context ctx, SharedPreferences sp, SharedPreferences.Editor e, long now) {
        if (sp.getInt(KEY_SCHEMA, 0) < SCHEMA) e.putInt(KEY_SCHEMA, SCHEMA);
        if (sp.getLong(KEY_STARTED_AT, 0L) == 0L) e.putLong(KEY_STARTED_AT, now);
        e.putLong(KEY_UPDATED_AT, now);
        String version = appVersion(ctx);
        if (version.length() > 0) e.putString(KEY_LAST_VERSION, version);
    }

    private static String appVersion(Context ctx) {
        try {
            PackageInfo pi = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            return pi.versionName == null ? "" : pi.versionName;
        } catch (Throwable t) {
            return "";
        }
    }

    private static void commit(Context ctx, SharedPreferences.Editor e, String op) {
        try {
            if (!e.commit()) FaultRecorder.logEvent(ctx, "ONBOARD", "pref commit returned false: " + op);
        } catch (Throwable t) {
            FaultRecorder.logEvent(ctx, "ONBOARD", "pref commit failed " + op + ": " + t);
        }
    }

    private static void log(Context ctx, String op, Throwable t) {
        try {
            FaultRecorder.logEvent(ctx, "ONBOARD", "state " + op + " failed: " + t);
        } catch (Throwable ignored) {}
    }
}

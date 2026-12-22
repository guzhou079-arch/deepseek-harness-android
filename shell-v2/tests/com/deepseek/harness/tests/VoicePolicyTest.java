package com.deepseek.harness.tests;

import com.deepseek.harness.platform.DumpDisplayQuery;
import com.deepseek.harness.platform.MediaButtonPolicy;
import com.deepseek.harness.platform.VoiceRoutePolicy;
import com.deepseek.harness.platform.VoiceWakePolicy;
import com.deepseek.harness.platform.WakeWordMatcher;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * H07 纯逻辑回归：热词匹配（含同音扩展/最长优先）、连续唤醒的重试状态机、
 * 耳机键触发策略、/voice /tts 参数解析、/dump-display 的 display 参数解析。
 * 不依赖 android.jar（proot JDK17 直接跑）。
 */
public final class VoicePolicyTest {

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

    private static Map<String, Object> body(Object... kv) {
        Map<String, Object> map = new LinkedHashMap<String, Object>();
        for (int i = 0; i + 1 < kv.length; i += 2) {
            map.put(String.valueOf(kv[i]), kv[i + 1]);
        }
        return map;
    }

    public static void main(String[] args) {
        wakeWordMatcher();
        wakePolicy();
        mediaButton();
        routeParams();
        dumpDisplayParam();
        System.out.println("VoicePolicyTest: " + checks + " checks, " + (failed == 0 ? "ALL PASS" : failed + " FAILED"));
        if (failed != 0) System.exit(1);
    }

    private static void wakeWordMatcher() {
        WakeWordMatcher def = new WakeWordMatcher(VoiceWakePolicy.DEFAULT_WAKE_WORDS);
        WakeWordMatcher.Match m = def.match("小鲸鱼，帮我查天气");
        check(m != null, "default wake word matched");
        if (m != null) {
            eq("小鲸鱼", m.wakeWord, "wake word");
            eq("帮我查天气", m.command, "command after full-width comma");
            check(m.hasCommand, "has command");
        }
        WakeWordMatcher.Match only = def.match("  小鲸鱼  ");
        check(only != null && !only.hasCommand, "wake word only -> no command");
        eq("", only == null ? null : only.command, "empty command");
        WakeWordMatcher.Match lower = def.match("DeepSeek 今天天气");
        check(lower != null, "english wake word case-insensitive");
        if (lower != null) {
            eq("deepseek", lower.wakeWord, "english alias lowercase");
            eq("今天天气", lower.command, "english command");
        }
        WakeWordMatcher.Match homophone = def.match("小金鱼：打开微信");
        check(homophone != null, "homophone alias matched");
        if (homophone != null) {
            eq("打开微信", homophone.command, "homophone command strips colon");
        }
        // 最长优先：不能在“小鲸鱼”里先命中“小鲸”把“鱼”留进指令
        WakeWordMatcher.Match longest = def.match("小鲸鱼帮我查天气");
        check(longest != null && "小鲸鱼".equals(longest.wakeWord), "longest alias wins");
        eq("帮我查天气", longest == null ? null : longest.command, "longest alias keeps command intact");
        check(def.match("今天天气不错") == null, "no wake word -> null");
        check(def.match("") == null, "empty text -> null");
        check(def.match(null) == null, "null text -> null");

        WakeWordMatcher custom = new WakeWordMatcher("阿光, 小鲸鱼");
        WakeWordMatcher.Match c = custom.match("阿光 在吗");
        check(c != null, "custom wake word matched");
        if (c != null) {
            eq("阿光", c.wakeWord, "custom wake word");
            eq("在吗", c.command, "custom command");
        }
        check(custom.match("小鲸鱼，你好") != null, "second custom word matched");
        check(custom.match("今天天气") == null, "custom no match");
        check(!custom.aliases().isEmpty(), "aliases exposed");
        check(new WakeWordMatcher("").aliases().isEmpty(), "empty wake words no aliases");
        eq("", new WakeWordMatcher("").wakeWords(), "matcher keeps input as-is; defaults live in policy");

        eq(VoiceWakePolicy.DEFAULT_WAKE_WORDS, VoiceWakePolicy.normalizeWakeWords(null), "normalize null");
        eq(VoiceWakePolicy.DEFAULT_WAKE_WORDS, VoiceWakePolicy.normalizeWakeWords("   "), "normalize blank");
        eq("阿光,小鲸鱼", VoiceWakePolicy.normalizeWakeWords(" 阿光,小鲸鱼 "), "normalize trims");
        eq("dsh_prefs", VoiceWakePolicy.PREFS, "legacy prefs file");
        eq("voice_hotword_enabled", VoiceWakePolicy.PREF_HOTWORD_ENABLED, "legacy hotword pref key");
        eq("voice_wake_words", VoiceWakePolicy.PREF_WAKE_WORDS, "legacy wake words pref key");
        eq("小鲸鱼,DeepSeek", VoiceWakePolicy.DEFAULT_WAKE_WORDS, "legacy default wake words");
    }

    private static void wakePolicy() {
        check(VoiceWakePolicy.shouldStartStandby(true, false, false), "standby ok");
        check(!VoiceWakePolicy.shouldStartStandby(false, false, false), "standby hotword off");
        check(!VoiceWakePolicy.shouldStartStandby(true, true, false), "standby already listening");
        check(!VoiceWakePolicy.shouldStartStandby(true, false, true), "standby while speaking");

        eq(300L, VoiceWakePolicy.restartDelayAfterResult(true, false), "restart 300 after result");
        eq(300L, VoiceWakePolicy.RESTART_AFTER_RESULT_MS, "restart constant");
        eq(-1L, VoiceWakePolicy.restartDelayAfterResult(true, true), "no restart while speaking");
        eq(-1L, VoiceWakePolicy.restartDelayAfterResult(false, false), "no restart hotword off");

        check(VoiceWakePolicy.shouldResumeAfterTts(true, false), "resume after tts");
        check(!VoiceWakePolicy.shouldResumeAfterTts(true, true), "no resume while listening");
        check(!VoiceWakePolicy.shouldResumeAfterTts(false, false), "no resume hotword off");
        eq(300L, VoiceWakePolicy.restartDelayAfterCancel(true), "restart after cancel");
        eq(-1L, VoiceWakePolicy.restartDelayAfterCancel(false), "no restart after cancel when off");

        VoiceWakePolicy.ErrorPlan silence =
                VoiceWakePolicy.planError(VoiceWakePolicy.ERROR_NO_MATCH, 4);
        eq(VoiceWakePolicy.ErrorKind.SILENCE, silence.kind, "no-match kind");
        eq(150L, silence.delayMs, "no-match retry 150");
        eq(0, silence.nextConsecutiveErrors, "no-match resets consecutive errors");
        check(!silence.recreateRecognizer, "no-match keeps recognizer");
        eq(VoiceWakePolicy.ErrorKind.SILENCE,
                VoiceWakePolicy.planError(VoiceWakePolicy.ERROR_SPEECH_TIMEOUT, 2).kind, "timeout silent");

        VoiceWakePolicy.ErrorPlan busy1 =
                VoiceWakePolicy.planError(VoiceWakePolicy.ERROR_CLIENT, 0);
        eq(VoiceWakePolicy.ErrorKind.BUSY, busy1.kind, "client error busy kind");
        eq(500L, busy1.delayMs, "first busy backoff 500");
        eq(1, busy1.nextConsecutiveErrors, "first busy increments");
        check(busy1.recreateRecognizer, "busy recreates recognizer");
        VoiceWakePolicy.ErrorPlan busy2 =
                VoiceWakePolicy.planError(VoiceWakePolicy.ERROR_RECOGNIZER_BUSY, 1);
        eq(1000L, busy2.delayMs, "second busy backoff 1000");
        eq(2, busy2.nextConsecutiveErrors, "second busy increments");
        VoiceWakePolicy.ErrorPlan capped =
                VoiceWakePolicy.planError(VoiceWakePolicy.ERROR_CLIENT, 8);
        eq(3000L, capped.delayMs, "busy backoff capped 3000");
        eq(9, capped.nextConsecutiveErrors, "busy count continues");

        VoiceWakePolicy.ErrorPlan other =
                VoiceWakePolicy.planError(VoiceWakePolicy.ERROR_NETWORK, 3);
        eq(VoiceWakePolicy.ErrorKind.OTHER, other.kind, "network error other kind");
        eq(1000L, other.delayMs, "other retry 1000");
        eq(3, other.nextConsecutiveErrors, "other keeps consecutive count");
        check(!other.recreateRecognizer, "other keeps recognizer");

        // 一次静音错误应把 busy 连续计数归零
        eq(0, VoiceWakePolicy.planError(VoiceWakePolicy.ERROR_SPEECH_TIMEOUT,
                busy2.nextConsecutiveErrors).nextConsecutiveErrors, "silence resets busy chain");
    }

    private static void mediaButton() {
        check(MediaButtonPolicy.isVoiceKey(MediaButtonPolicy.KEYCODE_HEADSETHOOK), "headset hook key");
        check(MediaButtonPolicy.isVoiceKey(MediaButtonPolicy.KEYCODE_MEDIA_PLAY_PAUSE), "play pause key");
        check(MediaButtonPolicy.isVoiceKey(MediaButtonPolicy.KEYCODE_MEDIA_PLAY), "play key");
        check(MediaButtonPolicy.isVoiceKey(MediaButtonPolicy.KEYCODE_MEDIA_PAUSE), "pause key");
        check(!MediaButtonPolicy.isVoiceKey(24), "volume up not voice key");
        check(!MediaButtonPolicy.isVoiceKey(87), "media next not voice key");
        check(!MediaButtonPolicy.isVoiceKey(66), "enter not voice key");
        check(!MediaButtonPolicy.isVoiceKey(26), "power not voice key");

        check(MediaButtonPolicy.shouldTrigger(MediaButtonPolicy.ACTION_DOWN,
                MediaButtonPolicy.KEYCODE_HEADSETHOOK, 0L, 500L), "first hook press triggers");
        check(!MediaButtonPolicy.shouldTrigger(MediaButtonPolicy.ACTION_DOWN,
                MediaButtonPolicy.KEYCODE_HEADSETHOOK, 1000L, 1400L), "within 400ms deduped");
        check(MediaButtonPolicy.shouldTrigger(MediaButtonPolicy.ACTION_DOWN,
                MediaButtonPolicy.KEYCODE_HEADSETHOOK, 1000L, 1401L), "after 400ms triggers again");
        check(!MediaButtonPolicy.shouldTrigger(MediaButtonPolicy.ACTION_UP,
                MediaButtonPolicy.KEYCODE_HEADSETHOOK, 0L, 500L), "key up never triggers");
        check(!MediaButtonPolicy.shouldTrigger(MediaButtonPolicy.ACTION_DOWN,
                24, 0L, 500L), "volume key never triggers");
        check(!MediaButtonPolicy.shouldTrigger(MediaButtonPolicy.ACTION_DOWN,
                MediaButtonPolicy.KEYCODE_MEDIA_PLAY_PAUSE, 0L, 400L), "exactly 400ms not triggered");
    }

    private static void routeParams() {
        eq("trigger", VoiceRoutePolicy.action(body("action", "trigger"), "status"), "body action wins");
        eq("hotword_on", VoiceRoutePolicy.action(body("action", ""), "hotword_on"), "empty body action uses query");
        eq("status", VoiceRoutePolicy.action(null, null), "no action defaults status");
        eq("status", VoiceRoutePolicy.action(body(), ""), "empty query defaults status");
        eq("wakewords", VoiceRoutePolicy.action(body("action", "wakewords"), null), "wakewords action");
        eq("tone", VoiceRoutePolicy.action(body("action", "tone"), null), "tone action parsed");
        eq("tone", VoiceRoutePolicy.action(body(), "tone"), "tone action from query");
        check(VoiceRoutePolicy.isVoiceAction("tone"), "tone in allowed voice actions");
        check(VoiceRoutePolicy.isVoiceAction("wakewords"), "wakewords in allowed voice actions");
        check(!VoiceRoutePolicy.isVoiceAction("bogus"), "unknown voice action rejected by list");
        check(VoiceRoutePolicy.VOICE_ACTION_LIST.contains("tone"), "unknown-action hint lists tone");
        check(VoiceRoutePolicy.isTtsAction("playAudio"), "playAudio in allowed tts actions");
        check(!VoiceRoutePolicy.isTtsAction("tone"), "tone is not a tts action");

        eq("hi", VoiceRoutePolicy.field(body("text", "hi"), "text", "q"), "body text wins");
        eq("q", VoiceRoutePolicy.field(body(), "text", "q"), "missing body field uses query");
        eq("q", VoiceRoutePolicy.field(null, "text", "q"), "null body uses query");
        eq("false", VoiceRoutePolicy.field(body("queue", Boolean.FALSE), "queue", null), "boolean field stringified");
        eq("2", VoiceRoutePolicy.field(body("queue", Long.valueOf(2)), "queue", null), "number field stringified");

        check(VoiceRoutePolicy.truthy("1"), "queue 1");
        check(VoiceRoutePolicy.truthy("true"), "queue true");
        check(VoiceRoutePolicy.truthy("TRUE"), "queue TRUE");
        check(!VoiceRoutePolicy.truthy("0"), "queue 0");
        check(!VoiceRoutePolicy.truthy("false"), "queue false");
        check(!VoiceRoutePolicy.truthy(null), "queue null");
        check(!VoiceRoutePolicy.truthy("yes"), "queue yes");

        eq("小鲸鱼,阿光", VoiceRoutePolicy.wakeWords(body("wakeWords", "小鲸鱼,阿光"), null, null), "wakeWords body");
        eq("阿光", VoiceRoutePolicy.wakeWords(body("wake_words", "阿光"), null, null), "wake_words body");
        eq("query-w", VoiceRoutePolicy.wakeWords(body(), "query-w", null), "query wakeWords");
        eq("query-s", VoiceRoutePolicy.wakeWords(null, null, "query-s"), "query wake_words");
        eq("body-wins", VoiceRoutePolicy.wakeWords(body("wakeWords", "body-wins"), "query", "query-s"), "body wins");
        eq("", VoiceRoutePolicy.wakeWords(null, null, null), "missing wakewords empty");
    }

    private static void dumpDisplayParam() {
        eq(-1, DumpDisplayQuery.displayFilter(null), "display null -> list all");
        eq(-1, DumpDisplayQuery.displayFilter(""), "display empty -> list all");
        eq(2, DumpDisplayQuery.displayFilter("2"), "display 2");
        eq(2, DumpDisplayQuery.displayFilter(" 2 "), "display whitespace");
        eq(2, DumpDisplayQuery.displayFilter("2.9"), "display truncates");
        eq(-1, DumpDisplayQuery.displayFilter("bad"), "display bad -> list all");
        eq(-1, DumpDisplayQuery.displayFilter("-1"), "display -1 -> list all");
        eq(0, DumpDisplayQuery.displayFilter("0"), "display 0 main");
    }
}

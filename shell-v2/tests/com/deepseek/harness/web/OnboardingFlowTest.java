package com.deepseek.harness.web;

/** OnboardingFlow 纯逻辑单测：段顺序、全可跳过、一键进聊天、断点续跑、跳过记录。 */
public final class OnboardingFlowTest {

    private static int checks = 0;
    private static int failures = 0;

    private static void check(String name, boolean ok) {
        checks++;
        if (ok) {
            System.out.println("ok   " + name);
        } else {
            failures++;
            System.out.println("FAIL " + name);
        }
    }

    public static void main(String[] args) {
        check("count is 5", OnboardingFlow.count() == 5);
        check("first segment init", OnboardingFlow.INIT.equals(OnboardingFlow.segmentAt(0)));
        check("second automation", OnboardingFlow.AUTOMATION.equals(OnboardingFlow.segmentAt(1)));
        check("third background", OnboardingFlow.BACKGROUND.equals(OnboardingFlow.segmentAt(2)));
        check("fourth optional", OnboardingFlow.OPTIONAL.equals(OnboardingFlow.segmentAt(3)));
        check("fifth selfcheck", OnboardingFlow.SELFCHECK.equals(OnboardingFlow.segmentAt(4)));
        check("out of range null", OnboardingFlow.segmentAt(-1) == null && OnboardingFlow.segmentAt(5) == null);

        check("index init", OnboardingFlow.indexOf(OnboardingFlow.INIT) == 0);
        check("index selfcheck", OnboardingFlow.indexOf(OnboardingFlow.SELFCHECK) == 4);
        check("index done", OnboardingFlow.indexOf(OnboardingFlow.DONE) == -1);

        check("start step init", OnboardingFlow.INIT.equals(OnboardingFlow.startStep()));
        check("next init -> automation", OnboardingFlow.AUTOMATION.equals(OnboardingFlow.next(OnboardingFlow.INIT)));
        check("next automation -> background", OnboardingFlow.BACKGROUND.equals(OnboardingFlow.next(OnboardingFlow.AUTOMATION)));
        check("next background -> optional", OnboardingFlow.OPTIONAL.equals(OnboardingFlow.next(OnboardingFlow.BACKGROUND)));
        check("next optional -> selfcheck", OnboardingFlow.SELFCHECK.equals(OnboardingFlow.next(OnboardingFlow.OPTIONAL)));
        check("next selfcheck -> done", OnboardingFlow.DONE.equals(OnboardingFlow.next(OnboardingFlow.SELFCHECK)));
        check("next done stays done", OnboardingFlow.DONE.equals(OnboardingFlow.next(OnboardingFlow.DONE)));

        check("prev init is null", OnboardingFlow.previous(OnboardingFlow.INIT) == null);
        check("prev automation -> init", OnboardingFlow.INIT.equals(OnboardingFlow.previous(OnboardingFlow.AUTOMATION)));
        check("prev selfcheck -> optional", OnboardingFlow.OPTIONAL.equals(OnboardingFlow.previous(OnboardingFlow.SELFCHECK)));
        check("prev done is null", OnboardingFlow.previous(OnboardingFlow.DONE) == null);

        check("can go back from init false", !OnboardingFlow.canGoBack(OnboardingFlow.INIT));
        check("can go back from automation", OnboardingFlow.canGoBack(OnboardingFlow.AUTOMATION));
        check("can go back from selfcheck", OnboardingFlow.canGoBack(OnboardingFlow.SELFCHECK));

        check("unknown normalizes to init", OnboardingFlow.INIT.equals(OnboardingFlow.normalizeStep("legacy-step")));
        check("null normalizes to init", OnboardingFlow.INIT.equals(OnboardingFlow.normalizeStep(null)));
        check("empty normalizes to init", OnboardingFlow.INIT.equals(OnboardingFlow.normalizeStep("")));
        check("known step kept", OnboardingFlow.OPTIONAL.equals(OnboardingFlow.normalizeStep(OnboardingFlow.OPTIONAL)));
        check("done kept", OnboardingFlow.DONE.equals(OnboardingFlow.normalizeStep(OnboardingFlow.DONE)));
        check("unknown next returns init", OnboardingFlow.INIT.equals(OnboardingFlow.next("legacy-step")));
        check("resume known step", OnboardingFlow.OPTIONAL.equals(OnboardingFlow.resumeStep(OnboardingFlow.OPTIONAL)));
        check("resume done restarts at init", OnboardingFlow.INIT.equals(OnboardingFlow.resumeStep(OnboardingFlow.DONE)));
        check("resume unknown restarts at init", OnboardingFlow.INIT.equals(OnboardingFlow.resumeStep("legacy-step")));

        check("init not skippable as segment", !OnboardingFlow.canSkipSegment(OnboardingFlow.INIT));
        check("automation skippable", OnboardingFlow.canSkipSegment(OnboardingFlow.AUTOMATION));
        check("background skippable", OnboardingFlow.canSkipSegment(OnboardingFlow.BACKGROUND));
        check("optional skippable", OnboardingFlow.canSkipSegment(OnboardingFlow.OPTIONAL));
        check("selfcheck not skippable as segment", !OnboardingFlow.canSkipSegment(OnboardingFlow.SELFCHECK));

        check("exit init -> done", OnboardingFlow.DONE.equals(OnboardingFlow.exitStep(OnboardingFlow.INIT)));
        check("exit automation -> background", OnboardingFlow.BACKGROUND.equals(OnboardingFlow.exitStep(OnboardingFlow.AUTOMATION)));
        check("exit background -> optional", OnboardingFlow.OPTIONAL.equals(OnboardingFlow.exitStep(OnboardingFlow.BACKGROUND)));
        check("exit optional -> selfcheck", OnboardingFlow.SELFCHECK.equals(OnboardingFlow.exitStep(OnboardingFlow.OPTIONAL)));
        check("exit selfcheck -> done", OnboardingFlow.DONE.equals(OnboardingFlow.exitStep(OnboardingFlow.SELFCHECK)));

        check("one tap from first to chat", OnboardingFlow.tapsFromFirstToChat() == 1);
        check("show when not done", OnboardingFlow.shouldShow(false));
        check("hide when done", !OnboardingFlow.shouldShow(true));
        check("first install build", OnboardingFlow.isFirstInstall(100L, 100L));
        check("update hides onboarding", !OnboardingFlow.isFirstInstall(100L, 200L));
        check("inverted install times treated as first install", OnboardingFlow.isFirstInstall(200L, 100L));

        check("skipped csv add", "automation".equals(OnboardingFlow.addSkipped("", OnboardingFlow.AUTOMATION)));
        check("skipped csv dedupe", "automation".equals(OnboardingFlow.addSkipped("automation", OnboardingFlow.AUTOMATION)));
        check("skipped csv append", "automation,background".equals(
                OnboardingFlow.addSkipped("automation", OnboardingFlow.BACKGROUND)));
        check("skipped csv trims", "automation".equals(OnboardingFlow.addSkipped(" automation ", OnboardingFlow.AUTOMATION)));
        check("skip all sentinel", OnboardingFlow.SKIP_ALL.equals(OnboardingFlow.addSkipped("", OnboardingFlow.SKIP_ALL)));
        check("skip all dominates", OnboardingFlow.SKIP_ALL.equals(
                OnboardingFlow.addSkipped(OnboardingFlow.SKIP_ALL, OnboardingFlow.AUTOMATION)));
        check("all segment replaces csv", OnboardingFlow.SKIP_ALL.equals(
                OnboardingFlow.addSkipped("automation", OnboardingFlow.SKIP_ALL)));
        check("init not recorded as skipped", "".equals(OnboardingFlow.addSkipped("", OnboardingFlow.INIT)));
        check("selfcheck not recorded as skipped", "".equals(OnboardingFlow.addSkipped("", OnboardingFlow.SELFCHECK)));
        check("null csv tolerated", "background".equals(OnboardingFlow.addSkipped(null, OnboardingFlow.BACKGROUND)));

        check("manual ack add", "autostart".equals(OnboardingFlow.addManualAck("", "autostart")));
        check("manual ack dedupe", "autostart".equals(OnboardingFlow.addManualAck("autostart", "autostart")));
        check("manual ack append", "autostart,other".equals(OnboardingFlow.addManualAck("autostart", "other")));
        check("manual ack null tolerated", "".equals(OnboardingFlow.addManualAck(null, null)));
        check("manual ack blank ignored", "autostart".equals(OnboardingFlow.addManualAck("autostart", "  ")));
        check("manual ack all rejected", "".equals(OnboardingFlow.addManualAck("", OnboardingFlow.SKIP_ALL)));

        check("contains token", OnboardingFlow.containsToken("automation, background", "background"));
        check("contains token missing", !OnboardingFlow.containsToken("automation", "background"));
        check("contains token null csv", !OnboardingFlow.containsToken(null, "automation"));

        System.out.println(failures == 0 ? "OnboardingFlowTest ALL PASS (" + checks + " checks)"
                : "OnboardingFlowTest FAILURES " + failures + "/" + checks);
        if (failures != 0) System.exit(1);
    }
}

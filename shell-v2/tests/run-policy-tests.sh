#!/system/bin/sh
# 纯逻辑单测：proot JDK17 编译 EnginePolicy / WebOriginPolicy / H12SeedPolicy / OnboardingFlow 并执行。
# 不依赖 Android/android.jar，也不改 selfbuild。
set -e
ROOT="${DSH_PROJECT:-/sdcard/DeepSeekHarness/projects/dsh-android}"
RUN=/data/user/0/com.deepseek.harness/files/work/linux/run.sh
OUT=/data/user/0/com.deepseek.harness/files/tmp/forge-t066-tests

sh "$RUN" sh -c "rm -rf '$OUT' && mkdir -p '$OUT' && \
  javac -encoding UTF-8 -d '$OUT' \
    '$ROOT/shell-v2/src/com/deepseek/harness/bridge/MiniJson.java' \
    '$ROOT/shell-v2/src/com/deepseek/harness/app/EnginePolicy.java' \
    '$ROOT/shell-v2/src/com/deepseek/harness/app/EngineStateStore.java' \
    '$ROOT/shell-v2/src/com/deepseek/harness/app/EngineWatchdog.java' \
    '$ROOT/shell-v2/src/com/deepseek/harness/diag/FaultRecorderCore.java' \
    '$ROOT/shell-v2/src/com/deepseek/harness/web/WebOriginPolicy.java' \
    '$ROOT/shell-v2/src/com/deepseek/harness/web/H12SeedPolicy.java' \
    '$ROOT/shell-v2/src/com/deepseek/harness/web/FileChooserAcceptPolicy.java' \
    '$ROOT/shell-v2/src/com/deepseek/harness/web/OnboardingFlow.java' \
    '$ROOT/shell-v2/tests/com/deepseek/harness/app/EnginePolicyTest.java' \
    '$ROOT/shell-v2/tests/com/deepseek/harness/app/EngineStateStoreTest.java' \
    '$ROOT/shell-v2/tests/com/deepseek/harness/app/EngineWatchdogTest.java' \
    '$ROOT/shell-v2/tests/com/deepseek/harness/diag/FaultRecorderCoreTest.java' \
    '$ROOT/shell-v2/tests/com/deepseek/harness/web/WebOriginPolicyTest.java' \
    '$ROOT/shell-v2/tests/com/deepseek/harness/web/H12SeedPolicyTest.java' \
    '$ROOT/shell-v2/tests/com/deepseek/harness/web/FileChooserAcceptPolicyTest.java' \
    '$ROOT/shell-v2/tests/com/deepseek/harness/web/OnboardingFlowTest.java' && \
  java -cp '$OUT' com.deepseek.harness.app.EnginePolicyTest && \
  java -cp '$OUT' com.deepseek.harness.app.EngineStateStoreTest '$OUT/tmp-state' && \
  java -cp '$OUT' com.deepseek.harness.app.EngineWatchdogTest '$OUT/tmp-watchdog' && \
  java -cp '$OUT' com.deepseek.harness.diag.FaultRecorderCoreTest '$OUT/tmp-fault' && \
  java -cp '$OUT' com.deepseek.harness.web.WebOriginPolicyTest && \
  java -cp '$OUT' com.deepseek.harness.web.H12SeedPolicyTest && \
  java -cp '$OUT' com.deepseek.harness.web.FileChooserAcceptPolicyTest && \
  java -cp '$OUT' com.deepseek.harness.web.OnboardingFlowTest"

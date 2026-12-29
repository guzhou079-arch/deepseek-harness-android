#!/system/bin/sh
# 平台桥纯逻辑回归（t070）：通知/Shell/定时/NFC/分享/dshinput 凭据，以及 /open 路径/MIME/动作。
# 不依赖 android.jar（proot JDK17），不碰运行树/selfbuild/payload。
#   sh tests/run-platform-tests.sh
set -e
ROOT="${DSH_PROJECT:-/sdcard/DeepSeekHarness/projects/dsh-android}"
TESTS="$ROOT/shell-v2/tests"
TMP="${DSH_TMP:-/data/user/0/com.deepseek.harness/files/tmp/forge-t070}"
RUN=/data/user/0/com.deepseek.harness/files/work/linux/run.sh
OUT="$TMP/platform-pure"

mkdir -p "$TMP"
sh "$RUN" sh -c "set -e
rm -rf '$OUT' && mkdir -p '$OUT'
javac -encoding UTF-8 -d '$OUT' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/bridge/'*.java \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/NotifyStore.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/NotifyRoute.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/NotifyArchive.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/ShellExecutor.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/ShellOps.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/ShellRoute.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/ScheduleTime.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/ScheduledStore.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/NfcState.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/NfcRoute.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/ShareStore.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/ShareRoute.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/DraftInputToken.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/OpenPathPolicy.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/ConfigDocumentPolicy.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/OpenMime.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/OpenRoute.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/SettingKeyPolicy.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/ChangelogRoute.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/OverlayPolicy.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/OrcaMotion.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/WakeWordMatcher.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/VoiceWakePolicy.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/MediaButtonPolicy.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/VoiceRoutePolicy.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/DumpDisplayQuery.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/VscreenCoreSpec.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/NotifyIntentTag.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/RestrictedPathPolicy.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/OverlayReplyScript.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/CuaIdentity.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/CuaInputPolicy.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/CuaParams.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/CuaTreeBuilder.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/CuaSnapshotStore.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/app/StatusView.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/app/LegacyAliasPolicy.java' \\
  '$TESTS/com/deepseek/harness/tests/PlatformTest.java' \\
  '$TESTS/com/deepseek/harness/tests/OpenRouteTest.java' \\
  '$TESTS/com/deepseek/harness/tests/OverlayPolicyTest.java' \\
  '$TESTS/com/deepseek/harness/platform/OrcaMotionTest.java' \\
  '$TESTS/com/deepseek/harness/tests/NotifyArchiveTest.java' \\
  '$TESTS/com/deepseek/harness/tests/ContractMigrationTest.java' \\
  '$TESTS/com/deepseek/harness/tests/VoicePolicyTest.java' \\
  '$TESTS/com/deepseek/harness/tests/ShellHardeningTest.java' \\
  '$TESTS/com/deepseek/harness/tests/CuaPolicyTest.java' \\
  '$TESTS/com/deepseek/harness/platform/CuaInputPolicyTest.java' \\
  '$TESTS/com/deepseek/harness/tests/OverlayReplyScriptTest.java'
echo '--- PlatformTest ---'
java -cp '$OUT' com.deepseek.harness.tests.PlatformTest
echo '--- OpenRouteTest ---'
java -cp '$OUT' com.deepseek.harness.tests.OpenRouteTest
echo '--- OverlayPolicyTest ---'
java -cp '$OUT' com.deepseek.harness.tests.OverlayPolicyTest
echo '--- OrcaMotionTest ---'
java -cp '$OUT' com.deepseek.harness.platform.OrcaMotionTest
echo '--- NotifyArchiveTest ---'
java -cp '$OUT' com.deepseek.harness.tests.NotifyArchiveTest
echo '--- ContractMigrationTest ---'
java -cp '$OUT' com.deepseek.harness.tests.ContractMigrationTest
echo '--- VoicePolicyTest ---'
java -cp '$OUT' com.deepseek.harness.tests.VoicePolicyTest
echo '--- ShellHardeningTest ---'
java -cp '$OUT' com.deepseek.harness.tests.ShellHardeningTest '$ROOT'
echo '--- CuaPolicyTest ---'
java -cp '$OUT' com.deepseek.harness.tests.CuaPolicyTest
echo '--- CuaInputPolicyTest ---'
java -cp '$OUT' com.deepseek.harness.platform.CuaInputPolicyTest
echo '--- OverlayReplyScriptTest ---'
java -cp '$OUT' com.deepseek.harness.tests.OverlayReplyScriptTest
"

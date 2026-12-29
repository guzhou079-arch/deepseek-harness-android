#!/system/bin/sh
# 纯逻辑测试：proot JDK17 编译 bridge/media/lock/pty 的纯 Java 部分并执行三个测试。
# 不依赖 android.jar，也不改 selfbuild/payload 运行树。
#   sh tests/run-pure-tests.sh
set -e
ROOT="${DSH_PROJECT:-/sdcard/DeepSeekHarness/projects/dsh-android}"
TESTS="$ROOT/shell-v2/tests"
TMP="${DSH_TMP:-/data/user/0/com.deepseek.harness/files/tmp/forge-t067}"
FIXTURES="$TMP/fixtures"
FIX="$FIXTURES/fixture-1240x2772.jpg"
RUN=/data/user/0/com.deepseek.harness/files/work/linux/run.sh
OUT="$TMP/pure"

sh "$TESTS/gen-fixtures.sh" "$FIXTURES" > /dev/null

sh "$RUN" sh -c "set -e
rm -rf '$OUT' && mkdir -p '$OUT'
javac -encoding UTF-8 -d '$OUT' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/bridge/'*.java \\
  '$ROOT/shell-v2/src/com/deepseek/harness/media/MediaSniff.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/media/MediaParams.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/media/MediaError.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/media/MediaEngine.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/media/MediaService.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/media/MediaCache.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/media/MediaRoute.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/lock/'*.java \\
  '$ROOT/shell-v2/src/com/deepseek/harness/upgrade/PayloadLayout.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/upgrade/PayloadManifest.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/upgrade/UpgradeFiles.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/OpenPathPolicy.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/RestrictedPathPolicy.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/VendorHints.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/pty/PtyRoute.java' \\
  '$TESTS/com/deepseek/harness/tests/PtyRouteTest.java' \\
  '$TESTS/com/deepseek/harness/tests/TestHttp.java' \\
  '$TESTS/com/deepseek/harness/tests/BridgeTest.java' \\
  '$TESTS/com/deepseek/harness/tests/LockTest.java' \\
  '$TESTS/com/deepseek/harness/tests/LockHolderMain.java' \\
  '$TESTS/com/deepseek/harness/tests/FlockProbeMain.java' \\
  '$TESTS/com/deepseek/harness/tests/MediaServiceTest.java' \\
  '$TESTS/com/deepseek/harness/tests/PathBoundaryTest.java' \\
  '$TESTS/com/deepseek/harness/tests/VendorHintsTest.java'
echo '--- BridgeTest ---'
java -cp '$OUT' com.deepseek.harness.tests.BridgeTest
echo '--- MediaServiceTest ---'
java -cp '$OUT' com.deepseek.harness.tests.MediaServiceTest '$FIX'
echo '--- LockTest ---'
java -cp '$OUT' com.deepseek.harness.tests.LockTest
echo '--- PtyRouteTest ---'
java -cp '$OUT' com.deepseek.harness.tests.PtyRouteTest
echo '--- PathBoundaryTest ---'
java -cp '$OUT' com.deepseek.harness.tests.PathBoundaryTest '$FIX'
echo '--- VendorHintsTest ---'
java -cp '$OUT' com.deepseek.harness.tests.VendorHintsTest
"

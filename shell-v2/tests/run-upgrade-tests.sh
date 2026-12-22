#!/system/bin/sh
# t068 升级/回滚/迁移测试：proot JDK17 编译纯 Java 升级包并执行。
# 隔离目录在 files/tmp 下，不碰真实 files/payload 运行树。
#   sh tests/run-upgrade-tests.sh
set -e
ROOT="${DSH_PROJECT:-/sdcard/DeepSeekHarness/projects/dsh-android}"
TMP="${DSH_TMP:-/data/user/0/com.deepseek.harness/files/tmp/forge-t068}"
RUN=/data/user/0/com.deepseek.harness/files/work/linux/run.sh

# 上次在 proot 里以 root 建的目录，先在外面清掉，避免 mkdir 失败。
rm -rf "$TMP/upgrade-test"

sh "$RUN" sh -c "set -e
OUT=/tmp/forge-t068-upgrade-classes
rm -rf \$OUT && mkdir -p \$OUT
javac -encoding UTF-8 -d \$OUT \\
  '$ROOT/shell-v2/src/com/deepseek/harness/bridge/MiniJson.java' \\
  '$ROOT/shell-v2/src/com/deepseek/harness/upgrade/'*.java \\
  '$ROOT/shell-v2/tests/com/deepseek/harness/upgrade/UpgradeTest.java'
java -cp \$OUT com.deepseek.harness.upgrade.UpgradeTest '$TMP/upgrade-test'
"

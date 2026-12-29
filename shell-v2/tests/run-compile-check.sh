#!/system/bin/sh
# 带 android.jar 的编译检查（javac source/target 1.8 + 占位 R/Shizuku 桩），不出 APK、不跑 d8。
# 只编 shell-v2/src 与设备侧测试入口 BridgeE2EMain；桌面单测（tests/ 其余类）用 JDK9+ API
# （ProcessHandle），由 run-pure-tests.sh 在 proot JDK17 里单独编译，不能拿来过 android.jar。
# 占位 R.java / rikka.Shizuku 桩只用于这次检查，不是交付物；正式 R 由 t059 的 aapt2 生成。
#   sh tests/run-compile-check.sh
set -e
ROOT="${DSH_PROJECT:-/sdcard/DeepSeekHarness/projects/dsh-android}"
TMP="${DSH_TMP:-/data/user/0/com.deepseek.harness/files/tmp/forge-t067}"
FILES="${DSH_FILES:-/data/user/0/com.deepseek.harness/files}"
RUN="$FILES/work/linux/run.sh"
ANDROID_JAR="$FILES/toolchain/android.jar"

mkdir -p "$TMP/src/com/deepseek/harness" "$TMP/stubs/rikka/shizuku"
cat > "$TMP/src/com/deepseek/harness/R.java" <<'EOF'
package com.deepseek.harness;
public final class R {
  public static final class string { public static final int engine_channel=1, engine_notification_text=2, engine_notification_title=3, app_name=4; }
  public static final class drawable { public static final int ic_stat_engine=1; }
  public static final class style { public static final int DshSheetDialogAnimation=1; }
}
EOF
cat > "$TMP/stubs/rikka/shizuku/Shizuku.java" <<'EOF'
package rikka.shizuku;
public final class Shizuku {
  public static boolean pingBinder() { return false; }
  public static int checkSelfPermission() { return -1; }
  public static android.os.IBinder getBinder() { return null; }
}
EOF

sh "$RUN" sh -c "set -e
rm -rf '$TMP/compile-classes' '$TMP/shizuku-aidl' && mkdir -p '$TMP/compile-classes' '$TMP/shizuku-aidl'
(cd '$TMP/shizuku-aidl' && jar xf '$ROOT/v118/android-app/libs/shizuku-aidl.aar' classes.jar)
javac -encoding UTF-8 -source 1.8 -target 1.8 -bootclasspath '$ANDROID_JAR' -Xlint:-options \
  -classpath '$ROOT/selfbuild/shell-v2-libs/sherpa-onnx-classes.jar:$ROOT/selfbuild/shell-v2-libs/kotlin-stdlib-1.9.22.jar:$TMP/shizuku-aidl/classes.jar' \
  -d '$TMP/compile-classes' '$TMP/src/com/deepseek/harness/R.java' '$TMP/stubs/rikka/shizuku/Shizuku.java' \
  \$(find '$ROOT/shell-v2/src' -name '*.java') '$ROOT/shell-v2/tests/com/deepseek/harness/tests/BridgeE2EMain.java'
echo 'CompileCheck OK: javac 1.8 + android.jar, 0 errors'
"

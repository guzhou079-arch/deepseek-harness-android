#!/system/bin/sh
# 设备 E2E：把 shell-v2 源码 + 测试桥入口编成 dex，用 root 身份的 app_process（ART）起真实
# SystemBridge + AndroidMediaEngine + LockService + PtyRoute；再由 Node 侧测试驱动
# sharp / node-pty / flock 三个适配包与 image-loop 回归。
#
# 为什么用 app_process：这里没有装 APK，但 ART 本身就在系统里——app_process 能加载我们的
# dex 并跑真实 BitmapFactory/Bitmap.compress、真实 FileChannel、真实网络栈，所以图像/锁/PTY
# 三件套可以在真机内核上验证，而不是拿 ffmpeg/假引擎凑数。app_process 以 root 跑（app uid
# 直接起会被 SELinux 拒，实测 Aborted）；这只是测试手法，APK 运行时不需要 root。
#
# 需要：本机有 su（root）、payload node/python/ffmpeg、proot JDK17。
#   sh tests/run-device-e2e.sh
set -e
ROOT="${DSH_PROJECT:-/sdcard/DeepSeekHarness/projects/dsh-android}"
TESTS="$ROOT/shell-v2/tests"
FILES="${DSH_FILES:-/data/user/0/com.deepseek.harness/files}"
TMP="${DSH_TMP:-$FILES/tmp/forge-t067}"
RUN="$FILES/work/linux/run.sh"
ANDROID_JAR="$FILES/toolchain/android.jar"
D8_JAR="$FILES/toolchain/d8.jar"
NODE="$FILES/payload/runtime/bin/node"
RUNTIME_LIB="$FILES/payload/runtime/lib"
PYTHON="$FILES/payload/bin/python3"
BROKER="$ROOT/shell-v2/adapters/node-pty/lib/pty_broker.py"
TOKEN="e2e-token-0123456789abcdef"
DEX="$TMP/devdex/classes.dex"
FIXDIR="$TMP/e2e-fixtures"
LOG="$TMP/e2e-bridge.log"
PIDFILE="$TMP/e2e-bridge.pid"

cleanup() {
  if [ -f "$PIDFILE" ]; then
    PID=$(cat "$PIDFILE" 2>/dev/null)
    [ -n "$PID" ] && su -c "kill -9 $PID 2>/dev/null" || true
    rm -f "$PIDFILE"
  fi
  # 兜底按命令行再清一遍（避免 pid 文件没写成功留下常驻桥进程）
  su -c 'for f in /proc/[0-9]*/cmdline; do if tr "\0" " " < "$f" 2>/dev/null | grep -q BridgeE2EMain; then p=${f#/proc/}; p=${p%/cmdline}; kill -9 "$p" 2>/dev/null; fi; done' 2>/dev/null || true
}
trap cleanup EXIT INT TERM

sh "$TESTS/gen-fixtures.sh" "$FIXDIR"

echo "=== build dex ==="
sh "$RUN" sh -c "set -e
rm -rf '$TMP/devclasses' '$TMP/devdex' && mkdir -p '$TMP/devclasses' '$TMP/devdex'
mkdir -p '$TMP/src/com/deepseek/harness' '$TMP/stubs/rikka/shizuku'
cat > '$TMP/src/com/deepseek/harness/R.java' <<'EOF'
package com.deepseek.harness;
public final class R {
  public static final class string { public static final int engine_channel=1, engine_notification_text=2, engine_notification_title=3, app_name=4; }
  public static final class drawable { public static final int ic_stat_engine=1; }
}
EOF
cat > '$TMP/stubs/rikka/shizuku/Shizuku.java' <<'EOF'
package rikka.shizuku;
public final class Shizuku {
  public static boolean pingBinder() { return false; }
  public static int checkSelfPermission() { return -1; }
}
EOF
javac -encoding UTF-8 -source 1.8 -target 1.8 -bootclasspath '$ANDROID_JAR' -Xlint:-options \
  -d '$TMP/devclasses' '$TMP/src/com/deepseek/harness/R.java' '$TMP/stubs/rikka/shizuku/Shizuku.java' \
  \$(find '$ROOT/shell-v2/src' -name '*.java') '$ROOT/shell-v2/tests/com/deepseek/harness/tests/BridgeE2EMain.java'
cd '$TMP/devclasses' && java -cp '$D8_JAR' com.android.tools.r8.D8 --lib '$ANDROID_JAR' --output '$TMP/devdex' \$(find . -name '*.class')
echo 'dex built:' \$(ls -l '$DEX' | awk '{print \$5}')' bytes'
"

echo "=== start bridge (app_process / root) ==="
# 上一轮的桥以 root 跑，e2edata/media-cache 可能是 root 的；app uid 的 rm 清不掉它，
# 下一轮就会命中旧缓存，把「冷编码」测成缓存命中。先用 root 清空数据目录。
su -c "rm -rf '$TMP/e2edata'" 2>/dev/null || true
rm -rf "$TMP/e2edata" && mkdir -p "$TMP/e2edata"
: > "$LOG"
nohup su -c "echo \$\$ > '$PIDFILE'; exec env -u LD_LIBRARY_PATH -u LD_PRELOAD CLASSPATH='$DEX' /system/bin/app_process /system/bin com.deepseek.harness.tests.BridgeE2EMain '$TMP/e2edata' '$TOKEN' 3080 '$PYTHON' '$BROKER'" > "$LOG" 2>&1 < /dev/null &
PORT=""
i=0
while [ $i -lt 150 ]; do
  PORT=$(grep -o 'BRIDGE_PORT=[0-9]*' "$LOG" 2>/dev/null | head -1 | cut -d= -f2)
  [ -n "$PORT" ] && break
  sleep 0.2
  i=$((i + 1))
done
if [ -z "$PORT" ]; then
  echo "bridge failed to start; log:" >&2
  cat "$LOG" >&2
  exit 1
fi
echo "bridge port=$PORT"

export APP_BRIDGE_PORT="$PORT"
export APP_LOCAL_TOKEN="$TOKEN"
export LD_LIBRARY_PATH="$RUNTIME_LIB"
export DSH_TEST_DIR="$TMP/pty-test"
export DSH_TEST_DIR_LIB="$TMP/flock-test"
rm -rf "$DSH_TEST_DIR" "$DSH_TEST_DIR_LIB"
mkdir -p "$DSH_TEST_DIR" "$DSH_TEST_DIR_LIB"

RC=0
echo "=== SharpAdapterTest (real Android Bitmap engine over HTTP bridge) ==="
"$NODE" "$ROOT/shell-v2/adapters/sharp/test/sharp-adapter-test.mjs" \
  "$FIXDIR/fixture-1240x2772.jpg" "$FIXDIR/alpha.png" "$FIXDIR/corrupt.png" || RC=1

echo "=== ImageLoopRegression (0.3.0 带图请求循环) ==="
"$NODE" "$ROOT/shell-v2/tests/image-loop-regression.mjs" "$FIXDIR/fixture-1240x2772.jpg" || RC=1

echo "=== FlockAdapterTest (two-process mutex + stale lock) ==="
DSH_TEST_DIR="$DSH_TEST_DIR_LIB" "$NODE" "$ROOT/shell-v2/adapters/node-addon-system/test/flock-adapter-test.mjs" || RC=1

echo "=== PtyAdapterTest (real /dev/pts: sh/vi/top, resize, Ctrl-C) ==="
DSH_TEST_DIR="$TMP/pty-test" "$NODE" "$ROOT/shell-v2/adapters/node-pty/test/pty-adapter-test.mjs" || RC=1

echo "=== /pty/status via bridge ==="
"$NODE" -e '
const http = require("node:http");
const port = Number(process.env.APP_BRIDGE_PORT);
const req = http.request({host:"127.0.0.1", port, method:"GET", path:"/pty/status", agent:false,
  headers:{"X-DSH-Token": process.env.APP_LOCAL_TOKEN}}, (res) => {
  let s=""; res.on("data", c => s += c); res.on("end", () => {
    console.log(s);
    const j = JSON.parse(s);
    if (!j.ok || j.available !== true) { console.error("pty status not available"); process.exit(1); }
  });
});
req.on("error", (e) => { console.error(e); process.exit(1); });
req.end();
' || RC=1

echo "=== auth/fence smoke (no token -> 401, bad Host -> 403) ==="
HTTP401=$(curl -s -o /dev/null -w '%{http_code}' -m 3 -X POST -H 'Host: 127.0.0.1:'"$PORT" -d '{}' "http://127.0.0.1:$PORT/lock/acquire" || true)
HTTP403=$(curl -s -o /dev/null -w '%{http_code}' -m 3 -H 'Host: evil.example' -H "X-DSH-Token: $TOKEN" "http://127.0.0.1:$PORT/lock/status?path=/x" || true)
echo "no-token=$HTTP401 bad-host=$HTTP403"
[ "$HTTP401" = "401" ] || RC=1
[ "$HTTP403" = "403" ] || RC=1

echo "=== e2e result: $([ $RC -eq 0 ] && echo ALL PASS || echo FAILED) ==="
exit $RC

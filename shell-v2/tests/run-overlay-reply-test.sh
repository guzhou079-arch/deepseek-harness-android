#!/system/bin/sh
# 悬浮窗长会话回复读取测试：
#   1) proot JDK17 跑 OverlayReplyScriptTest（静态契约：不能整文件读入/拼接）；
#   2) 用当前 payload 的 node 跑 overlay-reply-reader.test.mjs（zstd 夹具 + 64MB 堆）。
# 不碰运行中的 App/主屏，不动 selfbuild/payload。
#   sh tests/run-overlay-reply-test.sh
set -e
ROOT="${DSH_PROJECT:-/sdcard/DeepSeekHarness/projects/dsh-android}"
FILES="${DSH_FILES:-/data/user/0/com.deepseek.harness/files}"
RUN="$FILES/work/linux/run.sh"
TMP="${DSH_TMP:-$FILES/tmp/forge-t084}"
OUT="$TMP/overlay-script"
SCRIPT="$TMP/ovl-readreply.js"

mkdir -p "$TMP"

NODE="${DSH_NODE:-}"
if [ -z "$NODE" ]; then
  for g in $(ls -dt "$FILES"/payload/gen/*/ 2>/dev/null); do
    if [ -x "$g/runtime/bin/node" ]; then
      NODE="$g/runtime/bin/node"
      break
    fi
  done
fi
if [ -z "$NODE" ] && [ -x "$FILES/payload/runtime/bin/node" ]; then
  NODE="$FILES/payload/runtime/bin/node"
fi
if [ -z "$NODE" ] || [ ! -x "$NODE" ]; then
  echo "no payload node found; set DSH_NODE" >&2
  exit 2
fi
echo "node: $NODE ($("$NODE" --version 2>/dev/null))"

sh "$RUN" sh -c "set -e
rm -rf '$OUT' && mkdir -p '$OUT'
javac -encoding UTF-8 -d '$OUT' \
  '$ROOT/shell-v2/src/com/deepseek/harness/platform/OverlayReplyScript.java' \
  '$ROOT/shell-v2/tests/com/deepseek/harness/tests/OverlayReplyScriptTest.java'
java -cp '$OUT' com.deepseek.harness.tests.OverlayReplyScriptTest '$SCRIPT'
"

"$NODE" "$ROOT/shell-v2/tests/overlay-reply-reader.test.mjs" "$SCRIPT"

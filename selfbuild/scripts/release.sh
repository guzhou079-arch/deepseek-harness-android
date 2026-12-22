#!/system/bin/sh
# Release one explicitly selected version. No push/install; local gates stop at review.
# Required: DSH_DIST_VERSION / DSH_DIST_CODE; baseline/publish also need --tag vPrevious.
set -eu
R="${DSH_PROJECT:-$(cd "$(dirname "$0")/../.." && pwd)}"
SB="$R/selfbuild"
F=/data/user/0/com.deepseek.harness/files
NODE="$F/.bin/node"
export LD_LIBRARY_PATH="$F/payload/runtime/lib:${LD_LIBRARY_PATH:-}"
export DSH_PROJECT="$R"
ARTIFACT=""
BASELINE=""
CLONE="${DSH_VERIFY_DIR:-$F/_verify}/ws-GitHub"
V="${DSH_DIST_VERSION:-}"; C="${DSH_DIST_CODE:-}"
# 版本号不靠手输：两个都没给时，按 selfbuild/VERSION + 本机已出的同名包取 ——
# 自用装过的那一版就是对外要发的这一版，同一个号。显式给了仍照旧走 target() 的校验。
if [ -z "$V" ] && [ -z "$C" ]; then
  PLAN=$("$NODE" "$SB/scripts/version-check.js" --current) || exit 1
  V=$(echo "$PLAN" | sed -n 's/^name=//p'); C=$(echo "$PLAN" | sed -n 's/^code=//p')
fi
# 对外发布别名（例如 2.1）优先；内部自用版本仍由 make-dist 从 VERSION 推导。
if [ -n "${DSH_DIST_VERSION_NAME:-}" ]; then V="$DSH_DIST_VERSION_NAME"; fi
CMD="${1:-}"; [ $# -eq 0 ] || shift
GO=0; WRITE=0; TITLE=""; TAG="${DSH_PREVIOUS_TAG:-}"; PREVIOUS=""
while [ $# -gt 0 ]; do
  case "$1" in
    --go) GO=1; shift ;;
    --write) WRITE=1; shift ;;
    --title) [ $# -ge 2 ] || exit 64; TITLE="$2"; shift 2 ;;
    --tag) [ $# -ge 2 ] || exit 64; TAG="$2"; shift 2 ;;
    --baseline-apk) [ $# -ge 2 ] || exit 64; PREVIOUS="$2"; shift 2 ;;
    --artifact) [ $# -ge 2 ] || exit 64; ARTIFACT="$2"; shift 2 ;;
    *) echo "Unknown option: $1"; exit 64 ;;
  esac
done
[ -n "$TITLE" ] || TITLE="v$V"
[ -n "$ARTIFACT" ] || ARTIFACT="$SB/out/release-v$V-code$C.json"
BASELINE="$SB/out/baseline-${TAG:-unselected}.json"
die() { echo "✗ $1" >&2; exit 1; }
target() {
  case "$V" in ''|*[!0-9.]*|.*|*.|*..*) die 'DSH_DIST_VERSION must contain digits/dots and no empty segment' ;; esac
  case "$C" in ''|*[!0-9]*|0*) die 'DSH_DIST_CODE must be a canonical integer in 1..2147483647' ;; esac
  [ "$C" -le 2147483647 ] || die 'DSH_DIST_CODE out of range'
  export DSH_DIST_VERSION="$V" DSH_DIST_CODE="$C"
}
previous() {
  case "$TAG" in v[0-9]*.[0-9]*) ;; *) die 'Set --tag (or DSH_PREVIOUS_TAG) to the previous published vX.Y[.Z]' ;; esac
  [ "$TAG" != "v$V" ] || die 'Baseline tag must differ from the candidate version'
}
preflight() {
  target
  # dist 构建已迁到 shell-v2/make-dist（完整源码 + payload + dist.keystore），不再依赖 v118 底包/
  # appbuild dex/旧 compile-check；预检把版本、shell 源、dist 钥匙与 make-dist 计划先对一遍。
  "$NODE" "$SB/scripts/version-check.js" --dist --name "$([ -n "${DSH_DIST_VERSION_NAME:-}" ] && echo "$DSH_DIST_VERSION_NAME" || echo "$V")" --code "$C" >/dev/null 2>&1 || {
    # 对外别名（如 2.1）不是 VERSION 里的名字：改由 make-dist 用自用版本校验，这里只确认自用版本已出包。
    SELF_PLAN=$("$NODE" "$SB/scripts/version-check.js" --current) || die 'Cannot derive self-use version'
    SELF_V=$(echo "$SELF_PLAN" | sed -n 's/^name=//p'); SELF_C=$(echo "$SELF_PLAN" | sed -n 's/^code=//p')
    "$NODE" "$SB/scripts/version-check.js" --dist --name "$SELF_V" --code "$SELF_C" >/dev/null || die 'Self-use version/code is not a released base for dist'
    [ "$C" = "$SELF_C" ] || die "Dist versionCode must reuse self-use $SELF_V($SELF_C)"
  }
  [ -s "$F/keys/dist.keystore" ] && [ -s "$F/keys/dist.keystore.pass" ] || die 'Distribution key/passfile must already exist'
  if [ -n "${DSH_DIST_SHELL_SRC:-}" ]; then
    [ -d "$DSH_DIST_SHELL_SRC/src" ] && [ -d "$DSH_DIST_SHELL_SRC/res" ] && [ -d "$DSH_DIST_SHELL_SRC/assets" ] && [ -f "$DSH_DIST_SHELL_SRC/AndroidManifest.xml" ] \
      || die "DSH_DIST_SHELL_SRC is not a shell-v2 source/snapshot: $DSH_DIST_SHELL_SRC"
  else
    echo '  ! DSH_DIST_SHELL_SRC 未设置：make-dist 会按 live shell-v2 冻结快照构建（要复现 2.1.67 基线请显式指向它的快照）'
  fi
  DIST_PLAN=$(DSH_DIST_VERSION="$V" DSH_DIST_CODE="$C" DSH_DIST_VERSION_NAME="${DSH_DIST_VERSION_NAME:-}" sh "$SB/scripts/make-dist-apk.sh" --print-plan 2>&1) || {
    echo "$DIST_PLAN" >&2; die 'make-dist --print-plan failed';
  }
  echo "$DIST_PLAN" | tail -n 5
  echo '✓ dist preflight: shell-v2/make-dist path ready（payload / dist key / self-use version / 对外版本名）'
}
baseline() {
  previous
  if [ -n "$PREVIOUS" ]; then
    "$NODE" "$SB/scripts/release-checks.mjs" baseline --tag "$TAG" --clone "$CLONE" --apk "$PREVIOUS" --receipt "$BASELINE"
  else
    "$NODE" "$SB/scripts/release-checks.mjs" baseline --tag "$TAG" --clone "$CLONE" --receipt "$BASELINE"
  fi
}
build() {
  preflight
  # make-dist 自己会净化 payload、构建 shell-v2、写 compile/artifact 收据并跑 gate.sh；这里只透传版本与收据目标。
  DSH_DIST_VERSION="$V" DSH_DIST_CODE="$C" DSH_DIST_VERSION_NAME="${DSH_DIST_VERSION_NAME:-$V}" \
    DSH_ARTIFACT_RECEIPT="$ARTIFACT" sh "$SB/scripts/make-dist-apk.sh"
  "$NODE" "$SB/scripts/release-receipts.mjs" artifact-check --receipt "$ARTIFACT"
  "$NODE" "$SB/scripts/release-receipts.mjs" artifact-path --receipt "$ARTIFACT"
}
sync_sources() {
  if [ "$WRITE" -eq 1 ]; then
    "$NODE" "$SB/scripts/release-sync.mjs" --clone "$CLONE" --write
    echo 'Stage the selected files, run check-repo-hygiene.sh --staged, commit, then push source yourself before tag.'
  else "$NODE" "$SB/scripts/release-sync.mjs" --clone "$CLONE" --diff
  fi
}
gate() {
  APK=$("$NODE" "$SB/scripts/release-receipts.mjs" artifact-path --receipt "$ARTIFACT")
  "$NODE" "$SB/scripts/release-receipts.mjs" gate --receipt "$ARTIFACT" --baseline "$BASELINE" --baselineTag "$TAG" --privacy "$APK.privacy.json" --isolated "$APK.isolated.json"
}
case "$CMD" in
  preflight) preflight ;;
  baseline) baseline ;;
  build) build ;;
  sync) sync_sources ;;
  isolate)
    target
    APK=$("$NODE" "$SB/scripts/release-receipts.mjs" artifact-path --receipt "$ARTIFACT")
    "$NODE" "$SB/scripts/release-receipts.mjs" artifact-check --receipt "$ARTIFACT"
    sh "$SB/scripts/verify-dist-isolated.sh" "$APK"
    "$NODE" "$SB/scripts/release-receipts.mjs" evidence --kind isolated --apk "$APK" --report "$APK.isolated-report.json" --out "$APK.isolated.json"
    ;;
  verify) target; gate ;;
  publish)
    target; baseline; gate
    if [ "$GO" -eq 1 ]; then
      "$NODE" "$SB/scripts/release-publish.mjs" --artifact "$ARTIFACT" --baseline "$BASELINE" --baseline-tag "$TAG" --clone "$CLONE" --title "$TITLE" --go
    else "$NODE" "$SB/scripts/release-publish.mjs" --artifact "$ARTIFACT" --baseline "$BASELINE" --baseline-tag "$TAG" --clone "$CLONE" --title "$TITLE"
    fi
    ;;
  stats) "$NODE" "$SB/scripts/gh-stats.mjs" ;;
  all)
    [ "$WRITE" -eq 0 ] || die 'Use sync --write separately after reviewing direction'
    preflight
    baseline
    build
    sync_sources
    APK=$("$NODE" "$SB/scripts/release-receipts.mjs" artifact-path --receipt "$ARTIFACT")
    sh "$SB/scripts/verify-dist-isolated.sh" "$APK"
    "$NODE" "$SB/scripts/release-receipts.mjs" evidence --kind isolated --apk "$APK" --report "$APK.isolated-report.json" --out "$APK.isolated.json"
    gate
    echo 'All local gates passed. No source push, publication or installation was performed.'
    ;;
  *) echo 'Usage: DSH_DIST_VERSION=X.Y DSH_DIST_CODE=N sh release.sh preflight|build|sync|isolate|stats; baseline/verify/publish/all also need --tag vPrevious'; exit 64 ;;
esac

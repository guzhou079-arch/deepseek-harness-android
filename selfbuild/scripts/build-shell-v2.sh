#!/system/bin/sh
# ============================================================================
# build-shell-v2.sh —— L2 全源码出包（shell-v2）：
#   shell-v2 Manifest/res -> aapt2 compile/link（版本注入、R.java 直出）
#   -> shell-v2/src 自动发现 + javac -> d8 -> 整包（payload STORE、fallback 等）
#   -> STORE 4 字节对齐校验 -> 只用 files/keys/pkcs12.keystore 签名
#   -> 包级检查 -> 候选 APK + build-info 写到 selfbuild/out/shell-v2/
#
# 这是独立于旧 L0/L1 的新链：不改 v118、不改 selfbuild.sh 默认路径、不碰
# selfbuild/work/appbuild 的旧编译产物。产物在 selfbuild/out/shell-v2/ 下。
#
# 用法：
#   sh selfbuild/scripts/build-shell-v2.sh [--payload <payload.zip>] [--out-dir <dir>]
#        [--snapshot] [--source-dir <shell-v2 dir>] [--variant official|dev]
#   sh selfbuild/scripts/build-shell-v2.sh --help
#
# 依赖/约定：
#   - aapt2: files/toolchain/termux-aapt2/.../bin/aapt2（需配套 LD_LIBRARY_PATH）
#   - javac/d8: files/work/linux/run.sh（proot, JDK17）+ files/toolchain/{android.jar,d8.jar}
#   - Shizuku AAR: 复用 v118/android-app/libs（只读）；公开仓库在 android-app/libs
#   - payload 默认 selfbuild/work/shell-v2/payload-current.zip（由 t075 从
#     payload-new 快照 + 当前 overlay 的 doctor.mjs 刷新；可用 --payload 覆盖）
#   - 打包前自动调用 make-payload-manifest.js：给旧 format payload 补 payload-manifest.json
#     （第一个非目录条目），再以带清单版本进 assets/payload.zip；已是带清单格式则校验后沿用
#   - --snapshot：先把 live shell-v2 的 Manifest/res/src/assets 冻结到
#     work/shell-v2/snapshots/ 再构建，产物名带 snapshot，build-info 记快照 hash 与
#     构建时 live 树差异；用于 live shell-v2 正被别的窗口编辑时的可复现构建。
#   - --variant dev：开发者共存版（包名 com.deepseek.harness.dev、默认引擎口 3086、
#     不接官方更新；默认 pkcs12 自用钥匙，不能与 DSH_L2_DIST=1 或 dist 钥匙同用）。
# ============================================================================
set -e

F=/data/user/0/com.deepseek.harness/files
R="${DSH_PROJECT:-$(cd "$(dirname "$0")/../.." && pwd)}"
SB="$R/selfbuild"
SHELL=$R/shell-v2
WORK="${DSH_L2_WORK:-$SB/work/shell-v2}"
OUTDIR="${DSH_L2_OUT:-$SB/out/shell-v2}"
NODE=$F/.bin/node
RUN=$F/work/linux/run.sh
AAPT2=$F/toolchain/termux-aapt2/root/data/data/com.termux/files/usr/bin/aapt2
AAPT2_LIB=$F/toolchain/termux-aapt2/root/data/data/com.termux/files/usr/lib
# install-termux-prefix.sh 把 aapt2 装在 payload/termux-usr；两种位置都认。
if [ ! -x "$AAPT2" ] && [ -x "$F/payload/termux-usr/bin/aapt2" ]; then
  AAPT2=$F/payload/termux-usr/bin/aapt2
  AAPT2_LIB=$F/payload/termux-usr/lib
fi
AJ=$F/toolchain/android.jar
D8JAR=$F/toolchain/d8.jar
APKSIGNER=$F/toolchain/apksigner.jar
KEY=${DSH_L2_KEY:-$F/keys/pkcs12.keystore}
# dist 链与自用链共用这条 shell-v2 构建：自用默认 pkcs12/androidkey，发行用 dist.keystore/distkey；
# 签名参数的默认值保持不变，只有显式设 DSH_L2_* 才切换，避免自用候选被误签成发行钥。
# 发行签 v1+v2，参数由 make-dist 的 DSH_L2_SIGN_EXTRA 传入；这里对 dist 断言 verify 的 v1/v2 都为 true。
KS_PASS=${DSH_L2_KS_PASS:-android}
KEY_ALIAS=${DSH_L2_KEY_ALIAS:-androidkey}
KEY_PASS=${DSH_L2_KEY_PASS:-android}
EXPECT_CERT=${DSH_L2_EXPECT_CERT:-A4:F0:36:29}
SIGN_EXTRA=${DSH_L2_SIGN_EXTRA:-}
DIST_MODE=${DSH_L2_DIST:-0}
LIBS=$R/v118/android-app/libs
# 公开仓库移除了旧壳 v118/，Shizuku SDK 库改放 android-app/libs/。
[ -d "$LIBS" ] || LIBS=$R/android-app/libs
VOICE_LIBS=$SB/shell-v2-libs
RG=$F/payload/runtime/bin/rg
export LD_LIBRARY_PATH="$F/payload/runtime/lib:${LD_LIBRARY_PATH:-}"

PAYLOAD=""
SNAPSHOT_MODE=0
SRCROOT=""
VARIANT=official
while [ $# -gt 0 ]; do
  case "$1" in
    --payload) PAYLOAD="${2:-}"; [ -n "$PAYLOAD" ] || { echo "✗ --payload 缺少路径" >&2; exit 2; }; shift 2 ;;
    --out-dir) OUTDIR="${2:-}"; [ -n "$OUTDIR" ] || { echo "✗ --out-dir 缺少路径" >&2; exit 2; }; shift 2 ;;
    --snapshot) SNAPSHOT_MODE=1; shift ;;
    --source-dir) SRCROOT="${2:-}"; [ -n "$SRCROOT" ] || { echo "✗ --source-dir 缺少路径" >&2; exit 2; }; shift 2 ;;
    --variant) VARIANT="${2:-}"; shift 2 ;;
    --help|-h) sed -n '2,30p' "$0"; exit 0 ;;
    *) echo "✗ 未知参数：$1（可用：--payload <zip> --out-dir <dir> --snapshot --source-dir <dir> --variant <official|dev>）" >&2; exit 2 ;;
  esac
done
case "$VARIANT" in
  official) DEV_MODE=0 ;;
  dev) DEV_MODE=1 ;;
  *) echo "✗ --variant 只能是 official 或 dev：$VARIANT" >&2; exit 2 ;;
esac
PKG=com.deepseek.harness
if [ "$DEV_MODE" = 1 ]; then
  PKG=com.deepseek.harness.dev
  [ "$DIST_MODE" = "1" ] && { echo "✗ --variant dev 不能与 DSH_L2_DIST=1 同用" >&2; exit 2; }
  case "$(basename "$KEY")" in
    dist.keystore|dist.*) echo "✗ --variant dev 不能用发行钥匙：$KEY（默认用 pkcs12 自用钥匙，或显式换自己的 key）" >&2; exit 2 ;;
  esac
  case "$EXPECT_CERT" in
    17:19:40:4F*) echo "✗ --variant dev 的期望证书指向发行钥匙：$EXPECT_CERT" >&2; exit 2 ;;
  esac
  if [ "$KEY_ALIAS" = "distkey" ]; then
    echo "✗ --variant dev 不能用发行钥匙别名 distkey" >&2; exit 2
  fi
fi
[ -n "$PAYLOAD" ] || PAYLOAD="${DSH_L2_PAYLOAD:-$WORK/payload-current.zip}"
[ -f "$PAYLOAD" ] || { echo "✗ payload 不存在：$PAYLOAD（先准备当前 overlay payload 或传 --payload）" >&2; exit 1; }

# flock 必须是壳桥版（/lock/*，真实 OS 文件锁）。旧的 .android-lock + pid 判活在
# hidepid 下会把被回收给别的 UID 的 PID 当活锁，会话永久报占用。
FLOCK_ENTRY="dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/node-addon-system/lib/flock.js"
if ! unzip -p "$PAYLOAD" "$FLOCK_ENTRY" 2>/dev/null | grep -q "/lock/acquire"; then
  echo "✗ payload 里的 flock.js 不是壳桥版（缺 /lock/acquire）：$PAYLOAD" >&2
  exit 1
fi

p2() { echo "$1" | sed 's#^/storage/emulated/0#/sdcard#'; }
BUILD="$WORK/build"
case "$(realpath -m "$BUILD")" in "$(realpath -m "$WORK")/build") ;; *) echo "✗ staging 路径异常：$BUILD" >&2; exit 2;; esac

tree_hash() {
  ( cd "$1" && find AndroidManifest.xml res src assets -type f 2>/dev/null | sort | while IFS= read -r f; do
      sha256sum "$f"
    done | sha256sum | cut -d' ' -f1 )
}
if [ "$SNAPSHOT_MODE" = 1 ]; then
  [ -z "$SRCROOT" ] || { echo "✗ --snapshot 与 --source-dir 不能同时使用" >&2; exit 2; }
  LIVE_HASH0=$(tree_hash "$SHELL")
  SNAP="$WORK/snapshots/shell-v2-$(date +%Y%m%d-%H%M%S)-$(echo "$LIVE_HASH0" | cut -c1-8)"
  [ ! -e "$SNAP" ] || SNAP="${SNAP}-$$"
  mkdir -p "$SNAP"
  cp -a "$SHELL/AndroidManifest.xml" "$SHELL/res" "$SHELL/src" "$SHELL/assets" "$SNAP/"
  SRCROOT="$SNAP"
  SNAP_HASH=$(tree_hash "$SRCROOT")
  [ "$SNAP_HASH" = "$LIVE_HASH0" ] || { echo "✗ 快照复制后 hash 不一致（live=$LIVE_HASH0 snap=$SNAP_HASH）" >&2; exit 1; }
  LIVE_HASH_START="$LIVE_HASH0"
  echo "== 冻结 shell-v2 快照：$SRCROOT（treeHash=$SNAP_HASH）"
fi
[ -n "$SRCROOT" ] || SRCROOT="$SHELL"
START_HASH=$(tree_hash "$SRCROOT")

# ---- 基本输入检查 ----------------------------------------------------------
for f in "$SRCROOT/AndroidManifest.xml" "$RUN" "$AAPT2" "$AJ" "$D8JAR" "$APKSIGNER" "$KEY" \
         "$NODE" "$SB/scripts/version-check.js" "$SB/scripts/assert-rjava-matches-apk.js" \
         "$SB/scripts/assert-required-assets.js" "$SB/lib/apk-align.js" "$SB/lib/elf-align.js" "$SB/lib/shell-v2-pack.js" \
         "$SB/lib/shell-v2-verify.js" "$SB/lib/shell-v2-info.js" "$SB/shell-v2-required-assets.list" \
         "$SB/scripts/make-payload-manifest.js" "$SB/lib/payload-manifest.js" "$SB/lib/payload-manifest-policy.js" \
         "$SB/scripts/assert-h12-seed.js" \
         "$LIBS/shizuku-api.aar" "$LIBS/shizuku-provider.aar" "$LIBS/shizuku-aidl.aar" \
         "$VOICE_LIBS/sherpa-onnx-classes.jar" "$VOICE_LIBS/kotlin-stdlib-1.9.22.jar" \
         "$VOICE_LIBS/native/arm64-v8a/libsherpa-onnx-jni.so" "$VOICE_LIBS/native/arm64-v8a/libonnxruntime.so"; do
  [ -f "$f" ] || { echo "✗ 缺少构建输入：$f" >&2; exit 1; }
done
[ -d "$SRCROOT/res" ] || { echo "✗ 缺少 shell-v2/res" >&2; exit 1; }
[ -d "$SRCROOT/src" ] || { echo "✗ 缺少 shell-v2/src" >&2; exit 1; }
[ -d "$SRCROOT/assets" ] || { echo "✗ 缺少 shell-v2/assets" >&2; exit 1; }
[ -x "$NODE" ] || { echo "✗ node 不可执行：$NODE" >&2; exit 1; }
mkdir -p "$OUTDIR"
[ -f "$KEY" ] || { echo "✗ 缺少装机签名钥匙：$KEY" >&2; exit 1; }

# ---- 版本（唯一来源 selfbuild/VERSION + 版本规则） -------------------------
PLAN=$("$NODE" "$SB/scripts/version-check.js" --plan) || { echo "✗ 版本规则未通过" >&2; exit 1; }
PLAN_V=$(printf '%s\n' "$PLAN" | sed -n 's/^name=//p')
PLAN_C=$(printf '%s\n' "$PLAN" | sed -n 's/^code=//p')
# dist 可以对外的 versionName 另给（如 2.1）；自用包不设这两个 env，严格跟 VERSION/版本规则。
V="${DSH_L2_VERSION_NAME:-$PLAN_V}"
C="${DSH_L2_VERSION_CODE:-$PLAN_C}"
[ -n "$V" ] && [ -n "$C" ] || { echo "✗ 版本计划解析失败：$PLAN" >&2; exit 1; }
case "$C" in ''|*[!0-9]*) echo "✗ versionCode 非数字：$C" >&2; exit 1;; esac
echo "== L2 shell-v2 构建：versionName=$V versionCode=$C variant=$VARIANT package=$PKG"
echo "   payload: $PAYLOAD"

# 清本次 build 子目录（只清 $WORK/build，不动 payload/provenance 等兄弟文件）
rm -rf "$BUILD"
mkdir -p "$BUILD/gen" "$BUILD/out"

# ---- dev 变体：manifest/资源在构建目录里改，源树不动 -----------------------
# 相对组件名按 manifest 的 package 解析；包名换成 .dev 后必须展开成 Java 类所在的
# com.deepseek.harness.*，否则系统找不到 Activity/Service。R 类用 --custom-package 留在原包。
MANIFEST="$SRCROOT/AndroidManifest.xml"
RES_SRC="$SRCROOT/res"
LINK_CUSTOM=""
if [ "$DEV_MODE" = 1 ]; then
  MANIFEST="$BUILD/AndroidManifest.dev.xml"
  sed -e 's/package="com\.deepseek\.harness"/package="com.deepseek.harness.dev"/' \
      -e 's/com\.deepseek\.harness\.shizuku/com.deepseek.harness.dev.shizuku/' \
      -e 's/com\.deepseek\.harness\.openfile/com.deepseek.harness.dev.openfile/' \
      -e 's/com\.deepseek\.harness\.logshare/com.deepseek.harness.dev.logshare/' \
      -e 's/android:name="\./android:name="com.deepseek.harness./g' \
      "$SRCROOT/AndroidManifest.xml" > "$MANIFEST"
  RES_SRC="$BUILD/res-dev"
  cp -a "$SRCROOT/res" "$RES_SRC"
  sed -i 's/DeepSeek Harness/DeepSeek Harness Dev/g' "$RES_SRC/values/strings.xml"
  LINK_CUSTOM="--custom-package com.deepseek.harness"
fi

# ---- 1) 资源 + Manifest + R.java（aapt2） --------------------------------
echo "== 1/6 aapt2 compile/link"
( LD_LIBRARY_PATH="$AAPT2_LIB" "$AAPT2" version > "$BUILD/aapt2-version.txt" 2>&1 )
AAPT2_VERSION=$(head -1 "$BUILD/aapt2-version.txt")
( LD_LIBRARY_PATH="$AAPT2_LIB" "$AAPT2" compile --dir "$RES_SRC" -o "$BUILD/res.zip" > "$BUILD/aapt2-compile.log" 2>&1 ) || {
  echo "✗ aapt2 compile 失败"; tail -20 "$BUILD/aapt2-compile.log" >&2; exit 1;
}
( LD_LIBRARY_PATH="$AAPT2_LIB" "$AAPT2" link \
    -I "$AJ" --manifest "$MANIFEST" \
    --java "$BUILD/gen" \
    $LINK_CUSTOM \
    --version-code "$C" --version-name "$V" \
    --min-sdk-version 24 --target-sdk-version 28 \
    -o "$BUILD/resources.apk" "$BUILD/res.zip" > "$BUILD/aapt2-link.log" 2>&1 ) || {
  echo "✗ aapt2 link 失败"; tail -30 "$BUILD/aapt2-link.log" >&2; exit 1;
}
R_JAVA="$BUILD/gen/com/deepseek/harness/R.java"
[ -f "$R_JAVA" ] || { echo "✗ aapt2 没产出 R.java：$R_JAVA" >&2; exit 1; }
echo "   aapt2: $AAPT2_VERSION；res.zip $(stat -c%s "$BUILD/res.zip") B；resources.apk $(stat -c%s "$BUILD/resources.apk") B"

# ---- 2) Java 源自动发现 + javac + d8 --------------------------------------
echo "== 2/6 自动发现 shell-v2/src/**/*.java + javac/d8"
SRC_LIST="$BUILD/sources.txt"
find "$SRCROOT/src" -type f -name '*.java' | sort > "$SRC_LIST"
[ -s "$SRC_LIST" ] || { echo "✗ shell-v2/src 下没有 .java" >&2; exit 1; }
sed 's#^/storage/emulated/0#/sdcard#' "$SRC_LIST" > "$BUILD/sources.proot.txt"
echo "   源文件数：$(wc -l < "$SRC_LIST")"

cat > "$BUILD/inner-javac.sh" <<'INNER_EOF'
#!/bin/sh
set -e
BUILD="$1"; AJ="$2"; D8JAR="$3"; RJAVA="$4"; SRC_LIST="$5"; LIBS="$6"; SHERPAJAR="$7"; KOTLINJAR="$8"
AARDIR="$BUILD/aar"; CLSDIR="$BUILD/shizuku-cls"; VOICECLS="$BUILD/sherpa-cls"
rm -rf "$AARDIR" "$CLSDIR" "$VOICECLS" "$BUILD/classes" "$BUILD/dex"
mkdir -p "$AARDIR" "$CLSDIR" "$VOICECLS" "$BUILD/classes" "$BUILD/dex"
# 语音识别运行库（Android JNI + Kotlin 标准库）随壳进 dex；
# 原生 .so 由打包步骤放进 lib/arm64-v8a，由系统解压到 nativeLibraryDir。
( cd "$VOICECLS" && jar xf "$SHERPAJAR" && jar xf "$KOTLINJAR" && rm -rf "$VOICECLS/META-INF" )
for a in shizuku-api shizuku-provider shizuku-aidl; do
  mkdir -p "$AARDIR/$a"
  ( cd "$AARDIR/$a" && jar xf "$LIBS/$a.aar" classes.jar )
  ( cd "$CLSDIR" && jar xf "$AARDIR/$a/classes.jar" )
done
GEN_CP=$(dirname "$(dirname "$(dirname "$RJAVA")")")
CP="$GEN_CP:$AARDIR/shizuku-api/classes.jar:$AARDIR/shizuku-provider/classes.jar:$AARDIR/shizuku-aidl/classes.jar:$SHERPAJAR:$KOTLINJAR"
echo "[proot] javac $(javac -version 2>&1)"
echo "[proot] 源文件数: $(wc -l < "$SRC_LIST") + R.java"
javac -J-Xmx256m -encoding UTF-8 -source 1.8 -target 1.8 -bootclasspath "$AJ" \
  -classpath "$CP" -d "$BUILD/classes" \
  $(cat "$SRC_LIST") "$RJAVA" > "$BUILD/javac.log" 2>&1 || {
  echo "!! javac 失败，日志尾部："; tail -60 "$BUILD/javac.log"; exit 1;
}
if [ -s "$BUILD/javac.log" ]; then
  grep -v "bootstrap class path\|^Note:\|deprecat\|RestrictTo\|unchecked\|Recompile" "$BUILD/javac.log" || true
fi
NCLASS=$(find "$BUILD/classes" -name '*.class' | wc -l)
[ "$NCLASS" -gt 0 ] || { echo "!! javac 产物为空"; exit 1; }
echo "[proot] javac class 数: $NCLASS"
RSP="$BUILD/classes.rsp"
{ find "$BUILD/classes" -name '*.class'; find "$CLSDIR" -name '*.class'; find "$VOICECLS" -name '*.class'; } > "$RSP"
java -Xmx320m -cp "$D8JAR" com.android.tools.r8.D8 --release --lib "$AJ" --min-api 24 \
  --output "$BUILD/dex" "@$RSP" > "$BUILD/d8.log" 2>&1 || {
  echo "!! d8 失败，日志尾部："; tail -60 "$BUILD/d8.log"; exit 1;
}
[ -f "$BUILD/dex/classes.dex" ] || { echo "!! d8 没产出 classes.dex"; exit 1; }
cp "$BUILD/dex/classes.dex" "$BUILD/classes.dex"
echo "[proot] classes.dex: $(stat -c%s "$BUILD/classes.dex") bytes"
INNER_EOF

BUILD_P=$(p2 "$BUILD"); R_JAVA_P=$(p2 "$R_JAVA"); SRC_LIST_P=$(p2 "$BUILD/sources.proot.txt"); LIBS_P=$(p2 "$LIBS"); INNER_P=$(p2 "$BUILD/inner-javac.sh")
SHERPA_P=$(p2 "$VOICE_LIBS/sherpa-onnx-classes.jar"); KOTLIN_P=$(p2 "$VOICE_LIBS/kotlin-stdlib-1.9.22.jar")
JAVAC_VERSION=$(sh "$RUN" javac -version 2>&1 | head -1)
sh "$RUN" sh "$INNER_P" "$BUILD_P" /tc/android.jar /tc/d8.jar "$R_JAVA_P" "$SRC_LIST_P" "$LIBS_P" "$SHERPA_P" "$KOTLIN_P"
[ -f "$BUILD/classes.dex" ] || { echo "✗ d8 没产出 classes.dex" >&2; exit 1; }

# ---- 2.5) payload 清单（t068 §1.2）：默认给旧 payload 补 manifest；使用带清单的新包 ----
echo "== payload 清单：生成/校验 payload-manifest.json（首条）"
PAYLOAD_SOURCE="$PAYLOAD"
PAYLOAD_PACK="$BUILD/payload-with-manifest.zip"
MANIFEST_PROV="$BUILD/payload-manifest-provenance.json"
"$NODE" "$SB/scripts/make-payload-manifest.js" \
  --in "$PAYLOAD_SOURCE" --out "$PAYLOAD_PACK" --provenance "$MANIFEST_PROV"
PAYLOAD="$PAYLOAD_PACK"

# ---- 2.6) H12 静态前端种子：与本次 payload 对版本/commit/静态资源哈希 ----
echo "== H12 静态种子一致性检查"
"$NODE" "$SB/scripts/assert-h12-seed.js" --assets "$SRCROOT/assets" --payload "$PAYLOAD"

# ---- 3) 打包（payload STORE）+ 对齐校验 -----------------------------------
echo "== 3/6 打包未签名 APK（assets/payload.zip STORE）"
UNSIGNED="$BUILD/unsigned.apk"
"$NODE" "$SB/lib/shell-v2-pack.js" \
  --resources-apk "$BUILD/resources.apk" \
  --dex "$BUILD/classes.dex" \
  --assets-dir "$SRCROOT/assets" \
  --libs-dir "$VOICE_LIBS/native" \
  --payload "$PAYLOAD" \
  --out "$UNSIGNED" \
  --summary "$BUILD/pack-summary.json"
"$NODE" "$SB/lib/apk-align.js" "$UNSIGNED" --require-payload

# ---- 4) 签名（唯一钥匙 pkcs12.keystore） -----------------------------------
echo "== 4/6 用 pkcs12.keystore 签名"
SIGNED="$BUILD/signed.apk"
UNSIGNED_P=$(p2 "$UNSIGNED"); SIGNED_P=$(p2 "$SIGNED")
KEY_P="/keys/$(basename "$KEY")"
sh "$RUN" java -cp /tc/apksigner.jar com.android.apksigner.ApkSignerTool sign \
  --ks "$KEY_P" --ks-pass "pass:$KS_PASS" \
  --ks-key-alias "$KEY_ALIAS" --key-pass "pass:$KEY_PASS" $SIGN_EXTRA \
  --out "$SIGNED_P" "$UNSIGNED_P" > "$BUILD/sign.log" 2>&1 || {
  echo "✗ 签名失败"; tail -20 "$BUILD/sign.log" >&2; exit 1;
}
[ -f "$SIGNED" ] || { echo "✗ 签名没产出 APK" >&2; exit 1; }
# apksigner verify 按 manifest 的 minSdk 24 推断：>=24 时默认不验 v1；发行双签包要显式降到
# 23，才能把 v1 也真正验到（否则 v1 签名在包里也会显示 false）。
VERIFY_EXTRA=""
[ "$DIST_MODE" = "1" ] && VERIFY_EXTRA="--min-sdk-version 23"
sh "$RUN" java -cp /tc/apksigner.jar com.android.apksigner.ApkSignerTool verify --verbose --print-certs $VERIFY_EXTRA "$SIGNED_P" > "$BUILD/apksigner-verify.log" 2>&1 || {
  echo "✗ apksigner verify 失败"; tail -20 "$BUILD/apksigner-verify.log" >&2; exit 250;
}
"$NODE" "$SB/lib/apkcert.js" "$SIGNED" > "$BUILD/apkcert.log" 2>&1 || { cat "$BUILD/apkcert.log" >&2; exit 1; }
grep -q "$EXPECT_CERT" "$BUILD/apkcert.log" || { echo "✗ 签名证书不是期望的钥匙（期望 $EXPECT_CERT）" >&2; cat "$BUILD/apkcert.log" >&2; exit 1; }
if [ "$DIST_MODE" = "1" ]; then
  # 发行包要求 v1+v2 双签：旧校验/安装工具只认 v1，而 minSdk 24 时 apksigner 不会自动带 v1；
  # 按 verify 原始结论断言，不能只看 v2 证书块（v2 在、v1 缺席时旧工具仍会判校验不通过）。
  grep -q '^Verified using v1 scheme (JAR signing): true' "$BUILD/apksigner-verify.log" || { echo "✗ 发行包签名缺 v1 方案（兼容只认 v1 的工具）" >&2; sed -n '1,6p' "$BUILD/apksigner-verify.log" >&2; exit 1; }
  grep -q '^Verified using v2 scheme (APK Signature Scheme v2): true' "$BUILD/apksigner-verify.log" || { echo "✗ 发行包签名缺 v2 方案" >&2; sed -n '1,6p' "$BUILD/apksigner-verify.log" >&2; exit 1; }
  grep -q 'v2' "$BUILD/apkcert.log" || { echo "✗ 发行包签名缺 v2 方案" >&2; cat "$BUILD/apkcert.log" >&2; exit 1; }
else
  grep -q 'v2' "$BUILD/apkcert.log" && grep -q 'v3' "$BUILD/apkcert.log" || { echo "✗ 签名缺 v2/v3 方案" >&2; cat "$BUILD/apkcert.log" >&2; exit 1; }
fi

# ---- 5) 包级检查（t073 门禁 + 新包检查 + 对齐） ----------------------------
echo "== 5/6 包级检查"
"$NODE" "$SB/scripts/assert-required-assets.js" "$SIGNED" "$SB/shell-v2-required-assets.list"
"$NODE" "$SB/scripts/assert-rjava-matches-apk.js" "$R_JAVA" "$SIGNED"
"$NODE" "$SB/lib/shell-v2-verify.js" \
  --apk "$SIGNED" --shell-v2 "$SRCROOT" --resources-apk "$BUILD/resources.apk" \
  --payload "$PAYLOAD" --version-name "$V" --version-code "$C" \
  --min-sdk 24 --target-sdk 28 --dex "$BUILD/classes.dex" \
  --package "$PKG" --class-package com.deepseek.harness --report "$BUILD/verify.json"
"$NODE" "$SB/lib/apk-align.js" "$SIGNED" --require-payload

# ---- 6) 候选产物 + build-info（全部检查通过后才落 out） --------------------
END_HASH=$(tree_hash "$SRCROOT")
[ "$START_HASH" = "$END_HASH" ] || { echo "✗ 构建源树在构建期间被改动（start=$START_HASH end=$END_HASH）；放弃落 out" >&2; exit 1; }
if [ "$SNAPSHOT_MODE" = 1 ]; then
  LIVE_HASH_END=$(tree_hash "$SHELL")
  [ "$LIVE_HASH_START" = "$LIVE_HASH_END" ] || {
    echo "✗ live shell-v2 在构建期间被改动（start=$LIVE_HASH_START end=$LIVE_HASH_END）；放弃落 out" >&2; exit 1;
  }
fi
if [ "$DEV_MODE" = 1 ]; then
  KIND=dev
  [ "$SNAPSHOT_MODE" = 1 ] && KIND=dev-snapshot
  BASE="DeepSeekHarness-shell-v2-${KIND}-${V}-code${C}-$(date +%Y%m%d-%H%M%S)-$$"
elif [ "$DIST_MODE" = "1" ]; then
  KIND=dist
  BASE="DeepSeekHarness-v${V}-code${C}-$(date +%Y%m%d-%H%M%S)-$$-dist"
else
  KIND=live
  [ "$SNAPSHOT_MODE" = 1 ] && KIND=snapshot
  BASE="DeepSeekHarness-shell-v2-${KIND}-${V}-code${C}-$(date +%Y%m%d-%H%M%S)-$$"
fi
OUT="$OUTDIR/$BASE.apk"
INFO="$OUTDIR/$BASE.build-info.json"
VERIFY_OUT="$OUTDIR/$BASE.verify.json"
[ ! -e "$OUT" ] && [ ! -e "$INFO" ] && [ ! -e "$VERIFY_OUT" ] || { echo "✗ 输出已存在：$OUT" >&2; exit 1; }
echo "== 6/6 写候选产物"
"$NODE" "$SB/lib/shell-v2-info.js" \
  --out "$BUILD/build-info.json" --apk "$OUT" --apk-source "$SIGNED" \
  --shell-v2 "$SRCROOT" --live-shell-v2 "$SHELL" --candidate-kind "$KIND" \
  --resources-apk "$BUILD/resources.apk" --rjava "$R_JAVA" --dex "$BUILD/classes.dex" \
  --payload "$PAYLOAD" --provenance "$WORK/payload-provenance.json" --seed-snapshot "${DSH_L2_SEED_SNAPSHOT:-$SB/work/payload-new.zip.overlay.json}" \
  --payload-manifest-provenance "$MANIFEST_PROV" \
  --verify "$BUILD/verify.json" --apkcert-log "$BUILD/apkcert.log" \
  --version-name "$V" --version-code "$C" --package "$PKG" \
  --aapt2 "$AAPT2_VERSION" --javac "$JAVAC_VERSION" --android-jar "$AJ" --d8-jar "$D8JAR" \
  --aapt2-bin "$AAPT2" --apksigner-jar "$APKSIGNER"
mv "$BUILD/verify.json" "$VERIFY_OUT"
mv "$BUILD/build-info.json" "$INFO"
mv "$SIGNED" "$OUT"
echo "✓ 候选 APK：$OUT（$(stat -c%s "$OUT") 字节）"
echo "✓ build-info：$INFO"
echo "✓ verify 报告：$VERIFY_OUT"
echo "✓ 构建完成（未装机、未发布）"
exit 0

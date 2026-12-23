#!/system/bin/sh
# shell-v2 发行包构建入口（自用/发行共用 build-shell-v2.sh；旧 v118 链保留在 make-dist-apk-v118-legacy.sh）。
# 输入：当前 selfbuild/VERSION 对应的自用 payload（DSH_DIST_PAYLOAD 可显式指定），以及 shell-v2 源码。
# 默认用 live shell-v2 冻结快照；要对齐某次自用候选就传 DSH_DIST_SHELL_SRC=<快照目录>。
# 输出：selfbuild/out/DeepSeekHarness-v<V>-code<C>-<ts>-<pid>-dist.apk + build-info/verify + release-v<V>-code<C>.json。
# 发行签名默认 dist.keystore/distkey、v1+v2 双签（v3 关闭；Android 9 上 v3 的安装失败旧账仍在）。
# v1 必须显式打开：minSdk 24 时 apksigner 默认不签 v1，只认 v1 的校验/安装工具会报签名校验不通过。
# DSH_DIST_V3=1 可开 v3（v1+v2+v3）。
# 预览：--print-plan
set -eu
F=/data/user/0/com.deepseek.harness/files
R="${DSH_PROJECT:-$(cd "$(dirname "$0")/../.." && pwd)}"
SB="$R/selfbuild"; OVL="$SB/build-overlay"; NODE="$F/.bin/node"; RUN="$F/work/linux/run.sh"
export LD_LIBRARY_PATH="$F/payload/runtime/lib:${LD_LIBRARY_PATH:-}"
export DSH_PROJECT="$R"
# 自用版本（VERSION / 已出自用包）是 dist 的底；对外发布可以用 DSH_DIST_VERSION_NAME（或 release.sh 传的
# DSH_DIST_VERSION）覆盖 versionName，但 versionCode 必须复用自用那版的号。
PLAN=$("$NODE" "$SB/scripts/version-check.js" --current) || exit 1
SELF_V=$(echo "$PLAN" | sed -n 's/^name=//p'); SELF_C=$(echo "$PLAN" | sed -n 's/^code=//p')
[ -n "$SELF_V" ] && [ -n "$SELF_C" ] || { echo "✗ 无法解析自用版本计划：$PLAN"; exit 1; }
DIST_V="${DSH_DIST_VERSION_NAME:-${DSH_DIST_VERSION:-$SELF_V}}"
C="${DSH_DIST_CODE:-$SELF_C}"
case "$DIST_V" in ''|.*|*.|*..*) echo '✗ DSH_DIST_VERSION_NAME 不能为空或以点开头/结尾/含连续点'; exit 2 ;; esac
case "$DIST_V" in */*|*\\*|*' '*|*'	'*) echo '✗ DSH_DIST_VERSION_NAME 不能含路径分隔符或空白'; exit 2 ;; esac
case "$DIST_V" in [!0-9]*) echo '✗ DSH_DIST_VERSION_NAME 必须以数字开头'; exit 2 ;; esac
"$NODE" -e 'const v=process.argv[1];if(!/^[0-9]+(\.[0-9]+)+([-+][0-9A-Za-z.\u4e00-\u9fff_-]+)?$/.test(v)){console.error("✗ 发行版本名必须形如 1.2 或 1.2.3-后缀，收到: "+v);process.exit(2)}' "$DIST_V" || exit 2
case "$C" in ''|*[!0-9]*|0*) echo '✗ DSH_DIST_CODE must be a canonical integer in 1..2147483647'; exit 2 ;; esac
[ "$C" -ge 1 ] && [ "$C" -le 2147483647 ] || { echo '✗ DSH_DIST_CODE out of range'; exit 2; }
[ "$C" = "$SELF_C" ] || { echo "✗ 发行包 versionCode 必须复用自用 ${SELF_V}(${SELF_C}) 的号，收到 $C"; exit 1; }
"$NODE" "$SB/scripts/version-check.js" --dist --name "$SELF_V" --code "$C" || exit 1
if [ "${1:-}" = "--print-plan" ]; then
  printf 'version=%s\ncode=%s\ninternalVersion=%s\noutput=DeepSeekHarness-v%s-code%s-<timestamp>-<pid>-dist.apk\npayload=%s\n' "$DIST_V" "$C" "$SELF_V" "$DIST_V" "$C" "${DSH_DIST_PAYLOAD:-<latest payload-$SELF_V-*.zip>}"
  exit 0
fi
# 1) 发行载荷：取自用同版 payload（已是 overlay 的最终字节），再做发行侧净化/瘦身/隐私闸。
PAY_SRC="${DSH_DIST_PAYLOAD:-}"
if [ -z "$PAY_SRC" ]; then
  PAY_SRC=$(ls -t "$SB/work/shell-v2"/payload-"$SELF_V"-*.zip 2>/dev/null | grep -v -- '-manifest-' | head -n 1 || true)
fi
[ -f "$PAY_SRC" ] || { echo "✗ 找不到 payload：$PAY_SRC（用 DSH_DIST_PAYLOAD 指定）"; exit 1; }
KEY="$F/keys/dist.keystore"; PASSFILE="$F/keys/dist.keystore.pass"
[ -s "$KEY" ] && [ -s "$PASSFILE" ] || { echo '✗ Distribution key/passfile must already exist'; exit 1; }
IFS= read -r PASS < "$PASSFILE"; [ -n "$PASS" ] || exit 1
PY=""; for candidate in "$F/payload/bin/python3" "$F/bin/python3"; do [ ! -x "$candidate" ] || { PY="$candidate"; break; }; done
[ -n "$PY" ] || PY=$(command -v python3) || { echo '✗ Python required; privacy scan cannot be skipped'; exit 1; }
DW="${DSH_DIST_WORK:-$SB/work/dist-shell-v2-$(date +%Y%m%d-%H%M%S)-$$}"
OUTDIR="${DSH_DIST_OUT:-$SB/out}"
mkdir -p "$DW" "$OUTDIR"
PAY="$DW/payload-dist-src.zip"; cp "$PAY_SRC" "$PAY"
runlog() { log="$DW/step.log"; if "$@" > "$log" 2>&1; then tail -2 "$log"; else echo "✗ Step failed (log $log)"; tail -30 "$log"; exit 1; fi; }
echo "== 发行载荷净化：$(basename "$PAY_SRC")"
runlog "$NODE" "$SB/scripts/strip-dist-payload.js" "$PAY"
runlog "$NODE" "$SB/scripts/fix-frontend-cache-token.js" "$PAY"
runlog "$NODE" "$SB/scripts/sanitize-dist-payload.js" "$PAY"
runlog "$NODE" "$SB/scripts/assert-dist-privacy.js" "$PAY"
runlog "$PY" "$SB/scripts/scan-names.py" "$PAY"
runlog "$NODE" "$SB/scripts/slim-dist-payload.js" "$PAY"
runlog "$NODE" "$SB/scripts/assert-payload-imports.js" "$PAY" --quiet
runlog "$NODE" "$SB/scripts/assert-named-exports.js" "$PAY" --quiet
runlog "$NODE" "$SB/scripts/assert-client-inject-provided.js" "$PAY"
# 2) 构建：build-shell-v2 负责 aapt2/141 Java/d8/payload 清单+种子/打包/签名/包级 verify。
[ -f "$SB/work/shell-v2/payload-provenance.json" ] && cp "$SB/work/shell-v2/payload-provenance.json" "$DW/"
SIGN_EXTRA="--v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled false"
[ "${DSH_DIST_V3:-0}" = "1" ] && SIGN_EXTRA="--v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true"
SRC_SHELL="${DSH_DIST_SHELL_SRC:-}"
export DSH_L2_WORK="$DW" DSH_L2_OUT="$OUTDIR" DSH_L2_KEY="$KEY" DSH_L2_KS_PASS="$PASS" \
  DSH_L2_KEY_ALIAS="distkey" DSH_L2_KEY_PASS="$PASS" DSH_L2_EXPECT_CERT="${DSH_L2_EXPECT_CERT:-17:19:40:4F}" \
  DSH_L2_SIGN_EXTRA="$SIGN_EXTRA" DSH_L2_DIST=1 DSH_L2_VERSION_NAME="$DIST_V" DSH_L2_VERSION_CODE="$C"
echo "== shell-v2 构建（$([ -n "$SRC_SHELL" ] && echo "冻结源 $SRC_SHELL" || echo live 快照)）"
if [ -n "$SRC_SHELL" ]; then
  sh "$SB/scripts/build-shell-v2.sh" --source-dir "$SRC_SHELL" --payload "$PAY" > "$DW/build.log" 2>&1 || { echo "✗ shell-v2 构建失败"; tail -30 "$DW/build.log"; exit 1; }
  USED_SRC="$SRC_SHELL"
else
  sh "$SB/scripts/build-shell-v2.sh" --snapshot --payload "$PAY" > "$DW/build.log" 2>&1 || { echo "✗ shell-v2 构建失败"; tail -30 "$DW/build.log"; exit 1; }
  USED_SRC=$(sed -n 's/^== 冻结 shell-v2 快照：\(.*\)（treeHash=.*/\1/p' "$DW/build.log" | head -n 1)
  [ -n "$USED_SRC" ] || { echo "✗ 无法从构建日志解析 shell-v2 快照路径"; exit 1; }
fi
tail -3 "$DW/build.log"
OUT=$(sed -n 's/^✓ 候选 APK：\(.*\)（[0-9]* 字节）$/\1/p' "$DW/build.log" | tail -n 1)
[ -f "$OUT" ] || { echo "✗ 构建日志里没有候选 APK 路径"; exit 1; }
# 3) 编译收据 / 打包资产收据 / artifact 收据：让发布证据链能认领这个包（shell-v2 不再生成旧 v118 的 marker 文本）。
B="$DW/build"
runlog env DSH_DIST_VERSION="$DIST_V" DSH_DIST_CODE="$C" "$NODE" "$SB/scripts/release-receipts.mjs" compile-begin \
  --rjava "$B/gen/com/deepseek/harness/R.java" --sources "$B/sources.txt" --inner "$B/inner-javac.sh" \
  --mode shell-v2 --producer aapt2 --shell-v2-source "$USED_SRC" --out "$DW/compile-inputs.json"
runlog env DSH_DIST_VERSION="$DIST_V" DSH_DIST_CODE="$C" "$NODE" "$SB/scripts/release-receipts.mjs" compile-finish \
  --inputs "$DW/compile-inputs.json" --dex "$B/classes.dex" --out "$DW/compile-receipt.json"
"$NODE" - "$SB/lib/ziptool.js" "$OUT" "$B/payload-with-manifest.zip" "$USED_SRC/assets" "$DW/packed-assets.json" > "$DW/packed-assets.log" 2>&1 <<'JS' || { echo "✗ packed-assets 生成失败"; tail -20 "$DW/packed-assets.log"; exit 1; }
const fs=require('node:fs'), crypto=require('node:crypto');
const {readZip,readEntry}=require(process.argv[2]);
const [apk,payload,assetsDir,out]=process.argv.slice(3);
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const assets=[];
for(const e of readZip(apk,{load:false}).filter(x=>x.name.startsWith('assets/'))){
  const content=readEntry(apk,e);
  const source = e.name==='assets/payload.zip' ? payload : assetsDir+'/'+e.name.slice('assets/'.length);
  if(!fs.existsSync(source)) throw new Error('missing source '+source);
  const sc=fs.readFileSync(source);
  if(sc.length!==content.length || sha(sc)!==sha(content)) throw new Error('asset mismatch '+e.name+' source '+source);
  assets.push({name:e.name,source,sha256:sha(content),size:content.length});
}
fs.writeFileSync(out, JSON.stringify({schema:1,kind:'packed-assets',assets},null,2)+'\n');
console.log('packed assets',assets.length);
JS
ARTIFACT="${DSH_ARTIFACT_RECEIPT:-$OUTDIR/release-v$DIST_V-code$C.json}"
runlog env DSH_DIST_VERSION="$DIST_V" DSH_DIST_CODE="$C" "$NODE" "$SB/scripts/release-receipts.mjs" artifact \
  --apk "$OUT" --compile "$DW/compile-receipt.json" --payload "$B/payload-with-manifest.zip" \
  --checks "$SB/checks.manifest" --signature "$B/apksigner-verify.log" --assets "$DW/packed-assets.json" --out "$ARTIFACT"
echo "✓ 候选 APK：$OUT"
echo "✓ artifact 收据：$ARTIFACT"
echo "✓ 证据目录：$DW"
# 4) 发行门禁：默认跑 gate.sh（产/签/隐私/静态/隔离）；DSH_DIST_SKIP_GATE=1 可跳过只出候选。
if [ "${DSH_DIST_SKIP_GATE:-0}" != "1" ]; then
  echo "== 发行门禁 gate.sh（端口 ${DSH_DIST_GATE_PORT:-3099}）"
  DSH_DIST=1 DSH_EXPECT_VERSION="$DIST_V" DSH_EXPECT_CODE="$C" \
    DSH_OVERLAY_DIR="${DSH_OVERLAY_DIR:-$SB/build-overlay}" \
    sh "$SB/scripts/gate.sh" "$OUT" "${DSH_DIST_GATE_PORT:-3099}" > "$DW/gate.log" 2>&1 || { echo "✗ gate.sh 拒绝"; tail -40 "$DW/gate.log"; exit 1; }
  tail -4 "$DW/gate.log"
fi

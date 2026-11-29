#!/system/bin/sh
# Build one explicitly selected dist artifact. Compilation is a prior step.
# Required: DSH_DIST_VERSION=<name> DSH_DIST_CODE=<1..2147483647>
# Preview without building: append --print-plan. Historical versioned scripts remain unchanged.
set -eu
F=/data/user/0/com.deepseek.harness/files
R="${DSH_PROJECT:-$(cd "$(dirname "$0")/../.." && pwd)}"
SB="$R/selfbuild"; OVL="$SB/build-overlay"
DIST="$OVL/dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-web-frontend/dist"
NODE="$F/.bin/node"
RUN="$F/work/linux/run.sh"
export LD_LIBRARY_PATH="$F/payload/runtime/lib:${LD_LIBRARY_PATH:-}"
export DSH_PROJECT="$R"
V="${DSH_DIST_VERSION:-}"; C="${DSH_DIST_CODE:-}"
# 未显式指定时，按 selfbuild/VERSION + 本机已出的同名包取：自用装过的那一版就是对外要发的
# 这一版，同一个号。显式给则照旧校验，写错就停。
if [ -z "$V" ] && [ -z "$C" ]; then
  PLAN=$("$NODE" "$SB/scripts/version-check.js" --current) || exit 1
  V=$(echo "$PLAN" | sed -n 's/^name=//p'); C=$(echo "$PLAN" | sed -n 's/^code=//p')
fi
case "$V" in ''|*[!0-9.]*|.*|*.|*..*) echo '✗ DSH_DIST_VERSION must contain digits/dots and no empty segment'; exit 2 ;; esac
case "$C" in ''|*[!0-9]*|0*) echo '✗ DSH_DIST_CODE must be a canonical integer in 1..2147483647'; exit 2 ;; esac
[ "$C" -ge 1 ] && [ "$C" -le 2147483647 ] || { echo '✗ DSH_DIST_CODE out of range'; exit 2; }
# 发行包不是新版本：名字和号都必须对上「已经自用装过的那一版」，自己编一个号就停。
"$NODE" "$SB/scripts/version-check.js" --dist --name "$V" --code "$C" || exit 1
if [ "${1:-}" = "--print-plan" ]; then
  printf 'version=%s\ncode=%s\noutput=DeepSeekHarness-v%s-code%s-<timestamp>-<pid>-dist.apk\n' "$V" "$C" "$V" "$C"
  exit 0
fi
BASE="${DSH_BASE_APK:-$("$NODE" "$SB/lib/base-apk.js" --dist --path)}"
[ -f "$BASE" ] || { echo "✗ 底包不存在：$BASE（发行底包见 selfbuild/lib/base-apk.js 的 PINNED_DIST）"; exit 1; }
# 底包钉 sha256：`/selfbuild/work/*` 被 .gitignore，这份 162MB 是本机缓存，被清掉或换成
# 另一个同名包时**没有任何告警**；而 295 的产物看起来可能和原来一模一样（current 真补丁
# 早烘进底包了），事后无法从产物反推底包被换过。所以存在性检查之外再验内容。
# 声明值只有一处：lib/base-apk.js 的 PINNED_DIST。逃生口：DSH_BASE_SHA256=<新值>。
BASE_SHA256="${DSH_BASE_SHA256:-$("$NODE" "$SB/lib/base-apk.js" --dist --sha256)}"
case "$BASE_SHA256" in
  *[!0-9a-f]*|'') echo '✗ DSH_BASE_SHA256 必须是 64 位小写十六进制'; exit 2 ;;
esac
[ "${#BASE_SHA256}" -eq 64 ] || { echo '✗ DSH_BASE_SHA256 必须是 64 位小写十六进制'; exit 2; }
BASE_ACTUAL_SHA256=$(sha256sum "$BASE" | cut -d' ' -f1)
[ "$BASE_ACTUAL_SHA256" = "$BASE_SHA256" ] || {
  echo "✗ 底包被换过：$BASE"
  echo "  期望 sha256 $BASE_SHA256"
  echo "  实际 sha256 $BASE_ACTUAL_SHA256"
  echo "  合法换底包请改本脚本默认值，或 DSH_BASE_SHA256=<新值> make-dist"
  exit 1
}
[ -z "${DSH_BASE:-}" ] || [ "$(realpath "$DSH_BASE")" = "$(realpath "$BASE")" ] || { echo '✗ Wrong APK base'; exit 1; }
export DSH_BASE="$BASE"
DEX="$SB/work/appbuild/out/classes.dex"
RECEIPTS="$SB/scripts/release-receipts.mjs"
COMPILE="$SB/work/appbuild/out/compile-receipt.json"
"$NODE" "$RECEIPTS" compile-check --receipt "$COMPILE" --dex "$DEX"
mkdir -p "$SB/work" "$SB/out"
KEY="$F/keys/dist.keystore"; PASSFILE="$F/keys/dist.keystore.pass"
[ -s "$KEY" ] && [ -s "$PASSFILE" ] || { echo '✗ Distribution key/passfile must already exist'; exit 1; }
IFS= read -r PASS < "$PASSFILE"
[ -n "$PASS" ] || exit 1
PY=""
for candidate in "$F/payload/bin/python3" "$F/bin/python3"; do [ ! -x "$candidate" ] || { PY="$candidate"; break; }; done
if [ -z "$PY" ]; then PY=$(command -v python3) || { echo '✗ Python required; privacy scan cannot be skipped'; exit 1; }; fi
runlog() {
  log="$SB/work/dist-step.log"
  if "$@" > "$log" 2>&1; then tail -2 "$log"; else echo "✗ Step failed (log $log)"; tail -20 "$log"; exit 1; fi
}
# Per-run backup is never deleted until every moved seed entry has returned.
BK="$SB/work/dist-backup-$$"
[ ! -e "$BK" ] || { echo '✗ Backup path already exists; inspect manually'; exit 1; }
[ "$(realpath -m "$BK")" = "$(realpath "$SB/work")/dist-backup-$$" ] || exit 1
mkdir -p "$BK/dshhome-extra"
restore_dist() {
  result=0
  # 背景图层三件套（dsh-bg.css / dsh-bg-user.png / dsh-bg.svg）已整体下线，
  # 备份/归还逻辑随之删除：它们不再是「发行时临时挪走」，而是「包里本来就没有」。
  for source in "$BK/dshhome-extra"/* "$BK/dshhome-extra"/.[!.]* "$BK/dshhome-extra"/..?*; do
    [ -e "$source" ] || continue
    name=$(basename "$source"); dest="$OVL/dshhome/$name"
    [ "$(realpath -m "$source")" = "$(realpath "$BK/dshhome-extra")/$name" ] || { result=1; continue; }
    [ ! -e "$dest" ] && mv "$source" "$dest" || result=1
  done
  if [ "$result" -eq 0 ]; then
    [ "$(realpath "$BK")" = "$(realpath "$SB/work")/dist-backup-$$" ] || return 1
    rm -rf "$BK"
  else echo "✗ Restore incomplete; preserved backup at $BK" >&2
  fi
  return "$result"
}
cleanup() { status=$?; trap - EXIT HUP INT TERM; if [ -d "$BK" ]; then restore_dist || status=1; fi; exit "$status"; }
trap cleanup EXIT
trap 'exit 130' HUP INT TERM
export DSH_SKIP_BG_SYNC=1
# 背景图层三件套必须**根本不在** overlay 里：样式表、机主照片、内置矢量星空。
# 以前是「发行时挪出去、出包再挪回来」，现在源头就没有了 —— 在这里拦一道是为了
# 让「谁把旧文件拷回 overlay」在打包开始 30 秒内暴露，而不是等到装上去看见壁纸。
for _gone in dsh-bg.css dsh-bg-user.png dsh-bg.svg; do
  [ ! -e "$DIST/$_gone" ] || { echo "✗ overlay 里还有背景图层资产：$DIST/$_gone"; exit 1; }
done
# 随包内置插件在 profiles 的落地（v1.38 起必须随包：冷启动 FORCE_OVERWRITE 要有源，
# 否则"插件改了不生效"的老毛病在发行包里依旧存在）。只允许内置插件目录，
# 防止把开发机上的用户插件 .pnpm / 个人状态打进发行包 —— 多一个条目就失败退出。
PROF_MOD="$OVL/dshhome/profiles/web/node_modules"
if [ -d "$PROF_MOD" ]; then
  PROF_ALLOW="dsh-android-console dsh-plugin-auto-summary-policy dsh-plugin-session-rewind dsh-plugin-turn-notify dsh-session-delete dsh-codex-power-slider dsh-doc-media dsh-doc-actions dsh-smart-search dsh-plugin-roundtable dsh-ppt fflate @deepseek-ai @office-kit dsh-memory-ui dsh-user-profile dsh-plugin-another-me dsh-plugin-neuron-hub dsh-tool-gate dsh-multi-edit dsh-plugin-food-card dsh-settings-extensions dsh-self-card"
  for child in "$PROF_MOD"/* "$PROF_MOD"/.[!.]* "$PROF_MOD"/..?*; do
    [ -e "$child" ] || continue
    pname=$(basename "$child")
    case " $PROF_ALLOW " in *" $pname "*) ;; *)
      echo "✗ dshhome/profiles 落地只允许内置插件，多出条目：$pname" >&2; exit 1 ;;
    esac
  done
fi
# tools：班组工具（crew.js / crew-selftest.sh / weekly.js / browser.js）的唯一发行来源。
# 底包只带前三样，browser.js 由班组技能引用却从来没进过任何底包，装出来的机器上那份技能
# 等于指着一个不存在的脚本。收进来之前已逐字节核对：overlay 里与底包同名的三份完全一致，
# 所以这里不会引入任何行为变化，只是让"新增的工具文件"有路可走。
# tool-gate.json：发行版默认值，不是个人配置。插件在缺文件时按 enabled:true 走
# （dsh-tool-gate/lib/index.js 的 DEFAULT），用户装上去开局只看见 bash 和 tool_load，
# 翻工具列表会以为高级功能没随包。overlay 里这份是 {"enabled": false}，与开发机
# 运行树里那份同名同义 —— 收进来才能做到"出厂即全量工具"。
DHOME_ALLOW="skills cordis.patch.yml profiles tools tool-gate.json"
if [ -d "$OVL/dshhome" ]; then
  for source in "$OVL/dshhome"/* "$OVL/dshhome"/.[!.]* "$OVL/dshhome"/..?*; do
    [ -e "$source" ] || continue
    name=$(basename "$source")
    case " $DHOME_ALLOW " in *" $name "*) ;; *)
      [ "$(realpath "$source")" = "$(realpath "$OVL/dshhome")/$name" ] || exit 1
      mv "$source" "$BK/dshhome-extra/$name"
      ;;
    esac
  done
fi
# 壁纸口径：三个资产已下线，这里不再改写 CSS —— 连文件都不存在，sed 无从下手。
# 发行包与自用包同一条口径：谁的包里都没有壁纸层。上面已经在 overlay 里拦过存在性，
# 这一段兜的是「底包带进来」：payload-patch 只能覆盖不能删除，所以真正的删除落在
# lib/slim-payload.js 的 slimDrop()；这里断言结果，防止那条规则被人改回去。
for _gone in dsh-bg.css dsh-bg-user.png dsh-bg.svg; do
  runlog "$NODE" -e 'process.exit(require("fs").existsSync(process.argv[1])?1:0)' "$DIST/$_gone"
done
cd "$SB"
runlog sh "$SB/selfbuild.sh" payload
runlog sh "$SB/selfbuild.sh" patch
# 2026-11-08：patch 阶段只做 overlay 整文件覆盖，**从不重放 selfbuild/patches/*.diff**
# （那是 stage-kernel.sh 那条「装内核」链的活）。结果：补丁进了仓库、出包全绿、
# 装上去却没有那个修复。终端 ENOENT、预设报错两条修复就是这么静默丢掉的。
# 这一步把补丁按锚点重放进 payload 的内核树；没匹配上会 exit 1，不会假装成功。
runlog sh "$SB/scripts/apply-patches-to-payload.sh" "$SB/work/payload-new.zip"
# 2026-11-07：入口页缓存戳定点对齐。index.html 是上游文件，按白屏教训不许整文件进
# overlay，进包的一直是底本里那份，而底本的戳是旧的 → 手机端命中浏览器旧 mobile.css
# 缓存，表现为「样式不对」（刚出过白屏，最容易被误判成还没修好）。这里只换 ?v= 后面
# 那段（1 行 1 处），其它字节一个不动；幂等，未命中/命中多处会自报 exit 1。
runlog "$NODE" "$SB/scripts/fix-frontend-cache-token.js" "$SB/work/payload-new.zip"
runlog "$NODE" "$SB/scripts/strip-dist-payload.js" "$SB/work/payload-new.zip"
# pi-ai 的 openai-completions.js 必须**恰好是 overlay 那一份**，按 md5 锁死。
#
# strip 从 2026-11-15 起不再删这个文件：删了 lazy 入口的 import 就指向空模块，
# 任何 OpenAI 兼容自定义端点调用即崩，而且崩在模块解析上，看着像设备文件坏了。
#
# 这里原本锁的是上游 npm 原版字节，理由写在当年的改动里 ——「发行包不带本机补丁」。
# 但那份原版有真缺陷：网关把并行工具调用压到同一 index 时，按 index 先归并会把两份
# JSON 参数拼成一条，解析必然失败（MALFORMED_RESPONSE）。修复只改归并顺序，不改任何
# 调用约定，也不含任何本机特有信息，对线上用户同样是缺陷修复，因此发行线也带它。
#
# 锁死的作用因此变成：证明进包的是 overlay 那一份，而不是底包里躺着的旧版。
# 底包 311 / 347 里那一份都是 88cdd3ec，与这里要求的 db247c99 不同 —— 一旦 overlay
# 覆盖没生效、或有人把 overlay 那份换回原版，这条立刻红，不会出一个带着旧缺陷的发行包。
runlog "$PY" -c 'import sys,zipfile,hashlib
n="dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@earendil-works/pi-ai/dist/api/openai-completions.js"
d=zipfile.ZipFile(sys.argv[1]).read(n)
a=hashlib.md5(d).hexdigest()
print("pi-ai openai-completions: %d B  %s" % (len(d), a))
sys.exit(0 if a=="db247c99ba59605b4e89d58d07208dd8" else 1)' "$SB/work/payload-new.zip"
# 2026-11-06 发行隐私整改：脱敏必须作用在**最终 payload** 上。
# 底包 base-current-175.apk 里躺的是未脱敏的旧插件文案，patch 阶段会把旧版盖回来；
# 反过来设备运行树也会被冷启动 FORCE_OVERWRITE 重铺 —— 两头都不可信，只信这里。
runlog "$NODE" "$SB/scripts/sanitize-dist-payload.js" "$SB/work/payload-new.zip"
# 改完自己判不算数：独立判据必须绿，否则 set -e 直接中止，不会走到签名和 out/。
runlog "$NODE" "$SB/scripts/assert-dist-privacy.js" "$SB/work/payload-new.zip"
# 2026-11-07：称呼类词表卡口（放在 slim 之前 —— slim 只做重复文件去重，不该在它后面才发现问题）。
# assert-dist-privacy 只认四个唤醒词；`哥`-class（哥的/哥定/告诉哥…）既不被 sanitize 修，
# 也不被任何门禁发现，296 就是这么带着 6 处称呼发出去的。裸「哥」放行只按「路径+词」双条件
# （见 scan-names.py 里的 ALLOW 表），不做文件级放行 —— 文件级放行会把夹带一起放过。
runlog "$PY" "$SB/scripts/scan-names.py" "$SB/work/payload-new.zip"
runlog "$NODE" "$SB/scripts/slim-dist-payload.js" "$SB/work/payload-new.zip"
# 懒加载入口必须指得到实现文件。*.lazy.js 是常量大小的壳，`import()` 在真正调用那个 API
# 之前不执行 —— 所以「实现文件被剔除」在装包、冷启动、切模型、跑别的 provider 时全都不报错，
# 只有用户点到一个走这个 API 的 provider 才崩在模块解析上，报错还指着一条文件路径，
# 看着像设备上文件坏了，实际是包里从来没带。剔除规则一改就可能再删掉另一个文件，
# 所以判据不写死文件名：逐条解析 lazy 入口里的相对 import，目标不在包里的、或 0 字节的，都不许发。
# 位置在 slim 之后 —— 校验的是最终要发出去的那份字节，中间任何一步带走文件都能被咬住。
runlog "$NODE" "$SB/scripts/assert-payload-imports.js" "$SB/work/payload-new.zip"
# 自家前端插件必须在装载期就装得起来。插件是经典脚本，factory 同步执行，顶格表达式
# 那一刻就求值 —— 「先用了、后声明」的 TDZ 于是表现为整个插件不激活，报错只有一行
# Cannot access 'X' before initialization，看不出是哪个文件、也看不出是顺序问题。
# 语法合法、静态检查全绿，只有真跑一次 factory 才看得见，所以这里判的就是跑一次。
# 只判 overlay 里带的插件：上游插件在无菌沙箱里会缺平台面，那是环境假阳性。
runlog "$NODE" "$SB/scripts/assert-client-factory-loads.js" "$SB/work/payload-new.zip" "$SB/build-overlay"
# 2026-11-07：世代卡口（v1.48/code296 事故防复发）。
# 坏包的两条故障链都能在这里被拦下 —— ①前端：dist/index.html 引用的 bundle 必须真在包里
# （旧 index.html 引用 index-BXV-oxvX.js 那套 → 白屏）；②内核：任何 @deepseek-ai 包只要
# "与干净树不同、又与旧世代树(kernels/*.disabled)字节相同"，就判定整文件旧版被覆盖进来
# （旧 dsh-host-webserver 21586B → 已认证请求 400 → ERR_HTTP_RESPONSE_CODE_FAILURE）。
# 参考树/旧树缺失时脚本判「无法判定」并 exit 2（唯一例外是显式 --no-kernel-baseline，打横幅才允许 0）。
# 参考树取底包里那份 payload，而不是设备运行树：运行树会被冷启动重铺、也会被人手工
# patch 过（照着一个动过的地方判断"这个文件是不是旧的"，判出来的结论不可信）。
REFZIP="$SB/work/payload-ref.zip"
runlog "$PY" -c 'import sys,zipfile,shutil; s=zipfile.ZipFile(sys.argv[1]).open("assets/payload.zip"); f=open(sys.argv[2],"wb"); shutil.copyfileobj(s,f,1<<20); f.close()' "$BASE" "$REFZIP"
# 旧世代基线（kernels/*.disabled、.up/cand）不随仓库分发，本机这几棵已经不在了。
# 所以按"存在才传"：一棵都没有时显式 --no-kernel-baseline，让脚本打降级横幅、
# 且绝不说"世代一致"；缺基线又不加开关时脚本 exit 2，会把出包活活卡死，
# 所以这个开关必须跟着判断走，不能写死。补回基线：归档的内核 tar（根目录没有
# dshroot/ 前缀）解到 kernels/<版本>.disabled/dshroot，这段自动恢复逐条比对，不改代码。
# （这条链上的旧树路径不含空格；自定义 DSH_OLD_K* 时也别放空格。）
OLD_ARGS=""
for d in "${DSH_OLD_K1:-/data/user/0/com.deepseek.harness/files/kernels/0.2.1-rc.5.disabled}" \
         "${DSH_OLD_K2:-/data/user/0/com.deepseek.harness/files/kernels/0.2.1-rc.2.disabled3}" \
         "${DSH_OLD_K3:-/data/user/0/com.deepseek.harness/files/.up/cand}"; do
  if [ -d "$d" ]; then OLD_ARGS="$OLD_ARGS --old $d"; fi
done
if [ -z "$OLD_ARGS" ]; then OLD_ARGS=" --no-kernel-baseline"; fi
runlog "$NODE" "$SB/scripts/check-payload-version-coherence.js" \
  --payload "$SB/work/payload-new.zip" \
  --ref "${DSH_CLEAN_PAYLOAD:-$REFZIP}" \
  $OLD_ARGS \
  --overlay "$OVL"
runlog "$NODE" "$RECEIPTS" payload-check --payload "$SB/work/payload-new.zip" --checks "$SB/checks.manifest" --dist yes
runlog sh "$SB/selfbuild.sh" pack --dex "$DEX" --asset "$R/v118/android-app/splash/boot.html:assets/boot.html" --asset "$R/v118/android-app/splash/fallback.html:assets/fallback.html"
runlog sh "$SB/selfbuild.sh" mark
runlog "$NODE" "$SB/scripts/set-apk-version.js" "$SB/work/unsigned.apk" "$SB/work/unsigned-v.apk" --name "$V" --code "$C" --share-target com.deepseek.harness.MainActivity
# 2026-11-07：隐私/purge 检查前移到签名之前 —— 带 purge 痕迹、带私人称谓的包
# 不该先被签出来再被拦（签了就有产物、就有 .idsig，人一疏忽就发出去了）。
# 这一道是闸门（不写报告），签名之后那道仍然写哈希绑定报告 + evidence 收据，
# 判据是同一个 scan()，不存在「早的这道松一点」。
runlog "$PY" "$SB/scripts/scan-dist-privacy.py" --apk "$SB/work/unsigned-v.apk" --base-apk "$BASE" --overlay "$OVL"
OUT="$SB/out/DeepSeekHarness-v$V-code$C-$(date +%Y%m%d-%H%M%S)-$$-dist.apk"
[ ! -e "$OUT" ] || exit 1
# 2026-11-08：v3 签名在 Android 9(API 28) 上出现过「APK Signature Scheme v3:
# SHA-256 digest of contents did not verify」的装机失败，而同一份内容只签 v2 时
# 解析正常。v2 自 Android 7 起全支持，本包 minSdk=24，不需要 v3 的任何能力，
# 所以默认留 v2；确需 v3 时置 DSH_DIST_V3=1。
V3FLAG="--v3-signing-enabled false"
[ "${DSH_DIST_V3:-0}" = "1" ] && V3FLAG="--v3-signing-enabled true"
if ! sh "$RUN" java -cp /tc/apksigner.jar com.android.apksigner.ApkSignerTool sign \
  --ks /keys/dist.keystore --ks-pass "pass:$PASS" --key-pass "pass:$PASS" --ks-key-alias distkey \
  $V3FLAG \
  --out "$OUT" "$SB/work/unsigned-v.apk" > "$SB/work/dist-sign.log" 2>&1; then
  echo '✗ Signature creation failed'; tail -20 "$SB/work/dist-sign.log"; exit 1
fi
SIGNATURE="$OUT.signature.log"
if ! sh "$RUN" java -cp /tc/apksigner.jar com.android.apksigner.ApkSignerTool verify --verbose --print-certs "$OUT" > "$SIGNATURE" 2>&1; then
  echo '✗ Signature verification failed'; tail -20 "$SIGNATURE"; exit 1
fi
# Scan before restoration: only distributable overlay entries contribute to content scope.
REPORT="$OUT.privacy-report.json"
# 2026-11-06：scan-dist-privacy.py 改为必须一起扫底包（静默跳过正是三个包带毒还显示 PASS 的原因）。
runlog "$PY" "$SB/scripts/scan-dist-privacy.py" --apk "$OUT" --base-apk "$BASE" --overlay "$OVL" --report "$REPORT"
# 2026-11-07：evidence 内部也调 apkIdentity 复核包名/版本，和 artifact 一样必须显式带版本；
# 漏了它就退回默认 1.38/70，拿旧版本号去比刚签的包，必然 mismatch（本轮卡在这里）。
runlog env DSH_DIST_VERSION="$V" DSH_DIST_CODE="$C" "$NODE" "$RECEIPTS" evidence --kind privacy --apk "$OUT" --report "$REPORT" --out "$OUT.privacy.json"
restore_dist
ARTIFACT="${DSH_ARTIFACT_RECEIPT:-$SB/out/release-v$V-code$C.json}"
# 2026-11-06：这行原来没给版本，release-receipts.mjs 退回默认 1.38/70，与包里的 1.48/285 必然 mismatch。
# 先落收据、再过闸 —— 顺序和 install 链一致，理由也一样：证据链闸要求 out/ 里每个
# APK 都被某份收据点名认领，而它正是在这一步被检的。收据在后写就成了死锁：新包没人
# 认领 → 闸红 → 链停 → 收据永远写不出来，下一次出包又踩同一条。收据只证明「这个包是
# 这次打出来的」，不证明「它合格」；合格由紧接着的闸回答，闸红时整条链照样失败。
runlog env DSH_DIST_VERSION="$V" DSH_DIST_CODE="$C" "$NODE" "$RECEIPTS" artifact --apk "$OUT" --compile "$COMPILE" --payload "$SB/work/payload-new.zip" --checks "$SB/checks.manifest" --signature "$SIGNATURE" --assets "$SB/work/packed-assets.json" --out "$ARTIFACT"
echo "✓ Exact artifact: $OUT"
echo "✓ Artifact receipt: $ARTIFACT"
# 门禁咬住刚签名的最终 OUT；版本声明也随调用传入，防止文件名、清单和发布意图分叉。
# 闸红 = 这个包不许发也不许装，但它已经在 out/ 且已有收据 —— 收据只证明来源，不证明合格。
runlog env DSH_EXPECT_VERSION="$V" DSH_EXPECT_CODE="$C" sh "$SB/scripts/gate.sh" "$OUT"
# 2026-11-07：出包成功就自动记账。297 是手工 repack 的、从没进过 out/，任何脚本都推不出它，
# 所以「发过哪个号」只能靠台账；靠人记得就等于没有。这里晚于 artifact 收据 —— 只有真出完包
# 才有资格说自己发过。台账写不进去就整条链路失败：下界废了比少发一个包更糟。
runlog "$NODE" "$SB/scripts/version-check.js" --emit-shipped --name "$V" --code "$C" --note "dist 出货 $(date +%Y%m%d-%H%M%S) $(basename "$OUT")"

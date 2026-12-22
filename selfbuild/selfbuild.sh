#!/system/bin/sh
# ============================================================================
# DSH Android 自构建（selfbuild）—— 改自己，不需要电脑/构建机
#
#   全部零件都在手机上：
#     · proot + Alpine 3.20 + OpenJDK 17   → files/work/linux/run.sh
#     · android.jar / d8.jar / apksigner.jar → files/toolchain/
#     · pkcs12.keystore（v2+v3 签名）        → files/keys/
#     · payload 重打包                       → selfbuild/lib/{ziptool,selfbuild}.js
#
#   最小闭环：复用装机 APK 的骨架（资源/清单/dex 原样搬运），只替换
#   assets/payload.zip 里的引擎侧文件 → 重新签名 → 装机。
#   资源不改 → 不需要 aapt2；payload 是 STORE → 不需要重压缩 2 万个文件。
#
# 用法：
#   sh selfbuild.sh status               # 打印当前全貌（只读，不碰任何产物）
#   sh selfbuild.sh base                 # 取装机 APK 作为骨架（需可读）
#   sh selfbuild.sh payload              # 从骨架导出 assets/payload.zip
#   sh selfbuild.sh patch                # 用 build-overlay/ 覆盖 payload
#   sh selfbuild.sh pack                 # 骨架 + 新 payload → 未签名 APK
#   sh selfbuild.sh mark                 # 写 dshroot 标记（内核版本+revision，触发 App 全量解压）
#   sh selfbuild.sh version              # 版本号从 selfbuild/VERSION 读，code 自动取本机最大 +1
#   sh selfbuild.sh version <名> [code]  # 名必须与 VERSION 一致（防飘号）；code 自动取本机最大 +1
#   sh selfbuild.sh sign                 # apksigner 签名 → out/
#   sh selfbuild.sh verify               # 指纹 + payload 一致性 + patch-check
#   sh selfbuild.sh install              # 经 App 内嵌特权桥 pm install -r
#   sh selfbuild.sh all                  # payload→patch→pack→sign→verify（不装机）
#   sh selfbuild.sh check                # 只跑装机副本的补丁完整性校验
# ============================================================================
set -e

R="${DSH_PROJECT:-$(cd "$(dirname "$0")/.." && pwd)}"
SB="$R/selfbuild"
WORK=$SB/work
OUT=$SB/out
NODE=/data/user/0/com.deepseek.harness/files/.bin/node
CURL=/data/user/0/com.deepseek.harness/files/payload/runtime/bin/curl
RUN=/data/user/0/com.deepseek.harness/files/work/linux/run.sh
PY=/data/user/0/com.deepseek.harness/files/payload/bin/python3
TC=/data/user/0/com.deepseek.harness/files/toolchain
KEYS=/data/user/0/com.deepseek.harness/files/keys
PAYLOAD_DIR=/data/user/0/com.deepseek.harness/files/payload
# 底包的路径与 sha256 只在 lib/base-apk.js 里声明一处（以前这里默认 175、发行动用 295，
# 于是 `selfbuild.sh base` 刷新的是 175，出了包却用 295 那份 —— 换了骨架等于没换，产物上也看不出来）。
BASE=${DSH_BASE:-$("$NODE" "$SB/lib/base-apk.js" --path)}
export LD_LIBRARY_PATH="/data/user/0/com.deepseek.harness/files/payload/runtime/lib:${LD_LIBRARY_PATH:-}"
# 换内核后底本不再是 1.38 的 payload-old.zip；用 DSH_PAY_OLD 指到新内核底本（默认仍是老的）
PAY_OLD=${DSH_PAY_OLD:-$WORK/payload-old.zip}
PAY_NEW=$WORK/payload-new.zip

# 背景图层已下线：这里原来是「bg-patch/dsh-bg.css → build-overlay 副本」的自动同步。
# 样式表、机主照片、内置矢量星空都不再随包（见 lib/slim-payload.js 的 slimDrop 规则），
# 同步的对象已经不存在 —— 留着它只会在某天把旧文件又拷回构建输入里。
UNSIGNED=$WORK/unsigned.apk
mkdir -p "$WORK" "$OUT"

# 无参时不能 shift（toybox sh 下 `shift 2>/dev/null || true` 兜不住，脚本会静默 exit 1，
# 帮助页也就永远打不出来）。用 if 守卫，两种 shell 都稳。
CMD="${1:-}"
if [ $# -gt 0 ]; then shift; fi

case "$CMD" in
status)
  # 只读的镜子：装机 / 自用底包 / 发行底包 / overlay / VERSION / 最新产物，
  # 外加壳代差与版本一致性判定。永不修改、永不 exit 1 —— 它是给人看的，
  # 不是出包链上的闸门（闸门在 payload / verify 里）。
  "$NODE" "$SB/scripts/status.js" "$@"
  ;;
base)
  APK=$(pm path com.deepseek.harness 2>/dev/null | sed -n 's/^package://p' | head -1)
  [ -n "$APK" ] || { echo "✗ 取不到装机 APK 路径（需要 Shizuku/root：pm path）"; exit 1; }
  cp "$APK" "$BASE" && chmod 644 "$BASE"
  echo "✓ 骨架 = $BASE ($(stat -c%s "$BASE") 字节)"
  ;;
payload)
  [ -f "$BASE" ] || { echo "✗ 没有骨架，先跑 base（或手动放 $BASE）"; exit 1; }
  # 默认底包必须与声明一致：同名不同内容的包换进来，产物看起来可能一模一样，事后无法反推。
  if [ -z "${DSH_BASE:-}" ]; then
    "$NODE" "$SB/lib/base-apk.js" --verify || { echo '✗ 默认底包校验失败（见上）；要用别的底包请显式设 DSH_BASE'; exit 1; }
  fi
  "$NODE" "$SB/lib/selfbuild.js" payload-extract "$BASE" "$PAY_OLD"
  ;;
patch)
  [ -f "$PAY_OLD" ] || { echo "✗ 先跑 payload"; exit 1; }
  # 自用补丁完整性门禁：overlay 是唯一出包输入源，而下面这段只判"overlay 里有这个路径"、
  # 不判"里面是不是我们那份字节"。2026-12-07 实测事故：升 rc.5 时有 21 个文件被上游原版
  # 覆盖（主题层 CSS 87586→25691、控制台二级页 498526→457874、账号通知 42839→754、
  # cordis.patch.yml 两条隐私禁用被删），两个包全绿出厂，装上去才发现设置页空了、背景没了。
  # 这道闸逐文件核 sha256，值一变就在出包这一步停住，不等到装机。
  "$NODE" "$SB/scripts/assert-overlay-patches-intact.js" || {
    echo "✗ overlay 自用补丁被改过内容，拒绝继续出包。"
    echo "  若是内核升级把它盖回了上游原版：从上一份好包或备份里恢复，别刷基线糊过去。"
    echo "  若是你自己改的（确实应该变）：node scripts/assert-overlay-patches-intact.js --update"
    exit 1
  }
  # 2026-10-17：REVISION 改成「本次构建号」，并在 overlay 应用前写入。
  # 原来 payload.zip 里的 dshroot/REVISION 是内核投放日期（20260929…），同内核重出包时
  # 与设备上的值**完全一致** → dshrootRevisionChanged() 恒 false → dshroot 同步根本不跑。
  # 后果实测：本版新加进 overlay 的 dsh-host-webserver 补丁没落到设备，用户一开局域网引擎仍死。
  REV_STAMP="$(date +%Y%m%d%H%M%S)"
  printf '%s\n' "$REV_STAMP" > "$SB/build-overlay/dshroot/REVISION"
  # overlay 改过的文件清单：随包发 assets/dshroot_forced.txt，MainActivity 据此强制覆盖。
  # 没有它，即使同步跑了，fast/add 也只写 REVISION + 免检前缀，改过的旧文件永远不更新。
  mkdir -p "$WORK"
  # 归一化：overlay 里既有 lib/... 也有 dshroot/... 两种布局，统一成 payload 内的 dshroot/... 路径
  # 2026-10-27：清单来源补上 build-overlay/dshroot（真正的出包输入）。旧实现只扫
  # v118/dsh-patches/overlay（30 条历史补丁，部分路径在 payload 里早已不存在）——
  # build-overlay 里的内核文件改得再对，设备上 fast 同步也不会覆盖，新包等于白打。
  # 两个来源取并集，重复由 sort -u 收敛。
  # 2026-11-07：find 必须过滤开发备份。v1.48 包里 assets/dshroot_forced.txt 曾列进
  # client.js.bak-0.2.1rc5-20261106 / dsh-bg.css.bak-hashdrift-20261106 —— 就是这两行 find
  # 不过滤带出来的（payload-patch 的 walk 会滤，但 forced 清单走的是 find，不是 walk）。
  # 跳过集**唯一真相是 lib/overlay-skip.js**：这里的 find 参数由它生成，与 payload-patch 的
  # walk 同源。以前各写一份名单，find 挡 .DS_Store/~/.orig/.rej 而 walk 挡 .md5/.sha256，
  # 往 overlay 放个 .md5 就会出现「进包了但清单不知道」——两份规则必然漂移，所以合并。
  SKIP_ARGS=$("$NODE" -e 'process.stdout.write(require(process.argv[1]).findArgs().join(" "))' "$SB/lib/overlay-skip.js")
  ovl_find() {
    # shellcheck disable=SC2086  # 这里就要分词成 ! -name x 若干组
    find "$1" -type f $SKIP_ARGS
  }
  ( cd "$SB/build-overlay" && ovl_find dshroot | sed 's|^dshroot/||' ) > "$WORK/forced-a.txt"
  ( cd "$SB/../v118/dsh-patches/overlay" && ovl_find . | sed 's|^\./||; s|^dshroot/||' ) > "$WORK/forced-b.txt"
  # build-overlay 里与 dshroot 平级的运行时树：payload 内的路径就是 runtime/…，
  # 上面那步的前缀归一（把第一列统一补成 dshroot/）只对 dshroot 子树成立，
  # 套到 runtime 上会生成 dshroot/runtime/… 这种 payload 里不存在的名字 —— 设备端
  # 强刷落空，而 patch 阶段又会照常替换 runtime 下的文件，对账随即报「改了等于没改」。
  # 这类条目用真实路径原样并入，不参与前缀归一。
  ( cd "$SB/build-overlay" && ovl_find runtime ) > "$WORK/forced-r.txt"
  # payload 顶层 bin/（ffmpeg 等可执行文件）同理：真实路径原样并入。
  if [ -d "$SB/build-overlay/bin" ]; then
    ( cd "$SB/build-overlay" && ovl_find bin ) > "$WORK/forced-bin.txt"
  else
    : > "$WORK/forced-bin.txt"
  fi
  { cat "$WORK/forced-a.txt" "$WORK/forced-b.txt" | sed '/^$/d' | sed 's|^|dshroot/|'
    sed '/^$/d' "$WORK/forced-r.txt"
    sed '/^$/d' "$WORK/forced-bin.txt"
  } | sort -u > "$WORK/dshroot_forced.raw.txt"
  rm -f "$WORK/forced-a.txt" "$WORK/forced-b.txt" "$WORK/forced-r.txt" "$WORK/forced-bin.txt"
  # 2026-11-20：清单落定前先过两道筛，否则它会要求包里根本没有的条目 ——
  #   ① 被瘦身剥掉的开发期文件（.d.ts/.map/test 目录）：patch 阶段不写进 payload，
  #      设备端开机强刷就是刷一条空路径，症状与「补丁没生效」一模一样；
  #   ② 底包换代后已不存在的历史路径（v118 旧内核的 hashed chunk 名）：payload 只可能来自
  #      「底包 + overlay」，这种名字永远进不了包，留着只会让清单叫得比现实大。
  # 判据不在这里另写：瘦身规则走 lib/slim-payload.js（与打包侧同源），实在性判据走底包条目表。
  "$NODE" "$SB/lib/selfbuild.js" forced-list-filter \
    "$WORK/dshroot_forced.raw.txt" "$WORK/dshroot_forced.txt" \
    --payload "$PAY_OLD" --overlay "$SB/build-overlay"
  rm -f "$WORK/dshroot_forced.raw.txt"
  echo "  REVISION(构建号)=$REV_STAMP；overlay 强制清单 $(wc -l < "$WORK/dshroot_forced.txt") 条"
  # DSH_FORCED_LIST：让 payload-patch 自己对账「动的条目是否都在 forced 清单里」。
  # 缺一条就说明设备端开机不会强刷它 —— 包内是新的、手机上是旧的，症状是「改了没生效」。
  DSH_FORCED_LIST="$WORK/dshroot_forced.txt" "$NODE" "$SB/lib/selfbuild.js" payload-patch "$PAY_OLD" "$PAY_NEW" "$SB/build-overlay"

  # ⚠️ 门禁：包内嵌页面脚本的语法/遮蔽自检（2026-11-19）。
  #    星图面板（dsh-memory-ui/tools/mem-ui-page.html）带着三个只在运行时才炸的错误发出去过：
  #      · `returnt(` —— return 与函数名粘连，整页 8 处文本渲染全废；
  #      · 两处 `var t=` 遮蔽同文件的全局翻译函数 t()，抛
  #        "TypeError: t is not a function"，被 try/catch 抓成角落常驻的错误提示。
  #    出包期完全看不出来：文件是 .html，不在任何 JS 语法检查路径上；装到别人手机上才显形。
  #    判据只认「同一函数体内既声明了同名变量、又真的调用了那个函数」，不做全量作用域分析。
  "$NODE" "$SB/scripts/check-payload-frontend-syntax.js" --payload "$PAY_NEW" || exit 1

  # ⚠️ 门禁：背景图层必须**不**在随包发出去的那份 payload 里。
  #    背景图资产（dsh-bg.css / 壁纸图片）已不随包；只要 open-in-app/lib/client.js 顶部
  #    那段注入还在，冷启动就会去请求一个不存在的样式表 —— 控制台一片 404，页面底部还
  #    压着一层抢首帧的 ::before。产物「看着没坏」，代价是每次启动白跑一次。
  #    判据验**结果**：包里那条条目不许再有 /dsh-bg.css?rev=，也不许有那三个资产条目。
  #    历史形状两种都拦过：注入没了导致壁纸不显示（旧事故），以及资产撤了注入没撤（这种）。
  BG_ENTRY="dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-open-in-app/lib/client.js"
  BG_OVL="$SB/build-overlay/$BG_ENTRY"
  # 三态：0 通过 / 1 违规（注入回来了或资产还在）/ 2 没问到（读不了、条目是空的 —— 不能当通过）。
  BG_ZIP_RC=0
  "$NODE" "$SB/scripts/check-bg-injection.js" --zip "$PAY_NEW" --entry "$BG_ENTRY" || BG_ZIP_RC=$?
  if [ "$BG_ZIP_RC" = 2 ]; then
    echo "✗ 无法判定：背景图层这条判据没有问到（rc=2）—— 既不是「已清掉」，也不是「还留着」。"
    echo "  禁止出包。检查 payload 里那条 $BG_ENTRY 是否为空/解不开，或重跑 scripts/check-bg-injection.js 看具体原因。"
    exit 1
  fi
  if [ "$BG_ZIP_RC" = 1 ]; then
    echo "✗ 背景图层又回到包里了。修：把 open-in-app/lib/client.js 顶部那段注入删干净"
    echo "  （overlay 那份已经删了，底包那份也得靠 overlay 覆盖掉），并确认 dsh-bg.css /"
    echo "  dsh-bg-user.png / dsh-bg.svg 三个条目没被重新塞进 overlay。"
    exit 1
  fi
  if [ -f "$BG_OVL" ]; then
    "$NODE" "$SB/scripts/check-bg-injection.js" "$BG_OVL" || {
      echo "✗ overlay 里那份 $BG_ENTRY 还带着背景图注入。它会原样进包，"
      echo "  装上去每次冷启动都去请求一个不存在的样式表。把这整段删掉。"
      exit 1
    }
  fi

  # 内核基线（2026-11-07）：包里的内核字节必须等于「底包 + overlay」推出来的字节。
  # 判据是**推导**出来的，不是上一份已发货包，也不是手写 md5 清单：
  #   拿已发货包当基线 → 上次的错会被继承（底包 295 自己就是脏的）；
  #   拿 checks.manifest 的 md5 当基线 → 那份 md5 是 patch-check.sh --regen 从手机运行树刷的，
  #   改一次 overlay 就必红，红得没有意义。期望值能推导，这道闸门才可能常绿。
  # overlay 里有就取 overlay、没有就取底包 —— 这正好是 patch 的定义。
  # 关键字判定（补丁语义还在不在）留在 verify 阶段做，这里只管字节。
  "$NODE" "$SB/scripts/check-kernel-baseline.js" --payload "$PAY_NEW" --base-payload "$PAY_OLD" --overlay "$SB/build-overlay" || exit 1

  # 把「打包这一刻 overlay 长什么样」钉下来（2026-11-19）。
  # verify 的判据是「包内 = 底包 + overlay 推导值」，而 overlay 是活的：有另一个会话
  # 在改同一棵树时，patch 拍的是旧快照、verify 拿的却是新 overlay —— 来源和被测对象
  # 不是同一个东西，必然误报「文件与期望不一致」，看起来像打包坏了。
  # 落一份指纹，verify 先比它：一致才继续做字节级检查，不一致就直接说「包是旧快照」。
  "$NODE" "$SB/scripts/overlay-snapshot.js" --overlay "$SB/build-overlay" --write "$WORK/payload-new.zip.overlay.json" || exit 1
  # 2026-12-14：入口页 ?v= 缓存戳必须等于 mobile.css / mobile.js 的实际 md5。
  #   以前这条链没有这一步，戳一直是手写的旧值；改了 css 但浏览器的缓存键没变，
  #   手机上就可能继续吃旧样式 —— 表现成「改了半点没变」，而且文件层面查不出问题。
  #   脚本按包里文件的实际字节算戳，幂等，已经对就退 0。
  "$NODE" "$SB/scripts/fix-frontend-cache-token.js" "$PAY_NEW" || exit 1
  ;;
pack)
  # 用法: pack [--dex <classes.dex>] [--asset <本地文件>:<APK 内条目名>]...
  #   --asset：替换独立的 asset（如虚拟屏核心 assets/vscreen_shizuku.jar）。
  #   没有它的话，改这类 asset 的源码再 pack 也进不去包（v143 差点白装）。
  DEX=""; ASSETS=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --dex)   DEX="$2"; shift 2 || exit 1;;
      --asset) ASSETS="$ASSETS --asset $2"; shift 2 || exit 1;;
      *) shift;;
    esac
  done
  if [ -f "$PAY_NEW" ]; then PAY=$PAY_NEW; else PAY=-; fi
  if [ -f "$WORK/dshroot_forced.txt" ]; then
    ASSETS="$ASSETS --asset $WORK/dshroot_forced.txt:assets/dshroot_forced.txt"
  fi
  [ "$PAY" = "-" ] && [ -z "$DEX" ] && [ -z "$ASSETS" ] && { echo "✗ 既没有 payload-new.zip 也没有 --dex/--asset"; exit 1; }
  [ -n "$DEX" ] && { [ -f "$DEX" ] || { echo "✗ 找不到 dex: $DEX"; exit 1; }; echo "  换 dex: $DEX"; }
  if [ -n "$DEX" ]; then
    "$NODE" "$SB/lib/selfbuild.js" apk-pack "$BASE" "$PAY" "$UNSIGNED" --dex "$DEX" --asset-receipt "$WORK/packed-assets.json" $ASSETS
  else
    "$NODE" "$SB/lib/selfbuild.js" apk-pack "$BASE" "$PAY" "$UNSIGNED" --asset-receipt "$WORK/packed-assets.json" $ASSETS
  fi
  ;;
mark)
  # 问题②的修复：App 只有「内核版本变化或 .complete 缺失」才全量解压；
  # 不写对这两个标记，新内核装上去只会走快速同步 → 树被撕成两半。
  #
  # 2026-10-12：改用 selfbuild.js 的 apk-marks（走 ziptool 原样搬运，只换这两个条目的字节）。
  # 旧实现 `set-apk-markers.py` 用 Python zipfile **整体重写 APK**：
  #   ① 骨架 resources.arsc 的 CRC 与中央目录不符（线上包也如此）→ Python 强校验 CRC 直接抛异常
  #      → 标记一个都没写、退出 1；
  #   ② 整体重写会丢 zipalign 对齐。
  # 而调用处又被 `| tail` 吃掉退出码 ⇒ **长期静默失败**（2026-10-10 查实）。这里显式 `|| exit 1`。
  [ -f "$UNSIGNED" ] || { echo "✗ 先跑 pack"; exit 1; }
  DSH_WORK="$WORK" "$NODE" "$SB/lib/selfbuild.js" apk-marks "$UNSIGNED" "$WORK/unsigned-marked.apk" || exit 1
  mv "$WORK/unsigned-marked.apk" "$UNSIGNED"
  ;;
version)
  # 改 APK 内 AndroidManifest.xml 的 versionName / versionCode（二进制直接改，不需要 aapt2）
  #
  # 为什么必须有这一步：selfbuild.sh 的骨架复用策略会把清单原样搬走，
  # 于是每个新包的 versionName 都还是骨架的值 → App 的 checkForUpdate
  # （MainActivity:924，拿 GitHub release tag 比本机 versionName）永远认为「已是最新」
  # → 别人收不到更新提示，只能靠人手传包。
  #
  # 用法: sh selfbuild.sh version [版本号] [versionCode]   —— 两个参数都可以不给
  #
  # 版本号只有一处真相：selfbuild/VERSION 第一行。这里是唯一把它写进 APK 的地方。
  #   无参        → VERSION 的名字 + 本机已出的最大 versionCode + 1
  #   给了名字    → 必须与 VERSION 一致（不然就是又一次「飘号」）
  #   给了 code   → 必须严格大于本机最大值（撞号/倒退直接停）
  [ -f "$UNSIGNED" ] || { echo "✗ 先跑 pack"; exit 1; }
  NAMEARG=""; CODEARG=""
  [ -z "${1:-}" ] || NAMEARG="--name $1"
  [ -z "${2:-}" ] || CODEARG="--code $2"
  PLAN=$("$NODE" "$SB/scripts/version-check.js" --plan $NAMEARG $CODEARG) || exit 1
  VN=$(echo "$PLAN" | sed -n 's/^name=//p')
  VC=$(echo "$PLAN" | sed -n 's/^code=//p')
  [ -n "$VN" ] && [ -n "$VC" ] || { echo "✗ 版本计划解析失败：$PLAN"; exit 1; }
  #      ⚠️ --share-target 不能省：它除了写 launchMode=singleTop，还会补上
  #         SEND / SEND_MULTIPLE 两条分享过滤器（见 lib/android-manifest.js 的
  #         patchManifest + hasShareTarget 回读）。发行流程 make-dist-apk.sh 一直带着它，
  #         而这条装机流程此前漏了 → 自建包里"分享到 DSH"是死的，本地闸门全绿也发现不了
  #         （2026-10-15 查实）。verify 里现在有 check-install-manifest.js 兜底。
  "$NODE" "$SB/scripts/set-apk-version.js" "$UNSIGNED" "$WORK/unsigned-v.apk" --name "$VN" --code "$VC" --share-target com.deepseek.harness.MainActivity
  mv "$WORK/unsigned-v.apk" "$UNSIGNED"
  ;;
sign)
  [ -f "$UNSIGNED" ] || { echo "✗ 先跑 pack"; exit 1; }
  TS=$(date +%Y%m%d-%H%M%S)
  APKOUT=$OUT/DeepSeekHarness-selfbuild-$TS.apk
  # proot 里只挂了 /sdcard（=$F 挂 /host、toolchain 挂 /tc、keys 挂 /keys）
  POUT=$(echo "$APKOUT"   | sed 's#^/storage/emulated/0#/sdcard#')
  PIN=$(echo "$UNSIGNED"  | sed 's#^/storage/emulated/0#/sdcard#')
  sh "$RUN" java -cp /tc/apksigner.jar com.android.apksigner.ApkSignerTool sign \
    --ks /keys/pkcs12.keystore --ks-pass pass:android \
    --ks-key-alias androidkey --key-pass pass:android \
    --out "$POUT" "$PIN"
  echo "✓ 已签名: $APKOUT ($(stat -c%s "$APKOUT") 字节)"
  echo "$APKOUT" > "$WORK/last-apk.txt"
  ;;
verify)
  APK=$(cat "$WORK/last-apk.txt" 2>/dev/null || true)
  [ -f "$APK" ] || { echo '✗ 需要明确的已签名 last-apk.txt 产物'; exit 1; }
  echo '— 必须通过真实签名验证 —'
  sh "$RUN" java -cp /tc/apksigner.jar com.android.apksigner.ApkSignerTool verify --verbose --print-certs "$APK"
  echo '— 包内 payload 必须等于「底包 + overlay」推出来的那份 —'
  "$NODE" "$SB/lib/selfbuild.js" payload-extract "$APK" "$WORK/payload-check.zip" >/dev/null
  # 先问一个更基本的问题：这份包的 overlay 快照，和现在的 overlay 还是同一棵树吗？
  # overlay 是活的（可能另一个会话正在改），不先对齐就往下验，报出来的是
  # 「文件与期望不一致」—— 看着像打包坏了，实际是拿现在的树验过去的包。
  # 这道前置检查只拦「快照过期」，不参与包本身的判定。
  if [ -f "$WORK/payload-new.zip.overlay.json" ]; then
    "$NODE" "$SB/scripts/overlay-snapshot.js" --overlay "$SB/build-overlay" --diff "$WORK/payload-new.zip.overlay.json" || {
      rm -f "$WORK/payload-check.zip"
      echo '  ✗ 拒绝继续做基线检查：拿现在的 overlay 验一份旧快照，无论报什么都不可信。'
      exit 1
    }
  fi
  # 随包路径硬门禁：以前只有 make-dist-apk.sh / make-install-apk.sh 经 gate.sh 跑它，
  # selfbuild 链出来的包从来没被扫过；而这道闸本身还曾把「扫描 0 个文件」当通过打印 ✓
  # （对 zip 用 readdirSync 抛 EINVAL 被 catch 吞成空列表）。两件事都要堵：闸修好，
  # 并且接进每一次出包，否则修了也等于没跑。
  # 口径只取随包用户空间（dshhome/）：这道闸是给 dist payload 写的，gate.sh 传进去的
  # 是整包（dshhome/ + dshroot/），这里是自己出包前的一道快筛，只解 dshhome/ 就够。
  # 内核树（dshroot/）另有 6 处老路径回退，是上游工具自己的兼容分支（tools/backup.mjs
  # 的 pick、dsh-tool-android 的 legacy 截图目录、console 的 life 脚本兜底…），
  # 每一处都在 assert-no-hardcoded-paths.js 的白名单里按文件登记、并验同文件带探测痕迹。
  # 把这 6 处当判据只会让每次自建都红成噪音，红久了就没人看 —— 那这道闸等于又死了一次。
  # 内核树那 6 处由发版链（gate.sh，喂整包 zip）按同一套白名单判，不在这里重复解包。
  rm -rf "$WORK/pathcheck" && mkdir -p "$WORK/pathcheck"
  unzip -qq "$WORK/payload-check.zip" 'dshhome/*' -d "$WORK/pathcheck" || {
    rm -f "$WORK/payload-check.zip"
    echo '  ✗ 没能从 payload 里抽出 dshhome/，路径闸无从扫起 —— 判死，不判过。'
    exit 1
  }
  "$NODE" "$SB/scripts/assert-no-hardcoded-paths.js" "$WORK/pathcheck/dshhome" --quiet || {
    rm -f "$WORK/payload-check.zip"
    echo '  ✗ 随包路径闸未过（见上）；随包文件改完必须重新 pack，改 overlay 不会自己进已出的包。'
    exit 1
  }
  rm -rf "$WORK/pathcheck"
  echo '✓ 随包路径闸通过：用户空间里没有写死的 /sdcard/DeepSeekHarness'
  # 2026-11-07 整改：原来这里是「拿 checks.manifest 的 md5 当闸门」，而那份 md5 是
  # patch-check.sh --regen 从**手机运行时树**刷出来的 —— 判据的来源和被测对象不是同一个东西：
  # 改 overlay → 打包 → 拿手机上的旧内容当期望 → 必红；想绿只能先装机再 regen，
  # 可那时验的又是已经装上的那份。改成两件事分开问：
  #   · 包对不对：字节必须等于「底包 + overlay」推导值（红就 exit 1）
  #   · 手机上被改过什么：只出漂移报告，不参与判定
  # checks.manifest 的关键字列还留着 —— 但只判「补丁语义还在不在」，不再认它的 md5；
  # 而且分两类报：本次打包丢的（红） vs 基线里就没有的（⚠ 基线缺口，补丁在更早换代时丢了）。
  # 注：strip 是 make-dist-apk.sh 里的事；将来若对 dist 包跑 verify，被 strip 摘掉的条目会判「丢了」，
  #     届时按 strip 清单加豁免，别为此放宽这道闸门。
  KB_ARGS="--payload $WORK/payload-check.zip --overlay $SB/build-overlay --keywords $SB/checks.manifest"
  # 换内核时底包 APK 里装的是整棵旧内核树，「底包 + overlay」永远推不出新树 —— 每一份新
  # 文档、每一处官方改动都会被判成「包里多出来」。这条判据的期望来源必须换成「换好内核、
  # 尚未套 overlay」的那份 payload（DSH_PAY_OLD）。
  if [ "${DSH_KERNEL_SWAP:-0}" = 1 ] && [ -f "$PAY_OLD" ]; then
    KB_ARGS="$KB_ARGS --base-payload $PAY_OLD"
  elif [ -f "$BASE" ]; then
    KB_ARGS="$KB_ARGS --base $BASE"
  elif [ -f "$PAY_OLD" ]; then
    KB_ARGS="$KB_ARGS --base-payload $PAY_OLD"
  else
    echo "✗ 内核基线没有判据：底包 APK（$BASE）和底包 payload（$PAY_OLD）都不在"
    rm -f "$WORK/payload-check.zip"
    exit 1
  fi
  LIVE_TREE=${DSH_LIVE_PAYLOAD:-/data/user/0/com.deepseek.harness/files/payload}
  if [ -d "$LIVE_TREE" ]; then KB_ARGS="$KB_ARGS --drift $LIVE_TREE"; fi
  set +e
  # shellcheck disable=SC2086  # KB_ARGS 要分词成若干组 --k v
  "$NODE" "$SB/scripts/check-kernel-baseline.js" $KB_ARGS
  CHK=$?
  set -e
  [ "$(realpath "$WORK/payload-check.zip")" = "$(realpath "$WORK")/payload-check.zip" ] || exit 1
  rm -f "$WORK/payload-check.zip"
  [ "$CHK" -eq 0 ] || exit 1
  echo '— 二进制 manifest 回读 —'
  "$NODE" "$SB/scripts/set-apk-version.js" "$APK" --dump
  # 光 dump 不算闸门：分享过滤器/singleTop/降级 versionCode 都要显式判定（2026-10-15 补）
  # 「降级 versionCode」这项拿骨架包（≈当前装机版）当判据对象。骨架不在时**不许**把 MCHK
  # 空着往下走：脚本会把这一整段略过、只打一个 ✓ —— 判据还在、对象没了、出口却是绿的
  # （2026-11-21 查实）。work/ 被清理、换机后 work/ 是空的都会走到这里，不是罕见路径。
  # 出口码按全工程口径：0=通过 / 1=违规 / 2=无法判定。这里是「无法判定」，不是通过；
  # 但不在此处 exit —— 出包后的自检，骨架没落盘时其余检查仍要跑完给结论，末尾统一 exit 2。
  MCHK=""
  UNJUDGED=""
  if [ -f "$BASE" ]; then
    MCHK="--base $BASE"
  else
    UNJUDGED="降级检查：骨架包不在（$BASE）"
  fi
  "$NODE" "$SB/scripts/check-install-manifest.js" "$APK" $MCHK
  if [ -n "$UNJUDGED" ]; then
    echo "✗ 降级检查无法判定：骨架包不在（$BASE）"
    echo '  这一项本次没有对象可判，不算通过（verify 结束时 exit 2）。'
    echo '  为什么要判：versionCode 必须高于当前装机版，否则 pm install 降级失败、白签一次包。'
    echo '  补救：sh selfbuild.sh base（读装机 APK，需 Shizuku/root），或 DSH_BASE=<旧的签名 APK> 再跑 verify。'
  fi
  # 关键 asset 闸门：2026-10-18 手搓 pack 命令漏了 --asset .../splash/boot.html，
  #   开机动画静默消失（Java 读不到就退回原生启动页），上面这些闸门全绿也看不出来。
  echo '— 关键 asset 必须真的在包里 —'
  if [ -f "$SB/required-assets.list" ]; then
    "$NODE" "$SB/scripts/assert-required-assets.js" "$APK" "$SB/required-assets.list" || exit 1
  fi
  echo '— forced 覆盖缺口（用户空间名单 vs overlay）—'
  "$NODE" "$SB/scripts/assert-forced-coverage.js" || exit 1
  echo '— pack 输入 asset 与最终 APK 必须逐字节一致 —'
  "$NODE" "$SB/scripts/release-receipts.mjs" assets-check --apk "$APK" --assets "$WORK/packed-assets.json"
  if [ -f "$WORK/appbuild/out/compile-receipt.json" ]; then
    "$NODE" "$SB/scripts/release-receipts.mjs" compile-check --receipt "$WORK/appbuild/out/compile-receipt.json"
    RJAVA_PATH=$("$NODE" -e 'const fs=require("fs");const r=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));process.stdout.write(typeof r.rjava==="string"?r.rjava:"")' "$WORK/appbuild/out/compile-receipt.json") || {
      echo '✗ 读不了编译收据里的 R.java 路径'; exit 1
    }
    [ -n "$RJAVA_PATH" ] && [ -f "$RJAVA_PATH" ] || { echo "✗ 编译收据里的 R.java 不存在：${RJAVA_PATH:-（空）}"; exit 1; }
    "$NODE" "$SB/scripts/assert-rjava-matches-apk.js" "$RJAVA_PATH" "$APK" || exit 1
    "$NODE" "$SB/lib/selfbuild.js" dex-extract "$APK" "$WORK/check-classes.dex"
    cmp "$WORK/check-classes.dex" "$WORK/appbuild/out/classes.dex" || { echo '✗ APK dex 与内容哈希编译产物不同'; exit 1; }
  else echo '✗ 无编译输入收据，无法证明源码与 dex 关联'; exit 1
  fi
  # 有判据没有对象的那几项，前面已经喊过一次；这里给出口收口，不让它变成一次绿退。
  if [ -n "$UNJUDGED" ]; then
    echo "✗ verify 未全部判定：$UNJUDGED（exit 2）"
    exit 2
  fi
  ;;
check)
  sh "$SB/patch-check.sh"
  ;;
install)
  APK=$(cat "$WORK/last-apk.txt" 2>/dev/null || true)
  [ -f "$APK" ] || { echo "✗ 先 sign"; exit 1; }
  sh "$SB/install-apk.sh" "$APK"
  ;;
all)
  # 这条路**不传 --dex**：Java 改过时包里还是骨架的旧 dex，verify 的 cmp 必然失败。
  # 故意不改它的语义（免得悄悄把未发布的 Java 带进包），只把坑喊出来。
  echo '⚠️  all 不带 --dex；Java 改过就必须走 pack --dex 序列（见 notes/java-selfbuild-runbook.md）'
  sh "$SB/selfbuild.sh" payload
  sh "$SB/selfbuild.sh" patch
  sh "$SB/selfbuild.sh" pack
  sh "$SB/selfbuild.sh" mark
  # 2026-11-07：这一步原来在这个序列里根本没有 —— payload/patch/pack/mark/sign 每步都返回 0，
  #   签出来的包里清单还是骨架的 1.51.1/281。App 的 checkForUpdate 拿 GitHub tag 比本机
  #   versionName，于是装了自建包的人永远认为「已是最新」，收不到任何更新提示。
  PLAN=$("$NODE" "$SB/scripts/version-check.js" --plan) || { echo "✗ 版本闸门未通过"; exit 1; }
  VN=$(printf '%s\n' "$PLAN" | sed -n 's/^name=//p')
  VC=$(printf '%s\n' "$PLAN" | sed -n 's/^code=//p')
  [ -n "$VN" ] && [ -n "$VC" ] || { echo "✗ 版本计划解析失败：$PLAN"; exit 1; }
  echo "— 写入版本 $VN($VC)"
  sh "$SB/selfbuild.sh" version "$VN" "$VC"
  sh "$SB/selfbuild.sh" sign
  # 补步骤还不够：步骤会被人删、会被参数绕过，所以读回签名包自己判一次。
  #   这一行是断言不是流程 —— 包里的号不等于声明的号就 exit 1，宁可不往下走。
  "$NODE" "$SB/scripts/assert-apk-version.js" "$(cat "$WORK/last-apk.txt")" --name "$VN" --code "$VC" || exit 1
  sh "$SB/selfbuild.sh" verify
  ;;
*)
  sed -n '2,30p' "$SB/selfbuild.sh"
  ;;
esac

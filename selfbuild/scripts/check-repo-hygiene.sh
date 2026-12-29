#!/system/bin/sh
# ============================================================================
# 仓库门禁 —— 公开仓库入库前的最后一道关
#
# 【由来】2026-09-30 发现公开仓库里躺着 whale-shota 的插画
#         （来源不明、含他人商标，其 NOTICE 自己写着「不得随本包分发」），
#         外加 5 个 MainActivity 备份文件（.bak-* / .pre-lan）。
#         根因不是谁疏忽，是**整目录搬运、没有门禁**。
#         这个脚本就是那道门禁。
#
# 【用法】
#   sh selfbuild/scripts/check-repo-hygiene.sh            # 检查已跟踪的全部文件
#   sh selfbuild/scripts/check-repo-hygiene.sh --staged   # 只检查暂存区（pre-commit 用）
#
# 【退出码】0 = 通过；1 = 发现问题（pre-commit 时会拒绝这次提交）
#
# 【安装成 pre-commit 钩子】
#   sh selfbuild/scripts/check-repo-hygiene.sh --install-hook
#
# 【白名单】仓库根目录的 .repo-hygiene-allow
#          —— 允许入库的二进制/图片必须逐行列出（默认只有自绘 SVG）
# ============================================================================

set -u

MODE="${1:-}"

ROOT=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "✗ 不在 git 仓库里"; exit 1; }
cd "$ROOT" || exit 1

# ---------------------------------------------------------------- 安装钩子
if [ "$MODE" = "--install-hook" ]; then
  H="$ROOT/.git/hooks/pre-commit"
  cat > "$H" <<'HOOK'
#!/bin/sh
# 由 check-repo-hygiene.sh --install-hook 生成
exec sh "$(git rev-parse --show-toplevel)/selfbuild/scripts/check-repo-hygiene.sh" --staged
HOOK
  chmod +x "$H"
  echo "✓ 已安装 pre-commit 钩子：$H"
  exit 0
fi

# ---------------------------------------------------------------- 取文件列表
if [ "$MODE" = "--staged" ]; then
  FILES=$(git diff --cached --name-only --diff-filter=ACM 2>/dev/null)
  WHAT="暂存区"
else
  FILES=$(git ls-files)
  WHAT="已跟踪文件"
fi
[ -z "$FILES" ] && { echo "✓ 没有要检查的文件"; exit 0; }

PROBLEMS=""
add() { PROBLEMS="${PROBLEMS}  ✗ $1
"; }

hits() { printf '%s\n' "$FILES" | grep -E "$1" 2>/dev/null; }

# ---------------------------------------------------------------- 1. 可分发边界
# 这些路径下的东西**按素材自己的 NOTICE 就不得分发**，任何一次都不许进仓库。
FORBIDDEN='^plugins/whale-shota/assets/|^plugins/whale-shota/preview/|^plugins/whale-shota/archive-2\.5d/layers/'
H=$(hits "$FORBIDDEN")
[ -n "$H" ] && add "不可分发的素材（见 plugins/whale-shota/NOTICE）：
$(printf '%s\n' "$H" | sed 's/^/      /')"

# ---------------------------------------------------------------- 1b. 个人数据
# 个人笔记、会话导出、凭据等**个人内容** —— 永远不进公开仓库。
# （这类数据本来就在项目目录之外；这条防的是"整目录搬运"把它们一起拖进来。）
PERSONAL='(^|/)DeepSeekHarness/|(^|/)memory/(entries|lessons|handoff|archive|log)/|tombstone[.]jsonl$'
H=$(hits "$PERSONAL")
[ -n "$H" ] && add "个人数据（个人笔记/会话/凭据），不进公开仓库：
$(printf '%s\n' "$H" | sed 's/^/      /')"

# ---------------------------------------------------------------- 2. 密钥/证书
H=$(hits '\.(keystore|jks|p12|pfx|pem|key)$|(^|/)id_(rsa|ed25519|ecdsa)|(^|/)\.credentials')
[ -n "$H" ] && add "密钥/证书绝不能入库：
$(printf '%s\n' "$H" | sed 's/^/      /')"

# ---------------------------------------------------------------- 3. 备份垃圾
H=$(hits '\.(bak|orig|rej|swp|tmp)$|\.bak-|\.pre-|~$')
[ -n "$H" ] && add "备份/临时文件（历史都在 git 里，别塞进仓库）：
$(printf '%s\n' "$H" | sed 's/^/      /')"

# ---------------------------------------------------------------- 4. 二进制/图片白名单
ALLOW="$ROOT/.repo-hygiene-allow"
ALLOWPAT=""
if [ -f "$ALLOW" ]; then
  ALLOWPAT=$(grep -vE '^[[:space:]]*(#|$)' "$ALLOW" 2>/dev/null | tr '\n' '|' | sed 's/|$//')
fi
BIN=$(hits '\.(png|jpe?g|webp|gif|bmp|ico|tiff?|mp3|mp4|ogg|wav|flac|zip|apk|aar|jar|so|dylib|ttf|otf|woff2?)$')
if [ -n "$BIN" ]; then
  if [ -n "$ALLOWPAT" ]; then
    BAD=$(printf '%s\n' "$BIN" | grep -vE "^($ALLOWPAT)$" 2>/dev/null)
  else
    BAD="$BIN"
  fi
  [ -n "$BAD" ] && add "二进制/图片未在白名单（要入库请写进 .repo-hygiene-allow）：
$(printf '%s\n' "$BAD" | sed 's/^/      /')"
fi

# ---------------------------------------------------------------- 5. 大文件
# 2026-10-20：MainActivity.java 已到 514KB（1.41.4 的功能增长，不是二进制误入库），
# 阈值 512KB → 640KB；仍然能拦住 MB 级的误提交。
BIG=""
for f in $FILES; do
  [ -f "$f" ] || continue
  # H12 种子是随包构建资产（单个最大约 6MB），640KB 阈值不适用；仍在 .gitignore 放行内。
  case "$f" in shell-v2/assets/h12-seed/res-*.bin) continue;; esac
  # 随源构建依赖（语音 JNI/运行时、Shizuku SDK）二进制体积大，但出包必须有。
  case "$f" in selfbuild/shell-v2-libs/*.jar|selfbuild/shell-v2-libs/native/*/*.so|android-app/libs/*.aar) continue;; esac
  # android-console 的界面字典让客户端源码超过 640KB；它是正常前端源码，不是误入库的生成物，只按路径放行。
  case "$f" in plugins/dsh-android-console/lib/client.js) continue;; esac
  SZ=$(wc -c < "$f" 2>/dev/null || echo 0)
  [ "$SZ" -gt 655360 ] && BIG="$BIG      $f ($((SZ / 1024))KB)
"
done
[ -n "$BIG" ] && add "单文件超 640KB（确有必要就调高本脚本阈值）：
$BIG"

# ---------------------------------------------------------------- 6. 秘密扫一遍
H=$(hits '\.(js|json|yml|yaml|sh|java|md|txt|properties|xml)$')
if [ -n "$H" ]; then
  LEAK=$(printf '%s\n' "$H" | while read -r f; do
    [ -f "$f" ] || continue
    grep -lE 'ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}|BEGIN [A-Z ]*PRIVATE KEY|access_token=[A-Za-z0-9]{20,}' "$f" 2>/dev/null
  done)
  [ -n "$LEAK" ] && add "疑似凭据/令牌：
$(printf '%s\n' "$LEAK" | sed 's/^/      /')"
fi

# ---------------------------------------------------------------- 7. 隐私正文
# 这个门禁原来只查二进制、路径和凭据，从没看过**正文里的人称与原话** ——
# 于是私人称呼词表、机主原话、真实邮箱一路推上了公开仓库。
#
# 称呼词表同样不能写进本脚本（写进来就是同一个错，等于把要防的东西贴到门口）。
# 从仓库外的 JSON 读，和 scan-dist-privacy.py 共用同一份：
#   $DSH_PRIVACY_NAMES_FILE → 本脚本同目录 privacy-names.local.json → ~/.dsh/privacy-names.json
# 读不到词表不阻断（别人 clone 也能跑），另外两条结构规则照查。
NAME_POLICY=""
for cand in "${DSH_PRIVACY_NAMES_FILE:-}" "$(dirname "$0")/privacy-names.local.json" "$HOME/.dsh/privacy-names.json"; do
  [ -n "$cand" ] && [ -f "$cand" ] && { NAME_POLICY="$cand"; break; }
done
TEXTFILES=$(hits '\.(js|json|yml|yaml|sh|java|md|txt|properties|xml|py|kt)$')
scan_texts() {
  # $1 = 正则；输出命中的文件列表
  printf '%s\n' "$TEXTFILES" | while read -r f; do
    [ -f "$f" ] || continue
    grep -lE "$1" "$f" 2>/dev/null
  done
}
if [ -n "$NAME_POLICY" ]; then
  # 只裸扫 private 组。bounded 组（同时也是常用词根的那些）不能裸词通杀 ——
  # 「流光溢彩」「流光配色」这类正常 UI 文案会被一起判红，一出包就卡死。
  # 那组的正确判法是「词表形态/配置默认值里的边界匹配」，在 scan-dist-privacy.py 里。
  WORDS=$(python3 - "$NAME_POLICY" <<'PY' 2>/dev/null
import json, sys
data = json.load(open(sys.argv[1], encoding='utf-8'))
print('|'.join(data.get('private', [])))
PY
)
  if [ -n "$WORDS" ] && [ -n "$TEXTFILES" ]; then
    NL=$(scan_texts "$WORDS")
    [ -n "$NL" ] && add "私人称呼出现在正文里（词表：$NAME_POLICY）：
$(printf '%s\n' "$NL" | sed 's/^/      /')"
  fi
fi
if [ -n "$TEXTFILES" ]; then
  # 模式本身用 [话] 断开：否则这行字面也会命中自己，门禁永远红。
  QT=$(scan_texts '用户原[话]|用户反馈原[话]|用户要求[：:]')
  [ -n "$QT" ] && add "注释引用了机主原话/人称（只写技术原因，不写谁说的）：
$(printf '%s\n' "$QT" | sed 's/^/      /')"
  EM=$(scan_texts '[A-Za-z0-9._%+-]+@(gmail|qq|163|126|outlook|hotmail|yahoo)[.][A-Za-z]{2,}')
  [ -n "$EM" ] && add "真实邮箱（提交者身份也请用 GitHub noreply 地址）：
$(printf '%s\n' "$EM" | sed 's/^/      /')"
fi

# ---------------------------------------------------------------- 结论
if [ -n "$PROBLEMS" ]; then
  echo "✗ 仓库门禁未通过（检查范围：$WHAT）"
  printf '%s' "$PROBLEMS"
  echo ""
  echo "  确认某项确实该入库 → 加进 .repo-hygiene-allow 或调整本脚本。"
  exit 1
fi
echo "✓ 仓库门禁通过（检查范围：$WHAT）"
exit 0

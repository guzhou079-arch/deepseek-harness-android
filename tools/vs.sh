#!/system/bin/sh
# 虚拟屏助手 —— 所有触摸/按键都显式带 -d <displayId>，绝不碰主屏（用户可能正在用手机）。
# 用法:
#   vs.sh status            查看虚拟屏状态（含 displayId）
#   vs.sh see [out.png]     截图 + 缩到 1/2 分辨率存盘，打印路径
#   vs.sh tap X Y           在虚拟屏点击
#   vs.sh swipe X1 Y1 X2 Y2 [ms]
#   vs.sh key back|home|enter
#   vs.sh launch <包名>      把 App 启动到虚拟屏
#   vs.sh wake              仅在整机休眠时唤醒（会点亮主屏，尽量少用）
#   vs.sh dump              a11y 控件树（原生页面可用；WebView 常常读不到）
#   vs.sh disp              只打印 displayId
#
# 路径一律从脚本自身位置推，不写死绝对路径：搬目录或换机器都不会断。
TOOLS=$(cd "$(dirname "$0")" && pwd)
PSH=$TOOLS/psh.sh
CURL=$TOOLS/curl.sh
VS=http://127.0.0.1:8999
OUTDIR=${DSH_VS_DIR:-"$TOOLS/../vscreen"}
mkdir -p "$OUTDIR" 2>/dev/null

disp() { sh "$CURL" -s "$VS/vscreen/status" | sed -n 's/.*"displayId":\([0-9]*\).*/\1/p'; }

case "$1" in
  status) sh "$CURL" -s "$VS/vscreen/status"; echo ;;
  disp)   disp ;;
  see)
    OUT="${2:-$OUTDIR/q.png}"
    R=$(sh "$CURL" -s "$VS/vscreen/see")
    P=$(echo "$R" | sed -n 's/.*"path":"\([^"]*\)".*/\1/p')
    [ -z "$P" ] && { echo "ERR see: $R"; exit 1; }
    node "$TOOLS/pngscale.js" "$P" "$OUT" 2
    ;;
  tap)   D=$(disp); sh "$PSH" "input -d $D tap $2 $3" ;;
  swipe) D=$(disp); sh "$PSH" "input -d $D swipe $2 $3 $4 $5 ${6:-300}" ;;
  key)
    D=$(disp)
    case "$2" in
      back) K=4 ;; home) K=3 ;; enter) K=66 ;; menu) K=82 ;; *) K="$2" ;;
    esac
    sh "$PSH" "input -d $D keyevent $K" ;;
  launch) sh "$CURL" -s "$VS/vscreen/launch?pkg=$2"; echo ;;
  wake)
    W=$(sh "$PSH" "dumpsys power | grep -a mWakefulness= | head -1")
    case "$W" in
      *Awake*) echo "already awake" ;;
      *) sh "$PSH" "input keyevent 224; sleep 1"; echo "woke up" ;;
    esac ;;
  dump) sh "$CURL" -s http://127.0.0.1:3181/dump ;;
  *) echo "未知命令: $1"; exit 1 ;;
esac

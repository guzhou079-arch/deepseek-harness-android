#!/system/bin/sh
# 生成测试用图像夹具（放在 files 私有 tmp，不写进仓库/出包源）。
# 为什么用 ffmpeg 合成而不是拿真实照片：尺寸/字节档位要可重复、且不把个人图片带进测试；
# 主夹具 1240x2772 JPEG 的体积调到 ~1.08MB，贴近回归样本（1240x2772 / 1,097,241B）。
# 用法：sh tests/gen-fixtures.sh <outDir> [ffmpeg]
set -e
OUT="${1:?outDir required}"
FFMPEG="${2:-${DSH_FFMPEG:-/data/user/0/com.deepseek.harness/files/payload/bin/ffmpeg}}"
RUNTIME_LIB="${DSH_RUNTIME_LIB:-/data/user/0/com.deepseek.harness/files/payload/runtime/lib}"
mkdir -p "$OUT"
if [ ! -x "$FFMPEG" ]; then
  echo "gen-fixtures: ffmpeg not found at $FFMPEG" >&2
  exit 1
fi
run_ffmpeg() {
  LD_LIBRARY_PATH="$RUNTIME_LIB${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}" "$FFMPEG" -hide_banner -loglevel error "$@"
}

JPEG="$OUT/fixture-1240x2772.jpg"
if [ ! -f "$JPEG" ]; then
  run_ffmpeg -f lavfi -i "testsrc2=size=1240x2772:rate=1,noise=alls=32:allf=t+u" -frames:v 1 -q:v 4 -y "$JPEG"
fi
ALPHA="$OUT/alpha.png"
if [ ! -f "$ALPHA" ]; then
  run_ffmpeg -f lavfi -i "color=c=red@0.5:size=64x64,format=rgba" -frames:v 1 -y "$ALPHA"
fi
CORRUPT="$OUT/corrupt.png"
if [ ! -f "$CORRUPT" ]; then
  # 合法 PNG 头 + 完整 IHDR，后面截断：metadata 仍能读头，完整解码必须失败（DECODE_FAILED）
  HEAD_ONLY="$OUT/.alpha-head.png"
  cp "$ALPHA" "$HEAD_ONLY"
  head -c 60 "$HEAD_ONLY" > "$CORRUPT"
  rm -f "$HEAD_ONLY"
fi
echo "fixtures:"
ls -l "$JPEG" "$ALPHA" "$CORRUPT"

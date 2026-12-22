#!/system/bin/sh
# 带本地桥密钥的 curl（替代裸 curl 调 3081/3181/8998/8999）。
# 只对环回地址加 X-DSH-Token —— 外网 URL 不加，避免把本机密钥发出去。
# 用法: sh <本脚本> -s http://127.0.0.1:3181/status
DIR=$(cd "$(dirname "$0")" && pwd)
TOKEN=$(sh "$DIR/bridge-token.sh")
for a in "$@"; do
  case "$a" in
    *127.0.0.1:3081*|*127.0.0.1:3181*|*127.0.0.1:8998*|*127.0.0.1:8999*|*localhost:3081*|*localhost:3181*|*localhost:8998*|*localhost:8999*)
      if [ -n "$TOKEN" ]; then exec curl -H "X-DSH-Token: $TOKEN" "$@"; fi
      ;;
  esac
done
exec curl "$@"

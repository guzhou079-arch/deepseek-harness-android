#!/system/bin/sh
# 用 Shizuku(或 root) 特权身份跑一条 shell 命令。用法: psh.sh "命令"
D="${SHIZUKU_DEX:-/data/user/0/com.deepseek.harness/files/rish/rish_shizuku.dex}"
chmod 444 "$D" 2>/dev/null
if [ "${ROOT_AVAILABLE:-0}" = "1" ]; then
  exec su -c "$1"
fi
env -u LD_LIBRARY_PATH -u LD_PRELOAD -u LD_DEBUG \
  RISH_APPLICATION_ID="${SHIZUKU_APP_ID:-com.deepseek.harness}" \
  /system/bin/app_process -Djava.class.path="$D" /system/bin --nice-name=rish \
  rikka.shizuku.shell.ShizukuShellLoader -c "$1"

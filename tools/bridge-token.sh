#!/system/bin/sh
# 打印本地桥（3081/3181/8999）的共享鉴权密钥。
# 优先用引擎注入的环境变量；拿不到再从 App 私有 prefs 读（需要 root/shell，
# 普通第三方 App 读不到那个目录，所以这条路不会泄漏）。
if [ -n "$APP_LOCAL_TOKEN" ]; then
  echo "$APP_LOCAL_TOKEN"
  exit 0
fi
exec su -c "sed -n 's/.*name=\"local_token\"[^>]*>\([0-9a-f]*\)<.*/\1/p' /data/user/0/com.deepseek.harness/shared_prefs/dsh_prefs.xml" 2>/dev/null

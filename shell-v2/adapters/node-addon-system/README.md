# @deepseek-ai/node-addon-system 兼容包（draft）

只替换 `@deepseek-ai/node-addon-system` 的 `lib/flock.js`（POSIX flock 那一半）；包里的
`landlock-run` 与 `package.json` 保持上游原样，不在这里重复实现。

## 集成方式（将来由出包链落地）

1. 把 `lib/flock.js` 覆盖进 overlay 里现有的
   `dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/node-addon-system/lib/flock.js`。
   （本目录的 `package.json` 只是给本地测试用最近的 `"type":"module"` 边界，与上游字段同形，别覆盖原件。）
2. 内核 `dsh-session-persistence-jsonl` 的 Android 释放钩子一行都不用改：仍是
   `releaseAndroidLock(fd)`（不 await）+ `handle.close()`。
3. 需要壳注入 env：`APP_BRIDGE_PORT`、`APP_LOCAL_TOKEN`。

## 行为

- `tryLockExclusive(fd)`：`/proc/self/fd/<fd>` 取锁文件路径 → `POST /lock/acquire`
  `{path, mode:"ex", ownerPid, ownerFd, timeoutMs:0}`。争用/超时抛 `code=EAGAIN`（errno 11，
  syscall `flock`）的 Error；其它失败抛非争用错误。成功后每 10 秒 `renew` 一次（`unref`，不拖住退出）。
- `releaseAndroidLock(fd)`：发 `POST /lock/release`，清掉续租定时器。内核不 await 它也不怕：
  壳的巡检看 `/proc/<ownerPid>/fd/<ownerFd>` 是否还指向锁文件，fd 一关 1 秒内自动放锁
  （实测 0.6s 左右）；进程死则按 pid 判活放锁（实测 0.3s 左右）。
- 不再生成旁置 `<lock>.android-lock`；锁就是原来的 `session.lock` 文件本身，真实 OS 锁（fcntl）。
- 不承诺与外部直接 `flock(2)` 的工具互斥：Java FileLock 与 flock(2) 是两套锁表，只保证 DSH
  自身多进程（都走桥）互斥。
- 已知限制：壳进程重启会丢锁；适配包续租看到 `STALE` 且 fd 仍指向锁文件时会重拿一次。

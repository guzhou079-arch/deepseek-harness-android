# node-pty 同名兼容包（Android overlay，draft）

导出 `spawn(file, args, {name, cols, rows, cwd, env})`，返回 `node-pty` 的 `IPty` 形状
（`pid / onData / onExit / write / resize / pause / resume / kill`）。实现是把终端交给
`lib/pty_broker.py`：随包 Python3 的 `openpty()` 开真 `/dev/pts`，Node 与 broker 之间走
二进制帧 `[4字节长度][type][payload]`（长度 = 1 + payload 长度）。

## 集成方式（将来由出包链落地）

- 覆盖 `dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/node-pty` 整包（原包只有原生
  prebuilds，Android 不可用）。
- `dsh-subprocess-local` 的补丁里「退回 `./nodepty-shim-android.cjs`」那一段可以撤掉，恢复直接
  `require("node-pty")`（由 `createLazyRequire("node-pty", ...)` 解析）；不撤也能跑（新包可用）。
- `BridgeHost` 的 `/pty/status` 探测的 broker 路径就是本包的 `lib/pty_broker.py`。
- Python 解析顺序：`DSH_PYTHON`/`APP_PYTHON` → 从 `process.execPath`（`<payload>/runtime/bin/node`）
  推 `<payload>/bin/python3` → PATH 里的 `python3`；`EngineEnvironment` 已注入 `DSH_PYTHON`。
- 测试：`test/pty-adapter-test.mjs`（真 `/dev/pts`：`stty size`、resize、Ctrl-C、vi、top）。

## 为什么 pid 要同步拿

消费方 `LocalTerminalHandle` 在构造时就读 `terminal.pid` 去查进程组/前台/活动性。broker 用
`--handshake <file>` 在 fork 后把子 shell pid 写进文件，适配包同步轮询（`Atomics.wait`，最多 5s）
拿到再返回 `IPty`，不等事件循环。握手文件失败/超时 → `spawn()` 直接 throw。

## 已知边界

- 一个 broker 对应一个终端会话；`kill(signal)` 发信号给子 shell，退出由 pty EIO + waitpid 上报
  `{exitCode, signal}`。
- 终端输出按 UTF-8 增量解码（`StringDecoder`），不拆坏多字节字符。
- `pause()/resume()` 同时暂停 broker 读 pty 并在适配层缓存未派发字节，不丢输出；背压来自消费方
  `PassThrough` 满。

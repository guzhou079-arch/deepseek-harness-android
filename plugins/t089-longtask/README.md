# t089-longtask — 长任务生产力护栏（TASK-008）

独立 Cordis 插件，不改内核树，只通过公开面接入：

- `ctx.tools.register(defineTool(...))` 注册三个记账工具；
- `ctx.on('tools/execute', ...)` 给工具执行加兜底超时与重复错误熔断；
- `ctx.systemPrompt.section(...)` 注入简短纪律提示。

## 解决的缺口

| 任务书要求 | 现状（内核/现有插件） | 本插件补的 |
|---|---|---|
| 外部影响操作的执行记录与幂等 | 工具执行不留业务幂等记录；会话恢复/重试会盲目重跑 | `t089_effects` 追加账本：`begin → complete/fail`；`done` 拒绝重放并返回原结果；`in_flight` 拒绝盲重试，要求核实外部状态后 `complete(verified)`/`fail` |
| 计划持久化 / 中断恢复 | `todo_write` 是单会话投影；Team 任务板只在 Team 模式；`session-auto-resume` 内核包默认未启用 | `t089_plan` 跨会话/重启的 JSON 计划，带 revision 比较交换与冲突返回 |
| 多会话同仓库文件所有权 | Team 任务板 `write_scopes` 只是建议，且非 Team 会话没有 | `t089_scopes` 建议性认领（目录前缀重叠检测），跨进程可读 |
| 工具超时 | 内核只对声明了 `timeoutMs` 的工具生效；MCP 动态工具等未声明 | `tools/execute` 兜底超时（默认 180s，跳过交互/长等待工具），协作式 `TOOL_TIMEOUT` |
| 重复错误检测 | 无；同一失败调用可无限循环 | 同会话 + 同工具 + 同参数的连续失败达到阈值（默认 3）后阻断（`T089_DUPLICATE_ERROR`）；同类错误文案达到阈值时追加提示 |

## 工具

### `t089_effects`

参数：`action`（`check` / `begin` / `complete` / `fail` / `list`）、`key`、`effect`、`result`、`error`、`verified`、`force`、`limit`。

- `begin`：新 key / 上次 `failed` → 放行并记 `in_flight`；已有 `done` → 不放行，返回记录结果；`in_flight` → 不放行，提示先核实外部真实状态（`force:true` 仅用于已确认外部未生效）。
- `complete`：记 `done` 与结果摘要；恢复后的调和必须带 `verified:true`。
- `fail`：记 `failed` 与原因；之后可重新 `begin`。
- 账本：`$DSH_HOME/t089/effects.jsonl`，append-only，一行一个事件，容忍崩溃导致的尾部残行。

### `t089_plan`

参数：`action`（`save` / `load` / `list`）、`key`、`steps[]`（`id`、`title`、`status`、`note`）、`note`、`expectedRevision`、`limit`。

- `save` 整表替换；带 `expectedRevision` 时做比较交换，冲突返回当前计划供合并。
- 计划文件：`$DSH_HOME/t089/plans/<key>.json`，临时文件 + rename 原子落盘。

### `t089_scopes`

参数：`action`（`claim` / `release` / `list`）、`owner`、`paths[]`、`task`、`id`。

- 工作区相对路径（文件或目录前缀）；与其它 owner 重叠即拒绝并列出冲突；`owner` 省略时取当前会话 id。
- 状态：`$DSH_HOME/t089/scopes.jsonl`。建议性，不锁文件系统。

## 执行护栏

`tools/execute` 包装（`lib/core.js:649`）：

1. 阻断检查：同会话 + 同工具 + 同参数（参数 JSON 稳定序列化后 hash）连续失败达到阈值 → 不调用工具本体，直接返回 `T089_DUPLICATE_ERROR`；阻断一次后清零，放行一次探针（避免根因修好后被永久封死）。
2. 兜底超时：仅当工具定义没有 `timeoutMs`、不在 `timeout.skipTools`、`timeout.fallbackMs > 0` 时生效；到点用 `AbortSignal` 通知工具，等工具体结算后把结果改写为 `TOOL_TIMEOUT`（与内核策略同为协作式，不抛弃仍在跑的 promise）。
3. 错误记录：错误结果按 `normalizeErrorText` 归一签名（数字、hex、UUID、大小写、空白折叠）；同一签名达到阈值时在结果末尾追加 `[t089]` 提示。成功会清该调用与同工具的签名计数。

默认跳过超时的工具见 `DEFAULT_TIMEOUT_SKIP`（交互、等待 agent/用户、后台任务、终端、文档转换等）。

## 配置

`$DSH_HOME/t089/config.json`（缺省用默认；loader 传入的 `config` 也可用，文件覆盖它）：

```json
{
  "enabled": true,
  "duplicateError": { "enabled": true, "threshold": 3, "windowMs": 600000, "blockRepeatedCalls": true },
  "timeout": { "enabled": true, "fallbackMs": 180000, "overrides": {}, "skipTools": [] }
}
```

- `enabled:false` 整体关闭（不注册工具、不挂瀑布、不注入提示）。
- `timeout.fallbackMs: 0` 关闭兜底超时；`overrides` 按工具名覆盖（如 `{"future_mcp_tool": 30000}`）；`skipTools` 覆盖默认跳过表。
- `duplicateError.threshold` / `windowMs` 调阈值与窗口；`blockRepeatedCalls:false` 只告警不阻断。

## 激活与回滚

激活（需要重启引擎；出包源唯一 `selfbuild/build-overlay`）：

1. 复制本目录到 `$DSH_HOME/profiles/web/node_modules/t089-longtask/`；出包时同步到 `selfbuild/build-overlay/dshhome/profiles/web/node_modules/t089-longtask/`。
2. 在 profile 的 `cordis.patch.yml` 追加 `cordis.patch.yml` 里的 `insert` 段（出包源：`selfbuild/build-overlay/dshhome/cordis.patch.yml`）。
3. 重启引擎；依赖 `@deepseek-ai/dsh-tools` 软链（`PROFILE-KERNEL-LINKS.txt` 已有）。

回滚：删掉 `insert` 段与 `node_modules/t089-longtask/`，重启引擎。状态目录 `$DSH_HOME/t089/` 保留或删除均可；删除只影响账本/计划/认领记录与开关，不影响会话日志。

## 测试

```sh
node selfbuild/tests/t089-longtask-core.mjs   # 32 项离线测试
node selfbuild/tests/t089-longtask-drill.mjs  # 真实工程任务演练，15 步
```

测试只写 `$DSH_HOME/tmp/t089-*`；不连引擎、不联网、不调用模型。

## 边界

- 效果账本与计划依赖模型/调用方按提示使用；不自动拦截未走 `t089_effects` 的外部工具（如 MCP 的发送/支付/删除）。
- 超时是协作式的：不响应 `exec.signal` 的工具仍会占着 promise，只是结果被标为 `TOOL_TIMEOUT`。
- 所有权是建议性的，不是文件锁；真正的并行隔离仍靠 worktree/分支与合并验证。
- 账本按 key 少次写入，同一 key 的并发 `begin` 没有跨进程互斥（同一引擎进程内事件循环串行；跨进程同时写同一 key 需要外部约束）。

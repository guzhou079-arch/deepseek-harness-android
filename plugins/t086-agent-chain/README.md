# t086-agent-chain

TASK-005 的最小可落地原型：单内核、同会话、同身份/人格/记忆/供应商/权限，按轮次走轻量或完整链路。

## 它做什么

- 用户消息入队时（`agent/inbox/inserted`）先分类：闲聊/问答/简单搜索 → 轻量；编程/文件/办公/自动化/手机操作/长任务 → 完整。分类发生在 `ToolStep.capture` 之前，所以当步就生效。
- 轻量链路：
  - `agent.ctx.tools.restrict({ allow })` 把工具声明收窄到 `web_search / web_fetch / ask_user_question / agent_chain`（按内核 0.3.0-rc.2 的 `tools.names()/restrict()`，不是旧版 `tools.view()`）。
  - `system-prompt/assemble` 瀑布里把 `mcp:*`、`ui:*`、`team:*`、`context:file-reference`、`harness:source`、`app:*` 以及未放行工具的 `tool:*` 段置空（空文本让内核正常发 retirement，而不是留旧文本），并追加一段 `t086:chain` 轻量说明。
  - `agent/pre-step` 里剥掉每步注入的 skill 目录；配置的 `lightInstructions.keepHeadings` 命中时把 `agent-instructions` 压成身份卡（每个内容摘要只下发一次，避免每步重复）；默认 `keepHeadings: []`，找不到匹配小节就 fail-open 保留完整指令。
  - 运行时上下文只留 working-directory / sandbox:policy / approval:policy，权限语义本身不变。
- 完整链路：什么都不改，工具全量、系统提示全量、指令与 skill 目录照常注入。
- 升级：模型在轻量链路里调用 `agent_chain({ chain: "full" })` → 立即解除工具限制；下一步恢复全量工具与完整提示/指令，会话日志、历史、记忆全部保留。`/t086 full`、`/t086 light` 或中文整句「切到完整链路」可手动切。
- 状态：每条会话默认按消息分类；一旦进完整链路默认粘住（`stickyFull`），避免同一会话来回抖。没有人工消息的会话（定时任务、子代理、IM 中继）默认完整链路。
- 开关：`$DSH_HOME/agent-chain.json` 里 `{"enabled":false}` 下一次装配/消息就回到基线；也可以删 insert 与插件目录回滚。

## 不做什么

- 不裁剪会话历史（内核的模型请求由 session surface 派生，插件层不能安全地藏历史消息）；长会话交给原生 compaction。轻量链路省掉的是「每步固定注入」的工具声明、系统提示、指令卡与 skill 目录。
- 不动内核树、不新增预设、不碰 console client.js / Engine*.java / platform/*。
- 不改权限检查，也不跳过搜索：轻量链路保留 web_search/web_fetch 与 ask_user_question。

## 安装与开关

见 `cordis.patch.yml` 顶部注释。离线测试：

```sh
node plugins/t086-agent-chain/test/agent-chain.test.mjs
```

真实会话上下文测量（读 session.v4.jsonl.zstd，不需要引擎/联网）：

```sh
DSH_HOME=<DSH_HOME> \
node plugins/t086-agent-chain/tools/session-probe.mjs \
  --session /path/to/session.v4.jsonl.zstd
```

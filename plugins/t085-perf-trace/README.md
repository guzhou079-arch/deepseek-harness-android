# t085-perf-trace

T0–T11 全链路性能追踪（TASK-004）的最小可落地实现。**默认只记录元数据**：时间戳、耗时、计数、token 用量、事件类型、provider/model 名、工具名；不记录消息正文、工具参数/结果、凭据、请求头或完整请求体。

## 组成

| 文件 | 作用 |
|---|---|
| `lib/timeline.js` | 纯函数：解析内核压缩流（`assistant/message.data.stream`）得首块/首推理/首可见文本时间、字符数、usage；统计分位数 |
| `lib/collector.js` | 宿主端采集器：`session/event`（T2/T4/T6–T8/T11、工具、token）、`agent/assistant-stream`（分发延迟）、`llm/stream`（T5 发送、首块/首 token）、客户端 mark 合并 |
| `lib/index.js` | 宿主插件：挂事件监听 + 认证路由 `/perf-trace/mark`，JSONL 落盘 |
| `lib/client.js` | 客户端插件：DOM/发送请求观测 T0/T1/T9/T10/T11，POST 元数据到宿主 |
| `cordis.patch.yml` | profile 接入片段 |

## 节点与观测口径

| 节点 | 来源 | 口径 |
|---|---|---|
| T0 | 客户端 | 发送按钮点击 / 输入框 Enter（捕获阶段） |
| T1 | 客户端 | `fetch` 发起 `POST /api/session/prompt` 时刻 |
| T2 | 宿主 | `agent/inbox/spliced` 用户消息入队时间（无则退 `turn/start`） |
| T3 | — | **不可观测**：本内核没有独立的"记忆检索"阶段（AGENTS.md 经 agent-instructions 并入系统提示词） |
| T4 | 宿主 | 首个模型调用前最后一次 context 提交事件（`system/message` / `user/message` / `request/header` / `request/context`）时间 |
| T5 | 宿主 | `llm/stream` 瀑布入口时刻（adapter 派发前，作为"API 请求发出"） |
| T6 | 宿主 | `llm/stream` 首个 chunk；durable 流首记录时间兜底 |
| T7 | 宿主 | 首个 `reasoning-delta` 时间；durable `reasoning-chunks` 兜底；供应商不暴露则缺省 |
| T8 | 宿主 | 首个非空白的可见文本 delta 时间；durable `text-chunks` 兜底 |
| T9 | 客户端 | 会话 DOM 中首个新增/增长的 `assistant-step` 出现可见文本（MutationObserver） |
| T10 | 客户端 | T9 之后双 rAF（提交帧已绘制） |
| T11 | 宿主 | `turn/end` 时间；客户端 running 指示器消失时另记客户端 T11 |

其余指标：DNS / 连接 / TLS（当前 provider 适配层不暴露 → 标不可观测）；token 与缓存命中来自 `assistant/message.data.usage`（`cacheHitRatio = cacheReadTokens / (inputTokens + cacheReadTokens + cacheWriteTokens)`）；输出速度 = `outputTokens / 流窗口秒数`；工具耗时按 `tool/call → tool/result` 配对；模型调用次数 = 本 turn 实际 `llm/stream` 调用数；内存/CPU/线程在 turn 起止各采一次（`process.memoryUsage()` / `process.cpuUsage()` / `/proc/self/status` Threads）。
输入 token 不含缓存读/写（按内核 `dsh-token-meter` 的 pressure 口径：`input + cacheRead + cacheWrite`）。

## 接入（需重启引擎；本仓库当前未接入现役 profile）

1. 复制本目录到 `$DSH_HOME/profiles/web/node_modules/t085-perf-trace/`（出包时进 overlay 对应路径）。
2. 在现役 profile 的 `cordis.patch.yml` 追加 `cordis.patch.yml` 里的 insert 段。
3. 重启引擎后，客户端插件自动随 profile 加载；数据写入 `$DSH_HOME/perf/traces/perf-trace.jsonl`（可用 `config.dir` 或 `DSH_T085_TRACE_DIR` 覆盖，单文件 16MB 轮转到 `.1`）。
4. 回滚：删 insert 段与 `node_modules/t085-perf-trace/`，重启。

生命周期：单实例插件，无定时器/无后台轮询；只在 `turn/end` 与收到 `/perf-trace/mark` 时追加一行 JSONL。`enabled: false` 时不注册任何监听。限制：客户端一次只跟踪最近一次提交（连发排队时前面那条的 T0/T1 会丢失，但宿主侧 T2–T11 仍完整）。

## 隐私边界

- 不调用 `JSON.stringify(event)`；只按白名单读字段（类型、seq、time、turn/step、usage、事件来源、工具名、字符数）。
- 客户端 route body 上限 4KB；traceId `[A-Za-z0-9_-]{8,80}`，时间戳只接受 epoch ms 区间。
- 客户端 fetch 包装只读 `POST /api/session/prompt` 的 body 里 `args.sessionId`（纯字符串），不存正文；mark POST 只带时间戳/ID/短计数。
- 测试里用带 `SECRET_` 前缀的合成正文断言输出 JSONL 不含这些字符串。

## 测试

```sh
node plugins/t085-perf-trace/test/trace-core.test.mjs
```

覆盖：压缩流扫描、分位数（中位数/最近秩 P95）、宿主采集器 T0–T11 与 token/工具/分发、隐私断言、客户端 DOM/fetch 模拟（T0→T1→T9→T10→T11）、mock ctx 插件装配与落盘、禁用开关。

# H12 静态前端种子工具

从与 payload 匹配的 DSH 安装生成 `assets/h12-seed`。不启动引擎、不需要浏览器；种子内容全部来自
`@deepseek-ai/dsh` 的官方 Web 客户端注册表和 `dsh-web-frontend/dist`。

## 生成

```sh
DSH_INSTALL_DIR=<DSH 安装目录>/lib/node_modules/@deepseek-ai/dsh \
  node shell-v2/tools/h12/build-seed.mjs --out shell-v2/assets/h12-seed \
    --payload <带 payload-manifest.json 的 payload.zip> --force

node selfbuild/scripts/assert-h12-seed.js \
  --assets shell-v2/assets --payload <带 payload-manifest.json 的 payload.zip>
```

- `--dsh` 可替代 `DSH_INSTALL_DIR`；两者都必须指向 DSH 包目录（版本与本次 payload 一致）。
- 必须用 `--payload <zip>` 或 `--payload-manifest-sha <sha256>` 之一指明这份种子对应的 payload 清单；
  `--payload` 会从 zip 读取 `payload-manifest.json` 并核对内核版本，再取它的 SHA 写进种子。
- 未加 `--force` 时拒绝覆盖已有目录；`--force` 只允许替换名为 `h12-seed` 的目录，并且先把旧目录改名备份，
  再换入完整的新目录。`--verbose` 列出取不到的候选（例如只给 Node 用的 `client.node.js`）。
- 输出：`seed-manifest.json` + `res-*.bin`。manifest 记录 `release`、`graphRev`、`payloadManifestSha256`
  和每行的类型、字节数、sha256。

## 回滚兼容

壳在引擎 READY 后、以及注入登录脚本前，会把活动 payload 代的 `manifestSha256` 与种子的
`payloadManifestSha256` 比对。不一致（例如引擎自动回滚到上一代、或升级中活动代还是旧的）时，
本次 Activity 不再使用种子，记 `h12.fallback` 并重载引擎直连页。种子清单缺这个字段或格式不合法的，
`H12Seed.load` 会直接拒绝加载，壳同样退回引擎页。因此 payload 清单或前端资源变了一代，
就要用同一份 payload 重生成种子，否则新 APK 会退到直连页。

## 草稿交接

引擎未连上时的输入由 `offline.mjs` 的本地草稿编辑器接住，连接后 `page.mjs` 把 `localText` 交给官方输入框。
目标会话既可能是 `/api/session/create` 新建的空白会话，也可能是 `dsh.sessions.current` 恢复出来的旧会话：
`h12Link.accepts(id)` 只接受启动前已选中的普通会话，或无选择时由创建请求确认的新会话。
当前选择、会话打开状态与输入框都匹配后才交接；已有草稿不覆盖，可查看本地原文或手动追加。

`handoff.mjs` 只对已有明确目标的纯文本提供「连接后发送」。手势授权只在本页有效，编辑、取消、隐藏、
导航或连接失败即撤销；重载只在同源标签页临时恢复相同目标的文字。提交前再次核对会话、原文、输入状态、
权限与附件，走原有发送动作，不在后台重发。引擎版本不符时仍禁止认证，留在原页便于复制未发的草稿。
离线回归：`node --test shell-v2/tests/h12-handoff.test.mjs`。

回归时不能只看空 profile：先写 `dsh.sessions.current` 指向一条旧会话，再在引擎未连上时输入草稿，
连接后旧会话与草稿都应保留；空 profile 的新会话场景也仍要过。`H12Seed` 清单版本变了，种子和 payload 仍要重新对齐。

启动阶段（`starting`/`syncing`）侧栏空态会临时把中文「暂无会话」换成「正在连接，会话稍后加载」，
连上后恢复官方空态或由会话列表替代；只改这一段中文提示，其它语言保持原样。

## 包含哪些资源

- 种子页 HTML（`/`）。
- HTML 引用的同源 URL 和图上全部 plugin batch。
- `dsh-web-frontend/dist` 下所有可提供 MIME 的静态文件（含字体，含 `/index.html`）。
- 启动图里每个包在 `lib/client.*.js` 下的额外 client 文件（含 React chunks）。

这是一个超集：只被懒加载的语言高亮 chunk 也会进种子，代价是种子变大；换来的是升级后新出现的启动 chunk
不需要逐项手工补进清单。确实拿不到的候选会跳过；核心的 `/` 和全部 plugin batch 取不到会直接失败。
`page.mjs` 只用于生成页面，不要在浏览器里直接加载它。

## Runtime 源码

- `page.mjs`：生成 H12 页面 HTML，注入模块适配、启动门控和草稿承接。
- `assemble.mjs`：按当前 DSH 的 Web 客户端模块注册表组装 HTML 与本地资源。
- `offline.mjs`：修改 `client-ui-conversation` / `api-gateway` 的官方源码。
- `inventory.mjs`：读 base/web-app 官方 bundle 的启用项与启动闭包；版本取自 package.json，commit 取自
  `client-modules/lib/index.js`，不再写死。

这些文件按上游 UI 源码的字符串锚点做替换；锚点不唯一时会直接报错。升级 DSH 后必须用新 payload 和对应安装目录重跑
生成、门禁和隔离流程；不要直接改 `res-*.bin`。`autoConnect` 模式下自动连接，失败时可在原页重试；
`window.__h12StartOnly` 只保留给隔离测试的手动路径，并用 `typeof` 保护。

工具目录不进入 APK；只有 `assets/h12-seed`、`src` 和 `res` 会进包。

## 真机冷启验收

```sh
node shell-v2/tools/h12/verify-trace.mjs [--file <boot-trace.log>] [--run <N>]
```

读 `files/diag/boot-trace.log`（默认取最近一次 Activity 启动），不点屏、不调用引擎。检查
`h12.page.load` → `page.firstContent` → `ui.ready` → `engine.ready` → `h12.auth.inject` →
`h12.auth AUTH_OK`，且没有 `h12.fallback`；顺便打印各段耗时和「可输入相对引擎就绪」的提前量。
通过退出 0，缺项/认证失败/已降级退出 1；`--run` 可按 `--runs` 里的序号指定某次启动。
`ui.sendReady` 单列正文草稿首次可提交的时间；无正文或输入仍受限时不以认证耗时代替。

# dsh-client-hmr.diff — 0.3.0-rc.2 起作废，不再产出 .diff

原因：0.3.0-rc.2 的 `@deepseek-ai/dsh-client-hmr` 已经删掉 `/plugins/events` 这个
webServer 路由和 `EVENTS_ENDPOINT` 常量；事件流改走 Typert Remote stream
(`PluginEvents extends TypertRemoteService`, `follow(signal)`)，本包也不再
`inject` `webServer`。旧补丁要守的那个 SSE handler 在 0.3.0 里根本不存在。

新通道走 `/api` 前缀（`dsh-client-connection` 注册，`auth: "required"`），
并且 host-webserver 对所有路由默认 `auth: "required"`（除非显式 `anonymous`），
`connection` 的 `webserver/authorize` 统一做 Host/Origin + 凭据校验。
所以旧补丁的「未鉴权可读」风险在 0.3.0 已被上游架构覆盖，不需要替代补丁。

详见 `../patch-report.md` §2.2。

# t093-app-skills

TASK-012 应用技能学习与复用体系（**离线原型，默认 dark**）。

把一次**已验证成功**的 App 操作流程沉淀成机器可执行的技能：应用包名/版本、目标、前置条件、页面特征、语义步骤、条件与期望、成功验证、失败恢复、最近验证时间、历史成功率。技能只保存**控件语义/页面特征/相对位置/可验证目标**，校验器直接拒绝固定点击坐标；运行时不猜重复控件，不匹配就降级回探索。

当前状态：纯 Node ESM 逻辑模块 + 确定性离线 fixture 测试通过；**未接真机运行时、未装机、未写 profile、未修改出包源**。

## 文件

```
plugins/t093-app-skills/
├─ package.json
├─ cordis.patch.yml        # 默认 dark 的装配示例（未写入任何 profile）
├─ README.md
└─ lib/
   ├─ errors.js            # SkillError(code)
   ├─ safety.js            # 敏感关键词、秘密输入类型、禁止包名、隐私值检测
   ├─ schema.js            # dsh.app-skill/v1 校验器 + 策略默认值
   ├─ tree.js              # 语义快照归一（结构化 nodes 或 /cua/snapshot 文本）
   ├─ selectors.js         # 语义定位器解析（text/desc/role/relative/index）
   ├─ store.js             # JSON 存储、CAS revision、状态机、统计/历史
   ├─ runner.js            # 确定性执行、确认门、快照新鲜度、有界恢复、成功验证
   ├─ learner.js           # 从已验证轨迹提炼技能（页面特征提取 + 隐私清洗）
   ├─ engine.js            # learn/findSkills/run/resetSkill 高层入口
   ├─ catalog.js           # 面向模型的技能渲染 + 只读 skills provider
   └─ index.js             # Cordis 插件入口（enabled 才加载）
selfbuild/tests/
   ├─ t093-fixture.mjs     # 笔记/聊天 App 状态机 + MockRuntime + 模拟时钟
   ├─ t093-app-skills.test.mjs
   └─ t093-acceptance.mjs  # 首次探索 vs 第二次复用 + 降级验收
```

## 核心约束（已写进代码）

- **不存坐标**：`target` 只允许 `text/textContains/textRegex/desc/descContains/descRegex/role/className/resourceId/relative` 等语义键；`x/y/fx/fy/coords/bounds/position/positionHint` 一律报 `COORDINATE_NOT_ALLOWED`。
- **语义定位优先**：`relative` 支持 `rightOf/leftOf/above/below`（锚点也必须唯一）；多匹配无 `index` 时返回 `AMBIGUOUS_TARGET`，拒绝猜测。
- **不存字面输入值**：`input` 步骤只允许 `variable/kind/required/description`；`value/text/literal/default` 报 `INPUT_LITERAL_NOT_ALLOWED`。普通输入从 `vars` 运行时提供，密码/验证码/支付类从 `secrets` 运行时提供。
- **不存私人数据**：页面特征只取标题与控件标签；输入框的 `text` 不入库（可能是用户输入）；与本次输入值相同/包含输入值的文本、卡号/长数字/token 形状的值会被剔除，命中目标锚点时直接拒绝学习。
- **不绕过权限**：运行前强制检查 `accessibility` 与 `appAuthorized`；学习拒绝经过系统设置/权限控制器/安装器包的轨迹，拒绝点击「允许…权限/开启…权限/无障碍服务/允许安装」类控件；运行时同样硬拦。
- **敏感操作保留确认**：发送/支付/付款/购买/删除/提交/发布等动作按标签与 `sensitive` 标记识别；没有 `confirm` 回调时返回 `needs-confirmation` 且**不执行**，用户拒绝返回 `denied`；技能不保存“已确认”状态。
- **应用升级/页面变化重新验证**：版本不一致进入 `revalidate`（受保护单次尝试，成功后更新 `lastValidatedVersion`）；页面特征不匹配 → 失败 → 标 `stale`，自动复用停止；连续失败达上限（默认 2 次）→ `quarantined`，只能显式 `resetSkill()` 后再做一次受保护验证。
- **失败不无限重试**：每步最多 2 次尝试（含 1 次恢复后重试），全局恢复预算默认 2，单条恢复规则默认 1 次（最多 2）；失败后进入冷却（默认 10 分钟），冷却中直接 `SKILL_COOLDOWN` 不碰运行时。
- **安全降级**：失败返回 `{status:'degraded', degrade:{to:'explore', reason, checkpoint:{stepIndex, stepId, page}}}`；checkpoint 标明已执行到哪一步/页面，交回模型探索或用户，不盲目继续。

## 状态与返回值

`status`：`validated`（可复用/待验证）→ `stale`（页面不匹配，需重新探索）→ `quarantined`（连续失败隔离）；另有 `retired`。  
`runSkill` 结果 `status`：`ok` / `degraded` / `blocked` / `needs-confirmation` / `denied`。常见错误码：`APP_MISMATCH`、`APP_NOT_FOREGROUND`、`PERMISSION_DENIED`、`PRECONDITION_MISMATCH`、`STEP_PAGE_MISMATCH`、`TARGET_NOT_FOUND`、`TARGET_NOT_ACTIONABLE`、`TARGET_NOT_EDITABLE`、`AMBIGUOUS_TARGET`、`ANCHOR_NOT_FOUND`、`STALE_SNAPSHOT`、`EXPECT_TIMEOUT`、`WAIT_TIMEOUT`、`SUCCESS_NOT_VERIFIED`、`MISSING_INPUT`、`MISSING_SECRET`、`PERMISSION_BYPASS_FORBIDDEN`、`USER_DENIED`、`SKILL_COOLDOWN`、`SKILL_STALE`、`SKILL_QUARANTINED`、`NEEDS_REVALIDATION`、`REVISION_CONFLICT`。

## 运行时适配契约（供 t091/t092 接入）

`runSkill` 只需要一个 `runtime` 对象：

```js
{
  async appInfo() -> { package, versionName, versionCode?, foreground? },
  async permissions() -> { accessibility: boolean, appAuthorized: boolean },
  async observe() -> {
    snapshotId, snapshotVersion, package, windowId?,
    nodes: [{ id, parentId?, depth?, role, className?, text?, desc?, resourceId?,
              clickable?, editable?, checked?, enabled?, actions?, bounds?, source?, confidence? }]
  }, // 或直接返回 /cua/snapshot 的 tree 文本字符串
  async currentSnapshotVersion() -> string,   // 与 snapshotToken 同格式：<snapshotId>|<snapshotVersion>
  async act({ action: 'tap'|'input'|'back', nodeId, snapshotId, snapshotVersion, package, stepId, value }) -> { ok?: boolean, code?, message? },
  async sleep(ms)                            // 可选；没有时 runner 只做有限次立即重观察
}
```

- 节点若来自 OCR/视觉，必须 `source !== 'accessibility'` 且显式 `clickable: true`、`confidence >= 0.8` 才可点击；普通 OCR 文字不会被当作可点击控件（与 t092 语义树原则一致）。
- `act` 执行前必须由执行端再校验快照版本/包名/Display；runner 也会在动作前检查 `currentSnapshotVersion()`，并在 `STALE_SNAPSHOT` 时重观察一次再解析。
- `confirm`：`async (request) => boolean`，`request` 只含技能/步骤/动作/标签/命中词，不含输入值。

## 测试

在工程根运行：

```sh
node selfbuild/tests/t093-app-skills.test.mjs
node selfbuild/tests/t093-acceptance.mjs
```

- 单元测试 14 项：schema 拒绝坐标/字面输入/凭据字段/卡号；学习隐私与权限；CUA 文本树解析；语义/相对/祖先/输入框解析；歧义拒绝；OCR 可点击门槛；页面匹配；存储与 CAS、状态机（revalidate/stale/cooldown/quarantine/reset/history）；快照过期重试；权限弹窗硬拦；动作日志不含输入值；catalog/provider；插件 dark/启用。
- 验收 7 项：首次探索（5 次模拟模型调用、4735ms、4 动作、成功、0 误操作）→ 第二次复用（0 次模型调用、250ms、4 动作、成功、0 误操作）；版本变化进入 revalidate 并更新验证版本；升级弹窗恢复；卡死恢复只尝试一次并降级/冷却；页面变化 0 动作 0 误操作降级→连续失败隔离→显式 reset；敏感发送需确认（无 confirm/拒绝均不发送，同意才发送）；缺权限/缺输入不碰设备。指标写入 `$DSH_HOME/tmp/t093-acceptance-metrics.json`。

> 以上耗时/模型调用均为**离线模拟时钟**下的对比，不代表真机实测；真机验收待 t091 P1（输入/launch）与 t092 语义树落地后由 lead 安排。

## 启用 / 回滚

- 出包源唯一：`selfbuild/build-overlay`。本原型**尚未**复制进 overlay profile，也没有注册任何工具或 provider；`cordis.patch.yml` 只是默认 dark 的装配示例。
- 接入步骤（待 t091/t092 就绪后）：把插件复制到 profile `node_modules/t093-app-skills/`，在 profile `cordis.patch.yml` 的 insert 段加入本插件并把 `enabled` 改为 `true`；宿主需要注册调用 `SkillEngine.run` 的工具（带 `confirm` 回调和 secret 提供器）。开启后先跑离线测试与 mock 桥，再单独申请真机验证。
- 回滚：把 `enabled` 改回 `false`（或删掉 insert 段与插件目录）重启引擎；技能数据在 `$DSH_HOME/storages/app-skills/`，可备份/删除，不影响其他会话文件。

## 未做 / 依赖

- 真机运行时适配器未写（工作目录约束只做离线原型）；`act` 的坐标换算与 Display/前台保护由 t091 Runtime 负责。
- t092 结构化语义树尚未落盘（审计时 notes/plugins 尚无 t092 文件）；当前按「结构化 nodes + 现有 CUA 文本树」双入口归一，待 t092 定稿后对齐字段名/置信度约定。
- 主要靠关键词判断敏感操作，可能误伤（如普通表单按钮“提交”）或漏判（不含关键词的删除入口）；接真机后建议叠加 t091 授权/审批与页面级操作分类。
- 意图匹配是离线关键词/二元组打分，不是语义检索；模型应从 `catalog` 列表里显式选择 `skillId`。
- 恢复动作只支持 `dismiss/back/wait/retry-step/explore/abort`；复杂弹窗链/多级回退需要后续扩展，且必须保持有界。
- 未注册执行工具、未改 kernel/console/Engine/platform，未跑 APK 构建与真机流程。

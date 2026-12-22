# shell-v2 · 新安卓壳核心骨架（t066，draft）

> 按 `crew/forge/out/t065-新壳总设计.md` §2–§3 落地的第一版骨架：引擎生命周期、WebView 宿主、看门狗熔断与故障取证。
> **draft 档**：只新增本目录文件，不改 `v118/`、不改 `selfbuild/`、不装机、不推仓库；等人点头后再进构建链。

## 边界

- `v118/android-app/` 冻结只读；本目录是全新实现，不复用旧壳的 634KB MainActivity。
- `selfbuild/` 归 builder（t059）；本目录暂不接 `javac-app.sh` / 出包流水线。
- 平台桥（系统桥/桥路由/媒体/锁/PTY/通知/无障碍/悬浮窗/虚拟屏/Shizuku 桥等）不在本卡：见 t067/t070。本骨架只在 `EngineEnvironment` 里保留 env 契约（token、端口、权限标志）。

## 文件

| 文件 | 职责 |
|---|---|
| `AndroidManifest.xml` | 新壳声明：ShellActivity（singleTask + 分享）、CoreService（specialUse 前台，降级 dataSync）、WakeReceiver |
| `src/com/deepseek/harness/app/EnginePolicy.java` | **纯 Java**：启动 token 解析、健康判据分类、重拉熔断/退避、宽限期常量 |
| `src/com/deepseek/harness/app/EnginePorts.java` | 端口派生（3080/3082/3084；+1/+101；用户自定义） |
| `src/com/deepseek/harness/app/LocalToken.java` | 本机桥共享密钥（`dsh_prefs/local_token`，与旧壳同 key） |
| `src/com/deepseek/harness/app/PrivilegeStatus.java` | Shizuku/root 可用性探测（只给 env，不做平台桥） |
| `src/com/deepseek/harness/app/EngineEnvironment.java` | **启动命令与 env 的唯一持有者**（`SpawnSpec`） |
| `src/com/deepseek/harness/app/EngineHealthProbe.java` | **健康判定唯一实现**（无 token 探测；绝不消耗一次性 token） |
| `src/com/deepseek/harness/app/EngineProcess.java` | 找/清残留引擎（/proc cmdline，同 uid），SIGTERM→SIGKILL |
| `src/com/deepseek/harness/app/EngineStateStore.java` | 状态/熔断/重启原因持久化（原子写 `files/shell/state.json`） |
| `src/com/deepseek/harness/app/EngineSupervisor.java` | 引擎状态机、token 获取、看门狗熔断、重启前取证 |
| `src/com/deepseek/harness/app/CoreService.java` | 前台服务；承载 Supervisor；`ensureRunning()`/stop/restart；Schedule 统一入口 |
| `src/com/deepseek/harness/diag/FaultRecorder.java` | 独立故障日志 + 重启前线程/CPU/日志快照 + 轮转 |
| `src/com/deepseek/harness/web/WebOriginPolicy.java` | **纯 Java**：回环源判定、外部导航判定 |
| `src/com/deepseek/harness/web/ShellActivity.java` | WebView 宿主：受信文档、JS 桥、文件选择、权限、返回键、主题 |
| `src/com/deepseek/harness/schedule/WakeReceiver.java` | 闹钟/开机唤醒 → 只调 `CoreService.ensureRunning()` |
| `assets/fallback.html` | 壳自带兜底页（不经过引擎；只调 `dshboot` 窄桥） |
| `tests/` | 纯 Java 单测（proot JDK17 可跑），覆盖 EnginePolicy / WebOriginPolicy |

## 已跑 / 未跑

- 已跑：`tests/run-policy-tests.sh`（proot JDK17 编译并执行两个纯逻辑测试，输出见 out 报告与命令回显）。
- 未跑：Android 编译（javac 带 android.jar → d8）、出包、装机、真机 WebView/引擎启动/看门狗故障注入。
  原因：本卡 draft 且 t059 构建链与 selfbuild 归 builder；需要 t059 打通 L2 后用 `shell-v2/AndroidManifest.xml + res + src` 出包再验。
- 待 t070：`dshinput` JS 桥（分享/听写）、系统桥端口与路由、通知/无障碍等平台服务。

## 关键约定

- 启动命令/env 只由 `EngineEnvironment.SpawnSpec` 产出；Supervisor 不自己拼环境变量。
- 健康判据只由 `EnginePolicy.classifyProbe()` 决定；MainActivity/Schedule 不再各写一份。
- 探测用**不带 token 的** `GET /`（一次性 token 不能被探测吃掉）。
- 启动等待全部是「条件轮询/事件」，没有固定 sleep 等就绪；看门狗间隔 2s（常量在 `EnginePolicy`）。
- 熔断/宽限/间隔参数集中在 `EnginePolicy`，与旧壳实测值对齐（240s/60s、6 次/600s、20s、120s）。

---

## t067 追加：系统桥三件套（图像/文件锁/PTY，draft）

由 `tests/run-pure-tests.sh`（proot JDK17 纯逻辑）、`tests/run-compile-check.sh`（android.jar 编译检查）、
`tests/run-device-e2e.sh`（root `app_process` 在真机 ART 上起真实桥+Android 引擎，Node 侧适配包端到端）覆盖。

### 新增文件

| 文件 | 职责 |
|---|---|
| `src/com/deepseek/harness/bridge/SystemBridge.java` | 最小 HTTP 桥：只绑 127.0.0.1，纯 `java.net`（Android 无 `com.sun.net.httpserver`）；前缀路由、逐路由 body 上限、拒绝/异常日志 |
| `src/com/deepseek/harness/bridge/BridgeFence.java` | 浏览器跨站 fence（Host 精确桥口、Origin/Referer 只允许引擎回环源、Sec-Fetch 拒绝、Transfer-Encoding 拒绝、路径/畸形头） |
| `src/com/deepseek/harness/bridge/BridgeAuth.java` | 只认 `X-DSH-Token` 头 + 恒定时间比较（不再接受 query/body token） |
| `src/com/deepseek/harness/bridge/MiniJson.java` `BridgeRequest.java` `BridgeResponse.java` `BridgeLog.java` | JSON 严格子集读写、请求/响应模型、日志接口 |
| `src/com/deepseek/harness/media/MediaSniff.java` `MediaParams.java` `MediaEngine.java` `MediaError.java` `MediaCache.java` `MediaService.java` `MediaRoute.java` | `/media/*`：头探测、参数、可注入引擎、质量阶梯（≤5 次）、`files/media-cache` 200MB LRU、失败码 |
| `src/com/deepseek/harness/media/AndroidMediaEngine.java` | 真实 Android 编解码：BitmapFactory 解码（按目标预降采样）+ EXIF 摆正 + createScaledBitmap + Bitmap.compress |
| `src/com/deepseek/harness/lock/ProcessLiveness.java` `LockService.java` `LockRoute.java` | `/lock/*`：真实 `FileChannel.tryLock`、租约/ownerPid/ownerFd 巡检、共享租约、陈旧锁与进程死自动释放 |
| `src/com/deepseek/harness/pty/PtyRoute.java` | `/pty/status`、`/pty/sessions`（会话不托管在桥里：node-pty 适配包直连 broker） |
| `src/com/deepseek/harness/app/BridgeHost.java` | 壳内装配：起 `enginePort+1` 的桥并挂 `/status`(公开只读) + `/media` + `/lock` + `/pty`，写 `files/diag/bridge.log` |
| `adapters/sharp/lib/index.cjs` + `package.json` + `README.md` | sharp 兼容包（客户端调 `/media/*`） |
| `adapters/node-addon-system/lib/flock.js` + `package.json` + `README.md` | `@deepseek-ai/node-addon-system/flock` 覆写（`/lock/*`） |
| `adapters/node-pty/lib/index.js` `lib/pty_broker.py` + `package.json` + `README.md` | node-pty 同名兼容包 + Python 真 PTY broker |
| `tests/com/deepseek/harness/tests/*` + `tests/*.sh` + `tests/image-loop-regression.mjs` | 纯逻辑/设备 E2E/夹具生成/循环回归 |

### 对 t066 已交文件的改动（diff 见 out 报告）

- `CoreService.onCreate` 增加一行 `BridgeHost.start(this, supervisor.enginePort());`（桥先于引擎可用）。
- `EngineEnvironment` 增加 `DSH_PYTHON=<payload>/bin/python3`。
- `LocalToken.matches` 改为委托 `BridgeAuth.matches`（恒定时间比较只留一处实现）。

### 约定与取舍

- 桥只做本批三组命名空间 + 公开只读 `/status`；通知/无障碍/悬浮窗/虚拟屏/剪贴板/语音/定时等留给后续平台桥。
- `/media/transform` 在契约的 `X-DSH-Media-Max-Edge` 之外多接可选 `X-DSH-Media-Width/Height`（sharp 的
  `resize(width,height)` 要精确目标盒，只给长边会因取整差 1px 被上层尺寸断言拒掉）；不传时行为不变。
- `/lock/acquire` 多接可选 `ownerFd`：壳据此在 1 秒内发现「fd 已关但 release 请求没送到」并自动放锁，
  同时保持「活着且 fd 还开着的持有者不被抢锁」（没有时间到期强夺）。
- `/pty/*` 不托管会话：`node-pty` 适配包直接 spawn broker，进程内管道延迟最低；桥侧只回答可用性与会话视图。
- 媒体并发上限 2，超出立即 503 + `Retry-After: 1`；不做排队，避免延迟不可预测。
- 安全权衡：`/lock` 的 `path` 只做绝对路径/父目录存在/非目录校验，不做目录白名单（引擎持有的 token 本就能读写
  这些路径）；若要收紧，属于平台桥后续的决定。

---

## t068 追加：payload 多代升级 / profile 迁移 / 回滚（draft）

### 目录与指针

- `files/payload/gen/<id>/`：一代完整 payload（`bin/ git/ npm/ pnpm/ python/ rish/ runtime/ dshroot/` 与包内 `dshhome/` 种子）。
- `files/payload/gen/<id>/.complete`：解包并逐文件校验通过的标记（含 `manifestSha256` / 内核版本 / 布局版本）。
- `files/payload/gen/<id>/.known-good`：该代成功拉起过引擎；自动回切只认带此标记的上一代。
- `files/payload/gen/<id>/.failed`：该代熔断/回滚过，禁止自动再切回（手动「重试新版」清除）。
- `files/payload/current`：当前代指针 JSON，临时文件 + rename 原子替换。
- `files/payload/dshhome/`：DSH_HOME，语义路径不变、跨代共享；会话/凭据/插件数据不在迁移里搬动。
- `files/backup/upgrade-<gen>-<ts>/`：每次切换的 overlay + profile 迁移撤销日志（`journal.json` + `files/`）。
- `files/shell/upgrade.json`：升级状态（appliedGeneration / 备份目录 / 失败阶段 / 回滚拉黑）。

### payload.zip 约定（builder 需配合）

1. 第一个非目录条目必须是 `payload-manifest.json`（安装器只扫第一项，避免读两遍 143MB）。
2. manifest schema 1 字段：`schema` / `generation` / `kernelVersion` / `layoutVersion` /
   `createdAt` / `managedPrefixes`（`dshhome/` 下的包方托管前缀）/ `executables` / `files`
   （`{"<zip 内路径>":{"sha256":"64 位小写 hex","size":字节}}`；manifest 自身不列入 files）。
3. `generation` 只允许 `[A-Za-z0-9][A-Za-z0-9._+-]{0,63}`，换核即换 id；清单变了但 id 不变会被判
   `GENERATION_CONFLICT` 拒绝。
4. `executables` 需覆盖旧壳 `setExecutables` 的清单（`runtime/bin/node`、`bin/bash`、`bin/pnpm`、`bin/git`、
   `python/bin/python3.14` 等）；`.dex` 由安装器统一收成不可写。
5. `runtime/lib/LINKS.txt` 原样进包即可，安装器在 `.complete` 前按它生成 soname 软链。

### 流程（UpgradeCoordinator）

1. `ShellUpgrade.ensurePrepared()`（EngineSupervisor 拉起引擎前，后台线程）：
   - 读清单 → 同代同 manifest 且已 applied 且 profile 到表尾时热启动直接返回；
   - staging 解包并逐文件校验 sha256/size；未知文件/缺文件/哈希不符/清单不在首位一律拒绝且不动现状；
   - 写 `.complete`，rename 成 `gen/<id>`；将 dshhome overlay 与内嵌迁移表写入同一个 FileJournal，
     commit 后再原子切 `current`；
   - 迁移失败：journal 回滚、`current` 保持旧代、返回 Failure，EngineSupervisor 不启动引擎并停在兜底页。
2. 引擎 READY → `ShellUpgrade.markReady()`：打 `.known-good`，代数量收敛到最多 2 个（current + 上一代）。
3. 看门狗熔断 → `ShellUpgrade.tryAutoRollback()`：有上一代 known-good 则还原备份、切回指针、
   拉黑失败代并重新拉起；仍失败则无候选，正常停住。
4. 兜底页新增动作：`rollbackGeneration`（手工回滚上一代）、`restoreProfileBackup`（还原数据备份）、
   `retryUpgrade`（解除拉黑重试新版）。

### 内嵌 profile 迁移表（`.profile-version`，只增不删，每步幂等）

| version | id | 做什么 |
|---|---|---|
| 1 | retire-agent-team-bundle | 从 `profiles/*/package.json` 摘掉 retired agent-team bundle 与依赖 |
| 2 | retire-selfmade-office-kit | 把 profile 下自研 `dsh-office-kit` 移到 `dsh-office-kit.bak-before-030` |
| 3 | clean-profile-links | 清掉损坏/已退役/指向旧内核树的 profile 软链（随后按 `PROFILE-KERNEL-LINKS.txt` 重链到当前代） |

### 测试（proot JDK17，隔离目录，不碰运行树）

```sh
sh tests/run-upgrade-tests.sh   # UpgradeTest：106 checks
sh tests/run-compile-check.sh   # javac 1.8 + android.jar，0 errors
```

`UpgradeTest` 覆盖：首次安装/热启动跳过/两代连续升级与上限裁剪/自动回滚与拉黑/手工重试/
迁移失败回滚/损坏版本文件拒绝/哈希不符·清单非首位·未列文件·缺文件/用户数据字节级不变/
runtime soname 链接与 profile 内核软链。

---

## t069 追加：冷启动与渐进初始化（draft）

- 首屏骨架：`web/BootSkeletonView.java`（纯 View，不用 WebView、不读 assets、不等引擎）；`ShellActivity.onCreate` 先挂骨架，
  首帧 `onDraw` 之后才创建 WebView，WebView 放在骨架下面，页面 `onPageCommitVisible`/`onPageFinished` 后才摘骨架。
- 引擎就绪：仍是 `EngineSupervisor` 的事件（`onReady`）；`onState(DEGRADED/FAILED/STOPPED)` 才切 `assets/fallback.html`。
  壳里没有 650ms/400ms 固定等待；保留的 250ms/2s 分别是就绪轮询与看门狗探测间隔（条件驱动，不是等一个固定时长）。
- 启动顺序（t069 基线）：骨架 → `CoreService.ensureRunning` → `CoreService.onCreate` 里 `BridgeHost.start` → `EngineSupervisor.ensureRunning` → READY 后 WebView 载入。
  H12 候选会先载种子页，见文末「H12 追加」。
- 基线打点：`diag/StartupTrace.java` 写 `files/diag/boot-trace.log`（每行带自进程创建起的 `+Nms`）；采集脚本
  `tools/coldstart-report.mjs` 按进程切段、按 Activity 启动分次：默认取最后一次干净冷启（跳过安装首启与 Activity 重建），
  `--runs` 列出每次启动、`--run <N>` 指定，输出 L0 解包 / L1 壳加载 / 首屏、引擎、H12、聊天可用各段耗时；
  H12 种子页模式会自动换口径（见文末「H12 追加」）。
  `web/ShellActivity.java` 的只读 DOM 探针会打 `ui.mounted` / `ui.ready`（近似“基础聊天可输入”）。
- 未做：新壳真机冷/热启实测（等 t075 重新出包 + 装机）；内核/前端两处「等全部就绪」只出方案，未改 overlay 运行树。

---

## t070 追加：平台桥迁移（通知/无障碍/悬浮窗/虚拟屏/Shizuku-root/剪贴板/语音/NFC/分享/定时，draft）

系统桥（3081）在 t067 三件套之外补齐平台命名空间；兼容别名 **3181**（enginePort+101，同一套路由）
与 **8999**（仅 `/vscreen/*` 代理）在 BridgeHost 同进程绑定。所有路由仍过同一份 fence + `X-DSH-Token`。

### 首批（完整，已过编译 + 纯逻辑测试）

| 能力 | 新路由 | Android 落点 | 兼容形状 |
|---|---|---|---|
| 通知读 | `/notifications`、`/notifications-wait`、`/notifications-clear`、`/notifications-status` | `NotifyListenerService`（NotificationListenerService）+ 纯 `NotifyStore` | 10 字段不变；未授权 → `PERMISSION_DENIED`（行为变更） |
| 通知发 | `POST /notify` | `AndroidNotifySender` | 保持旧 `{ok,error}`（不加 code，见报告） |
| 剪贴板 | `/clipboard` | `ClipboardRoute`（后台读回 `FOREGROUND_REQUIRED` 语义） | 保持旧形状 |
| 特权命令 | `/shell` | `AndroidShellExecutor`（Shizuku 反射 → root su） | 保持 `{ok,exit_code,stdout,stderr,error}` |
| 定时 | `/schedule`、`/schedule/list`、`/schedule/cancel` | `ScheduleRoute` + 纯 `ScheduledStore`/`ScheduleTime` + `ScheduleAlarms`/`AlarmReceiver`/`ScheduleRunner`/`LifeDb` | 文件格式 `#dsh-schedule-v2` 不变；life.db 兼容 |
| 语音 | `/voice`、`/tts` | `VoiceController`（SpeechRecognizer/TextToSpeech） | 旧 status 字段保留；热词/playAudio 报 `NOT_SUPPORTED` |
| NFC | `/nfc/status|arm|last|history|clear` + 旧 `/nfc-*` | `NfcController`（Activity reader mode，10 分钟 TTL） | 旧字段一致 |
| 分享 | `/share/state|chunk|ack` + `dshinput` JS 桥 | 纯 `ShareStore` + `ShareInbox` + `DraftInputBridge` | 限额/字段/凭据每次导航轮换沿用旧壳 |
| 其它 | `/usage`、`/setting` | `UsageRoute`、`SettingRoute` | 保持旧形状 |

### 第二批（做到可用骨架/部分对等，缺口见报告）

- 无障碍：`AccessibilityService`（从旧壳剥离通知/NFC 后移植常用处理）+ `AccessibilityRoute`：
  `/accessibility/*` 与旧 `/dump,/tap,/input,/back,/home,/scroll,/screenshot,/swipe,/hold,/touch*,
  /gesture,/selfbuild-ping` 同时可用；写屏动作先过 `ScreenOpsBar`（按停止 → `USER_ABORTED`）；
  未开启服务 → `SERVICE_OFFLINE`。未迁：`/dump-display`、`/open-file`。
- 悬浮窗：`OverlayService`（精简浮球）+ `OverlayRoute`（show/hide/toggle/status）。未迁：状态面板/流体云。
- 虚拟屏：`VscreenRoute` 在 8999 透传 `/vscreen/*` 到特权 core（8998，Shizuku/root 拉起，需
  `files/vscreen/vscreen_shizuku.jar`）；未迁 App 侧预览浮窗与 `/dsh/vscreen-*` 控制。

### 权限（Manifest t070 增量）

`RECORD_AUDIO`、`NFC`、`SYSTEM_ALERT_WINDOW`、`WRITE_SETTINGS`、`PACKAGE_USAGE_STATS`、存储三件套、
`REQUEST_INSTALL_PACKAGES`；新增导出服务 `NotifyListenerService`（`BIND_NOTIFICATION_LISTENER_SERVICE`）、
无障碍服务（`BIND_ACCESSIBILITY_SERVICE` + `res/xml/accessibility_config.xml`）、`OverlayService`
（`specialUse`）与 `AlarmReceiver`。

### 测试

```sh
sh tests/run-platform-tests.sh   # PlatformTest：118 checks ALL PASS
sh tests/run-compile-check.sh    # javac 1.8 + android.jar，0 errors
```

---

## t105 追加：首次安装权限引导（draft）

### 新增文件

| 文件 | 职责 |
|---|---|
| `src/com/deepseek/harness/web/OnboardingFlow.java` | **纯 Java**：五段顺序、前进/后退、跳过本段/跳过全部、未知 step 回退、跳过记录与手动确认记录；`shouldShow(done)` 与 `isFirstInstall(firstInstallTime, lastUpdateTime)` 的唯一判据 |
| `src/com/deepseek/harness/web/OnboardingState.java` | `dsh_prefs` 的 `onboarding_*` 键读写（`commit()`）；断点续跑、完成/跳过/手动确认的落盘 |
| `src/com/deepseek/harness/web/OnboardingProbe.java` | 逐项实探 + 修复 Intent 构造；无障碍精确组件+连接态、Shizuku 四态/授权流、root 按需探测、通知渠道、通知使用权连接态、使用情况、存储、悬浮窗、修改系统设置、安装未知应用、电池优化、ColorOS 自启动行；所有系统页跳转统一 `resolveActivity` + `try/catch` + 应用详情回退 |
| `src/com/deepseek/harness/web/OnboardingActivity.java` | 五段原生界面（深湾 token，暗/浅）、顶部返回/标题/跳过全部、五段胶囊、权限体检卡、行内状态点与修复按钮、权限请求回调、`onResume` 复探、引擎监听、返回规则、reopen 只读模式 |
| `tests/com/deepseek/harness/web/OnboardingFlowTest.java` | 纯逻辑单测：顺序、全可跳过、首屏一键进聊天、未知 step 回退、跳过/手动确认记录等 68 checks |

### 修改

- `ShellActivity`：`onCreate` 最早处与 `onNewIntent` 检查 `OnboardingState.shouldShow`，未完成即拉起 `OnboardingActivity`；`OnboardingActivity.isAliveInProcess()` 防止进程内已有实例时重复拉起。`onNewIntent` 的兜底是因为 `ShellActivity` 是 `singleTask` 的 LAUNCHER：已有任务时从桌面重新进入，系统会清掉栈顶的引导并回调根活动的 `onNewIntent`，只靠 `onCreate` 会让未写 `onboarding_done` 的用户绕过引导。`ShellActivity` 仍是唯一 LAUNCHER，`singleTask`、分享过滤器与引擎/WebView 时序未改。
- `SettingsActivity`：「关于」区新增「重新查看权限引导」，以 `EXTRA_REOPEN=true` 启动；只读浏览，不改 `done` 与进度。
- `AndroidManifest.xml`：声明 `.web.OnboardingActivity`（`exported=false`，`OnboardingTheme`）；新增 `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` 权限（此前电池优化只能跳列表页）。
- `res/values/styles.xml`：新增 `OnboardingTheme`（窗口底色深湾 `#304863`，避免冷启动白闪/旧色闪）。
- `tests/run-policy-tests.sh`：编译并执行 `OnboardingFlowTest`。

### 状态键（`dsh_prefs`，与旧壳 `dsh_setup` 不共用）

`onboarding_schema`（int，1）、`onboarding_done`（boolean）、`onboarding_step`（`init|automation|background|optional|selfcheck|done`）、`onboarding_skipped_segments`（逗号分隔，跳过全部为 `all`）、`onboarding_manual_acks`（逗号分隔，如 `autostart`）、`onboarding_started_at` / `onboarding_updated_at`（epoch ms）、`onboarding_last_version`（App `versionName`，只作诊断）。

- 首启判据 = `!onboarding_done` 且仍是首次安装的版本（`firstInstallTime >= lastUpdateTime`）；覆盖安装/更新会刷新 `lastUpdateTime`，之后不再展示，也不写 `done`；卸载重装或清数据后两者重置，会重新展示。
- 只有点「跳过全部」「先只聊天」「进入聊天/先进入」才写 `done`；返回键、Home、进程被杀都不算完成，下次按 `onboarding_step` 续跑。
- `onboarding_step` 未知或孤立的 `done` 回退到 `init`；`skipped_segments` / `manual_acks` 保留。
- 权限状态不入库：每次 `onResume`、切段、权限回调、点重试都重新实探；root 的 `su -c id` 结果仅在内存里缓存 5 分钟，默认探测只查 `su` 文件是否存在，点「检测 root」后在后台线程跑一次。
- `manual_acks` 只记录「我已手动确认」，自启动/后台管理始终显示「无法自动检测」。

### 实探与修复口径

- 无障碍：`ENABLED_ACCESSIBILITY_SERVICES` 精确匹配 `ComponentName`（完整/短形式）+ `AccessibilityService.isRunning`；已开启未连接时 `onResume` 后短时重试 3×500ms。
- 通知：Android 13+ 运行时权限 → 应用通知总开关 → `dsh_core` 渠道 `IMPORTANCE_NONE`；三种修复入口分别走运行时请求、应用通知设置、渠道设置。
- 通知使用权：`enabled_notification_listeners` 精确匹配组件 + `NotifyStore.isConnected()`；连接态同样短时重试。
- 使用情况访问：`AppOpsManager.checkOpNoThrow(OPSTR_GET_USAGE_STATS, ...)`；`SecurityException` 显示「系统拒绝查询」而不是误判未授权。
- 所有文件访问：API 30+ 先看 `isExternalStorageManager()`；本壳 `targetSdk=28` 在 Android 11+ 走 legacy 存储，设置项可能与实际可写能力不一致，因此 targetSdk<30 时再按 `WRITE_EXTERNAL_STORAGE` 权限 + 真实临时文件写删（后台线程，建后即删）校准；未给存储权限时修复入口为运行时请求，否则跳所有文件访问设置页。
- ColorOS 自启动/后台管理：无公开 API，固定显示「无法自动检测（厂商设置）」，提供应用详情入口和「我已手动确认」（只影响摘要口径，不伪装实探）。
- Shizuku：未安装 / 未运行 / 未授权 / 已授权四态；未运行打开 Shizuku 应用，未授权时注册结果监听 + 轮询 `checkSelfPermission` + 真实 `getBinder`/rish 请求触发弹窗，12 秒未变化转手动授权对话框（打开 Shizuku / 重新检测）。相关调用用反射，避免与编译检查桩和不同 Shizuku 版本的签名耦合。
- 系统页 Intent：统一 `resolveActivity` 前置、`try/catch`，失败回退 `ACTION_APPLICATION_DETAILS_SETTINGS`；再失败提示手动路径并记 `FaultRecorder`，不崩溃。

### 与方案的偏差 / 已知项

- 方案 §2.2 的「先进入（兜底页）」没有做成独立按钮：第 1 段左下「先只聊天」与自检主按钮「先进入」承担同一落点；失败行提供「重试启动」，进入后仍自然落到 `fallback.html`。
- 存储探测在 API 30+ 且 targetSdk<30 时按方案 §5 风险项加了写探针校准，修复入口优先运行时存储权限（而不是直接跳所有文件访问设置页）。
- 引擎「已等待秒数」由引导页第一次观察到非就绪状态时开始计时（`EngineSupervisor` 未暴露内部启动时间戳）。
- 「权限摘要」的“可配置”计数为 11 项（第 2–4 段可实探项），自启动/后台管理不计入，单独按手动确认展示。
- 旧色的 `fallback.html` 与原生 `SettingsActivity` 未迁深湾，按决策不塞进本卡。
- `CtlExtras` 的权限探测/动作未重构复用；设置页的权限计数逻辑维持现状。

### 测试

```sh
sh tests/run-compile-check.sh   # javac 1.8 + android.jar，0 errors
sh tests/run-policy-tests.sh    # 含 OnboardingFlowTest（65 checks）
```

真机待验：首启五段与断点续、ColorOS 上 Shizuku 12 秒兜底与手动授权、root 点按探测不卡 UI、无障碍/通知监听/通知渠道授权返回后的复探、免授权直接进聊天与 `onboarding_done` 写入、reopen 模式退出不改 `done`、设置页重看入口、文件写入探针与 targetSdk 28 实际权限表现。

---

## H12 追加：静态前端种子先于引擎（已装机验证）

- 目标：WebView 首帧后先加载壳内置的官方 Web 前端种子；引擎仍由 `CoreService.ensureRunning` 后台启动，
  前台不等待 READY、不再显示手动「启动内核」。
- 壳侧：`web/H12Seed.java` 读 `assets/h12-seed/seed-manifest.json`，只接管同源 GET 且清单命中的资源；
  根路径 `/` 只在 `request.isForMainFrame()` 时接管。API、WebSocket、登录后的校验和插件仍打到真实引擎。
  `ShellActivity` 在首帧后加载种子页；`onReady` 后注入脚本：先 `verify`，401/403 时用 XHR 请求引擎
  `tokenizedUrl` 换 cookie，再 verify 200 → `h12Link.release()`。端口切换、兜底页和 `ctl reload` 会重载种子页。
  认证脚本显式失败（`H12_SHELL_AUTH_FAILED`），或活动 payload 代的清单 SHA 与种子不一致时，
  本 Activity 不再拦截种子并重载引擎 `tokenizedUrl`；引擎未 READY 则走兜底页。该降级只在本次 Activity 内生效，
  且会丢掉种子页里未发送的草稿。
- 草稿交接：连接前的输入进本地草稿编辑器；连接后交给当前打开会话的输入框，既覆盖 `/api/session/create`
  新建的空白会话，也覆盖 `dsh.sessions.current` 恢复的旧会话（等它的 `openState === 'open'`）。转移成功后才清本地草稿。
  启动阶段侧栏空态会临时显示「正在连接，会话稍后加载」，连上后恢复官方空态或由会话列表替代。
- 种子：`assets/h12-seed/` 88 行、89 个文件、11,409,455 B；manifest 记录 release、payload 清单 SHA 和每行 sha256。
  `tools/h12/build-seed.mjs` 从与 payload 匹配的 DSH 安装确定性生成种子（不启动引擎、不需要浏览器）：
  `DSH_INSTALL_DIR=<.../@deepseek-ai/dsh> node shell-v2/tools/h12/build-seed.mjs --out shell-v2/assets/h12-seed --payload <带 payload-manifest.json 的 zip> --force`
  （或 `--payload-manifest-sha <sha256>`）。
  H12 runtime 源码在同目录（`page.mjs` / `assemble.mjs` / `offline.mjs` / `inventory.mjs`）。
  资源取超集：HTML 引用、两个 plugin batch、`dsh-web-frontend/dist` 下的静态文件和字体、启动包
  `lib/client.*.js` 的额外 chunk。写入先落临时目录；`--force` 只允许替换名为 `h12-seed` 的目录。
  当前种子与 `payload-current.zip` 的版本、commit、payload 清单 SHA、前端静态资源 hash 一致。
- 门禁：`selfbuild/scripts/assert-h12-seed.js --assets shell-v2/assets --payload <带 payload-manifest 的 zip>`
  校验清单自洽、文件无多余、boot release、`payloadManifestSha256`、client-modules commit、`dsh-web-frontend` 静态资源 hash，
  并禁止种子 HTML 带 lab 的 `/api/session/prompt` 与大范围跨域 fetch 测试护栏。
  `selfbuild/scripts/build-shell-v2.sh` 在 payload 清单生成后调用它。
- 观测：`tools/coldstart-report.mjs` 遇到 `h12.page.load` 自动切换到种子页口径：
  进程 → 种子首帧 → 可输入、进程 → 引擎就绪、引擎就绪 → `h12.auth AUTH_OK`，
  并给出「可输入相对引擎就绪」的提前量；`--selftest` 同时覆盖旧路径与种子页路径。
  装好后可用 `tools/h12/verify-trace.mjs` 对最近一次 Activity 启动做通过/失败判定
  （种子页 → 可输入 → 引擎就绪 → 认证放行 → 未降级）。
- 验证：javac + android.jar 编译 0 errors；策略单测通过（含 `H12SeedPolicyTest` 54 项）；确定性种子通过门禁，并在隔离的 engine/browser 流程复跑
  （新会话、恢复旧会话两种草稿交接都过；0 缺失资源、92/92 包、历史正常）。修复后的候选 2.1.42 / code 411 构建通过（包检 56/56）。
- 真机：2.1.42 / code 411 已装机；首启与 force-stop 冷启、首次发送、历史列表、账号/普通外链外跳、连接前草稿保留均通过。
  冷启实测：种子页首帧约 1.3s、约 2.2s 可输入，引擎约 11.4s 就绪后自动认证，无 `h12.fallback`。
- 待办：失败降级（认证失败/回滚）真机造障；`H12Seed` 清单加载/拦截 Android 层测试；种子页内失败提示/手动重试；
  全量 UI 回归入仓。

# dsh-cua-android

官方 Computer Use（`@deepseek-ai/dsh-cua`）的 Android provider。可观察应用并操作已授权应用的前台窗口：主屏 `display:0` 是正常目标，已创建的 DSH 虚拟屏保留为可选目标。

- 形态：overlay Cordis 插件（Host-only ESM，进程内 `NativeChannel`），不写 native helper、不起子进程、不改内核。
- 数据流：`dsh-cua` NativeClient JSONL → `AndroidChannel` → `lib/methods.js` → `127.0.0.1:${APP_BRIDGE_PORT=3081}` 的 `/cua/*`（`X-DSH-Token: ${APP_LOCAL_TOKEN}`）→ 壳 `CuaRoute` → `AccessibilityService` / `PackageManager`。
- 随包默认启用（`ui-cua.config.enabled=true`）；上游按 `cuaEnabled` 挂载 provider，需用户开启无障碍并在 `getApp` 逐应用授权，不额外加“允许主屏”开关。

## 窗口与目标选择

- `getApp` 的 `windowId`：应用当前可操作的前台窗口所在 display——主屏前台为 `display:0`，当前 DSH 虚拟屏前台为其 id；两者都在前台时优先主屏。没有可操作前台窗口（未运行，或进程在跑但不在前台）时 `running=false`、`windowId="display:0"`，上游会自动发 `launchApp` 把应用带到主屏前台。
- `listWindows`：列出目标应用处于前台的每个 display（主屏和/或虚拟屏各一条）。动作必须显式传最近读取到的 `windowId`；本连接按窗口分别保存 `bounds` 与 `snapshotId`，窗口尺寸变化或换窗口后旧快照失效。
- `launchApp`：主屏使用普通 `am start -n`（无明确 launcher 组件时用 `MAIN/LAUNCHER` 以包名解析），不加 `--activity-exclude-from-recents`，不做虚拟屏的浏览器/入口过滤；应用已在主屏后台时也能拉起。启动命令返回后最多轮询 6 秒（每 100ms）确认目标应用真正进入前台，期间锁屏/失去无障碍/被取消都会停止等待。虚拟屏保留既有约束：不启动浏览器或无明确入口应用、不迁移已打开应用、启动后要求应用此前不在任何可见窗口。
- 主屏与虚拟屏的边界：锁屏或无法判断锁屏状态拒绝；`getApp` 逐应用授权（身份=包名+签名）；目标必须仍在该 display 前台、窗口尺寸一致；虚拟屏还必须是当前核心拥有的 DSH 虚拟屏，切换/销毁后旧目标失效。

## 能力与边界

| 能力 | 状态 |
|---|---|
| `getCapabilities` | 返回 `permissions.accessibility/screenRecording` 与 `sessionLocked`；a11y 关时也成功（能力=false，不 500） |
| `listApps` / `findApps` | PackageManager 可启动应用；`isRunning` 用可见无障碍窗口近似 |
| `getApp` | 应用身份 + `authorization`（沿用 `virtual-input-v1`，旧只读授权不升级）+ 可选 PNG 图标（data URL ≤65536 字符）+ 内部 `windowId`/`running` 目标语义 |
| `listWindows` | display 级窗口：`windowId="display:<id>"`，目标应用处于前台的每个 display 一条 |
| `getState`（窗口级） | `/cua/snapshot`：稀疏语义树，元素 id（`e1`…）、`snapshotId/snapshotVersion`、`maxElements`(1..10000)/`maxDepth`(1..100)、`details`；应用级树不支持 |
| `screenshot` | `/cua/screenshot` 返回 base64 PNG + 屏幕边界；**不落 `/sdcard` 长期文件**；只截前台应用所在 display |
| `click` / `drag` / `scroll` | 单击、按住或滑动，最长 5 秒。正滚动量显示上方或左方内容。坐标经内核转换，适配层只取整及校验 |
| `typeText` / `paste` | 在聚焦、可编辑的非密码控件中按选区插入纯文本；不使用全局输入或剪贴板，不支持 HTML |
| `pressKey` | Back、Enter、Backspace、Tab、四个 Arrow 方向键；不支持桌面快捷键和修饰键 |
| `invoke` / 元素 `click` / `setValue` | 使用最新快照重新定位并比对树；执行单击或用字符串替换非密码控件的值 |
| `launchApp` | 经内核授权后启动未运行/后台的应用到主屏并等待前台确认；主屏允许浏览器与普通入口；不提供 `activate` / `show` |
| 系统权限页（`permissionStatus`/`requestPermission`/`openPermissionSettings`） | 回 `UNSUPPORTED_PLATFORM`（内核 `systemPermissions` schema 只有 darwin/windows）；应用授权仍由 `getApp` 的审批卡处理 |
| `systemInput` | 不声明；`useSystemInput` 不可用（Android 无系统键鼠层） |

能力表固定为：

```js
{
  platform: 'android',
  methods: ['getCapabilities', 'listApps', 'findApps', 'getApp', 'listWindows', 'getState', 'screenshot',
    'launchApp', 'click', 'drag', 'scroll', 'typeText', 'paste', 'pressKey', 'invoke', 'setValue'],
  appLevelAccessibility: false,
  keyboard: ['window'],
  browser: false,
  coordinateSpace: 'screenshot-pixels',
}
```

## 文件

```
plugins/dsh-cua-android/
├─ package.json       # name=dsh-cua-android；兼容范围含 0.4.0-rc.1
├─ lib/
│  ├─ index.js        # name/inject/Config=CuaConfig；apply 调 installCua(ctx, config, backend)
│  ├─ channel.js      # AndroidChannel：PassThrough JSONL、cancel/dispatch 帧、close/waitForClose、白名单拒绝
│  ├─ bridge.js       # 127.0.0.1:APP_BRIDGE_PORT + X-DSH-Token；错误码映射
│  ├─ methods.js      # 每个通道独立绑定应用、授权身份、launchWindowId 与按 windowId 的观察/快照
│  ├─ actions.js      # 上游输入 → 主屏/虚拟屏窗口动作，拒绝越界或不支持的桌面行为
│  └─ guidance.js     # CAPABILITIES + 官方 guidance 的 Android 注记
├─ verify.mjs         # 离线 mock HTTP 桥自测（不启引擎/不碰设备）
└─ README.md
```

## 壳侧 `/cua/*`（3081，需 `X-DSH-Token`；3181 别名不扩）

源码：`shell-v2/src/com/deepseek/harness/platform/CuaRoute.java`、`CuaApps.java`、`CuaParams.java`、`CuaInputPolicy.java`、`CuaTreeBuilder.java`、`CuaSnapshotStore.java`、`CuaIdentity.java`；在 `PlatformHost.registrations` 注册，`/status` 的 routes 列表加了 `/cua`。

| 路由 | 方法 | 入参 | 成功响应要点 |
|---|---|---|---|
| `/cua/status` | GET | — | `{ok, platform:"android", apiLevel, accessibility, screenRecording, sessionLocked, screen:{width,height}, displays:[{id,name,width,height}], activePackage}`；a11y 关时 `accessibility:false`，不报错 |
| `/cua/apps` | GET | `q`/`query`（可选；空串=全部，纯空白拒绝） | `{ok, query, count, apps:[{id, package, name, displayName, bundleId, identity:null, isRunning}]}` |
| `/cua/app/get` | GET | `selector`（精确包名/`pkg:` 前缀/label；重名 label 拒绝）、`icon=1` 可选 | `{ok, appHandle:"pkg:<pkg>", package, name, bundleId, running, windowId, virtualWindowId?, authorization:{id,name,attributes:{"android.package":[pkg]}}, applicationIcon?}`；`running` 仅表示有可操作前台窗口 |
| `/cua/action` | POST JSON，不接受 query | `actionId`、`issuedAt`、`package`、`authorizationId`、`windowId`（`display:0` 或当前虚拟屏）、`action`、尺寸和动作参数；撤销只发 `action:cancel` 和 `actionId` | `{ok, package, windowId, dispatched, running?}`；撤销只确认收到请求 |
| `/cua/windows` | GET | `package`（必填）、`display`（可选） | `{ok, package, appName, count, windows:[{windowId:"display:<id>", appName, title, bounds:{x,y,width,height}, isOnScreen, onCurrentSpace:null, displayId}]}`；a11y 关 → `ACCESSIBILITY_UNAVAILABLE` |
| `/cua/snapshot` | GET/POST JSON | `package`、`windowId`（可选，缺省取前台 display）、`display`、`maxElements`(默认 2000，1..10000)、`maxDepth`(默认 25，1..100)、`details`、`snapshotId`（用于过期校验） | `{ok, snapshotId, snapshotVersion, snapshotExpiresInMs, windowId, displayId, package, title, tree, elementCount, truncated, maxElements, maxDepth, details, focusedWindowId, windows, hasUnreadableElements}` |
| `/cua/screenshot` | GET | `package`、`windowId`（必填） | `{ok, mimeType:"image/png", data(base64), pixelWidth, pixelHeight, windowId, displayId, package, bounds, coordinateSpace:"window-pixels", bytes}` |

树行格式（每节点一行，按深度两空格缩进）：

```
[e1] FrameLayout @0,0 1080x2400
  [e2] Button text="设置" clickable @48,120 300x70
  [e3] Switch text="WLAN" checkable checked clickable @700,300 280x80
```

`details=true` 追加 `{class="…" pkg="…" id="…" actions=[click,longClick] enabled=true focused=false}`。文本超过 500 字符截断并加 `…`。只保留含文本/描述/可点击/可编辑/可滚动/可勾选的节点；`includeMenus`/`showDiff` 接受但忽略（返回完整树）。

### 错误码（壳 → 插件 → native error 帧）

| 场景 | code |
|---|---|
| a11y 服务未开启（windows/snapshot/screenshot/action） | `ACCESSIBILITY_UNAVAILABLE`（带系统设置路径提示） |
| snapshot 带旧 `snapshotId`（被新读取替换/超 TTL 30s/未知/属于别的窗口/窗口尺寸变化） | `STALE_SNAPSHOT`（原因写明） |
| 目标应用不在目标 display 前台或前台窗口不唯一 | `APP_NOT_FOREGROUND` |
| 窗口/显示不存在、已关闭、尺寸变化或应用身份/授权变化 | `WINDOW_CHANGED` |
| selector 找不到 | `APP_NOT_FOUND` |
| 参数非法/越界、窗口编号非法 | `INVALID_ARGUMENT` |
| 截图失败（安全页面/超时/API<30） | `SCREENSHOT_FAILED` / `UNSUPPORTED_OPERATION` |
| 桥不可达/超时/401/非 JSON | 插件侧 `BRIDGE_UNAVAILABLE` / `BRIDGE_TIMEOUT` / `BRIDGE_UNAUTHORIZED` / `BRIDGE_PROTOCOL` |
| 缺 `APP_LOCAL_TOKEN`/端口 | `BRIDGE_CONFIG_MISSING` |
| cancel 帧或启动确认被取消 | `NATIVE_CANCELLED`（连接保持） |
| 未开放方法 | `activate` 等 → `UNSUPPORTED_OPERATION`；权限类原生专属 → `UNSUPPORTED_PLATFORM` |
| 虚拟屏启动时已可见/已打开 | `APP_ALREADY_VISIBLE`、`UNSUPPORTED_OPERATION`（仅虚拟屏） |
| 另一操作正在执行、锁屏或无法判断锁屏状态 | `NATIVE_BUSY`、`SESSION_LOCKED` |

## 启用与前置条件

`build-overlay` 默认启用（`ui-cua.enabled=true`）并挂载 `cua-android`（`agentPreset: false`，注册全局 raw `cua` 工具）：

- `cua-macos` / `cua-windows` / `app-cast` / `frame-forwarding` / `cua-animations` 在 Android 上显式 `disabled: true`。
- `selfbuild/build-overlay/dshhome/profiles/web/PROFILE-KERNEL-LINKS.txt` 含 `dsh-cua`，换代时把 profile 的 `@deepseek-ai/dsh-cua` 链到当前 gen 内核。
- 插件目录同步到 `selfbuild/build-overlay/dshhome/profiles/web/node_modules/dsh-cua-android/`。

前置条件：

1. 用户在 **系统设置 → 无障碍 → DeepSeek Harness 屏幕助手** 开启无障碍服务（插件不会代开）。
2. 壳版本带 `/cua/*` 路由；`/cua/apps` 依赖清单 `<queries>` MAIN/LAUNCHER 声明，需要走含 aapt2 的 L2 构建才会进 APK 的 manifest。
3. 换代后 `profiles/web/node_modules/@deepseek-ai/dsh-cua` 软链存在；若只在现有 profile 手工拷插件，需自行建链或触发一次换代。
4. 动作（触摸/按键/启动）依赖已授权的 Shizuku 或 root；截图需要 Android 11+；锁屏或无法判断锁屏状态时拒绝。
5. 不再要求先创建虚拟屏；虚拟屏只作为可选目标。切换目标/显示后重新 `listWindows`，不要复用旧窗口句柄或坐标。

先经 `getApp` 完成逐应用授权。未运行或只在后台运行的应用由壳回 `running=false`，内核自动发 `launchApp`，主屏启动并确认到前台后才返回成功。读取 `listWindows` 或 `getState` 后，显式传入对应 `windowId`（主屏 `display:0` 或虚拟屏 id）。归一化坐标由内核按窗口尺寸转换，绝对像素需最新窗口截图。元素动作还要求本连接最新的 `snapshotId` 和 `elementId`。操作后重新读状态，`dispatched: true` 不代表应用业务成功。

## 回滚

1. profile patch 把 `ui-cua.config.enabled` 改回 `false`（或删掉 CUA 段），重启引擎；工具消失，插件目录可保留。
2. 壳 `/cua/*` 是只加不改：不注册也能跑，旧 `/status`、`/dump`、`/screenshot`、`/open` 不受影响。
3. 应用授权记录在 `$DSH_HOME/storages/cua_permissions_<profile目录sha256>.json`；如需清空，备份后删除（不要动其他会话文件）。

## 离线自测

```sh
node plugins/dsh-cua-android/verify.mjs
```

覆盖观察和动作映射、主屏 `display:0` 与虚拟屏目标、getApp 四情形（主屏前台/虚拟屏前台/未运行/已运行在后台）、窗口切换、身份变化、过期快照、参数边界、分帧、HTTP 错误与取消；只连假 HTTP 桥，不启引擎、不碰设备、不改运行 profile。

壳侧：

```sh
sh shell-v2/tests/run-compile-check.sh
sh shell-v2/tests/run-platform-tests.sh      # 含 CuaPolicyTest / CuaInputPolicyTest
```

## 未做 / 风险

- 应用同意审批由内核执行。桥用本地令牌认证调用方、复核包名与签名计算出的身份；身份摘要不是独立的授权凭据。禁用工具不会移除壳的本地路由。
- 取消会尝试拦截尚未提交的动作，已交付 Android 的手势或启动无法撤回。超时、取消或应答异常后先检查状态，不自动重放。窗口检查与系统执行不是原子操作，系统及应用自身可能重定向启动，需在隔离测试机验证。
- 仅支持标准可编辑控件；WebView 或自绘控件可能拒绝输入。无选区的非空内容不覆盖。操作主屏会直接影响用户正在使用的手机；入口是 `getApp` 的逐应用授权与锁屏/前台一致性检查。
- `getApp` 不返回 `executablePath`/`iconPath`，也不支持 `applicationIcons` 批量取图标（审批卡与 getApp 直接带 `applicationIcon`）。
- PM 可见性：未加 `<queries>` 前 Android 11+ 可能只看到极少应用；`shell-v2/AndroidManifest.xml` 已声明 MAIN/LAUNCHER 查询，出包必须让 manifest 进 APK（L2 构建 + aapt2）。
- 截图会进入 dsh-cua 的 attachments store 与会话历史；`/cua/screenshot` 本身不写共享存储，但模型可见的图片仍在会话日志里。
- 前台限制：每个 display 只控制前台应用；a11y 窗口判断依赖 `flagRetrieveInteractiveWindows`（已在 `accessibility_config.xml`），分屏/小窗/画中画不承诺，`isRunning` 只是可见窗口近似；主屏/虚拟屏同时前台时 getApp 优先主屏，动作以调用方传入且已观察的 windowId 为准。
- 内核 `dsh-cua` 的 `systemPermissions` 闭集导致权限页“系统权限”区降级；应用授权/偏好正常。若要第一方 Android 权限页需另打内核小补丁。

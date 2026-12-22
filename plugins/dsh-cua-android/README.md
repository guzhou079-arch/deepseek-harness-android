# dsh-cua-android

官方 Computer Use（`@deepseek-ai/dsh-cua`）的 Android provider —— **P0 只读观察**。

- 形态：overlay Cordis 插件（Host-only ESM，进程内 `NativeChannel`），不写 native helper、不起子进程、不改内核。
- 数据流：`dsh-cua` NativeClient JSONL → `AndroidChannel` → `lib/methods.js` → `127.0.0.1:${APP_BRIDGE_PORT=3081}` 的 `/cua/*`（`X-DSH-Token: ${APP_LOCAL_TOKEN}`）→ 壳 `CuaRoute` → `AccessibilityService` / `PackageManager`。
- 默认 **dark**：随包安装但 `ui-cua.config.enabled=false`，不会有 `cua`/`cua_run_code` 工具暴露，也不会加载本插件。

## P0 能力与边界

| 能力 | 状态 |
|---|---|
| `getCapabilities` | 返回 `permissions.accessibility/screenRecording` 与 `sessionLocked`；a11y 关时也成功（能力=false，不 500） |
| `listApps` / `findApps` | PackageManager 可启动应用；`isRunning` 用可见无障碍窗口近似 |
| `getApp` | 应用身份 + `authorization`（`sha256("android:"+pkg+":"+signerSha256)`） + 可选 PNG 图标（data URL ≤65536 字符） |
| `listWindows` | display 级窗口：`windowId="display:<id>"`，仅目标应用处于前台的 display |
| `getState`（窗口级） | `/cua/snapshot`：稀疏语义树，元素 id（`e1`…）、`snapshotId/snapshotVersion`、`maxElements`(1..10000)/`maxDepth`(1..100)、`details`；应用级树不支持 |
| `screenshot` | `/cua/screenshot` 返回 base64 PNG + 屏幕边界；**不落 `/sdcard` 长期文件**；只截前台应用所在 display |
| 输入（click/type/scroll/pressKey/paste/drag/…） | **不提供**；通道白名单拒绝，不杀连接 |
| `launchApp` / `activate` / `show` | **不提供**（P1） |
| 系统权限页（`permissionStatus`/`requestPermission`/`openPermissionSettings`） | 回 `UNSUPPORTED_PLATFORM`（内核 `systemPermissions` schema 只有 darwin/windows）；应用授权仍由 `getApp` 的审批卡处理 |
| `systemInput` | 不声明；`useSystemInput` 不可用（Android 无系统键鼠层） |

能力表固定为：

```js
{
  platform: 'android',
  methods: ['getCapabilities', 'listApps', 'findApps', 'getApp', 'listWindows', 'getState', 'screenshot'],
  appLevelAccessibility: false,
  keyboard: ['window'],
  browser: false,
  coordinateSpace: 'screenshot-pixels',
}
```

## 文件

```
plugins/dsh-cua-android/
├─ package.json       # name=dsh-cua-android；engines.dsh >=0.3.0-rc.2 <0.4.0
├─ lib/
│  ├─ index.js        # name/inject/Config=CuaConfig；apply 调 installCua(ctx, config, backend)
│  ├─ channel.js      # AndroidChannel：PassThrough JSONL、cancel/dispatch 帧、close/waitForClose、白名单拒绝
│  ├─ bridge.js       # 127.0.0.1:APP_BRIDGE_PORT + X-DSH-Token；错误码映射
│  ├─ methods.js      # P0 七个方法 → /cua/* 的映射与字段校验
│  └─ guidance.js     # CAPABILITIES + 官方 guidance 的 Android 注记
├─ verify.mjs         # 离线 mock HTTP 桥自测（不启引擎/不碰设备）
└─ README.md
```

## 壳侧 `/cua/*`（3081，需 `X-DSH-Token`；3181 别名不扩）

源码：`shell-v2/src/com/deepseek/harness/platform/CuaRoute.java`、`CuaApps.java`、`CuaParams.java`、`CuaTreeBuilder.java`、`CuaSnapshotStore.java`、`CuaIdentity.java`；在 `PlatformHost.registrations` 注册，`/status` 的 routes 列表加了 `/cua`。

| 路由 | 方法 | 入参 | 成功响应要点 |
|---|---|---|---|
| `/cua/status` | GET | — | `{ok, platform:"android", apiLevel, accessibility, screenRecording, sessionLocked, screen:{width,height}, displays:[{id,name,width,height}], activePackage}`；a11y 关时 `accessibility:false`，不报错 |
| `/cua/apps` | GET | `q`/`query`（可选；空串=全部，纯空白拒绝） | `{ok, query, count, apps:[{id, package, name, displayName, bundleId, identity:null, isRunning}]}` |
| `/cua/app/get` | GET | `selector`（精确包名/`pkg:` 前缀/label；重名 label 拒绝）、`icon=1` 可选 | `{ok, appHandle:"pkg:<pkg>", package, name, bundleId, running, authorization:{id,name,attributes:{"android.package":[pkg]}}, applicationIcon?}` |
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
| a11y 服务未开启（windows/snapshot/screenshot） | `ACCESSIBILITY_UNAVAILABLE`（带系统设置路径提示） |
| snapshot 带旧 `snapshotId`（被新读取替换/超 TTL 30s/未知/属于别的窗口） | `STALE_SNAPSHOT`（原因写明） |
| 目标应用不在目标 display 前台 | `APP_NOT_FOREGROUND` |
| 窗口/显示不存在或已变化 | `WINDOW_CHANGED` |
| selector 找不到 | `APP_NOT_FOUND` |
| 参数非法/越界 | `INVALID_ARGUMENT` |
| 截图失败（安全页面/超时/API<30） | `SCREENSHOT_FAILED` / `UNSUPPORTED_OPERATION` |
| 桥不可达/超时/401/非 JSON | 插件侧 `BRIDGE_UNAVAILABLE` / `BRIDGE_TIMEOUT` / `BRIDGE_UNAUTHORIZED` / `BRIDGE_PROTOCOL` |
| 缺 `APP_LOCAL_TOKEN`/端口 | `BRIDGE_CONFIG_MISSING` |
| cancel 帧 | `NATIVE_CANCELLED`（连接保持） |
| 未开放方法 | `click` 等 → `UNSUPPORTED_OPERATION`；权限类原生专属 → `UNSUPPORTED_PLATFORM` |

## 启用（dark → 临时验证）

`build-overlay` 里已经是 **dark**：

- `selfbuild/build-overlay/dshhome/cordis.patch.yml` 末尾追加：
  - `ui-cua`: `disabled: false`，`config: { enabled: false, blockSystemInput: true, blockPreview: true, blockAnimations: true }`
  - `cua-runtime` 组 insert `cua-android`（`name: dsh-cua-android`、`inject: [cuaEnabled]`、`config: { agentPreset: false }`）
  - `cua-macos` / `cua-windows` / `app-cast` / `frame-forwarding` / `cua-animations` 显式 `disabled: true`
- `selfbuild/build-overlay/dshhome/profiles/web/PROFILE-KERNEL-LINKS.txt` 加了 `dsh-cua` 一行（换代时 `ProfileLinkRepair` 在 profile `node_modules/@deepseek-ai/` 建链到当前 gen 内核的 `dsh-cua`）。
- 插件目录已同步到 `selfbuild/build-overlay/dshhome/profiles/web/node_modules/dsh-cua-android/`（实目录，非软链）。

临时打开验证（只改 profile 的 `cordis.patch.yml`，不要改本插件源码里的默认值）：

```yaml
- id: ui-cua
  config:
    enabled: true          # 改成 true 才会挂 cua-runtime 下的 provider
    blockSystemInput: true
    blockPreview: true
    blockAnimations: true
```

然后重启引擎。`agentPreset: false` 下会注册全局 raw `cua` 工具；`offerSkill` 默认 false。模型无图片输入时 `window.getScreenshot()` 会报 `MODEL_DOES_NOT_SUPPORT_IMAGES`，可在 `cua-android` 行加 `screenshotTarget: { longEdge: 1568, maxBytes: 400000 }`（按默认模型路由实际能力决定）。

前置条件：

1. 用户在 **系统设置 → 无障碍 → DeepSeek Harness 屏幕助手** 开启无障碍服务（插件不会代开）。
2. 壳版本带 `/cua/*` 路由（本改动需随 shell-v2 出包；`/cua/apps` 依赖清单 `<queries>` MAIN/LAUNCHER 声明，需要走含 aapt2 的 L2 构建才会进 APK 的 manifest；旧骨架链不会更新 manifest）。
3. 换代后 `profiles/web/node_modules/@deepseek-ai/dsh-cua` 软链存在；若只在现有 profile 手工拷插件，需自行建链或触发一次换代。
4. `ui-cua` 未改配置时 `enabled:false`，插件不会被加载。

## 回滚

1. profile patch 把 `ui-cua.config.enabled` 改回 `false`（或删掉 CUA 段），重启引擎；工具消失，插件目录可保留。
2. 壳 `/cua/*` 是只加不改：不注册也能跑，旧 `/status`、`/dump`、`/screenshot`、`/open` 不受影响。
3. 应用授权记录在 `$DSH_HOME/storages/cua_permissions_<profile目录sha256>.json`；如需清空，备份后删除（不要动其他会话文件）。

## 离线自测

```sh
node plugins/dsh-cua-android/verify.mjs
```

覆盖：分帧、getCapabilities、listApps/findApps/getApp、listWindows/getState/screenshot 映射、空白 query、匹配过多、壳业务错误、401、非 JSON、桥不可达、超时、cancel 帧、dispatch 帧忽略、未开放方法拒绝且连接存活、close/waitForClose、capabilities 与 guidance 文本、package.json 静态契约。用假 HTTP 桥，不启引擎、不碰设备、不改运行 profile。

壳侧：

```sh
sh shell-v2/tests/run-compile-check.sh
sh shell-v2/tests/run-platform-tests.sh      # 含 CuaPolicyTest
```

## 未做 / 风险

- **未做**：P1 输入与 launch/activate（`/cua/element|tap|scroll|key|app/launch...`）、P2 `cua_run_code`/权限页、P3 虚拟屏后台观察。`/cua/snapshot` 的快照目前只用于 `STALE_SNAPSHOT` 校验，元素 id 供 P1 复用；P0 没有 `/cua/element`。
- `getApp` 对未运行应用返回 `running:false`，dsh-cua 会在审批通过后自动调 `launchApp` → 本 P0 回 `UNSUPPORTED_OPERATION`；guidance 已要求先让用户手动打开应用。P1 再接 launch 与前台保护门。
- `getApp` 不返回 `executablePath`/`iconPath`，也不支持 `applicationIcons` 批量取图标（审批卡与 getApp 直接带 `applicationIcon`）。
- PM 可见性：未加 `<queries>` 前 Android 11+ 可能只看到极少应用；本改动已在 `shell-v2/AndroidManifest.xml` 声明 MAIN/LAUNCHER 查询，但出包必须让 manifest 进 APK（L2 `build-shell-v2.sh` + aapt2），旧的“复用骨架”链不会更新 manifest。真机验证时要先确认 `/cua/apps` 是否列全。
- 截图会进入 dsh-cua 的 attachments store 与会话历史；`/cua/screenshot` 本身不写共享存储，但模型可见的图片仍在会话日志里，隐私边界与桌面 CUA 相同。
- 前台限制：物理屏只能观察前台应用；a11y 窗口判断依赖 `flagRetrieveInteractiveWindows`（已在 `accessibility_config.xml`），分屏/小窗/画中画不承诺，`isRunning` 只是可见窗口近似。
- 内核 `dsh-cua` 0.3.0-rc.2 的 `systemPermissions` 闭集导致权限页“系统权限”区降级（查询失败 + Unknown 占位，不卡加载）；应用授权/偏好正常。P2 若要第一方 Android 权限页需另打内核小补丁。

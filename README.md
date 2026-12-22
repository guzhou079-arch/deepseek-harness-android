# DeepSeek Harness · 安卓版

<img src="docs/assets/readme/banner.svg" width="100%" alt="DeepSeek Harness · 安卓移植增强版">

<div align="center">

**中文** ｜ [English](README.en.md)

[![下载最新 APK](https://img.shields.io/badge/%E2%AC%87_%E4%B8%8B%E8%BD%BD%E6%9C%80%E6%96%B0_APK-2ea44f?style=for-the-badge)](https://github.com/guzhou079-arch/deepseek-harness-android/releases/latest)
[![安装与要求](https://img.shields.io/badge/%E5%AE%89%E8%A3%85%E4%B8%8E%E8%A6%81%E6%B1%82-3_%E6%AD%A5%E8%A3%85%E5%A5%BD-0b6bcb?style=for-the-badge)](docs/安装与要求.md)
[![常见问题](https://img.shields.io/badge/%E5%B8%B8%E8%A7%81%E9%97%AE%E9%A2%98-FAQ-6e40c9?style=for-the-badge)](docs/常见问题.md)
![QQ 群](https://img.shields.io/badge/QQ%E7%BE%A4-1050918023-12b7f5?style=for-the-badge)

![Platform](https://img.shields.io/badge/%E5%B9%B3%E5%8F%B0-Android%208.0%2B-brightgreen)
[![Release](https://img.shields.io/github/v/release/guzhou079-arch/deepseek-harness-android?label=latest%20release)](https://github.com/guzhou079-arch/deepseek-harness-android/releases/latest)
[![Stars](https://img.shields.io/github/stars/guzhou079-arch/deepseek-harness-android?style=flat&label=stars)](https://github.com/guzhou079-arch/deepseek-harness-android/stargazers)
[![Last commit](https://img.shields.io/github/last-commit/guzhou079-arch/deepseek-harness-android)](https://github.com/guzhou079-arch/deepseek-harness-android/commits/main)

</div>

**DeepSeek Harness 装进安卓：一个 APK，不用 Termux、不用 root、不用电脑。**

装完填个 API Key 就能聊：能读屏、点按、输入、在虚拟屏里操作别的 App，能跑定时任务，27 款技能随包。
**最不一样的一点：它能在手机上给自己出包** —— 改完代码直接在手机里 `javac → d8 → 重打包 → 签名 → 发版`，全程不碰电脑。

## 装起来到底省了什么

| | 自己动手装 | 这个 APK |
|---|---|---|
| 准备环境 | 装 Termux、装 Node、拉仓库、改配置 | 下载 APK，安装 |
| 首次配置 | 对着一堆命令和文档 | 填一个 API Key |
| 技能 | 一个个单独装 | 27 款随包 |
| AI 干活时你的屏 | 被占着，没法干别的 | 虚拟屏里跑，主屏照常用 |
| 出包 / 发版 | 得回电脑 | 手机自己构建、签名、发版 |

## 装完能干什么

| 亮点 | 说明 |
|---|---|
| 📱 **手机自动化** | 无障碍读屏 / 点击 / 输入、虚拟屏、通知读取、定时任务；AI 在虚拟屏里干活，你的主屏照常用 |
| 🐳 **悬浮球 / 桌宠** | 单击即"说话"：台词、账户余额、今日已用、上一轮消耗、峰谷提醒 |
| ☁️ **流体云回复卡** | AI 写作时顶部浮出胶囊，点开成可上下翻的卡片 |
| 🎛️ **内置控制台** | 引擎管理、救援模式、权限总览、插件开关、时光机备份 |
| 🧩 **27 款技能随包** | 占卜排盘 · 免屏操控 · 架构图 · 演示稿 · 短视频分镜 · 记忆中枢 · Office 批处理 · Word/公文 · Excel 多表 · 会议纪要 · 邮件公函 · 本地 RAG · 全站备份 · 跨厂商会审 · 网页抓取 · 代码工程 · 数据洞察 · 深度调研 · 敏捷排期 · 生活中枢 · 语音交互 |
| 🔧 **手机上自己出包** | `javac → d8 → 重打包 → 签名 → 发版`，构建环境按需下载（约 193MB） |

> 在上游安卓壳骨架之上，本版本带 25 条安卓适配补丁（系统能力 / 引擎适配 / 安全加固 / 界面 / 登录）与自研插件，来源与许可见文末。
>
> **English** — DeepSeek Harness as an installable Android APK: no Termux, no root, no PC. Screen reading, taps, typing, virtual display and scheduled tasks all run inside the app; 27 skills are bundled; and the app **builds, signs and releases its own APK on the phone**.

### 三步装好

1. 打开 **[Releases](https://github.com/guzhou079-arch/deepseek-harness-android/releases/latest)**，下载最新的 `DeepSeekHarness-vX.Y-dist.apk`（约 116 MB，Android 8.0 及以上）；
2. 安装后按首次引导给权限（无障碍、通知、悬浮窗等，可随时在系统设置里收回）；
3. 在设置页填入自己的模型 API Key 就能开聊 —— 不用装 Termux、不用 root、不用连电脑。

> 🌐 **国内直连 GitHub 打不开？** 每个 Release 说明的**第一条**就是**加速直链**
> （`ghproxy` 等镜像前缀 + 官方直链，哪个通用哪个）；也可以自己给官方直链加前缀：
> `https://ghproxy.net/` 、 `https://ghfast.top/` 、 `https://gh-proxy.com/`。

每个 Release 的说明里带该 APK 的 **SHA-256**，装前可以核对。

> ⭐ 如果它帮你省了时间，给个 Star 是最好的反馈 —— 也让我知道继续维护值不值得。
> 装不上 / 怎么用 / 升级出问题 → [Discussions](https://github.com/guzhou079-arch/deepseek-harness-android/discussions)；Bug 与建议 → [Issue](https://github.com/guzhou079-arch/deepseek-harness-android/issues)。
> 没 GitHub 账号或者想直接问 → **QQ 群 `1050918023`**（App 内「设置 → 控制台 → QQ 交流群」点「加入」直接拉起群名片，不用手打群号）。

**文档**：[安装与系统要求](docs/安装与要求.md) · [权限与隐私](docs/权限与隐私.md) · [常见问题](docs/常见问题.md) · [升级与救援](docs/升级与救援.md) · [自建环境与出包](docs/自建环境与出包.md)

**相关**：[提问与交流（Discussions）](https://github.com/guzhou079-arch/deepseek-harness-android/discussions) · **QQ 群 `1050918023`**

**配套插件**：[dsh-plugin-android-vscreen](https://github.com/guzhou079-arch/dsh-plugin-android-vscreen) —— 让 AI 在**虚拟显示器**上操作别的 App（读屏、点击、滑动、截图），你自己的主屏照常用，互不打扰。同样的能力在这个 APK 里已经内置；电脑上的 DSH 想用同一套工具，可以单独装这个插件（走 adb）：

```sh
dsh plugin --profile web add https://github.com/guzhou079-arch/dsh-plugin-android-vscreen/releases/download/v0.1.0/dsh-plugin-android-vscreen-0.1.0.tgz
```

> ## ⚠️ 更新前必读 —— 只从本仓库 Releases 更新
>
> 本 App 用**本项目自己的钥匙**签名。安装**其它来源**的同名 App（官方原版 / 上游作者的包 /
> 别人转发的 APK）会因签名冲突**无法覆盖安装**；此时若选择「卸载重装」，
> **App 私有数据会全部清空**（会话历史、运行环境、配置；没做过备份的话通常找不回来）。
>
> 遇到 `INSTALL_FAILED_UPDATE_INCOMPATIBLE` 报错时：**不要卸载** —— 这个报错正是在保护你的数据。
> 升级前先备份：App 内「控制台 → 救援 → 导出全部数据」（开发者也可用 `selfbuild/scripts/backup-dshhome.sh`）。
>
> **完整说明与救援步骤 → [docs/升级与救援.md](docs/升级与救援.md)**

---

本发布包是 **DeepSeek Harness 的安卓移植与增强版**，由个人制作。
以下如实说明各部分来源。

## 一、我做了什么（相对上游的改动）

上游 `woaiys3/deepseek-harness-android-app` 提供的是**安卓壳骨架**（WebView + Service 结构、
payload 打包、权限引导）。在这个底子之上，本版本包含大量适配与增强：

### 1. 安卓适配补丁（25 条）

| 类别 | 内容 |
|---|---|
| 系统能力 | NFC 读卡 · 无障碍读屏/点击/截图 · 虚拟屏 · 通知读取 · 特权通道（Shizuku）|
| 引擎适配 | `bash-local` sandboxMode · `flock` 安卓回退 · `session-persistence` 硬链接绕行 |
| 安全加固 | 静态资源门禁 · 客户端路由鉴权 · update-check 门禁 · 局域网绑定显式开关 |
| 界面 | 账户 UI 解锁 · 自定义背景图 · 移动端布局改造 · 应用更新日志 |
| 登录 | 授权链接改由系统浏览器打开 · 登录完成后自动回到 App |

### 2. 可以在手机上自己出包

整条链路（proot + Alpine + OpenJDK 17 → javac → d8 → 重打包 → 签名）都跑在手机里，
不需要电脑。构建环境不进 APK，在「控制台 → 自建环境」里**按需下载**（约 193MB）。
怎么用、踩过哪些坑：[`docs/自建环境与出包.md`](docs/自建环境与出包.md)。

### 3. 自研插件与补丁

- `whale-shota` —— 皮肤 / 桌宠扩展
- `dsh-android-ui` —— 安卓界面适配
- 背景图补丁、账户 UI 补丁

### 4. 开发者共存版（.dev）

想自己改、自己出包又不想拿发行签名钥匙，可以出共存版（构建链说明见 [`docs/自建环境与出包.md`](docs/自建环境与出包.md)，完整流程在 [`AGENTS.md`](AGENTS.md)）：

```sh
sh selfbuild/scripts/build-shell-v2.sh --variant dev --payload payload.zip
```

包名是 `com.deepseek.harness.dev`，应用名带 `Dev`，可以和官方版并排装、互不覆盖；
默认引擎端口 3086（官方 3080）；不提供官方更新检查。
签名默认走 `files/keys/pkcs12.keystore`（自建钥匙），也可以换成自己的 key；
**不要用 `dist.keystore` 签 dev 版**，那会把发行签名带进一个能覆盖安装官方版的包。

数据迁移：`/sdcard/DeepSeekHarness` 是共享存储，两边直接读；
会话、配置、插件这类应用私有数据，先在官方版里用 `dsh-backup` 技能 `create` 一份，
装好 dev 版后再在新包里 `restore`。新包是一个新 App，无障碍、通知、存储、Shizuku 这些权限要重新授权。

两版可以同时装在手机上，但**同时后台运行**时虚拟屏的固定端口 8998/8999 和共享的 `/sdcard/DeepSeekHarness` 写目录会互相占用/干扰；要用虚拟屏或不想互相干扰，先把另一版停掉。日常聊天走各自的引擎口，互不影响。

## 二、来源与许可

### 1. 安卓壳骨架 — MIT

| 项 | 内容 |
|---|---|
| 项目 | **deepseek-harness-android-app** |
| 作者 | [woaiys3](https://github.com/woaiys3) |
| 仓库 | <https://github.com/woaiys3/deepseek-harness-android-app> |
| 许可证 | **MIT License**，Copyright (c) 2026 woaiys3 |

MIT 许可允许修改、分发与再发布，**要求保留版权声明与许可证文本**。

### 2. DSH 引擎内核 — 归 DeepSeek 所有

| 项 | 内容 |
|---|---|
| 项目 | **@deepseek-ai/dsh**（DeepSeek Harness）|
| 仓库 | <https://github.com/deepseek-ai/deepseek-harness> |
| 许可证 | **MIT License**（版权归 DeepSeek，许可证全文随包） |
| 说明 | 本包内含其构建产物；版权与许可归原作者，本项目不对其主张任何权利 |

### 3. 虚拟屏（vscreen）— LGPL-3.0

| 项 | 内容 |
|---|---|
| 项目 | **Operit** — Android AI Agent |
| 作者 | [AAswordman](https://github.com/AAswordman) |
| 仓库 | <https://github.com/AAswordman/Operit> |
| 许可证 | **GNU Lesser General Public License v3.0（LGPL-3.0）** |

虚拟屏功能的实现移植/对齐自 Operit 的 shower 模块。相关源文件**已带原始许可声明**，
许可证全文见 `licenses/lgpl-3.0.txt`（LGPL-3.0 以 GPL-3.0 为基础，故同时提供 `licenses/gpl-3.0.txt`）。

---

## 三、免责

- 使用本包产生的任何后果由使用者自行承担
- 如对合规性有疑问、或发现归属遗漏，欢迎提 Issue 讨论
- 本包不修改、不绕过任何付费机制

---

## 四、许可全文位置

```
LICENSE                     MIT（本项目）
licenses/lgpl-3.0.txt       LGPL-3.0（虚拟屏部分）
licenses/gpl-3.0.txt        GPL-3.0（LGPL-3.0 的基础）
THIRD_PARTY_NOTICES.md      第三方组件逐项声明
```

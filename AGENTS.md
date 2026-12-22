# AGENTS.md

在这个仓库里干活的编码助手先读这份。

- 用户文档：`README.md`
- 在手机上装构建环境与出包：`docs/自建环境与出包.md`
- 现役安卓壳：`shell-v2/README.md`
- 引擎侧内核补丁：`selfbuild/patches/`

## 一句话

把 DeepSeek Harness 打包成能直接安装的安卓 APK。核心价值不在功能，在可维护性：手机自己能编译、打包、签名、发布。

## 三条底线

- 公开仓库只放源码与构建工具；个人运行树、`selfbuild/build-overlay` 不进仓库，payload 从发行 APK 取或用自己的。
- 改完能不能在手机上出包？动壳或出包输入后必须自己出包 + 跑自检，verify 全绿才算完。
- 注释只写技术原因，不写人称、日期、对话原话；仓库与包内不出现个人配置、真实凭据、本机路径。

## 目录

| 路径 | 是什么 |
|---|---|
| `shell-v2/` | 现役安卓壳源码（Manifest、res、src、assets、tests） |
| `selfbuild/scripts/`、`selfbuild/lib/` | 出包、校验、补丁、发布脚本与库 |
| `selfbuild/shell-v2-libs/` | 壳内语音识别运行库（sherpa-onnx / onnxruntime / Kotlin 运行时） |
| `selfbuild/patches/` | 内核补丁（DSH 引擎侧 diff） |
| `plugins/` | 自研插件源码 |
| `skills/` | 随包技能源码 |
| `docs/` | 用户文档与自建出包说明 |

## 二次开发：.dev 开发者共存版

不拿官方发行签名钥匙，也能出包、装回自己手机，并与官方版并排安装。

为什么：官方发行版用发行钥匙签名；用别的钥匙签同包名会签名冲突，只能卸载重装（应用私有数据全清）。`--variant dev` 把 applicationId 换成 `com.deepseek.harness.dev`，签名互不影响，可以并存。

步骤：

1. 按 `docs/自建环境与出包.md` 装好构建环境（App 内按需下载）并准备 aapt2。
2. 拿一份与 `shell-v2/assets/h12-seed` 同代的 payload：从同版本发行 APK 取 `unzip -p DeepSeekHarness-v2.1-dist.apk assets/payload.zip > payload.zip`；版本对不上会在 H12 种子门禁被拦下。
3. 出包：

   ```sh
   sh selfbuild/scripts/build-shell-v2.sh --variant dev --payload payload.zip
   # 要冻结源码可加 --snapshot
   ```

   产物在 `selfbuild/out/shell-v2/`，文件名带 `dev`；verify 全绿才算候选（当前 56/56）。不传 `--variant` 或传 `official` 为官方版，行为不变。

dev 变体在构建期做的改动（不改源码里的 Java package）：

- applicationId `com.deepseek.harness.dev`，应用名 `DeepSeek Harness Dev`；
- Manifest 的 package 换成 `.dev`，三处 authority（`.shizuku` / `.openfile` / `.logshare`）带 `.dev` 后缀；相对组件名展开成 `com.deepseek.harness.*` 全名（不展开会按新包名解析成不存在的类）；
- R 类用 `aapt2 --custom-package com.deepseek.harness` 留在原包；
- 默认引擎端口 3086（官方 3080；通知/无障碍端口 +1/+101 自动派生）；
- `UpdateChecker` 在 `.dev` 直接拒绝官方更新检查，不联网。

红线：`--variant dev` 不能用 `dist.keystore`、`distkey` 别名、`DSH_L2_DIST=1` 或指向发行证书的期望指纹，构建脚本会直接退出。发行钥匙不进仓库、不进包、不外发。

数据迁移（官方版 → dev 版）：

- `/sdcard/DeepSeekHarness` 是共享存储，两个包都直接读，不用搬；
- 应用私有数据（会话、模型配置、凭据、插件、技能）先在官方版里用 `dsh-backup` 技能 `create` 一份，装好 dev 版后再 `restore`；
- dev 是一个新 App：无障碍、通知、存储、Shizuku 等权限要重新授权。

已知冲突：两版同时后台运行会抢虚拟屏固定端口 8998/8999，也会共用 `/sdcard/DeepSeekHarness` 的写目录；要用虚拟屏或不想互相干扰，先把另一版停掉。聊天走各自引擎口（3080 / 3086），互不影响。

## 验证顺序

- 改壳：`sh shell-v2/tests/run-compile-check.sh` → `run-policy-tests.sh` → `run-platform-tests.sh` → `run-pure-tests.sh`；涉及升级/启动再跑 `run-upgrade-tests.sh`；有真机条件跑 `run-device-e2e.sh`。
- 出包：`selfbuild/scripts/build-shell-v2.sh`，产物旁的 `verify.json` 必须 `ok: true`。
- 推公开仓库前跑 `sh selfbuild/scripts/check-repo-hygiene.sh --staged`。

## 不要做

- 让未进入白名单的插件/个人配置/凭据进分发包（白名单见 `selfbuild/scripts/make-dist-apk.sh` 的 `PROF_ALLOW`）。
- 把私有钥匙、密码、会话内容、本机路径提交进仓库或写进文档。
- 没验证就写"已验证"；新加的非平凡逻辑要配一个会失败的检查。
- 把整个运行树或本机目录整块搬进仓库。

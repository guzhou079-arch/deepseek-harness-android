---
name: dsh-selfbuild
description: DSH 安卓版二次开发与自建出包。改壳/改运行时/写插件，装构建环境，出 .dev 共存版（不用发行签名钥匙、与官方版并排安装），验证、数据迁移与已知冲突。用户说想改这个 App / 自己编译打包 / 二次开发 / 出共存版时加载。
---

# DSH 安卓版二次开发与自建出包

目标：不拿官方发行签名钥匙，也能在这台手机上改源码、出 APK，并和官方版并排装。

## 先拿源码与文档

- 公开仓库：<https://github.com/guzhou079-arch/deepseek-harness-android>
- 克隆到可写目录后先读：仓库根 `AGENTS.md`、`docs/自建环境与出包.md`、`shell-v2/README.md`。
- 没有现成源码时先让使用者克隆仓库；别改正在用的安装目录。

## 在手机上装构建环境与 aapt2

- 按 `docs/自建环境与出包.md` 装 App 内的构建环境（约 193MB），并准备 aapt2。
- 构建环境必须解压到 App 私有目录：`/sdcard` 是 FUSE，存不了符号链接。

## 出 .dev 共存版（不用发行钥匙）

- 为什么：拿不到官方发行签名钥匙，同包名自己签会签名冲突，只能卸载重装（私有数据全清）。`--variant dev` 改包名为 `com.deepseek.harness.dev`，签名各自独立，和官方版并排安装。
- payload：从同版本发行 APK 取 `unzip -p DeepSeekHarness-v2.1-dist.apk assets/payload.zip > payload.zip`；要和 `shell-v2/assets/h12-seed` 同代，否则会被 H12 种子门禁拦下。
- 出包：

  ```sh
  sh selfbuild/scripts/build-shell-v2.sh --variant dev --payload payload.zip
  # 需要冻结当前源码时加 --snapshot
  ```

  产物在 `selfbuild/out/shell-v2/`，文件名带 `dev`；verify 全绿才算候选（当前 56/56）。
- dev 变体：应用名带 `Dev`，默认引擎端口 3086（官方 3080），三处 authority 带 `.dev` 后缀；相对组件名在构建期展开回 `com.deepseek.harness.*`，R 类留在原包；`.dev` 不提供官方更新检查。
- 红线：别用 `dist.keystore`、`distkey` 别名、`DSH_L2_DIST=1` 或指向发行证书的期望指纹签 dev 版，构建脚本会拒绝。
- 官方版仍是 `sh selfbuild/scripts/build-shell-v2.sh --snapshot`（默认 official，行为不变）。

## 验证

- 改壳：`sh shell-v2/tests/run-compile-check.sh` → `run-policy-tests.sh` → `run-platform-tests.sh` → `run-pure-tests.sh`；涉及升级/启动再跑 `run-upgrade-tests.sh`，有真机条件跑 `run-device-e2e.sh`。
- 出包后 `verify.json` 必须 `ok: true`；把 APK 与 sha256 记到交付里。
- 装机前先留回滚包；别拿未验的包直接装。

## 数据迁移（官方版 → dev 版）

- `/sdcard/DeepSeekHarness` 是共享存储，两个包都直接读，不用搬。
- 应用私有数据（会话、配置、模型凭据、插件、技能）：在官方版用 `dsh-backup` 技能 `create` 一份，再在 dev 版 `restore`。
- dev 是一个新 App：无障碍、通知、存储、Shizuku 等权限要重新授权。

## 已知冲突

- 两版同时后台运行会抢虚拟屏固定端口 8998/8999，并共用 `/sdcard/DeepSeekHarness` 的写目录；要用虚拟屏先停另一版。聊天走各自的引擎口（3080 / 3086），互不影响。
- 不要为了让 dev 版能覆盖官方版而用发行钥匙签名。

## 硬规矩

- 改壳改 `shell-v2/`；运行时文件在出包时用 `--payload` 传入（仓库不发布 `build-overlay`）。
- 改完能出包是底线；verify 全绿才算完。
- 注释只写技术原因，不写人称/日期/原话。
- 别把签名钥匙、密码、个人配置写进仓库、文档或分发包。

'use strict';
/**
 * payload-manifest.json 的构建策略（单一来源）。
 *
 * 只列「包方托管、可整文件/前缀覆盖」的 dshhome 路径与需要恢复执行位的路径；
 * 生成器、shell-v2-verify 与报告都从这里取，避免三处各写一份名单后漂移。
 * 来源行号在 2026-12-16 的树上核对；改旧壳清单时同步改这里。
 */

// 旧壳 FORCE_OVERWRITE_PREFIXES 的 dshhome/ 部分（dshroot/ 随整代替换，不再进清单）：
//   v118/android-app/src/com/deepseek/harness/MainActivity.java:215  dshhome/skills/
//   v118/android-app/src/com/deepseek/harness/MainActivity.java:252  dshhome/profiles/web/node_modules/
// 包方工具 dshhome/tools/（doctor.mjs/lan-mesh.js/voice.js 等）旧壳未列，因为旧壳的工具不在这个
// home 前缀下；新壳把它们随包发在 dshhome/tools/，而 DshHomeOverlay 对非托管路径只 seed 不覆盖，
// 会让活动 home 永远停在首次安装时的旧工具（改了却不生效）。所以这里补成托管前缀，整文件覆盖。
// 旧壳 DSHHOME_CONFIG_PATHS（dshhome 官方配置，整文件覆盖；profiles/web/cordis.patch.yml 属用户数据，刻意不列）：
//   v118/android-app/src/com/deepseek/harness/MainActivity.java:6597  dshhome/cordis.patch.yml
//   v118/android-app/src/com/deepseek/harness/MainActivity.java:6602  dshhome/profiles/web/cordis.yml
//   v118/android-app/src/com/deepseek/harness/MainActivity.java:6603  dshhome/profiles/web/package.json
//   v118/android-app/src/com/deepseek/harness/MainActivity.java:6604  dshhome/profiles/web/pnpm-workspace.yaml
// 内核软链清单（旧壳按此文件补 profile 软链；新布局把它当托管文件搬运）：
//   v118/android-app/src/com/deepseek/harness/MainActivity.java:9691
//   shell-v2/src/com/deepseek/harness/upgrade/ProfileLinkRepair.java:78
// t068 报告 §三.1（crew/forge/out/t068-升级回滚.md:181）要求映射到 manifest。
const MANAGED_PREFIXES = [
  { prefix: 'dshhome/skills/', source: 'MainActivity.java:215 (FORCE_OVERWRITE_PREFIXES)' },
  { prefix: 'dshhome/tools/', source: '新壳包方工具（旧壳 FORCE_OVERWRITE_PREFIXES 未列；必须随包覆盖，否则活动 home 停在旧版）' },
  { prefix: 'dshhome/profiles/web/node_modules/', source: 'MainActivity.java:252 (FORCE_OVERWRITE_PREFIXES)' },
  { prefix: 'dshhome/profiles/web/PROFILE-KERNEL-LINKS.txt', source: 'MainActivity.java:9691 + ProfileLinkRepair.java:78' },
  { prefix: 'dshhome/profiles/web/package.json', source: 'MainActivity.java:6603 (DSHHOME_CONFIG_PATHS; DshHomeOverlay 特判合并)' },
  { prefix: 'dshhome/profiles/web/cordis.yml', source: 'MainActivity.java:6602 (DSHHOME_CONFIG_PATHS)' },
  { prefix: 'dshhome/profiles/web/pnpm-workspace.yaml', source: 'MainActivity.java:6604 (DSHHOME_CONFIG_PATHS)' },
  { prefix: 'dshhome/cordis.patch.yml', source: 'MainActivity.java:6597 (DSHHOME_CONFIG_PATHS)' }
];

// 旧壳 setExecutables（v118 MainActivity.java:6779-6811）：解压不保留 x 位，每次启动按这张表补。
// 当前 payload 的 externalAttrs 只有 0o600/0，没有可继承的执行位；所以只能以旧表为准，并逐条确认
// 文件确实在 payload 里（executables 必须同时出现在 files）。
const EXECUTABLES = [
  'runtime/bin/node',
  'bin/bash',
  'runtime/bin/rg',
  'runtime/bin/curl',
  'bin/pnpm',
  'bin/git',
  'git/libexec/git-core/git-remote-https',
  'git/libexec/git-core/git-remote-http',
  'bin/python3',
  'bin/python',
  'python/bin/python3.14',
  'bin/npm',
  'bin/npx',
  'bin/pip',
  'bin/pip3',
  // 视频工具：新布局把 payload 解到 gen-<hash>/，PATH 里是 gen/bin；
  // zip 不保留执行位，必须随 manifest 一起补 x 位，否则 spawn ffmpeg ENOENT。
  'bin/ffmpeg'
];

// 新 generation 布局为 PayloadLayout 的当前布局（旧单树布局为 1）；t068 测试夹具 UpgradeTest.java:46 用 2。
const LAYOUT_VERSION = 2;
const LAYOUT_VERSION_SOURCE = 't068 §1.1/§1.2 + shell-v2/tests/com/deepseek/harness/upgrade/UpgradeTest.java:46';

module.exports = {
  SCHEMA: 1,
  LAYOUT_VERSION,
  LAYOUT_VERSION_SOURCE,
  MANAGED_PREFIXES,
  EXECUTABLES
};

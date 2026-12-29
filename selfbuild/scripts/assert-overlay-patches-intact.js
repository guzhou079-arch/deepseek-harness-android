#!/usr/bin/env node
'use strict';
/**
 * assert-overlay-patches-intact.js —— 判「overlay 里那些自用补丁还在不在、还是不是我们那份」。
 *
 * 为什么需要：
 *   build-overlay 是**唯一的出包输入源**（见 memory: rule-overlay-is-the-only-shipping-input）。
 *   2026-12-07 实测事故：升 rc.5 内核时有 21 个文件被上游原版覆盖，其中
 *     · dsh-web-frontend/dist/mobile.css        87586 → 25691（主题层整段消失）
 *     · dsh-android-console/lib/client.js      498526 → 457874（二级页大改回退）
 *     · dsh-client-ui-account-notifications    42839 → 754（被换成空壳）
 *     · dshhome/cordis.patch.yml + 两条隐私禁用被删（会话日志/插件清单重新上报）
 *   而出包链（selfbuild.sh patch → stage-kernel.sh）**只判"overlay 里有这个路径"，
 *   不判"里面是不是我们的字节"**：白名单把文件拷进候选树，内容是什么它不管。
 *   于是 352/353 两个包全绿出厂，装上去才发现设置页空了、背景没了。
 *
 *   这不是"谁手滑"的问题。overlay 一直是"信任输入"——信任到没有任何人能发现它变过。
 *   这道闸把那份信任换成可核对的指纹：**逐文件记 sha256，值一变就红**。
 *
 * 判据为什么用点名基线，而不是"比上次大/比上游大"这类启发式：
 *   启发式只能抓到"变小"，抓不到"换成了另一份同样大的上游原版"，也抓不到
 *   "cordis.patch.yml 少了两条配置"（16190 < 16956 能抓到，但换成带别的内容的同长文件就抓不到）。
 *   sha256 没有这个盲区：字节差一个就红。
 *
 *   基线里的每一条都写 why —— 说不清"为什么这个文件必须是我们这份"的，就不该登记进来。
 *   登记了却已不在 overlay → 违规（册子上不能留尸体）；overlay 里变了却没登记 → 违规。
 *   两个方向都要红，否则删掉一条基线就等于给对应文件开了永久免检口。
 *
 * 三态：0 = 全部相符且至少比过一条 / 1 = 有不相符 / 2 = 无法判定（overlay 缺、基线缺、
 *   一条都比不上）。"一条都没比"归 2 不归 0：没验过东西就报绿正是本闸要防的事。
 *
 * 更新基线（**改完自用补丁之后必须做，否则下次出包红**）：
 *   node assert-overlay-patches-intact.js --update
 *   它会重算 sha256 并写回，但**绝不自动加新条目**（新增要人写 why）。
 *   想让某个文件进基线：手工往 BASELINE 的 files 里加一条 {path, why}，再 --update。
 *
 * 退出码: 0 通过 / 1 违规 / 2 无法判定
 * 用法:   node assert-overlay-patches-intact.js [--update] [--self-test]
 * 覆盖:   DSH_OVERLAY_DIR（自测造夹具用）/ DSH_OVERLAY_BASELINE_PATH
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const SB = path.resolve(__dirname, '..');
const OVERLAY = process.env.DSH_OVERLAY_DIR
  ? path.resolve(process.env.DSH_OVERLAY_DIR)
  : path.join(SB, 'build-overlay');
const BASELINE_PATH = process.env.DSH_OVERLAY_BASELINE_PATH
  ? path.resolve(process.env.DSH_OVERLAY_BASELINE_PATH)
  : path.join(SB, 'scripts', 'overlay-patches-baseline.json');

/**
 * 必须保持"我们那份"的文件。
 *
 * 挑选标准（三条都要满足，缺一条就别放进来）：
 *   ① 上游也有这个路径（所以它天然会被内核升级覆盖）；
 *   ② 我们对它有实质改动（不是纯格式、不是版本号）；
 *   ③ 丢了会表现为用户可见的功能缺失（不是"少个注释"）。
 *
 * 不在这里的：纯自研包（dsh-tool-*、dsh-plugin-*）。上游没有对应路径，
 *   `stage-kernel.sh` 的整包白名单已经保护它们，再登记一遍只是重复。
 */
const BASELINE = {
  _note:
    '每个条目写清"为什么这个文件必须是我们那份"。新增条目要人写 why；sha256 用 --update 刷新。',
  _count: 31,
  files: [
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-web-frontend/dist/mobile.css',
      why: '聊天区主题与输入栏布局：模型按钮的显示和触摸区域必须限制在固定控件留出的空间内。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-web-frontend/dist/mobile.js',
      why: '手机版前端适配：首屏退场、软键盘适配、回车换行与旧 WebView 兜底。被覆盖时这些手机端行为会回退。',
    },
    {
      path: 'dshhome/profiles/web/node_modules/dsh-android-console/lib/client.js',
      why: '控制台主页 + 全部二级页（介绍/工具链/体积与占用/内嵌查看器/备份还原）。上游没有这个包，但 rc.5 同步会把它当同名目录覆盖，表现是二级页整片消失。',
    },
    {
      path: 'dshhome/profiles/web/node_modules/dsh-android-console/lib/index.js',
      why: '同上，控制台的 host 侧注册与路由；与 client.js 必须同代，混代会导致路由与界面不匹配。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/dsh-android-console/lib/client.js',
      why: '内核树里的那份 console 副本（引擎实际解析到的路径）。与 profile 那份必须一致，缺一不可。',
    },
    {
      path: 'dshhome/cordis.patch.yml',
      why: '关闭官方会话日志、插件清单上报、桌面遥测与产品分析，保留移动端自动压缩策略。被覆盖会恢复默认上报或导致压缩配置失效。',
    },
    {
      path: 'dshhome/profiles/web/node_modules/dsh-doc-actions/lib/index.js',
      why: '文档操作的路径守卫（allowedRoots / guardPath / isDenied / within 等）。被覆盖 = 路径边界检查整段消失，是安全问题不只是功能问题。',
    },
    {
      path: 'dshhome/tools/rag.mjs',
      why: '本地 RAG 检索工具，带本机索引口径与中文分词处理。',
    },
    {
      path: 'dshhome/tools/lan-mesh.js',
      why: '局域网互联工具，含本机端口与配对口径。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-sidebar-documentpreview/lib/client.excel.js',
      why: 'Excel 预览的本地构建产物（比上游大 1.4MB，带额外解析能力）。注意：体积变大也可能来自上游更新，改动前后都要 --update 并确认 why 仍成立。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-host-directory-picker-browse/lib/index.js',
      why: '安卓目录选择后端的默认起点（内部储存 /storage/emulated/0，读不到才退回家目录）与 root 兜底（仅 EACCES/EPERM 走 su 列一层目录）。被上游覆盖 = 选择器只看得到 App 私有目录，进不去内部储存、上不到根目录（2026-12-07 升 rc.5 时就这样丢过一次）。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@earendil-works/pi-ai/dist/providers/data/openai-codex.json',
      why: 'pi-ai catalog 补了官方端点认、pi-ai 没列的 gpt-6.3-astra（照 6.2 复制）。内核升级重解压 payload 会把这文件还原成官方版，模型直接从菜单消失；重装会丢、重启能活。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-chat/lib/client.js',
      why: '深湾 UI：聊天页成果视图 bay-results、运行中推理摘要 _rvLiveLine、过程副标题 bayByline、打开文件 bayOpener、bay.* 语言包。被覆盖 = 新版聊天回到官方外观、成果视图消失。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-conversation/lib/client.js',
      why: '深湾 UI：任务面板、移动端视图标签、data-bay-stop 标记、BayMobile 判定，以及输入栏按模型展开宽度折叠。被覆盖后会漏判长模型名。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-directory-picker-browse/lib/client.js',
      why: '安卓目录选择器：保留完整祖先面包屑（不把视图锁在私有目录）并把内部储存那格标为「内部储存」。被覆盖 = 回退成只看得到 App 私有目录。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-open-in-app/lib/client.js',
      why: '右侧 dock 面板窄屏透出聊天渐变背景的兜底样式（#root 级覆盖 background-image/color）。被覆盖 = 手机右栏面板透底。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-settings-account/lib/client.js',
      why: '账号设置页的手机端展示与账号卡样式（深湾皮肤的一部分）。被覆盖 = 账号区样式回退。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-sidebar-documentpreview/lib/client.js',
      why: '附件对象（无后缀的 content-addressed 文件）按形状识别为图片预览（acceptsUnnamedObject）。被覆盖 = 图片附件预览消失。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-sidebar-right/lib/client.js',
      why: '深湾 UI：移动端右栏顶部对齐工具卡，ShippedGuide 带 heading 标题。被覆盖 = 手机右栏回退成罗盘引导。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-sidebar/lib/client.js',
      why: '深湾 UI + 手机侧栏：宽屏「功能/收起」折叠（localStorage dsh.sidebar.featurePanelsOpen）、移动端直接展开全部面板、data-bay-sidebar-root 标记。被覆盖 = 侧栏行为回退。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-theme/lib/client.js',
      why: '字号步进条：改成 −/数值/+ 三个触摸友好的大按钮（44px）并放大数值。被覆盖 = 外观页字号控件回退成小箭头。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-workspace/lib/client.js',
      why: '移动端搜索按钮旁显示可读提示 bay-search-hint。被覆盖 = 手机工作区搜索只剩图标。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-settings-general/lib/client.js',
      why: '设置页壳移植：保留 live 的深湾 SettingsRoot / SettingsPanel / 皮肤 CSS，同时接 0.3.0 的 settings.section.view 工厂槽、settings.general.group.* 分组注册、合并词典与 settings.notice 子槽。被覆盖 = 设置页回到桌面壳、深湾设置改造全丢。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-office-kit/lib/index.js',
      why: '安卓按需引擎路径：官方 0.3.0 只从内核解析链找 libreoffice-kit-wasm；这里优先认 $DSH_HOME/office-kit 下的引擎（配合自研下载器，0.2.4）。被覆盖 = Office 预览找不到引擎。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-app-boot/lib/index.js',
      why: 'H12 两处：entry-yaml 解析缓存（parseEntryYaml 按内容 sha256 落 $DSH_HOME/cache/entry-yaml/<gen>/）+ 插件 warn/error 落 DSH_ANDROID_PLUGIN_LOG + composeEntries 去掉重复的 structuredClone(layers.flat())。缓存与去重 hunk 由 patches/dsh-app-boot.diff 重放；overlay 缺了会在下次 payload 刷新时把入口解析/合成退回旧版。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/cordis-plugin-loader/lib/index.js',
      why: 'H12 EntryTree.entries() 改为显式栈迭代（不再递归 yield* 子树的 entries），降低深插件树遍历开销并避免递归深度风险。被覆盖 = 回退递归实现；内核升级由 patches/cordis-plugin-loader.diff 重放。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-config-editor/lib/index.js',
      why: 'H12 inherited() 在单次 configuration() 内按 target.layer 缓存 target.below 的合成结果（h12inheritedCache），减少重复配置合成。被覆盖 = 回退逐项重算；内核升级由 patches/dsh-config-editor.diff 重放。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-primitives/lib/client.js',
      why: 'Markdown 渲染缓存：fromMarkdown 按 options 复用 parser/compiler 并清空可变状态、parseGfm 提升扩展常量，避免流式回复每帧重建 micromark 管线。被覆盖 = 流式渲染固定开销回退；内核升级需用 patches/dsh-client-ui-primitives-render-cache.js --apply 重放。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-message-feedback/lib/index.js',
      why: '命名导出修复：@deepseek-ai/dsh-session/types 子路径只导出 4 个类型辅助，deriveEventMessage/isAppendSurfaceEvent 只在 dsh-session 根导出；这里把这两个名字改从根导入，修 assert-named-exports 的 2 处红（dist 链必过项）。被覆盖 = 导入回退，assert-named-exports 立即红；内核升级由 patches/dsh-message-feedback.diff 重放。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/node-addon-system/lib/flock.js',
      why: 'Android 会话锁通过壳的 FileChannel 租约实现，不能换回缺少本地绑定的上游实现。',
    },
    {
      path: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-session-persistence-jsonl/lib/index.js',
      why: '关闭写句柄时主动释放壳锁；文件系统拒绝硬链时仍以独占方式创建日志，防止覆盖已有会话。',
    },
  ],
};

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function loadBaseline() {
  if (!fs.existsSync(BASELINE_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
  } catch {
    return null;
  }
}

function main() {
  const update = process.argv.includes('--update');
  const stat = { ok: 0, missing: [], changed: [], unverified: [] };

  if (!fs.existsSync(OVERLAY)) {
    console.error(`✗ 无法判定：overlay 不存在 ${OVERLAY}`);
    return 2;
  }

  const baseline = update ? BASELINE : loadBaseline();
  if (!baseline || !Array.isArray(baseline.files)) {
    console.error(`✗ 无法判定：基线读不了或没有 files（${BASELINE_PATH}）`);
    console.error('  首次运行请执行：node assert-overlay-patches-intact.js --update');
    return 2;
  }
  if (typeof baseline._count === 'number' && baseline._count !== baseline.files.length) {
    console.error(`✗ 基线自相矛盾：_count=${baseline._count} 而 files=${baseline.files.length}`);
    return 2;
  }

  const out = [];
  for (const entry of baseline.files) {
    const p = String(entry.path || '');
    if (!p) {
      out.push({ ...entry, sha256: null });
      continue;
    }
    if (!entry.why || !String(entry.why).trim()) {
      console.error(`✗ 基线条目缺 why：${p}`);
      console.error('  why 是这道闸存在的理由。没有 why 的条目等于一个没人认领的免检口。');
      return 1;
    }
    const abs = path.join(OVERLAY, p);
    if (!fs.existsSync(abs)) {
      stat.missing.push(p);
      out.push({ ...entry, sha256: null });
      continue;
    }
    const actual = sha256(abs);
    if (update) {
      out.push({ ...entry, sha256: actual });
      stat.ok += 1;
      continue;
    }
    if (!entry.sha256) {
      stat.unverified.push(p);
      out.push({ ...entry, sha256: actual });
      continue;
    }
    if (actual !== entry.sha256) {
      stat.changed.push({ path: p, want: entry.sha256, got: actual, why: entry.why });
      out.push({ ...entry, sha256: entry.sha256 });
      continue;
    }
    stat.ok += 1;
    out.push(entry);
  }

  if (update) {
    const payload = {
      _note: BASELINE._note,
      _count: out.length,
      files: out,
    };
    fs.writeFileSync(BASELINE_PATH, JSON.stringify(payload, null, 2) + '\n');
    console.log(
      `✓ 基线已写入 ${BASELINE_PATH}：${out.length} 条（其中 ${stat.missing.length} 条当前不存在）`
    );
    for (const m of stat.missing) console.log(`   缺（已记 null，下次出现内容不符会红）: ${m}`);
    return 0;
  }

  const problems = stat.missing.length + stat.changed.length + stat.unverified.length;
  if (problems === 0 && stat.ok > 0) {
    console.log(`✓ overlay 自用补丁完整：${stat.ok} 个文件字节全部相符`);
    return 0;
  }

  if (stat.missing.length) {
    console.error(`✗ overlay 里缺 ${stat.missing.length} 个自用补丁：`);
    for (const m of stat.missing) console.error(`    - ${m}`);
    console.error('  这些文件被删/改名了。上游没有它们的替代品，缺了就是功能消失。');
  }
  if (stat.changed.length) {
    console.error(`✗ ${stat.changed.length} 个自用补丁被换过内容：`);
    for (const c of stat.changed) {
      console.error(`    - ${c.path}`);
      console.error(`        期望 ${c.want}`);
      console.error(`        实际 ${c.got}`);
      console.error(`        为什么必须是我们那份：${c.why}`);
    }
    console.error('');
    console.error('  最常见原因：升级内核时把上游原版覆盖进来了（它不会报错，只会静默变回默认行为）。');
    console.error('  改完确实应该变的话，跑 --update 刷新基线，并在提交信息里说明改了什么。');
  }
  if (stat.unverified.length) {
    console.error(`✗ ${stat.unverified.length} 个条目基线里没有 sha256：`);
    for (const u of stat.unverified) console.error(`    - ${u}`);
    console.error('  跑 --update 补上。');
  }
  if (stat.ok === 0 && problems === 0) {
    console.error('✗ 无法判定：一条都没比上');
    return 2;
  }
  return 1;
}

function selfTest() {
  const os = require('node:os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ovl-intact-'));
  const ovl = path.join(tmp, 'overlay');
  const bl = path.join(tmp, 'baseline.json');
  const f = path.join(ovl, 'a/b.js');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, 'ours');

  const run = (args) => {
    const { spawnSync } = require('node:child_process');
    return spawnSync(process.execPath, [__filename, ...args], {
      env: { ...process.env, DSH_OVERLAY_DIR: ovl, DSH_OVERLAY_BASELINE_PATH: bl },
      encoding: 'utf8',
    });
  };

  fs.writeFileSync(
    bl,
    JSON.stringify({ _count: 1, files: [{ path: 'a/b.js', why: 'x', sha256: sha256(f) }] })
  );
  const green = run([]);
  if (green.status !== 0) {
    console.error('✗ 自测失败：内容相符时应通过\n' + green.stderr);
    return 1;
  }

  fs.writeFileSync(f, 'upstream');
  const red = run([]);
  if (red.status !== 1 || !/被换过内容/.test(red.stderr)) {
    console.error('✗ 自测失败：内容不符时应红\n' + red.stderr);
    return 1;
  }

  fs.rmSync(f);
  const gone = run([]);
  if (gone.status !== 1 || !/缺 1 个/.test(gone.stderr)) {
    console.error('✗ 自测失败：文件缺失时应红\n' + gone.stderr);
    return 1;
  }

  fs.writeFileSync(bl, JSON.stringify({ _count: 2, files: [{ path: 'a/b.js', why: 'x' }] }));
  const contradiction = run([]);
  if (contradiction.status !== 2) {
    console.error('✗ 自测失败：_count 与 files 不符应归 2\n' + contradiction.stderr);
    return 1;
  }

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('✓ 自测通过：相符→0，内容变→1，缺文件→1，基线自相矛盾→2');
  return 0;
}

process.exit(process.argv.includes('--self-test') ? selfTest() : main());

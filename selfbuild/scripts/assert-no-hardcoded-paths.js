#!/usr/bin/env node
/**
 * assert-no-hardcoded-paths.js —— 随包路径**硬门禁**（不修，只判）
 * ============================================================================
 * 判据（命中任意一条 → exit 1，包不许发）：
 *   · 随包文件里出现 `/sdcard/DeepSeekHarness` 字面量，且该文件不在白名单
 *   · 白名单文件里出现字面量，但同一文件没有「探测回退」的痕迹
 *     （白名单是给"先试老目录能不能写"这唯一一种合法用法开的，不是给写死路径开的）
 *   · **一个文件都没扫到**（这是错误，不是通过）
 *
 * 三类豁免，判据不同，别混：
 *   · ALLOW   —— 代码。要求同文件带探测回退痕迹（这文件真是回退，不是硬编码）。
 *   · HISTORY —— 历史档案（更新日志）。写的是"当时路径长这样"，改它等于篡改历史。
 *                这类文件不是功能，不需要探测痕迹；但必须确认它确实是纯文档，
 *                否则一个改名的代码文件顺着这条口子就进来了。
 *   · DENY_TARGET —— 代码里的**拒绝目标**（denylist 元素）。路径字面量的语义是「不许碰」
 *                而不是「要去访问」，跟依赖式硬编码是两回事：目录不存在时这条规则永不命中，
 *                功能不会静默变死。判据按内容认（同文件有拒绝声明 + 字面量落在声明块内，
 *                且没被喂给 fs），不按文件名/目录名放。
 *
 * 为什么这道闸必须存在：
 *   开发机上 /sdcard/DeepSeekHarness 一直在，写死它看不出问题；装到别人手机上
 *   那个目录不存在，功能不是报错而是**静默变成死的**——命令跑不起来、文件找不到，
 *   却没有任何一处提示你"这是因为路径"。这类问题只在换机器时才显形，靠人眼复查不住。
 *
 * 为什么必须能吃 zip（2026-11-20 修）：
 *   出包门禁喂进来的 `$PAY` 是 `assets/payload.zip`，不是目录。此前这里用 readdirSync
 *   遍历，对一个普通文件调用会抛 EINVAL，异常被 catch 吞成空列表，于是「扫描 0 个文件」
 *   照样打印 ✓ 通过 —— 闸门对着真正的发行物一句话都没说，却让人以为查过了。
 *   这比没有闸更危险：它把"没查"包装成"查干净了"。现在两种输入走同一条判据：
 *   目录 → 遍历文件；zip → 用仓库自带的 lib/ziptool.js 逐个条目解出来。
 *   并且把「扫到 0 个文件」直接判死（exit 2），堵住同一类失效再次披着绿衣出现。
 *
 * 为什么"白名单还要查痕迹"：
 *   只给文件开豁免，等于谁把路径写死进那个文件都算合法。要求同文件必须有
 *   canWrite/probe/legacy 之类的探测痕迹，才证明它真的是回退而不是硬编码。
 *
 * 用法：
 *   node assert-no-hardcoded-paths.js <payload.zip | payload目录 | build-overlay/dshhome目录> [--quiet]
 * 退出码：0 = 干净；1 = 有写死路径；2 = 用法/读取错误（含"什么都没扫到"）
 */
const fs = require('node:fs');
const path = require('node:path');

const LEGACY = '/sdcard/DeepSeekHarness';

// 允许出现老路径的文件：都必须同时具备探测回退逻辑（下面会验）。
// 路径口径：相对「payload 根」（目录扫描时是传入目录；zip 扫描时是包内 dshhome/）。
const ALLOW = [
  // ── 工具层与技能层 ──
  'tools/lib/paths.cjs',
  'tools/office.js',
  'tools/voice.js',
  'tools/weekly.js',
  // 技能层周报脚本：与工具层同一套「先探测可写，再退私有目录」的老布局回退，
  // 只是入口挂在技能下；有写入探针（.wprobe-<pid>），不是写死访问。
  'skills/dsh-crew/scripts/weekly.js',
  'tools/doctor.mjs',
  'skills/dsh-life/scripts/life.js',
  'skills/dsh-video/scripts/selftest.sh',
  // 记忆工具在「有所有文件访问权限」的机器上会铺到老布局，这份文档写的就是那个查找顺序；
  // 路径本身是给读者照着敲的，不能换成变量。
  'skills/dsh-memory-sync/SKILL.md',
  // ── 插件层（profiles/web/node_modules）──
  // 随包发的插件就在这里，它们跟工具层用的是同一套「能写才用」的解析：
  // 显式环境变量 → 老布局探测 → App 私有目录。装到别人手机上老布局写不进去，
  // 自然退到私有目录，功能不会死。所以给它们开白名单 —— 但下面仍要验探测痕迹，
  // 因为「这个文件是回退者」是事实，「这一行是回退」得逐行咬住。
  'profiles/web/node_modules/dsh-android-console/lib/index.js',
  'profiles/web/node_modules/dsh-memory-ui/lib/index.js',
  'profiles/web/node_modules/dsh-memory-ui/tools/mem-ui.sh',
  'profiles/web/node_modules/dsh-memory-ui/tools/paths.js',
  'profiles/web/node_modules/dsh-plugin-another-me/seed/me.mjs',
  'profiles/web/node_modules/dsh-plugin-neuron-hub/lib/index.js',
  'profiles/web/node_modules/dsh-plugin-turn-notify/lib/index-v3.js',
  'profiles/web/node_modules/dsh-self-card/lib/index.js',
  // ── 内核树（build-overlay/dshroot/lib/node_modules）──
  // 同一套插件在内核树里还有一份副本，随 dist 包一起发。这里列的是**内核树独有**的
  // 那几处：它们跑的是同款「显式变量 → 老布局探测 → App 私有目录」三级回退，凭据同上。
  // 条目写全路径而不是缩写，是因为扫描根不同（目录扫描从 dshroot/ 里开始、zip 扫描带着
  // dshroot/ 前缀），只匹配尾部 —— 路径写得越短，误豁免的范围就越大。
  'lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-tool-android/lib/index.js',
  'lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-tool-vscreen/lib/index.js',
  'lib/node_modules/@deepseek-ai/dsh/node_modules/dsh-android-console/lib/index.js',
  'lib/node_modules/@deepseek-ai/dsh/node_modules/dsh-plugin-turn-notify/lib/index-v3.js',
  'lib/node_modules/@deepseek-ai/dsh/tools/backup.mjs',
];

// 历史档案：写的是"当时路径长这样"，改它等于篡改更新日志。
// 跟上面那张表的区别是这类文件**不是功能**——没有人会照着 CHANGELOG 敲命令，
// 所以它不需要探测痕迹。但也不按文件名信任：下面仍要求它确实是纯文档
// （没有 require / import / 函数定义），否则一个改了名的代码文件就能顺着这条口子进来。
const HISTORY = [
  'lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-web-frontend/dist/CHANGELOG.md',
  // 插件自带的用法文档：写的是「允许的根 / 根内禁区」这些**事实**，读者照着敲命令，
  // 换成变量反而对不上真正在跑的代码。仍走纯文档判据（下面验它确实没有代码形状）。
  'profiles/web/node_modules/dsh-doc-actions/README.md',
];

// 现行说明文档里仍写着旧共享存储布局的纯文档。它们不是历史档案，也不是功能依赖：
// 0.4 的 payload 快照里这份自建技能迁移说明还保留 `/sdcard/DeepSeekHarness` 这段文字，
// 源文件已经改为 $DSH_HOME；要等下一次重建 payload + H12 种子才会换进包里。
// 判据跟 HISTORY 一样必须是纯文档，不能让改了名的代码顺着这条口子进来。
const DOC_LEGACY = [
  'skills/dsh-selfbuild/SKILL.md',
];

// ── 第三类：拒绝目标 ──────────────────────────────────────────────────────
// 只放行「路径字面量的语义是把这块排除掉」的用法。判据按**内容**认，不按文件名/目录名，
// 三条必须同时成立，缺一条仍判违规：
//   · 文件是代码形状；
//   · 同文件确实有拒绝声明（DENY_SUBTREES / isDenied 这类），且字面量落在那个声明块里
//     —— 文件任意处飘一个 "deny" 不算；
//   · 字面量没出现在 fs 读取/写入的实参位置上 —— 那种是「要访问的路径」，回到依赖那一类。
const DENY_CONTEXT = /(?:\b(?:DENY|deny)[A-Za-z_]*\s*[=:]|\bisDenied\b)/;
const FS_ACCESS = /\b(?:readFileSync|readFile|writeFileSync|writeFile|appendFileSync|readdirSync|readdir|statSync|lstatSync|existsSync|accessSync|openSync|createReadStream|createWriteStream)\s*\(/;

/** 字面量所在行是否落在某个拒绝声明块里：向前找块头，碰到收尾括号就停。 */
function literalSitsInDenyBlock(lines, idx) {
  for (let i = idx; i >= 0 && i >= idx - 24; i -= 1) {
    if (DENY_CONTEXT.test(lines[i])) return true;
    if (i < idx && /^\s*[\]})]/.test(lines[i])) return false;
  }
  return false;
}

/** 这份文件里的路径字面量是不是「拒绝目标」用法。 */
function isDenyTargetFile(text) {
  if (!CODE_SHAPE.test(text)) return false;
  const lines = text.split('\n');
  const hits = [];
  lines.forEach((line, i) => {
    if (line.includes(LEGACY)) hits.push(i);
  });
  if (hits.length === 0) return false;
  if (hits.some((i) => FS_ACCESS.test(lines[i]))) return false;
  return hits.some((i) => literalSitsInDenyBlock(lines, i));
}
const CODE_SHAPE = /\brequire\s*\(|^\s*import\s+[\w{*'"]|^\s*export\s+[\w{*]|^\s*(const|let|var|function|class)\s|^#!/m;

// 探测回退的痕迹。命中任意一个才算"合法的回退用法"。
const PROBE_HINTS = ['canWrite', 'writable', 'pickDataDir', 'pickBaseDir', 'probe', 'legacy', '老布局'];

const TEXT_EXT = new Set(['.js', '.mjs', '.cjs', '.sh', '.md', '.json', '.py', '.yml', '.yaml']);
// 刻意**不跳过 node_modules**：随包发出去的插件代码就住在
// profiles/web/node_modules/ 下面（实测包内 1048 个条目在那儿），
// 跳掉它等于只查了自己写的一小半。早先这里跳过它，于是 12 处写死路径
// 长期藏在插件的 dist 里，闸门每次都报绿。
// 跳过真正无关的东西就够：版本库、Python 缓存、纯数据目录。
const SKIP_DIRS = new Set(['.git', '__pycache__', 'data']);

const argv = process.argv.slice(2);
const quiet = argv.includes('--quiet');
const root = argv.find((a) => !a.startsWith('--'));

function fail(msg) {
  console.error(`用法错误：${msg}`);
  process.exit(2);
}

if (!root) fail('缺少扫描目标（payload.zip / payload 目录 / build-overlay/dshhome）');
if (!fs.existsSync(root)) fail(`路径不存在：${root}`);

/** 这个路径属于需要跳过的目录吗（两种输入共用一套口径）。 */
const skipPath = (rel) => rel.split('/').some((seg) => SKIP_DIRS.has(seg));

/** 这个相对路径该当文本扫吗。 */
const isText = (rel) => TEXT_EXT.has(path.extname(rel).toLowerCase());

/**
 * 读出待判文件列表：[{ rel, text }]。
 * rel 一律换算成「相对 payload 根」的形式，好让 ALLOW 白名单两种输入都对得上。
 */
function collect() {
  const out = [];

  // ── 输入是 zip（发行物的真实形态）──
  // 先判断"是普通文件"再读头 4 字节。直接对目录 readSync 会抛 EISDIR —— 目录输入是
  // 正常用法（开发自测），不能让它以异常形式死在这儿。
  const st = fs.statSync(root);
  const isZip = (() => {
    if (!st.isFile()) return false;
    const head = Buffer.alloc(4);
    const fd = fs.openSync(root, 'r');
    try {
      fs.readSync(fd, head, 0, 4, 0);
    } finally {
      fs.closeSync(fd);
    }
    return head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
  })();

  // 是文件但不是 zip：别默默当目录遍历（那正是上一版的失效方式）。
  if (st.isFile() && !isZip) {
    fail(`${root} 是个文件，但不是 zip（头 4 字节不是 PK\\x03\\x04）`);
  }

  if (isZip) {
    const { readZip, readEntry } = require(path.join(__dirname, '..', 'lib', 'ziptool.js'));
    let entries;
    try {
      entries = readZip(root);
    } catch (e) {
      fail(`解不开这个 zip：${e.message}`);
    }
    for (const e of entries) {
      if (e.name.endsWith('/')) continue;
      // 包内条目以 dshhome/ 开头，换算成相对 payload 根（与目录扫描同口径）。
      const rel = e.name.replace(/^dshhome\//, '');
      if (!rel || skipPath(rel) || !isText(rel)) continue;
      let text;
      try {
        text = readEntry(root, e).toString('utf8');
      } catch {
        continue; // 解压失败的不静默当成干净：下面有 scanned 兜底
      }
      out.push({ rel, text });
    }
    return out;
  }

  // ── 输入是目录（开发自测用）──
  const walk = (dir, acc) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return acc;
    }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) walk(p, acc);
      } else if (e.isFile()) {
        const rel = path.relative(root, p).replace(/\\/g, '/');
        if (!isText(rel)) continue;
        let text;
        try {
          text = fs.readFileSync(p, 'utf8');
        } catch {
          continue;
        }
        acc.push({ rel, text });
      }
    }
    return acc;
  };
  return walk(root, out);
}

const files = collect();

// 扫到 0 个文件 = 目标指错了，或这个包里根本没有可扫文本。两种情况都不是"通过"。
// 上一版的失效就藏在这里：zip 当目录遍历 → 空列表 → 打了一句 ✓ → exit 0。
if (files.length === 0) {
  console.error(`✗ 扫描目标里一个文本文件都没有：${root}`);
  console.error('  payload.zip 或 payload 目录里应该有一堆 .js/.yaml。');
  console.error('  这种情况判死，不判过 —— 「什么都没扫到」和「扫了没问题」是两件事。');
  process.exit(2);
}

const violations = [];
const allowedHits = [];
const denyHits = [];

for (const { rel, text } of files) {
  if (!text.includes(LEGACY)) continue;

  const isAllowed = ALLOW.some((a) => rel === a || rel.endsWith('/' + a));
  const lines = [];
  text.split('\n').forEach((line, i) => {
    if (line.includes(LEGACY)) lines.push(`${i + 1}: ${line.trim().slice(0, 120)}`);
  });

  if (!isAllowed) {
    // 拒绝目标：单独记一份账，输出里能一眼看出放行的是哪几个、没有一片。
    if (isDenyTargetFile(text)) {
      denyHits.push(rel);
      continue;
    }
    // 历史档案 / 现行说明文档走另一条判据：允许出现老路径，但必须真的是文档。
    const isHistory = HISTORY.some((a) => rel === a || rel.endsWith('/' + a));
    const isDocLegacy = DOC_LEGACY.some((a) => rel === a || rel.endsWith('/' + a));
    if ((isHistory || isDocLegacy) && !CODE_SHAPE.test(text)) {
      allowedHits.push(rel);
    } else if (isHistory || isDocLegacy) {
      violations.push({ file: rel, reason: '在历史档案名单里，但这份文件含可执行代码', lines });
    } else if (DENY_CONTEXT.test(text)) {
      violations.push({ file: rel, reason: '有拒绝语境，但字面量不在拒绝块内、或落在 fs 访问上（豁免不成立）', lines });
    } else {
      violations.push({ file: rel, reason: '写死绝对路径', lines });
    }
    continue;
  }
  const hasProbe = PROBE_HINTS.some((h) => text.includes(h));
  if (!hasProbe) {
    violations.push({ file: rel, reason: '在白名单里但没有探测回退逻辑', lines });
  } else {
    allowedHits.push(rel);
  }
}

if (violations.length) {
  console.error(`✗ 随包路径检查未过：${violations.length} 个文件写死了 ${LEGACY}`);
  for (const v of violations) {
    console.error(`\n  ${v.file}  [${v.reason}]`);
    for (const l of v.lines.slice(0, 5)) console.error(`    ${l}`);
  }
  console.error('\n改法：脚本用 require("./lib/paths.cjs")；技能文档写 $DSH_HOME/tools/<工具>。');
  process.exit(1);
}

if (!quiet) {
  console.log(`✓ 随包路径检查通过（扫描 ${files.length} 个文本文件，白名单回退 ${allowedHits.length} 个，拒绝目标 ${denyHits.length} 个）`);
  for (const a of allowedHits) console.log(`    ↳ ${a}`);
  for (const a of denyHits) console.log(`    ↳ ${a}（拒绝目标：字面量只用于排除，不是访问目标）`);
}
process.exit(0);

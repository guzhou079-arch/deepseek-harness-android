#!/usr/bin/env node
/**
 * assert-dist-privacy.js —— 发行 payload 隐私**硬门禁**（不修，只判）
 * ============================================================================
 * 判据（命中任意一条 → exit 1，包不许发）：
 *   · 私人称呼出现在 payload 的插件层（词表见 ~/.dsh/privacy-names.json）
 *   · 引语类痕迹：原话引语 —— 进包文件不许带人称与原话（见 rule-comment-hygiene）
 *   · **正向断言缺失**：MUST_HAVE 里的条目标的文件不存在或锚点文本没命中
 *     （只验「不该有的没有」会漏掉「该有的没进去」，而后者包照样能装，谁都不会想到是打包问题）
 *   · **反向断言命中**：MUST_NOT_HAVE 里任何一条规则命中某个条目名
 *     （判的是「strip 该删的确实不在」。规则与 strip-dist-payload.js 共用
 *     scripts/dist-strip-rules.js，不是本文件里手抄的一份清单）
 *   · 结构：`dshhome/profiles/<profile>/cordis.patch.yml` 若在包里且体积 > 2 KB
 *     （那说明运行树里的私人配置被带出去了，不是底包那份骨架 —— 见 STRUCT_RULES 的理由）
 * 为什么单独写一个「只判不改」的脚本：
 *   sanitize-dist-payload.js 负责改，改完必须有个**独立的**判据咬住最终产物 ——
 *   同一个脚本既改又判，改漏了自己也看不出来（2026-11-06：strip 的 profiles 整层白名单
 *   让 7 个私人插件原样进包，而它自己报「干净」）。
 *
 * 豁免（有据可查，不是放水）：
 *   · dshhome/skills/dsh-zhanbu/data/*  —— 签文数据里的古典诗词词句，不是泄漏
 *
 * 用法：
 *   node assert-dist-privacy.js <payload.zip | apk> [--quiet]
 * 退出码：0 = 干净；1 = 有残留；
 *         2 = 用法/读取错误，或**判据表为空**（表空了这道闸只会对任何包点头，
 *             与「判过且全过」在输出上一模一样，所以必须跟通过分开报）
 */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { readZip, readEntry } = require(path.join(__dirname, '..', 'lib', 'ziptool.js'));
const SKIP = require(path.join(__dirname, '..', 'lib', 'privacy-skip.js'));

const argv = process.argv.slice(2);
const input = argv.find((a) => !a.startsWith('--'));
const quiet = argv.includes('--quiet');
if (!input || !fs.existsSync(input)) { console.error('用法：node assert-dist-privacy.js <payload.zip|apk>'); process.exit(2); }

// 私人称呼从仓库外的词表读（$DSH_PRIVACY_NAMES_FILE 或 ~/.dsh/privacy-names.json），
// 与 scan-dist-privacy.py / check-repo-hygiene.sh 共用；不在公开源里写死任何称呼。
function loadPrivacyWordlist() {
  const candidates = [process.env.DSH_PRIVACY_NAMES_FILE, path.join(os.homedir(), '.dsh', 'privacy-names.json')].filter(Boolean);
  for (const f of candidates) {
    if (!fs.existsSync(f)) continue;
    try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { console.error('隐私词表不是合法 JSON：' + f + '（' + e.message + '）'); process.exit(2); }
  }
  console.error('缺少隐私词表（$DSH_PRIVACY_NAMES_FILE 或 ~/.dsh/privacy-names.json）'); process.exit(2);
}
const NAME_POLICY = loadPrivacyWordlist();
const PRIVATE = Array.isArray(NAME_POLICY.private) ? NAME_POLICY.private : [];
const BOUNDED = Array.isArray(NAME_POLICY.bounded) ? NAME_POLICY.bounded : [];
const escName = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const WORDS = [
  // 唤醒词默认值里的称呼只咬这一种精确形态，不按裸词扫（正常视觉词根不误报）。
  ...BOUNDED.map((w) => [new RegExp(escName(w) + '\\s*,\\s*(?:小鲸鱼|DeepSeek)'), '唤醒词里带私人称呼']),
  ...PRIVATE.map((w) => [new RegExp(escName(w), 'g'), '私人称呼']),
  // 引语类痕迹：进包文件不许带人称与原话（见 rule-comment-hygiene）。
  [/用户原[话]/, '注释里带原话引语（进包文件不许带人称与原话）'],
];
// 逐条豁免：路径 → 理由。命中被豁免的词单独计数，结案时打印，避免「以为扫了其实跳过」。
const EXEMPT = [
  [/^dshhome\/skills\/dsh-zhanbu\/data\//, '占卜签文数据（古典诗词词句，非私人痕迹）'],
];
// 结构断言：判「这份文件根本不该以这个形态出现在包里」，不是判词。
// 为什么必须有这条（2026-11-07 实测）：`dshhome/profiles/web/cordis.patch.yml` 现在之所以没进包，
// 靠的是两个**巧合** —— ① overlay 里恰好没有这个路径；② 底包 base-current-175 自带的是 446 B 骨架。
// 规矩里没有任何一条说它不许进包（strip 的白名单是 `skills / cordis.patch.yml / profiles` 整层放行）。
// 而运行树里这份是 40 KB 的私人配置：称呼、模型档位、插件开关、被停用的插件清单全在里面。
// 谁往 build-overlay 里放一份，就等于把这些整包发出去 —— 与 2026-11-06「profiles 整层白名单放行
// 7 个私人插件」是同一个病：**靠白名单挡住，而不是靠断言挡住，白名单改一行就出去了**。
// 阈值取 2 KB：骨架实测 446 B，私人配置实测 40,911 B，中间空一个数量级，不会误伤。
const STRUCT_RULES = [
  {
    rx: /^dshhome\/profiles\/[^/]+\/cordis\.patch\.yml$/,
    max: 2 * 1024,
    why: 'profile 补丁层必须是底包那份骨架；这份是运行树里的私人配置（称呼/模型档位/插件开关），出包就等于公开',
  },
];
// ── 判据来源 ────────────────────────────────────────────────────────────────
// 「该删什么」的真相源不在这份文件里：它与 strip-dist-payload.js 共用 scripts/dist-strip-rules.js。
// 为什么非要共用：两边各抄一份的结局是「删的是一套、验的是另一套」，而最坏的那种漂法是
// 复核这份被清空 —— 「没有规则」和「规则全过」在输出上一模一样，闸天天绿，没人发现。
//
// DSH_DIST_PRIVACY_LISTS 是**只给自测**留的口子（口径同 dist-tools-allow.js 的
// DSH_DIST_TOOLS_ALLOW）：要验「判据表被清空时闸会不会自己叫」，只能造一份空表。
// 绝不能在真文件上改来改去 —— 测试进程一崩，真判据就停在被改坏的状态，
// 那正是这道闸最不能出现的状况。口子只影响本进程读到的那份判据，不改变 strip 的删除行为。
const STRIP_RULES = require('./dist-strip-rules.js');
const LISTS_OVERRIDE = process.env.DSH_DIST_PRIVACY_LISTS
  ? require(path.resolve(process.env.DSH_DIST_PRIVACY_LISTS))
  : null;

// 正向断言：**该有的必须确实在**。
// 为什么要有（2026-11-07）：所有门禁都在验「不该有的没有」，没有一条在验「该有的必须存在」。
// 而这次的失效模式恰好是「该有的没进去，包照样能装、照样签得动、照样能装进手机」——
// mobile.css 那 9 行要是丢了，用户看到的只是 composer 字号从 14px 变回 16px，
// 没有任何人会想到这是打包问题；唤醒词脱敏要是掉了，症状更隐蔽（默认值悄悄变回带私人称呼的旧值）。
// 每条都写清「丢了会看到什么」，下一个读的人不用猜。
const MUST_HAVE = (LISTS_OVERRIDE && Array.isArray(LISTS_OVERRIDE.mustHave)) ? LISTS_OVERRIDE.mustHave : [
  {
    name: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-web-frontend/dist/mobile.css',
    rx: /输入栏字号/,
    why: 'composer 输入栏字号补丁（0.2.2 提到 16px → 压回 14px）。丢了的表现：输入框文字突然变大，没人会怀疑是打包',
  },
  {
    name: 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/dsh-android-console/lib/client.js',
    rx: /wake_words: '小鲸鱼,DeepSeek'/,
    why: '唤醒词默认值必须是脱敏后的形态。丢了说明 overlay 覆盖或 sanitize 定点规则掉链，底包那份带私人称呼的旧值会回来',
  },
  {
    name: 'dshhome/profiles/web/node_modules/dsh-android-console/lib/client.js',
    rx: /wake_words: '小鲸鱼,DeepSeek'/,
    why: '同一份文件在 profiles 层还有一份副本；只清一边是这次事故的邻居（重复副本必须两边一起干净）',
  },
  // 2026-11-07：`dshhome/tools/` 那两条是**恰好相反**的教训 —— 它们属功能，底部白名单规则
  // 把它们当「非可分发 dshhome 种子」整目录删了，于是 dsh-crew 技能（SKILL.md 进包）指向空路径。
  // 只验「不该有的走了没」永远发现不了这种缺失，所以这里补正向断言：这两个必须在包里。
  {
    name: 'dshhome/tools/crew.js',
    rx: /班组成员名册/,
    why: 'dsh-crew 技能的运行时依赖（SKILL.md 里 `node $DSH_HOME/tools/crew.js`）。丢了的表现：技能能加载、跑到调用那步才发现没这个文件，而没人会怀疑是打包',
  },
  {
    name: 'dshhome/tools/crew-selftest.sh',
    rx: /班组工具的回归自测/,
    why: 'crew.js 的回归自测，随工具一起发；缺了等于发了个没法自检的工具',
  },
];

// 必须**不在**包里的文件。判据来源不是「谁记得去删」，而是「strip 删没删成功」的独立复核：
// strip-dist-payload.js 负责删，这里负责在最终产物上咬一口 —— 万一哪天 strip 的规则被改坏、
// 或有人图省事给那条加了 ALLOW，这里会红，而 strip 自己只会报「干净」。
//
// 2026-11-15：pi-ai 的 openai-completions.js 从这里移出。原先要求它「必须不在包里」，
// 可 lazy 入口 import 的就是它 —— 删掉不是「去掉本机补丁」，是发一个解析不了的模块，
// 任何 OpenAI 兼容端点调用即崩。现在反过来要求「必须在，且必须是上游字节」，
// 那条 md5 断言在 make-dist-apk.sh 里，咬的是同一个最终 payload。
//
// 2026-11-21：这张表**不许再手抄**。它从 strip 的规则派生（同一个 dist-strip-rules.js），
// 所以「填回来了、但跟 strip 判的不是一回事」这个坑不会再出现；每条规则能不能真咬住，
// 由 tools/test/dist-privacy.selftest.js 的规则覆盖自查盯着（没有用例的规则等于没上线）。
const MUST_NOT_HAVE = LISTS_OVERRIDE
  ? (typeof LISTS_OVERRIDE.badRules === 'function'
    ? LISTS_OVERRIDE.badRules()
    : (Array.isArray(LISTS_OVERRIDE.BAD) ? LISTS_OVERRIDE.BAD : []))
  : STRIP_RULES.badRules({ keepUserBg: process.env.DSH_KEEP_USER_BG === '1' });
// KEEP 跟着规则一起共用：那两份是我们自己要发的应用内更新日志，strip 放行、复核也必须放行。
// 复核这边不知道 KEEP 的后果不是「判得严」，是**判错了** —— 而误报的结局通常是有人去放宽整条规则。
const DIST_KEEP = new Set(STRIP_RULES.keepList());

// ── 防退化自检 ──────────────────────────────────────────────────────────────
// 为什么放在扫包之前、并且用 exit 2 而不是 exit 1：这道闸唯一能骗过人的方式就是「表没了」。
// 表空了它照样打印「反向断言通过」，因为没有任何规则被违反 —— 空表和全过在输出上没有区别。
// 所以「表为空」必须与「判据通过」在退出码上分开（2 = 没法判，不是判过了）。
// 同一条也管正向断言：一张空的 MUST_HAVE 会打出「正向断言 0/0 全部在位」，同样是假绿。
if (!Array.isArray(MUST_NOT_HAVE) || MUST_NOT_HAVE.length === 0) {
  console.error('✗ 反向断言表为空，等于没有这道闸（MUST_NOT_HAVE = []）。');
  console.error('  它该由 scripts/dist-strip-rules.js 的 BAD 规则派生 —— 谁清空的，去那里补回来；'
    + '补不回来就先找 strip 为什么没有规则，别把这一道静默关掉。');
  process.exit(2);
}
if (!Array.isArray(MUST_HAVE) || MUST_HAVE.length === 0) {
  console.error('✗ 正向断言表为空（MUST_HAVE = []）：包少了什么都不会有人知道，等于是假绿。');
  process.exit(2);
}
// 形态自检：一条反向规则必须是 [RegExp, 非空理由]。正则写成字符串、或整体写成别的东西，
// 都表现为「永远不命中」—— 那跟空表一样是死的，而且更难发现（闸天天绿，其实一次都没咬过）。
{
  const broken = MUST_NOT_HAVE
    .map((r, i) => ({ i, r }))
    .filter(({ r }) => !Array.isArray(r) || !(r[0] instanceof RegExp) || typeof r[1] !== 'string' || !r[1].trim());
  if (broken.length) {
    console.error(`✗ 反向断言表有 ${broken.length} 条形态不对（要 [RegExp, 为什么算问题]）：`);
    for (const { i, r } of broken) console.error(`     [${i}] ${JSON.stringify(r)}`);
    console.error('  形态不对的正则永远不命中 —— 那等于这条规则根本没上线。');
    process.exit(2);
  }
}

// dshhome/tools/ 只认下面这些文件。名单不在本文件里手抄，读 scripts/dist-tools-allow.json
// （唯一真相源，strip / 本文件 / scan-dist-privacy.py 三处共用，理由见那个文件）。
// 反向断言列名而不是列目录：目录级放行会让以后丢进来的私人脚本跟着进包。
const loadDistToolsAllow = require('./dist-tools-allow.js');
const TOOLS_ALLOW = new Set(loadDistToolsAllow());
const TEXT = /\.(?:js|mjs|cjs|jsx|ts|tsx|json|md|txt|yml|yaml|html|htm|css|sh|py)$/i;
const SCAN = /^(?:dshhome|dshroot)\//;

// APK 输入：掏出 assets/payload.zip 落到临时文件（只读，不动原包）
// 认**内容**，不认扩展名：2026-11-06 踩过 —— `base-current-175.apk.new` 不匹配 /\.apk$/，
// 被当成普通 zip 扫，条目命中 0 却照样报绿。判据「里面有没有 assets/payload.zip」。
let zip = input, tmpZip = null;
{
  let outer = null;
  try { outer = readZip(input, { load: false }); } catch (e) {
    console.error('✗ 打不开输入（既不是 zip 也不是 apk）：' + e.message); process.exit(2);
  }
  const hasPayload = outer.some((e) => e.name === 'assets/payload.zip');
  if (hasPayload) {
    tmpZip = path.join(require('node:os').tmpdir(), 'assert-privacy-' + process.pid + '.zip');
    try {
      fs.writeFileSync(tmpZip, execFileSync('unzip', ['-p', input, 'assets/payload.zip'], { maxBuffer: 1 << 30 }));
    } catch (e) {
      console.error('✗ 掏不出 assets/payload.zip：' + e.message); process.exit(2);
    }
    zip = tmpZip;
  } else if (!outer.some((e) => SCAN.test(e.name))) {
    console.error('✗ 输入里既没有 assets/payload.zip，也没有 dshhome/ 或 dshroot/ 条目');
    process.exit(2);
  }
}

const findings = [], exempted = [], structural = [], positive = [], missing = [], unexpectedTools = [], present = [];
const undecidable = [];
let bad = false;   // 正向断言失败也走统一出口：两类问题一起报，别让先报出的一条把后面挡住
let scanned = 0, utf16Rescanned = 0, entryCount = 0;
let plan = null;
let headReader = null;
// 名册读不了 = 判不了（exit 2）。绝不静默退回「按 NUL 判二进制」的老路：
// 那条路正是 r21 三个包全绿出包的原因。
try {
  plan = { ledger: SKIP.loadLedger() };
} catch (e) {
  if (e instanceof SKIP.LedgerError) {
    console.error('✗ 跳过名册不可用，判不了（这一轮什么都没证明）：' + e.message);
    process.exit(2);
  }
  throw e;
}
try {
  const entries = readZip(zip, { load: false });
  entryCount = entries.length;
  // ── 跳过名册 + 双向对账（与两个 python 闸读同一份 scripts/privacy-scan-skip.json） ──
  headReader = SKIP.makeHeadReader(zip);
  plan = SKIP.buildPlan(plan.ledger, entries, headReader.head);
  if (quiet) {
    console.log(`  · 按名册跳过 ${plan.skip.size} 个（名册 ${plan.ledgerPath}，判据是文件名不是 NUL）`);
  } else {
    SKIP.printPlan(plan, console.log);
  }
  // 名册自身的「判不了」（_count 与清单对不上、条目头读不了）照样要说，不能被算成通过
  for (const u of plan.undecidable) undecidable.push(u);
  for (const e of entries) {
    if (!SCAN.test(e.name) || !TEXT.test(e.name)) continue;
    scanned++;
    let buf;
    try {
      buf = readEntry(zip, e);
    } catch (err) {
      undecidable.push(`${e.name} 读不了（${err.name}）`);
      continue;
    }
    // 2026-11-23 r21：原来是 `if (text.includes('\u0000')) { skippedBin++; continue; }` ——
    // 二进制伪装成文本扩展名就静默放过，UTF-16 存的 JSON 整条逃掉（前 1 KiB 必有 NUL）。
    // 现在文本扩展名永远扫：带 NUL 就按 UTF-8 + UTF-16 各解一遍，都解不开 → 判不了。
    const texts = SKIP.decodeCandidates(buf);
    if (texts.length === 0) {
      undecidable.push(`${e.name} 是文本扩展名却解不开（UTF-8/UTF-16 都失败）`);
      continue;
    }
    if (buf.subarray(0, SKIP.HEAD_BYTES).includes(0)) utf16Rescanned++;
    for (const text of texts) {
      for (const [re, why] of WORDS) {
        re.lastIndex = 0;
        if (!re.test(text)) continue;
        const lines = text.split('\n');
        for (let i = 0; i < lines.length; i++) {
          re.lastIndex = 0;
          if (!re.test(lines[i])) continue;
          const ex = EXEMPT.find(([rx]) => rx.test(e.name));
          const rec = { name: e.name, line: i + 1, why, snippet: lines[i].trim().slice(0, 120) };
          if (ex) exempted.push({ ...rec, reason: ex[1] }); else findings.push(rec);
        }
      }
    }
  }
  // 正向断言：按条目名精确取（不靠全表扫），缺文件/缺锚点都要出声
  const byName = new Map(entries.map((e) => [e.name, e]));
  for (const r of MUST_HAVE) {
    const e = byName.get(r.name);
    if (!e) { missing.push({ ...r, reason: '条目不存在' }); continue; }
    let text = '';
    try { text = readEntry(zip, e).toString('utf8'); } catch { text = ''; }
    if (text.includes('\u0000')) text = '';
    if (!text) { missing.push({ ...r, reason: '读不出文本内容' }); continue; }
    const n = text.split('\n').filter((l) => { r.rx.lastIndex = 0; return r.rx.test(l); }).length;
    if (n === 0) missing.push({ ...r, reason: '锚点文本 0 命中' }); else positive.push({ name: r.name, hits: n, why: r.why });
  }
  // 反向断言（文件级）：逐条目按 strip 的规则比对**条目名**，判「strip 该删的确实不在」。
  // 匹配口径与 strip 的 matchBad 一致：先放行（ALLOW / KEEP），再看规则，先命中先报。
  // 写在这里而不是复用 byName：这是「文件在不在」的判据，跟正向断言的取文件读内容不是一件事。
  for (const e of entries) {
    if (TOOLS_ALLOW.has(e.name) || DIST_KEEP.has(e.name)) continue;
    // lastIndex 归零：规则里没有 /g，但共用规则表的东西不止这一处，别把状态带进下一条。
    const hit = MUST_NOT_HAVE.find(([re]) => { re.lastIndex = 0; return re.test(e.name); });
    if (hit) present.push({ name: e.name, why: hit[1], rx: String(hit[0]) });
  }
  // 结构断言独立走一遍全部条目（不限文本扩展名：这份文件是 .yml，但判的是体积）
  for (const e of entries) {
    for (const r of STRUCT_RULES) {
      if (!r.rx.test(e.name) || e.usize <= r.max) continue;
      structural.push({ name: e.name, size: e.usize, max: r.max, why: r.why });
    }
  }
  // dshhome/tools/ 反向断言：名单见 dist-tools-allow.json，名单之外的一律算混进来。
  // 与正向断言互补 —— 正向管「该在的在不在」，这条管「不该在这儿的有没有混进来」。
  for (const e of entries) {
    if (e.name.startsWith('dshhome/tools/') && !TOOLS_ALLOW.has(e.name)) unexpectedTools.push(e.name);
  }
} catch (e) {
  console.error('✗ 读不了 payload：' + e.message); process.exit(2);
} finally {
  if (headReader) headReader.close();
  if (tmpZip) { try { fs.unlinkSync(tmpZip); } catch {} }
}

// 空扫描绝不等于干净：认错输入形态那次就是 0 条目报绿。宁可判死也不给假绿灯。
if (scanned === 0) {
  console.error('✗ 扫描到 0 个文本条目 —— 输入形态判错或载荷不可读，按不通过处理');
  process.exit(2);
}
// 名册对账不通过 = 红。三种都是「跳过这件事出了静默」的具体形态：
// 死条目（登记不再保护任何东西）、名册过期（正文塞进了被跳过的文件名）、
// 漏登记（有 NUL 却没登记 —— 要么漏扫、要么该补登记）。
const reconcile = SKIP.planIssues(plan);
if (!quiet) {
  console.log(`  扫描 ${path.basename(input)}：文本条目 ${scanned}，按名册跳过 ${plan.skip.size} 个，`
    + `UTF-16 复扫 ${utf16Rescanned} 个（名册 ${plan.ledgerPath}）`);
  for (const x of exempted) console.log(`  · 豁免 ${x.name}:${x.line}  ${x.reason}`);
}
if (reconcile.length) {
  console.error(`  ❌ 跳过名册对账不通过：${reconcile.length} 条`
    + `（死条目 ${plan.dead.length} / 名册过期 ${plan.stale.length} / 漏登记 ${plan.unregistered.length}）`);
  console.error('     处置：名册和包必须一一对上。删条目 = 那个文件重新被扫；'
    + '加条目 = 声明「按定义它不是正文」；登记了却不再像二进制，说明有人把正文塞进了那个名字。');
  bad = true;
}
if (structural.length) {
  console.error(`  ❌ 出包结构不通过：${structural.length} 处「靠白名单挡住、没靠断言挡住」的东西`);
  for (const s of structural) {
    console.error(`     - ${s.name}`);
    console.error(`       ${s.size.toLocaleString('en-US')} B > 阈值 ${s.max.toLocaleString('en-US')} B`);
    console.error(`       为什么算问题：${s.why}`);
  }
  console.error('     处置：从 build-overlay 里拿掉这份（底包自带 446 B 骨架，本来就进不去），'
    + '不要「改成通用文案后再发」—— 那只是把痕迹抹掉，下一个人还会往同一个位置写。');
  process.exit(1);
}
if (missing.length) {
  console.error(`  ❌ 正向断言不通过：${missing.length} 条「该有的」没在包里`);
  for (const m of missing) {
    console.error(`     - ${m.name}`);
    console.error(`       ${m.reason}（锚点 ${m.rx}）`);
    console.error(`       丢了会看到什么：${m.why}`);
  }
  console.error('     处置：查 patch 阶段有没有真的改写这个条目（看 payload-patch 的 added/改写计数），'
    + '不要靠「产物看起来一样」判断 —— 补丁没生效和补丁生效但结果相同，肉眼看不出区别。');
  bad = true;
}
if (present.length) {
  console.error(`  ❌ 反向断言（文件级）不通过：${present.length} 个「不该在包里」的文件还在`
    + `（规则 ${MUST_NOT_HAVE.length} 条 × 条目 ${entryCount} 个）`);
  for (const r of present) {
    console.error(`     - ${r.name}`);
    console.error(`       ${r.why}   │ 命中规则 ${r.rx}`);
  }
  console.error('     处置：查 strip-dist-payload.js 里对应的 BAD 规则是否被人加进 ALLOW/KEEP，'
    + '或这条规则的正则被改窄。别用「这文件看着没什么用」判断 —— 判据是「它属不属于上游字节」。'
    + '两边共用 scripts/dist-strip-rules.js，改判据要改那一份。');
  bad = true;
}
if (unexpectedTools.length) {
  console.error(`  ❌ dshhome/tools 里有多余条目：${unexpectedTools.length} 个不在白名单里`);
  for (const n of unexpectedTools) console.error(`     - ${n}`);
  console.error('     为什么算问题：tools/ 是技能运行时目录，白名单只认 crew.js 与 crew-selftest.sh；'
    + '多出来的东西会跟着包发给用户。要发新工具就同时改三处：strip 的 ALLOW、'
    + 'scan-dist-privacy 的 tools_allow、这里的 TOOLS_ALLOW。');
  bad = true;
}
if (findings.length) {
  console.error(`  ❌ 隐私门禁不通过：${findings.length} 处私人称呼残留`);
  const byFile = new Map();
  for (const f of findings) byFile.set(f.name, [...(byFile.get(f.name) || []), f]);
  for (const [name, list] of byFile) {
    console.error(`     - ${name}`);
    for (const f of list) console.error(`         :${f.line}  ${f.why}  │ ${f.snippet}`);
  }
  bad = true;
}
if (bad) process.exit(1);
if (undecidable.length) {
  console.error(`  ✗ 判不了 ${undecidable.length} 条（读不了 / 解不开 —— 不是放行，是没看）：`);
  for (const u of undecidable.slice(0, 40)) console.error(`     ${u}`);
  if (undecidable.length > 40) console.error(`     …还有 ${undecidable.length - 40} 条`);
  console.error('  结论：无法判定（exit 2）—— 门禁没看过的东西不许算通过');
  process.exit(2);
}
if (!quiet) {
  console.log(`  ✓ 反向断言通过：无私人称呼/引语残留（豁免 ${exempted.length} 处），结构断言 ${STRUCT_RULES.length} 条通过`);
  console.log(`  ✓ 反向断言（文件级）${MUST_NOT_HAVE.length} 条规则 × ${entryCount} 个条目全未命中`
    + '（规则与 strip-dist-payload.js 共用同一份）');
  for (const p of positive) console.log(`  ✓ 正向断言命中 ${p.hits} 处 │ ${p.name.replace(/^.*node_modules\//, '')}`);
  console.log(`  ✓ 正向断言 ${positive.length}/${MUST_HAVE.length} 条全部在位（该有的确实在）`);
  console.log(`  ✓ 跳过名册对账通过：${plan.skip.size} 条登记与包一一对上（死条目 0 / 名册过期 0 / 漏登记 0）`);
}
process.exit(0);

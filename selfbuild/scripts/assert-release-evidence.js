#!/usr/bin/env node
/**
 * assert-release-evidence.js —— 发布证据链闸
 *
 * 为什么要有这道闸：出包成功会写一份收据（`selfbuild/out/release-*.json`），
 * 里面有 apk 的绝对路径与 sha256、版本号、清单 sha 等等。收据存在的意义是
 * 「事后能证明这个包就是当时打出来的那个包」。但只要没人核对，收据就会慢慢
 * 退化成一堆好看的 JSON：产物被清理掉、sha 对不上、指针指向已删的档案，
 * 而每一道现有的闸都照样绿 —— 因为没有任何闸的判据对象包含 out/。
 *
 * 三种结局，出口码按全工程口径：
 *   0 = 通过：每一份能查的收据都查过了，且都自洽
 *   1 = 违规：证据链断了（产物没了且没有上架副本、sha 不符、收据坏了、台账欠账新增）
 *   2 = 无法判定：判据对象不在（out/ 不存在、一份收据都没有、台账读不到）
 *
 * 为什么「一份收据都没有」必须是 2 而不是 0：out/ 被 .gitignore 整块忽略，
 * 新克隆里一份收据都没有。那时候「没发现坏收据」和「检查通过」长得一模一样，
 * 而它们差得远 —— 前者是这道闸什么也没看过。三态口径就是为了让这两件事
 * 在退出码上分开。
 *
 * 收据分两种：
 *   · kind=artifact（档案）：一次出包的完整记录，apk/apkSha256/版本/清单 sha 都在
 *   · kind=current（指针）：只有 artifact 字段指向某份档案 + artifactSha256
 *
 * 产物「还在不在」是三态，不是二态：
 *   · 本地在        → 算 sha256 与收据比
 *   · 本地没了，但 `<apk>.published.json` 在 → GitHub 是权威副本，查它的 sha 与收据比
 *   · 两者都没有    → 红。产物没了、上架证据也没有，这份收据已经不可验证
 *
 * 已知欠账写进 release-evidence-baseline.json，只许变短：
 *   · 基线里有的欠账消失后基线还留着 → 红（该销号，否则基线变成永久遮罩）
 *   · 出现基线里没有的新欠账        → 红
 * 跟 manifest-entry-baseline.json 是同一套思路：期望值住在判据之外，才有痕迹。
 *
 * 测试钩子（只在自测里用，未设时行为逐字节不变）：
 *   DSH_RELEASE_OUT      —— 换掉 out/ 目录
 *   DSH_RELEASE_BASELINE —— 换掉基线文件
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const SB = path.resolve(__dirname, '..');
const OUT = process.env.DSH_RELEASE_OUT
  ? path.resolve(process.env.DSH_RELEASE_OUT)
  : path.join(SB, 'out');
const LEDGER = path.join(OUT, 'EMITTED-CODES.txt');
const BASELINE = process.env.DSH_RELEASE_BASELINE
  ? path.resolve(process.env.DSH_RELEASE_BASELINE)
  : path.join(__dirname, 'release-evidence-baseline.json');

const argv = process.argv.slice(2);
const KNOWN = new Set(['--verbose', '--self-test', '--quiet']);
const unknown = argv.filter((a) => !KNOWN.has(a));
if (unknown.length > 0) {
  // 不认识的参数不许收下 —— 收下就等于「以为开了 --verbose 其实没开」，
  // 而那种错觉会让人把默认那一行结论当成逐条证据看过。
  console.error(`✗ 不认识的参数：${unknown.join(' ')}\n  只认 ${[...KNOWN].join(' / ')}`);
  process.exit(2);
}
const VERBOSE = argv.includes('--verbose');
const QUIET = argv.includes('--quiet');

// 自测跑在子进程里（自己 spawn 自己，用 DSH_RELEASE_OUT/DSH_RELEASE_BASELINE 指到夹具），
// 这样验的就是真闸的判据，而不是一段跟闸平行维护的复制品 —— 复制品绿了不代表闸会红。
if (argv.includes('--self-test')) selfTest();

const problems = [];   // 违规（exit 1）
const unknowns = [];   // 无法判定（exit 2）
const bad = (s) => problems.push(s);
const unknownMsg = (s) => unknowns.push(s);

const stats = { archive: 0, pointer: 0, local: 0, published: 0, debts: 0, orphans: 0 };
const detail = [];     // --verbose 用，逐条

// —— 收据里的 apk 是绝对路径（make-dist-apk.sh 写的是 /storage/emulated/0/...）。
// 相对路径也认，但按 out/ 解析 —— 这条分支是给将来的写法留的，不是给现在这棵树。
function resolveArtifact(p) {
  if (!p) return null;
  return path.isAbsolute(p) ? p : path.join(OUT, p);
}

function sha256File(p) {
  const h = crypto.createHash('sha256');
  h.update(fs.readFileSync(p));
  return h.digest('hex');
}

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

// —— 台账解析：`<code> <name> <status> <说明>`，注释行 `#` 跳过。
// 「已发」是台账自己的说法；这道闸不管它当初怎么标的，只问「有没有上架证据」。
// 名不副实那件事（出包成功就标已发）在别处修，这里只做核对。
function parseLedger(text) {
  const rows = [];
  const junk = [];   // 非注释但认不出的行：可能是「已发」，放过它等于放过这条判据
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^(\d+)\s+(\S+)\s+(已发|未发|作废)(?=\s|$)/);
    if (!m) {
      junk.push(`第 ${i + 1} 行：${line.slice(0, 60)}`);
      continue;
    }
    rows.push({ code: Number(m[1]), name: m[2], status: m[3], raw: line });
  }
  return { rows, junk };
}

const codeFromName = (s) => {
  const m = s.match(/code(\d+)/);
  return m ? Number(m[1]) : null;
};

// 路径比对一律先过 realpath：收据里写的是 /storage/emulated/0/...，而命令行里常写
// /sdcard/...（同一棵树的别名）。字面比会把同一份产物算成两个，于是「有人认领」
// 也报成孤儿 —— 那种假红最消耗信任。
function norm(p) {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
}

// —— ① 判据对象在不在
if (!fs.existsSync(OUT)) {
  unknownMsg(`收据目录不在：${OUT}\n  out/ 被 .gitignore 整块忽略，新克隆里不会有它 —— 这时「没有坏收据」不等于「检查通过」`);
} else {
  const all = fs.readdirSync(OUT);
  const receiptNames = all.filter((n) => /^release-.*\.json$/.test(n)).sort();
  if (receiptNames.length === 0) {
    unknownMsg(`收据目录里一份 release-*.json 都没有：${OUT}\n  这道闸没有判据对象，无法判定（不是通过）`);
  }
}
if (unknowns.length > 0) {
  for (const u of unknowns) console.error(`✗ 无法判定：${u}`);
  process.exit(2);
}

// —— ① 逐份解析
const receipts = [];
for (const name of fs.readdirSync(OUT).filter((n) => /^release-.*\.json$/.test(n)).sort()) {
  const file = path.join(OUT, name);
  try {
    const j = readJson(file);
    receipts.push({ name, file, j });
  } catch (e) {
    // 坏掉的 JSON 不是「没有证据」，是「证据坏了」：它占着这个名字，
    // 却再也答不出当时打的是哪个包。这类必须红，不能混进 2。
    bad(`收据坏了：${name}（${e.message}）`);
  }
}

const archives = receipts.filter((r) => r.j && r.j.kind === 'artifact');
const pointers = receipts.filter((r) => r.j && r.j.kind === 'current');
for (const r of receipts) {
  if (r.j && r.j.kind !== 'artifact' && r.j.kind !== 'current') {
    bad(`认不出的收据类型：${r.name}（kind=${JSON.stringify(r.j.kind)}）—— 这份收据谁都不知道怎么核`);
  }
}
stats.archive = archives.length;
stats.pointer = pointers.length;

// —— ② 档案收据的产物三态
const missingArtifacts = new Map();   // 收据文件名 → { tag, apkName }
for (const r of archives) {
  const j = r.j;
  const apkPath = resolveArtifact(j.apk);
  const apkName = apkPath ? path.basename(apkPath) : '（收据里没有 apk 字段）';
  const code = j.versionCode === undefined ? codeFromName(r.name) : j.versionCode;
  const tag = `code${code === null ? '?' : code} ${j.versionName || '?'}`;
  if (!apkPath) {
    bad(`${r.name}：${tag} 没写 apk 路径 —— 收据里没有产物指向，无法核对`);
    continue;
  }
  if (fs.existsSync(apkPath)) {
    let got;
    try {
      got = sha256File(apkPath);
    } catch (e) {
      bad(`${r.name}：产物读不了 ${apkName}（${e.code || e.message}）—— 算不出 sha 就没法证明它是当时那个包`);
      continue;
    }
    if (got !== j.apkSha256) {
      bad(`${r.name}：产物 sha 不符 ${apkName}（收据 ${String(j.apkSha256).slice(0, 12)}… ≠ 实算 ${got.slice(0, 12)}…）`);
    } else {
      stats.local += 1;
      detail.push(`· ${r.name} ${tag} → 本地产物 sha 相符`);
    }
    continue;
  }
  const pubPath = `${apkPath}.published.json`;
  if (fs.existsSync(pubPath)) {
    let pj;
    try {
      pj = readJson(pubPath);
    } catch (e) {
      bad(`${r.name}：上架证据坏了 ${path.basename(pubPath)}（${e.message}）`);
      continue;
    }
    if (!pj || !pj.apkSha256) {
      bad(`${r.name}：上架证据没写 apkSha256（${path.basename(pubPath)}）—— 它证明不了这个包`);
    } else if (pj.apkSha256 !== j.apkSha256) {
      bad(`${r.name}：上架副本 sha 与收据不符 ${apkName}（收据 ${String(j.apkSha256).slice(0, 12)}… ≠ 上架 ${String(pj.apkSha256).slice(0, 12)}…）`);
    } else {
      stats.published += 1;
      detail.push(`· ${r.name} ${tag} → 本地无产物，上架副本 sha 相符（assetId ${pj.assetId === undefined ? '?' : pj.assetId}）`);
    }
    continue;
  }
  // 两样都没有 = 这份收据已经不可验证。这里只登记，不立刻判红 ——
  // 因为它可能是基线里登记过的历史欠账，判红放在对完基线之后（④ 也一样）。
  missingArtifacts.set(r.name, { tag, apkName });
}

// —— ③ 指针收据：artifact 指向的档案必须在，且 artifactSha256 要对
for (const r of pointers) {
  const j = r.j;
  const code = j.versionCode === undefined ? codeFromName(r.name) : j.versionCode;
  const tag = `code${code === null ? '?' : code} ${j.versionName || '?'}`;
  if (!j.artifact) {
    bad(`${r.name}：${tag} 指针没写 artifact`);
    continue;
  }
  const target = path.join(OUT, j.artifact);
  // 指针只该指向 out/ 里的档案。`../` 能把判据对象挪到别处去 —— 那样这道闸
  // 就成了「任意文件的 sha 校验」，而它声称的是「当前版本是哪份收据」。
  const outReal = fs.realpathSync(OUT);
  const targetDir = (() => {
    try {
      return fs.realpathSync(path.dirname(target));
    } catch {
      return path.dirname(target);
    }
  })();
  if (targetDir !== outReal) {
    bad(`${r.name}：${tag} 指针指向 out/ 之外（${j.artifact}）—— 当前版本的档案必须住在收据目录里`);
    continue;
  }
  if (!fs.existsSync(target)) {
    bad(`${r.name}：${tag} 指向的档案不在（${j.artifact}）—— 指针指着空处，等于没有当前版本`);
    continue;
  }
  let got;
  try {
    got = sha256File(target);
  } catch (e) {
    bad(`${r.name}：档案读不了 ${j.artifact}（${e.code || e.message}）`);
    continue;
  }
  if (got !== j.artifactSha256) {
    bad(`${r.name}：${tag} 的 artifactSha256 与档案不符（收据 ${String(j.artifactSha256).slice(0, 12)}… ≠ 实算 ${got.slice(0, 12)}…）`);
    continue;
  }
  // 指针还自带一份 apkSha256：它和档案里那份必须是同一个值，否则「当前版本是谁」
  // 就有两个答案，而读指针的人只会看到其中一个。
  try {
    const aj = readJson(target);
    if (j.apkSha256 && aj.apkSha256 && j.apkSha256 !== aj.apkSha256) {
      bad(`${r.name}：${tag} 指针的 apkSha256 与档案不符（指针 ${String(j.apkSha256).slice(0, 12)}… ≠ 档案 ${String(aj.apkSha256).slice(0, 12)}…）`);
      continue;
    }
  } catch (e) {
    bad(`${r.name}：档案解析不了 ${j.artifact}（${e.message}）`);
    continue;
  }
  detail.push(`· ${r.name} ${tag} → 指针与档案一致（${j.artifact}）`);
}

// —— ④ 台账「已发」必须有上架证据
// 上架证据 = out/ 里任一份 `*.published.json`，其 versionCode（没有就从文件名解析）等于该号。
const publishedCodes = new Set();
for (const n of fs.readdirSync(OUT)) {
  if (!n.endsWith('.published.json')) continue;
  let code = null;
  try {
    const j = readJson(path.join(OUT, n));
    if (j && j.versionCode !== undefined) code = Number(j.versionCode);
  } catch {
    // 上架证据自己坏了：这里不重复报，② 会在对应收据那一侧点名；
    // 对台账来说它只是「不能当证据」，按缺证据处理即可。
  }
  if (code === null) code = codeFromName(n);
  if (code !== null) publishedCodes.add(code);
}

let shippedCodes = null;
if (fs.existsSync(LEDGER)) {
  try {
    const { rows, junk } = parseLedger(fs.readFileSync(LEDGER, 'utf8'));
    if (junk.length > 0) {
      // 认不出的行不能默默跳过：它可能就是一条「已发」，跳过它等于让这条判据漏一个号。
      // 报红而不是报 2：台账读得到，只是里面有写坏的行 —— 这是账本本身的问题。
      bad(`台账里有 ${junk.length} 行认不出来（${junk.slice(0, 3).join('；')}${junk.length > 3 ? ' …' : ''}）—— 认不出的行可能正是「已发」，不能默默跳过`);
    }
    if (rows.length === 0) {
      unknownMsg(`台账里没有可解析的行：${path.relative(OUT, LEDGER)}（格式变了？）`);
    } else {
      shippedCodes = rows.filter((r) => r.status === '已发').map((r) => r.code);
    }
  } catch (e) {
    unknownMsg(`台账读不了：${path.relative(OUT, LEDGER)}（${e.code || e.message}）`);
  }
} else {
  unknownMsg(`台账不在：${path.relative(OUT, LEDGER)} —— 没有「已发」的说法就核不了上架证据`);
}
if (unknowns.length > 0) {
  for (const u of unknowns) console.error(`✗ 无法判定：${u}`);
  process.exit(2);
}

const ledgerUnproven = new Set();
for (const code of shippedCodes) {
  if (!publishedCodes.has(code)) ledgerUnproven.add(code);
}

// —— ⑤ 反向覆盖：out/ 里每个实物都必须有人认领
//
// 这一条是给「分母」上锁的。前面几条的分母都是「扫到几份收据」，而收据是被审对象 ——
// 它自己决定分母，撕掉一页账本，审计照样通过：把一份收据删了，产物还躺在 out/ 里，
// 闸只会少看一份，结论照旧打 ✓。上一轮就是栽在这里（删已验过的收据 → 绿；
// 删欠账里的收据 → 反而红「该销号」）。
//
// 所以反过来问一次：out/ 里的每个 APK、每份上架证据，分别是哪份收据说的？
// 说不上来的就是孤儿 —— 它可能是真发出去的包（GitHub 官方 asset 常常就是这么来的），
// 而闸对它一无所知。分母从此是 out/ 里的实物，不是收据数。
const coveredApks = new Set();
const coveredApkNames = new Set();
for (const r of archives) {
  const p = resolveArtifact(r.j.apk);
  if (!p) continue;
  coveredApks.add(norm(p));
  coveredApkNames.add(path.basename(p));
}
// 两头都要试：产物还在的走 realpath 比绝对路径，产物已被清掉的（只剩上架证据那种）
// 拿 realpath 也没用 —— 那时只能认文件名。出包产物名带 code 和时间戳，天然唯一，
// 按名字认不会串；反过来只按名字比又挡不住「同名不同目录」的歧义，所以两条都留。
const claimed = (p) => coveredApkNames.has(path.basename(p)) || coveredApks.has(norm(p));

const outEnts = fs.readdirSync(OUT, { withFileTypes: true });
// 软链也算实物：它照样占着一个 out/ 里的名字、照样能被人拿走装到手机上。
// 只认正规文件的话，ln -s 一个来历不明的包进来就能躲过这条判据。
const isArtifact = (d) => d.isFile() || d.isSymbolicLink();
const orphanApks = new Set();
for (const d of outEnts) {
  if (!isArtifact(d) || !d.name.endsWith('.apk')) continue;
  if (!claimed(path.join(OUT, d.name))) orphanApks.add(d.name);
}

const orphanPublished = new Set();
for (const d of outEnts) {
  if (!isArtifact(d) || !d.name.endsWith('.published.json')) continue;
  // 这份上架证据证明的是「同名去掉后缀那个 APK」。得有人认领那个 APK，它才算被核过 ——
  // 否则它就是一份没人读的凭据：GitHub 上是权威副本，可本机的收据里没有它对应的出包记录。
  const apkName = d.name.slice(0, -'.published.json'.length);
  if (!claimed(path.join(OUT, apkName))) orphanPublished.add(d.name);
}

// —— 基线：只许变短
let baseline = { missingArtifacts: [], ledgerUnproven: [], unaccountedApks: [], unaccountedPublished: [] };
if (fs.existsSync(BASELINE)) {
  try {
    const b = readJson(BASELINE);
    const pick = (v, key) => (Array.isArray(v) ? v.map((x) => (typeof x === 'object' && x !== null ? x[key] : x)) : []);
    baseline = {
      missingArtifacts: pick(b.missingArtifacts, 'receipt'),
      ledgerUnproven: pick(b.ledgerUnproven, 'code'),
      unaccountedApks: pick(b.unaccountedApks, 'file'),
      unaccountedPublished: pick(b.unaccountedPublished, 'file'),
    };
    // 基线自己也是账本：加条目忘了改数字，等于悄悄扩容而没人看见。
    // 这里只核数字对不对，不核条目内容 —— 内容对不对由下面的欠账比对回答。
    const c = b._count;
    if (c && typeof c === 'object') {
      for (const k of ['missingArtifacts', 'ledgerUnproven', 'unaccountedApks', 'unaccountedPublished']) {
        if (c[k] !== undefined && Number(c[k]) !== baseline[k].length) {
          bad(`基线账本数字对不上：_count.${k}=${c[k]}，实际 ${baseline[k].length} 条 —— 加欠账要同时改数字`);
        }
      }
    }
  } catch (e) {
    unknownMsg(`基线读不了：${path.relative(SB, BASELINE)}（${e.message}）—— 不知道哪些是已知欠账`);
  }
}
if (unknowns.length > 0) {
  for (const u of unknowns) console.error(`✗ 无法判定：${u}`);
  process.exit(2);
}
const baseArtifacts = new Set(baseline.missingArtifacts);
const baseLedger = new Set(baseline.ledgerUnproven);
const baseOrphanApks = new Set(baseline.unaccountedApks);
const baseOrphanPublished = new Set(baseline.unaccountedPublished);

for (const [name, info] of missingArtifacts) {
  if (!baseArtifacts.has(name)) {
    // 新断的链：产物与上架证据都没了，报错里要能直接看出是哪个号、哪个包。
    bad(`${name}：${info.tag} 的产物既不在本地、也没有上架证据 —— ${info.apkName}`);
  } else {
    detail.push(`· ${name} ${info.tag} → 产物与上架证据都不在（已知欠账，基线）`);
  }
}
for (const name of baseArtifacts) {
  if (!missingArtifacts.has(name)) {
    bad(`基线该销号：${name} 已经不再缺产物（或收据已不存在）—— 基线留着它就变成永久遮罩，请删掉这条`);
    stats.debts += 1;   // 该销号也算一条待处理，结论行里看得见
  } else {
    stats.debts += 1;
  }
}
for (const code of ledgerUnproven) {
  if (!baseLedger.has(code)) {
    bad(`台账欠账（基线里没有）：code${code} 标着「已发」，但 out/ 里没有它的上架证据`);
  } else {
    stats.debts += 1;
  }
}
for (const code of baseLedger) {
  if (!ledgerUnproven.has(code)) {
    bad(`基线该销号：code${code} 已经有上架证据（或台账已不是「已发」）—— 删掉这条，别让它遮住下次的真欠账`);
    stats.debts += 1;
  }
}
for (const code of ledgerUnproven) {
  if (baseLedger.has(code)) detail.push(`· code${code} 台账「已发」无上架证据 → 已知欠账（基线）`);
}

// 孤儿产物 / 孤儿上架证据：同样是「只许变短」的账
for (const name of orphanApks) {
  if (!baseOrphanApks.has(name)) {
    bad(`产物没有收据认领：${name} —— out/ 里有这个包，但没有一份档案收据点名说它是哪次出包打出来的。删掉收据不能让产物消失`);
  } else {
    stats.debts += 1;
    stats.orphans += 1;
    detail.push(`· ${name} → 孤儿产物（已知欠账，基线）`);
  }
}
for (const name of baseOrphanApks) {
  if (!orphanApks.has(name)) {
    bad(`基线该销号：${name} 已经被某份收据认领（或文件已不在）—— 删掉这条`);
    stats.debts += 1;
  }
}
for (const name of orphanPublished) {
  if (!baseOrphanPublished.has(name)) {
    bad(`上架证据没有收据认领：${name} —— 它是 GitHub 权威副本的凭据，但本机没有对应的出包收据，闸核不到它证明的那个包`);
  } else {
    stats.debts += 1;
    stats.orphans += 1;
    detail.push(`· ${name} → 孤儿上架证据（已知欠账，基线）`);
  }
}
for (const name of baseOrphanPublished) {
  if (!orphanPublished.has(name)) {
    bad(`基线该销号：${name} 已经有收据认领（或文件已不在）—— 删掉这条`);
    stats.debts += 1;
  }
}

// —— 收尾
const summary = `档案 ${stats.archive} · 指针 ${stats.pointer} · 上架 ${stats.published} · 本地 ${stats.local} · 欠账 ${stats.debts} 条 · 孤儿 ${stats.orphans}`;
if (VERBOSE) {
  for (const d of detail) console.log(d);
}
if (problems.length === 0) {
  if (!QUIET) console.log(`✓ 发布证据链完整（${summary}）`);
  process.exit(0);
}
console.error(`✗ 发布证据链断了：${problems.length} 处`);
if (!QUIET) for (const p of problems) console.error(`  ${p}`);
console.error(`  （${summary}）`);
process.exit(1);

// ============================================================================
// 自测
//
// 做法：在 selfbuild/work/ 下造几套临时 out/，用 DSH_RELEASE_OUT/DSH_RELEASE_BASELINE
// 指过去，spawn 自己（不带 --self-test），验真闸的退出码和点名。
// 不用「复制一份判据来跑」的路子 —— 复制品和正文会各自漂移，复制品绿了不代表闸会红。
//
// 每个用例只造它需要的那点东西，验完整体删掉：留一半的夹具会让下一次全量自测
// 扫到不该有的收据，那是最难查的一种假红。
// ============================================================================

function selfTest() {
  const tmp = path.join(SB, 'work', `.zz-release-evidence-selftest-${process.pid}`);
  let pass = 0;
  let fail = 0;
  const seen = [];

  function check(name, cond, detail) {
    if (cond) {
      pass += 1;
      console.log(`✓ ${name}`);
    } else {
      fail += 1;
      seen.push(name);
      console.error(`✗ ${name}${detail ? ` —— ${detail}` : ''}`);
    }
  }

  function runGate(outDir, baselinePath, extra = []) {
    const r = spawnSync(process.execPath, [__filename, ...extra], {
      env: { ...process.env, DSH_RELEASE_OUT: outDir, DSH_RELEASE_BASELINE: baselinePath },
      encoding: 'utf8',
    });
    return { rc: r.status, out: r.stdout || '', err: r.stderr || '' };
  }

  function caseDir(name) {
    const d = path.join(tmp, name);
    fs.mkdirSync(d, { recursive: true });
    return d;
  }

  // 一套最小但完整的夹具：一份档案收据 + 一个产物 + 可选的产物上架证据 + 台账。
  function build(dir, opt = {}) {
    const code = opt.code === undefined ? 900 : opt.code;
    const version = opt.version || '9.9.9';
    const stem = `DeepSeekHarness-v${version}-code${code}-20260101-000000-1-dist.apk`;
    const apk = path.join(dir, stem);
    const bytes = Buffer.from(`fixture apk ${code}\n`);
    const realSha = crypto.createHash('sha256').update(bytes).digest('hex');
    if (opt.apk !== 'absent') fs.writeFileSync(apk, bytes);
    const receiptName = `release-v${version}-code${code}.json`;
    const rec = {
      schema: 1,
      kind: 'artifact',
      ok: true,
      apk,
      apkSha256: opt.recordSha || realSha,
      versionName: version,
      versionCode: code,
    };
    fs.writeFileSync(path.join(dir, receiptName), opt.receiptRaw || JSON.stringify(rec, null, 2));
    if (opt.published) {
      fs.writeFileSync(
        `${apk}.published.json`,
        JSON.stringify({ schema: 1, kind: 'published', ok: true, apkSha256: opt.publishedSha || realSha, assetId: 42 }, null, 2),
      );
    }
    if (opt.ledger !== false) {
      const rows = opt.ledgerRows || [`${code} ${version} 已发 dist 出货 20260101-000000`];
      fs.writeFileSync(path.join(dir, 'EMITTED-CODES.txt'), `# 夹具台账\n# 已发 —— 真发到用户手里过。\n${rows.join('\n')}\n`);
    }
    return { apk, receiptName, realSha };
  }

  function writeBaseline(dir, obj) {
    const p = path.join(dir, 'baseline.json');
    fs.writeFileSync(p, JSON.stringify(obj, null, 2));
    return p;
  }

  function buildPointer(dir, opt = {}) {
    const code = opt.code === undefined ? 901 : opt.code;
    const version = opt.version || '9.9.9';
    const artifactName = `release-v${version}-code${code}-20260101-000000-1.json`;
    // 指针指向的那份档案本身也是一份档案收据，会被 ② 扫到 ——
    // 所以夹具必须把它的产物也造出来，否则「指针用例」会顺带红一条与指针无关的。
    const apkPath = path.join(dir, `art-${code}.apk`);
    const apkBytes = Buffer.from(`fixture artifact apk ${code}\n`);
    fs.writeFileSync(apkPath, apkBytes);
    const artifact = {
      schema: 1,
      kind: 'artifact',
      ok: true,
      apk: apkPath,
      apkSha256: crypto.createHash('sha256').update(apkBytes).digest('hex'),
      versionName: version,
      versionCode: code,
    };
    fs.writeFileSync(path.join(dir, artifactName), JSON.stringify(artifact, null, 2));
    const artSha = crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, artifactName))).digest('hex');
    const pointerName = `release-v${version}-code${code}.json`;
    fs.writeFileSync(
      path.join(dir, pointerName),
      JSON.stringify(
        {
          schema: 1,
          kind: 'current',
          artifact: opt.artifact || artifactName,
          artifactSha256: opt.artifactSha256 || artSha,
          versionName: version,
          versionCode: code,
          apkSha256: artifact.apkSha256,
        },
        null,
        2,
      ),
    );
    return { pointerName, artifactName, artSha };
  }

  try {
    // ① 全绿：产物在本地、sha 相符；台账「已发」有上架证据
    {
      const d = caseDir('green');
      build(d, { published: true });
      const r = runGate(d, writeBaseline(d, { missingArtifacts: [], ledgerUnproven: [] }));
      check('全绿夹具 → exit 0 且打一行结论', r.rc === 0 && /✓ 发布证据链完整（档案 1 · 指针 0 · 上架 0 · 本地 1 · 欠账 0 条 · 孤儿 0）/.test(r.out), `rc=${r.rc} out=${r.out.trim()}`);
    }

    // ② 本地产物没了，但上架副本在 → 仍通过（GitHub 是权威副本）
    {
      const d = caseDir('published-only');
      const f = build(d, { published: true });
      fs.rmSync(f.apk);
      const r = runGate(d, writeBaseline(d, { missingArtifacts: [], ledgerUnproven: [] }));
      check('产物删掉、上架证据在 → exit 0（上架 1 · 本地 0）', r.rc === 0 && /上架 1 · 本地 0/.test(r.out), `rc=${r.rc} out=${r.out.trim()}`);
    }

    // ③ 产物和上架证据都没了 → 红，且必须点名这个 code
    {
      const d = caseDir('gone');
      const f = build(d, { ledgerRows: ['900 9.9.9 未发 dist 出货 20260101-000000'] });
      fs.rmSync(f.apk);
      const r = runGate(d, writeBaseline(d, { missingArtifacts: [], ledgerUnproven: [] }));
      check('产物与上架证据都没 → exit 1 且点名 code900', r.rc === 1 && /code900/.test(r.err) && /既不在本地、也没有上架证据/.test(r.err), `rc=${r.rc} err=${r.err.trim()}`);
      check('……报错里同时带着收据名、版本名与产物文件名', /release-v9\.9\.9-code900\.json：code900 9\.9\.9 的产物既不在本地、也没有上架证据 —— DeepSeekHarness-v9\.9\.9-code900-/.test(r.err), r.err.trim());
    }

    // ④ 产物被改了一个字节 → sha 不符 → 红
    {
      const d = caseDir('tampered');
      const f = build(d);
      const buf = fs.readFileSync(f.apk);
      buf[buf.length - 2] ^= 0xff;
      fs.writeFileSync(f.apk, buf);
      const r = runGate(d, writeBaseline(d, { missingArtifacts: [], ledgerUnproven: [] }));
      check('产物改一个字节 → exit 1 且报 sha 不符', r.rc === 1 && /产物 sha 不符/.test(r.err), `rc=${r.rc} err=${r.err.trim()}`);
    }

    // ⑤ 收据 JSON 写坏 → 红（证据坏了，不是没有证据）
    {
      const d = caseDir('broken-receipt');
      build(d, { receiptRaw: '{ "kind": "artifact", oops' });
      const r = runGate(d, writeBaseline(d, { missingArtifacts: [], ledgerUnproven: [] }));
      check('收据 JSON 坏 → exit 1 且报「收据坏了」', r.rc === 1 && /收据坏了/.test(r.err), `rc=${r.rc} err=${r.err.trim()}`);
    }

    // ⑥ out/ 里一份收据都没有 → 2（新克隆就是这个样子），绝不能 0
    {
      const d = caseDir('empty');
      fs.writeFileSync(path.join(d, 'EMITTED-CODES.txt'), '# 空台账\n');
      const r = runGate(d, path.join(d, 'baseline.json'));
      check('空 out/ → exit 2 且说「一份 release-*.json 都没有」', r.rc === 2 && /一份 release-\*\.json 都没有/.test(r.err), `rc=${r.rc} err=${r.err.trim()}`);
      check('……空 out/ 不可能是 0', r.rc !== 0);
    }

    // ⑦ 台账多出一条没上架证据的「已发」→ 红（基线的「新增」那一侧）
    {
      const d = caseDir('ledger-new');
      build(d, { ledgerRows: ['900 9.9.9 已发 dist 出货 20260101-000000'] });
      const r = runGate(d, writeBaseline(d, { missingArtifacts: [], ledgerUnproven: [] }));
      check('台账新欠账 → exit 1 且报 code900 没有上架证据', r.rc === 1 && /台账欠账（基线里没有）：code900/.test(r.err), `rc=${r.rc} err=${r.err.trim()}`);
    }

    // ⑧ 同一条欠账登记进基线 → 绿（这就是基线的作用，也是 ⑦ 的对照）
    {
      const d = caseDir('ledger-baselined');
      build(d, { ledgerRows: ['900 9.9.9 已发 dist 出货 20260101-000000'] });
      const r = runGate(d, writeBaseline(d, { missingArtifacts: [], ledgerUnproven: [{ code: 900, why: '夹具' }] }));
      check('欠账已登记基线 → exit 0 且欠账 1 条', r.rc === 0 && /欠账 1 条/.test(r.out), `rc=${r.rc} out=${r.out.trim()}`);
    }

    // ⑨ 基线里的欠账其实已经不欠了 → 红「该销号」（只许变短那一侧）
    {
      const d = caseDir('stale-baseline');
      build(d, { published: true });
      const r = runGate(d, writeBaseline(d, { missingArtifacts: [], ledgerUnproven: [{ code: 900, why: '夹具' }] }));
      check('基线该销号 → exit 1 且报「基线该销号：code900」', r.rc === 1 && /基线该销号：code900/.test(r.err), `rc=${r.rc} err=${r.err.trim()}`);
    }

    // ⑩ 缺产物的收据也登记进基线 → 绿（② 的欠账那一侧）
    {
      const d = caseDir('missing-baselined');
      const f = build(d, { ledgerRows: ['900 9.9.9 未发 dist 出货 20260101-000000'] });
      fs.rmSync(f.apk);
      const r = runGate(d, writeBaseline(d, { missingArtifacts: [{ receipt: f.receiptName, code: 900, why: '夹具' }], ledgerUnproven: [] }));
      check('缺产物收据已登记基线 → exit 0（欠账 1 条）', r.rc === 0 && /欠账 1 条/.test(r.out), `rc=${r.rc} out=${r.out.trim()}`);
    }

    // ⑪ 基线自己的 _count 对不上 → 红（防止悄悄扩容）
    {
      const d = caseDir('count-mismatch');
      build(d, { published: true });
      const r = runGate(d, writeBaseline(d, { _count: { missingArtifacts: 3, ledgerUnproven: 0 }, missingArtifacts: [], ledgerUnproven: [] }));
      check('基线 _count 不符 → exit 1 且报账本数字对不上', r.rc === 1 && /基线账本数字对不上/.test(r.err), `rc=${r.rc} err=${r.err.trim()}`);
    }

    // ⑫ 指针收据：指向的档案不在 / artifactSha256 不符
    {
      const d = caseDir('pointer-missing');
      buildPointer(d, { artifact: 'release-v9.9.9-code901-nope.json' });
      build(d, { published: true });
      const r = runGate(d, writeBaseline(d, { missingArtifacts: [], ledgerUnproven: [] }));
      check('指针指向不存在的档案 → exit 1', r.rc === 1 && /指向的档案不在/.test(r.err), `rc=${r.rc} err=${r.err.trim()}`);
    }
    {
      const d = caseDir('pointer-bad-sha');
      buildPointer(d, { artifactSha256: 'f'.repeat(64) });
      build(d, { published: true });
      const r = runGate(d, writeBaseline(d, { missingArtifacts: [], ledgerUnproven: [] }));
      check('指针 artifactSha256 不符 → exit 1', r.rc === 1 && /artifactSha256 与档案不符/.test(r.err), `rc=${r.rc} err=${r.err.trim()}`);
    }
    {
      const d = caseDir('pointer-ok');
      buildPointer(d);
      build(d, { published: true });
      const r = runGate(d, writeBaseline(d, { missingArtifacts: [], ledgerUnproven: [] }));
      check('指针与档案一致 → exit 0（指针 1）', r.rc === 0 && /指针 1/.test(r.out), `rc=${r.rc} out=${r.out.trim()}`);
    }

    // ⑬ 不认识的参数不许收下（收下就等于「以为开了某个开关」）
    {
      const d = caseDir('args');
      build(d, { published: true });
      const r = runGate(d, writeBaseline(d, { missingArtifacts: [], ledgerUnproven: [] }), ['--verboseee']);
      check('未知参数 → exit 2', r.rc === 2 && /不认识的参数/.test(r.err), `rc=${r.rc} err=${r.err.trim()}`);
    }

    // ⑭ 台账不在 → 2（没有「已发」的说法就核不了上架证据）
    {
      const d = caseDir('no-ledger');
      build(d, { published: true, ledger: false });
      const r = runGate(d, writeBaseline(d, { missingArtifacts: [], ledgerUnproven: [] }));
      check('台账不在 → exit 2', r.rc === 2 && /台账不在/.test(r.err), `rc=${r.rc} err=${r.err.trim()}`);
    }

    // ⑯ 台账里有认不出的行 → 红（那行可能正是「已发」）
    {
      const d = caseDir('ledger-junk');
      build(d, { published: true });
      fs.appendFileSync(path.join(d, 'EMITTED-CODES.txt'), '901 9.9.9 已发（这行少了状态和出货信息）\n');
      const r = runGate(d, writeBaseline(d, { missingArtifacts: [], ledgerUnproven: [] }));
      check('台账有认不出的行 → exit 1', r.rc === 1 && /台账里有 1 行认不出来/.test(r.err), `rc=${r.rc} err=${r.err.trim()}`);
    }

    // ⑰ 指针逃出 out/ → 红（否则这道闸成了任意文件的 sha 校验）
    {
      const d = caseDir('pointer-escape');
      buildPointer(d, { artifact: '../elsewhere/release-v9.9.9-code901.json' });
      build(d, { published: true });
      const r = runGate(d, writeBaseline(d, { missingArtifacts: [], ledgerUnproven: [] }));
      check('指针指向 out/ 之外 → exit 1', r.rc === 1 && /指针指向 out\/ 之外/.test(r.err), `rc=${r.rc} err=${r.err.trim()}`);
    }

    // ⑱ 分母的漏洞：删掉一份「已验过」的收据，产物留在原处 → 必须红
    //
    // 这是上一轮的真窟窿：闸的分母是「扫到几份收据」，于是把收据删了、产物留着，
    // 闸少看一份，结论照旧 ✓ —— 撕掉一页账本，审计照样通过。现在倒过来问：
    // out/ 里这个包，是哪份收据说它存在过？说不上来就是孤儿。
    {
      const d = caseDir('receipt-deleted-apk-kept');
      const a = build(d, { ledgerRows: ['900 9.9.9 未发 dist 出货', '901 9.9.9 未发 dist 出货'] });
      build(d, { code: 901, ledgerRows: ['900 9.9.9 未发 dist 出货', '901 9.9.9 未发 dist 出货'] });
      fs.rmSync(path.join(d, a.receiptName));
      const r = runGate(d, writeBaseline(d, { missingArtifacts: [], ledgerUnproven: [] }));
      check('删掉已验过的收据（产物还在）→ exit 1 且报「产物没有收据认领」', r.rc === 1 && /产物没有收据认领/.test(r.err), `rc=${r.rc} err=${r.err.trim()}`);
      check('……点名那个产物文件名，而不是只说「少了一份收据」', /产物没有收据认领：DeepSeekHarness-v9\.9\.9-code900-/.test(r.err), r.err.trim());
      check('……同时档案数掉到 1（分母已经不是收据数了）', /档案 1 ·/.test(r.out + r.err), (r.out + r.err).trim());
    }

    // ⑲ 同一份孤儿产物登记进基线 → 绿（基线那一侧）
    {
      const d = caseDir('orphan-apk-baselined');
      const a = build(d, { ledgerRows: ['900 9.9.9 未发 dist 出货', '901 9.9.9 未发 dist 出货'] });
      build(d, { code: 901, ledgerRows: ['900 9.9.9 未发 dist 出货', '901 9.9.9 未发 dist 出货'] });
      fs.rmSync(path.join(d, a.receiptName));
      const apkName = path.basename(a.apk);
      const r = runGate(
        d,
        writeBaseline(d, { missingArtifacts: [], ledgerUnproven: [], unaccountedApks: [{ file: apkName, why: '夹具' }] }),
      );
      check('孤儿产物已登记基线 → exit 0（欠账 1 条 · 孤儿 1）', r.rc === 0 && /欠账 1 条 · 孤儿 1/.test(r.out), `rc=${r.rc} out=${r.out.trim()}`);
    }

    // ⑳ 基线里的孤儿条目过时了（产物被某份收据认领 / 文件已不在）→ 红「该销号」
    {
      const d = caseDir('orphan-baseline-stale');
      build(d, { published: true });
      const r = runGate(
        d,
        writeBaseline(d, {
          missingArtifacts: [],
          ledgerUnproven: [],
          unaccountedApks: [{ file: 'DeepSeekHarness-v9.9.9-code900-20260101-000000-1-dist.apk', why: '夹具' }],
        }),
      );
      check('基线孤儿条目该销号 → exit 1', r.rc === 1 && /基线该销号：DeepSeekHarness-v9\.9\.9-code900-/.test(r.err), `rc=${r.rc} err=${r.err.trim()}`);
    }

    // ㉑ 上架证据没人认领 → 红（GitHub 权威副本的凭据，却查不到它证明的那个包）
    {
      const d = caseDir('orphan-published');
      build(d, { published: true });
      fs.writeFileSync(
        path.join(d, 'DeepSeekHarness-v9.9.9-code999-20260101-000000-1-dist.apk.published.json'),
        JSON.stringify({ schema: 1, kind: 'published', ok: true, apkSha256: 'a'.repeat(64), assetId: 7 }, null, 2),
      );
      const r = runGate(d, writeBaseline(d, { missingArtifacts: [], ledgerUnproven: [] }));
      check('上架证据没有收据认领 → exit 1', r.rc === 1 && /上架证据没有收据认领：DeepSeekHarness-v9\.9\.9-code999-/.test(r.err), `rc=${r.rc} err=${r.err.trim()}`);
    }

    // ⑮ out/ 目录整个不在 → 2
    {
      const d = path.join(tmp, 'no-out-dir');
      const r = runGate(d, path.join(tmp, 'nope-baseline.json'));
      check('out/ 不在 → exit 2 且说「收据目录不在」', r.rc === 2 && /收据目录不在/.test(r.err), `rc=${r.rc} err=${r.err.trim()}`);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  console.log(`通过 ${pass} / 失败 ${fail}`);
  if (fail > 0) {
    console.error(`失败用例：${seen.join('、')}`);
    process.exit(1);
  }
  process.exit(0);
}

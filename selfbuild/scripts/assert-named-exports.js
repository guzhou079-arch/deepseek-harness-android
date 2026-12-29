#!/usr/bin/env node
/**
 * assert-named-exports.js —— 发行 payload 的「命名导入必须真能取到」硬门禁（不修，只判）
 * ============================================================================
 * 判据（命中任意一条 → exit 1，包不许发）：
 *   · `import { a, b } from "@deepseek-ai/x"` 里某个名字，在包内 `@deepseek-ai/x` 的
 *     实际导出表里不存在
 *   · 目标包在包里找不到（说明符解析不到）
 *
 * 为什么要这道门禁：
 *   2026-12-07 一次出包连续炸了三次，症状一模一样：
 *     `does not provide an export named 'X'`
 *   起因不是谁写错了代码，而是**同一个包的两个部分版本不同步** ——
 *   `dsh-mcp-manager` 是新版、要 6 个导出，包里 `dsh-mcp-client` 却是旧版、只给 3 个；
 *   `dsh-web-search-deepseek` 要 4 个，`dsh-llm-deepseek` 一个都没有。
 *
 *   这类错**装包时看不出来**：ESM 的命名导入在模块图实例化阶段才校验，
 *   而底层 electron/node 的启动顺序使得失败只表现为「某条 entry 静默没激活」。
 *   引擎照常起来了，坏的是那一个能力，用户点到了才炸，报错还指着文件路径，
 *   看着像设备上的文件坏了 —— 实际是包里两个包对不上。
 *
 *   原来的门禁卡在 md5：`checks.manifest` 给文件钉 md5，改 overlay 就过期、必须同步。
 *   但那只能证明「文件是我认得的那个」，证明不了「它给的导出够用」。
 *   overlay 是整树副本，天然「部分新、部分旧」，md5 门禁对此完全无感。
 *
 * 为什么不信设备树：
 *   设备树是运行真相，但它是**上一代**的真相 —— 拿它当基准会把「设备上也没修」
 *   一起放行。这里只跟**本包自己的内容**对账：包里谁 import 了谁、那个谁在包里
 *   实际导出了什么。自洽性不需要外部真值，也就不会随设备状态漂移。
 *
 * 判据的边界（故意不做的）：
 *   · 只看 `@deepseek-ai/*` 与少数已知的本地工作区包：第三方包（zod、@smithy/core…）
 *     动辄几十个导出、还带 CJS 包装，误报率高而收益低。
 *   · 只看静态 `import { ... } from "x"`：`import()` → `.then(m => m.X)`、
 *     `require('x').X` 这类动态取用不判（静态判不了，硬判就是猜）。
 *   · 不判 `export *` 的传递闭包（包里打包产物基本都是显式清单，见下）。
 *
 * 为什么「一个 named import 都没扫到」要单独判死：
 *   打包形态一变（改成 CJS、或打包器把 import 内联），判据就失去作用对象。
 *   此时打绿勾等于替一个没跑过的判据背书 —— 按无法判定处理（exit 2）。
 *
 * 用法：
 *   node assert-named-exports.js <payload.zip>
 *   node assert-named-exports.js <payload.zip> --quiet
 *   node assert-named-exports.js <payload.zip> --list   # 只列清单不判（排障用）
 * 退出码：0 = 全部取得到；1 = 有取不到的导出或目标包缺失；2 = 判据没有作用对象
 */
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// ── 最小 zip 读取（只依赖 zlib，不引第三方） ─────────────────────────────────
// 复用 assert-payload-imports.js 的思路：手工走中央目录，只读需要的那几条。
function readZipEntries(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    // 找 EOCD（末尾最多 65557 字节里找 PK\x05\x06）
    const tailLen = Math.min(size, 65557);
    const tail = Buffer.allocUnsafe(tailLen);
    fs.readSync(fd, tail, 0, tailLen, size - tailLen);
    let eocd = -1;
    for (let i = tailLen - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('找不到 zip 中央目录结尾（EOCD）');
    const count = tail.readUInt16LE(eocd + 10);
    const cdSize = tail.readUInt32LE(eocd + 12);
    const cdOff = tail.readUInt32LE(eocd + 16);

    const cd = Buffer.allocUnsafe(cdSize);
    fs.readSync(fd, cd, 0, cdSize, cdOff);

    const entries = new Map();
    let p = 0;
    for (let i = 0; i < count; i++) {
      if (cd.readUInt32LE(p) !== 0x02014b50) break;
      const method = cd.readUInt16LE(p + 10);
      const compSize = cd.readUInt32LE(p + 20);
      const uncompSize = cd.readUInt32LE(p + 24);
      const nameLen = cd.readUInt16LE(p + 28);
      const extraLen = cd.readUInt16LE(p + 30);
      const commentLen = cd.readUInt16LE(p + 32);
      const localOff = cd.readUInt32LE(p + 42);
      const name = cd.toString('utf8', p + 46, p + 46 + nameLen);
      entries.set(name, { method, compSize, uncompSize, localOff });
      p += 46 + nameLen + extraLen + commentLen;
    }
    return { fd, entries };
  } catch (e) {
    fs.closeSync(fd);
    throw e;
  }
}

function readEntry(fd, ent) {
  // 本地头比中央目录多 name/extra 长度字段，实际数据起点要重算
  const lh = Buffer.allocUnsafe(30);
  fs.readSync(fd, lh, 0, 30, ent.localOff);
  const nameLen = lh.readUInt16LE(26);
  const extraLen = lh.readUInt16LE(28);
  const start = ent.localOff + 30 + nameLen + extraLen;
  if (ent.uncompSize === 0) return Buffer.alloc(0);
  const raw = Buffer.allocUnsafe(ent.compSize);
  fs.readSync(fd, raw, 0, ent.compSize, start);
  if (ent.method === 0) return raw;
  if (ent.method === 8) return zlib.inflateRawSync(raw);
  throw new Error('不支持的压缩方式 ' + ent.method);
}

// 双端插件的示例闭包会把 // import 提示保存在模板字符串里，并不触发 ESM 加载。
function* namedImports(src) {
  for (const m of src.matchAll(/\bimport\s*\{([^}]+)\}\s*from\s*["']([^"']+)["']/g)) {
    const lineStart = src.lastIndexOf('\n', m.index - 1) + 1;
    if (/^\s*\/\//.test(src.slice(lineStart, m.index))) continue;
    yield m;
  }
}

// ── 导出表解析 ───────────────────────────────────────────────────────────────
// 打包产物（esbuild 风格）几乎都是「文件末尾一条 export { a, b as c }」。
// 也兼容内联 `export const x` / `export function x` / `export class x`。
function parseExports(src) {
  const names = new Set();
  // export { a, b as c, ... }（可能有多个块，也可能带 from）
  const blockRe = /export\s*\{([^}]*)\}/g;
  let m;
  while ((m = blockRe.exec(src)) !== null) {
    for (const part of m[1].split(',')) {
      const t = part.trim();
      if (!t) continue;
      // `a as b` → 导出名是 b
      const asMatch = /\bas\s+([A-Za-z_$][\w$]*)\s*$/.exec(t);
      const name = asMatch ? asMatch[1] : t.replace(/^type\s+/, '').trim();
      if (/^[A-Za-z_$][\w$]*$/.test(name)) names.add(name);
    }
  }
  // export const/let/var/function/class/async function
  // 声明语句可以一行多个：`export const a = 1, b = 2, c = 3`。
  // 只抓第一个标识符会漏掉后面的导出名 —— 那会让本闸把「缺的导出」判成「有」，
  // 属于最坏的一种错：静默变绿。所以这里按声明符逐个取，但函数/类只有一个名字。
  const inlineRe = /export\s+(?:async\s+)?(const|let|var|function\*?|class)\s+([^;{}\n]*)/g;
  while ((m = inlineRe.exec(src)) !== null) {
    const kind = m[1];
    const rest = m[2];
    if (kind.startsWith('function') || kind === 'class') {
      const nm = /^([A-Za-z_$][\w$]*)/.exec(rest);
      if (nm) names.add(nm[1]);
      continue;
    }
    // const/let/var：逗号分隔的声明符，每个取最左边的标识符（解构形态跳过）
    let depth = 0;
    let seg = '';
    const segs = [];
    for (const ch of rest) {
      if ('([{'.includes(ch)) depth++;
      else if (')]}'.includes(ch)) depth = Math.max(0, depth - 1);
      if (ch === ',' && depth === 0) { segs.push(seg); seg = ''; continue; }
      seg += ch;
    }
    segs.push(seg);
    for (const s of segs) {
      const nm = /^\s*([A-Za-z_$][\w$]*)/.exec(s);
      if (nm) names.add(nm[1]);
    }
  }
  // export default —— 命名导入取不到，但记着有此形态
  if (/export\s+default\b/.test(src)) names.add('default');
  return names;
}

// ── 包说明符 → 包内路径 ──────────────────────────────────────────────────────
// payload 里内核包位于 dshroot/lib/node_modules/ 与
// dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/ 两处（嵌套）。
// 同一个包名可能两处都有 —— 按「谁离调用方近」优先，与 Node 解析一致。
function candidateRoots(payloadNames, fromFile) {
  // 从调用文件所在目录向上，收集所有 node_modules 目录（近的在前）
  const roots = [];
  let dir = path.posix.dirname(fromFile);
  for (let i = 0; i < 40; i++) {
    if (dir === '.' || dir === '/' || dir === '') break;
    if (path.posix.basename(dir) !== 'node_modules') {
      roots.push(path.posix.join(dir, 'node_modules'));
    }
    const parent = path.posix.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return roots;
}

// 把 spec 拆成 [包名, 子路径]。@scope/name/sub → ['@scope/name', './sub']
function splitSpec(spec) {
  const parts = spec.split('/');
  const pkgName = spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
  const rest = spec.slice(pkgName.length);
  return [pkgName, rest === '' ? '.' : '.' + rest];
}

// 在 exports 字段里查子路径对应的文件。支持字符串值、{default} 条件对象，
// 以及 "./*" 通配（按 Node 规则取最具体的匹配）。
function exportsTarget(exp, subpath) {
  if (typeof exp === 'string') return subpath === '.' ? exp : null;
  if (!exp || typeof exp !== 'object') return null;

  const keys = Object.keys(exp);
  const looksLikeConditions = keys.length > 0 && keys.every((k) => !k.startsWith('.'));
  if (looksLikeConditions) {
    if (subpath !== '.') return null;
    for (const k of ['default', 'import', 'require', 'node']) {
      if (typeof exp[k] === 'string') return exp[k];
      if (exp[k] && typeof exp[k] === 'object') {
        const t = exportsTarget(exp[k], '.');
        if (t) return t;
      }
    }
    return null;
  }

  if (typeof exp[subpath] === 'string') return exp[subpath];
  if (exp[subpath] && typeof exp[subpath] === 'object') {
    // 条件对象：按 node → import → default 的次序取。
    // 一定要先取 node：browser 条件指向的是浏览器打包形态（window.__ModuleLoader__），
    // 那玩意儿静态解析不出导出，拿它当基准会把正确的东西全判成缺失。
    const cond = exp[subpath];
    for (const k of ['node', 'import', 'require', 'default']) {
      if (typeof cond[k] === 'string') return cond[k];
      if (cond[k] && typeof cond[k] === 'object') {
        const t = exportsTarget(cond[k], '.');
        if (t) return t;
      }
    }
    const t = exportsTarget(cond, '.');
    if (t) return t;
  }
  for (const k of keys) {
    if (!k.includes('*')) continue;
    const star = k.indexOf('*');
    const pre = k.slice(0, star);
    const post = k.slice(star + 1);
    if (subpath.startsWith(pre) && subpath.endsWith(post)) {
      const mid = subpath.slice(pre.length, subpath.length - post.length);
      const tgt = exp[k];
      const pat = typeof tgt === 'string' ? tgt : (tgt && (tgt.default || tgt.import));
      if (typeof pat === 'string') return pat.split('*').join(mid);
    }
  }
  return null;
}

const pkgJsonCache = new Map();
function readPkgJson(payloadNames, pkgDir, readEntryCached) {
  if (pkgJsonCache.has(pkgDir)) return pkgJsonCache.get(pkgDir);
  const p = pkgDir + '/package.json';
  let doc = null;
  if (payloadNames.has(p)) {
    try { doc = JSON.parse(readEntryCached(p).toString('utf8')); } catch { doc = null; }
  }
  pkgJsonCache.set(pkgDir, doc);
  return doc;
}

function resolvePackageFile(payloadNames, fromFile, spec, readEntryCached) {
  const [pkgName, subpath] = splitSpec(spec);
  for (const root of candidateRoots(payloadNames, fromFile)) {
    const pkgDir = path.posix.join(root, pkgName);
    const doc = readPkgJson(payloadNames, pkgDir, readEntryCached);

    // 1) 走 exports 映射（现代包的标准做法，子路径全靠它）
    if (doc && doc.exports) {
      const tgt = exportsTarget(doc.exports, subpath);
      if (tgt) {
        const clean = tgt.replace(/^\.\//, '');
        for (const cand of [pkgDir + '/' + clean, pkgDir + '/' + clean.replace(/\.js$/, '.mjs')]) {
          if (payloadNames.has(cand)) return cand;
        }
      }
      // exports 在、但这个子路径没声明 → 按 Node 语义就是解析失败，别再退化成猜文件
      if (subpath !== '.') continue;
    }

    // 2) 子路径直接落文件（exports 缺省时的老包）
    if (subpath !== '.') {
      const sub = subpath.replace(/^\.\//, '');
      for (const cand of [
        pkgDir + '/' + sub,
        pkgDir + '/' + sub + '.js',
        pkgDir + '/lib/' + sub + '.js',
        pkgDir + '/' + sub + '/index.js',
      ]) {
        if (payloadNames.has(cand)) return cand;
      }
      continue;
    }

    // 3) 包根：main / module，再退常见约定
    const mains = [];
    if (doc) {
      if (typeof doc.module === 'string') mains.push(doc.module);
      if (typeof doc.main === 'string') mains.push(doc.main);
    }
    for (const m of mains) {
      const clean = m.replace(/^\.\//, '');
      const cand = pkgDir + '/' + clean;
      if (payloadNames.has(cand)) return cand;
      if (payloadNames.has(cand + '.js')) return cand + '.js';
    }
    for (const cand of [pkgDir + '/lib/index.js', pkgDir + '/index.js', pkgDir + '/dist/index.js', pkgDir + '/lib/index.mjs', pkgDir + '/index.mjs']) {
      if (payloadNames.has(cand)) return cand;
    }
  }
  return null;
}

// ── 自测：三个纯函数是判据的全部，逐个用「必然坏」的例子撞 ──────────────────
// 这里刻意不碰磁盘：自测必须在任何 checkout 里都能跑，不依赖盘上有一个真包。
function selfTest() {
  const results = [];
  const eq = (label, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    results.push({ label, ok, got, want });
  };

  // ① splitSpec：包名与子路径的切分。写错这里会把 `@scope/pkg/sub` 当成整个包名，
  //    于是后续所有 resolve 都落空 —— 那正是本闸沉默误绿的一种形态。
  eq('splitSpec 带修饰域 + 子路径', splitSpec('@deepseek-ai/dsh-mcp-client/lib/x.js'),
    ['@deepseek-ai/dsh-mcp-client', './lib/x.js']);
  eq('splitSpec 带修饰域无子路径', splitSpec('@deepseek-ai/dsh-mcp-client'),
    ['@deepseek-ai/dsh-mcp-client', '.']);
  eq('splitSpec 裸包名 + 子路径', splitSpec('plainpkg/sub'), ['plainpkg', './sub']);

  // ② parseExports：导出名抽取。`a as b` 必须取 b（取 a 会把可用导出判成缺），
  //    `type X` 前缀要去掉，非法标识符不许进集合。
  const pe = parseExports(
    'export { a, b as c, type D, default as e };\n' +
    'export const f = 1, g = 2;\n' +
    'export async function h() {}\n' +
    'export class I {}\n'
  );
  eq('parseExports 别名取右侧', pe.has('c'), true);
  eq('parseExports 别名不取左侧', pe.has('b'), false);
  eq('parseExports 去 type 前缀', pe.has('D'), true);
  eq('parseExports default 重命名', pe.has('e'), true);
  eq('parseExports const 多个', [pe.has('f'), pe.has('g')], [true, true]);
  eq('parseExports async function', pe.has('h'), true);
  eq('parseExports class', pe.has('I'), true);
  eq('只跳过整行注释，保留实际导入',
    [...namedImports("const body = `\n  // import { Demo } from 'sample';\n`;\nimport {\n E\n} from 'real';import { F } from 'other';")].map(m => m[2]),
    ['real', 'other']);

  // ③ exportsTarget：子路径解析。字符串值只服务 "."，条件对象要能取到 default，
  //    通配要按具体度挑 —— 挑错就报「包找不到」，属于假红。
  eq('exportsTarget 字符串根', exportsTarget('./index.js', '.'), './index.js');
  eq('exportsTarget 字符串不给子路径', exportsTarget('./index.js', './x'), null);
  eq('exportsTarget 条件对象', exportsTarget({ default: './d.js' }, '.'), './d.js');
  eq('exportsTarget 显式子路径', exportsTarget({ './sub': './sub.js' }, './sub'), './sub.js');

  const failed = results.filter((r) => !r.ok);
  for (const r of results) {
    if (r.ok) { console.log(`✓ ${r.label}`); continue; }
    console.log(`✗ ${r.label}: 期望 ${JSON.stringify(r.want)}，实得 ${JSON.stringify(r.got)}`);
  }
  if (failed.length) {
    console.error(`\n✗ 自测失败 ${failed.length}/${results.length} —— 这道闸咬不住。`);
    return 1;
  }
  console.log(`\n✓ 自测全过 ${results.length}/${results.length}`);
  return 0;
}

if (process.argv.includes('--self-test')) {
  process.exit(selfTest());
}

// ── 主流程 ───────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const zipPath = args.find((a) => !a.startsWith('--'));
const quiet = args.includes('--quiet');
const listOnly = args.includes('--list');
if (!zipPath) {
  console.error('用法: node assert-named-exports.js <payload.zip> [--quiet] [--list]');
  process.exit(2);
}

// 只判 DSH 自家的包：第三方包导出表形态杂、误报率高而收益低。
const SCOPE_RE = /^@deepseek-ai\//;
// 已知的本地工作区包（非 @deepseek-ai 命名，但同样是自家产物）
const EXTRA_SCOPE = new Set(['dsh-ppt']);

const { fd, entries } = readZipEntries(zipPath);
const payloadNames = new Set(entries.keys());

const problems = [];
const unresolvable = [];
let namedImportCount = 0;
let pkgChecked = new Set();
let filesScanned = 0;

// 缓存：包路径 → 导出名集合 / 原始字节
const exportCache = new Map();
const srcCache = new Map();
function readEntryCached(name) {
  if (srcCache.has(name)) return srcCache.get(name);
  const buf = readEntry(fd, entries.get(name));
  srcCache.set(name, buf);
  return buf;
}

function exportsOf(pkgFile) {
  if (exportCache.has(pkgFile)) return exportCache.get(pkgFile);
  const buf = readEntryCached(pkgFile);
  const set = parseExports(buf.toString('utf8'));
  exportCache.set(pkgFile, set);
  return set;
}

try {
  for (const [name, ent] of entries) {
    if (!name.startsWith('dshroot/')) continue;
    if (!/\.(js|mjs)$/.test(name)) continue;
    if (ent.uncompSize === 0) continue;
    // 跳过巨大的第三方 bundle（它们内部不含对我们关心的包的命名导入，扫了也白扫）
    if (name.includes('/node_modules/@aws-sdk/') || name.includes('/node_modules/@smithy/')) continue;
    // 跳过 lib/types/**：这是 .d.ts 编译出来的纯类型产物，运行时没人 import 它
    // （实测：全包 0 处引用 lib/types/client/model），拿它当真值会误报。
    if (name.includes('/lib/types/')) continue;

    let src;
    try {
      src = readEntry(fd, ent).toString('utf8');
    } catch {
      continue;
    }
    filesScanned++;

    for (const m of namedImports(src)) {
      const spec = m[2];
      const isMine = SCOPE_RE.test(spec) || EXTRA_SCOPE.has(spec.split('/')[0]);
      if (!isMine) continue;
      if (spec.startsWith('node:') || spec.startsWith('.')) continue;

      const want = [];
      for (const part of m[1].split(',')) {
        const t = part.trim();
        if (!t) continue;
        const asMatch = /^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/.exec(t);
        want.push(asMatch ? asMatch[1] : t.replace(/^type\s+/, '').trim());
      }
      if (want.length === 0) continue;
      namedImportCount += want.length;

      const pkgFile = resolvePackageFile(payloadNames, name, spec, readEntryCached);
      if (!pkgFile) {
        unresolvable.push(`${name} → ${spec}`);
        continue;
      }
      pkgChecked.add(pkgFile);
      const have = exportsOf(pkgFile);
      // 有 export * 时不判（可能是再导出，静态算不全）
      if (have.has('*')) continue;
      for (const w of want) {
        if (!/^[A-Za-z_$][\w$]*$/.test(w)) continue;
        if (!have.has(w)) {
          problems.push(`${name} → ${spec} 缺导出 '${w}'（${pkgFile} 实际导出 ${have.size} 个）`);
        }
      }
    }
  }
} finally {
  fs.closeSync(fd);
}

if (listOnly) {
  console.log(`扫描 ${filesScanned} 个文件，命名导入 ${namedImportCount} 个，涉及 ${pkgChecked.size} 个自家包`);
  for (const p of [...pkgChecked].sort()) console.log('  ' + p);
  process.exit(0);
}

if (problems.length > 0) {
  console.error('✗ 命名导入取不到导出，包不许发：');
  for (const p of problems.slice(0, 60)) console.error('  · ' + p);
  if (problems.length > 60) console.error(`  … 另有 ${problems.length - 60} 条`);
  console.error(`  共 ${problems.length} 处，涉及 ${filesScanned} 个文件、${namedImportCount} 个命名导入`);
  console.error('  典型根因：同一个功能的两半版本不同步（manager 是新版、client 还是旧版）。');
  process.exit(1);
}

if (unresolvable.length > 0) {
  console.error('✗ 有命名导入的目标包在包里找不到：');
  for (const u of unresolvable.slice(0, 40)) console.error('  · ' + u);
  process.exit(1);
}

// 判据的作用对象没了 —— 不能打绿勾。
if (namedImportCount === 0) {
  console.error('✗ 一个自家包的命名导入都没扫到：判据没有作用对象，无法判定');
  console.error('  可能是打包形态变了（改成 CJS / 打包器内联了 import），先核对扫描口径，别当通过。');
  process.exit(2);
}
if (pkgChecked.size === 0) {
  console.error('✗ 扫到了命名导入，却没有任何一个目标包在包里落到实处：无法判定');
  process.exit(2);
}

if (!quiet) {
  console.log(`✓ 命名导入 ${namedImportCount} 个、涉及 ${pkgChecked.size} 个自家包，全部取得到`);
  console.log(`  扫描 ${filesScanned} 个 dshroot 文件`);
}

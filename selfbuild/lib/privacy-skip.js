'use strict';
/**
 * privacy-skip.js —— 隐私闸跳过名册的 JS 侧（与 scripts/privacy_skip.py 同一份口径）
 * ============================================================================
 * 三闸（scan-names.py / scan-dist-privacy.py / assert-dist-privacy.js）共用
 * scripts/privacy-scan-skip.json。判据是**名册里逐条点名的路径**，不是「前 1 KiB 有没有 NUL」：
 * 后者是内容特征，同一段带称呼的文本存成 UTF-16LE+BOM 就能整条逃掉（r21 事故）。
 *
 * 这里只做四件事：读名册 → 与 payload 对账 → 文本扩展名带 NUL 时给候选解码 → 打印。
 * 名册是静态文件：闸只读不写，对账对不上就红。
 */

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

// 只给自测留的口子（口径同 DSH_DIST_PRIVACY_LISTS / DSH_DIST_TOOLS_ALLOW）
const ENV = 'DSH_PRIVACY_SKIP_PATH';
const DEFAULT_PATH = path.join(__dirname, '..', 'scripts', 'privacy-scan-skip.json');
const HEAD_BYTES = 1024;

class LedgerError extends Error {}

function extOf(name) {
  const base = name.slice(name.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  if (dot < 0) return '';
  return '.' + base.slice(dot + 1).toLowerCase();
}

function isBinaryHead(buf) {
  return buf.subarray(0, HEAD_BYTES).includes(0);
}

function loadLedger(file) {
  const p = file || process.env[ENV] || DEFAULT_PATH;
  let data;
  try {
    data = JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (e) {
    throw new LedgerError(`名册读不了或不是合法 JSON：${p}（${e.message}）`);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new LedgerError(`名册顶层必须是对象：${p}`);
  }
  if (!Array.isArray(data.skipped)) {
    throw new LedgerError(`名册要有 skipped 数组（逐条点名的跳过清单）：${p}`);
  }
  if (!data.textExtensions || typeof data.textExtensions !== 'object' || Array.isArray(data.textExtensions)
      || Object.keys(data.textExtensions).length === 0) {
    throw new LedgerError(`名册要有非空的 textExtensions 对象（文本扩展名 → 说明）：${p}`);
  }
  if (!Number.isInteger(data.maxScanBytes) || data.maxScanBytes < (1 << 20)) {
    throw new LedgerError(`名册要有 maxScanBytes（≥1 MB 的整数）：${p}`);
  }
  // _count 与清单对不上：清单本身可读，所以不抛；但计数是证据的一部分，对不上就是判不了
  // （exit 2）+ 明说，绝不「以数组为准，注释数字不管」。
  const countNote = (data._count !== undefined && data._count !== data.skipped.length)
    ? `名册 _count=${data._count} 与实际条数 ${data.skipped.length} 对不上（手改完忘了同步？）—— `
      + `计数和清单必须一起改，这一轮判不了：${p}`
    : null;
  const textExts = new Set(Object.keys(data.textExtensions).map((k) => k.toLowerCase()));
  const entries = new Map();
  data.skipped.forEach((item, i) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new LedgerError(`名册 skipped[${i}] 必须是对象：${p}`);
    }
    if (typeof item.path !== 'string' || !item.path.trim()) {
      throw new LedgerError(`名册 skipped[${i}] 缺 path：${p}`);
    }
    if (typeof item.why !== 'string' || !item.why.trim()) {
      throw new LedgerError(`名册条目缺 why（凭什么说它是二进制）：${item.path}`);
    }
    if (entries.has(item.path)) throw new LedgerError(`名册里重复登记同一个路径：${item.path}`);
    if (textExts.has(extOf(item.path))) {
      throw new LedgerError(`名册里登记了文本扩展名的文件（${item.path}）—— 文本必须永远扫，`
        + '这条登记会让正文被静默跳过');
    }
    entries.set(item.path, { path: item.path, size: item.size, why: item.why });
  });
  return { path: p, entries, textExts, maxScanBytes: data.maxScanBytes, countNote };
}

/** 一个常开 fd 的 1 KiB 读头器：对账要读两万个条目的头，逐条开关 fd 太贵。 */
function makeHeadReader(file) {
  const fd = fs.openSync(file, 'r');
  return {
    head(e) {
      const want = Math.min(HEAD_BYTES, e.csize);
      if (e.method === 0) {
        const b = Buffer.alloc(Math.min(HEAD_BYTES, e.usize));
        let got = 0;
        while (got < b.length) {
          const n = fs.readSync(fd, b, got, b.length - got, e.dataOffset + got);
          if (!n) break;
          got += n;
        }
        return b.subarray(0, got);
      }
      if (e.method !== 8) throw new Error('Unsupported ZIP method: ' + e.method);
      const b = Buffer.alloc(want);
      let got = 0;
      while (got < want) {
        const n = fs.readSync(fd, b, got, want - got, e.dataOffset + got);
        if (!n) break;
        got += n;
      }
      if (!got) return Buffer.alloc(0);
      // 只喂一部分压缩数据，所以用 Z_SYNC_FLUSH 而不是要求流完整结束
      const out = zlib.inflateRawSync(b.subarray(0, got), { finishFlush: zlib.constants.Z_SYNC_FLUSH });
      return out.subarray(0, HEAD_BYTES);
    },
    close() { try { fs.closeSync(fd); } catch { /* 关不掉也不该盖住结论 */ } },
  };
}

/**
 * 名册 ∩ payload 双向对账。
 * 跳过只认名册里的路径；读 1 KiB 只用于判「登记说的还算数吗」「有 NUL 却没登记吗」。
 */
function buildPlan(ledger, entries, headOf) {
  const present = new Map(entries.map((e) => [e.name, e]));
  const plan = { ledgerPath: ledger.path, skip: new Map(), dead: [], stale: [], unregistered: [], undecidable: [] };
  // 名册计数与清单对不上 = 判不了，但要先说清是哪份名册、差多少
  if (ledger.countNote) plan.undecidable.push(ledger.countNote);
  for (const [name, item] of ledger.entries) {
    const e = present.get(name);
    if (!e) { plan.dead.push(name); continue; }
    let head;
    try { head = headOf(e); } catch (err) {
      plan.undecidable.push(`${name} 读不了（${err.name}: ${err.message}）`);
      continue;
    }
    if (!isBinaryHead(head)) plan.stale.push(name);
    plan.skip.set(name, { path: name, size: e.usize, why: item.why });
  }
  for (const e of entries) {
    if (plan.skip.has(e.name)) continue;
    if (e.usize > ledger.maxScanBytes) {
      plan.undecidable.push(`${e.name} 超过扫描上限 ${ledger.maxScanBytes} B 且不在名册里 —— 扫不了也判不了`);
      continue;
    }
    let head;
    try { head = headOf(e); } catch (err) {
      plan.undecidable.push(`${e.name} 读不了（${err.name}: ${err.message}）`);
      continue;
    }
    if (isBinaryHead(head) && !ledger.textExts.has(extOf(e.name))) plan.unregistered.push(e.name);
  }
  return plan;
}

function planIssues(plan) {
  return [...plan.dead, ...plan.stale, ...plan.unregistered];
}

/**
 * 文本扩展名却带 NUL 时的候选解码。空数组 = 一个都解不开（判不了）。
 * 两个都扫而不是二选一：UTF-16LE+BOM 的文本前 1 KiB 必有 NUL，只按 UTF-8 读会当二进制。
 */
function decodeCandidates(buf) {
  if (!isBinaryHead(buf)) return [buf.toString('utf8')];
  const out = [];
  const tryDecode = (enc) => {
    try { out.push(new TextDecoder(enc, { fatal: true }).decode(buf)); return true; } catch { return false; }
  };
  tryDecode('utf-8');
  tryDecode('utf-16');
  if (out.length === 0) tryDecode('utf-16le');
  return out;
}

function printPlan(plan, log) {
  const ledgerPath = plan.ledgerPath;
  log(`· 按名册跳过 ${plan.skip.size} 个（名册 ${ledgerPath}，判据是文件名不是 NUL；逐条点名见下）`);
  for (const item of plan.skip.values()) log(`   ↷ ${item.path}  ${item.size} B  —— ${item.why}`);
  if (plan.dead.length) {
    log(`\n✗ 名册死条目 ${plan.dead.length} 条（名册里有、包里没有 —— 这条登记已经不再保护任何东西）：`);
    for (const n of plan.dead) log(`   死条目 ${n}`);
  }
  if (plan.stale.length) {
    log(`\n✗ 名册过期 ${plan.stale.length} 条（登记说它是二进制，但前 1 KB 已经没有 NUL；`
      + '有人把正文塞进了这个文件名，按名册跳过等于没人看过它）：');
    for (const n of plan.stale) log(`   名册过期 ${n}`);
  }
  if (plan.unregistered.length) {
    log(`\n✗ 名册漏登记 ${plan.unregistered.length} 条（前 1 KB 有 NUL，但名册没登记这个文件 —— `
      + '要么它该被扫，要么它该进名册）：');
    for (const n of plan.unregistered) log(`   漏登记 ${n}`);
  }
}

module.exports = {
  ENV, DEFAULT_PATH, HEAD_BYTES, LedgerError,
  extOf, isBinaryHead, loadLedger, makeHeadReader, buildPlan, planIssues, decodeCandidates, printPlan,
};

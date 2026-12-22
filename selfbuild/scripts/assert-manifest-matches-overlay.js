#!/usr/bin/env node
'use strict';
/**
 * assert-manifest-matches-overlay.js —— 判 checks.manifest 与 build-overlay 源码树是否对得上。
 *
 * 为什么需要这道闸（release-publish 的发布前 source 侧检查）：
 *   verify-apk-payload 的主语是产物（包内文件 vs 清单），它看不见「清单自己写的期望值与
 *   overlay 源码树不一致」——清单和包一起把错的东西说成对时，产物侧会全绿。这道闸的主语是
 *   源码树：对 checks.manifest 的每一条，如果 build-overlay 里存在同名文件，就把清单的
 *   期望值拿去量 overlay。
 *
 * 当前清单的 md5 列已退役（gen-manifest.js 明确第 2 列恒为 `-`，判据只剩关键字与最低次数），
 * 所以这里同时保留两种判据：
 *   · md5 列不是 `-` 时：overlay 文件 md5 必须等于它（老清单/手工清单仍能兜住）；
 *   · 关键字列不是 `-` 时：overlay 文件里关键字命中次数必须 ≥ 最后一列的最低下限。
 * overlay 没有的清单行跳过（它们由底包提供，不是 overlay 补丁）；一条可比对对象都没有时
 * 返回 2，绝不把「没验到东西」说成通过。
 *
 * 用法：
 *   node assert-manifest-matches-overlay.js [--self-test]
 * 退出码：0 = 一致；1 = 有漂移；2 = 判据对象缺失/无法判定。
 * 环境变量（自测/夹具用）：DSH_MANIFEST_PATH / DSH_OVERLAY_DIR。
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const SB = path.resolve(__dirname, '..');
const DEFAULT_MANIFEST = path.join(SB, 'checks.manifest');
const DEFAULT_OVERLAY = path.join(SB, 'build-overlay');

function parseManifest(text) {
  const rows = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const c = line.split('|').map((s) => (s || '').trim());
    if (c.length > 6) throw new Error(`清单列数 ${c.length} > 6：${line.slice(0, 80)}`);
    rows.push({ rel: c[0], md5: c[1] || '-', kw: c[2] || '', why: c[4] || '', min: c[5] || '' });
  }
  return rows;
}

function safeRel(rel) {
  if (!rel || rel.startsWith('/') || rel.split('/').some((s) => s === '..' || s === '.' || s === '')) {
    throw new Error('清单路径非法：' + rel);
  }
  return rel;
}

function countOccurrences(buf, kw) {
  if (!kw || kw === '-') return 0;
  return buf.toString('utf8').split(kw).length - 1;
}

function evaluate({ manifest = DEFAULT_MANIFEST, overlay = DEFAULT_OVERLAY } = {}) {
  if (!fs.existsSync(manifest)) return { code: 2, why: '清单不存在：' + manifest };
  if (!fs.existsSync(overlay) || !fs.statSync(overlay).isDirectory()) return { code: 2, why: 'overlay 目录不存在：' + overlay };
  let rows;
  try { rows = parseManifest(fs.readFileSync(manifest, 'utf8')); } catch (e) { return { code: 2, why: e.message }; }
  if (!rows.length) return { code: 2, why: '清单里没有条目：' + manifest };

  const violations = [];
  let checked = 0, md5Checked = 0, kwChecked = 0, missing = 0;
  for (const row of rows) {
    let rel;
    try { rel = safeRel(row.rel); } catch (e) { violations.push(e.message); continue; }
    const file = path.join(overlay, rel);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { missing++; continue; }
    let buf;
    try { buf = fs.readFileSync(file); } catch (e) { violations.push(rel + ' 读不了：' + e.message); continue; }

    if (row.md5 !== '-') {
      if (!/^[a-f0-9]{32}$/.test(row.md5)) {
        violations.push(rel + ' 清单 md5 格式非法：' + row.md5);
      } else {
        const actual = crypto.createHash('md5').update(buf).digest('hex');
        if (actual !== row.md5) violations.push(`${rel} md5 漂移：清单 ${row.md5} · overlay ${actual}`);
        md5Checked++;
      }
      checked++;
    }
    if (row.kw && row.kw !== '-') {
      const min = row.min === '' ? 1 : Number.parseInt(row.min, 10);
      if (!Number.isInteger(min) || min < 1) {
        violations.push(`${rel} 关键字「${row.kw}」的最低下限非法：${JSON.stringify(row.min)}`);
      } else {
        const actual = countOccurrences(buf, row.kw);
        if (actual < min) violations.push(`${rel} 关键字「${row.kw}」命中 ${actual} < 最低 ${min}`);
        kwChecked++;
      }
      checked++;
    }
  }
  if (checked === 0) return { code: 2, why: '清单里没有可与 overlay 比对的条目（md5/关键字都为空，或文件全不在 overlay）' };
  return { code: violations.length ? 1 : 0, rows: rows.length, missing, checked, md5Checked, kwChecked, violations };
}

function selfTest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'manifest-overlay-selftest-'));
  try {
    const ovl = path.join(tmp, 'overlay');
    fs.mkdirSync(ovl, { recursive: true });
    fs.writeFileSync(path.join(ovl, 'a.js'), 'const KEY = 1; // keyword\n');
    const mf = path.join(tmp, 'checks.manifest');
    const cases = [];
    const test = (name, text, expected) => {
      fs.writeFileSync(mf, text);
      const r = evaluate({ manifest: mf, overlay: ovl });
      const ok = r.code === expected;
      console.log(`  ${ok ? '✓' : '✗'} ${name}（期望 ${expected}，实际 ${r.code}）${r.violations && r.violations.length ? ' · ' + r.violations[0] : ''}`);
      if (!ok) cases.push(name);
    };
    test('关键字命中通过', 'a.js|-|keyword|all||1\n', 0);
    test('关键字缺失判红', 'a.js|-|missingword|all||1\n', 1);
    test('关键字次数不足判红', 'a.js|-|keyword|all||2\n', 1);
    test('md5 漂移判红', 'a.js|00000000000000000000000000000000|keyword|all||1\n', 1);
    test('md5 正确通过', `a.js|${crypto.createHash('md5').update(fs.readFileSync(path.join(ovl, 'a.js'))).digest('hex')}|-|all||1\n`, 0);
    test('空清单无法判定', '', 2);
    test('不可比对无法判定', 'a.js|-|-|all||1\n', 2);
    if (cases.length) { console.error('✗ 自测失败：' + cases.join('、')); return 2; }
    console.log('✓ assert-manifest-matches-overlay 自测通过（含负向用例）');
    return 0;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv.includes('--self-test')) process.exit(selfTest());
const manifest = process.env.DSH_MANIFEST_PATH ? path.resolve(process.env.DSH_MANIFEST_PATH) : DEFAULT_MANIFEST;
const overlay = process.env.DSH_OVERLAY_DIR ? path.resolve(process.env.DSH_OVERLAY_DIR) : DEFAULT_OVERLAY;
const result = evaluate({ manifest, overlay });
if (result.code === 0) {
  console.log(`✓ 清单与 overlay 一致：${result.rows} 条清单中 ${result.rows - result.missing} 条在 overlay；md5 核对 ${result.md5Checked} 条、关键字核对 ${result.kwChecked} 条；${result.missing} 条缺席（底包文件，跳过）`);
  process.exit(0);
}
if (result.code === 1) {
  console.error('✗ 清单与 overlay 不一致：');
  for (const v of result.violations.slice(0, 30)) console.error('  ❌ ' + v);
  if (result.violations.length > 30) console.error(`  …共 ${result.violations.length} 处`);
  process.exit(1);
}
console.error('✗ 无法判定：' + result.why);
process.exit(2);

#!/usr/bin/env node
'use strict';
/**
 * assert-required-assets.js —— 出包必须带的独立 asset（APK 条目存在且不小于下限）
 *
 * 用法：
 *   node assert-required-assets.js <apk> <required-assets.list>
 *   node assert-required-assets.js --self-test
 *
 * 清单格式：<APK 内条目名>|<最小字节数>，空行与 # 注释忽略。
 * 退出码：0 = 全部在且够大；1 = 缺文件/太小；2 = 用法、清单或 APK 读取失败。
 *
 * 为什么单独成闸：verify 里原来是内联 while/unzip 循环，缺 asset 只能靠人真的
 * 跑 verify 才发现（boot.html 漏带过一次，开机动画静默消失）。抽出来以后既能
 * 直接被 verify 调用，也能用临时 APK 做「删掉 dshroot_forced.txt 必须红」的负例。
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { readZip, writeZip } = require('../lib/ziptool.js');

function readList(listFile) {
  const rows = [];
  const errors = [];
  const lines = fs.readFileSync(listFile, 'utf8').split('\n');
  lines.forEach((raw, i) => {
    const line = raw.replace(/\r$/, '').trim();
    if (!line || line.startsWith('#')) return;
    const parts = line.split('|');
    if (parts.length !== 2) { errors.push(`清单第 ${i + 1} 行列数不为 2：${line}`); return; }
    const name = parts[0].trim(), minRaw = parts[1].trim();
    if (!name || name.startsWith('/') || name.split('/').some((p) => p === '' || p === '.' || p === '..')) {
      errors.push(`清单第 ${i + 1} 行条目名非法：${line}`); return;
    }
    if (!/^\d+$/.test(minRaw)) { errors.push(`清单第 ${i + 1} 行最小字节数不是非负整数：${line}`); return; }
    rows.push({ name, min: Number(minRaw), line: i + 1 });
  });
  return { rows, errors };
}

function checkApk(apkPath, listFile) {
  const { rows, errors } = readList(listFile);
  if (errors.length) return { listErrors: errors, failures: [], rows };
  const entries = readZip(apkPath, { load: false });
  const map = new Map(entries.map((e) => [e.name, e]));
  const failures = [];
  const results = [];
  for (const row of rows) {
    const e = map.get(row.name);
    if (!e) { failures.push(`包里缺 asset: ${row.name}`); results.push({ ...row, state: 'missing' }); continue; }
    if (e.usize < row.min) { failures.push(`asset 太小: ${row.name} (${e.usize} < ${row.min})`); results.push({ ...row, state: 'small', size: e.usize }); continue; }
    results.push({ ...row, state: 'ok', size: e.usize });
  }
  return { listErrors: [], failures, rows, results };
}

function printResults(out) {
  for (const r of out.results) {
    if (r.state === 'ok') console.log(`  ✓ ${r.name} (${r.size} B)`);
    else if (r.state === 'small') console.error(`  ✗ asset 太小: ${r.name} (${r.size} < ${r.min})`);
    else console.error(`  ✗ 包里缺 asset: ${r.name}`);
  }
  for (const e of out.listErrors) console.error('  ✗ ' + e);
}

function selfTest() {
  let pass = 0, fail = 0;
  const ok = (m) => { pass++; console.log('  ✓ ' + m); };
  const no = (m) => { fail++; console.log('  ✗ ' + m); };
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'required-assets-selftest-'));
  try {
    const apk = path.join(root, 'fixture.apk');
    const lf = path.join(root, 'list.txt');
    writeZip([{ name: 'assets/a.txt', data: Buffer.alloc(16, 65) }], apk);
    fs.writeFileSync(lf, '# comment\nassets/a.txt|16\n');

    let r = checkApk(apk, lf);
    (r.listErrors.length === 0 && r.failures.length === 0) ? ok('正例：entry 存在且达到下限') : no('正例应通过');

    fs.writeFileSync(lf, 'assets/missing.txt|1\n');
    r = checkApk(apk, lf);
    (r.failures.length === 1 && r.failures[0].includes('缺 asset')) ? ok('负例：缺条目被抓到') : no('缺条目应失败');

    fs.writeFileSync(lf, 'assets/a.txt|17\n');
    r = checkApk(apk, lf);
    (r.failures.length === 1 && r.failures[0].includes('太小')) ? ok('负例：条目太小被抓到') : no('条目太小应失败');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  console.log(`通过 ${pass} / 失败 ${fail}`);
  return fail === 0 ? 0 : 1;
}

function main(argv) {
  if (argv.includes('--self-test')) return selfTest();
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log('用法: node assert-required-assets.js <apk> <required-assets.list> | --self-test');
    return 0;
  }
  if (argv.length !== 2) {
    console.error('✗ 用法: node assert-required-assets.js <apk> <required-assets.list> | --self-test');
    return 2;
  }
  const apk = path.resolve(argv[0]), listFile = path.resolve(argv[1]);
  if (!fs.existsSync(apk)) { console.error('✗ 找不到 APK：' + apk); return 2; }
  if (!fs.existsSync(listFile)) { console.error('✗ 找不到 required-assets 清单：' + listFile); return 2; }
  let out;
  try { out = checkApk(apk, listFile); } catch (e) { console.error('✗ 读取失败：' + e.message); return 2; }
  if (out.listErrors.length) {
    console.error('✗ required-assets 清单自身不合法：');
    for (const e of out.listErrors) console.error('  - ' + e);
    return 2;
  }
  printResults(out);
  if (out.failures.length) {
    console.error('✗ 关键 asset 检查未过（' + out.failures.length + ' 项）：');
    for (const f of out.failures) console.error('  - ' + f);
    return 1;
  }
  console.log(`✓ 关键 asset 全部在位且不小于下限（${out.rows.length} 项）`);
  return 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

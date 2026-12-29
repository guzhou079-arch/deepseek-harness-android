#!/usr/bin/env node
'use strict';
/**
 * apk-align.js —— APK STORE 条目对齐校验（无 zipalign 二进制时的等价判据）
 *
 * 对齐口径与 lib/ziptool.js 的 writeZip 一致：
 *   - 压缩条目（method != 0）不要求对齐（解压后使用）；
 *   - STORE 条目按名字取对齐值：resources.arsc=4、lib/*.so=16384、其余=4；
 *   - `--require-payload` 额外断言 assets/payload.zip 存在且是 STORE、4 字节对齐。
 * 本机没有可用的 zipalign 二进制；这个检查读的是 APK 真实中央目录/本地头的数据偏移，
 * 不信任打包脚本的自述。同时解析 lib/*.so 的 ELF 程序头，要求每个 PT_LOAD 的
 * p_align >= 16384（16KB 页设备）；ZIP 对齐与 ELF 对齐缺一不可。
 *
 * 用法：
 *   node apk-align.js <apk> [--require-payload]
 *   node apk-align.js --self-test
 * 退出码：0 通过；1 有 STORE 条目未对齐/必需条目缺失；2 用法或读取失败。
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { readZip, writeZip, crc32 } = require('./ziptool.js');
const { checkApkNativeElf16k, syntheticElf64 } = require('./elf-align.js');

function alignmentFor(name, method) {
  if (method !== 0) return 1;
  if (name === 'resources.arsc') return 4;
  if (/^lib\/.*\.so$/.test(name)) return 16384;
  return 4;
}

function checkEntries(entries, opts = {}) {
  const problems = [];
  let checked = 0;
  for (const e of entries) {
    if (e.method !== 0) continue;
    const align = alignmentFor(e.name, e.method);
    checked++;
    if (e.dataOffset % align !== 0) {
      problems.push(`${e.name}: STORE dataOffset=${e.dataOffset} 未按 ${align} 字节对齐（mod=${e.dataOffset % align}）`);
    }
  }
  const arsc = entries.filter((e) => e.name === 'resources.arsc');
  if (arsc.length !== 1) problems.push(`resources.arsc 数量=${arsc.length}（应为 1）`);
  else if (arsc[0].method !== 0) problems.push(`resources.arsc 不是 STORE（method=${arsc[0].method}）`);
  if (opts.requirePayload) {
    const p = entries.filter((e) => e.name === 'assets/payload.zip');
    if (p.length !== 1) problems.push(`assets/payload.zip 数量=${p.length}（应为 1）`);
    else {
      if (p[0].method !== 0) problems.push(`assets/payload.zip 不是 STORE（method=${p[0].method}）`);
      if (p[0].dataOffset % 4 !== 0) problems.push(`assets/payload.zip 未按 4 字节对齐（mod=${p[0].dataOffset % 4}）`);
    }
  }
  return { ok: problems.length === 0, problems, storeCount: checked, entries };
}

function checkApk(apkPath, opts = {}) {
  const entries = readZip(apkPath, { load: false });
  const r = checkEntries(entries, opts);
  if (opts.checkElf !== false) {
    const elf = checkApkNativeElf16k(apkPath, entries);
    r.problems.push(...elf.problems);
    r.elfChecked = elf.checked;
    r.ok = r.problems.length === 0;
  }
  return r;
}

/* 自测用：不经过 writeZip 的原始 STORE ZIP，能故意造出未对齐的条目。 */
function rawZip(file, items) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const it of items) {
    const name = Buffer.from(it.name, 'utf8');
    const data = it.data;
    const crc = crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0, 6);
    lh.writeUInt16LE(0, 8); lh.writeUInt16LE(0, 10); lh.writeUInt16LE(0, 12);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
    const local = Buffer.concat([lh, name, data]);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0, 8); ch.writeUInt16LE(0, 10); ch.writeUInt16LE(0, 12);
    ch.writeUInt16LE(0, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20);
    ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(name.length, 28);
    ch.writeUInt16LE(0, 30); ch.writeUInt16LE(0, 32); ch.writeUInt16LE(0, 34);
    ch.writeUInt16LE(0, 36); ch.writeUInt32LE(0, 38); ch.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([ch, name]));
    locals.push(local); offset += local.length;
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(0, 4); end.writeUInt16LE(0, 6);
  end.writeUInt16LE(items.length, 8); end.writeUInt16LE(items.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16); end.writeUInt16LE(0, 20);
  fs.writeFileSync(file, Buffer.concat([...locals, cd, end]));
}

function selfTest() {
  let pass = 0, fail = 0;
  const ok = (m) => { pass++; console.log('  ✓ ' + m); };
  const no = (m) => { fail++; console.log('  ✗ ' + m); };
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apk-align-selftest-'));
  try {
    const good = path.join(root, 'good.apk');
    writeZip([
      { name: 'resources.arsc', data: Buffer.alloc(64, 1), store: true },
      { name: 'assets/payload.zip', data: Buffer.alloc(256, 2), store: true },
      { name: 'lib/arm64-v8a/ok.so', data: syntheticElf64(16384), store: true },
      { name: 'classes.dex', data: Buffer.alloc(32, 3) },
    ], good);
    let r = checkApk(good, { requirePayload: true });
    r.ok ? ok('正例：writeZip 产出的 STORE 条目对齐') : no('正例应通过：' + r.problems.join('; '));

    const bad = path.join(root, 'bad.apk');
    rawZip(bad, [
      { name: 'x', data: Buffer.from('abc') },          // 让后续 STORE 条目错位
      { name: 'resources.arsc', data: Buffer.alloc(16, 1) },
    ]);
    r = checkApk(bad, { requirePayload: false });
    (!r.ok && r.problems.some((p) => p.includes('resources.arsc'))) ? ok('负例：未对齐的 resources.arsc 被抓到') : no('未对齐 resources.arsc 应失败');

    const noPayload = path.join(root, 'no-payload.apk');
    writeZip([{ name: 'resources.arsc', data: Buffer.alloc(8, 1), store: true }], noPayload);
    r = checkApk(noPayload, { requirePayload: true });
    (!r.ok && r.problems.some((p) => p.includes('assets/payload.zip'))) ? ok('负例：--require-payload 缺 payload 被抓到') : no('缺 payload 应失败');

    const badElf = path.join(root, 'bad-elf.apk');
    writeZip([
      { name: 'resources.arsc', data: Buffer.alloc(8, 1), store: true },
      { name: 'lib/arm64-v8a/bad.so', data: syntheticElf64(4096), store: true },
    ], badElf);
    r = checkApk(badElf, { requirePayload: false });
    (!r.ok && r.problems.some((p) => p.includes('16KB 页要求不满足'))) ? ok('负例：4KB 的 ELF PT_LOAD 被抓到') : no('4KB 对齐的 .so 应失败');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  console.log(`通过 ${pass} / 失败 ${fail}`);
  return fail === 0 ? 0 : 1;
}

function main(argv) {
  if (argv.includes('--self-test')) return selfTest();
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log('用法: node apk-align.js <apk> [--require-payload] | --self-test');
    return 0;
  }
  const apk = argv.find((a) => !a.startsWith('--'));
  if (!apk) { console.error('✗ 用法: node apk-align.js <apk> [--require-payload] | --self-test'); return 2; }
  if (!fs.existsSync(apk)) { console.error('✗ 找不到 APK：' + apk); return 2; }
  let r;
  try { r = checkApk(apk, { requirePayload: argv.includes('--require-payload') }); }
  catch (e) { console.error('✗ 读取失败：' + e.message); return 2; }
  if (!r.ok) {
    console.error('✗ APK 对齐检查未过：');
    for (const p of r.problems) console.error('  - ' + p);
    return 1;
  }
  console.log(`✓ APK 对齐检查通过（STORE ${r.storeCount} 条；resources.arsc STORE/4；` +
    (argv.includes('--require-payload') ? 'assets/payload.zip STORE/4；' : '未要求 payload；') +
    `ELF PT_LOAD ${r.elfChecked || 0} 个均 >=16KB）`);
  return 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { checkApk, checkEntries, alignmentFor };

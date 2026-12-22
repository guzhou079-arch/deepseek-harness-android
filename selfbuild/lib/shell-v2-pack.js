#!/usr/bin/env node
'use strict';
/**
 * shell-v2-pack.js —— 把 aapt2 产物、dex、shell-v2 assets、payload 装成完整 APK
 *
 * 用法：
 *   node shell-v2-pack.js --resources-apk <linked.apk> --dex <classes.dex>
 *        --assets-dir <shell-v2/assets> --payload <payload.zip> --out <unsigned.apk>
 *        [--summary <pack-summary.json>]
 *
 * 打包口径：
 *   - AndroidManifest.xml / resources.arsc 必须 STORE（资源表不能压缩）；
 *   - assets/payload.zip 用 STORE 且流式从源文件写（不整份进堆）；
 *   - 其余 res/* 资源、classes.dex、壳自带 asset 走 DEFLATE；
 *   - STORE 对齐交给 lib/ziptool.js 的 writeZip（resources.arsc 4、assets/payload.zip 4），
 *     再由 lib/apk-align.js 独立复核。
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { readZip, readEntry, writeZip } = require('./ziptool.js');

function fail(msg) { console.error('✗ ' + msg); return 2; }
function arg(argv, name) {
  const i = argv.indexOf('--' + name);
  return i < 0 ? undefined : argv[i + 1];
}
function walkFiles(dir, prefix = '') {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? prefix + '/' + ent.name : ent.name;
    const abs = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkFiles(abs, rel));
    else if (ent.isFile()) out.push(rel);
  }
  return out.sort();
}
function fileCrc32(file) {
  const fd = fs.openSync(file, 'r');
  const CH = 4 << 20;
  let crc = 0, size = 0;
  try {
    for (;;) {
      const buf = Buffer.allocUnsafe(CH);
      const n = fs.readSync(fd, buf, 0, CH, size);
      if (n === 0) break;
      crc = zlib.crc32(n === CH ? buf : buf.subarray(0, n), crc);
      size += n;
    }
  } finally { fs.closeSync(fd); }
  return { crc, size };
}

function main(argv) {
  const resApk = arg(argv, 'resources-apk');
  const dex = arg(argv, 'dex');
  const assetsDir = arg(argv, 'assets-dir');
  const libsDir = arg(argv, 'libs-dir');
  const payload = arg(argv, 'payload');
  const out = arg(argv, 'out');
  const summary = arg(argv, 'summary');
  for (const [k, v] of [['resources-apk', resApk], ['dex', dex], ['payload', payload]]) {
    if (!v) return fail('缺少参数 --' + k);
    if (!fs.existsSync(v)) return fail('输入不存在：' + v);
  }
  if (!out) return fail('缺少参数 --out');
  if (assetsDir && !fs.existsSync(assetsDir)) return fail('assets 目录不存在：' + assetsDir);
  if (libsDir && !fs.existsSync(libsDir)) return fail('native 库目录不存在：' + libsDir);
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });

  const items = new Map();
  for (const e of readZip(resApk, { load: false })) {
    const data = readEntry(resApk, e);
    const store = e.name === 'AndroidManifest.xml' || e.name === 'resources.arsc';
    items.set(e.name, { name: e.name, data, store });
  }
  if (!items.has('AndroidManifest.xml')) return fail('resources APK 缺 AndroidManifest.xml');
  if (!items.has('resources.arsc')) return fail('resources APK 缺 resources.arsc');

  items.set('classes.dex', { name: 'classes.dex', data: fs.readFileSync(dex) });

  if (assetsDir) {
    for (const rel of walkFiles(assetsDir)) {
      items.set('assets/' + rel, { name: 'assets/' + rel, data: fs.readFileSync(path.join(assetsDir, rel)) });
    }
  }

  if (libsDir) {
    // 原生库按 ABI 目录放在 lib/ 下；STORE 且 16K 对齐，交给系统在安装时解压到 nativeLibraryDir。
    for (const rel of walkFiles(libsDir)) {
      if (!/\.so$/.test(rel)) continue;
      items.set('lib/' + rel, {
        name: 'lib/' + rel, data: fs.readFileSync(path.join(libsDir, rel)), store: true,
      });
    }
  }

  const { crc, size } = fileCrc32(payload);
  items.set('assets/payload.zip', {
    name: 'assets/payload.zip', rawFile: payload, crc, usize: size,
  });

  writeZip([...items.values()], out);
  const back = readZip(out, { load: false });
  if (!summary) { console.log(`✓ APK 打包完成：${out}（${fs.statSync(out).size} 字节，条目 ${back.length}）`); return; }
  const doc = {
    schema: 1, kind: 'shell-v2-pack', out: path.resolve(out), size: fs.statSync(out).size,
    resourcesApk: path.resolve(resApk), dex: path.resolve(dex), payload: path.resolve(payload),
    assetsDir: assetsDir ? path.resolve(assetsDir) : null,
    entries: back.map((e) => ({
      name: e.name, method: e.method, csize: e.csize, usize: e.usize,
      dataOffset: e.dataOffset, dataOffsetMod4: e.dataOffset % 4,
    })),
  };
  fs.writeFileSync(summary, JSON.stringify(doc, null, 2) + '\n');
  console.log(`✓ APK 打包完成：${out}（${doc.size} 字节，条目 ${back.length}；摘要 ${summary}）`);
  return 0;
}

if (require.main === module) {
  try { const rc = main(process.argv.slice(2)); process.exit(rc || 0); }
  catch (e) { console.error('✗ ' + (e && e.message ? e.message : e)); process.exit(2); }
}

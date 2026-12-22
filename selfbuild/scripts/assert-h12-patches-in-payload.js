#!/usr/bin/env node
'use strict';
/**
 * assert-h12-patches-in-payload.js —— 断言 H12 三处冷启动补丁确实进了 payload。
 *
 * 为什么需要：
 *   H12 三处补丁（dsh-app-boot composeEntries 去重复 structuredClone、
 *   cordis-plugin-loader entries 栈迭代、dsh-config-editor inherited 缓存）
 *   在源码里是 selfbuild/patches/*.diff；但如果只落 diff、重建 payload 时漏打，
 *   包照样能出、verify 56/56 照样绿，装上去只是回到慢路径 —— 所以必须在成品包内
 *   逐项看字节。
 *
 * 用法：
 *   node assert-h12-patches-in-payload.js <apk | payload.zip> [--quiet]
 * 退出码：0 = 三处补丁都在；1 = 缺/退回旧实现；2 = 用法或读取错误。
 */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const SB = path.resolve(__dirname, '..');
const { readZip, readEntry } = require(path.join(SB, 'lib', 'ziptool.js'));
const INNER = 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/';
const QUIET = process.argv.includes('--quiet');

function die(msg, code) {
  console.error('✗ H12 payload 断言失败：' + msg);
  process.exit(code);
}

function resolvePayload(input) {
  if (!input) die('用法：node assert-h12-patches-in-payload.js <apk | payload.zip> [--quiet]', 2);
  const abs = path.resolve(input);
  if (!fs.existsSync(abs)) die('输入不存在：' + abs, 2);
  if (!abs.endsWith('.apk')) return { pay: abs, cleanup: () => {} };
  const base = fs.existsSync('/data/user/0/com.deepseek.harness/files/tmp')
    ? '/data/user/0/com.deepseek.harness/files/tmp'
    : os.tmpdir();
  const dir = fs.mkdtempSync(path.join(base, 'h12-pay-'));
  const out = path.join(dir, 'payload.zip');
  const r = spawnSync(process.execPath, [path.join(SB, 'lib', 'selfbuild.js'), 'payload-extract', abs, out], { encoding: 'utf8' });
  if (r.status !== 0) {
    fs.rmSync(dir, { recursive: true, force: true });
    die('从 APK 抽 payload 失败：' + String(r.stderr || r.stdout || '').slice(0, 300), 2);
  }
  return { pay: out, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

function main() {
  const input = process.argv.slice(2).find((a) => !a.startsWith('--'));
  const { pay, cleanup } = resolvePayload(input);
  try {
    let entries;
    try {
      entries = readZip(pay, { load: false });
    } catch (e) {
      die('读不了 payload zip：' + e.message, 2);
    }
    const byName = new Map(entries.map((e) => [e.name, e]));
    const read = (rel) => {
      const e = byName.get(INNER + rel);
      if (!e) die('payload 里缺文件：' + INNER + rel, 1);
      return readEntry(pay, e);
    };
    const checks = [];
    const check = (ok, msg) => {
      checks.push({ ok, msg });
      if (!QUIET) console.log((ok ? '  ✓ ' : '  ✗ ') + msg);
    };

    // 1) dsh-app-boot：composeEntries 去掉重复 structuredClone(layers.flat())，同时别丢掉已有的缓存与日志补丁
    const app = read('dsh-app-boot/lib/index.js').toString('utf8');
    check(!app.includes('structuredClone(layers.flat())'), 'dsh-app-boot composeEntries 不含 structuredClone(layers.flat())');
    check(app.includes('return applyPatches([], layers.flat(), (message, ...args) => {'), 'dsh-app-boot composeEntries 直接传 layers.flat()');
    check(app.includes('function parseEntryYamlCached(') && app.includes('androidPluginLog'), 'dsh-app-boot 仍保留 entry-yaml 缓存与 androidPluginLog');

    // 2) cordis-plugin-loader：EntryTree.entries() 改成显式栈迭代
    const loader = read('cordis-plugin-loader/lib/index.js').toString('utf8');
    check(loader.includes('const stack = [{ store: this.store, values: null, index: 0 }];')
      && loader.includes('while (stack.length)')
      && loader.includes('if (entry.subtree) stack.push({ store: entry.subtree.store, values: null, index: 0 });'),
      'cordis-plugin-loader entries() 为显式栈迭代');
    check(!loader.includes('yield* entry.subtree.entries();'), 'cordis-plugin-loader 不再递归 yield* 子树 entries');

    // 3) dsh-config-editor：inherited() 在 configuration() 内缓存 target.layer 的合成
    const editor = read('dsh-config-editor/lib/index.js').toString('utf8');
    check(editor.includes('const h12inheritedCache = new Map();')
      && editor.includes('function inherited(entry, target, h12cache)')
      && editor.includes('h12cache.get(target.layer)')
      && editor.includes('return structuredClone(h12hit.rows.get(entry.options.id)?.config ?? {});'),
      'dsh-config-editor inherited 缓存新行在位');
    check(!editor.includes('function inherited(entry, target) {'), 'dsh-config-editor 不再是未带缓存的旧 inherited 签名');

    if (!QUIET) {
      console.log(`  payload: ${pay}`);
      console.log(`  大小：app-boot=${Buffer.byteLength(app)} / cordis-plugin-loader=${Buffer.byteLength(loader)} / dsh-config-editor=${Buffer.byteLength(editor)}（2.1.47 参考 255159/39798/18745）`);
    }
    const bad = checks.filter((c) => !c.ok).length;
    if (bad) { console.error(`✗ H12 三补丁断言：${bad} 项不通过`); process.exitCode = 1; }
    else console.log('✓ H12 三补丁在 payload 内全部到位');
  } finally {
    cleanup();
  }
}

main();

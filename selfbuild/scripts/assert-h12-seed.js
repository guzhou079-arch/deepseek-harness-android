#!/usr/bin/env node
'use strict';
/*
 * assert-h12-seed.js —— H12 静态前端种子与本次 payload 的一致性门禁。
 *
 * 用法：
 *   node assert-h12-seed.js --assets <shell-v2/assets> --payload <payload.zip>
 *
 * payload.zip 必须带 payload-manifest.json（构建里 make-payload-manifest.js 的产物）。
 * 检查：
 *   - 种子目录内的 HTML、清单与全部资源文件完整，sha256/bytes 自洽；
 *   - 种子 boot release 与 payload 内核版本、client-modules 里的 commit 一致；
 *   - 种子里所有非 /plugins 的静态前端资源都能在 payload 的 dsh-web-frontend/dist 找到同 hash；
 *   - 种子 HTML 里没有会把测试行为带进真实壳的护栏字符串，且确实带 H12 runtime。
 * 退出码：0 通过；1 校验失败；2 用法错误。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const MANIFEST_NAME = 'seed-manifest.json';
const FRONTEND_DIST_SUFFIX = '/dsh/node_modules/@deepseek-ai/dsh-web-frontend/dist/';
const CLIENT_MODULES_SUFFIX = '/dsh/node_modules/@deepseek-ai/dsh-client-modules/lib/index.js';
const TEST_GUARD_STRINGS = ['No prompt in this experiment', 'Only the private test origin is allowed'];

function usage(code) {
  console.error('用法: node assert-h12-seed.js --assets <shell-v2/assets> --payload <payload.zip>');
  process.exit(code);
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (key === '--help' || key === '-h') usage(0);
    if (key !== '--assets' && key !== '--payload') usage(2);
    const value = argv[i + 1];
    if (!value || value.startsWith('--')) usage(2);
    out[key.slice(2)] = value;
    i += 1;
  }
  if (!out.assets || !out.payload) usage(2);
  return { assets: path.resolve(out.assets), payload: path.resolve(out.payload) };
}

function readZipEntry(payload, entry) {
  try {
    return execFileSync('unzip', ['-p', payload, entry], { maxBuffer: 64 * 1024 * 1024 });
  } catch (error) {
    const detail = error && error.stderr ? String(error.stderr).trim() : (error && error.message) || String(error);
    throw new Error(`读取 payload 条目 ${entry} 失败：${detail}`);
  }
}

function assert(ok, message) {
  if (!ok) throw new Error(message);
}

function safeName(name) {
  return typeof name === 'string' && name.length > 0
    && !name.includes('/') && !name.includes('\\') && !name.includes('..');
}

function findSingleFile(files, suffix, what) {
  const hits = Object.keys(files).filter((key) => key.endsWith(suffix));
  assert(hits.length === 1, `${what} 在 payload 中应恰好有一份（后缀 ${suffix}），实际 ${hits.length} 份`);
  return hits[0];
}

const SEED_ORIGIN = 'https://h12.invalid';

function decodeHtmlEntities(text) {
  return text
    .replace(/&amp;/gi, '&')
    .replace(/&#38;/g, '&')
    .replace(/&#x26;/gi, '&');
}

// 种子 HTML 里 href/src 引用的同源资源必须都在 seed 清单里：壳的种子拦截只认精确 key，
// 缺 key 时请求会落到还没就绪的引擎端口，冷启动就丢样式/丢脚本。
function htmlResourceKeys(html) {
  const keys = new Set();
  const refPattern = /\b(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  let match;
  while ((match = refPattern.exec(html)) !== null) {
    const raw = decodeHtmlEntities(match[1] !== undefined ? match[1] : match[2]).trim();
    if (!raw || raw.startsWith('#')) continue;
    if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^https?:/i.test(raw)) continue;
    let url;
    try {
      url = new URL(raw, SEED_ORIGIN + '/');
    } catch {
      continue;
    }
    if (url.origin !== SEED_ORIGIN) continue;
    keys.add(url.pathname + (url.search || ''));
  }
  return keys;
}

function main() {
  const { assets, payload } = parseArgs(process.argv.slice(2));
  const seedDir = path.join(assets, 'h12-seed');
  const manifestPath = path.join(seedDir, MANIFEST_NAME);
  assert(fs.existsSync(manifestPath), `缺少 ${manifestPath}`);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert(manifest.version === 1, `不支持的种子清单版本：${String(manifest.version)}`);
  assert(manifest.release && manifest.release.version && manifest.release.commit,
    '种子清单缺少 release.version / release.commit');
  assert(Array.isArray(manifest.rows) && manifest.rows.length > 0, '种子清单 rows 为空');

  const seenKeys = new Set();
  const seenFiles = new Set();
  let htmlRow = null;
  let staticChecked = 0;
  for (const row of manifest.rows) {
    assert(row && typeof row.key === 'string' && row.key.startsWith('/'), '种子行缺少合法 key');
    assert(!seenKeys.has(row.key), `种子 key 重复：${row.key}`);
    seenKeys.add(row.key);
    assert(safeName(row.file), `种子行文件名非法：${String(row.file)}`);
    assert(!seenFiles.has(row.file), `种子文件被重复引用：${row.file}`);
    seenFiles.add(row.file);
    assert(typeof row.type === 'string' && row.type.length > 0, `${row.key} 缺少 MIME type`);
    assert(Number.isInteger(row.bytes) && row.bytes >= 0, `${row.key} bytes 非法`);
    assert(typeof row.sha256 === 'string' && /^[0-9a-f]{64}$/.test(row.sha256), `${row.key} sha256 非法`);
    if (row.key === '/') htmlRow = row;
  }
  assert(htmlRow, '种子清单里没有根文档 /');

  const onDisk = fs.readdirSync(seedDir);
  for (const name of onDisk) {
    if (name !== MANIFEST_NAME) assert(seenFiles.has(name), `种子目录存在未被清单引用的文件：${name}`);
  }
  for (const row of manifest.rows) {
    const file = path.join(seedDir, row.file);
    assert(fs.existsSync(file), `种子资源缺失：${row.file}`);
    const body = fs.readFileSync(file);
    assert(body.length === row.bytes, `${row.key} 大小不符：清单 ${row.bytes}，实际 ${body.length}`);
    const digest = crypto.createHash('sha256').update(body).digest('hex');
    assert(digest === row.sha256, `${row.key} sha256 不符`);
  }

  const payloadManifestBytes = readZipEntry(payload, 'payload-manifest.json');
  const payloadManifestSha = crypto.createHash('sha256').update(payloadManifestBytes).digest('hex');
  const payloadManifest = JSON.parse(payloadManifestBytes.toString('utf8'));
  assert(typeof manifest.payloadManifestSha256 === 'string' && /^[0-9a-f]{64}$/.test(manifest.payloadManifestSha256),
    '种子清单缺少合法 payloadManifestSha256');
  assert(manifest.payloadManifestSha256 === payloadManifestSha,
    `payload 清单 SHA 不一致：种子 ${manifest.payloadManifestSha256}，payload ${payloadManifestSha}`);
  assert(payloadManifest.kernelVersion === manifest.release.version,
    `内核版本不一致：种子 ${manifest.release.version}，payload ${String(payloadManifest.kernelVersion)}`);
  assert(payloadManifest.files && typeof payloadManifest.files === 'object' && !Array.isArray(payloadManifest.files),
    'payload 清单缺少 files 映射');

  const files = payloadManifest.files;
  const commitSource = findSingleFile(files, CLIENT_MODULES_SUFFIX, 'client-modules 源码');
  const commitText = readZipEntry(payload, commitSource).toString('utf8');
  const commitMatch = /const\s+commit\s*=\s*"([^"]+)"/.exec(commitText);
  assert(commitMatch, `无法从 ${commitSource} 解析 commit`);
  assert(commitMatch[1] === manifest.release.commit,
    `commit 不一致：种子 ${manifest.release.commit}，payload ${commitMatch[1]}`);

  for (const row of manifest.rows) {
    if (row.key === '/' || row.key.startsWith('/plugins/')) continue;
    const rel = row.key.slice(1).split('?')[0];
    assert(rel && !rel.includes('..') && !rel.startsWith('/'), `静态资源 key 非法：${row.key}`);
    const payloadFile = findSingleFile(files, FRONTEND_DIST_SUFFIX + rel, `静态资源 ${rel}`);
    const entry = files[payloadFile];
    assert(entry && entry.sha256 === row.sha256 && entry.size === row.bytes,
      `静态资源与 payload 不一致：${row.key}（payload ${payloadFile}）`);
    staticChecked += 1;
  }

  const html = fs.readFileSync(path.join(seedDir, htmlRow.file), 'utf8');
  const htmlRefs = htmlResourceKeys(html);
  const missingRefs = [...htmlRefs].filter((key) => !seenKeys.has(key));
  assert(missingRefs.length === 0,
    `种子 HTML 引用的资源不在种子清单里（冷启动时请求拿不到）：${missingRefs.join(', ')}`);
  assert(html.includes('window.h12Link'), '种子 HTML 里没有 window.h12Link，H12 runtime 未注入');
  assert(html.includes('__DSH_DIRECTORY_PICKER_BACKEND__'),
    '种子 HTML 缺少目录选择器通告，工作区的「添加工作区」入口会消失');
  assert(html.includes('__DSH_REMOTE_ACCESS__'),
    '种子 HTML 缺少 owner 的远程访问基线，HMR 的插件列表同步会被 whenAccess 挡住');
  for (const bad of TEST_GUARD_STRINGS) {
    assert(!html.includes(bad), `种子 HTML 仍含测试护栏字符串：${bad}`);
  }
  let bootRelease = null;
  const bootMatch = /globalThis\["__DSH_BOOT__"\]\s*=\s*(\{[\s\S]*?\})\s*<\/script>/.exec(html);
  if (bootMatch) {
    try {
      bootRelease = JSON.parse(bootMatch[1]).release || null;
    } catch (error) {
      throw new Error('种子 HTML 的 __DSH_BOOT__ 不是合法 JSON：' + error.message);
    }
  }
  if (!bootRelease) {
    const releaseMatch = /"release"\s*:\s*\{[^}]*"version"\s*:\s*"([^"]+)"[^}]*"commit"\s*:\s*"([^"]+)"/.exec(html);
    if (releaseMatch) bootRelease = { version: releaseMatch[1], commit: releaseMatch[2] };
  }
  assert(bootRelease, '种子 HTML 里找不到 boot release');
  assert(bootRelease.version === manifest.release.version && bootRelease.commit === manifest.release.commit,
    `种子 HTML 与清单 release 不一致：HTML ${bootRelease.version}/${bootRelease.commit}，清单 ${manifest.release.version}/${manifest.release.commit}`);

  let totalBytes = 0;
  for (const row of manifest.rows) totalBytes += row.bytes;
  console.log(`✓ H12 种子自洽：${manifest.rows.length} 行 / ${onDisk.length} 文件 / ${totalBytes} B；` +
    `release ${manifest.release.version}/${manifest.release.commit}；` +
    `payload manifest ${payloadManifestSha.slice(0, 12)}…；` +
    `payload 内核版本一致，${staticChecked} 个静态前端资源 hash 一致，` +
    `HTML 引用 ${htmlRefs.size} 个资源都在清单，无测试护栏`);
}

try {
  main();
} catch (error) {
  console.error('✗ H12 种子门禁失败：' + (error && error.message ? error.message : error));
  process.exit(1);
}

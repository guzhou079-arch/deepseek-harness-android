#!/usr/bin/env node
/*
 * build-seed.mjs —— 从当前 DSH 安装确定性生成 H12 初始种子。
 *
 * 不启动引擎、不需要浏览器：用官方 Web 客户端注册表组装种子页面，
 * 再枚举页面 boot 真正可能用到的资源，逐个从 DSH 安装目录生成内容。
 * 页面/插件/静态资源都来自同一份 DSH 安装；产物发布前仍要经过
 * assert-h12-seed.js 与隔离 flow 验证。
 *
 * 用法：
 *   node build-seed.mjs --out <输出目录> --payload <带 payload-manifest.json 的 zip> [--dsh ...] [--force] [--verbose]
 *   node build-seed.mjs --out <输出目录> --payload-manifest-sha <sha256> [--dsh ...]
 *   必须提供 --payload 或 --payload-manifest-sha 之一；种子清单会记下它，
 *   构建门禁和真机壳据此确认看到的是同一代 payload。
 *   --dsh 未给时读 DSH_INSTALL_DIR。--force 只允许覆盖名为 h12-seed 的目录。
 *
 * 资源口径（superset）：
 *   - 种子页 HTML（/）；
 *   - HTML 引用的同源 URL 与图上的全部 plugin batch；
 *   - dsh-web-frontend/dist 下的全部静态文件；
 *   - 启动图的每个包在 lib/client.*.js 下的额外 client 文件（含 React chunks）。
 * 页面运行时不请求懒加载的语言高亮 chunks，但把它们一并放进种子，
 * 避免升级后新出现的启动 chunk 立刻变成线上缺件；取不到的内容跳过。
 */
import {
  existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import {basename, dirname, join, relative, resolve, sep} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const MANIFEST_NAME = 'seed-manifest.json';
const CLIENT_CHUNK = /^client\..+\.js$/;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.json': 'application/json',
};
function mimeOf(file) {
  const dot = file.lastIndexOf('.');
  return dot >= 0 ? MIME[file.slice(dot).toLowerCase()] ?? null : null;
}

function usage(code) {
  const text = '用法: node build-seed.mjs --out <输出目录> --payload <payload-with-manifest.zip>|--payload-manifest-sha <sha256>' +
    ' [--dsh <@deepseek-ai/dsh 目录>] [--force] [--verbose]';
  if (code === 0) console.log(text);
  else console.error(text);
  process.exit(code);
}

function parseArgs(argv) {
  const out = {force: false, verbose: false};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') usage(0);
    if (arg === '--force') { out.force = true; continue; }
    if (arg === '--verbose') { out.verbose = true; continue; }
    if (arg === '--out' || arg === '--dsh' || arg === '--payload' || arg === '--payload-manifest-sha') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) usage(2);
      if (arg === '--out') out.out = value;
      else if (arg === '--dsh') out.dsh = value;
      else if (arg === '--payload') out.payload = value;
      else out.payloadManifestSha = value;
      i += 1;
      continue;
    }
    usage(2);
  }
  if (!out.out) usage(2);
  return out;
}

function walkFiles(dir) {
  const found = [];
  for (const entry of readdirSync(dir, {withFileTypes: true})) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...walkFiles(full));
    else if (entry.isFile()) found.push(full);
  }
  return found;
}

function sha256(body) {
  return createHash('sha256').update(body).digest('hex');
}

function kindOf(key) {
  if (key === '/') return 'html';
  if (key.startsWith('/plugins/')) return 'plugin';
  if (key.startsWith('/assets/')) return 'asset';
  return 'other';
}

function replaceDirLinear(tmp, out, force) {
  if (!existsSync(out)) {
    renameSync(tmp, out);
    return;
  }
  if (!force) throw new Error('输出目录已存在；如需替换请加 --force（只允许 h12-seed）');
  if (basename(out) !== 'h12-seed') {
    throw new Error('--force 只允许替换名为 h12-seed 的目录：' + out);
  }
  const backup = out + '.bak-' + Date.now();
  if (existsSync(backup)) throw new Error('备份路径已存在：' + backup);
  renameSync(out, backup);
  try {
    renameSync(tmp, out);
  } catch (error) {
    renameSync(backup, out);
    throw error;
  }
  rmSync(backup, {recursive: true, force: true});
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.dsh) process.env.DSH_INSTALL_DIR = opts.dsh;
  if (!process.env.DSH_INSTALL_DIR) {
    throw new Error('请用 --dsh 或 DSH_INSTALL_DIR 指明与 payload 匹配的 @deepseek-ai/dsh 安装目录');
  }
  const outAbs = resolve(opts.out);
  if (existsSync(outAbs) && !opts.force) {
    throw new Error('输出目录已存在；确认要替换时请先加 --force（只允许 h12-seed）：' + outAbs);
  }
  if (opts.force && basename(outAbs) !== 'h12-seed') {
    throw new Error('--force 只允许替换名为 h12-seed 的目录：' + outAbs);
  }

  const [{page}, {origin}, inventory] = await Promise.all([
    import('./page.mjs'),
    import('./assemble.mjs'),
    import('./inventory.mjs'),
  ]);
  const {ns, pkgDir, versionId, commitId} = inventory;
  const site = page({parallelSync: true, parallelDefer: true, coalesceStyles: true, autoConnect: true});
  if (site.graph.release.version !== versionId || site.graph.release.commit !== commitId) {
    throw new Error('生成的 release 与 DSH 安装不一致：' + JSON.stringify(site.graph.release));
  }

  if (Boolean(opts.payload) === Boolean(opts.payloadManifestSha)) {
    throw new Error('必须且只能提供 --payload <payload-with-manifest.zip> 或 --payload-manifest-sha <sha256> 之一');
  }
  let payloadManifestSha;
  if (opts.payloadManifestSha) {
    payloadManifestSha = String(opts.payloadManifestSha).toLowerCase();
  } else {
    let bytes;
    try {
      bytes = execFileSync('unzip', ['-p', opts.payload, 'payload-manifest.json'], {maxBuffer: 64 * 1024 * 1024});
    } catch (error) {
      const detail = error && error.stderr ? String(error.stderr).trim() : (error && error.message) || String(error);
      throw new Error('从 payload 读取 payload-manifest.json 失败：' + detail);
    }
    let payloadManifest;
    try {
      payloadManifest = JSON.parse(bytes.toString('utf8'));
    } catch (error) {
      throw new Error('payload-manifest.json 不是合法 JSON：' + error.message);
    }
    if (payloadManifest.kernelVersion !== versionId) {
      throw new Error('payload 内核版本与 DSH 安装不一致：payload ' + payloadManifest.kernelVersion + '，DSH ' + versionId);
    }
    payloadManifestSha = sha256(bytes);
  }
  if (!/^[0-9a-f]{64}$/.test(payloadManifestSha)) {
    throw new Error('payload 清单 SHA 必须是 64 位十六进制');
  }

  const dist = join(pkgDir(ns + 'web-frontend'), 'dist');
  const direct = new Map();
  for (const file of walkFiles(dist)) {
    const type = mimeOf(file);
    if (!type) continue;
    direct.set('/' + relative(dist, file).split(sep).join('/'), {body: readFileSync(file), type});
  }

  const keys = new Set(['/']);
  for (const key of direct.keys()) keys.add(key);
  const addKey = (value) => {
    let url;
    try {
      url = new URL(String(value).replace(/&amp;/g, '&'), origin);
    } catch {
      return;
    }
    if (url.origin !== origin || url.username || url.password) return;
    keys.add(url.pathname + url.search);
  };

  for (const match of site.html.matchAll(/(?:src|href)=["']([^"']+)["']/g)) addKey(match[1]);
  for (const batch of site.graph.batches) addKey(batch.url);

  for (const entry of site.graph.entries) {
    const lib = join(pkgDir(entry.id), 'lib');
    if (!existsSync(lib) || !statSync(lib).isDirectory()) continue;
    for (const entryFile of readdirSync(lib, {withFileTypes: true})) {
      if (!entryFile.isFile() || !CLIENT_CHUNK.test(entryFile.name)) continue;
      addKey(`/plugins/${entry.id}/${entryFile.name}?rev=${entry.rev}`);
    }
  }

  const fetched = new Map(direct);
  const skipped = [];
  for (const key of [...keys].sort()) {
    if (fetched.has(key)) continue;
    const response = await site.fetchLocal(new URL(key, origin));
    if (!response) {
      const fallback = direct.get(key.split('?')[0]);
      if (fallback) {
        fetched.set(key, fallback);
        continue;
      }
      skipped.push(key);
      continue;
    }
    fetched.set(key, {body: Buffer.from(response.body), type: response.type});
  }
  if (!fetched.has('/')) throw new Error('连根页面 / 都没有生成出来');

  for (const batch of site.graph.batches) {
    const url = new URL(batch.url, origin);
    const key = url.pathname + url.search;
    if (!fetched.has(key)) throw new Error('plugin batch 没有生成：' + key);
  }

  const rows = [];
  const resources = [...fetched.keys()].sort();
  for (const key of resources) {
    const value = fetched.get(key);
    const file = 'res-' + String(rows.length + 1).padStart(4, '0') + '.bin';
    rows.push({
      key,
      file,
      type: value.type,
      bytes: value.body.length,
      sha256: sha256(value.body),
      kind: kindOf(key),
    });
  }
  const manifest = {
    version: 1,
    release: site.graph.release,
    graphRev: site.graph.rev,
    payloadManifestSha256: payloadManifestSha,
    rows,
  };

  const parent = dirname(outAbs);
  mkdirSync(parent, {recursive: true});
  const tmp = outAbs + '.tmp-' + process.pid + '-' + Date.now();
  if (existsSync(tmp)) throw new Error('临时输出目录已存在：' + tmp);
  mkdirSync(tmp, {recursive: true});
  try {
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      writeFileSync(join(tmp, row.file), fetched.get(row.key).body);
    }
    writeFileSync(join(tmp, MANIFEST_NAME), JSON.stringify(manifest));
    replaceDirLinear(tmp, outAbs, opts.force);
  } finally {
    if (existsSync(tmp)) rmSync(tmp, {recursive: true, force: true});
  }

  const totalBytes = rows.reduce((sum, row) => sum + row.bytes, 0);
  console.log(`✓ H12 种子已生成：${rows.length} 行 / ${totalBytes} B → ${outAbs}`);
  console.log(`  release ${manifest.release.version}/${manifest.release.commit}；` +
    `payload manifest ${payloadManifestSha.slice(0, 12)}…；批次 ${site.graph.batches.length}；跳过不可取候选 ${skipped.length}`);
  if (opts.verbose && skipped.length) {
    for (const key of skipped) console.log('  skip ' + key);
  }
}

main().catch((error) => {
  console.error('✗ H12 种子生成失败：' + (error && error.stack ? error.stack : error));
  process.exit(1);
});

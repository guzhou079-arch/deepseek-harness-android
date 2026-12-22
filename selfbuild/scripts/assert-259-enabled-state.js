#!/usr/bin/env node
'use strict';
/**
 * assert-259-enabled-state.js —— 插件开启态核查（成品包内 payload；文件名沿用自 2.1.59）。
 *
 * 为什么需要：
 *   cordis.patch.yml 是最容易「装配时改了、打包时用的却是旧 payload」的一处；
 *   光看 overlay 不算数，必须拆成品包的 payload 逐项断言。2.1.59–2.1.61 曾把
 *   t085/t086/t089 默认开启，2.1.62 起按实测启动成本（约 1.5–2s）改回条目级
 *   disabled + config.enabled:false；smart-search 管线与 t093 的 dark 状态不变：
 *     - dsh-smart-search：pipelineEnabled: true（旧 payload 是 false）；
 *     - t085-perf-trace / t086-agent-chain / t089-longtask：disabled:true + config.enabled:false
 *       （2.1.62 起；条目级 disabled 让 loader 不实例化，config.enabled 双保险）；
 *     - t093-app-skills：disabled:true + config.enabled:false（仍 dark）；
 *     - 五个包的 payload 文件数：smart-search 7（含 lib/pipeline.js）、t085 7（含 lib/client.js）、
 *       t086 6、t089 5、t093 14；
 *     - t085 的客户端声明在（package.json dsh.client + exports["./client"]，且 lib/client.js 在 payload）。
 *   客户端索引页是否发布 t085-perf-trace/client.js 取决于条目是否启用，要起引擎才能看
 *   （见隔离 smoke）；本脚本只静态确认声明与文件在位。
 *
 * 用法：
 *   node assert-259-enabled-state.js <apk | payload.zip> [--quiet]
 * 退出码：0 = 全部通过；1 = 有一项不符（打印具体条目）；2 = 用法/读取错误。
 */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');

const SB = path.resolve(__dirname, '..');
const { readZip, readEntry } = require(path.join(SB, 'lib', 'ziptool.js'));
const PROF = 'dshhome/profiles/web/node_modules/';
const QUIET = process.argv.includes('--quiet');

function die(msg, code) {
  console.error('✗ 插件开启态核查失败：' + msg);
  process.exit(code);
}

function resolvePayload(input) {
  if (!input) die('用法：node assert-259-enabled-state.js <apk | payload.zip> [--quiet]', 2);
  const abs = path.resolve(input);
  if (!fs.existsSync(abs)) die('输入不存在：' + abs, 2);
  if (!abs.endsWith('.apk')) return { pay: abs, cleanup: () => {} };
  const base = fs.existsSync('/data/user/0/com.deepseek.harness/files/tmp')
    ? '/data/user/0/com.deepseek.harness/files/tmp'
    : os.tmpdir();
  const dir = fs.mkdtempSync(path.join(base, 'state259-'));
  const out = path.join(dir, 'payload.zip');
  const r = spawnSync(process.execPath, [path.join(SB, 'lib', 'selfbuild.js'), 'payload-extract', abs, out], { encoding: 'utf8' });
  if (r.status !== 0) {
    fs.rmSync(dir, { recursive: true, force: true });
    die('从 APK 抽 payload 失败：' + String(r.stderr || r.stdout || '').slice(0, 300), 2);
  }
  return { pay: out, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

/** 截取 cordis.patch.yml 里以 `- id: <id>` 开头的条目块（缩进到同级的下一个 `- ` 为止）。 */
function entryBlock(text, id) {
  const lines = text.split('\n');
  const re = new RegExp('^(\\s*)-\\s+id:\\s*[\'"]?' + id + '[\'"]?\\s*(?:#.*)?$');
  let start = -1;
  let indent = 0;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*#/.test(lines[i])) continue;
    const m = re.exec(lines[i]);
    if (m) { start = i; indent = m[1].length; break; }
  }
  if (start < 0) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (!lines[i].trim() || /^\s*#/.test(lines[i])) continue;
    const m = /^(\s*)-\s/.exec(lines[i]);
    if (m && m[1].length <= indent) { end = i; break; }
  }
  return lines.slice(start, end).join('\n');
}

/** 取条目块里直接 config: 下的子内容（按缩进收拢）。 */
function configBlock(block) {
  if (!block) return null;
  const lines = block.split('\n');
  let start = -1;
  let indent = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*)config:\s*(?:#.*)?$/.exec(lines[i]);
    if (m) { start = i; indent = m[1].length; break; }
  }
  if (start < 0) return null;
  const out = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || /^\s*#/.test(line)) { out.push(line); continue; }
    const ind = (line.match(/^\s*/) || [''])[0].length;
    if (ind <= indent) break;
    out.push(line);
  }
  return out.join('\n');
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
    const read = (name) => {
      const e = byName.get(name);
      if (!e) die('payload 里缺文件：' + name, 1);
      return readEntry(pay, e).toString('utf8');
    };

    const cordis = read('dshhome/cordis.patch.yml');
    const problems = [];
    const ok = (cond, msg) => {
      if (!cond) problems.push(msg);
      if (!QUIET) console.log((cond ? '  ✓ ' : '  ✗ ') + msg);
    };

    // smart-search：pipelineEnabled: true
    const ss = entryBlock(cordis, 'smart-search');
    const ssCfg = configBlock(ss) || '';
    ok(/^\s+pipelineEnabled:\s*true\s*(?:#.*)?$/m.test(ssCfg), 'smart-search.pipelineEnabled: true');
    ok(!/^\s+pipelineEnabled:\s*false\s*(?:#.*)?$/m.test(ssCfg), 'smart-search 不残留 pipelineEnabled: false');

    // t085 / t086 / t089：2.1.62 起关闭（disabled:true + config.enabled:false）
    for (const id of ['t085-perf-trace', 't086-agent-chain', 't089-longtask']) {
      const block = entryBlock(cordis, id);
      ok(!!block, `cordis 找到 ${id} 条目`);
      if (!block) continue;
      ok(/^\s*disabled:\s*true\s*(?:#.*)?$/m.test(block), `${id} 保持 disabled: true`);
      const cfg = configBlock(block) || '';
      ok(/^\s+enabled:\s*false\s*(?:#.*)?$/m.test(cfg), `${id}.config.enabled: false`);
      ok(!/^\s+enabled:\s*true\s*(?:#.*)?$/m.test(cfg), `${id} 不残留 enabled: true`);
    }

    // t093：仍 dark
    const t93 = entryBlock(cordis, 't093-app-skills');
    const t93Cfg = configBlock(t93 || '') || '';
    ok(/^\s*disabled:\s*true\s*(?:#.*)?$/m.test(t93 || ''), 't093-app-skills 保持 disabled: true');
    ok(/^\s+enabled:\s*false\s*(?:#.*)?$/m.test(t93Cfg), 't093-app-skills.config.enabled: false');
    ok(!/^\s+enabled:\s*true\s*(?:#.*)?$/m.test(t93Cfg), 't093-app-skills 不残留 enabled: true');

    // 包内文件清单（profile 侧）
    const names = entries.map((e) => e.name);
    const expect = {
      'dsh-smart-search': { count: 7, required: ['lib/pipeline.js', 'lib/index.js', 'lib/core.js', 'lib/client.js', 'package.json'] },
      't085-perf-trace': { count: 7, required: ['lib/client.js', 'lib/index.js', 'package.json'] },
      't086-agent-chain': { count: 6, required: ['lib/index.js', 'package.json'] },
      't089-longtask': { count: 5, required: ['lib/index.js', 'package.json'] },
      't093-app-skills': { count: 14, required: ['lib/index.js', 'package.json'] },
    };
    for (const [pkg, spec] of Object.entries(expect)) {
      const prefix = PROF + pkg + '/';
      const files = names.filter((n) => n.startsWith(prefix)).map((n) => n.slice(prefix.length));
      ok(files.length === spec.count, `${pkg} 在 payload 中有 ${spec.count} 个文件（实际 ${files.length}）`);
      for (const req of spec.required) ok(files.includes(req), `${pkg} 含 ${req}`);
    }

    // t085 客户端声明（运行时索引页由引擎生成；这里静态确认可被发现）
    const t85Pkg = read(PROF + 't085-perf-trace/package.json');
    let t85 = null;
    try { t85 = JSON.parse(t85Pkg); } catch {}
    ok(!!(t85 && t85.dsh && t85.dsh.client && t85.dsh.client.platform === 'web'), 't085 package.json dsh.client.platform: web');
    ok(!!(t85 && t85.exports && t85.exports['./client'] === './lib/client.js'), 't085 exports["./client"] -> ./lib/client.js');
    ok(byName.has(PROF + 't085-perf-trace/lib/client.js'), 't085-perf-trace/lib/client.js 在 payload 内');

    if (!QUIET) {
      console.log(`  payload: ${pay}`);
      console.log('  客户端索引：引擎启动时按启用插件生成（t085 2.1.62 起关闭，索引不应再发布其 client.js；需隔离 smoke 核对）');
    }
    if (problems.length) {
      console.error(`✗ 插件开启态核查：${problems.length} 项不符`);
      process.exitCode = 1;
    } else {
      console.log('✓ 插件开启态核查通过（smart-search 开；t085/t086/t089 关；t093 仍 dark；五包文件齐全）');
    }
  } finally {
    cleanup();
  }
}

main();

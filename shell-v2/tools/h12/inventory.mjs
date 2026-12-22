import {readFileSync, existsSync, realpathSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';

const rootInput = process.env.DSH_INSTALL_DIR;
if (!rootInput) {
  throw new Error('DSH_INSTALL_DIR 必须指向与 payload 匹配的 @deepseek-ai/dsh 安装目录');
}
export const root = realpathSync(rootInput);
export const ns = '@deepseek-ai/dsh-';
export const local = createRequire(join(root, 'package.json'));
export const pkgDir = name => join(root, 'node_modules', name);
export const read = file => readFileSync(file, 'utf8');
export const versionId = JSON.parse(read(join(root, 'package.json'))).version;
if (!versionId) throw new Error('无法从 ' + join(root, 'package.json') + ' 读取 version');

// 引擎把 build commit 写在 client-modules 源码里，并据此生成 release；
// 种子必须和它一致，不能在这里写死。
const clientModulesFile = join(pkgDir(ns + 'client-modules'), 'lib', 'index.js');
if (!existsSync(clientModulesFile)) throw new Error('缺少 client-modules 源码：' + clientModulesFile);
const commitMatch = /const\s+commit\s*=\s*"([^"]+)"/.exec(read(clientModulesFile));
if (!commitMatch) throw new Error('无法从 ' + clientModulesFile + ' 解析 build commit');
export const commitId = commitMatch[1];

const yaml = local('yaml');
const official = new Map();
const tag = name => name.match(/^@[^/]+\/[^/]+|^[^/]+/)[0];
for (const bundle of ['base', 'web-app']) {
  const dir = pkgDir(ns + bundle);
  const meta = JSON.parse(read(join(dir, 'package.json')));
  for (const file of [meta.dsh.bundle.patch].flat()) {
    const doc = yaml.parseDocument(read(join(dir, file)), {logLevel: 'silent'});
    if (doc.errors.length) throw doc.errors[0];
    for (const op of doc.toJS()) {
      for (const row of op.insert ?? []) {
        if (row.name?.startsWith(ns)) {
          official.set(row.id, {...row, source: bundle + '/' + file.replace(/^\.\//, '')});
        }
      }
      if (op.id && official.has(op.id) && 'disabled' in op) official.get(op.id).disabled = op.disabled;
    }
  }
}

function describe(name, source, disabled) {
  const pkgFile = join(pkgDir(name), 'package.json');
  if (!existsSync(pkgFile)) return undefined;
  const pkg = JSON.parse(read(pkgFile));
  const client = pkg.dsh?.client;
  if (client?.platform !== 'web') return undefined;
  const rel = pkg.exports?.['./client'];
  if (!rel) return undefined;
  const file = typeof rel === 'string' ? rel : rel.default;
  if (!file) return undefined;
  const scriptFile = join(pkgDir(name), file);
  if (!existsSync(scriptFile)) return undefined;
  const script = read(scriptFile);
  const linked = [...new Set([...script.matchAll(/\brequire\(["'`](@deepseek-ai\/dsh-[\w-]+)(?:\/client)?["'`]\)/g)].map(m => m[1]))];
  return {name, file, inject: client.inject ?? [], external: client.external ?? [], linked, disabled: disabled || false};
}

const candidates = new Map();
for (const entry of official.values()) {
  const name = tag(entry.name);
  if (entry.name !== name) continue;
  if (candidates.has(name) && !candidates.get(name).disabled) continue;
  const row = describe(name, entry.source, entry.disabled);
  if (row) candidates.set(name, row);
}
export const rows = [...candidates.values()].filter(r => !r.disabled);
export const names = rows.map(r => r.name);

// 前端启动闭包：只依赖 UI 外壳和加载器，不含用户/主题类插件。
export function startupRoster() {
  const used = new Set();
  function visit(id) {
    const row = rows.find(r => r.name === id);
    if (!row || used.has(id)) return;
    used.add(id);
    for (const next of [...row.inject, ...row.external, ...row.linked]) visit(next.replace(/\/client$/, ''));
  }
  for (const suffix of ['client-modules', 'client-ui-layout', 'client-ui-sidebar', 'client-ui-chat', 'client-ui-conversation',
    'client-ui-workspace', 'client-ui-react', 'client-ui-primitives', 'client-ui-slots', 'client-ui-dockkit', 'client-ui-session',
    'api-remotes', 'client-ui-settings', 'client-connection', 'client-ui-renderer', 'client-ui-brand-official']) {
    visit(ns + suffix);
  }
  return names.filter(n => used.has(n));
}

#!/usr/bin/env node
'use strict';
/**
 * shell-v2-verify.js —— L2 候选 APK 的包级检查（shell-v2 真源）
 *
 * 用法：
 *   node shell-v2-verify.js --apk <signed.apk> --shell-v2 <shell-v2 dir>
 *        --resources-apk <aapt2-linked.apk> --payload <source payload.zip>
 *        --version-name <name> --version-code <code> [--min-sdk 24] [--target-sdk 28]
 *        [--dex <staged classes.dex>] [--package com.deepseek.harness]
 *        [--class-package com.deepseek.harness] [--report <json>]
 *
 * 检查项：
 *   - 二进制 Manifest 关键字段（包名、版本、SDK、权限、ShellActivity 分享/singleTask、
 *     CoreService specialUse|dataSync、WakeReceiver、ShizukuProvider、meta-data）；
 *   - classes.dex 的类集合 ↔ shell-v2/src 源集合（顶层类双向一致，允许 R 与 AAR/合成内部类）；
 *   - resources.arsc / AndroidManifest / res/* 与 aapt2 link 产物逐字节一致；
 *   - assets/payload.zip STORE、4 字节对齐、hash/size 与输入 payload 一致（分块读，不整份进堆）；
 *   - lib/*.so 同时满足 ZIP STORE 16KB 与 ELF PT_LOAD 16KB 对齐；
 *   - payload 首条非目录条目=payload-manifest.json；schema/字段/策略名单（managedPrefixes/executables 以 policy 为准）
 *     与 t068 契约一致；manifest.files 与 payload 条目集合逐项一致（sha256+size）；
 *   - shell-v2/assets 下每个文件都进包且字节一致；
 *   - 若给了 --dex，则最终 APK 的 classes.dex 与暂存 dex 逐字节一致。
 * 退出码：0 通过；1 有不符合项；2 用法/读取失败。R.java 同源与签名由现有 t073 gate / apksigner 另查。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { readZip, readEntry } = require('./ziptool.js');
const { checkApkNativeElf16k } = require('./elf-align.js');
const { parse, describeManifest, hasShareTarget } = require('./android-manifest.js');
const { Dex } = require('./dexinfo.js');
const {
  MANIFEST_NAME, validateManifestObject, sha256EntryAsync, policy
} = require('./payload-manifest.js');

const NS = 'http://schemas.android.com/apk/res/android';
const PKG_DEFAULT = 'com.deepseek.harness';
const SRC_DEFAULT = 'shell-v2';

function opt(argv, name) { const i = argv.indexOf('--' + name); return i < 0 ? undefined : argv[i + 1]; }
function walk(dir, prefix = '') {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? prefix + '/' + ent.name : ent.name;
    const abs = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walk(abs, rel));
    else if (ent.isFile()) out.push(rel);
  }
  return out.sort();
}
function sha256File(file) {
  const h = crypto.createHash('sha256'), fd = fs.openSync(file, 'r'), buf = Buffer.allocUnsafe(4 << 20);
  try {
    let n;
    while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) h.update(buf.subarray(0, n));
    return h.digest('hex');
  } finally { fs.closeSync(fd); }
}
function sha256Range(file, offset, length) {
  const h = crypto.createHash('sha256'), fd = fs.openSync(file, 'r'), buf = Buffer.allocUnsafe(4 << 20);
  try {
    let off = offset, left = length;
    while (left > 0) {
      const n = fs.readSync(fd, buf, 0, Math.min(buf.length, left), off);
      if (n <= 0) throw new Error('APK 数据区截断');
      h.update(buf.subarray(0, n)); off += n; left -= n;
    }
    return h.digest('hex');
  } finally { fs.closeSync(fd); }
}
const getAttr = (node, name, ns = NS) => node.attrs.find((a) => a.name === name && a.ns === ns);
function sAttr(node, name) {
  const a = getAttr(node, name);
  return a ? a.value : undefined;
}
function iAttr(node, name) {
  const a = getAttr(node, name);
  if (!a) return undefined;
  return typeof a.data === 'number' ? a.data : Number(a.value);
}
function boolAttr(node, name) {
  const a = getAttr(node, name);
  if (!a) return undefined;
  return a.value === true || a.data === 1 || a.value === 'true';
}

function expectedSourceClasses(srcRoot) {
  const files = walk(srcRoot).filter((f) => f.endsWith('.java'));
  const classes = [], issues = [];
  for (const rel of files) {
    const text = fs.readFileSync(path.join(srcRoot, rel), 'utf8');
    const m = text.match(/^\s*package\s+([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\s*;/m);
    if (!m) { issues.push(`${rel}: 缺少 package 声明`); continue; }
    const dirPkg = path.posix.dirname(rel).split('/').join('.');
    if (m[1] !== dirPkg) issues.push(`${rel}: package ${m[1]} ≠ 目录 ${dirPkg}`);
    const cls = path.posix.basename(rel, '.java');
    classes.push('L' + m[1].replace(/\./g, '/') + '/' + cls + ';');
  }
  return { files, classes: [...new Set(classes)].sort(), issues };
}
function topLevelDescriptor(desc) {
  if (!desc.startsWith('L') || !desc.endsWith(';')) return desc;
  const parts = desc.slice(1, -1).split('/');
  parts[parts.length - 1] = parts[parts.length - 1].split('$')[0];
  return 'L' + parts.join('/') + ';';
}

async function main(argv) {
  const apk = path.resolve(opt(argv, 'apk') || '');
  const shellV2 = path.resolve(opt(argv, 'shell-v2') || '');
  const resourcesApk = path.resolve(opt(argv, 'resources-apk') || '');
  const payload = path.resolve(opt(argv, 'payload') || '');
  const versionName = opt(argv, 'version-name');
  const versionCodeRaw = opt(argv, 'version-code');
  const minSdk = Number(opt(argv, 'min-sdk') || 24);
  const targetSdk = Number(opt(argv, 'target-sdk') || 28);
  const expectedPkg = opt(argv, 'package') || PKG_DEFAULT;
  // 组件类名与包名可以不同：开发者共存版只换 applicationId，Java 类仍在原包。
  const classPkg = opt(argv, 'class-package') || expectedPkg;
  const stagedDex = opt(argv, 'dex') ? path.resolve(opt(argv, 'dex')) : null;
  const report = opt(argv, 'report') ? path.resolve(opt(argv, 'report')) : null;
  for (const [k, v] of [['apk', apk], ['shell-v2', shellV2], ['resources-apk', resourcesApk], ['payload', payload]]) {
    if (!opt(argv, k) || !fs.existsSync(v)) { console.error('✗ 缺少/找不到 --' + k + ':' + v); return 2; }
  }
  if (!fs.existsSync(path.join(shellV2, 'src'))) { console.error('✗ shell-v2 没有 src: ' + shellV2); return 2; }
  if (!fs.existsSync(path.join(shellV2, 'assets'))) { console.error('✗ shell-v2 没有 assets: ' + shellV2); return 2; }
  const versionCode = versionCodeRaw === undefined ? undefined : Number(versionCodeRaw);

  const checks = [];
  const check = (name, ok, detail) => { checks.push({ name, ok: !!ok, detail: detail || '' }); console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail ? '：' + detail : '')); };

  let entries;
  try { entries = readZip(apk, { load: false }); }
  catch (e) { console.error('✗ 读不了 APK: ' + e.message); return 2; }
  const byName = new Map();
  for (const e of entries) {
    if (byName.has(e.name)) { check('APK 条目名唯一', false, '重复条目 ' + e.name); }
    byName.set(e.name, e);
  }
  for (const need of ['AndroidManifest.xml', 'resources.arsc', 'classes.dex', 'assets/payload.zip']) {
    check('APK 必需条目 ' + need, byName.has(need));
  }
  if (checks.some((c) => !c.ok)) { finish(report, checks); return 1; }
  const nativeElf = checkApkNativeElf16k(apk, entries);
  check('原生库 ELF PT_LOAD 16KB 对齐', nativeElf.ok, nativeElf.checked
    ? `${nativeElf.checked} 个 .so${nativeElf.problems.length ? '；' + nativeElf.problems.join('; ') : ''}`
    : 'APK 内无 lib/*.so');

  // ── Manifest ──
  const manBuf = readEntry(apk, byName.get('AndroidManifest.xml'));
  const doc = parse(manBuf);
  const summary = describeManifest(manBuf);
  check('Manifest package', summary.packageName === expectedPkg, `实际 ${summary.packageName}`);
  if (versionName !== undefined) check('Manifest versionName', summary.versionName === versionName, `实际 ${summary.versionName}`);
  if (Number.isInteger(versionCode)) check('Manifest versionCode', Number(summary.versionCode) === versionCode, `实际 ${summary.versionCode}`);
  const usesSdk = doc.root.children.find((n) => n.name === 'uses-sdk');
  check('Manifest uses-sdk min', usesSdk && iAttr(usesSdk, 'minSdkVersion') === minSdk, usesSdk ? String(iAttr(usesSdk, 'minSdkVersion')) : '缺失');
  check('Manifest uses-sdk target', usesSdk && iAttr(usesSdk, 'targetSdkVersion') === targetSdk, usesSdk ? String(iAttr(usesSdk, 'targetSdkVersion')) : '缺失');
  const app = doc.root.children.find((n) => n.name === 'application');
  check('Manifest application 存在', !!app);
  if (app) {
    check('application allowBackup=false', boolAttr(app, 'allowBackup') === false, String(boolAttr(app, 'allowBackup')));
    check('application usesCleartextTraffic=true', boolAttr(app, 'usesCleartextTraffic') === true, String(boolAttr(app, 'usesCleartextTraffic')));
    check('application label 已声明', !!getAttr(app, 'label'), String(sAttr(app, 'label')));
    const kids = app.children || [];
    // 源码里的相对名在 dev 变体构建时已展开为 classPkg 下的全名，两种写法都认。
    const compFull = (node) => {
      const n = sAttr(node, 'name');
      return n && n.startsWith('.') ? expectedPkg + n : n;
    };
    const meta = kids.find((n) => n.name === 'meta-data' && sAttr(n, 'name') === 'moe.shizuku.client.V3_SUPPORT');
    check('meta-data V3_SUPPORT=true', !!meta && (sAttr(meta, 'value') === true || sAttr(meta, 'value') === 'true'), meta ? String(sAttr(meta, 'value')) : '缺失');
    const activity = kids.find((n) => n.name === 'activity' && compFull(n) === classPkg + '.web.ShellActivity');
    check('ShellActivity 存在', !!activity);
    if (activity) {
      check('ShellActivity exported=true', boolAttr(activity, 'exported') === true);
      check('ShellActivity launchMode=singleTask', iAttr(activity, 'launchMode') === 2, String(iAttr(activity, 'launchMode')));
      check('ShellActivity screenOrientation=fullUser', iAttr(activity, 'screenOrientation') === 13, String(iAttr(activity, 'screenOrientation')));
      const filters = (activity.children || []).filter((n) => n.name === 'intent-filter');
      const hasAction = (f, a) => (f.children || []).some((n) => n.name === 'action' && sAttr(n, 'name') === a);
      check('ShellActivity LAUNCHER filter', filters.some((f) => hasAction(f, 'android.intent.action.MAIN') && (f.children || []).some((n) => n.name === 'category' && sAttr(n, 'name') === 'android.intent.category.LAUNCHER')));
    }
    check('ShellActivity 分享过滤器回读', hasShareTarget(summary, classPkg + '.web.ShellActivity'));
    const service = kids.find((n) => n.name === 'service' && compFull(n) === classPkg + '.app.CoreService');
    check('CoreService 存在', !!service);
    if (service) {
      check('CoreService exported=false', boolAttr(service, 'exported') === false);
      const fst = iAttr(service, 'foregroundServiceType');
      check('CoreService foregroundServiceType=specialUse|dataSync', typeof fst === 'number' && (fst & 0x40000000) !== 0 && (fst & 1) !== 0, typeof fst === 'number' ? '0x' + (fst >>> 0).toString(16) : String(fst));
      const prop = (service.children || []).find((n) => n.name === 'property' && sAttr(n, 'name') === 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE');
      check('CoreService specialUse property', !!prop && !!sAttr(prop, 'value'), prop ? String(sAttr(prop, 'value')) : '缺失');
    }
    const receiver = kids.find((n) => n.name === 'receiver' && compFull(n) === classPkg + '.schedule.WakeReceiver');
    check('WakeReceiver 存在', !!receiver);
    if (receiver) {
      // 导出面收窄（审计 R-05）：只留系统 BOOT_COMPLETED，自定义 WAKE_TASK 只允许本应用显式调用，
      // 外部 App 不能再靠它拉起引擎；这里判反例，防止有人把 intent-filter 加回去。
      check('WakeReceiver exported=false', boolAttr(receiver, 'exported') === false);
      const acts = (receiver.children || []).filter((n) => n.name === 'intent-filter').flatMap((f) => (f.children || [])).filter((n) => n.name === 'action').map((n) => sAttr(n, 'name'));
      check('WakeReceiver BOOT_COMPLETED', acts.includes('android.intent.action.BOOT_COMPLETED'));
      check('WakeReceiver 不导出 WAKE_TASK', !acts.includes('com.deepseek.harness.action.WAKE_TASK'));
    }
    const provider = kids.find((n) => n.name === 'provider' && sAttr(n, 'name') === 'rikka.shizuku.ShizukuProvider');
    check('ShizukuProvider 存在', !!provider);
    if (provider) {
      check('ShizukuProvider exported=true', boolAttr(provider, 'exported') === true);
      check('ShizukuProvider enabled=true', boolAttr(provider, 'enabled') === true);
      check('ShizukuProvider authorities', sAttr(provider, 'authorities') === expectedPkg + '.shizuku', String(sAttr(provider, 'authorities')));
      check('ShizukuProvider permission', sAttr(provider, 'permission') === 'android.permission.INTERACT_ACROSS_USERS_FULL', String(sAttr(provider, 'permission')));
    }
  }
  const expectedPerms = [
    'android.permission.INTERNET', 'android.permission.FOREGROUND_SERVICE',
    'android.permission.FOREGROUND_SERVICE_SPECIAL_USE', 'android.permission.FOREGROUND_SERVICE_DATA_SYNC',
    'android.permission.POST_NOTIFICATIONS', 'android.permission.RECEIVE_BOOT_COMPLETED',
    'android.permission.SCHEDULE_EXACT_ALARM', 'android.permission.WAKE_LOCK',
    'moe.shizuku.manager.permission.API_V23',
  ];
  const missingPerms = expectedPerms.filter((p) => !summary.permissions.includes(p));
  check('Manifest 权限齐全', missingPerms.length === 0, missingPerms.length ? '缺 ' + missingPerms.join(',') : `${expectedPerms.length} 条`);

  // ── 源资源 ↔ 包内资源 ──
  const resEntries = readZip(resourcesApk, { load: false });
  const resMap = new Map(resEntries.map((e) => [e.name, e]));
  const pkgResNames = entries.map((e) => e.name).filter((n) => n === 'AndroidManifest.xml' || n === 'resources.arsc' || n.startsWith('res/')).sort();
  check('资源条目集合与 aapt2 产物一致', JSON.stringify(pkgResNames) === JSON.stringify([...resMap.keys()].sort()), `包内 ${pkgResNames.length} / aapt2 ${resMap.size}`);
  let resBytesOk = true;
  for (const e of resEntries) {
    const pe = byName.get(e.name);
    if (!pe || !readEntry(apk, pe).equals(readEntry(resourcesApk, e))) { resBytesOk = false; check('资源字节一致 ' + e.name, false); }
  }
  if (resBytesOk) check('aapt2 产物逐字节进入 APK', true, `${resEntries.length} 个条目`);

  // ── 源集合 ↔ dex 类集合 ──
  const src = expectedSourceClasses(path.join(shellV2, 'src'));
  check('shell-v2 源码 package 与目录一致', src.issues.length === 0, src.issues.slice(0, 5).join('; ') || `${src.files.length} 个 .java`);
  let dex;
  try { dex = new Dex(Buffer.from(readEntry(apk, byName.get('classes.dex'))), 'classes.dex'); }
  catch (e) { check('classes.dex 可解析', false, e.message); dex = null; }
  if (dex) {
    const dexSet = new Set(dex.classes);
    const missing = src.classes.filter((c) => !dexSet.has(c));
    check('源顶层类全部进入 dex', missing.length === 0, missing.length ? '缺 ' + missing.slice(0, 8).join(',') : `${src.classes.length} 个`);
    const expectedSet = new Set(src.classes);
    const appTop = new Set([...dexSet].filter((d) => d.startsWith('L' + classPkg.replace(/\./g, '/') + '/')).map(topLevelDescriptor));
    const extra = [...appTop].filter((d) => !expectedSet.has(d) && d !== 'L' + classPkg.replace(/\./g, '/') + '/R;');
    check('dex 应用顶层类不超出源集合（允许 R/嵌套/合成）', extra.length === 0, extra.length ? '多 ' + extra.slice(0, 8).join(',') : `顶层 ${appTop.size} 个`);
    const needExt = ['Lrikka/shizuku/Shizuku;', 'Lrikka/shizuku/ShizukuProvider;'];
    check('Shizuku 依赖类已进 dex（Manifest provider 不落空）', needExt.every((d) => dexSet.has(d)), needExt.filter((d) => !dexSet.has(d)).join(',') || '2/2');
    // 长模型名兜底注入：源码有 COMPOSER_FIT_JS 但没被 evaluateJs 调到、或又在同步里丢了，
    // dex 里就不会有这个标记。查字符串而不是查类，因为注入是字符串常量。
    const composerFit = dex.strings.some((s) => s.includes('__dshComposerFitV'));
    check('dex 含长模型名兜底注入（__dshComposerFitV）', composerFit, composerFit ? '已含' : '缺 COMPOSER_FIT_JS 注入');
    if (stagedDex) {
      const staged = sha256File(stagedDex);
      const inApk = crypto.createHash('sha256').update(readEntry(apk, byName.get('classes.dex'))).digest('hex');
      check('APK classes.dex 与暂存 dex 逐字节一致', staged === inApk, staged.slice(0, 16) + '…');
    }
  }

  // ── assets / payload ──
  const payloadEntry = byName.get('assets/payload.zip');
  const payloadSha = sha256File(payload);
  const payloadSize = fs.statSync(payload).size;
  const storeOk = payloadEntry.method === 0 && payloadEntry.csize === payloadEntry.usize && payloadEntry.dataOffset % 4 === 0;
  check('assets/payload.zip STORE 且 4 字节对齐', storeOk, `method=${payloadEntry.method} offsetMod4=${payloadEntry.dataOffset % 4}`);
  const inApkSha = payloadEntry.method === 0
    ? sha256Range(apk, payloadEntry.dataOffset, payloadEntry.usize)
    : crypto.createHash('sha256').update(readEntry(apk, payloadEntry)).digest('hex');
  check('assets/payload.zip 与输入 payload 同 hash/size', inApkSha === payloadSha && payloadEntry.usize === payloadSize, `${payloadSize} B ${payloadSha.slice(0, 16)}…`);
  // ── payload-manifest.json 契约（t068 §1.2；清单数据由打包用的 payload 提供，hash 已与 APK 内一致） ──
  let pEntries = [];
  try { pEntries = readZip(payload, { load: false }); } catch (e) { check('payload 可读中央目录', false, e.message); }
  const pNonDir = pEntries.filter((e) => !e.name.endsWith('/'));
  const pNames = pNonDir.map((e) => e.name);
  const pDup = [...new Set(pNames.filter((n, i) => pNames.indexOf(n) !== i))];
  check('payload 条目名唯一', pDup.length === 0, pDup.slice(0, 4).join(',') || `${pNonDir.length} 个非目录条目`);
  const firstP = pNonDir[0];
  check('payload 首条非目录条目为 payload-manifest.json', !!firstP && firstP.name === MANIFEST_NAME,
    firstP ? '实际 ' + firstP.name : '没有非目录条目');
  let manifestObj = null, manifestBytes = null, manifestSha = '';
  if (firstP && firstP.name === MANIFEST_NAME) {
    try {
      manifestBytes = readEntry(payload, firstP);
      manifestObj = JSON.parse(manifestBytes.toString('utf8'));
      manifestSha = crypto.createHash('sha256').update(manifestBytes).digest('hex');
      check('payload-manifest.json 是合法 JSON', true, `${manifestBytes.length} B ${manifestSha.slice(0, 16)}…`);
    } catch (e) { check('payload-manifest.json 是合法 JSON', false, e.message); manifestObj = null; }
  }
  if (manifestObj) {
    const fields = ['schema', 'generation', 'kernelVersion', 'layoutVersion', 'createdAt', 'managedPrefixes', 'executables', 'files'];
    const missingFields = fields.filter((k) => !Object.prototype.hasOwnProperty.call(manifestObj, k));
    check('清单字段齐全', missingFields.length === 0, missingFields.length ? '缺 ' + missingFields.join(',') : fields.join('/'));
    const mv = validateManifestObject(manifestObj);
    check('清单 schema/形状符合契约（schema=1）', mv.ok, mv.ok ? `schema=${manifestObj.schema} generation=${manifestObj.generation}` : mv.errors.slice(0, 4).join('; '));
    const expectedManaged = policy.MANAGED_PREFIXES.map((x) => x.prefix);
    const gotManaged = Array.isArray(manifestObj.managedPrefixes) ? manifestObj.managedPrefixes : [];
    check(`managedPrefixes 与 policy 一致（${expectedManaged.length} 条）`, JSON.stringify(gotManaged) === JSON.stringify(expectedManaged), `${gotManaged.length} 条`);
    const gotExec = Array.isArray(manifestObj.executables) ? manifestObj.executables : [];
    check(`executables 与旧 setExecutables 一致（${policy.EXECUTABLES.length} 条）`, JSON.stringify(gotExec) === JSON.stringify(policy.EXECUTABLES), `${gotExec.length} 条`);
    check('layoutVersion 与 policy 一致', manifestObj.layoutVersion === policy.LAYOUT_VERSION, String(manifestObj.layoutVersion));
    const kpkg = pEntries.find((e) => e.name === 'dshroot/lib/node_modules/@deepseek-ai/dsh/package.json');
    let kv = null;
    try { if (kpkg) kv = JSON.parse(readEntry(payload, kpkg).toString('utf8')).version; } catch (e) { /* 下面 check 报不一致 */ }
    check('kernelVersion 与 payload 内核包版本一致', !!kv && manifestObj.kernelVersion === kv, `${manifestObj.kernelVersion} vs ${kv}`);
    const listed = manifestObj.files && typeof manifestObj.files === 'object' && !Array.isArray(manifestObj.files) ? Object.keys(manifestObj.files) : [];
    const listedSet = new Set(listed);
    const payloadFiles = pNonDir
      .filter((e) => e.name !== MANIFEST_NAME && !e.name.startsWith('META-INF/') && !e.name.startsWith('__MACOSX/'))
      .map((e) => e.name).sort();
    const payloadSet = new Set(payloadFiles);
    const missingInManifest = payloadFiles.filter((n) => !listedSet.has(n));
    const extraInManifest = listed.filter((n) => !payloadSet.has(n));
    check('manifest.files 与 payload 条目集合一致', missingInManifest.length === 0 && extraInManifest.length === 0,
      `manifest ${listed.length} / payload ${payloadFiles.length}` + (missingInManifest.length ? '；缺 ' + missingInManifest.slice(0, 3).join(',') : '') + (extraInManifest.length ? '；多 ' + extraInManifest.slice(0, 3).join(',') : ''));
    const entryByPath = new Map(pNonDir.map((e) => [e.name, e]));
    const execNotListed = gotExec.filter((p) => !listedSet.has(p));
    check('executables 全部出现在 files', execNotListed.length === 0, execNotListed.length ? execNotListed.slice(0, 5).join(',') : `${gotExec.length}/${gotExec.length}`);
    const mismatched = [];
    let hashChecked = 0;
    if (entryByPath.has(MANIFEST_NAME) && listed.length > 0) {
      const fd = fs.openSync(payload, 'r');
      try {
        for (const n of listed) {
          const pe = entryByPath.get(n);
          if (!pe || n === MANIFEST_NAME) { mismatched.push(n + ':missing'); if (mismatched.length >= 4) break; continue; }
          const got = await sha256EntryAsync(payload, fd, pe);
          const want = manifestObj.files[n];
          if (got.size !== want.size || got.sha256 !== want.sha256) {
            mismatched.push(n); if (mismatched.length >= 4) break;
          }
          hashChecked++;
        }
      } finally { fs.closeSync(fd); }
    }
    check('payload 每个文件的 sha256+size 与清单一致', mismatched.length === 0 && hashChecked === listed.length,
      mismatched.length ? '不符 ' + mismatched.join(',') : `${hashChecked}/${listed.length} 个`);

  }
  const assetFiles = walk(path.join(shellV2, 'assets'));
  let assetsOk = true;
  for (const rel of assetFiles) {
    const pe = byName.get('assets/' + rel);
    if (!pe || !readEntry(apk, pe).equals(fs.readFileSync(path.join(shellV2, 'assets', rel)))) assetsOk = false;
  }
  check('shell-v2/assets 全部进包且字节一致', assetsOk, `${assetFiles.length} 个`);

  return finish(report, checks);
}

function finish(report, checks) {
  const failed = checks.filter((c) => !c.ok);
  const doc = { schema: 1, kind: 'shell-v2-verify', ok: failed.length === 0, checkedAt: new Date().toISOString(), checks };
  if (report) { fs.mkdirSync(path.dirname(report), { recursive: true }); fs.writeFileSync(report, JSON.stringify(doc, null, 2) + '\n'); }
  console.log(`\n${failed.length ? '✗' : '✓'} shell-v2 包级检查：${checks.length - failed.length}/${checks.length} 通过${failed.length ? '，失败 ' + failed.length : ''}`);
  return failed.length ? 1 : 0;
}

try {
  if (require.main === module) {
    main(process.argv.slice(2)).then((rc) => process.exit(rc || 0)).catch((e) => {
      console.error('✗ ' + (e && e.message ? e.message : e)); process.exit(2);
    });
  }
} catch (e) { console.error('✗ ' + (e && e.message ? e.message : e)); process.exit(2); }
module.exports = { expectedSourceClasses, topLevelDescriptor };

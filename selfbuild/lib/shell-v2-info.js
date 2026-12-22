#!/usr/bin/env node
'use strict';
/**
 * shell-v2-info.js —— 写 L2 候选包的 build-info.json（只读输入 + 计算哈希）
 *
 * 用法（由 build-shell-v2.sh 调用）：
 *   node shell-v2-info.js --out <build-info.json> --apk <final.apk> --apk-source <signed.apk>
 *        --shell-v2 <dir> --resources-apk <linked.apk> --rjava <R.java> --dex <classes.dex>
 *        --payload <payload.zip> [--provenance <json>] [--payload-manifest-provenance <json>]
 *        [--seed-snapshot <json>]
 *        [--verify <verify.json>] [--apkcert-log <log>]
 *        --version-name <name> --version-code <code> --aapt2 <version line> --javac <version line>
 *        --android-jar <path> --d8-jar <path> --aapt2-bin <path> --apksigner-jar <path>
 *        --kernel-version <v> --payload-revision <rev>
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { readZip, readEntry } = require('./ziptool.js');

function arg(argv, name) {
  const i = argv.indexOf('--' + name);
  return i < 0 ? undefined : argv[i + 1];
}
function sha256File(file) {
  const h = crypto.createHash('sha256'), fd = fs.openSync(file, 'r'), buf = Buffer.allocUnsafe(4 << 20);
  try {
    let n;
    while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) h.update(buf.subarray(0, n));
    return h.digest('hex');
  } finally { fs.closeSync(fd); }
}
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
function inputFiles(shellV2) {
  const out = [];
  for (const rel of ['AndroidManifest.xml', 'res', 'src', 'assets']) {
    const p = path.join(shellV2, rel);
    if (!fs.existsSync(p)) continue;
    if (fs.statSync(p).isDirectory()) for (const f of walk(p)) out.push(rel + '/' + f);
    else out.push(rel);
  }
  return out.sort();
}
function treeHash(shellV2) {
  const h = crypto.createHash('sha256');
  const files = inputFiles(shellV2);
  for (const rel of files) {
    h.update(rel); h.update('\0');
    h.update(fs.readFileSync(path.join(shellV2, rel))); h.update('\0');
  }
  return { hash: h.digest('hex'), files };
}
function readJsonIf(file) { return file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null; }
function fileHashMap(shellV2) {
  const m = new Map();
  for (const rel of inputFiles(shellV2)) m.set(rel, sha256File(path.join(shellV2, rel)));
  return m;
}
function compareTrees(snapshotDir, liveDir) {
  if (!liveDir || !fs.existsSync(liveDir)) return null;
  const snap = fileHashMap(snapshotDir), live = fileHashMap(liveDir);
  const added = [], removed = [], changed = [];
  for (const [rel, sha] of live) {
    if (!snap.has(rel)) added.push(rel);
    else if (snap.get(rel) !== sha) changed.push(rel);
  }
  for (const rel of snap.keys()) if (!live.has(rel)) removed.push(rel);
  return {
    liveShellV2: path.resolve(liveDir),
    liveTreeHash: treeHash(liveDir).hash,
    snapshotTreeHash: treeHash(snapshotDir).hash,
    same: added.length === 0 && removed.length === 0 && changed.length === 0,
    added, removed, changed,
  };
}

function main(argv) {
  const out = arg(argv, 'out'), apk = arg(argv, 'apk'), apkSource = arg(argv, 'apk-source');
  const shellV2 = arg(argv, 'shell-v2'), resourcesApk = arg(argv, 'resources-apk');
  const rjava = arg(argv, 'rjava'), dex = arg(argv, 'dex'), payload = arg(argv, 'payload');
  const liveShellV2 = arg(argv, 'live-shell-v2');
  const candidateKind = arg(argv, 'candidate-kind') || 'live';
  for (const [k, v] of [['apk', apk], ['apk-source', apkSource], ['shell-v2', shellV2],
    ['resources-apk', resourcesApk], ['rjava', rjava], ['dex', dex], ['payload', payload]]) {
    if (!v) { console.error('✗ 缺参数 --' + k); return 2; }
  }
  for (const [k, v] of [['apk-source', apkSource], ['shell-v2', shellV2],
    ['resources-apk', resourcesApk], ['rjava', rjava], ['dex', dex], ['payload', payload]]) {
    if (!fs.existsSync(v)) { console.error('✗ 输入不存在 --' + k + ': ' + v); return 2; }
  }
  if (!out) { console.error('✗ 缺参数 --out'); return 2; }
  const src = treeHash(shellV2);
  const payloadEntryInfo = (() => {
    try {
      const es = readZip(payload, { load: false });
      const rev = es.find((e) => e.name === 'dshroot/REVISION');
      const pkg = es.find((e) => e.name === 'dshroot/lib/node_modules/@deepseek-ai/dsh/package.json');
      return {
        entries: es.length,
        revision: rev ? readEntry(payload, rev).toString('utf8').trim() : null,
        kernelVersion: pkg ? JSON.parse(readEntry(payload, pkg).toString('utf8')).version : null,
      };
    } catch (e) { return { error: e.message }; }
  })();
  const certLog = arg(argv, 'apkcert-log');
  const certs = certLog && fs.existsSync(certLog)
    ? fs.readFileSync(certLog, 'utf8').split('\n').map((l) => {
      const m = l.match(/^(?:.*?\s)?(v[0-9.]+)\s+([0-9A-F]{2}(?::[0-9A-F]{2}){31})\s+(\S+)/);
      return m ? { scheme: m[1], sha256: m[2], verdict: m[3] } : null;
    }).filter(Boolean)
    : [];
  const verify = readJsonIf(arg(argv, 'verify'));
  const firstEntryCheck = verify && Array.isArray(verify.checks)
    ? verify.checks.find((c) => c.name === 'payload 首条非目录条目为 payload-manifest.json') || null
    : null;
  const manifestProvenance = readJsonIf(arg(argv, 'payload-manifest-provenance'));
  const pm = manifestProvenance && manifestProvenance.manifest ? manifestProvenance.manifest : null;
  const doc = {
    schema: 1,
    kind: 'l2-shell-v2-build',
    candidateKind,
    builtAt: new Date().toISOString(),
    apk: { path: path.resolve(apk), sha256: sha256File(apkSource), size: fs.statSync(apkSource).size },
    package: {
      name: arg(argv, 'package') || 'com.deepseek.harness',
      versionName: arg(argv, 'version-name'), versionCode: Number(arg(argv, 'version-code')),
      minSdk: 24, targetSdk: 28,
    },
    source: {
      shellV2: path.resolve(shellV2),
      treeHashAlgorithm: 'sha256(rel + NUL + bytes + NUL for sorted AndroidManifest.xml,res,src,assets)',
      treeHash: src.hash,
      fileCount: src.files.length,
      manifestSha256: sha256File(path.join(shellV2, 'AndroidManifest.xml')),
      resourcesApkSha256: sha256File(resourcesApk),
      rjavaSha256: sha256File(rjava),
      dexSha256: sha256File(dex),
    },
    liveComparison: liveShellV2 ? compareTrees(shellV2, liveShellV2) : null,
    toolchain: {
      aapt2Version: arg(argv, 'aapt2'),
      aapt2Bin: arg(argv, 'aapt2-bin'),
      aapt2BinSha256: arg(argv, 'aapt2-bin') && fs.existsSync(arg(argv, 'aapt2-bin')) ? sha256File(arg(argv, 'aapt2-bin')) : null,
      javacVersion: arg(argv, 'javac'),
      androidJar: arg(argv, 'android-jar'),
      androidJarSha256: arg(argv, 'android-jar') && fs.existsSync(arg(argv, 'android-jar')) ? sha256File(arg(argv, 'android-jar')) : null,
      d8Jar: arg(argv, 'd8-jar'),
      d8JarSha256: arg(argv, 'd8-jar') && fs.existsSync(arg(argv, 'd8-jar')) ? sha256File(arg(argv, 'd8-jar')) : null,
      apksignerJar: arg(argv, 'apksigner-jar'),
      apksignerJarSha256: arg(argv, 'apksigner-jar') && fs.existsSync(arg(argv, 'apksigner-jar')) ? sha256File(arg(argv, 'apksigner-jar')) : null,
    },
    payload: {
      path: path.resolve(payload),
      sha256: sha256File(payload),
      size: fs.statSync(payload).size,
      entries: payloadEntryInfo.entries,
      revision: arg(argv, 'payload-revision') || payloadEntryInfo.revision,
      kernelVersion: arg(argv, 'kernel-version') || payloadEntryInfo.kernelVersion,
      provenance: readJsonIf(arg(argv, 'provenance')),
      manifest: pm ? {
        firstEntry: pm.firstEntry,
        firstEntryVerified: firstEntryCheck ? firstEntryCheck.ok === true : false,
        firstEntryCheck: firstEntryCheck ? { name: firstEntryCheck.name, ok: firstEntryCheck.ok, detail: firstEntryCheck.detail || '' } : null,
        firstEntryVerifier: 'shell-v2-verify',
        sha256: pm.sha256,
        size: pm.size,
        generation: pm.generation,
        kernelVersion: pm.kernelVersion,
        kernelRevision: pm.kernelRevision,
        layoutVersion: pm.layoutVersion,
        createdAt: pm.createdAt,
        fileCount: pm.fileCount,
        totalFileBytes: pm.totalFileBytes,
        managedPrefixes: pm.managedPrefixes,
        executables: pm.executables,
        sourceKind: manifestProvenance.sourceKind || null,
        provenancePath: arg(argv, 'payload-manifest-provenance') ? path.resolve(arg(argv, 'payload-manifest-provenance')) : null,
      } : null,
    },
    seedSnapshot: (() => {
      const p = arg(argv, 'seed-snapshot');
      if (!p || !fs.existsSync(p)) return null;
      const j = JSON.parse(fs.readFileSync(p, 'utf8'));
      return { path: path.resolve(p), sha256: sha256File(p), stamp: j.stamp, count: j.count };
    })(),
    signing: {
      keystore: '/data/user/0/com.deepseek.harness/files/keys/pkcs12.keystore',
      alias: 'androidkey',
      certificates: certs,
    },
    verification: verify ? {
      ok: verify.ok, checked: verify.checks.length,
      failed: verify.checks.filter((c) => !c.ok).map((c) => c.name),
    } : null,
    notes: [
      'candidate only: not installed, not published, not committed',
      candidateKind === 'snapshot'
        ? 'snapshot candidate (t075 chain validation): built from frozen copy of shell-v2; live tree may differ, see liveComparison'
        : 'live candidate: built from live shell-v2 tree at build time',
      'payload extraction/migration (t068) and platform bridge (t070) are out of scope',
      'payload refresh derived from seed snapshot + current doctor.mjs delta; see payload.provenance',
      'assets/payload.zip is the payload-with-manifest variant; payload.manifest records manifest hash/generation/fileCount/firstEntry',
    ],
  };
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(doc, null, 2) + '\n');
  console.log(`✓ build-info 写出：${out}（APK sha256 ${doc.apk.sha256}，${doc.apk.size} B）`);
  return 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)) || 0);

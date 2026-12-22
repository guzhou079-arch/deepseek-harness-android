'use strict';
/**
 * payload-manifest.json 的生成、重写与纯 JS 形状校验（t068 §1.2 契约）。
 *
 * 大 payload 的内存约束：不把 143MB 压缩包或 414MB 展开内容整份放进堆。
 *   - 读源 zip 只用中央目录（readZip load:false）；
 *   - 逐条目流式解压算 sha256+size，小条目用同步 inflate、大条目走流；
 *   - 重写 zip 时原样搬运已压缩字节，只把 manifest 放到第一个非目录条目。
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { readZip, readEntry } = require('./ziptool.js');
const policy = require('./payload-manifest-policy.js');

const MANIFEST_NAME = 'payload-manifest.json';
const GENERATION_RE = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$/;
const SHA256_RE = /^[0-9a-f]{64}$/;
const LARGE_DEFLATE_USIZE = 8 * 1024 * 1024;
const COPY_CHUNK = 4 * 1024 * 1024;

function fail(msg) { throw new Error(msg); }
function isSafeRelativePath(p) {
  if (typeof p !== 'string' || !p || p.length > 4096) return false;
  if (p.charAt(0) === '/' || p.indexOf('\\') >= 0 || p.indexOf('\u0000') >= 0) return false;
  for (const part of p.split('/')) {
    if (!part || part === '.' || part === '..') return false;
  }
  return true;
}
function isIgnoredEntry(name) {
  return name.endsWith('/') || name.startsWith('META-INF/') || name.startsWith('__MACOSX/');
}
function readAt(fd, length, offset) {
  const b = Buffer.allocUnsafe(length);
  let n = 0;
  while (n < length) {
    const got = fs.readSync(fd, b, n, length - n, offset + n);
    if (!got) throw new Error('zip 数据区截断');
    n += got;
  }
  return b;
}
function writeAll(fd, b) {
  let n = 0;
  while (n < b.length) n += fs.writeSync(fd, b, n, b.length - n);
}
function sha256File(file) {
  const h = crypto.createHash('sha256'), fd = fs.openSync(file, 'r'), buf = Buffer.allocUnsafe(COPY_CHUNK);
  try {
    for (;;) {
      const n = fs.readSync(fd, buf, 0, buf.length, null);
      if (!n) break;
      h.update(buf.subarray(0, n));
    }
    return h.digest('hex');
  } finally { fs.closeSync(fd); }
}

async function sha256EntryAsync(input, fd, e) {
  const h = crypto.createHash('sha256');
  let size = 0;
  if (e.method === 0) {
    const buf = Buffer.allocUnsafe(COPY_CHUNK);
    let left = e.csize, off = e.dataOffset;
    while (left > 0) {
      const n = fs.readSync(fd, buf, 0, Math.min(buf.length, left), off);
      if (!n) throw new Error('zip 数据区截断：' + e.name);
      h.update(buf.subarray(0, n)); off += n; left -= n; size += n;
    }
  } else if (e.method === 8) {
    if (e.csize === 0) {
      // 空条目
    } else if (e.usize <= LARGE_DEFLATE_USIZE) {
      const raw = readAt(fd, e.csize, e.dataOffset);
      const out = zlib.inflateRawSync(raw);
      h.update(out); size = out.length;
    } else {
      await new Promise((resolve, reject) => {
        const rs = fs.createReadStream(input, { start: e.dataOffset, end: e.dataOffset + e.csize - 1 });
        const z = zlib.createInflateRaw();
        let done = false;
        const finish = (err) => { if (done) return; done = true; if (err) reject(err); else resolve(); };
        rs.on('error', finish);
        z.on('error', finish);
        z.on('data', (c) => { h.update(c); size += c.length; });
        z.on('end', () => finish());
        rs.pipe(z);
      });
    }
  } else {
    fail('不支持的 zip 压缩方法 ' + e.method + '：' + e.name);
  }
  if (size !== e.usize) fail('条目展开大小与中央目录不一致：' + e.name + '（实际 ' + size + '，目录 ' + e.usize + '）');
  return { sha256: h.digest('hex'), size };
}

function entryRanges(entries) {
  const map = new Map();
  for (const e of entries) {
    if (map.has(e.name)) fail('zip 条目名重复：' + e.name);
    map.set(e.name, e);
  }
  return map;
}

function inspectPayload(file) {
  const entries = readZip(file, { load: false });
  const first = entries.find((e) => !e.name.endsWith('/'));
  const hasManifest = !!first && first.name === MANIFEST_NAME;
  const out = {
    file: path.resolve(file), size: fs.statSync(file).size, entries: entries.length,
    firstNonDir: first ? first.name : null, hasManifest
  };
  if (hasManifest) {
    const text = readEntry(file, first).toString('utf8');
    let obj = null;
    try { obj = JSON.parse(text); } catch (e) { out.error = 'payload-manifest.json 不是合法 JSON：' + e.message; return out; }
    const v = validateManifestObject(obj);
    out.manifest = {
      sha256: crypto.createHash('sha256').update(readEntry(file, first)).digest('hex'),
      size: first.usize, generation: obj.generation || null,
      fileCount: obj.files && typeof obj.files === 'object' ? Object.keys(obj.files).length : null,
      valid: v.ok, errors: v.errors
    };
  }
  return out;
}

function validateManifestObject(obj) {
  const errors = [];
  const push = (s) => errors.push(s);
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, errors: ['manifest 不是 JSON 对象'] };
  if (obj.schema !== policy.SCHEMA) push('schema 必须为 ' + policy.SCHEMA);
  if (typeof obj.generation !== 'string' || !GENERATION_RE.test(obj.generation)) push('generation 形状不合法');
  if (typeof obj.kernelVersion !== 'string' || !obj.kernelVersion.length || obj.kernelVersion.length > 96 || /[\x00-\x1f]/.test(obj.kernelVersion)) push('kernelVersion 不合法');
  if (!Number.isInteger(obj.layoutVersion) || obj.layoutVersion < 1 || obj.layoutVersion > 1000000) push('layoutVersion 必须是 1..1000000 的整数');
  if (obj.createdAt !== undefined && typeof obj.createdAt !== 'string') push('createdAt 必须是字符串');
  for (const key of ['managedPrefixes', 'executables']) {
    if (obj[key] !== undefined && !Array.isArray(obj[key])) push(key + ' 必须是数组');
  }
  const managed = Array.isArray(obj.managedPrefixes) ? obj.managedPrefixes : [];
  for (const p of managed) {
    if (typeof p !== 'string' || !p.startsWith('dshhome/') || !isSafeRelativePath(p.replace(/\/+$/, ''))) push('managedPrefixes 条目不合法：' + String(p));
  }
  const ex = Array.isArray(obj.executables) ? obj.executables : [];
  for (const p of ex) if (typeof p !== 'string' || !isSafeRelativePath(p)) push('executables 条目不合法：' + String(p));
  if (!obj.files || typeof obj.files !== 'object' || Array.isArray(obj.files)) {
    push('files 必须是对象');
    return { ok: false, errors };
  }
  const names = Object.keys(obj.files);
  if (!names.length) push('files 不能为空');
  for (const p of names) {
    if (!isSafeRelativePath(p)) push('files 路径不安全：' + p);
    if (p === MANIFEST_NAME) push('files 不能包含 manifest 自身');
    const fm = obj.files[p];
    if (!fm || typeof fm !== 'object' || Array.isArray(fm)) { push('file 条目不是对象：' + p); continue; }
    if (typeof fm.sha256 !== 'string' || !SHA256_RE.test(fm.sha256)) push('sha256 形状不合法：' + p);
    if (!Number.isInteger(fm.size) || fm.size < 0) push('size 不是非负整数：' + p);
  }
  for (const p of ex) if (!Object.prototype.hasOwnProperty.call(obj.files, p)) push('executable 不在 files：' + p);
  return { ok: errors.length === 0, errors };
}

function deriveCreatedAt(revision) {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(revision);
  if (!m) return null;
  // REVISION 是内核树生成时的本地时间（东八区）；这里保留同一偏移，保证同输入可复现。
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}+08:00`;
}

function computeGeneration(meta, files) {
  const h = crypto.createHash('sha256');
  h.update('schema=' + meta.schema + '\n');
  h.update('layoutVersion=' + meta.layoutVersion + '\n');
  h.update('kernelRevision=' + meta.kernelRevision + '\n');
  h.update('kernelVersion=' + meta.kernelVersion + '\n');
  for (const p of Object.keys(files).sort()) {
    const e = files[p];
    h.update(p); h.update('\0'); h.update(e.sha256); h.update('\0'); h.update(String(e.size)); h.update('\n');
  }
  return 'gen-' + h.digest('hex').slice(0, 24);
}

function manifestFromInput(input, entries) {
  const entry = entries.find((e) => e.name === MANIFEST_NAME);
  if (!entry) return null;
  return readEntry(input, entry);
}

function zipTimeFor(entries) {
  const first = entries[0];
  return { time: first ? first.time : 0, date: first ? first.date : 0 };
}

function writeZipWithManifestFinal(input, entries, manifestBytes, out) {
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  const tmp = out + '.tmp-' + process.pid;
  const inFd = fs.openSync(input, 'r');
  let outFd = null;
  try {
    outFd = fs.openSync(tmp, 'w');
    const { time, date } = zipTimeFor(entries);
    const central = [];
    let offset = 0;
    const put = (b) => writeAll(outFd, b);
    const pushCentral = (name, flags, method, crc, csize, usize, localExtra, centralExtra, comment, externalAttrs, madeBy) => {
      if ([name.length, localExtra.length, centralExtra.length, comment.length].some((n) => n > 65535)) fail('zip 字段过大：' + name.toString('utf8'));
      const lh = Buffer.alloc(30);
      lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(flags, 6); lh.writeUInt16LE(method, 8);
      lh.writeUInt16LE(time, 10); lh.writeUInt16LE(date, 12); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(csize, 18); lh.writeUInt32LE(usize, 22);
      lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(localExtra.length, 28);
      put(lh); put(name); put(localExtra);
      const ch = Buffer.alloc(46);
      ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(madeBy || 20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(flags, 8); ch.writeUInt16LE(method, 10);
      ch.writeUInt16LE(time, 12); ch.writeUInt16LE(date, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(csize, 20); ch.writeUInt32LE(usize, 24);
      ch.writeUInt16LE(name.length, 28); ch.writeUInt16LE(centralExtra.length, 30); ch.writeUInt16LE(comment.length, 32);
      ch.writeUInt16LE(0, 36); ch.writeUInt32LE(externalAttrs || 0, 38); ch.writeUInt32LE(offset, 42);
      central.push(ch, name, centralExtra, comment);
    };
    const addRaw = (e, method, crc, csize, usize, rawBytes, localExtra, centralExtra, comment, externalAttrs, madeBy) => {
      const name = Buffer.from(e.name, 'utf8');
      const flags = 0x800;
      pushCentral(name, flags, method, crc, csize, usize, localExtra || Buffer.alloc(0), centralExtra || Buffer.alloc(0), comment || Buffer.alloc(0), externalAttrs, madeBy);
      if (rawBytes) put(rawBytes);
      else {
        let left = csize, off = e.dataOffset;
        const buf = Buffer.allocUnsafe(COPY_CHUNK);
        while (left > 0) {
          const n = fs.readSync(inFd, buf, 0, Math.min(buf.length, left), off);
          if (!n) fail('zip 数据区截断：' + e.name);
          writeAll(outFd, buf.subarray(0, n)); off += n; left -= n;
        }
      }
      offset += 30 + name.length + (localExtra ? localExtra.length : 0) + csize;
    };

    const deflated = zlib.deflateRawSync(manifestBytes, { level: 9 });
    addRaw({ name: MANIFEST_NAME }, 8, zlib.crc32(manifestBytes), deflated.length, manifestBytes.length, deflated,
      Buffer.alloc(0), Buffer.alloc(0), Buffer.alloc(0), 0, 20);
    for (const e of entries) {
      if (e.flags & 1) fail('zip 条目已加密：' + e.name);
      if (e.method !== 0 && e.method !== 8) fail('不支持的 zip 压缩方法 ' + e.method + '：' + e.name);
      addRaw(e, e.method, e.crc, e.csize, e.usize, null, e.localExtra, e.centralExtra, e.comment, e.externalAttrs, e.madeBy || 20);
    }
    const cd = Buffer.concat(central);
    if (offset + cd.length > 0xffffffff) fail('ZIP64 未实现：输出过大');
    if (central.length / 4 >= 65535) fail('ZIP64 未实现：条目过多');
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length / 4, 8); end.writeUInt16LE(central.length / 4, 10);
    end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
    put(cd); put(end);
    fs.closeSync(outFd); outFd = null;
    fs.renameSync(tmp, out);
  } catch (err) {
    try { if (outFd !== null) fs.closeSync(outFd); } catch (ignored) {}
    try { fs.unlinkSync(tmp); } catch (ignored) {}
    throw err;
  } finally {
    try { fs.closeSync(inFd); } catch (ignored) {}
  }
}

function loadEntryText(file, entries, name) {
  const e = entries.find((x) => x.name === name);
  if (!e) fail('payload 缺少条目：' + name);
  return readEntry(file, e).toString('utf8');
}

function buildPolicyCounts(files) {
  return {
    managedPrefixes: policy.MANAGED_PREFIXES.map((m) => ({
      prefix: m.prefix, source: m.source, matchedFiles: Object.keys(files).filter((p) => p.startsWith(m.prefix)).length
    })),
    executables: policy.EXECUTABLES.map((p) => ({ path: p, inFiles: Object.prototype.hasOwnProperty.call(files, p) }))
  };
}

async function generatePayloadManifest(input, output, opts = {}) {
  const entries = readZip(input, { load: false });
  const map = entryRanges(entries);
  const first = entries.find((e) => !e.name.endsWith('/'));
  if (first && first.name === MANIFEST_NAME) {
    const existing = readEntry(input, first);
    let obj;
    try { obj = JSON.parse(existing.toString('utf8')); } catch (e) { fail('输入 payload 的清单不是合法 JSON：' + e.message); }
    const v = validateManifestObject(obj);
    if (!v.ok) fail('输入 payload 清单不合法：' + v.errors.join('; '));
    if (path.resolve(input) !== path.resolve(output)) fs.copyFileSync(input, output);
    const manifest = {
      sha256: crypto.createHash('sha256').update(existing).digest('hex'), size: existing.length,
      generation: obj.generation, kernelVersion: obj.kernelVersion, layoutVersion: obj.layoutVersion,
      createdAt: obj.createdAt || '', fileCount: Object.keys(obj.files).length,
      totalFileBytes: Object.values(obj.files).reduce((a, e) => a + e.size, 0),
      managedPrefixes: obj.managedPrefixes || [], executables: obj.executables || [],
      firstEntry: MANIFEST_NAME
    };
    return { manifest, sourceKind: 'already-manifested', output: fileInfo(output) };
  }
  if (map.has(MANIFEST_NAME)) fail('payload-manifest.json 存在但不是第一个非目录条目；拒绝再包一层');
  const kernelRevision = loadEntryText(input, entries, 'dshroot/REVISION').trim();
  if (!kernelRevision) fail('dshroot/REVISION 为空');
  let kernelVersion;
  try {
    kernelVersion = JSON.parse(loadEntryText(input, entries, 'dshroot/lib/node_modules/@deepseek-ai/dsh/package.json')).version;
  } catch (e) { fail('读内核 package.json 版本失败：' + e.message); }
  if (typeof kernelVersion !== 'string' || !kernelVersion) fail('内核 package.json 没有 version');
  const createdAt = opts.createdAt || deriveCreatedAt(kernelRevision);
  if (!createdAt) fail('无法从 dshroot/REVISION 推导 createdAt，请用 --created-at 显式传入');

  const fileEntries = entries.filter((e) => !isIgnoredEntry(e.name));
  const files = {};
  const fd = fs.openSync(input, 'r');
  try {
    for (const e of fileEntries) {
      if (!isSafeRelativePath(e.name)) fail('payload 路径不安全：' + e.name);
      const { sha256, size } = await sha256EntryAsync(input, fd, e);
      files[e.name] = { sha256, size };
    }
  } finally { fs.closeSync(fd); }
  if (!Object.keys(files).length) fail('payload 没有任何文件条目');

  const missingEx = policy.EXECUTABLES.filter((p) => !Object.prototype.hasOwnProperty.call(files, p));
  if (missingEx.length) fail('executables 不在 payload 文件表中：' + missingEx.join(', '));

  const sortedFiles = {};
  for (const name of Object.keys(files).sort()) sortedFiles[name] = files[name];
  const base = {
    schema: policy.SCHEMA,
    generation: '',
    kernelVersion,
    layoutVersion: policy.LAYOUT_VERSION,
    createdAt,
    managedPrefixes: policy.MANAGED_PREFIXES.map((x) => x.prefix),
    executables: policy.EXECUTABLES.slice(),
    files: sortedFiles
  };
  base.generation = computeGeneration({
    schema: base.schema, layoutVersion: base.layoutVersion, kernelRevision, kernelVersion
  }, sortedFiles);
  const validation = validateManifestObject(base);
  if (!validation.ok) fail('生成的 manifest 形状不合法：' + validation.errors.join('; '));

  const manifestBytes = Buffer.from(JSON.stringify(base), 'utf8');
  writeZipWithManifestFinal(input, entries, manifestBytes, output);
  const outStat = fs.statSync(output);
  const outEntries = readZip(output, { load: false });
  const outFirst = outEntries.find((e) => !e.name.endsWith('/'));
  if (!outFirst || outFirst.name !== MANIFEST_NAME) fail('重写后的 payload 第一个非目录条目不是 manifest');
  const outManifestBytes = readEntry(output, outFirst);
  if (!outManifestBytes.equals(manifestBytes)) fail('重写后的 payload 内 manifest 与生成字节不一致');
  const manifestSha = crypto.createHash('sha256').update(manifestBytes).digest('hex');
  const manifest = {
    sha256: manifestSha,
    size: manifestBytes.length,
    generation: base.generation,
    kernelVersion,
    kernelRevision,
    layoutVersion: base.layoutVersion,
    createdAt,
    fileCount: Object.keys(sortedFiles).length,
    totalFileBytes: Object.values(sortedFiles).reduce((a, e) => a + e.size, 0),
    managedPrefixes: base.managedPrefixes,
    executables: base.executables,
    firstEntry: MANIFEST_NAME,
    firstEntryVerified: true,
    createdAtSource: opts.createdAt ? 'explicit --created-at' : 'dshroot/REVISION (YYYYMMDDHHMMSS -> +08:00)',
    generationBasis: 'sha256(schema=1\\nlayoutVersion=N\\nkernelRevision=R\\nkernelVersion=V\\n + sorted {path}\\0{sha256}\\0{size}\\n) -> gen-<first24hex>',
    policy: buildPolicyCounts(sortedFiles)
  };
  return { manifest, sourceKind: 'generated', output: fileInfo(output) };
}

function fileInfo(file) {
  return { path: path.resolve(file), size: fs.statSync(file).size };
}

module.exports = {
  MANIFEST_NAME,
  policy,
  isSafeRelativePath,
  inspectPayload,
  validateManifestObject,
  generatePayloadManifest,
  deriveCreatedAt,
  sha256File,
  sha256EntryAsync,
  readZip
};

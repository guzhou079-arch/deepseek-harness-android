'use strict';
/**
 * elf-align.js —— 16KB 页设备的原生库对齐检查
 *
 * Android 15+ 的 16KB 页设备加载 ELF 时要求：每个 PT_LOAD 的 p_align >= 16384。
 * ZIP 里把 .so 按 16KB STORE 对齐只解决打包层，不解决 ELF 自身加载。
 * 这里解析 ELF 程序头，只关心 PT_LOAD 的 p_align。
 */
const { readZip, readEntry } = require('./ziptool.js');

const PAGE_16K = 16384;
const PT_LOAD = 1;

function parseElf64LoadAlignments(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 64) return { ok: false, error: '不是 ELF（长度不足）' };
  if (buf.readUInt32BE(0) !== 0x7f454c46) return { ok: false, error: '不是 ELF（魔数不符）' };
  if (buf[4] !== 2) return { ok: false, error: '不是 ELF64' };
  if (buf[5] !== 1) return { ok: false, error: '不是小端 ELF' };
  const phoff = buf.readBigUInt64LE(32);
  const phentsize = buf.readUInt16LE(54);
  const phnum = buf.readUInt16LE(56);
  if (phnum === 0 || phentsize < 56) return { ok: false, error: '程序头表为空或条目过短' };
  if (phoff > BigInt(Number.MAX_SAFE_INTEGER)) return { ok: false, error: '程序头偏移过大' };
  const start = Number(phoff);
  if (start + phentsize * phnum > buf.length) return { ok: false, error: '程序头表越界' };
  const alignments = [];
  for (let i = 0; i < phnum; i++) {
    const off = start + i * phentsize;
    if (buf.readUInt32LE(off) !== PT_LOAD) continue;
    const align = buf.readBigUInt64LE(off + 48);
    alignments.push(align > BigInt(Number.MAX_SAFE_INTEGER) ? 'huge' : Number(align));
  }
  if (alignments.length === 0) return { ok: false, error: '没有 PT_LOAD' };
  const ok = alignments.every((a) => a !== 'huge' && a >= PAGE_16K);
  return ok ? { ok: true, alignments } : { ok: false, alignments, error: 'PT_LOAD p_align=' + alignments.join(',') };
}

/**
 * 检查 APK 内所有 lib/*.so 的 ELF PT_LOAD 对齐。
 * @param {string} apkPath
 * @param {object[]} [entries] 已读取的 ZIP 条目，避免重复读中央目录
 * @returns {{ok:boolean, checked:number, problems:string[]}}
 */
function checkApkNativeElf16k(apkPath, entries) {
  const list = entries || readZip(apkPath, { load: false });
  const libs = list.filter((e) => /^lib\/.*\.so$/.test(e.name));
  const problems = [];
  for (const e of libs) {
    let data;
    try { data = readEntry(apkPath, e); }
    catch (err) { problems.push(`${e.name}: 读取失败 (${err.message})`); continue; }
    const r = parseElf64LoadAlignments(data);
    if (!r.ok) problems.push(`${e.name}: 16KB 页要求不满足 (${r.error})`);
  }
  return { ok: problems.length === 0, checked: libs.length, problems };
}

function syntheticElf64(pAlign) {
  const b = Buffer.alloc(64 + 56);
  b.writeUInt32BE(0x7f454c46, 0);
  b[4] = 2; b[5] = 1; b[6] = 1;
  b.writeUInt16LE(3, 16);       // ET_DYN
  b.writeUInt16LE(183, 18);     // EM_AARCH64
  b.writeUInt32LE(1, 20);
  b.writeBigUInt64LE(64n, 32);  // e_phoff
  b.writeUInt16LE(64, 52);
  b.writeUInt16LE(56, 54);
  b.writeUInt16LE(1, 56);
  b.writeUInt32LE(PT_LOAD, 64);
  b.writeUInt32LE(5, 68);
  b.writeBigUInt64LE(0n, 72);
  b.writeBigUInt64LE(0n, 80);
  b.writeBigUInt64LE(0n, 88);
  b.writeBigUInt64LE(0n, 96);
  b.writeBigUInt64LE(0n, 104);
  b.writeBigUInt64LE(BigInt(pAlign), 112);
  return b;
}

module.exports = { parseElf64LoadAlignments, checkApkNativeElf16k, syntheticElf64, PAGE_16K };

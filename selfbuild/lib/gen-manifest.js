#!/usr/bin/env node
'use strict';
/**
 * 体检 checks.manifest 的关键字门槛 —— 只查「补丁语义还在不在」，不看字节。
 *
 * 用法:
 *   node gen-manifest.js <payloadDir> <manifestPath>            # 体检并写回（会写文件）
 *   node gen-manifest.js --check <payloadDir> <manifestPath>    # 只体检不写
 *
 * 清单行格式：
 *     <payload 相对路径>|-|<关键字>|<policy all|local>|<丢了这个词等于什么功能没了>|<最低命中次数>
 *
 * 为什么第 2 列固定是 -：
 *   md5 这一列原本判「补丁有没有漂移」，但它的基准（清单）和对象（overlay / APK）永远在
 *   各自往前走，逐字节一致只在某一个瞬间成立。为了让它不红，外围长出了两本名册
 *   （overlay 缺席名册、发行基线 md5 名册）和一道没人跑的闸 —— 维护成本超过了它挡住的东西。
 *   关键字不一样：判的是「这段能力还在不在这个文件里」，换内核、换底包、改字节都不影响。
 *   所以 md5 退场，第 2 列恒为 -（selfbuild.js / verify-apk-payload.js 见到 - 就跳过字节比对）。
 *
 * 为什么还要保留这个文件：
 *   1. 老版本 regen 只写回 `路径|md5|关键字` 三列 —— 会把 `local` 策略列**静默吃掉**，
 *      于是一份该被发行包剔除的私人文件，regen 一次就变成必须存在，发行出包直接假失败。
 *   2. 关键字命中次数**下降 → 直接报错退出、一个字节都不写**。
 *      次数上升不拦（同一个词合法地多出现一次），但打一行提示，让人自己决定要不要抬门槛。
 *
 * 退出码: 0 正常 / 2 用法或体检不通过 / 3 拒绝写入（关键字退化）
 */
const fs = require('fs');
const path = require('path');

const countOf = (buf, kw) => (kw && kw !== '-' ? buf.toString('utf8').split(kw).length - 1 : 0);

const argv = process.argv.slice(2);
const checkOnly = argv[0] === '--check';
const [dir, manifestPath] = checkOnly ? argv.slice(1) : argv;
if (!dir || !manifestPath) {
  console.error('用法: gen-manifest.js [--check] <payloadDir> <manifestPath>');
  process.exit(2);
}

const oldText = fs.readFileSync(manifestPath, 'utf8');
const out = [];
let missing = 0, bootstrapped = 0, raised = 0, bad = [], refused = [];

for (const raw of oldText.split('\n')) {
  const line = raw.trim();
  if (!line || line.startsWith('#')) { out.push(raw); continue; }
  const cols = line.split('|').map((s) => (s || '').trim());
  const rel = cols[0];
  const keyword = cols[2] || '';
  const policy = cols[3] || 'all';
  const why = cols[4] || '';
  const kwMinRaw = cols[5];
  if (cols.length > 6) bad.push(`${rel}: 列数 ${cols.length} > 6，多出来的字段没人认（是不是路径里写了 | ？）`);
  if (!['all', 'local'].includes(policy)) bad.push(`${rel}: policy「${policy}」不认识（只能是 all / local）`);
  if (!keyword) bad.push(`${rel}: 关键字那列是空的 —— 要么写一个能证明语义还在的词，要么写 - 并在说明列写清为什么不需要`);
  if (keyword === '-' && !why) bad.push(`${rel}: 关键字是 -（不做语义校验），说明列必须写清为什么不校验`);

  const f = path.join(dir, rel);
  const exists = fs.existsSync(f);
  if (!exists) {
    missing++;
    if (!checkOnly) console.log(`  ⚠ 缺失，原样保留: ${rel}`);
    out.push([rel, '-', keyword, policy, why, kwMinRaw || ''].join('|').replace(/\|+$/, ''));
    continue;
  }
  const buf = fs.readFileSync(f);
  const kwCount = countOf(buf, keyword);
  // 第 6 列是最低命中次数。没有这一列 → 用当前实测值打底（只记账，不算退化）。
  let kwMin = kwMinRaw === undefined || kwMinRaw === '' ? null : parseInt(kwMinRaw, 10);
  if (kwMin === null) {
    kwMin = kwCount;
    bootstrapped++;
    console.log(`  + ${rel}: 首次登记关键字下限 = ${kwMin}（「${keyword}」）`);
  }
  if (keyword !== '-' && kwCount < kwMin) {
    refused.push(`${rel}\n      关键字「${keyword}」现在只命中 ${kwCount} 次，清单要求 ≥${kwMin} 次${policy === 'local' ? '（policy=local）' : ''}`);
  }
  if (kwCount > kwMin && keyword !== '-') {
    raised++;
    console.log(`  ↑ ${rel}: 关键字「${keyword}」命中 ${kwCount} 次 > 门槛 ${kwMin}，门槛不动（想抬自己改第 6 列）`);
  }
  out.push(`${rel}|-|${keyword}|${policy}|${why}|${kwMin}`);
}

if (bad.length) {
  console.error(`✗ 清单自身不合法（${bad.length} 处）：\n    ${bad.join('\n    ')}`);
  process.exit(2);
}
if (refused.length) {
  console.error(`✗ 拒绝写入：${refused.length} 个文件的关键字退化，说明补丁语义已经不在了。一个字节都没写。\n    ${refused.join('\n    ')}\n` +
    `  这不是「清单过期」——是那个词在目标文件里真的没了。先查清为什么，别降门槛绕过。\n` +
    `  确实要作废某个补丁：把该行的关键字改成 - 并在说明列写清理由（这一步必须有人签字）。`);
  process.exit(3);
}
if (checkOnly) {
  console.log(`✓ 清单体检通过（${out.filter((l) => l && !l.startsWith('#')).length} 条）`);
  process.exit(0);
}
fs.writeFileSync(manifestPath, out.join('\n'));
console.log(`✓ 已更新 ${manifestPath}（缺失 ${missing}，新登记下限 ${bootstrapped}，命中多于门槛 ${raised}）`);

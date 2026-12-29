'use strict';
/**
 * kernel-swap.js —— 判断这次出包是不是「整棵内核换代」，两条链共用同一个判据。
 *
 * 为什么要单独立个文件：
 *   payload-patch 与 check-kernel-baseline 都按「底包 + overlay 覆盖」推导期望。
 *   内核换代时（0.2.2-rc.5 → 0.3.0-rc.2）**整棵 @deepseek-ai/dsh 目录都被换掉**：
 *   新树里删掉的旧包/旧文件不能从底包残留进 payload，否则设备全量解包会把旧内核
 *   文件也铺回来（引擎按旧依赖解析，或 check-payload-version-coherence 判混代）。
 *   两边各写一份比较逻辑，迟早漂移；这里只算一次。
 *
 * 判据：overlay 里 dshroot/.../dsh/package.json 的 version ≠ 底包 payload 里同名文件的
 * version。等于时走原来的「逐文件覆盖」语义，不启用丢弃。
 */
const fs = require('node:fs');
const path = require('node:path');
const { readZip, readEntry } = require('./ziptool.js');

/** 整棵内核树的路径前缀（payload 内相对路径）。 */
const KERNEL_SWAP_PREFIX = 'dshroot/lib/node_modules/@deepseek-ai/dsh/';
/** kernel 包的 package.json 路径（用来读版本号）。 */
const KERNEL_PKG = KERNEL_SWAP_PREFIX + 'package.json';

function overlayKernelVersion(overlayDir) {
  try {
    const pj = path.join(overlayDir, 'dshroot', 'lib', 'node_modules', '@deepseek-ai', 'dsh', 'package.json');
    return JSON.parse(fs.readFileSync(pj, 'utf8')).version || '';
  } catch { return ''; }
}

function baseKernelVersion(zipPath) {
  try {
    const es = readZip(zipPath, { load: false });
    const e = es.find((x) => x.name === KERNEL_PKG);
    if (!e) return '';
    return JSON.parse(readEntry(zipPath, e).toString('utf8')).version || '';
  } catch { return ''; }
}

/** @returns {{swap: boolean, baseVersion: string, overlayVersion: string, reason: string}} */
function kernelSwapNeeded(baseZipPath, overlayDir) {
  const overlayVersion = overlayKernelVersion(overlayDir);
  const baseVersion = baseZipPath ? baseKernelVersion(baseZipPath) : '';
  const swap = overlayVersion !== '' && baseVersion !== '' && overlayVersion !== baseVersion;
  const reason = overlayVersion === ''
    ? 'overlay 里没有内核 package.json（不启用换代语义）'
    : baseVersion === ''
      ? '底包 payload 里没有内核 package.json（不启用换代语义）'
      : swap ? `内核换代：底包 ${baseVersion} → overlay ${overlayVersion}（底包内核树整棵丢弃）`
        : `同代内核 ${overlayVersion}：沿用逐文件覆盖`;
  return { swap, baseVersion, overlayVersion, reason };
}

// 旧底包会把已经迁出的插件再次铺回 profile。仅过滤已核实身份且未被新版种子引用的底包项，
// 不碰用户目录，也不屏蔽 overlay 主动提供的包。
function retiredSeedPrefixes(zip, entries, overlay, version) {
  const web = 'dshhome/profiles/web/';
  const file = path.join(overlay, web, 'package.json');
  if (!/^0\.4\./.test(version) || !fs.existsSync(file)) return [];
  const profile = JSON.parse(fs.readFileSync(file, 'utf8'));
  const inUse = new Set([...Object.keys(profile.dependencies || {}), ...(profile.dsh?.profile?.bundles || [])]);
  const retired = [];
  for (const entry of entries) {
    if (!entry.name.startsWith(web + 'node_modules/@deepseek-ai/')) continue;
    const match = /^(@deepseek-ai\/dsh-(office-kit|experimental-(?:client-ui-|tool-)?agent-team(?:-profile)?))\/package\.json$/.exec(entry.name.slice((web + 'node_modules/').length));
    if (!match || inUse.has(match[1])) continue;
    const prefix = web + 'node_modules/' + match[1] + '/';
    if (fs.existsSync(path.join(overlay, prefix))) continue;
    const pkg = JSON.parse(readEntry(zip, entry).toString('utf8'));
    if (pkg.name === match[1] && pkg.version === (match[2] === 'office-kit' ? '0.1.0' : '0.2.2-rc.1')) retired.push(prefix);
  }
  return retired;
}

module.exports = { KERNEL_SWAP_PREFIX, KERNEL_PKG, overlayKernelVersion, baseKernelVersion, kernelSwapNeeded, retiredSeedPrefixes };

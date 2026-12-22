'use strict';
/* 随包脚本的统一路径入口。
 *
 * 为什么要有这个文件：过去每个脚本各自写死 /sdcard/DeepSeekHarness，
 * 开发机上跑得好，装到别人手机上那个目录根本不存在，功能就成了死的。
 * 这里把「脚本在哪」「数据写哪」收敛成一处，搬目录、换机器都只改这一个地方。
 *
 * 解析顺序刻意这样排：
 *   TOOLS_DIR 由脚本自身位置推出来 —— 随包走，永远对；
 *   DATA_DIR 先看环境变量，再试老布局（能写就用，开发机与老用户沿用），
 *   最后退到 App 私有目录 —— 新装应用默认没有「所有文件访问权限」，那里必然可写。
 */

const { dirname, join, resolve } = require('node:path');
const { mkdirSync, writeFileSync, unlinkSync } = require('node:fs');

// 本文件住在 <tools>/lib/ 下，往上一层就是工具目录本身。
const TOOLS_DIR = resolve(__dirname, '..');

// 老布局的数据根。只作为「能写就沿用」的候选，不是唯一路径。
const LEGACY_DATA_DIR = '/sdcard/DeepSeekHarness';

function canWrite(dir) {
  try {
    mkdirSync(dir, { recursive: true });
    const probe = join(dir, `.wprobe-${process.pid}`);
    writeFileSync(probe, '');
    unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

function pickDataDir() {
  if (process.env.DSH_DATA_DIR) return process.env.DSH_DATA_DIR;
  if (canWrite(LEGACY_DATA_DIR)) return LEGACY_DATA_DIR;
  // App 私有根：dshhome 的上两级。拿不到就用当前工作目录兜底，让调用方自己报错。
  const home = process.env.DSH_HOME || resolve(TOOLS_DIR, '..');
  return resolve(home, '..', '..');
}

const DSH_HOME = process.env.DSH_HOME || resolve(TOOLS_DIR, '..');
const DATA_DIR = pickDataDir();

module.exports = {
  TOOLS_DIR,
  DSH_HOME,
  DATA_DIR,
  // 工具脚本的绝对路径：随包走，不依赖调用时的工作目录。
  toolPath: (name) => join(TOOLS_DIR, name),
  // 运行数据（db、日志、导出）的绝对路径。
  dataPath: (...parts) => join(DATA_DIR, ...parts),
};

'use strict';
// 载荷结构断言：每棵树必须在场，且不少于底线。
//
// 早先 gate 只看总条目数（`>= 20000` 一条线）。废弃它，是因为**总量会跟结构一起漂**：
// 实测 34 个历史包，dshroot 在 11-19 从 20025 掉到 16097（内核树修剪），总量
// 24035 → 20105，离 20000 只剩 105 条 —— 那时这条线就已经站在悬崖边上了，只是没人算过。
// 再叠上瘦身（lib/slim-payload.js 按规则砍 .d.ts / .map / test/，共 117 条）= 19988，
// 掉下去了。而掉下去的原因是「包变干净了」，不是「包坏了」。总量口径分不清这两件事。
//
// 更要紧的是总量的盲区：整棵 dshhome 消失（1044 条全没）时总量还剩 18944，只要
// dshroot 同期多长 1100 个文件，总量就回到 20000+ —— 整棵树没了照样放行。
// 所以判据换成「每棵树各自不低于底线」：跟着结构走，不跟着总量漂。
//
// 底线取各树实测值下调 13%~32%（留正常增减与瘦身的余量），但远高于「整棵消失」后
// 能凑出的数字。数值本身不是重点，重点是它绑在「这棵树在不在」上。
const TREE_FLOORS = {
  dshroot: 14000, // 内核树：dsh 本体 + 内置插件 + 全部依赖（实测 16097）
  npm:      1400, // npm，终端里装包用（实测 1636）
  python:    900, // python 运行时（实测 1132）
  dshhome:   800, // 家目录：tools / skills / profiles，我们自己的东西（实测 1044）
  runtime:    30, // node 运行时的 so 与 bin（实测 44）
};

// 载荷根下这几个是「散件」，各有各的活：bin/ 是入口软链，git/ 是 git 运行时，
// pnpm/ 是 pnpm，rish/ 是 Shizuku，pet/ 是宠物皮肤。它们条目少但缺一不可，
// 却不适合同一套底线逻辑（pet 只有 2 条，定个底线反而要写死到 1）。
// 所以单列一张点名表，只判「在不在」，不判条数。
const TREE_PRESENT = ['bin', 'git', 'pnpm', 'rish', 'pet'];

const MIN_SPECIAL = 1;

function treeCounts(names) {
  const by = Object.create(null);
  for (const n of names) {
    const i = n.indexOf('/');
    const k = i < 0 ? '(root)' : n.slice(0, i);
    by[k] = (by[k] || 0) + 1;
  }
  return by;
}

// 返回 { ok, rows, short, missing, stray, total }
//   rows    每棵树：{ tree, count, floor, kind: 'floor'|'present', ok }
//   short   低于底线的树（这才是「缺东西」的判据）
//   missing 点名要求在场却整棵树不见的
//   stray   不在任何名单里的顶层目录（只报不判 —— 多出来的东西不该让闸门红，
//           但值得让人看见，免得哪天混进一棵没人认识的树）
function judgeTrees(names) {
  const by = treeCounts(names);
  const rows = [];
  const short = [];
  const missing = [];
  for (const [tree, floor] of Object.entries(TREE_FLOORS)) {
    const count = by[tree] || 0;
    const ok = count >= floor;
    if (!ok) short.push(tree + ' ' + count + ' < ' + floor);
    rows.push({ tree, count, floor, kind: 'floor', ok });
  }
  for (const tree of TREE_PRESENT) {
    const count = by[tree] || 0;
    const ok = count >= MIN_SPECIAL;
    if (!ok) missing.push(tree);
    rows.push({ tree, count, floor: MIN_SPECIAL, kind: 'present', ok });
  }
  const known = new Set([...Object.keys(TREE_FLOORS), ...TREE_PRESENT, '(root)']);
  const stray = Object.keys(by).filter((k) => !known.has(k)).sort();
  return { ok: short.length === 0 && missing.length === 0, rows, short, missing, stray, total: names.length, by };
}

module.exports = { TREE_FLOORS, TREE_PRESENT, MIN_SPECIAL, treeCounts, judgeTrees };

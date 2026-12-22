#!/usr/bin/env node
'use strict';
/**
 * assert-java-source-list.js —— Java 源集合 ↔ 单一源清单双向门禁
 *
 * 用法：
 *   node assert-java-source-list.js [srcRoot] [listFile]
 *   node assert-java-source-list.js --self-test
 *
 * 默认：srcRoot = v118/android-app/src，listFile = selfbuild/java-source-list.txt。
 * 退出码：0 = 一致；1 = 清单外文件/清单内缺失/package 与目录不符；2 = 用法或读取失败。
 *
 * 为什么要有这道闸：javac-app.sh 以前靠硬编码 28 个类 + vscreen/*.java glob 选源，
 * 新增文件没进名单就静默不编（dex 少类）；删文件/改名则编译时才以 javac 的报错误导人。
 * 清单和源集合必须双向一致：多一个算失败，少一个也算失败。
 */
const fs = require('fs');
const path = require('path');
const os = require('os');

const REPO = path.resolve(__dirname, '..', '..');
const DEFAULT_SRC = path.join(REPO, 'v118', 'android-app', 'src');
const DEFAULT_LIST = path.join(REPO, 'selfbuild', 'java-source-list.txt');

function readList(listFile) {
  const issues = [];
  const entries = [];
  const seen = new Set();
  const lines = fs.readFileSync(listFile, 'utf8').split('\n');
  lines.forEach((raw, i) => {
    const line = raw.replace(/\r$/, '').trim();
    if (!line || line.startsWith('#')) return;
    if (line.includes('\\')) { issues.push(`清单第 ${i + 1} 行用了反斜杠路径：${line}`); return; }
    if (path.isAbsolute(line) || line.startsWith('/')) {
      issues.push(`清单第 ${i + 1} 行拒绝绝对路径：${line}`); return;
    }
    const rel = line.split('/').join('/');
    const parts = rel.split('/');
    if (parts.some((p) => p === '' || p === '.' || p === '..')) {
      issues.push(`清单第 ${i + 1} 行路径非法（空段/. /..）：${line}`); return;
    }
    if (!rel.endsWith('.java')) { issues.push(`清单第 ${i + 1} 行不是 .java：${line}`); return; }
    if (seen.has(rel)) { issues.push(`清单第 ${i + 1} 行重复：${rel}`); return; }
    seen.add(rel);
    entries.push(rel);
  });
  return { entries, issues };
}

function walkJava(srcRoot) {
  const out = [];
  function visit(dir, prefix) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = prefix ? prefix + '/' + ent.name : ent.name;
      const abs = path.join(dir, ent.name);
      if (ent.isDirectory()) visit(abs, rel);
      else if (ent.isFile() && ent.name.endsWith('.java')) out.push(rel);
    }
  }
  visit(srcRoot, '');
  return out.sort();
}

function checkPackage(srcRoot, rel) {
  const text = fs.readFileSync(path.join(srcRoot, rel), 'utf8');
  const m = text.match(/^\s*package\s+([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\s*;/m);
  const want = path.posix.dirname(rel).split('/').join('.');
  if (!m) return `${rel}: 缺少 package 声明（按目录应为 ${want}）`;
  if (m[1] !== want) return `${rel}: package ${m[1]} ≠ 目录 ${want}`;
  return null;
}

function check(srcRoot, listFile) {
  const issues = [];
  const { entries: expected, issues: listIssues } = readList(listFile);
  issues.push(...listIssues);
  const actual = walkJava(srcRoot);
  const expSet = new Set(expected);
  const actSet = new Set(actual);
  const extra = actual.filter((f) => !expSet.has(f));
  const missing = expected.filter((f) => !actSet.has(f));
  if (extra.length) issues.push(`清单外新增源码（不会被编进 dex）：\n  - ${extra.join('\n  - ')}`);
  if (missing.length) issues.push(`清单内源码缺失（编译会失败）：\n  - ${missing.join('\n  - ')}`);
  for (const rel of actual) {
    const pkgIssue = checkPackage(srcRoot, rel);
    if (pkgIssue) issues.push(pkgIssue);
  }
  return { ok: issues.length === 0, issues, count: actual.length, expected: expected.length };
}

function selfTest() {
  let pass = 0, fail = 0;
  const ok = (m) => { pass++; console.log('  ✓ ' + m); };
  const no = (m) => { fail++; console.log('  ✗ ' + m); };
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'java-source-list-selftest-'));
  function fixture(tag, files, list) {
    const base = path.join(root, tag);
    fs.mkdirSync(base, { recursive: true });
    for (const [rel, text] of Object.entries(files)) {
      const p = path.join(base, rel);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, text);
    }
    const lf = path.join(base, 'list.txt');
    fs.writeFileSync(lf, list);
    return { src: base, list: lf };
  }
  try {
    const good = fixture('good', {
      'com/x/A.java': 'package com.x;\npublic class A {}\n',
      'com/x/sub/B.java': 'package com.x.sub;\npublic class B {}\n',
    }, '# comment\ncom/x/A.java\ncom/x/sub/B.java\n');
    let r = check(good.src, good.list);
    r.ok ? ok('正例：两文件与清单一致') : no('正例应通过：' + r.issues.join('; '));

    const extra = fixture('extra', {
      'com/x/A.java': 'package com.x;\npublic class A {}\n',
      'com/x/Extra.java': 'package com.x;\npublic class Extra {}\n',
    }, 'com/x/A.java\n');
    r = check(extra.src, extra.list);
    (!r.ok && r.issues.some((s) => s.includes('清单外新增'))) ? ok('负例：清单外新增源码被抓到') : no('清单外新增应失败');

    const missing = fixture('missing', {
      'com/x/A.java': 'package com.x;\npublic class A {}\n',
    }, 'com/x/A.java\ncom/x/Gone.java\n');
    r = check(missing.src, missing.list);
    (!r.ok && r.issues.some((s) => s.includes('清单内源码缺失'))) ? ok('负例：清单内源码缺失被抓到') : no('清单内源码缺失应失败');

    const pkg = fixture('pkg', {
      'com/x/A.java': 'package com.wrong;\npublic class A {}\n',
    }, 'com/x/A.java\n');
    r = check(pkg.src, pkg.list);
    (!r.ok && r.issues.some((s) => s.includes('package'))) ? ok('负例：package 与目录不符被抓到') : no('package 不符应失败');

    const illegal = fixture('illegal', {
      'com/x/A.java': 'package com.x;\npublic class A {}\n',
    }, '../outside.java\n');
    r = check(illegal.src, illegal.list);
    (!r.ok && r.issues.some((s) => s.includes('路径非法'))) ? ok('负例：清单里的 .. 路径被拒') : no('.. 路径应失败');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  console.log(`通过 ${pass} / 失败 ${fail}`);
  return fail === 0 ? 0 : 1;
}

function main(argv) {
  if (argv.includes('--self-test')) return selfTest();
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log('用法: node assert-java-source-list.js [srcRoot] [listFile] | --self-test');
    return 0;
  }
  if (argv.length > 2) { console.error('✗ 参数过多：用法 node assert-java-source-list.js [srcRoot] [listFile]'); return 2; }
  const srcRoot = path.resolve(argv[0] || DEFAULT_SRC);
  const listFile = path.resolve(argv[1] || DEFAULT_LIST);
  if (!fs.existsSync(srcRoot) || !fs.statSync(srcRoot).isDirectory()) { console.error('✗ 找不到源码目录：' + srcRoot); return 2; }
  if (!fs.existsSync(listFile) || !fs.statSync(listFile).isFile()) { console.error('✗ 找不到源清单：' + listFile); return 2; }
  let r;
  try { r = check(srcRoot, listFile); } catch (e) { console.error('✗ 读取失败：' + e.message); return 2; }
  if (!r.ok) {
    console.error('✗ Java 源集合与清单不一致（实际 ' + r.count + '，清单 ' + r.expected + '）：');
    for (const issue of r.issues) console.error('  ' + issue.replace(/\n/g, '\n  '));
    return 1;
  }
  console.log(`✓ Java 源集合与清单一致：${r.count} 个文件（清单 ${listFile}）`);
  return 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

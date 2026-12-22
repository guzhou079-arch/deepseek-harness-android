#!/usr/bin/env node
'use strict';
/**
 * assert-rjava-matches-apk.js —— R.java 与 APK 的 resources.arsc 同源门禁
 *
 * 用法：
 *   node assert-rjava-matches-apk.js <R.java> <apk>
 *   node assert-rjava-matches-apk.js --self-test
 *
 * 退出码：0 = 字段名与资源 ID 逐条一致；1 = 有名字/ID 漂移；2 = 用法或读取失败。
 *
 * 为什么要有这道闸：底包 363 的 R.java 是 arsc-R.js 从 resources.arsc 反推的
 * （7 type / 27 entry），aapt2 直出的是另一份资源表（6 type / 24 entry），同名资源 ID
 * 全部不同。两条链的 R.java 一旦混用，javac 能编译、dex 也有 0x7F 常量，但运行期会
 * 取错资源。这里对**最终要签的 APK**逐条比：名字在不在、ID 相不相等、有没有多出来。
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { parseArsc, entriesToFieldMap } = require('../lib/arsc-R.js');
const { readZip, readEntry } = require('../lib/ziptool.js');

function parseRJava(text) {
  const fields = new Map();
  const issues = [];
  const classRe = /public\s+static\s+final\s+class\s+([A-Za-z_$][\w$]*)\s*\{([\s\S]*?)\n\s*\}/g;
  let m;
  while ((m = classRe.exec(text))) {
    const type = m[1];
    const body = m[2];
    const fieldRe = /public\s+static\s+final\s+int\s+([A-Za-z_$][\w$]*)\s*=\s*(0[xX][0-9A-Fa-f]+|\d+)\s*;/g;
    let f;
    while ((f = fieldRe.exec(body))) {
      const key = type + '.' + f[1];
      const id = Number(f[2]);
      if (!Number.isSafeInteger(id) || id < 0) { issues.push(`${key}: 非法 ID ${f[2]}`); continue; }
      if (fields.has(key) && fields.get(key) !== id) { issues.push(`${key}: 重复声明且 ID 不同`); continue; }
      fields.set(key, id >>> 0);
    }
  }
  if (!fields.size) issues.push('R.java 里没有解析到任何 public static final int 字段');
  return { fields, issues };
}

function readArscFields(apkPath) {
  const entries = readZip(apkPath, { load: false });
  const e = entries.find((x) => x.name === 'resources.arsc');
  if (!e) throw new Error('APK 内找不到 resources.arsc');
  const buf = readEntry(apkPath, e);
  const parsed = parseArsc(buf);
  return { map: entriesToFieldMap(parsed), stats: parsed.stats };
}

function compareFields(rMap, aMap) {
  const missing = [], extra = [], mismatched = [];
  for (const [k, v] of aMap) {
    if (!rMap.has(k)) missing.push(k);
    else if (rMap.get(k) !== v) mismatched.push(`${k}: R=0x${rMap.get(k).toString(16)} arsc=0x${v.toString(16)}`);
  }
  for (const k of rMap.keys()) if (!aMap.has(k)) extra.push(k);
  return { missing, extra, mismatched, ok: !missing.length && !extra.length && !mismatched.length };
}

function report(label, rMap, aMap) {
  const r = compareFields(rMap, aMap);
  if (r.ok) {
    console.log(`✓ ${label}：R.java 与 APK resources.arsc 同源（${rMap.size} 个字段逐条一致）`);
    return r;
  }
  console.error(`✗ ${label}：R.java 与 APK resources.arsc 不同源`);
  if (r.mismatched.length) {
    console.error(`  ID 不一致 ${r.mismatched.length} 条：`);
    for (const x of r.mismatched.slice(0, 20)) console.error('    - ' + x);
    if (r.mismatched.length > 20) console.error(`    …另有 ${r.mismatched.length - 20} 条`);
  }
  if (r.missing.length) console.error(`  APK 有、R.java 缺 ${r.missing.length} 条：` + r.missing.slice(0, 20).join(', '));
  if (r.extra.length) console.error(`  R.java 多出不在 APK 里的 ${r.extra.length} 条：` + r.extra.slice(0, 20).join(', '));
  return r;
}

function selfTest() {
  let pass = 0, fail = 0;
  const ok = (m) => { pass++; console.log('  ✓ ' + m); };
  const no = (m) => { fail++; console.log('  ✗ ' + m); };
  const goodText = `package com.deepseek.harness;
public final class R {
  public static final class color {
    public static final int accent_brand = 0x7F010000;
  }
  public static final class style {
    public static final int AppTheme_Light = 0x7F020000;
  }
}
`;
  const parsed = parseRJava(goodText);
  const arscMap = new Map([
    ['color.accent_brand', 0x7F010000],
    ['style.AppTheme_Light', 0x7F020000],
  ]);
  let r = compareFields(parsed.fields, arscMap);
  r.ok ? ok('正例：名字与 ID 一致') : no('正例应通过');

  const mismatch = new Map(arscMap);
  mismatch.set('color.accent_brand', 0x7F010001);
  r = compareFields(parsed.fields, mismatch);
  (!r.ok && r.mismatched.length === 1) ? ok('负例：同名字 ID 不同被抓到') : no('ID 不同应失败');

  const lowerMap = new Map([['color.accent_brand', 0x7F010000]]);
  r = compareFields(parsed.fields, lowerMap);
  (!r.ok && r.extra.length === 1) ? ok('负例：R.java 多出字段被抓到') : no('R.java 多字段应失败');

  const bigger = new Map(arscMap);
  bigger.set('xml.accessibility_config', 0x7F030000);
  r = compareFields(parsed.fields, bigger);
  (!r.ok && r.missing.length === 1) ? ok('负例：APK 有而 R.java 缺字段被抓到') : no('R.java 缺字段应失败');

  const placeholder = parseRJava('package com.deepseek.harness;\npublic final class R {\n  public static final class color {\n    public static final int accent_brand = 0;\n  }\n}\n');
  r = compareFields(placeholder.fields, new Map([['color.accent_brand', 0x7F010000]]));
  (!r.ok && r.mismatched.length === 1) ? ok('负例：占位 R.java（值 0）被抓到') : no('占位 R.java 应失败');

  const aapt2Style = parseRJava(`package com.deepseek.harness;
public final class R {
  public static final class color {
    public static final int accent_brand=0x7f010000;
  }
}
`);
  r = compareFields(aapt2Style.fields, new Map([['color.accent_brand', 0x7F010000]]));
  r.ok ? ok('兼容 aapt2 无空格字段格式') : no('aapt2 字段格式应能解析');

  console.log(`通过 ${pass} / 失败 ${fail}`);
  return fail === 0 ? 0 : 1;
}

function main(argv) {
  if (argv.includes('--self-test')) return selfTest();
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log('用法: node assert-rjava-matches-apk.js <R.java> <apk> | --self-test');
    return 0;
  }
  if (argv.length !== 2) {
    console.error('✗ 用法: node assert-rjava-matches-apk.js <R.java> <apk> | --self-test');
    return 2;
  }
  const rjava = path.resolve(argv[0]), apk = path.resolve(argv[1]);
  if (!fs.existsSync(rjava)) { console.error('✗ 找不到 R.java：' + rjava); return 2; }
  if (!fs.existsSync(apk)) { console.error('✗ 找不到 APK：' + apk); return 2; }
  let r, a;
  try {
    r = parseRJava(fs.readFileSync(rjava, 'utf8'));
    a = readArscFields(apk);
  } catch (e) { console.error('✗ 读取失败：' + e.message); return 2; }
  if (r.issues.length) {
    console.error('✗ R.java 解析有问题：');
    for (const x of r.issues) console.error('  - ' + x);
    return 1;
  }
  const res = report(path.basename(rjava) + ' ↔ ' + path.basename(apk), r.fields, a.map);
  return res.ok ? 0 : 1;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

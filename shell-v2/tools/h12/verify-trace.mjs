#!/usr/bin/env node
/*
 * verify-trace.mjs —— 从 boot-trace.log 判断一次启动是否真正走了 H12 种子页链路。
 *
 * 只看日志，不点主屏、不调用引擎。默认看最近一次 Activity 启动；
 * 安装/重启后先开一次 App，再运行本脚本。验收判据：
 *   种子页加载 -> 种子页首帧 -> 可输入 -> 引擎就绪 -> 触发登录放行
 *   -> h12.auth AUTH_OK -> 没有 h12.fallback。
 *
 * 用法：
 *   node tools/h12/verify-trace.mjs [--file <boot-trace.log>] [--run <N>]
 */
import fs from 'node:fs';
import {parseTrace, listLaunches, summarize} from '../coldstart-report.mjs';

const DEFAULT_FILE = '/data/user/0/com.deepseek.harness/files/diag/boot-trace.log';

function usage(code) {
  const text = '用法: node tools/h12/verify-trace.mjs [--file <boot-trace.log>] [--run <N>]';
  if (code === 0) console.log(text);
  else console.error(text);
  process.exit(code);
}

function ms(value) {
  return value === null || value === undefined ? '—' : value + 'ms';
}

const args = process.argv.slice(2);
let file = DEFAULT_FILE;
let run = null;
for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if (arg === '--help' || arg === '-h') usage(0);
  if (arg === '--file') {
    file = args[++i];
    if (!file) usage(2);
    continue;
  }
  if (arg === '--run') {
    const raw = args[++i];
    run = Number(raw);
    if (!Number.isInteger(run)) usage(2);
    continue;
  }
  usage(2);
}

if (!fs.existsSync(file)) {
  console.error(`boot-trace 不存在：${file}\n先启动一次装好的 App，再运行本脚本。`);
  process.exit(2);
}
const launches = listLaunches(parseTrace(fs.readFileSync(file, 'utf8')));
if (!launches.length) {
  console.error('boot-trace 里没有 Activity 启动记录。');
  process.exit(2);
}
let launch;
if (run !== null) {
  launch = launches[run - 1];
  if (!launch) {
    console.error(`--run 要在 1..${launches.length} 之间`);
    process.exit(2);
  }
} else {
  launch = launches[launches.length - 1];
}

const marks = launch.marks;
const summary = summarize(marks);
const has = (event, pattern) => marks.some(m => m.event === event && (!pattern || pattern.test(m.detail)));
const fallback = marks.find(m => m.event === 'h12.fallback');
const lastAuth = [...marks].reverse().find(m => m.event === 'h12.auth');
const checks = [
  ['种子页加载（h12.page.load）', has('h12.page.load')],
  ['种子页首帧（page.firstContent）', summary.processToFirstContentMs !== null],
  ['可输入（ui.ready）', summary.processToChatReadyMs !== null],
  ['引擎就绪（engine.ready）', summary.engineReady],
  ['触发登录放行（h12.auth.inject）', has('h12.auth.inject')],
  ['认证成功（h12.auth AUTH_OK）', summary.h12AuthOk],
  ['未降级回引擎直连页（无 h12.fallback）', fallback === undefined],
];

console.log(`H12 启动链路检查：run ${launch.time} kind=${launch.kind} install=${launch.install} gen=${launch.gen ?? '—'}`);
for (const [label, ok] of checks) console.log(`  ${ok ? '✓' : '✗'} ${label}`);
if (fallback) console.log(`  降级原因：${fallback.detail}`);
if (!summary.h12AuthOk && lastAuth) console.log(`  最近认证日志：${lastAuth.detail}`);
console.log(`  种子首帧 ${ms(summary.processToFirstContentMs)}；可输入 ${ms(summary.processToChatReadyMs)}；` +
  `引擎就绪 ${ms(summary.processToEngineReadyMs)}；引擎就绪→登录放行 ${ms(summary.engineReadyToH12AuthOkMs)}`);
const sendReady = marks.find(m => m.event === 'ui.sendReady');
console.log(`  正文草稿可提交：${sendReady ? ms(sendReady.ms) : '未观测到'}（非模型应答耗时）`);
if (summary.chatReadyLeadMs !== null) {
  console.log(`  可输入相对引擎就绪：${summary.chatReadyLeadMs >= 0 ? '提前 ' + summary.chatReadyLeadMs + 'ms' : '晚 ' + (-summary.chatReadyLeadMs) + 'ms'}`);
}

const failed = checks.filter(([, ok]) => !ok);
if (failed.length) {
  console.error(`✗ H12 启动链路未通过（${failed.length} 项）`);
  process.exit(1);
}
console.log('✓ H12 启动链路通过');

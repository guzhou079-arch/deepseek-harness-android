#!/usr/bin/env node
/*
 * 冷启动基线汇总：读 files/diag/boot-trace.log（壳的 StartupTrace 打点）和同目录 shell.log
 * 的 STATE/SUPERVISOR 行，按进程运行切段、按 Activity 启动分次，默认取「最后一次干净的
 * Activity 冷启」（非安装、非服务重启、非 Activity 重建）。
 *
 * 用法：
 *   node tools/coldstart-report.mjs [--file <boot-trace.log>] [--shell <shell.log>] [--json]
 *   node tools/coldstart-report.mjs --runs        # 列出每次 Activity 启动
 *   node tools/coldstart-report.mjs --run <N>    # 指定第 N 次启动（1 起）
 *   node tools/coldstart-report.mjs --selftest
 *
 * 口径（与 t065 §8.1 / out/t069 / H12 一致）：
 *   StartupTrace 的 +Nms 以本进程创建（Process.getStartUptimeMillis）为零点。
 *   L0 payload 准备  = prepare.start -> prepare.done（changedGeneration=true 才是安装解包）
 *   L1 壳加载        = 进程创建 -> skeleton.firstDraw
 *   冷启到首屏       = 进程创建 -> skeleton.firstDraw
 *   首屏到引擎 HTTP  = skeleton.firstDraw -> engine.ready
 *   首屏到聊天可交互 = skeleton.firstDraw -> ui.ready（DOM 探针近似，失败时缺这一项）
 *   H12 旧路径四段   = 进程创建 -> engine.ready -> page.firstContent（WebView 首帧）-> ui.ready
 *   H12 种子页模式   = 进程创建 -> page.firstContent -> ui.ready（可早于引擎）-> engine.ready
 *                      -> h12.auth AUTH_OK；报告按 h12.page.load 自动换口径
 *   shell.log        = STATE WAITING_TOKEN 给端口首次应答，SUPERVISOR announced token 给 token，
 *                      SUPERVISOR READY 给壳 READY；与 boot-trace 的 offset 对账
 * 启动分类：
 *   cold    = 本进程由 Activity 拉起（首个 activity.onCreate 之前没有 service.onCreate），可当冷启；
 *   service = 进程先被 CoreService/服务拉起，之后才有 activity.onCreate（服务重启路径，不算冷启）；
 *   warm    = 同进程里第二次及以后的 activity.onCreate，或进程早就在（首个 Activity 距进程创建 >5s）。
 *   service / warm 只列出，不参与默认基线，不能冒充真冷启。
 */
import fs from 'node:fs';
import assert from 'node:assert';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LINE = /^(\S+ \S+) \+(\d+)ms (\S+)(?: (.*))?$/;
const SHELL_LINE = /^(\d\d)-(\d\d) (\d\d:\d\d:\d\d\.\d{3}) (STATE|SUPERVISOR|PAGE|INTENT|UPGRADE|FAULT|WATCHDOG|WAKE|H12|NAV)\b(?: (.*))?$/;
const DEFAULT_TRACE = '/data/user/0/com.deepseek.harness/files/diag/boot-trace.log';
const KIND_LABEL = { cold: '冷启', service: '服务重启', warm: '热启' };
// 进程被别的组件（服务/定时任务）拉起来后很久才第一次有 Activity，这不是冷启。
const COLD_MAX_FIRST_ACTIVITY_MS = 5000;

function parseWallTime(text) {
  const m = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)\.(\d{3})$/.exec(text);
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]),
    Number(m[4]), Number(m[5]), Number(m[6]), Number(m[7]));
}

function shellWallMs(ev, refWallMs, refYear) {
  const [h, m, sms] = ev.clock.split(':');
  const [s, ms] = sms.split('.');
  const utc = (year) => Date.UTC(year, ev.month - 1, ev.day, Number(h), Number(m), Number(s), Number(ms));
  const halfYear = 180 * 24 * 3600 * 1000;
  let t = utc(refYear);
  if (t - refWallMs > halfYear) t = utc(refYear - 1);
  else if (refWallMs - t > halfYear) t = utc(refYear + 1);
  return t;
}

export function parseTrace(text) {
  const marks = [];
  for (const raw of text.split(/\r?\n/)) {
    const m = LINE.exec(raw.trim());
    if (!m) continue;
    marks.push({ time: m[1], wallMs: parseWallTime(m[1]), ms: Number(m[2]), event: m[3], detail: m[4] ?? '' });
  }
  return marks;
}

export function parseShellLog(text) {
  const events = [];
  for (const raw of text.split(/\r?\n/)) {
    const m = SHELL_LINE.exec(raw.trim());
    if (!m) continue;
    events.push({
      month: Number(m[1]),
      day: Number(m[2]),
      clock: m[3],
      kind: m[4],
      detail: m[5] ?? '',
    });
  }
  return events;
}

/**
 * 把 shell.log 事件按进程窗口挂到每次启动上。进程首个 Activity 的窗口从进程创建到下一个进程创建；
 * 同进程后续 Activity 只看这次 Activity 之后到下一次启动之间。端口/token/READY 属于进程，
 * 所以先被服务拉起的进程也能对到它的第一次 Activity。
 */
export function attachShellEvents(launches, shellEvents) {
  for (let i = 0; i < launches.length; i += 1) {
    const launch = launches[i];
    const next = launches[i + 1];
    let end = next ? next.startWallMs : Infinity;
    if (launch.firstInProcess) {
      const nextProcess = launches.slice(i + 1).find((l) => l.firstInProcess);
      end = nextProcess ? nextProcess.startWallMs : Infinity;
    }
    const year = Number(launch.time.slice(0, 4));
    launch.shellEvents = shellEvents
      .map((ev) => ({ ...ev, wallMs: shellWallMs(ev, launch.startWallMs, year) }))
      .filter((ev) => ev.wallMs >= launch.startWallMs && ev.wallMs < end);
  }
  return launches;
}

/**
 * 进程运行切段：offset 回退 = 新进程（每进程的 offset 重新计时）。
 * 旧实现容忍 1000ms 回退，会把紧跟上一个进程末尾重启的服务进程并进旧进程；
 * StartupTrace 在锁内写入 uptimeMillis，单调不回退，所以任何回退都是新进程。
 */
export function processSegments(marks) {
  const segments = [];
  let start = 0;
  for (let i = 1; i <= marks.length; i += 1) {
    const cut = i === marks.length || marks[i].ms < marks[i - 1].ms;
    if (!cut) continue;
    if (i > start) segments.push(marks.slice(start, i));
    start = i;
  }
  return segments;
}

/** 进程重启后 elapsed 会回到 0；取最后一次进程运行。 */
export function lastRun(marks) {
  const segments = processSegments(marks);
  return segments.length ? segments[segments.length - 1] : [];
}

/**
 * 每次 Activity 启动一条：
 *   cold = 本进程第一次 activity.onCreate（从进程创建起算，可当冷启）；
 *   warm = 同进程里后来的 activity.onCreate（Activity 重建，热启）。
 * install = 这次启动的 prepare.done 是 INSTALLED / changedGeneration=true（安装后首启，含解包时间）。
 * complete = 片段里有 ui.ready。
 */
export function listLaunches(marks) {
  const launches = [];
  for (const seg of processSegments(marks)) {
    const acts = [];
    seg.forEach((m, i) => {
      if (m.event === 'activity.onCreate') acts.push(i);
    });
    if (acts.length === 0) continue;
    const processStartWallMs = Number.isFinite(seg[0].wallMs) ? seg[0].wallMs - seg[0].ms : null;
    const prep = seg.find((m) => m.event === 'prepare.done');
    const detail = prep ? prep.detail : '';
    const processInstall = /outcome=INSTALLED/.test(detail) || /changedGeneration=true/.test(detail);
    for (let k = 0; k < acts.length; k += 1) {
      const slice = seg.slice(k === 0 ? 0 : acts[k], k + 1 < acts.length ? acts[k + 1] : seg.length);
      const firstInProcess = k === 0;
      const firstAct = seg[acts[0]];
      const serviceStarted = seg.slice(0, acts[0]).some((m) => m.event === 'service.onCreate');
      let kind = 'warm';
      if (firstInProcess) {
        if (serviceStarted) kind = 'service';
        else if (firstAct.ms <= COLD_MAX_FIRST_ACTIVITY_MS) kind = 'cold';
      }
      launches.push({
        kind,
        firstInProcess,
        time: seg[acts[k]].time,
        startWallMs: firstInProcess ? processStartWallMs : seg[acts[k]].wallMs,
        processStartWallMs,
        install: firstInProcess && processInstall,
        gen: /(?:^| )gen=(\S+)/.exec(detail)?.[1] ?? null,
        prepareOutcome: /(?:^| )outcome=(\S+)/.exec(detail)?.[1] ?? null,
        complete: slice.some((m) => m.event === 'ui.ready'),
        marks: slice,
      });
    }
  }
  return launches;
}

/** 基线：最后一条干净冷启（非安装且跑完）；退而求其次只放宽安装/完整性，不拿服务重启或热启充数。 */
export function pickBaseline(launches) {
  const cold = launches.filter((l) => l.kind === 'cold');
  const tiers = [
    cold.filter((l) => !l.install && l.complete),
    cold.filter((l) => !l.install),
    cold,
  ];
  for (const tier of tiers) {
    if (tier.length) return tier[tier.length - 1];
  }
  return null;
}

function first(marks, event, filter) {
  return marks.find((m) => m.event === event && (!filter || filter(m)));
}

function last(marks, event, filter) {
  const hit = marks.filter((m) => m.event === event && (!filter || filter(m)));
  return hit.length ? hit[hit.length - 1] : undefined;
}

export function summarize(marks, shellEvents = [], processStartWallMs) {
  const at = (event, filter) => first(marks, event, filter)?.ms;
  const skeleton = at('skeleton.firstDraw') ?? at('skeleton.shown') ?? at('activity.onCreate');
  const prepareStart = at('prepare.start');
  const prepareDone = at('prepare.done');
  const engineSpawn = at('engine.spawned');
  const announce = at('engine.announce');
  const ready = at('engine.ready');
  const pageStart = at('page.started');
  const firstContent = at('page.firstContent');
  const pageFinish = at('page.finished');
  const mounted = at('ui.mounted');
  const uiReady = at('ui.ready');
  const fallbackLoad = at('fallback.load');
  const fallbackFinish = at('fallback.finished');
  const prepDetail = first(marks, 'prepare.done')?.detail ?? '';
  const seedLoad = first(marks, 'h12.page.load');
  const authOk = first(marks, 'h12.auth', (m) => /AUTH_OK/.test(m.detail));
  const startWall = processStartWallMs
    ?? (marks[0] && Number.isFinite(marks[0].wallMs) ? marks[0].wallMs - marks[0].ms : null);
  const shell = shellEvents ?? [];
  const rel = (ev) => (ev && startWall !== null && Number.isFinite(ev.wallMs) ? ev.wallMs - startWall : null);
  const shellSpawnEv = shell.find((e) => e.kind === 'SUPERVISOR' && /^spawned engine\b/.test(e.detail));
  const portAnsweredEv = shell.find((e) => e.kind === 'STATE' && /^WAITING_TOKEN\b/.test(e.detail));
  const shellTokenEv = shell.find((e) => e.kind === 'SUPERVISOR' && /^engine announced token\b/.test(e.detail));
  const shellReadyEv = shell.find((e) => e.kind === 'SUPERVISOR' && /^READY\b/.test(e.detail));
  const shellSpawnMs = rel(shellSpawnEv);
  const portAnsweredMs = rel(portAnsweredEv);
  const shellTokenMs = rel(shellTokenEv);
  const shellReadyMs = rel(shellReadyEv);
  const spawnBase = engineSpawn ?? shellSpawnMs;
  let processToChatUsableMs = null;
  if (uiReady !== undefined && ready !== undefined) {
    processToChatUsableMs = Math.max(uiReady, ready);
    if (seedLoad !== undefined) processToChatUsableMs = authOk ? Math.max(processToChatUsableMs, authOk.ms) : null;
  }

  return {
    processStartMs: 0,
    l1ShellLoadMs: skeleton,
    coldToFirstScreenMs: skeleton,
    l0PayloadUnpackMs: prepareStart !== undefined && prepareDone !== undefined ? prepareDone - prepareStart : null,
    prepareChangedGeneration: /changedGeneration=true/.test(prepDetail),
    prepareProfileMigrated: /profileMigrated=true/.test(prepDetail),
    prepareOutcome: /(?:^| )outcome=(\S+)/.exec(prepDetail)?.[1] ?? null,
    engineSpawnMs: engineSpawn ?? null,
    spawnToAnnounceMs: engineSpawn !== undefined && announce !== undefined ? announce - engineSpawn : null,
    announceToReadyMs: announce !== undefined && ready !== undefined ? ready - announce : null,
    shellSpawnMs,
    portAnsweredMs,
    shellTokenMs,
    shellReadyMs,
    spawnToPortAnsweredMs: spawnBase !== null && spawnBase !== undefined && portAnsweredMs !== null
      ? portAnsweredMs - spawnBase : null,
    portAnsweredToTokenMs: portAnsweredMs !== null && shellTokenMs !== null ? shellTokenMs - portAnsweredMs : null,
    tokenToShellReadyMs: shellTokenMs !== null && shellReadyMs !== null ? shellReadyMs - shellTokenMs : null,
    shellSpawnToShellReadyMs: spawnBase !== null && spawnBase !== undefined && shellReadyMs !== null
      ? shellReadyMs - spawnBase : null,
    engineReadyMinusShellReadyMs: ready !== undefined && shellReadyMs !== null ? ready - shellReadyMs : null,
    firstScreenToEngineReadyMs: skeleton !== undefined && ready !== undefined ? ready - skeleton : null,
    processToEngineReadyMs: ready ?? null,
    engineReadyToFirstContentMs: ready !== undefined && firstContent !== undefined ? firstContent - ready : null,
    h12SeedMode: seedLoad !== undefined,
    processToFirstContentMs: firstContent ?? null,
    firstContentToEngineReadyMs: firstContent !== undefined && ready !== undefined ? ready - firstContent : null,
    chatReadyLeadMs: ready !== undefined && uiReady !== undefined ? ready - uiReady : null,
    h12AuthOk: authOk !== undefined,
    processToH12AuthOkMs: authOk ? authOk.ms : null,
    engineReadyToH12AuthOkMs: ready !== undefined && authOk ? authOk.ms - ready : null,
    firstContentToChatReadyMs: firstContent !== undefined && uiReady !== undefined ? uiReady - firstContent : null,
    processToChatReadyMs: uiReady ?? null,
    processToChatUsableMs,
    pageLoadMs: pageStart !== undefined && pageFinish !== undefined ? pageFinish - pageStart : null,
    pageFinishToUiMountedMs: pageFinish !== undefined && mounted !== undefined ? mounted - pageFinish : null,
    pageFinishToChatReadyMs: pageFinish !== undefined && uiReady !== undefined ? uiReady - pageFinish : null,
    firstScreenToChatReadyMs: skeleton !== undefined && uiReady !== undefined ? uiReady - skeleton : null,
    fallbackLoadMs: fallbackLoad !== undefined && fallbackFinish !== undefined ? fallbackFinish - fallbackLoad : null,
    engineReady: ready !== undefined,
    chatProbeSeen: uiReady !== undefined,
  };
}

function printReport(summary, marks, launch) {
  if (launch) {
    console.log(`run: ${launch.time} kind=${launch.kind} install=${launch.install} gen=${launch.gen ?? '—'} prepare=${launch.prepareOutcome ?? '—'}`);
  }
  const h12Rows = summary.h12SeedMode ? [
    ['H12 ① 进程创建→种子页首帧（page.firstContent）', summary.processToFirstContentMs],
    ['H12 ② 种子页首帧→可输入（ui.ready）', summary.firstContentToChatReadyMs],
    ['H12 ③ 进程创建→引擎就绪（engine.ready）', summary.processToEngineReadyMs],
    ['H12 ④ 引擎就绪→登录放行（h12.auth OK）', summary.engineReadyToH12AuthOkMs],
    ['H12 可输入相对引擎就绪（正=更早）', summary.chatReadyLeadMs],
    ['H12 合计 进程创建→可输入（ui.ready）', summary.processToChatReadyMs],
    ['H12 完整聊天可用（ui.ready 且引擎就绪且登录放行）', summary.processToChatUsableMs],
  ] : [
    ['H12 ① 进程创建→引擎就绪（engine.ready）', summary.processToEngineReadyMs],
    ['H12 ② 引擎就绪→WebView 首帧（page.firstContent）', summary.engineReadyToFirstContentMs],
    ['H12 ③ WebView 首帧→可输入（ui.ready）', summary.firstContentToChatReadyMs],
    ['H12 合计 进程创建→可输入（ui.ready）', summary.processToChatReadyMs],
    ['完整聊天可用（ui.ready 且引擎就绪）', summary.processToChatUsableMs],
  ];
  const rows = [
    ['L1 壳加载（进程创建→骨架首帧）', summary.l1ShellLoadMs],
    ['冷启到首屏（进程创建→骨架首帧）', summary.coldToFirstScreenMs],
    ['L0 payload 解包（prepare.start→done）', summary.l0PayloadUnpackMs],
    ['引擎 spawn', summary.engineSpawnMs],
    ['端口应答（shell WAITING_TOKEN）', summary.portAnsweredMs],
    ['spawn→端口应答（shell）', summary.spawnToPortAnsweredMs],
    ['端口应答→token（shell announce）', summary.portAnsweredToTokenMs],
    ['token→壳 READY（shell）', summary.tokenToShellReadyMs],
    ['spawn→壳 READY（shell）', summary.shellSpawnToShellReadyMs],
    ['shell READY 与 boot engine.ready 差', summary.engineReadyMinusShellReadyMs],
    ['spawn→token 公告（boot）', summary.spawnToAnnounceMs],
    ['公告→engine.ready（boot）', summary.announceToReadyMs],
    ['首屏→engine.ready', summary.firstScreenToEngineReadyMs],
    ...h12Rows,
    ['页面加载（start→finish）', summary.pageLoadMs],
    ['页面 finish→前端挂载', summary.pageFinishToUiMountedMs],
    ['页面 finish→聊天可输入', summary.pageFinishToChatReadyMs],
    ['首屏→聊天可输入', summary.firstScreenToChatReadyMs],
    ['兜底页加载（load→finish）', summary.fallbackLoadMs],
  ];
  console.log('event timeline:');
  for (const m of marks) {
    console.log(`  +${String(m.ms).padStart(6)}ms  ${m.event.padEnd(20)} ${m.detail}`);
  }
  console.log('\nsummary (ms):');
  for (const [label, value] of rows) {
    console.log(`  ${label}: ${value === null || value === undefined ? '—' : value}`);
  }
  console.log(`  prepare.outcome=${summary.prepareOutcome ?? '—'} changedGeneration=${summary.prepareChangedGeneration} profileMigrated=${summary.prepareProfileMigrated} engineReady=${summary.engineReady} chatProbeSeen=${summary.chatProbeSeen} h12SeedMode=${summary.h12SeedMode}`);
  console.log('\n口径：+Nms 以进程创建为零点；冷启靠「本进程首个 activity.onCreate 且之前没有 service.onCreate」，'
    + 'Activity 重建/进程早已存在是热启，服务先起是服务重启，都不参与基线；'
    + '聊天可输入是 DOM 探针近似值，没有 ui.ready 时看 pageFinish→ui.mounted 与日志；'
    + 'H12 种子页模式下 ui.ready 只是本地种子页可输入（可早于引擎），引擎就绪、登录放行和「完整聊天可用」另看，'
    + '端口应答/token/READY 来自 shell.log 的 STATE/SUPERVISOR 行。');
}

function printRuns(launches) {
  console.log('启动列表（按时间）:');
  const ms = (v) => (v === null || v === undefined ? '—' : `${v}ms`);
  for (let i = 0; i < launches.length; i += 1) {
    const l = launches[i];
    const s = l.kind === 'cold'
      ? summarize(l.marks, l.shellEvents, l.processStartWallMs)
      : null;
    console.log(`  #${i + 1}  ${l.time}  ${KIND_LABEL[l.kind] ?? l.kind}  安装=${l.install ? '是' : '否'}  `
      + `完整=${l.complete ? '是' : '否'}  gen=${l.gen ?? '—'}  `
      + `首屏=${ms(s?.coldToFirstScreenMs)}  引擎=${ms(s?.processToEngineReadyMs)}  可输入=${ms(s?.processToChatReadyMs)}`);
  }
  const base = pickBaseline(launches);
  console.log(`\n默认基线选：${base ? base.time : '—（没有 Activity 冷启样本，用 --run <N> 指定或先采一次真冷启）'}；用 --run <N> 指定。`);
}

function selftest() {
  const sample = [
    '2026-12-16 12:00:00.000 +120ms service.onCreate ',
    '2026-12-16 12:00:00.010 +150ms activity.onCreate ',
    '2026-12-16 12:00:00.020 +180ms skeleton.shown ',
    '2026-12-16 12:00:00.050 +210ms skeleton.firstDraw ',
    '2026-12-16 12:00:00.060 +240ms prepare.start ',
    '2026-12-16 12:00:00.500 +680ms prepare.done outcome=INSTALLED changedGeneration=true profileMigrated=false gen=g1 ',
    '2026-12-16 12:00:00.510 +700ms engine.spawned port=3080 ',
    '2026-12-16 12:00:03.510 +3700ms engine.announce port=3080 ',
    '2026-12-16 12:00:03.550 +3750ms engine.ready port=3080 ',
    '2026-12-16 12:00:03.600 +3800ms webview.created ',
    '2026-12-16 12:00:03.610 +3830ms page.started engine ',
    '2026-12-16 12:00:03.630 +4220ms page.firstContent engine ',
    '2026-12-16 12:00:04.100 +4300ms page.finished trusted ms=470 ',
    '2026-12-16 12:00:05.300 +5510ms ui.mounted DSH_UI_MOUNTED ',
    '2026-12-16 12:00:06.000 +6220ms ui.ready DSH_UI_READY ',
    // 上一进程残段，应被 lastRun 丢弃
    '2026-12-16 11:59:00.000 +9000ms activity.onCreate ',
  ];
  const marks = lastRun(parseTrace(sample.join('\n')));
  assert.equal(marks[0].event, 'service.onCreate');
  const s = summarize(marks);
  assert.equal(s.l1ShellLoadMs, 210);
  assert.equal(s.coldToFirstScreenMs, 210);
  assert.equal(s.l0PayloadUnpackMs, 440);
  assert.equal(s.spawnToAnnounceMs, 3000);
  assert.equal(s.announceToReadyMs, 50);
  assert.equal(s.firstScreenToEngineReadyMs, 3540);
  assert.equal(s.pageLoadMs, 470);
  assert.equal(s.pageFinishToUiMountedMs, 1210);
  assert.equal(s.pageFinishToChatReadyMs, 1920);
  assert.equal(s.firstScreenToChatReadyMs, 6010);
  assert.equal(s.prepareChangedGeneration, true);
  assert.equal(s.chatProbeSeen, true);
  assert.equal(s.engineReady, true);
  assert.equal(s.processToEngineReadyMs, 3750);
  assert.equal(s.engineReadyToFirstContentMs, 470);
  assert.equal(s.firstContentToChatReadyMs, 2000);
  assert.equal(s.processToChatReadyMs, 6220);
  assert.equal(s.processToChatUsableMs, 6220);
  assert.equal(s.prepareOutcome, 'INSTALLED');

  // 安装跑 + 干净冷启 + 同进程 Activity 重建（热启）+ 服务先起（服务重启）
  const multi = [
    '2026-12-16 11:00:00.000 +50ms activity.onCreate ',
    '2026-12-16 11:00:00.100 +150ms skeleton.firstDraw ',
    '2026-12-16 11:00:10.000 +10050ms prepare.done outcome=INSTALLED changedGeneration=true gen=g-install ',
    '2026-12-16 11:00:30.000 +30050ms ui.ready DSH_UI_READY ',
    '2026-12-16 12:00:00.000 +100ms activity.onCreate ',
    '2026-12-16 12:00:00.200 +300ms skeleton.firstDraw ',
    '2026-12-16 12:00:02.000 +2100ms prepare.done outcome=SKIPPED changedGeneration=false gen=g2 ',
    '2026-12-16 12:00:05.000 +5100ms engine.ready port=3080 ',
    '2026-12-16 12:00:05.100 +5200ms page.firstContent engine ',
    '2026-12-16 12:00:06.000 +6100ms ui.ready DSH_UI_READY ',
    '2026-12-16 12:30:00.000 +180000ms activity.onCreate ',
    '2026-12-16 12:30:00.200 +180200ms skeleton.firstDraw ',
    // 进程先被服务拉起，5 秒后才第一次建 Activity：是服务重启，不是冷启
    '2026-12-16 13:00:00.000 +50ms service.onCreate ',
    '2026-12-16 13:00:05.000 +5050ms activity.onCreate ',
  ];
  const ls = listLaunches(parseTrace(multi.join('\n')));
  assert.equal(ls.length, 4);
  assert.deepEqual(ls.map((l) => l.kind), ['cold', 'cold', 'warm', 'service']);
  assert.equal(ls[0].install, true);
  assert.equal(ls[1].install, false);
  assert.equal(ls[1].gen, 'g2');
  assert.equal(ls[2].complete, false);
  assert.equal(ls[3].install, false);
  const pick = pickBaseline(ls);
  assert.equal(pick.time, '2026-12-16 12:00:00.000');
  // 没有 Activity 冷启时宁可返回空，也不能拿服务重启或热启冒充基线
  assert.equal(pickBaseline([ls[2]]), null);
  assert.equal(pickBaseline([ls[3]]), null);
  const s2 = summarize(pick.marks);
  assert.equal(s2.coldToFirstScreenMs, 300);
  assert.equal(s2.processToEngineReadyMs, 5100);
  assert.equal(s2.engineReadyToFirstContentMs, 100);
  assert.equal(s2.firstContentToChatReadyMs, 900);
  assert.equal(s2.processToChatReadyMs, 6100);

  // 新进程在上一个进程 offset 还很小（<1s）时就起来：任何 offset 回退都要切段
  const restartClose = [
    '2026-12-16 18:52:39.188 +36ms activity.onCreate ',
    '2026-12-16 18:52:39.359 +207ms skeleton.firstDraw ',
    '2026-12-16 18:52:42.404 +15ms service.onCreate ',
    '2026-12-16 18:52:42.523 +133ms prepare.start ',
    '2026-12-16 18:52:42.987 +597ms activity.onCreate ',
    '2026-12-16 18:52:43.058 +668ms skeleton.firstDraw ',
  ];
  const restarts = listLaunches(parseTrace(restartClose.join('\n')));
  assert.equal(restarts.length, 2);
  assert.deepEqual(restarts.map((l) => l.kind), ['cold', 'service']);
  assert.equal(restarts[1].marks[0].event, 'service.onCreate');

  // 进程早就在（没有服务打点），首个 Activity 距进程创建 >5s：不算冷启
  const stale = listLaunches(parseTrace([
    '2026-12-18 08:18:40.425 +114859ms activity.onCreate ',
    '2026-12-18 08:18:40.470 +114910ms skeleton.firstDraw ',
  ].join('\n')));
  assert.equal(stale[0].kind, 'warm');

  // H12 种子页：页面与可输入先于引擎就绪，登录放行在引擎就绪之后
  const seedTrace = [
    '2026-12-19 02:00:00.000 +100ms activity.onCreate ',
    '2026-12-19 02:00:00.100 +200ms skeleton.firstDraw ',
    '2026-12-19 02:00:00.300 +400ms h12.page.load port=3080 seed=0.3.0-rc.2/7196f87 ',
    '2026-12-19 02:00:00.350 +450ms page.started engine ',
    '2026-12-19 02:00:00.700 +800ms page.firstContent engine ',
    '2026-12-19 02:00:00.900 +1000ms page.finished trusted ms=250 ',
    '2026-12-19 02:00:01.300 +1400ms ui.mounted DSH_UI_MOUNTED ',
    '2026-12-19 02:00:01.800 +1900ms ui.ready DSH_UI_READY ',
    '2026-12-19 02:00:04.000 +4100ms engine.spawned port=3080 ',
    '2026-12-19 02:00:08.000 +8100ms engine.ready port=3080 ',
    '2026-12-19 02:00:08.100 +8200ms h12.auth.inject port=3080 ',
    '2026-12-19 02:00:08.400 +8500ms h12.auth H12_SHELL_AUTH_OK ',
  ].join('\n');
  const s3 = summarize(lastRun(parseTrace(seedTrace)));
  assert.equal(s3.h12SeedMode, true);
  assert.equal(s3.processToFirstContentMs, 800);
  assert.equal(s3.firstContentToEngineReadyMs, 7300);
  assert.equal(s3.chatReadyLeadMs, 6200);
  assert.equal(s3.processToEngineReadyMs, 8100);
  assert.equal(s3.h12AuthOk, true);
  assert.equal(s3.processToH12AuthOkMs, 8500);
  assert.equal(s3.engineReadyToH12AuthOkMs, 400);
  assert.equal(s3.processToChatReadyMs, 1900);
  assert.equal(s3.processToChatUsableMs, 8500);
  assert.equal(s3.engineReadyToFirstContentMs, -7300);

  // shell.log 的 STATE/SUPERVISOR 行：端口应答、token、READY 对齐到进程创建
  const shellTrace = [
    '2026-12-21 12:00:00.050 +50ms activity.onCreate ',
    '2026-12-21 12:00:00.250 +200ms skeleton.firstDraw ',
    '2026-12-21 12:00:00.270 +220ms prepare.start ',
    '2026-12-21 12:00:00.450 +400ms prepare.done outcome=SKIPPED changedGeneration=false profileMigrated=false gen=g3 ',
    '2026-12-21 12:00:00.550 +500ms engine.spawned port=3080 ',
    '2026-12-21 12:00:06.550 +6500ms engine.announce port=3080 ',
    '2026-12-21 12:00:07.050 +7000ms engine.ready port=3080 ',
    '2026-12-21 12:00:08.500 +8500ms ui.ready DSH_UI_READY ',
    '2026-12-21 12:00:20.050 +50ms activity.onCreate ',
    '2026-12-21 12:00:20.200 +200ms skeleton.firstDraw ',
  ];
  const shellLines = [
    '12-21 12:00:00.070 STATE PREPARING core-service-create',
    '12-21 12:00:00.551 SUPERVISOR spawned engine port=3080 reason=core-service-create',
    '12-21 12:00:00.553 STATE WAITING_HTTP 等待端口 3080 应答',
    '12-21 12:00:05.000 STATE WAITING_TOKEN 端口已应答，等待引擎打印 token 公告',
    '12-21 12:00:05.600 SUPERVISOR engine announced token url-port=3080',
    '12-21 12:00:06.700 SUPERVISOR READY port=3080',
    '12-21 12:00:08.000 PAGE finished trusted url-port=3080 ms=490',
    '12-21 12:00:20.000 STATE WAITING_TOKEN 下一进程',
  ];
  const shellLaunches = attachShellEvents(listLaunches(parseTrace(shellTrace.join('\n'))), parseShellLog(shellLines.join('\n')));
  assert.equal(shellLaunches.length, 2);
  assert.equal(shellLaunches[0].kind, 'cold');
  assert.equal(shellLaunches[0].shellEvents.length, 7);
  assert.equal(shellLaunches[1].shellEvents.length, 1);
  const sShell = summarize(shellLaunches[0].marks, shellLaunches[0].shellEvents, shellLaunches[0].processStartWallMs);
  assert.equal(sShell.shellSpawnMs, 551);
  assert.equal(sShell.portAnsweredMs, 5000);
  assert.equal(sShell.shellTokenMs, 5600);
  assert.equal(sShell.shellReadyMs, 6700);
  assert.equal(sShell.spawnToPortAnsweredMs, 4500);
  assert.equal(sShell.portAnsweredToTokenMs, 600);
  assert.equal(sShell.tokenToShellReadyMs, 1100);
  assert.equal(sShell.shellSpawnToShellReadyMs, 6200);
  assert.equal(sShell.engineReadyMinusShellReadyMs, 300);
  assert.equal(sShell.processToChatUsableMs, 8500);
  console.log('coldstart-report selftest OK (64 assertions)');
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    // Android 上 /sdcard 是 /storage/emulated/0 的软链，直接拼 file:// 比较会让入口永远不执行且静默退出 0。
    return fs.realpathSync(fileURLToPath(import.meta.url)) === fs.realpathSync(process.argv[1]);
  } catch {
    return false;
  }
}

const isMain = isMainModule();
if (isMain) {
  const args = process.argv.slice(2);
  if (args.includes('--selftest')) {
    selftest();
  } else {
    const idx = args.indexOf('--file');
    const file = idx >= 0 ? args[idx + 1] : DEFAULT_TRACE;
    if (!file || !fs.existsSync(file)) {
      console.error(`boot-trace not found: ${file}\n先装 shell-v2 版本跑一次冷启，再执行本脚本。`);
      process.exit(2);
    }
    const launches = listLaunches(parseTrace(fs.readFileSync(file, 'utf8')));
    const shellIdx = args.indexOf('--shell');
    const shellFile = shellIdx >= 0 ? args[shellIdx + 1] : path.join(path.dirname(file), 'shell.log');
    if (shellFile && fs.existsSync(shellFile)) {
      try {
        attachShellEvents(launches, parseShellLog(fs.readFileSync(shellFile, 'utf8')));
      } catch (err) {
        console.error(`⚠ 读 shell.log 失败（只用 boot-trace）：${err.message}`);
      }
    } else if (shellIdx >= 0) {
      console.error(`⚠ shell.log 不存在：${shellFile}（只用 boot-trace）`);
    }
    if (args.includes('--runs')) {
      printRuns(launches);
    } else {
      let launch = null;
      const pick = args.indexOf('--run');
      if (pick >= 0) {
        const n = Number(args[pick + 1]);
        launch = Number.isInteger(n) ? launches[n - 1] : null;
        if (!launch) {
          console.error(`--run 要 1..${launches.length} 的序号`);
          process.exit(2);
        }
      } else {
        launch = pickBaseline(launches);
      }
      if (!launch) {
        console.error(launches.length
          ? '没有可当基线的 Activity 冷启（服务重启/热启不能冒充冷启）；用 --runs 查看并用 --run <N> 指定，或先让用户点图标采一次真冷启。'
          : 'boot-trace 里没有 activity.onCreate，无法汇总。');
        process.exit(2);
      }
      const latest = launches[launches.length - 1];
      if (launch.kind === 'service') console.error('⚠ 这次是服务重启（进程先被 CoreService/服务拉起），不是纯 Activity 冷启，不能当冷启基线');
      if (launch.kind === 'warm') console.error('⚠ 这次是热启（Activity 重建或进程早已存在），不能当冷启基线');
      if (launch.install) console.error('⚠ 这次是安装后首启（含解包/换代），不能当冷启基线');
      if (latest && latest !== launch) {
        console.error(`注：最新一次启动是 ${latest.time}（${KIND_LABEL[latest.kind] ?? latest.kind}${latest.install ? '，安装后首启' : ''}），不是所选这次`);
      }
      if (latest && launch.gen && latest.gen && launch.gen !== latest.gen) {
        console.error(`⚠ 所选基线属于 ${launch.gen}，最新运行属于 ${latest.gen}：当前版本还没有干净冷启`);
      }
      const summary = summarize(launch.marks, launch.shellEvents, launch.processStartWallMs);
      if (args.includes('--json')) {
        console.log(JSON.stringify({
          ...summary,
          run: {
            time: launch.time,
            kind: launch.kind,
            install: launch.install,
            gen: launch.gen,
            prepareOutcome: launch.prepareOutcome,
          },
        }, null, 2));
      } else {
        printReport(summary, launch.marks, launch);
      }
    }
  }
}

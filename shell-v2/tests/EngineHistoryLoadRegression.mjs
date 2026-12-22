/**
 * t083 历史会话加载回归（隔离实例，Node 侧）：
 * 在独立 DSH_HOME + 独立高端口起一个真实 0.3.0-rc.2 引擎，把一份历史会话（默认
 * session-0a668834…，即 t049 空转故障的样本）放进隔离 home，用 HTTP RPC
 * `/api/session/list|state|events|page` 触发冷加载，再按 /proc/<pid>/stat 采样 CPU、
 * 线程数与无 token HTTP 探活。
 *
 * 为什么隔离：历史故障现场是「打开会话后引擎满核 / HTTP 000 / 看门狗循环」，绝不能拿
 * 在役引擎和主屏去复现；隔离 home 不带凭据，全程不发对话请求（0 模型调用）。
 * 为什么用 HTTP RPC 而不是 WebView/Remote 流：0.3.0 的 session/list、session/state、
 * session/events、session/page 是 direct RPC，POST /api/<method> 即可冷安全地读历史；
 * 这覆盖了会话文件解压、事件读取与投影重建，但不包含 UI 订阅流与图片渲染。
 *
 * 跑法：
 *   <node> shell-v2/tests/EngineHistoryLoadRegression.mjs
 *   <node> ... --session <id> --port 33180 --window 30000 --iso <dir>
 * 退出码：0 通过；1 断言失败；2 起不来/前置不满足。
 */
import { spawn } from 'node:child_process';
import {
  cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, openSync,
} from 'node:fs';
import { request as httpRequest } from 'node:http';
import path from 'node:path';

const FILES = process.env.DSH_FILES_DIR || '/data/user/0/com.deepseek.harness/files';
const DEFAULT_SESSION = 'session-0a668834-abee-4f5d-a7e9-7393e39e262b';
const CLK_TCK = 100;

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) { out[key] = true; continue; }
    out[key] = next;
    i++;
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const SESSION_ID = typeof args.session === 'string' ? args.session : DEFAULT_SESSION;
const PORT = Number(args.port || 33180);
const ISO = typeof args.iso === 'string' ? args.iso : path.join(FILES, 'tmp', 't083-history-iso');
const WINDOW_MS = Number(args.window || 30000);
const IDLE_MS = Number(args.idle || 4000);
const KEEP = process.env.KEEP === '1';

let checks = 0;
let failures = 0;
function check(name, ok, extra) {
  checks++;
  if (ok) console.log('ok   ' + name + (extra ? ' (' + extra + ')' : ''));
  else { failures++; console.log('FAIL ' + name + (extra ? ' (' + extra + ')' : '')); }
}
function eq(name, actual, expected) {
  check(name + ' (got=' + actual + ', want=' + expected + ')', actual === expected);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function assertSafeIsoDir(dir) {
  const resolved = path.resolve(dir);
  const tmpRoot = path.resolve(FILES, 'tmp');
  const base = path.basename(resolved);
  if (!resolved.startsWith(tmpRoot + path.sep) || !base.startsWith('t083-history')) {
    throw new Error('refuse to use unsafe iso dir: ' + resolved);
  }
  return resolved;
}

function removeDir(dir) {
  const resolved = assertSafeIsoDir(dir);
  rmSync(resolved, { recursive: true, force: true });
}

/** 会话目录键：把工作目录绝对路径压成引擎的 workspace 目录名。 */
function workspaceDirName(absPath) {
  return '--' + absPath.replace(/^\/+/, '').replace(/\//g, '-') + '--';
}

function findSessionDir(homeDir, sessionId) {
  const sessionsRoot = path.join(homeDir, 'sessions');
  if (!existsSync(sessionsRoot)) return null;
  for (const ws of readdirSync(sessionsRoot)) {
    const candidate = path.join(sessionsRoot, ws, sessionId);
    if (existsSync(candidate)) return { ws, dir: candidate };
  }
  return null;
}

function requestJson(port, method, rpcMethod, cookie, argsObj, timeoutMs = 60000) {
  return rawHttp(port, 'POST', '/api/' + rpcMethod, {
    timeoutMs,
    headers: {
      'content-type': 'application/json',
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify({
      type: 'client-request',
      rpcId: 't083-' + rpcMethod.replace(/\//g, '-'),
      method: rpcMethod,
      payload: { args: argsObj },
    }),
  }).then((res) => {
    if (res.status !== 200) throw new Error(rpcMethod + ' HTTP ' + res.status);
    const parsed = JSON.parse(res.body.toString('utf8'));
    if (!parsed.result || parsed.result.ok !== true) {
      throw new Error(rpcMethod + ' failed: ' + JSON.stringify(parsed.result && parsed.result.error));
    }
    return parsed.result.value;
  });
}

function rawHttp(port, method, pathName, opts = {}) {
  return new Promise((resolve, reject) => {
    const req = httpRequest({
      host: '127.0.0.1', port, method, path: pathName,
      headers: opts.headers || {},
      timeout: opts.timeoutMs || 10000,
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body: Buffer.concat(chunks),
      }));
    });
    req.on('timeout', () => { req.destroy(new Error('timeout')); });
    req.on('error', reject);
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

function readProcStat(pid) {
  try {
    const text = readFileSync('/proc/' + pid + '/stat', 'utf8');
    const close = text.lastIndexOf(')');
    if (close < 0) return null;
    const f = text.slice(close + 2).trim().split(/\s+/);
    if (f.length < 22) return null;
    return {
      utime: Number(f[11]),
      stime: Number(f[12]),
      threads: Number(f[17]),
      rssPages: Number(f[21]),
    };
  } catch {
    return null;
  }
}

/** 隔离引擎会按 seed 的 skill 拉起 life 守护；它读固定 3181，必须按隔离 DSH_HOME 识别并清掉。 */
function reapIsoDaemons(isoHome, keepPid) {
  const killed = [];
  let entries;
  try { entries = readdirSync('/proc'); } catch { return killed; }
  for (const name of entries) {
    if (!/^\d+$/.test(name)) continue;
    const pid = Number(name);
    if (pid === process.pid || pid === process.ppid || pid === keepPid) continue;
    let cmdline;
    try { cmdline = readFileSync('/proc/' + name + '/cmdline', 'utf8'); } catch { continue; }
    if (!cmdline.includes(isoHome)) continue;
    try { process.kill(pid, 'SIGTERM'); killed.push(pid); } catch {}
  }
  if (killed.length > 0) {
    setTimeout(() => {
      for (const pid of killed) {
        try { process.kill(pid, 'SIGKILL'); } catch {}
      }
    }, 500);
  }
  return killed;
}

function tailLog(file, maxLines = 40) {
  try {
    const lines = readFileSync(file, 'utf8').split('\n');
    return lines.slice(Math.max(0, lines.length - maxLines)).join('\n');
  } catch { return ''; }
}

async function main() {
  const iso = assertSafeIsoDir(ISO);
  const currentPointer = readJson(path.join(FILES, 'payload', 'current'));
  const gen = currentPointer.generation;
  const genDir = path.join(FILES, 'payload', 'gen', gen);
  const nodeBin = path.join(genDir, 'runtime', 'bin', 'node');
  const binJs = path.join(genDir, 'dshroot', 'lib', 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js');
  const seedHome = path.join(genDir, 'dshhome');
  const liveHome = path.join(FILES, 'payload', 'dshhome');
  for (const [label, p] of [['node', nodeBin], ['bin.js', binJs], ['seed home', seedHome], ['live home', liveHome]]) {
    if (!existsSync(p)) throw new Error('missing ' + label + ': ' + p);
  }

  // 历史会话样本来自在役 home；只复制这一份会话目录（含锁文件，顺带覆盖陈旧锁可读性）。
  const history = findSessionDir(liveHome, SESSION_ID);
  if (!history) throw new Error('history session not found in ' + liveHome + ': ' + SESSION_ID);
  console.log('source session: ' + history.dir);
  const historySize = statSync(path.join(history.dir)).isDirectory()
    ? readdirSync(history.dir).reduce((n, f) => { try { return n + statSync(path.join(history.dir, f)).size; } catch { return n; } }, 0)
    : 0;
  console.log('history session bytes: ' + historySize);

  removeDir(iso);
  const isoHome = path.join(iso, 'home');
  cpSync(seedHome, isoHome, { recursive: true, dereference: false });
  const isoSessionDir = path.join(isoHome, 'sessions', history.ws, SESSION_ID);
  mkdirSync(path.dirname(isoSessionDir), { recursive: true });
  cpSync(history.dir, isoSessionDir, { recursive: true, dereference: false });
  mkdirSync(path.join(iso, 'tmp'), { recursive: true });
  mkdirSync(path.join(iso, 'cache'), { recursive: true });
  const engineLog = path.join(iso, 'engine.log');

  const env = {
    ...process.env,
    HOME: isoHome,
    PATH: [
      path.join(FILES, 'bin'),
      path.join(FILES, '.local', 'bin'),
      path.join(genDir, 'bin'),
      path.join(genDir, 'runtime', 'bin'),
      path.join(FILES, '.npm-global', 'bin'),
      '/system/bin', '/system/xbin',
    ].join(':'),
    LD_LIBRARY_PATH: path.join(genDir, 'runtime', 'lib'),
    DSH_HOME: isoHome,
    DSH_PAYLOAD_GEN: gen,
    DSH_SHELL_VERSION: '2.1.55+424',
    TMPDIR: path.join(iso, 'tmp'),
    TERM: 'xterm',
    SHELL: '/system/bin/sh',
    GIT_TERMINAL_PROMPT: '0',
    GIT_PAGER: 'cat',
    NODE_COMPILE_CACHE: path.join(iso, 'cache'),
    SHIZUKU_APP_ID: 'com.deepseek.harness',
    SHIZUKU_AVAILABLE: '0',
    ROOT_AVAILABLE: '0',
    APP_LOCAL_TOKEN: 'fake-isolated-token-0000000000000000',
    APP_ENGINE_PORT: String(PORT),
    APP_BRIDGE_PORT: String(PORT + 1),
    DSH_OPEN_BRIDGE_PORT: String(PORT + 1),
    APP_NOTIFY_PORT: String(PORT + 1),
    APP_A11Y_PORT: String(PORT + 101),
    APP_VSCREEN_PORT: '18999',
    DSH_PYTHON: path.join(genDir, 'bin', 'python3'),
  };
  const opensslConf = path.join(genDir, 'runtime', 'etc', 'openssl.cnf');
  if (existsSync(opensslConf)) env.OPENSSL_CONF = opensslConf;

  const logFd = openSync(engineLog, 'a');
  const child = spawn(nodeBin, [
    '--expose-internals', binJs, 'web', '--host', '127.0.0.1', '--port', String(PORT), '--no-open',
  ], { cwd: FILES, env, stdio: ['ignore', logFd, logFd] });
  const pid = child.pid;
  console.log('iso engine pid=' + pid + ' port=' + PORT + ' gen=' + gen);

  let cookie = null;
  let token = null;
  try {
    const deadline = Date.now() + 45000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) throw new Error('engine exited early rc=' + child.exitCode);
      let log = '';
      try { log = readFileSync(engineLog, 'utf8'); } catch {}
      const m = log.match(/dsh web:\s*(https?:\/\/\S+)/g);
      if (m && m.length > 0) {
        const last = m[m.length - 1];
        const tm = last.match(/[?&]token=([A-Za-z0-9_-]+)/);
        if (tm) { token = tm[1]; break; }
      }
      await sleep(250);
    }
    if (!token) throw new Error('token not announced in 45s; log tail:\n' + tailLog(engineLog));

    // 起引擎后按 seed 自动拉起的 life 守护会轮询在役 3181；识别后立刻清掉。
    await sleep(1500);
    const reaped = reapIsoDaemons(isoHome, pid);
    if (reaped.length > 0) console.log('reaped iso daemons: ' + reaped.join(','));

    const login = await rawHttp(PORT, 'GET', '/?token=' + encodeURIComponent(token), { timeoutMs: 8000 });
    eq('login without cookie redirects 303', login.status, 303);
    const cookies = login.headers['set-cookie'] || [];
    cookie = cookies.map((c) => c.split(';')[0]).join('; ');
    check('login returned auth cookie', cookie.length > 0);

    {
      // 空闲基线：先采 IDLE_MS，避免把「刚启动 JIT/GC」算到历史加载头上。
      const idle = await sampleWindow(pid, PORT, IDLE_MS, cookie);
      reapIsoDaemons(isoHome, pid);
      const idleCore = idle.deltaTicks / CLK_TCK / (idle.elapsedMs / 1000);
      console.log('idle baseline: samples=' + JSON.stringify(idle.samples.map((s) => s.deltaTicks))
        + ' avgCore=' + idleCore.toFixed(3));

      const list = await requestJson(PORT, 'POST', 'session/list', cookie, { _request: {} });
      const items = (list && list.items) || [];
      const row = items.find((it) => it.sessionId === SESSION_ID);
      check('session/list contains history session', !!row, 'items=' + items.length);
      if (row) console.log('session row: cwd=' + row.cwd + ' updatedAt=' + row.updatedAt
        + ' formatStatus=' + row.formatStatus + ' agentAvailable=' + row.agentAvailable);

      const t0 = Date.now();
      const state = await requestJson(PORT, 'POST', 'session/state', cookie, { request: { sessionId: SESSION_ID } });
      const stateMs = Date.now() - t0;
      const statAfterState = readProcStat(pid);
      check('session/state cold load ok', !!state && typeof state.cursor === 'number', 'cursor=' + (state && state.cursor) + ' ms=' + stateMs);

      const evT0 = Date.now();
      const events = await requestJson(PORT, 'POST', 'session/events', cookie, {
        request: { address: { kind: 'session', sessionId: SESSION_ID }, maxMessages: 8 },
      });
      const eventsMs = Date.now() - evT0;
      check('session/events returns records', !!events && Array.isArray(events.records) && events.records.length > 0,
        'records=' + (events && events.records && events.records.length) + ' cursor=' + (events && events.cursor) + ' ms=' + eventsMs);

      const pageT0 = Date.now();
      const page = await requestJson(PORT, 'POST', 'session/page', cookie, {
        request: { address: { kind: 'session', sessionId: SESSION_ID }, maxMessages: 8 },
      });
      const pageMs = Date.now() - pageT0;
      check('session/page returns records', !!page && Array.isArray(page.records) && page.records.length > 0,
        'records=' + (page && page.records && page.records.length) + ' ms=' + pageMs);
      reapIsoDaemons(isoHome, pid);

      // 加载完成后按 2s 切片采样；同时每拍做无 token 探活（不得变 000）。
      const result = await sampleWindow(pid, PORT, WINDOW_MS, cookie);
      const avgCore = result.deltaTicks / CLK_TCK / (result.elapsedMs / 1000);
      const max10Ticks = maxWindow(result.samples, 5); // 5 拍 × 2s = 10s
      const max10Core = max10Ticks / CLK_TCK / 10;
      const settled = result.samples.slice(-3);
      const settledAvgCore = settled.reduce((n, s) => n + s.deltaTicks, 0) / CLK_TCK
        / (settled.length * result.sampleMs / 1000);
      console.log('post-load: samples=' + JSON.stringify(result.samples.map((s) => s.deltaTicks))
        + ' avgCore=' + avgCore.toFixed(3)
        + ' max10sCore=' + max10Core.toFixed(3)
        + ' settledAvgCore=' + settledAvgCore.toFixed(3)
        + ' threads=' + result.threads);
      console.log('http statuses: ' + JSON.stringify(result.httpStatuses));
      check('engine stayed alive through monitor', result.alive);
      check('HTTP never dropped (401/200/303)', result.httpFailures === 0,
        'failures=' + result.httpFailures + ' statuses=' + JSON.stringify([...new Set(result.httpStatuses)]));
      check('thread count bounded (no worker pile-up)', result.threads <= 24, 'threads=' + result.threads);
      check('post-load average CPU below 0.25 core', avgCore < 0.25, avgCore.toFixed(3));
      check('no 10s window above 0.75 core', max10Core < 0.75, max10Core.toFixed(3));
      check('settled tail below 0.25 core', settledAvgCore < 0.25, settledAvgCore.toFixed(3));
      check('post-load average close to idle baseline',
        avgCore < idleCore + 0.25, 'idle=' + idleCore.toFixed(3) + ' post=' + avgCore.toFixed(3));

      const summary = {
        sessionId: SESSION_ID,
        port: PORT,
        generation: gen,
        historyBytes: historySize,
        stateMs, eventsMs, pageMs,
        idleCore, avgCore, max10sCore: max10Core, settledAvgCore,
        threads: result.threads,
        httpStatuses: result.httpStatuses,
        samples: result.samples,
        records: events && events.records ? events.records.length : 0,
        cursor: events && events.cursor,
        logLines: tailLog(engineLog, 5),
      };
      writeFileSync(path.join(iso, 'result.json'), JSON.stringify(summary, null, 2));
    }

    console.log(failures === 0
      ? 'EngineHistoryLoadRegression ALL PASS (' + checks + ' checks)'
      : 'EngineHistoryLoadRegression FAILED (' + failures + ' of ' + checks + ')');
    process.exitCode = failures === 0 ? 0 : 1;
  } finally {
    try { child.kill('SIGTERM'); } catch {}
    await sleep(1000);
    try { child.kill('SIGKILL'); } catch {}
    const reaped = reapIsoDaemons(isoHome, -1);
    if (reaped.length > 0) console.log('cleanup reaped: ' + reaped.join(','));
    if (process.exitCode === 0 && !KEEP) {
      // 只留小证据（engine.log + result.json），18MB 的 home/cache 不留。
      try { rmSync(path.join(iso, 'home'), { recursive: true, force: true }); } catch {}
      try { rmSync(path.join(iso, 'cache'), { recursive: true, force: true }); } catch {}
      try { rmSync(path.join(iso, 'tmp'), { recursive: true, force: true }); } catch {}
    }
  }
}

function maxWindow(samples, width) {
  let best = 0;
  for (let i = 0; i + width <= samples.length; i++) {
    let sum = 0;
    for (let j = 0; j < width; j++) sum += samples[i + j].deltaTicks;
    if (sum > best) best = sum;
  }
  return best;
}

/** 采一段时长：每 2s 读 /proc 增量 + 无 token 探活 GET /。 */
async function sampleWindow(pid, port, durationMs, cookie) {
  const sampleMs = 2000;
  const samples = [];
  const httpStatuses = [];
  let httpFailures = 0;
  let alive = true;
  let prev = readProcStat(pid);
  let threads = prev ? prev.threads : 0;
  const start = Date.now();
  while (Date.now() - start < durationMs) {
    await sleep(sampleMs);
    const cur = readProcStat(pid);
    if (!cur) { alive = false; break; }
    threads = cur.threads;
    samples.push({
      deltaTicks: (cur.utime + cur.stime) - (prev.utime + prev.stime),
      threads: cur.threads,
    });
    prev = cur;
    try {
      // 不带 token/cookie 探活，与看门狗一致：正常应是 401（0.3.0 认证页）或 200/303。
      const probe = await rawHttp(port, 'GET', '/', { timeoutMs: 3000 });
      httpStatuses.push(probe.status);
      // 无 cookie/无 token 时应答 401；带 cookie 时 200/303。连接层失败或 5xx 才算探活失败。
      if (!(probe.status === 401 || probe.status === 200 || probe.status === 303)) httpFailures++;
    } catch {
      httpFailures++;
      httpStatuses.push(0);
    }
  }
  return {
    samples, httpStatuses, httpFailures, alive, threads,
    sampleMs,
    elapsedMs: samples.length * sampleMs,
    deltaTicks: samples.reduce((n, s) => n + s.deltaTicks, 0),
  };
}

main().catch((err) => {
  console.error('EngineHistoryLoadRegression crashed: ' + (err && err.stack ? err.stack : err));
  process.exitCode = 2;
});

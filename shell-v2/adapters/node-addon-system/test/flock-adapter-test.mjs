/**
 * node-addon-system/flock 兼容包对真实设备桥（/lock + LockService）的端到端测试：
 *   - 父进程拿锁 → 子 Node 进程拿同文件被拒 EAGAIN（两进程互斥）；
 *   - 父进程显式 release 后子进程可拿；
 *   - 父进程关掉锁 fd 但 release 请求"丢了" → 壳按 fd 归属在数秒内自动放锁；
 *   - 持有者子进程被 kill -9 → 壳按 pid 死亡自动放锁（陈旧锁），实测耗时打印。
 * 跑法：先起 BridgeE2EMain，带 APP_BRIDGE_PORT / APP_LOCAL_TOKEN；
 *   <node> adapters/node-addon-system/test/flock-adapter-test.mjs
 */
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { closeSync, mkdirSync, openSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';

const require = createRequire(import.meta.url);

let checks = 0;
let failures = 0;

function check(name, ok, extra) {
  checks++;
  if (ok) console.log('ok   ' + name + (extra ? ' (' + extra + ')' : ''));
  else {
    failures++;
    console.log('FAIL ' + name + (extra ? ' (' + extra + ')' : ''));
  }
}

const scriptPath = fileURLToPath(import.meta.url);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const adapters = await import('../lib/flock.js');

function status(path) {
  return new Promise((resolve, reject) => {
    const port = Number(process.env.APP_BRIDGE_PORT || 0);
    const token = process.env.APP_LOCAL_TOKEN || '';
    const url = '/lock/status?path=' + encodeURIComponent(path);
    const req = http.request({ host: '127.0.0.1', port, method: 'GET', path: url, agent: false, headers: { 'X-DSH-Token': token } }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

function spawnChild(args) {
  const child = spawn(process.execPath, [scriptPath, '--child', ...args], {
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const state = { lines: [], out: '', exited: false, exitCode: null };
  child.stdout.on('data', (c) => {
    state.out += c.toString('utf8');
    let idx;
    while ((idx = state.out.indexOf('\n')) >= 0) {
      state.lines.push(state.out.slice(0, idx).trim());
      state.out = state.out.slice(idx + 1);
    }
  });
  child.stderr.on('data', (c) => { state.out += c.toString('utf8'); });
  child.on('exit', (code) => { state.exited = true; state.exitCode = code; });
  state.child = child;
  return state;
}

async function waitLine(state, predicate, timeoutMs = 6000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const hit = state.lines.find(predicate);
    if (hit) return hit;
    await sleep(30);
  }
  return null;
}

async function tryChildAcquire(lockPath) {
  const state = spawnChild(['try', lockPath]);
  const line = await waitLine(state, (l) => l.startsWith('CHILD_OK') || l.startsWith('CHILD_ERR'));
  await sleep(80);
  try { state.child.kill('SIGKILL'); } catch (_ignore) { /* ignore */ }
  return line || ('NO_OUTPUT ' + state.out);
}

async function pollChildAcquire(lockPath, timeoutMs) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const line = await tryChildAcquire(lockPath);
    if (line && line.startsWith('CHILD_OK')) return { ok: true, ms: Date.now() - started, line };
    await sleep(120);
  }
  return { ok: false, ms: Date.now() - started };
}

async function main() {
  if (process.argv[2] === '--child') {
    await childMain(process.argv.slice(3));
    return;
  }
  const testDir = process.env.DSH_TEST_DIR || path.join(os.tmpdir(), 'dsh-flock-test');
  mkdirSync(testDir, { recursive: true });

  // 1) 父进程拿锁 → 子进程同文件被拒 EAGAIN
  const lock1 = path.join(testDir, 'session1.lock');
  const fd1 = openSync(lock1, 'w');
  await adapters.tryLockExclusive(fd1);
  check('parent acquired lock through bridge', true);
  const st1 = await status(lock1);
  check('status reports lock held by parent pid', st1.locked === true && st1.holders && st1.holders[0].ownerPid === process.pid, JSON.stringify(st1));
  const denied = await tryChildAcquire(lock1);
  check('child Node process denied with EAGAIN', denied.includes('CHILD_ERR EAGAIN'), denied);

  // 2) 显式 release + close fd → 子进程可拿
  await adapters.releaseAndroidLock(fd1);
  closeSync(fd1);
  await sleep(150);
  const allowed = await tryChildAcquire(lock1);
  check('after explicit release child acquires', allowed.startsWith('CHILD_OK'), allowed);

  // 3) fd 关掉但 release 请求没送到 → 壳按 fd 归属自动放锁（数秒内）
  const lock2 = path.join(testDir, 'session2.lock');
  const fd2 = openSync(lock2, 'w');
  await adapters.tryLockExclusive(fd2);
  closeSync(fd2); // 不调 releaseAndroidLock：模拟内核 close fd 前请求丢失
  const fdWatch = await pollChildAcquire(lock2, 6000);
  check('owner fd closed without release -> auto released within 6s', fdWatch.ok, 'took ' + fdWatch.ms + 'ms');

  // 4) 持有者进程被 kill -9 → 陈旧锁自动释放（目标 ≤10s）
  const lock3 = path.join(testDir, 'session3.lock');
  const holder = spawnChild(['hold', lock3]);
  const holding = await waitLine(holder, (l) => l.startsWith('CHILD_HOLDING'), 6000);
  check('holder child acquired lock', holding !== null, holding || holder.out.slice(0, 200));
  const fd3 = openSync(lock3, 'w');
  let contended = null;
  try {
    await adapters.tryLockExclusive(fd3);
    contended = 'acquired (should have been EAGAIN)';
  } catch (error) {
    contended = error && error.code;
  }
  check('parent blocked while child holds (EAGAIN)', contended === 'EAGAIN', String(contended));
  holder.child.kill('SIGKILL');
  const started = Date.now();
  let reacquired = false;
  while (Date.now() - started < 10000) {
    try {
      await adapters.tryLockExclusive(fd3);
      reacquired = true;
      break;
    } catch (error) {
      await sleep(120);
    }
  }
  check('stale lock auto-released after holder SIGKILL (<=10s)', reacquired, 'took ' + (Date.now() - started) + 'ms');
  if (reacquired) {
    await adapters.releaseAndroidLock(fd3);
    // 注意：fd 仍打开但租约已删；释放后关 fd
  }
  closeSync(fd3);

  console.log(failures === 0
    ? 'FlockAdapterTest ALL PASS (' + checks + ' checks)'
    : 'FlockAdapterTest FAILED (' + failures + ' of ' + checks + ')');
  process.exit(failures === 0 ? 0 : 1);
}

async function childMain(args) {
  const mode = args[0];
  const lockPath = args[1];
  const fd = openSync(lockPath, 'w');
  try {
    await adapters.tryLockExclusive(fd);
  } catch (error) {
    console.log('CHILD_ERR ' + (error && error.code ? error.code : 'UNKNOWN'));
    closeSync(fd);
    process.exit(0);
  }
  console.log('CHILD_OK');
  if (mode === 'hold') {
    console.log('CHILD_HOLDING ' + process.pid);
    await sleep(60000);
    process.exit(0);
  }
  await adapters.releaseAndroidLock(fd);
  closeSync(fd);
  await sleep(100);
  process.exit(0);
}

main().catch((error) => {
  console.error('FlockAdapterTest crashed:', error);
  process.exit(2);
});

/**
 * node-pty 兼容包 + Python broker 的端到端测试（真 /dev/pts）。
 * 跑法（宿主机 Node，payload node 即可）：
 *   LD_LIBRARY_PATH=<payload>/runtime/lib <payload>/runtime/bin/node adapters/node-pty/test/pty-adapter-test.mjs
 * 需要的可执行文件：/system/bin/sh、/system/bin/top、vi（或 vim；可用 DSH_TEST_VIM 指路径）。
 */
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const require = createRequire(import.meta.url);
const pty = require('../lib/index.js');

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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function pickEditor() {
  if (process.env.DSH_TEST_VIM && existsSync(process.env.DSH_TEST_VIM)) return process.env.DSH_TEST_VIM;
  for (const candidate of ['/system/bin/vim', '/system/bin/vi']) {
    if (existsSync(candidate)) return candidate;
  }
  return 'vi';
}

const testDir = process.env.DSH_TEST_DIR || path.join(os.tmpdir(), 'dsh-pty-test');
mkdirSync(testDir, { recursive: true });

/** 起一个终端并返回句柄 + 输出收集器 + 等待条件。 */
function start(file, args, opts = {}) {
  const env = Object.assign({}, process.env, { TERM: 'xterm-256color' }, opts.env || {});
  const term = pty.spawn(file, args, Object.assign({
    name: 'xterm-256color',
    cols: 100,
    rows: 30,
    env,
    cwd: testDir,
  }, opts));
  const state = { out: '', exited: false, exit: null };
  term.onData((d) => { state.out += d; });
  term.onExit((e) => { state.exited = true; state.exit = e; });
  return { term, state };
}

async function waitFor(predicate, timeoutMs = 6000, stepMs = 40) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return true;
    await sleep(stepMs);
  }
  return predicate();
}

async function main() {
  // 1) 初始窗口大小 + 命令输出 + 正常退出
  {
    const { state } = start('/system/bin/sh', ['-c', 'stty size; echo READY']);
    await waitFor(() => state.exited, 6000);
    check('sh -c exits', state.exited);
    check('stty size reflects spawn cols/rows (incoming pty size)', state.out.includes('30 100'), JSON.stringify(state.out.slice(0, 60)));
    check('command output visible', state.out.includes('READY'));
    check('exit code 0', state.exited && state.exit.exitCode === 0 && state.exit.signal === 0);
  }

  // 2) 交互 shell：真实行规程回显（敲的字符由内核回显，不是适配层伪造）+ resize 后 stty size 跟着变
  {
    const { term, state } = start('/system/bin/sh', []);
    await sleep(300);
    term.write('stty size\r');
    await waitFor(() => state.out.includes('30 100'), 5000);
    check('interactive shell reports initial size 30 100 (rows cols)', state.out.includes('30 100'));
    check('line discipline echoes typed command (kernel echo, not adapter)', state.out.includes('stty size'));
    term.resize(24, 80); // cols=24, rows=80
    await sleep(250);
    term.write('stty size\r');
    await waitFor(() => state.out.includes('80 24'), 5000);
    check('after resize(24,80) stty size reports 80 24', state.out.includes('80 24'), JSON.stringify(state.out.slice(-120)));
    term.write('exit\r');
    await waitFor(() => state.exited, 5000);
    check('interactive shell exits on exit', state.exited);
  }

  // 3) Ctrl-C 经行规程送到前台进程组
  {
    const { term, state } = start('/system/bin/sh', ['-c', 'sleep 30']);
    await sleep(700);
    term.write('\x03');
    await waitFor(() => state.exited, 5000);
    const got = state.exited && (state.exit.signal === 2 || state.exit.exitCode === 130);
    check('Ctrl-C terminates sleep (SIGINT delivered through pty)', got, JSON.stringify(state.exit));
    check('Ctrl-C echo visible (^C)', state.out.includes('^C'));
  }

  // 4) 全屏编辑器 vi/vim 可用并能正常退出（旧管道垫片做不到）
  {
    const editor = pickEditor();
    const file = path.join(testDir, 'pty-vi-test.txt');
    writeFileSync(file, 'hello pty\n');
    const { term, state } = start(editor, [file]);
    await waitFor(() => state.out.length > 300, 6000);
    check('full-screen editor renders screen output', state.out.length > 300, 'editor=' + editor + ' out=' + state.out.length);
    term.write(':q!\r');
    await waitFor(() => state.exited, 6000);
    check('full-screen editor exits on :q!', state.exited && state.exit.exitCode === 0, JSON.stringify(state.exit));
  }

  // 5) 交互式 top 可用并可用 q 退出
  {
    const top = existsSync('/system/bin/top') ? '/system/bin/top' : 'top';
    const { term, state } = start(top, []);
    await waitFor(() => state.out.length > 300, 6000);
    check('interactive top renders screen output', state.out.length > 300, 'out=' + state.out.length);
    term.write('q');
    await waitFor(() => state.exited, 6000);
    check('interactive top exits on q', state.exited && state.exit.exitCode === 0, JSON.stringify(state.exit));
  }

  console.log(failures === 0
    ? 'PtyAdapterTest ALL PASS (' + checks + ' checks)'
    : 'PtyAdapterTest FAILED (' + failures + ' of ' + checks + ')');
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error('PtyAdapterTest crashed:', error);
  process.exit(2);
});

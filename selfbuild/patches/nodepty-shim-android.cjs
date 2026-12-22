'use strict';
/**
 * nodepty-shim-android.cjs —— 用 child_process 冒充 node-pty 的 IPty。
 *
 * 为什么需要它（2026-10-07 实测）：
 *   node-pty 的入口会去加载原生模块 prebuilds/<platform>-<arch>/pty.node。
 *   官方 prebuilds 只有 darwin/linux/win32，**没有 android-arm64**；本机也没有 C 工具链，
 *   现场编译不现实 → require('node-pty') 直接抛
 *     Failed to load native module: pty.node … Cannot find module './prebuilds/android-arm64/pty.node'
 *   而 DSH 的交互式终端（右侧面板「新建终端」）走的就是它。
 *
 * 这是个**降级实现**，说清楚它做不到什么：
 *   · 没有真正的 pty → 没有行规程：**shell 不会回显你敲的字**（本 shim 自己补回显）、
 *     没有行编辑（左右方向键/历史）、没有作业控制（Ctrl-Z/前后台）、没有全屏程序（vim/top）；
 *   · resize() 是空操作（没有 tty 尺寸可设）；
 *   · 提示符：mksh 走管道时把提示符打到 **stderr**，所以这里把 stdout+stderr 合并成一路，
 *     否则终端里看不到提示符。
 * 能用的是：敲命令 → 看输出 → 交互式脚本、包管理器、git 这类都正常。
 *
 * 接口面按 dsh-subprocess-local 实际用到的来（LocalTerminalHandle）：
 *   pid / onData / onExit({exitCode,signal}) / write / resize / pause / resume / kill
 */
const { spawn: spawnChild } = require('node:child_process');
const { constants } = require('node:os');

const disposable = (fn) => ({ dispose: fn });

/** child_process 的 signal 是字符串，node-pty 给的是信号号 —— 按号还原。 */
function signalNumber(signal) {
  if (typeof signal === 'number') return signal;
  if (typeof signal === 'string' && Object.prototype.hasOwnProperty.call(constants.signals, signal)) {
    return constants.signals[signal];
  }
  return 0;
}

/**
 * 本地回显：没有 tty，shell 不会把你敲的字打回来 —— 这里自己补。
 * 只处理三种情况（其余原样）：回车 → CRLF；退格 → "\b \b"；其余字符原样。
 * @param {string} data - 用户提交的按键数据。
 * @returns {string} 要回显到终端的内容。
 */
function echoOf(data) {
  let out = '';
  for (const ch of String(data)) {
    if (ch === '\r' || ch === '\n') out += '\r\n';
    else if (ch === '\x7f' || ch === '\b') out += '\b \b';
    else if (ch === '\x03') out += '^C\r\n';
    else if (ch >= ' ') out += ch;
  }
  return out;
}

/**
 * 冒充 node-pty 的 spawn()。
 * @param {string} file - 要跑的程序（例如 /system/bin/sh）。
 * @param {string[]} args - 参数。
 * @param {{cwd?: string, env?: Record<string,string>, cols?: number, rows?: number}} [options] - 同 node-pty。
 * @returns {object} IPty 形状的句柄。
 */
function spawn(file, args, options) {
  const opts = options || {};
  const child = spawnChild(file, args || [], {
    cwd: opts.cwd,
    env: opts.env,
    stdio: ['pipe', 'pipe', 'pipe'],
    // 自成进程组：kill(-pid) 才能把 shell 拉起的子进程一起带走
    detached: true,
  });

  const dataListeners = [];
  const exitListeners = [];
  let exited = false;

  const emitData = (text) => {
    if (text === '') return;
    for (const cb of dataListeners.slice()) {
      try { cb(text); } catch (_ignored) { /* 监听者自己的问题不该炸掉终端 */ }
    }
  };
  child.stdout.on('data', (chunk) => { emitData(chunk.toString('utf8')); });
  child.stderr.on('data', (chunk) => { emitData(chunk.toString('utf8')); });
  child.stdout.on('error', () => {});
  child.stderr.on('error', () => {});
  child.stdin.on('error', () => {});
  child.on('error', (error) => {
    emitData('\r\n[shim] 启动失败：' + (error && error.message ? error.message : error) + '\r\n');
  });
  child.on('exit', (code, signal) => {
    if (exited) return;
    exited = true;
    const payload = { exitCode: code === null || code === undefined ? 0 : code, signal: signalNumber(signal) };
    for (const cb of exitListeners.slice()) {
      try { cb(payload); } catch (_ignored) { /* 同上 */ }
    }
  });

  return {
    pid: child.pid,
    cols: opts.cols,
    rows: opts.rows,
    onData(cb) {
      dataListeners.push(cb);
      return disposable(() => {
        const at = dataListeners.indexOf(cb);
        if (at >= 0) dataListeners.splice(at, 1);
      });
    },
    onExit(cb) {
      exitListeners.push(cb);
      return disposable(() => {
        const at = exitListeners.indexOf(cb);
        if (at >= 0) exitListeners.splice(at, 1);
      });
    },
    write(data) {
      // 先回显再喂给 shell：没有 tty，shell 不会回显
      emitData(echoOf(data));
      // ⚠ 没有 tty 就没有行规程：终端发来的是 CR（'\r'），而管道里的"行结束"只有 LF。
      //   不翻译的话 shell 会把所有输入当成一行、永远不执行（实测：只看到回显、看不到任何输出）。
      const payload = String(data).replace(/\r/g, '\n');
      try { child.stdin.write(payload); } catch (_ignored) {}
    },
    resize(_cols, _rows) { /* 没有 tty，改不了尺寸 */ },
    pause() { try { child.stdout.pause(); child.stderr.pause(); } catch (_ignored) {} },
    resume() { try { child.stdout.resume(); child.stderr.resume(); } catch (_ignored) {} },
    kill(signal) {
      const name = typeof signal === 'string' && signal.length > 0 ? signal : 'SIGTERM';
      try { process.kill(-child.pid, name); }        // 整个进程组
      catch (_noGroup) { try { child.kill(name); } catch (_ignored) {} }
    },
  };
}

module.exports = { spawn };

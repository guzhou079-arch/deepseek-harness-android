'use strict';
/**
 * node-pty 同名兼容包（Android overlay 用）：导出 spawn()，返回 node-pty 的 IPty 形状。
 *
 * 实现方式：spawn 一个随包 Python broker（lib/pty_broker.py，真实 openpty + 行规程 +
 * TIOCSWINSZ），Node 与 broker 之间走二进制帧 [4 字节长度][type][payload]；终端字节流
 * 不经过 HTTP 桥，每个终端只是引擎进程的一对本地管道。
 *
 * 为什么 pid 必须同步：消费方（dsh-subprocess-local 的 LocalTerminalHandle）在构造时
 * 就读 terminal.pid 去查进程组/前台/活动性，所以 broker 启动后用 --handshake 文件把
 * 子 shell 的 pid 写出来，这里同步轮询拿到再返回 IPty（最多等 5 秒），不依赖事件循环。
 *
 * 能力：真回显/行编辑/作业控制/全屏程序（vim、top）、resize 后 stty size 一致、把 \x03
 * 交给行规程触发 SIGINT。kill() 发信号给子进程；pause()/resume() 背压（暂停期间数据
 * 缓存在本进程内存里，不丢字节）。
 */
const { spawn: spawnChild } = require('node:child_process');
const { existsSync, readFileSync, unlinkSync } = require('node:fs');
const { StringDecoder } = require('node:string_decoder');
const os = require('node:os');
const path = require('node:path');

const BROKER = path.join(__dirname, 'pty_broker.py');
const HANDSHAKE_TIMEOUT_MS = 5000;

function sleepSync(ms) {
  const arr = new Int32Array(new SharedArrayBuffer(4));
  Atomics.wait(arr, 0, 0, ms);
}

function frame(type, payload) {
  const body = Buffer.concat([Buffer.from([type.charCodeAt(0)]), payload || Buffer.alloc(0)]);
  const head = Buffer.alloc(4);
  head.writeUInt32BE(body.length, 0);
  return Buffer.concat([head, body]);
}

function jsonFrame(type, value) {
  return frame(type, Buffer.from(JSON.stringify(value), 'utf8'));
}

/** 选 Python：显式 env > 随包 payload/bin/python3（从 node 可执行路径推）> PATH 里的 python3。 */
function resolvePython(env) {
  const candidates = [];
  if (env && env.DSH_PYTHON) candidates.push(env.DSH_PYTHON);
  if (process.env.DSH_PYTHON) candidates.push(process.env.DSH_PYTHON);
  if (process.env.APP_PYTHON) candidates.push(process.env.APP_PYTHON);
  try {
    const exec = process.execPath;
    // <payload>/runtime/bin/node → <payload>/bin/python3
    const runtimeDir = path.dirname(path.dirname(exec));
    candidates.push(path.join(path.dirname(runtimeDir), 'bin', 'python3'));
  } catch (_noExecPath) { /* ignore */ }
  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  return 'python3';
}

function spawn(file, args, options) {
  if (typeof file !== 'string' || file.length === 0) throw new TypeError('node-pty-compat: program must be a non-empty string');
  const opts = options || {};
  const argv = [file].concat((args || []).map(String));
  const cols = Math.max(1, Number(opts.cols) || 80);
  const rows = Math.max(1, Number(opts.rows) || 24);
  const handshake = path.join(os.tmpdir(), 'dsh-pty-hs-' + process.pid + '-' + Date.now() + '-' + Math.random().toString(36).slice(2));
  const envForBroker = Object.assign({}, process.env, opts.env || {});
  const python = resolvePython(envForBroker);

  let broker;
  try {
    broker = spawnChild(python, [BROKER, '--handshake', handshake], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: envForBroker,
    });
  } catch (error) {
    throw new Error('node-pty-compat: cannot start python broker (' + python + '): ' + (error && error.message ? error.message : error));
  }

  let brokerExited = false;
  let brokerExitCode = null;
  let brokerClose = null;
  broker.on('exit', (code) => {
    brokerExited = true;
    brokerExitCode = code;
  });
  const brokerStderr = [];
  broker.stderr.on('data', (chunk) => { if (brokerStderr.length < 8) brokerStderr.push(chunk); });
  broker.stdin.on('error', () => {});
  broker.stdout.on('error', () => {});

  // 先把 spawn 帧送过去：broker 收到后才 openpty/fork 并把子 shell pid 写进握手文件。
  try {
    broker.stdin.write(jsonFrame('S', {
      argv,
      cwd: opts.cwd || null,
      env: opts.env ? opts.env : null,
      cols,
      rows,
    }));
  } catch (error) {
    try { broker.kill('SIGKILL'); } catch (_ignore) { /* ignore */ }
    throw new Error('node-pty-compat: cannot send spawn frame: ' + (error && error.message ? error.message : error));
  }

  // 同步等 broker 把子 shell pid 写进握手文件（IPty.pid 必须在返回时可用）。
  const deadline = Date.now() + HANDSHAKE_TIMEOUT_MS;
  let handshakeText = null;
  while (Date.now() < deadline) {
    if (existsSync(handshake)) {
      try {
        const text = readFileSync(handshake, 'utf8').trim();
        if (text.length > 0) {
          handshakeText = text;
          break;
        }
      } catch (_race) { /* 文件刚创建还没写完，下一轮再读 */ }
    }
    if (brokerExited) break;
    sleepSync(5);
  }
  try { unlinkSync(handshake); } catch (_missing) { /* ignore */ }

  if (handshakeText === null || handshakeText.startsWith('ERROR:')) {
    try { broker.kill('SIGKILL'); } catch (_ignore) { /* ignore */ }
    const detail = handshakeText && handshakeText.startsWith('ERROR:')
      ? handshakeText.slice(6)
      : ('broker did not handshake (' + (brokerExited ? 'exit ' + brokerExitCode : 'timeout')
        + (brokerStderr.length ? ', stderr: ' + Buffer.concat(brokerStderr).toString('utf8').slice(0, 200) : '') + ')');
    throw new Error('node-pty-compat: spawn failed: ' + detail);
  }
  const pid = Number.parseInt(handshakeText, 10);
  if (!Number.isFinite(pid) || pid <= 0) {
    try { broker.kill('SIGKILL'); } catch (_ignore) { /* ignore */ }
    throw new Error('node-pty-compat: broker returned invalid pid: ' + handshakeText);
  }

  const dataListeners = [];
  const exitListeners = [];
  const pendingWhilePaused = [];
  let paused = false;
  let exited = false;
  let decoder = new StringDecoder('utf8');

  const emitData = (text) => {
    if (text === '') return;
    for (const cb of dataListeners.slice()) {
      try { cb(text); } catch (_listenerError) { /* 监听者自己的错不该炸终端 */ }
    }
  };
  const emitExit = (exitCode, signal) => {
    if (exited) return;
    exited = true;
    const payload = { exitCode: typeof exitCode === 'number' ? exitCode : 0, signal: typeof signal === 'number' ? signal : 0 };
    for (const cb of exitListeners.slice()) {
      try { cb(payload); } catch (_listenerError) { /* ignore */ }
    }
  };

  // 帧解析：累积 Buffer，长度字段 = 1(type) + payload。
  let acc = Buffer.alloc(0);
  const handleFrame = (type, payload) => {
    if (type === 'O') {
      if (paused) pendingWhilePaused.push(payload);
      else emitData(decoder.write(payload));
      return;
    }
    if (type === 'X') {
      let info = { exitCode: 0, signal: 0 };
      try { info = JSON.parse(payload.toString('utf8')); } catch (_bad) { /* 默认 0 */ }
      emitData(decoder.end());
      emitExit(info.exitCode, info.signal);
      return;
    }
    if (type === 'E') {
      let info = { code: 'BROKER_ERROR', message: 'pty broker error' };
      try { info = JSON.parse(payload.toString('utf8')); } catch (_bad) { /* 默认文案 */ }
      if (!exited) {
        emitData('\r\n[pty] ' + info.message + '\r\n');
        if (info.code === 'SPAWN_FAILED') {
          emitExit(127, 0);
        }
      }
    }
  };
  broker.stdout.on('data', (chunk) => {
    acc = acc.length === 0 ? chunk : Buffer.concat([acc, chunk]);
    while (acc.length >= 4) {
      const len = acc.readUInt32BE(0);
      if (len < 1) {
        acc = Buffer.alloc(0);
        emitData('\r\n[pty] corrupt frame from broker\r\n');
        break;
      }
      if (acc.length < 4 + len) break;
      const body = acc.subarray(4, 4 + len);
      acc = acc.subarray(4 + len);
      handleFrame(String.fromCharCode(body[0]), body.subarray(1));
    }
  });
  broker.on('exit', (code) => {
    if (!exited) {
      emitData(decoder.end());
      emitExit(typeof code === 'number' ? code : 0, 0);
    }
  });
  broker.on('error', (error) => {
    if (!exited) {
      emitData('\r\n[pty] broker error: ' + (error && error.message ? error.message : error) + '\r\n');
      emitExit(127, 0);
    }
  });

  const send = (buffer) => {
    try {
      broker.stdin.write(buffer);
    } catch (_writeError) { /* 进程已走：由 exit 收尾 */ }
  };

  return {
    pid,
    cols,
    rows,
    onData(cb) {
      dataListeners.push(cb);
      return { dispose() { const at = dataListeners.indexOf(cb); if (at >= 0) dataListeners.splice(at, 1); } };
    },
    onExit(cb) {
      exitListeners.push(cb);
      return { dispose() { const at = exitListeners.indexOf(cb); if (at >= 0) exitListeners.splice(at, 1); } };
    },
    write(data) {
      if (exited) return;
      send(frame('I', Buffer.from(String(data), 'utf8')));
    },
    resize(nextCols, nextRows) {
      if (exited) return;
      const c = Math.max(1, Number(nextCols) || 0);
      const r = Math.max(1, Number(nextRows) || 0);
      if (!c || !r) return;
      send(jsonFrame('R', { cols: c, rows: r }));
    },
    pause() {
      if (exited) return;
      paused = true;
      send(frame('P'));
    },
    resume() {
      if (exited) return;
      paused = false;
      while (pendingWhilePaused.length > 0) {
        const payload = pendingWhilePaused.shift();
        emitData(decoder.write(payload));
      }
      send(frame('Q'));
    },
    kill(signal) {
      if (exited) return;
      const name = (typeof signal === 'string' && signal.length > 0) ? signal : 'SIGHUP';
      send(jsonFrame('K', { signal: name }));
    },
  };
}

module.exports = { spawn };

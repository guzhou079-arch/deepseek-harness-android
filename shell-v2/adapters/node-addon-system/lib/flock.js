/**
 * @deepseek-ai/node-addon-system/flock 的 Android overlay 实现：
 * tryLockExclusive(fd) / releaseAndroidLock(fd)。
 *
 * 为什么不再用旁置 .android-lock 文件：旧实现靠 O_EXCL 建 <lock>.android-lock + 写 pid 判活，
 * 不是真锁（不参与内核仲裁），残留/三个锁文件混杂/忘记释放都靠人；进程崩溃还可能留僵尸锁。
 * 现在 fd 指向的真实锁文件（session 的 session.lock）由壳进程用 FileChannel.tryLock 拿
 * 真实 OS 记录锁，租约绑到本引擎进程的 pid + fd 号；壳每秒巡检 pid 存活与 /proc/<pid>/fd/<n>
 * 是否仍指向锁文件，进程死或 fd 关了都会自动放锁。显式 release 只是快路径。
 *
 * 与旧实现的接口保持一致：成功 resolve；争用 reject 一个 code=EAGAIN/EWOULDBLOCK(errno=11,
 * syscall='flock') 的 Error；其它失败 reject 非争用错误（调用方会直接上抛）。
 * releaseAndroidLock 不返回需要 await 的契约——内核关闭 fd 前调用它，之后还会 close fd；
 * 即使请求没送到，壳侧 fd 监视也会在 1 秒内发现 fd 关了并释放。
 *
 * 需要壳注入的 env：APP_BRIDGE_PORT、APP_LOCAL_TOKEN。
 */
import { readlinkSync } from 'node:fs';
import { request as httpRequest } from 'node:http';

const RENEW_INTERVAL_MS = 10000;

/** fd → { lockId, path, timer, renewing, lost } */
const held = new Map();

function bridgeConfig() {
  const port = Number(process.env.APP_BRIDGE_PORT || 0);
  const token = process.env.APP_LOCAL_TOKEN || '';
  if (!port || !token) {
    const error = new Error('flock-bridge: APP_BRIDGE_PORT / APP_LOCAL_TOKEN are not set (engine must be started by the shell)');
    error.code = 'ENOLCK';
    error.syscall = 'flock';
    throw error;
  }
  return { port, token };
}

function post(path, payload) {
  return new Promise((resolve, reject) => {
    let cfg;
    try {
      cfg = bridgeConfig();
    } catch (error) {
      reject(error);
      return;
    }
    const body = Buffer.from(JSON.stringify(payload), 'utf8');
    const req = httpRequest({
      host: '127.0.0.1',
      port: cfg.port,
      method: 'POST',
      path,
      agent: false,
      headers: {
        'X-DSH-Token': cfg.token,
        'Content-Type': 'application/json',
        'Content-Length': String(body.length),
      },
    }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (_notJson) { json = null; }
        resolve({ status: res.statusCode || 0, json });
      });
    });
    req.on('error', (error) => {
      const wrapped = new Error('flock-bridge: request failed: ' + (error && error.message ? error.message : error));
      wrapped.code = 'ENOLCK';
      wrapped.syscall = 'flock';
      reject(wrapped);
    });
    req.setTimeout(10000, () => req.destroy(new Error('flock-bridge: request timeout')));
    req.write(body);
    req.end();
  });
}

function contention() {
  return Object.assign(new Error('EAGAIN: flock failed'), { code: 'EAGAIN', errno: 11, syscall: 'flock' });
}

function nonContention(code, message) {
  return Object.assign(new Error(message), { code: code || 'ENOLCK', syscall: 'flock' });
}

async function acquire(path, fd, attempt) {
  const res = await post('/lock/acquire', {
    path,
    mode: 'ex',
    ownerPid: process.pid,
    ownerFd: fd,
    timeoutMs: 0,
  });
  const json = res.json;
  if (res.status < 400 && json && json.ok === true) return { lockId: json.lockId, expiresAt: json.expiresAt };
  const code = (json && json.code) || ('HTTP_' + res.status);
  if (code === 'EAGAIN' || code === 'TIMEOUT') {
    throw contention();
  }
  if (code === 'STALE' && attempt < 1) {
    // 壳刚重启或看到旧 pid：属于陈旧锁，重试一次拿新租约
    return acquire(path, fd, attempt + 1);
  }
  throw nonContention(code, 'flock-bridge: acquire failed: ' + (json && json.error ? json.error : code));
}

function startRenewal(fd, entry) {
  const timer = setInterval(() => {
    if (entry.renewing || entry.lost) return;
    entry.renewing = true;
    post('/lock/renew', { lockId: entry.lockId }).then((res) => {
      const json = res.json;
      if (res.status < 400 && json && json.ok === true) return;
      const code = (json && json.code) || ('HTTP_' + res.status);
      if (code === 'STALE') {
        // 壳重启导致 lockId 失效：只有 fd 还指向同一个锁文件才重新 acquire（否则说明内核已关闭
        // 锁描述符，租约本来就该结束了——别再抢回来，避免给已释放的锁续出幽灵租约）。
        let currentPath = null;
        try { currentPath = readlinkSync('/proc/self/fd/' + fd); } catch (_gone) { currentPath = null; }
        if (currentPath !== entry.path) {
          entry.lost = true;
          clearInterval(timer);
          return undefined;
        }
        return acquire(entry.path, fd, 0).then((again) => {
          entry.lockId = again.lockId;
        }).catch((againError) => {
          entry.lost = true;
          clearInterval(timer);
          if (againError && againError.code === 'EAGAIN') {
            // 锁已被别的持有者拿走：停止续租，让内核侧按常规处理并发写失败
            entry.lostError = againError;
          }
        });
      }
      return undefined;
    }).catch(() => {
      // 桥暂时不可达：壳侧按 pid 存活自动续租；这里不停止重试
    }).finally(() => {
      entry.renewing = false;
    });
  }, RENEW_INTERVAL_MS);
  if (typeof timer.unref === 'function') timer.unref();
  return timer;
}

export async function tryLockExclusive(fd) {
  if (typeof fd !== 'number' || fd < 0) throw nonContention('EBADF', 'flock-bridge: invalid fd ' + fd);
  let path;
  try {
    path = readlinkSync('/proc/self/fd/' + fd);
  } catch (error) {
    throw nonContention('ENOLCK', 'flock-bridge: cannot resolve /proc/self/fd/' + fd + ': ' + (error && error.message ? error.message : error));
  }
  const existing = held.get(fd);
  if (existing !== undefined) {
    if (existing.path === path) return; // 同一 fd、同一文件：已持有，幂等返回
    // fd 号被系统复用了（旧的锁 fd 已关，只是释放请求没送到）：清掉旧条目的续租，按新 fd 继续。
    if (existing.timer) clearInterval(existing.timer);
    held.delete(fd);
  }
  const acquired = await acquire(path, fd, 0);
  const entry = { lockId: acquired.lockId, path, lost: false, renewing: false, timer: null };
  entry.timer = startRenewal(fd, entry);
  held.set(fd, entry);
}

export function releaseAndroidLock(fd) {
  const entry = held.get(fd);
  if (entry === undefined) return undefined;
  held.delete(fd);
  if (entry.timer) clearInterval(entry.timer);
  // 快路径：主动释放；不 await（内核调用点没等返回值），壳侧 fd 监视是兜底。
  return post('/lock/release', { lockId: entry.lockId }).catch(() => undefined);
}

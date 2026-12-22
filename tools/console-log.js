#!/usr/bin/env node
/**
 * 控制台日志读取路由 (Console Log Reader)
 *
 * 引擎日志里绝大部分是框架自己的流水：MCP 会话管理、工具注册广播、模型列表轮询，
 * 一次会话能刷出上万行。真正的错误被埋在里面，翻十几屏也未必碰得到一行。
 * 这个路由把「读哪一段、滤掉什么、只留哪一级」搬到服务端做，前端只管显示，
 * 省得每次把几兆文本整个塞进 WebView。
 *
 * 接口（前缀 /console-log）：
 *   GET /api/tail?n=500&q=&noise=1&errors=0
 *     n      取末尾多少行（1..20000，默认 500）
 *     q      子串过滤（大小写不敏感）
 *     noise  1=滤掉框架流水（默认），0=全量
 *     errors 1=只留看着像错误的行
 */

const fs = require('node:fs');
const path = require('node:path');

const FILES = process.env.HOME || '/data/user/0/com.deepseek.harness/files';
const LOG_FILE = path.join(FILES, 'dsh-web.log');
// 只读尾巴：日志是持续追加的，历史部分对排查没意义，也没必要整份读进内存。
const MAX_READ_BYTES = 8 * 1024 * 1024;

// 框架自己的流水。这些行的价值在「进程还活着」，不在内容，默认折叠。
const NOISE_RE = new RegExp([
  'FeatureRegistry\\[Tool\\]',
  'Notifying listeners on feature update',
  'io\\.modelcontextprotocol\\.kotlin',
  'Adding Tool: "',
  'Added Tool: "',
  'Subscribing session for notifications',
  'Subscribed session for notifications',
  'SessionNotificationJob - Starting notification job',
  'ServerSessionRegistry - Adding session',
  'shared\\.Protocol - Starting transport',
  // 模型列表是按固定间隔轮询的：成功和失败都会各刷一行，失败时还每轮刷两遍。
  // 留最后一条就够判断「通不通」，全量堆在错误视图里会把真正的报错顶出屏幕。
  'model listing from https://api\\.deepseek\\.com/models',
  'DefaultDispatcher-worker',
].join('|'));

const ERROR_RE = /(\bERROR\b|\bFATAL\b|\bWARN\b|AGENT-TURN-ERROR|exception|failed|ECONNREFUSED|ETIMEDOUT|timed out|refused)/i;

/** 单行定级：只有明显是问题的才升到 warn/error，普通行一律 info。 */
function levelOf(text) {
  if (/(\bERROR\b|\bFATAL\b|AGENT-TURN-ERROR|exception|ECONNREFUSED|timed out)/i.test(text)) return 'error';
  if (/(\bWARN(ING)?\b|failed|refused)/i.test(text)) return 'warn';
  return 'info';
}

function tagOf(text) {
  const m = text.match(/^\[([A-Za-z0-9_-]+)\]/);
  return m ? m[1] : '';
}

function readTail() {
  let st;
  try {
    st = fs.statSync(LOG_FILE);
  } catch (_) {
    return { ok: false, error: '还没有日志文件', path: LOG_FILE, sizeBytes: 0, lines: [] };
  }
  const start = Math.max(0, st.size - MAX_READ_BYTES);
  const len = st.size - start;
  const buf = Buffer.alloc(len);
  const fd = fs.openSync(LOG_FILE, 'r');
  try {
    fs.readSync(fd, buf, 0, len, start);
  } finally {
    fs.closeSync(fd);
  }
  let text = buf.toString('utf8');
  // 从中间截断时首行是残缺的，丢掉，免得显示半句。
  if (start > 0) {
    const nl = text.indexOf('\n');
    if (nl >= 0) text = text.slice(nl + 1);
  }
  const lines = text.split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  return { ok: true, path: LOG_FILE, sizeBytes: st.size, truncated: start > 0, lines };
}

function createConsoleLogHandler(prefix = '/console-log') {
  return async function (req, res) {
    const url = new URL(req.url, 'http://127.0.0.1');
    const p = (url.pathname.replace(new RegExp(`^${prefix}`), '') || '/') || '/';

    const sendJson = (status, obj) => {
      const b = Buffer.from(JSON.stringify(obj));
      res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'content-length': b.length,
      });
      res.end(b);
    };

    if (req.method !== 'GET') return sendJson(405, { ok: false, error: '只支持 GET' });

    if (p === '/api/tail' || p === '/tail' || p === '/' || p === '/api') {
      const raw = readTail();
      if (!raw.ok) return sendJson(200, { ok: true, empty: true, ...raw });

      const wantN = Math.min(20000, Math.max(1, parseInt(url.searchParams.get('n') || '500', 10) || 500));
      const q = (url.searchParams.get('q') || '').trim().toLowerCase();
      const noise = url.searchParams.get('noise') !== '0';
      const onlyErr = url.searchParams.get('errors') === '1';

      let hiddenNoise = 0;
      let pollFailures = 0;
      const kept = [];
      for (let i = 0; i < raw.lines.length; i += 1) {
        const text = raw.lines[i];
        if (!text) continue;
        if (noise && NOISE_RE.test(text)) {
          hiddenNoise += 1;
          if (/model listing .*failed/.test(text)) pollFailures += 1;
          continue;
        }
        if (onlyErr && !ERROR_RE.test(text)) continue;
        if (q && !text.toLowerCase().includes(q)) continue;
        kept.push({ i: i + 1, t: text, l: levelOf(text), g: tagOf(text) });
      }
      const tail = kept.slice(-wantN);
      return sendJson(200, {
        ok: true,
        path: raw.path,
        sizeBytes: raw.sizeBytes,
        truncated: !!raw.truncated,
        total: raw.lines.length,
        matched: kept.length,
        hiddenNoise,
        pollFailures,
        shown: tail.length,
        lines: tail,
      });
    }

    return sendJson(404, { ok: false, error: 'unknown route' });
  };
}

module.exports = { createConsoleLogHandler };

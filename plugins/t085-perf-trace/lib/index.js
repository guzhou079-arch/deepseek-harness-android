/**
 * t085-perf-trace host plugin: metadata-only T0–T11 trace collection.
 *
 * Wires the kernel observation points that exist without patching the kernel:
 *  - session/event        durable turn/step/context/model/tool timeline
 *  - agent/assistant-stream live frames (dispatch lag)
 *  - llm/stream           provider request send and first chunk/token timing
 *  - /perf-trace/mark     authenticated client marks (T0/T1/T9/T10/T11)
 *
 * Output is JSONL under `$DSH_HOME/perf/traces/perf-trace.jsonl` by default
 * (override with config.dir or DSH_T085_TRACE_DIR). Records contain no message
 * text, tool arguments, tool results or credentials.
 */
import fs from 'node:fs';
import path from 'node:path';
import { TraceCollector } from './collector.js';

const DEFAULT_FILE = 'perf-trace.jsonl';
const DEFAULT_MAX_BYTES = 16 * 1024 * 1024;
const MAX_BODY_BYTES = 4096;

export const name = 't085-perf-trace';

function resolveDir(config) {
  const configured = typeof config.dir === 'string' && config.dir.trim() !== '' ? config.dir.trim() : undefined;
  if (configured !== undefined) return configured;
  const envDir = typeof process.env.DSH_T085_TRACE_DIR === 'string' && process.env.DSH_T085_TRACE_DIR.trim() !== ''
    ? process.env.DSH_T085_TRACE_DIR.trim()
    : undefined;
  if (envDir !== undefined) return envDir;
  const home = typeof process.env.DSH_HOME === 'string' && process.env.DSH_HOME !== '' ? process.env.DSH_HOME : process.cwd();
  return path.join(home, 'perf', 'traces');
}

function createWriter(config, logger) {
  const dir = resolveDir(config);
  const file = path.join(dir, typeof config.file === 'string' && config.file.trim() !== '' ? config.file.trim() : DEFAULT_FILE);
  const maxBytes = Number.isSafeInteger(config.maxFileBytes) && config.maxFileBytes >= 65_536 ? config.maxFileBytes : DEFAULT_MAX_BYTES;
  let size = null;
  let warned = false;
  const warnOnce = (message) => {
    if (warned) return;
    warned = true;
    try {
      logger?.warn?.(`t085-perf-trace: ${message}`);
    } catch {
      /* logging failure must not affect tracing */
    }
  };
  const ensureDir = () => {
    fs.mkdirSync(dir, { recursive: true });
    if (size === null) {
      try {
        size = fs.statSync(file).size;
      } catch {
        size = 0;
      }
    }
  };
  return {
    write(records) {
      if (!Array.isArray(records) || records.length === 0) return;
      let payload = '';
      for (const record of records) {
        try {
          payload += `${JSON.stringify(record)}\n`;
        } catch {
          /* skip unserializable record */
        }
      }
      if (payload === '') return;
      try {
        ensureDir();
        const bytes = Buffer.byteLength(payload);
        if (size !== null && size > 0 && size + bytes > maxBytes) {
          try {
            fs.renameSync(file, `${file}.1`);
          } catch {
            /* rotation is best-effort */
          }
          size = 0;
        }
        fs.appendFileSync(file, payload);
        size = (size ?? 0) + bytes;
      } catch (error) {
        warnOnce(`write failed: ${error?.message ?? error}`);
      }
    },
  };
}

function readJsonBody(req, limit) {
  return new Promise((resolve) => {
    let size = 0;
    const chunks = [];
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      resolve(value);
    };
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        finish(null);
        try { req.destroy(); } catch { /* ignore */ }
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        finish(text === '' ? null : JSON.parse(text));
      } catch {
        finish(null);
      }
    });
    req.on('error', () => finish(null));
  });
}

function admit(webCtx, req, res) {
  const connection = typeof webCtx.get === 'function' ? webCtx.get('connection') : undefined;
  let verdict;
  try {
    verdict = connection?.admit?.(req);
  } catch {
    verdict = undefined;
  }
  if (verdict?.rejection !== undefined || verdict?.peer === undefined) {
    const status = verdict?.rejection === 401 || verdict?.rejection === 403 ? verdict.rejection : 503;
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ ok: false }));
    return false;
  }
  return true;
}

export function apply(ctx, config = {}) {
  if (config?.enabled === false) return;
  const collector = new TraceCollector();
  const writer = createWriter(config, ctx?.logger);
  const drain = () => {
    const records = collector.drain();
    if (records.length > 0) writer.write(records);
  };
  const guard = (fn) => {
    try {
      fn();
    } catch {
      /* observation failures must never affect the agent loop */
    }
    drain();
  };

  try {
    ctx.effect?.(() => () => collector.dispose(), 't085-perf-trace: collector cleanup');
  } catch {
    /* ignore */
  }

  ctx.on('session/event', (session, event) => {
    guard(() => {
      const sessionId = session?.id;
      if (typeof sessionId === 'string' && sessionId !== '') collector.noteSessionEvent(sessionId, event);
    });
  }, { global: true });

  ctx.on('agent/assistant-stream', (payload) => {
    guard(() => {
      const sessionId = payload?.agent?.session?.id;
      if (typeof sessionId === 'string' && sessionId !== '') collector.noteStreamFrame(sessionId, payload?.frame);
    });
  }, { global: true });

  ctx.on('llm/stream', (options, next) => collector.wrapLlmStream(options, next), { global: true });

  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(() => webCtx.webServer.register({
      kind: 'prefix',
      path: '/perf-trace',
      handler: async (req, res) => {
        if (!admit(webCtx, req, res)) return;
        let pathname = '';
        try {
          pathname = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
        } catch {
          pathname = '';
        }
        if (pathname === '/perf-trace/health') {
          res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
          res.end(JSON.stringify({ ok: true, enabled: true }));
          return;
        }
        if (pathname !== '/perf-trace/mark') {
          res.writeHead(404, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
          res.end(JSON.stringify({ ok: false }));
          return;
        }
        if (req.method !== 'POST') {
          res.writeHead(405, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
          res.end(JSON.stringify({ ok: false }));
          return;
        }
        const payload = await readJsonBody(req, MAX_BODY_BYTES);
        let accepted = false;
        try {
          accepted = payload !== null && collector.noteClientMarks(payload);
        } catch {
          accepted = false;
        }
        drain();
        res.writeHead(accepted ? 200 : 400, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        res.end(JSON.stringify({ ok: accepted }));
      },
    }), 't085-perf-trace: /perf-trace route');
  });
}

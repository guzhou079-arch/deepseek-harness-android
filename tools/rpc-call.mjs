#!/usr/bin/env node
/**
 * 引擎 RPC 调用器（DSH 内嵌版）
 *
 * 用法：
 *   node rpc-call.mjs <method> '<args-json>' [--arg-key request|_request|args]
 *
 * 三道门槛（见记忆 fact-engine-rpc-protocol）：
 *   ① token ← files/dsh-web.log 的最后一个 token=...
 *   ② Cookie ← GET /?token=<tok> 的 303 Set-Cookie（**不能跟随重定向**）
 *   ③ POST http://127.0.0.1:3080/api/<method>
 *      正文三层：{type:"client-request", rpcId, method, payload:{args:{<argKey>:{…}}}}
 *
 * ⚠ 不同端点 argKey 不同：session/list → `_request`；session/prompt、session/selectModel → `request`。
 */
import fs from 'node:fs';
import { DSH_HOME } from './lib/paths.cjs';

const APP = DSH_HOME.replace(/\/payload\/dshhome\/?$/, '');
const LOG_CANDIDATES = [process.env.DSH_RPC_LOG, `${APP}/dsh-web.log`, `${APP}/payload/dshhome/dsh-web.log`].filter(Boolean);
const LOG = LOG_CANDIDATES.find((p) => fs.existsSync(p));
const BASE = process.env.DSH_RPC_BASE || 'http://127.0.0.1:3080';

const [method, argsJson = '{}', ...rest] = process.argv.slice(2);
if (!method) {
  console.error('用法: node rpc-call.mjs <method> \'<args-json>\' [--arg-key request|_request|args]');
  process.exit(2);
}
const keyIdx = rest.indexOf('--arg-key');
const argKey = keyIdx >= 0 ? rest[keyIdx + 1] : (method === 'session/list' ? '_request' : 'request');

// ① token
if (!LOG) { console.error(`✗ 找不到 dsh-web.log（试过：${LOG_CANDIDATES.join(', ')}）`); process.exit(2); }
const log = fs.readFileSync(LOG, 'utf8');
const tokens = [...log.matchAll(/token=([A-Za-z0-9_-]+)/g)].map((m) => m[1]);
if (!tokens.length) { console.error('✗ 日志里没找到 token'); process.exit(2); }
const token = tokens[tokens.length - 1];

// ② cookie（手动收 303，别跟随）
const res = await fetch(`${BASE}/?token=${token}`, { redirect: 'manual' });
const setCookie = res.headers.getSetCookie?.() ?? [];
const cookie = setCookie.map((c) => c.split(';')[0]).join('; ');
if (!cookie) { console.error(`✗ 没拿到 cookie（HTTP ${res.status}）`); process.exit(2); }

// ③ POST
const body = {
  type: 'client-request',
  rpcId: `cli-${Date.now()}`,
  method,
  payload: { args: { [argKey]: JSON.parse(argsJson) } },
};
const r = await fetch(`${BASE}/api/${method}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Cookie: cookie },
  body: JSON.stringify(body),
});
const text = await r.text();
process.stdout.write(text.endsWith('\n') ? text : text + '\n');
process.exitCode = r.ok ? 0 : 1;

// Functional test for the overlay reply reader (OverlayReplyScript.js).
// Runs the generated node script against synthetic zstd session logs under a 64MB heap.
// Usage: node overlay-reply-reader.test.mjs <path-to-exported-reader.js>
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';

if (typeof zlib.zstdCompressSync !== 'function') {
  console.error('FAIL: this node has no zlib.zstd* (need the payload node >= 22.15)');
  process.exit(2);
}
const reader = process.argv[2];
if (!reader || !fs.existsSync(reader)) {
  console.error('FAIL: reader script path required');
  process.exit(2);
}

let checks = 0;
let failures = 0;
function ok(name, cond) {
  checks++;
  if (cond) console.log('ok   ' + name);
  else { failures++; console.log('FAIL ' + name); }
}
function eq(name, actual, expected) {
  ok(name + (actual === expected ? '' : ' (got ' + short(actual) + ', want ' + short(expected) + ')'),
    actual === expected);
}
function short(v) {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s === undefined ? String(v) : (s.length > 120 ? s.slice(0, 120) + '…' : s);
}

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ovl-reader-'));
const sessions = path.join(root, 'sessions');
fs.mkdirSync(sessions);

function frame(lines) {
  const text = lines.map((o) => JSON.stringify(o)).join('\n') + '\n';
  return zlib.zstdCompressSync(Buffer.from(text, 'utf8'));
}
function writeSession(group, sid, frames, mtime) {
  const dir = path.join(sessions, group, 'session-' + sid);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'session.v4.jsonl.zstd');
  fs.writeFileSync(file, Buffer.concat(frames));
  if (mtime) fs.utimesSync(file, mtime, mtime);
  return file;
}
function userMsg(text, extra) {
  return {
    type: 'user/message',
    time: 1000,
    data: Object.assign({
      source: { kind: 'user' },
      content: [{ type: 'text', text }],
    }, extra || {}),
  };
}
function runtimeContext(text) {
  return { type: 'user/message', time: 5, data: { source: { kind: 'runtime-context' }, content: [{ type: 'text', text }] } };
}
function assistantMsg(text, parts) {
  return {
    type: 'assistant/message',
    time: 2000,
    data: { message: { content: parts || [{ type: 'text', text }] } },
  };
}
function run(sid, timeout) {
  const r = spawnSync(process.execPath, ['--max-old-space-size=64', reader, sessions, sid || ''], {
    encoding: 'utf8',
    timeout: timeout || 30000,
    maxBuffer: 4 * 1024 * 1024,
  });
  if (r.error) throw r.error;
  const lines = (r.stdout || '').trim().split('\n').filter(Boolean);
  if (!lines.length) throw new Error('reader produced no output; stderr=' + (r.stderr || '').slice(0, 200));
  return JSON.parse(lines[lines.length - 1]);
}

try {
  // 1) latest user + latest assistant; runtime-context user and non-text parts ignored.
  const sid1 = '11111111-1111-4111-8111-111111111111';
  writeSession('g1', sid1, [
    frame([runtimeContext('INJECTED'), assistantMsg('old reply')]),
    frame([userMsg('hello', { content: [{ type: 'image' }, { type: 'text', text: 'hello' }] }),
      assistantMsg('', [{ type: 'reasoning', text: 'hidden' }, { type: 'text', text: 'latest reply' }])]),
  ]);
  let out = run(sid1);
  ok('normal session ok', out.ok === true);
  eq('sessionId from nested sid dir', out.sessionId, sid1);
  eq('latest user text (non-text part ignored)', out.user, 'hello');
  eq('latest assistant text (reasoning part ignored)', out.reply, 'latest reply');
  eq('userAt kept', out.userAt, 1000);
  eq('replyAt kept', out.replyAt, 2000);

  // 2) user message after an assistant reply: reply comes from the older frame.
  const sid2 = '22222222-2222-4222-8222-222222222222';
  writeSession('g2', sid2, [
    frame([assistantMsg('answer before')]),
    frame([userMsg('next question')]),
  ]);
  out = run(sid2);
  eq('user-only tail keeps older reply user', out.user, 'next question');
  eq('user-only tail keeps older reply', out.reply, 'answer before');

  // 3) sid selection must win over newest mtime; no sid falls back to newest.
  const sidOld = '33333333-3333-4333-8333-333333333333';
  const sidNew = '44444444-4444-4444-8444-444444444444';
  const t0 = new Date(Date.now() - 600000);
  const t1 = new Date();
  writeSession('g3', sidOld, [frame([userMsg('old user'), assistantMsg('old answer')])], t0);
  writeSession('g3', sidNew, [frame([userMsg('new user'), assistantMsg('new answer')])], t1);
  out = run(sidOld);
  eq('nested sid lookup returns requested session', out.sessionId, sidOld);
  eq('nested sid lookup returns requested reply', out.reply, 'old answer');
  out = run('');
  eq('no sid picks newest session', out.sessionId, sidNew);

  // 4) long text is capped; contract stays small.
  const sid4 = '55555555-5555-4555-8555-555555555555';
  writeSession('g4', sid4, [
    frame([userMsg('u'.repeat(9000)), assistantMsg('r'.repeat(9000))]),
  ]);
  out = run(sid4);
  eq('user text capped at 4000', out.user.length, 4000);
  eq('reply text capped at 4000', out.reply.length, 4000);

  // 5) long session: many earlier frames with big payloads, messages near the tail.
  //    The reader must not turn the whole file into one string; 64MB heap still passes.
  const sid5 = '66666666-6666-4666-8666-666666666666';
  const big = 'x'.repeat(1024 * 1024);
  const longFrames = [];
  for (let i = 0; i < 70; i++) {
    longFrames.push(frame([{ type: 'tool/result', time: i, data: { text: big } }]));
  }
  longFrames.push(frame([userMsg('needle user'), assistantMsg('needle reply')]));
  // 8 trailing frames without messages force a short backward scan.
  for (let i = 0; i < 8; i++) longFrames.push(frame([{ type: 'event/tick', time: 9000 + i }]));
  writeSession('g5', sid5, longFrames);
  const started = Date.now();
  out = run(sid5, 30000);
  const elapsed = Date.now() - started;
  eq('long session user found across trailing frames', out.user, 'needle user');
  eq('long session reply found', out.reply, 'needle reply');
  ok('long session finishes in bounded time (' + elapsed + 'ms)', elapsed < 15000);

  // 6) no session directory at all behaves like before.
  const emptySessions = path.join(root, 'empty-sessions');
  fs.mkdirSync(emptySessions);
  const r = spawnSync(process.execPath, [reader, emptySessions, 'ffffffff-ffff-4fff-8fff-ffffffffffff'], {
    encoding: 'utf8', timeout: 15000,
  });
  const miss = JSON.parse((r.stdout || '').trim().split('\n').pop());
  ok('missing session reports no-session-file', miss.ok === false && miss.error === 'no-session-file');
} finally {
  try { fs.rmSync(root, { recursive: true, force: true }); } catch (_) {}
}

console.log('OverlayReplyReaderTest ' + (failures === 0 ? 'ALL PASS' : 'FAILED') + ' (' + checks + ' checks)');
process.exit(failures === 0 ? 0 : 1);

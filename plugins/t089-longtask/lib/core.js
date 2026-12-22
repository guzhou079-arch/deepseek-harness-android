// t089-longtask core: persisted delivery bookkeeping, shared plan state,
// advisory file ownership and execution guards. Kept free of Cordis/DSH imports
// so offline tests and drills can run the exact production logic.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

// Tools whose lifetime is bounded by a human, another agent, or an explicit
// job wait: a fallback wall-clock deadline would abandon legitimate work.
export const DEFAULT_TIMEOUT_SKIP = [
  'ask_user_question',
  'job_output', 'job_list', 'job_kill',
  'get_goal', 'create_goal', 'update_goal',
  'present', 'ralph',
  'schedule_create', 'schedule_list', 'schedule_view', 'schedule_edit', 'schedule_cancel',
  'subagent', 'subagent_fork', 'list_agents', 'wait_agent', 'send_message',
  'interrupt_agent', 'list_subagent_models', 'workflow',
  'terminal_open', 'terminal_send', 'terminal_read', 'terminal_signal', 'terminal_close', 'terminal_list',
  'team_task_create', 'team_task_list', 'team_task_get', 'team_task_update',
  'session_send_message', 'load_workspace_dependencies', 'skill', 'cordis_inspect',
  'todo_write', 'str_replace_editor',
  'document_render', 'document_convert', 'document_recalculate',
  't089_effects', 't089_plan', 't089_scopes', 'tool_load',
];

export const DEFAULT_CONFIG = {
  enabled: true,
  stateDir: '',
  duplicateError: {
    enabled: true,
    threshold: 3,
    windowMs: 600000,
    blockRepeatedCalls: true,
  },
  timeout: {
    enabled: true,
    fallbackMs: 180000,
    overrides: {},
    skipTools: DEFAULT_TIMEOUT_SKIP,
  },
};

export const PLAN_STATUSES = ['pending', 'in_progress', 'done', 'blocked'];

export function resolveStateDir(configured) {
  if (typeof configured === 'string' && configured.trim() !== '') return path.resolve(configured.trim());
  const envDir = process.env.DSH_T089_DIR;
  if (typeof envDir === 'string' && envDir.trim() !== '') return path.resolve(envDir.trim());
  const home = process.env.DSH_HOME;
  if (typeof home === 'string' && home.trim() !== '') return path.join(home, 't089');
  return path.join(os.tmpdir(), 't089');
}

function positiveMs(value, fallback) {
  if (value === 0) return 0;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), 2147483647) : fallback;
}

export function normalizeConfig(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const dup = r.duplicateError && typeof r.duplicateError === 'object' ? r.duplicateError : {};
  const to = r.timeout && typeof r.timeout === 'object' ? r.timeout : {};
  const overrides = {};
  if (to.overrides && typeof to.overrides === 'object') {
    for (const [name, value] of Object.entries(to.overrides)) {
      const ms = positiveMs(value, 0);
      if (ms > 0) overrides[name] = ms;
    }
  }
  const threshold = Number.isInteger(dup.threshold) && dup.threshold >= 1 ? dup.threshold : 3;
  return {
    enabled: r.enabled !== false,
    stateDir: typeof r.stateDir === 'string' ? r.stateDir : '',
    duplicateError: {
      enabled: dup.enabled !== false,
      threshold,
      windowMs: positiveMs(dup.windowMs, 600000) || 600000,
      blockRepeatedCalls: dup.blockRepeatedCalls !== false,
    },
    timeout: {
      enabled: to.enabled !== false,
      fallbackMs: positiveMs(to.fallbackMs, 180000),
      overrides,
      skipTools: Array.isArray(to.skipTools)
        ? to.skipTools.filter((n) => typeof n === 'string' && n !== '')
        : DEFAULT_TIMEOUT_SKIP.slice(),
    },
  };
}

export function loadConfig({ stateDir, config = {} } = {}) {
  const dir = resolveStateDir(stateDir || config.stateDir);
  let fileConfig = {};
  try {
    fileConfig = JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8'));
  } catch {
    // Missing or malformed config falls back to defaults on purpose.
  }
  const merged = {
    ...config,
    ...fileConfig,
    duplicateError: { ...(config.duplicateError || {}), ...(fileConfig.duplicateError || {}) },
    timeout: { ...(config.timeout || {}), ...(fileConfig.timeout || {}) },
  };
  return { ...normalizeConfig(merged), stateDir: dir };
}

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

export function appendJsonLine(file, value) {
  ensureDir(path.dirname(file));
  // A torn tail left by a crash must not swallow the next record.
  let prefix = '';
  try {
    const st = fs.statSync(file);
    if (st.size > 0) {
      const fd = fs.openSync(file, 'r');
      try {
        const last = Buffer.alloc(1);
        fs.readSync(fd, last, 0, 1, st.size - 1);
        if (last[0] !== 10) prefix = '\n';
      } finally {
        fs.closeSync(fd);
      }
    }
  } catch {
    // New file: nothing to repair.
  }
  fs.appendFileSync(file, prefix + JSON.stringify(value) + '\n');
}

export function readJsonLines(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return [];
  }
  const rows = [];
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    try {
      const row = JSON.parse(line);
      if (row && typeof row === 'object') rows.push(row);
    } catch {
      // A torn final line after a crash must not invalidate earlier records.
    }
  }
  return rows;
}

export function truncateText(value, max = 2000) {
  const s = typeof value === 'string' ? value : value == null ? '' : String(value);
  return s.length > max ? s.slice(0, max) + '…' : s;
}

export function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
  const keys = Object.keys(value).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
}

export function hashArgs(args) {
  if (args === undefined) return 'none';
  return crypto.createHash('sha256').update(stableStringify(args)).digest('hex').slice(0, 16);
}

export function sessionIdOf(exec) {
  const agent = exec && exec.agent;
  return (
    (agent && agent.session && (agent.session.id || agent.session.sessionId)) ||
    (exec && (exec.sessionId || exec.session)) ||
    'default'
  );
}

export function cwdOf(exec) {
  const agent = exec && exec.agent;
  return (
    (agent && agent.session && agent.session.header && agent.session.header.cwd) ||
    (agent && agent.session && agent.session.cwd) ||
    process.cwd()
  );
}

// ── External-effect ledger ──────────────────────────────────────────────────
// Append-only JSONL: one external effect per key, reduced by replay. A failed
// or interrupted attempt stays visible so a resumed session must reconcile
// instead of blindly repeating the effect.
export class EffectsLedger {
  constructor(dir, { clock = () => Date.now() } = {}) {
    this.dir = dir;
    this.file = path.join(dir, 'effects.jsonl');
    this.clock = clock;
  }

  entries() {
    const state = new Map();
    for (const ev of readJsonLines(this.file)) {
      if (typeof ev.key !== 'string' || ev.key === '') continue;
      const prev = state.get(ev.key) || { key: ev.key, status: 'unknown' };
      if (ev.action === 'begin') {
        state.set(ev.key, {
          ...prev,
          key: ev.key,
          status: 'in_flight',
          effect: typeof ev.effect === 'string' ? ev.effect : prev.effect,
          session: ev.session,
          startedAt: ev.at,
          attempts: (prev.attempts || 0) + 1,
        });
      } else if (ev.action === 'complete') {
        state.set(ev.key, {
          ...prev,
          key: ev.key,
          status: 'done',
          result: typeof ev.result === 'string' ? ev.result : prev.result,
          session: ev.session,
          verified: ev.verified === true,
          completedAt: ev.at,
        });
      } else if (ev.action === 'fail') {
        state.set(ev.key, {
          ...prev,
          key: ev.key,
          status: 'failed',
          error: typeof ev.error === 'string' ? ev.error : prev.error,
          session: ev.session,
          failedAt: ev.at,
        });
      }
    }
    return state;
  }

  get(key) {
    return this.entries().get(key) || null;
  }

  list(limit = 20) {
    const max = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 200) : 20;
    return [...this.entries().values()]
      .sort((a, b) => String(b.completedAt || b.failedAt || b.startedAt || '').localeCompare(String(a.completedAt || a.failedAt || a.startedAt || '')))
      .slice(0, max);
  }

  begin({ key, effect = '', session = 'default', force = false }) {
    if (typeof key !== 'string' || key.trim() === '') throw new Error('key is required');
    const cur = this.get(key);
    if (cur && cur.status === 'done' && !force) {
      return { proceed: false, status: 'done', entry: cur };
    }
    if (cur && cur.status === 'in_flight' && !force) {
      return { proceed: false, status: 'in_flight', entry: cur };
    }
    const at = this.clock();
    appendJsonLine(this.file, {
      action: 'begin',
      key,
      effect: truncateText(effect, 500),
      session,
      forced: force === true,
      at,
    });
    return { proceed: true, status: 'in_flight', entry: { key, status: 'in_flight', effect, startedAt: at, attempts: (cur && cur.attempts ? cur.attempts : 0) + 1 } };
  }

  complete({ key, result = '', session = 'default', verified = false }) {
    if (typeof key !== 'string' || key.trim() === '') throw new Error('key is required');
    const cur = this.get(key);
    if (cur && cur.status === 'done' && !verified) {
      return cur;
    }
    const at = this.clock();
    appendJsonLine(this.file, {
      action: 'complete',
      key,
      result: truncateText(result, 2000),
      session,
      verified: verified === true,
      at,
    });
    return { ...(cur || {}), key, status: 'done', result: truncateText(result, 2000), verified: verified === true, completedAt: at };
  }

  fail({ key, error = '', session = 'default', verified = false }) {
    if (typeof key !== 'string' || key.trim() === '') throw new Error('key is required');
    const at = this.clock();
    appendJsonLine(this.file, {
      action: 'fail',
      key,
      error: truncateText(error, 2000),
      session,
      verified: verified === true,
      at,
    });
    const cur = this.get(key);
    return { ...(cur || {}), key, status: 'failed', error: truncateText(error, 2000), failedAt: at };
  }
}

// ── Plan persistence ────────────────────────────────────────────────────────
// Session-independent plan so a long task survives engine restarts and can be
// picked up by another session. Writes use compare-and-set on the revision.
export class PlanStore {
  constructor(dir, { clock = () => Date.now() } = {}) {
    this.dir = path.join(dir, 'plans');
    this.clock = clock;
  }

  fileFor(key) {
    const safe = String(key).replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 80);
    const digest = crypto.createHash('sha256').update(String(key)).digest('hex').slice(0, 8);
    return path.join(this.dir, `${safe}-${digest}.json`);
  }

  load(key) {
    if (typeof key !== 'string' || key.trim() === '') throw new Error('key is required');
    try {
      const plan = JSON.parse(fs.readFileSync(this.fileFor(key), 'utf8'));
      return { exists: true, ...plan };
    } catch {
      return { exists: false, key, revision: 0, steps: [], note: '' };
    }
  }

  save({ key, steps, note, cwd, session, expectedRevision }) {
    if (typeof key !== 'string' || key.trim() === '') throw new Error('key is required');
    if (!Array.isArray(steps) || steps.length === 0) throw new Error('steps must be a non-empty array');
    const clean = steps.map((step, index) => {
      if (!step || typeof step !== 'object') throw new Error(`steps[${index}] must be an object`);
      const status = step.status === undefined ? 'pending' : step.status;
      if (!PLAN_STATUSES.includes(status)) throw new Error(`steps[${index}].status is invalid: ${status}`);
      if (typeof step.id !== 'string' || step.id === '') throw new Error(`steps[${index}].id is required`);
      if (typeof step.title !== 'string' || step.title === '') throw new Error(`steps[${index}].title is required`);
      return {
        id: step.id,
        title: step.title,
        status,
        ...(typeof step.note === 'string' ? { note: truncateText(step.note, 1000) } : {}),
      };
    });
    const cur = this.load(key);
    if (expectedRevision !== undefined && expectedRevision !== cur.revision) {
      return { ok: false, conflict: true, current: cur };
    }
    const revision = (cur.revision || 0) + 1;
    const plan = {
      key,
      revision,
      cwd: typeof cwd === 'string' ? cwd : cur.cwd,
      session: session || cur.session,
      note: typeof note === 'string' ? truncateText(note, 2000) : cur.note || '',
      steps: clean,
      updatedAt: this.clock(),
    };
    ensureDir(this.dir);
    const file = this.fileFor(key);
    const tmp = file + '.tmp-' + process.pid + '-' + crypto.randomBytes(4).toString('hex');
    fs.writeFileSync(tmp, JSON.stringify(plan, null, 1));
    fs.renameSync(tmp, file);
    return { ok: true, plan: { exists: true, ...plan }, current: plan };
  }

  list({ limit = 40 } = {}) {
    let names = [];
    try {
      names = fs.readdirSync(this.dir).filter((n) => n.endsWith('.json'));
    } catch {
      return [];
    }
    const out = [];
    for (const name of names) {
      try {
        const plan = JSON.parse(fs.readFileSync(path.join(this.dir, name), 'utf8'));
        const steps = Array.isArray(plan.steps) ? plan.steps : [];
        const current = steps.find((s) => s.status !== 'done') || null;
        out.push({
          key: plan.key,
          revision: plan.revision,
          updatedAt: plan.updatedAt,
          done: steps.filter((s) => s.status === 'done').length,
          total: steps.length,
          current: current ? { id: current.id, title: current.title, status: current.status } : null,
        });
      } catch {
        // Unreadable plan files are skipped rather than breaking the listing.
      }
    }
    out.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return out.slice(0, Number.isInteger(limit) && limit > 0 ? Math.min(limit, 200) : 40);
  }
}

// ── Advisory file ownership ─────────────────────────────────────────────────
// Sessions editing one repository claim relative paths; overlapping claims by
// another owner are reported before any write happens. Advisory, like Team
// task write scopes: it detects conflicts, it does not lock the filesystem.
export class ScopeStore {
  constructor(dir, { clock = () => Date.now(), clockId } = {}) {
    this.dir = dir;
    this.file = path.join(dir, 'scopes.jsonl');
    this.clock = clock;
    this.clockId = clockId || crypto.randomBytes(3).toString('hex');
    this.seq = 0;
  }

  static normalizePath(p) {
    const s = String(p).replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
    if (s === '' || s.startsWith('/') || s.split('/').includes('..')) throw new Error(`invalid relative scope: ${p}`);
    return s;
  }

  claims() {
    const byId = new Map();
    for (const ev of readJsonLines(this.file)) {
      if (ev.action === 'claim' && typeof ev.id === 'string' && typeof ev.owner === 'string') {
        byId.set(ev.id, { id: ev.id, owner: ev.owner, task: ev.task, paths: Array.isArray(ev.paths) ? ev.paths : [], at: ev.at });
      } else if (ev.action === 'release' && typeof ev.owner === 'string') {
        if (typeof ev.id === 'string') {
          byId.delete(ev.id);
          continue;
        }
        const targets = Array.isArray(ev.paths) && ev.paths.length ? ev.paths : null;
        for (const [id, claim] of [...byId]) {
          if (claim.owner !== ev.owner) continue;
          if (targets === null) {
            byId.delete(id);
            continue;
          }
          const left = claim.paths.filter((p) => !targets.some((t) => ScopeStore.overlaps(p, t)));
          if (left.length === 0) byId.delete(id);
          else claim.paths = left;
        }
      }
    }
    return [...byId.values()];
  }

  static overlaps(a, b) {
    const x = String(a);
    const y = String(b);
    return x === y || x.startsWith(y + '/') || y.startsWith(x + '/');
  }

  claim({ owner, paths, task = '' }) {
    if (typeof owner !== 'string' || owner.trim() === '') throw new Error('owner is required');
    if (!Array.isArray(paths) || paths.length === 0) throw new Error('paths must be a non-empty array');
    const clean = [...new Set(paths.map((p) => ScopeStore.normalizePath(p)))];
    const conflicts = [];
    for (const claim of this.claims()) {
      if (claim.owner === owner) continue;
      for (const p of clean) {
        for (const q of claim.paths) {
          if (ScopeStore.overlaps(p, q)) conflicts.push({ owner: claim.owner, path: p, otherPath: q, task: claim.task || '' });
        }
      }
    }
    if (conflicts.length > 0) return { ok: false, conflicts };
    this.seq += 1;
    const id = `${this.clockId}-${this.clock()}-${this.seq}`;
    appendJsonLine(this.file, { action: 'claim', id, owner, task: truncateText(task, 200), paths: clean, at: this.clock() });
    return { ok: true, claim: { id, owner, task, paths: clean } };
  }

  release({ owner, paths, id }) {
    if (typeof owner !== 'string' || owner.trim() === '') throw new Error('owner is required');
    const clean = Array.isArray(paths) && paths.length ? paths.map((p) => ScopeStore.normalizePath(p)) : undefined;
    appendJsonLine(this.file, {
      action: 'release',
      ...(typeof id === 'string' ? { id } : {}),
      owner,
      ...(clean ? { paths: clean } : {}),
      at: this.clock(),
    });
    return { ok: true, claims: this.claims() };
  }

  list() {
    return this.claims();
  }
}

// ── Duplicate-error detection ───────────────────────────────────────────────
export function normalizeErrorText(value, max = 300) {
  const text = typeof value === 'string' ? value : value == null ? '' : String(value);
  return text
    .toLowerCase()
    .replace(/0x[0-9a-f]+/g, '0x#')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '<uuid>')
    .replace(/\d+/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function resultErrorMessage(result) {
  if (!result) return '';
  if (result.error && typeof result.error.message === 'string') return result.error.message;
  if (result.error && result.error.info && typeof result.error.info.message === 'string') return result.error.info.message;
  if (Array.isArray(result.content)) {
    return result.content
      .filter((part) => part && part.type === 'text' && typeof part.text === 'string')
      .map((part) => part.text)
      .join('\n');
  }
  if (typeof result.content === 'string') return result.content;
  return '';
}

export class DuplicateErrorTracker {
  constructor({ threshold = 3, windowMs = 600000, clock = () => Date.now() } = {}) {
    this.threshold = threshold;
    this.windowMs = windowMs;
    this.clock = clock;
    this.calls = new Map();
    this.signatures = new Map();
  }

  static callKey(session, tool, argsKey) {
    return `${session}\u0000${tool}\u0000${argsKey}`;
  }

  static signature(tool, message) {
    return `${tool}\u0000${normalizeErrorText(message)}`;
  }

  #prune(map, now) {
    for (const [key, entry] of map) {
      if (now - entry.lastAt > this.windowMs) map.delete(key);
    }
  }

  isBlocked(session, tool, argsKey) {
    const now = this.clock();
    const entry = this.calls.get(DuplicateErrorTracker.callKey(session, tool, argsKey));
    if (!entry) return { blocked: false, count: 0 };
    if (now - entry.lastAt > this.windowMs) {
      this.calls.delete(DuplicateErrorTracker.callKey(session, tool, argsKey));
      return { blocked: false, count: 0 };
    }
    return { blocked: entry.count >= this.threshold, count: entry.count };
  }

  onError(session, tool, argsKey, message) {
    const now = this.clock();
    const callKey = DuplicateErrorTracker.callKey(session, tool, argsKey);
    const sigKey = DuplicateErrorTracker.signature(tool, message);
    this.#prune(this.calls, now);
    this.#prune(this.signatures, now);
    const call = this.calls.get(callKey) || { count: 0, lastAt: now };
    call.count += 1;
    call.lastAt = now;
    this.calls.set(callKey, call);
    const sig = this.signatures.get(sigKey) || { count: 0, lastAt: now, tool };
    sig.count += 1;
    sig.lastAt = now;
    this.signatures.set(sigKey, sig);
    return {
      count: call.count,
      duplicate: sig.count >= this.threshold,
      signatureCount: sig.count,
      threshold: this.threshold,
    };
  }

  onSuccess(session, tool, argsKey) {
    this.calls.delete(DuplicateErrorTracker.callKey(session, tool, argsKey));
    for (const [sigKey, entry] of [...this.signatures]) {
      if (entry.tool === tool) this.signatures.delete(sigKey);
    }
  }

  // One blocked call clears the streak so a fixed environment can retry; a
  // still-broken loop has to fail the threshold again before the next block.
  onBlocked(session, tool, argsKey) {
    this.calls.delete(DuplicateErrorTracker.callKey(session, tool, argsKey));
  }
}

// ── Execution guard (timeout + duplicate errors) ────────────────────────────
export const TOOL_TIMEOUT_CODE = 'TOOL_TIMEOUT';
export const DUPLICATE_CODE = 'T089_DUPLICATE_ERROR';

class FallbackTimeout extends Error {
  constructor(code, timeoutMs) {
    super(`${code} after ${timeoutMs}ms`);
    this.name = 'TimeoutReason';
    this.code = code;
    this.timeoutMs = timeoutMs;
  }
}

export function resolveFallbackTimeout(tool, config, definition) {
  const timeout = config && config.timeout;
  if (!timeout || timeout.enabled === false) return undefined;
  // A tool-declared budget is already enforced by the kernel timeout policy.
  if (definition && definition.timeoutMs !== undefined) return undefined;
  if (timeout.overrides && Object.prototype.hasOwnProperty.call(timeout.overrides, tool)) {
    const ms = timeout.overrides[tool];
    return Number.isFinite(ms) && ms > 0 ? ms : undefined;
  }
  if (Array.isArray(timeout.skipTools) && timeout.skipTools.includes(tool)) return undefined;
  return Number.isFinite(timeout.fallbackMs) && timeout.fallbackMs > 0 ? timeout.fallbackMs : undefined;
}

export function timeoutToolResult(tool, timeoutMs) {
  const message = `tool "${tool}" timed out after ${timeoutMs}ms (t089 fallback timeout); the call was aborted cooperatively via its signal`;
  return {
    content: [{ type: 'text', text: `Error: ${message}` }],
    isError: true,
    error: { message, info: { name: 'ToolTimeoutError', code: TOOL_TIMEOUT_CODE } },
  };
}

export function duplicateToolResult(tool, count, threshold, windowMs) {
  const minutes = Math.max(1, Math.round(windowMs / 60000));
  const message =
    `tool "${tool}" was blocked before dispatch: the identical call already failed ${count} times ` +
    `within ${minutes} minute(s) (threshold ${threshold}). Change the arguments, fix the underlying cause, ` +
    `or verify state before retrying.`;
  return {
    content: [{ type: 'text', text: `Error: ${message}` }],
    isError: true,
    error: { message, info: { name: 'DuplicateCallError', code: DUPLICATE_CODE } },
  };
}

function appendContentNote(result, text) {
  if (!result || typeof result !== 'object') return result;
  const content = Array.isArray(result.content)
    ? [...result.content, { type: 'text', text }]
    : [...(typeof result.content === 'string' ? [{ type: 'text', text: result.content }] : []), { type: 'text', text }];
  return { ...result, content };
}

/**
 * Build the `tools/execute` wrapper. The deadline is cooperative exactly like
 * the kernel timeout policy: the signal is aborted at expiry, the tool body is
 * awaited to quiescence, and the result is rewritten as TOOL_TIMEOUT. It never
 * abandons a still-running promise, so a tool that ignores its signal is not
 * forcibly cut off.
 */
export function createExecutionWrapper({ config, tracker, onEvent = () => {} }) {
  return async function t089Execute(exec, next) {
    const tool = String((exec && exec.name) || 'unknown');
    const session = sessionIdOf(exec);
    const argsKey = hashArgs(exec && exec.arguments);
    const dup = config.duplicateError || {};
    const trackerOn = dup.enabled !== false && tracker;

    if (trackerOn && dup.blockRepeatedCalls !== false) {
      const { blocked, count } = tracker.isBlocked(session, tool, argsKey);
      if (blocked) {
        tracker.onBlocked(session, tool, argsKey);
        onEvent({ type: 'duplicate-blocked', tool, session, count });
        return duplicateToolResult(tool, count, dup.threshold, dup.windowMs);
      }
    }

    const timeoutMs = resolveFallbackTimeout(tool, config, exec && exec.definition);
    const upstream = exec && exec.signal;
    let timer;
    let timeoutCtl;
    let reason;
    if (timeoutMs !== undefined) {
      timeoutCtl = new AbortController();
      reason = new FallbackTimeout(TOOL_TIMEOUT_CODE, timeoutMs);
      timer = setTimeout(() => timeoutCtl.abort(reason), timeoutMs);
      exec.signal = upstream && typeof upstream.addEventListener === 'function'
        ? AbortSignal.any([upstream, timeoutCtl.signal])
        : timeoutCtl.signal;
    }

    let result;
    let thrown;
    try {
      result = await next();
    } catch (error) {
      thrown = error;
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      if (exec) exec.signal = upstream;
    }

    const timedOut = timeoutCtl !== undefined && timeoutCtl.signal.aborted && timeoutCtl.signal.reason === reason;
    if (timedOut) {
      if (trackerOn) tracker.onError(session, tool, argsKey, `timeout after ${timeoutMs}ms`);
      onEvent({ type: 'timeout', tool, session, timeoutMs });
      return timeoutToolResult(tool, timeoutMs);
    }
    if (thrown !== undefined) {
      if (trackerOn) tracker.onError(session, tool, argsKey, thrown && thrown.message ? thrown.message : String(thrown));
      throw thrown;
    }

    if (result && result.isError === true && trackerOn) {
      const message = resultErrorMessage(result);
      const rec = tracker.onError(session, tool, argsKey, message);
      if (rec.duplicate) {
        onEvent({ type: 'duplicate-warning', tool, session, count: rec.signatureCount, threshold: rec.threshold });
        result = appendContentNote(
          result,
          `[t089] 同一错误已在 ${Math.max(1, Math.round(dup.windowMs / 60000))} 分钟内第 ${rec.signatureCount} 次出现` +
            `（阈值 ${rec.threshold}）。先确认根因或改换参数/路径，不要原样重复同一调用。`,
        );
      }
    } else if (trackerOn) {
      tracker.onSuccess(session, tool, argsKey);
    }
    return result;
  };
}

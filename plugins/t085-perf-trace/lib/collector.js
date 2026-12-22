/**
 * Metadata-only live trace collector for the T0–T11 performance trace.
 *
 * Boundaries: the collector never stores message text, tool arguments, tool
 * results, credentials, request headers or headers of model calls. Only
 * timestamps, counts, token usage, event types, provider/model names and tool
 * names leave the kernel. Client marks arrive separately over the plugin's own
 * authenticated route and are joined by traceId.
 *
 * Trace lifecycle: one open turn per session; `turn/end` finalizes exactly one
 * record. The caller drains finished records after each kernel dispatch, so no
 * timer or background sampler is needed (a single collector owns collection).
 */
import fs from 'node:fs';
import {
  addUsage,
  cacheHitRatio,
  classifyChunk,
  deltaMs,
  isFiniteNumber,
  isVisibleText,
  normalizeUsage,
  scanStream,
} from './timeline.js';

const TRACE_ID_RE = /^[A-Za-z0-9_-]{8,80}$/;
const MAX_PENDING_CLIENT = 8;
const MAX_SESSION_CALLS = 64;
const MAX_TOOLS_PER_TURN = 200;
const PENDING_CLIENT_TTL_MS = 30_000;
const T2_BIND_WINDOW_MS = 15_000;
const MAX_SAMPLE_TOKENS = 400;

export function defaultSystemSampler() {
  const out = {};
  try {
    const mem = process.memoryUsage();
    out.rssBytes = mem.rss;
    out.heapUsedBytes = mem.heapUsed;
    out.heapTotalBytes = mem.heapTotal;
    out.externalBytes = mem.external;
  } catch {
    /* sampler failure must never affect tracing */
  }
  try {
    const cpu = process.cpuUsage();
    out.cpuUserMs = Math.round(cpu.user / 1000);
    out.cpuSystemMs = Math.round(cpu.system / 1000);
  } catch {
    /* ignore */
  }
  try {
    const status = fs.readFileSync('/proc/self/status', 'utf8');
    const match = /^Threads:\s*(\d+)/m.exec(status);
    if (match !== null) out.threads = Number(match[1]);
    const vmHwm = /^VmHWM:\s*(\d+)\s*kB/m.exec(status);
    if (vmHwm !== null) out.vmHwmBytes = Number(vmHwm[1]) * 1024;
  } catch {
    /* /proc unavailable on some platforms; leave the field out */
  }
  return out;
}

function safeShort(value, max = 160) {
  return typeof value === 'string' && value.length > 0 && value.length <= max ? value : null;
}

function sanitizeMarkTime(value, now) {
  if (!isFiniteNumber(value)) return null;
  if (value < 1_000_000_000_000) return null;
  if (value > now + 3_600_000) return null;
  return value;
}

export class TraceCollector {
  constructor(options = {}) {
    this.now = typeof options.now === 'function' ? options.now : () => Date.now();
    this.sampler = typeof options.sampler === 'function' ? options.sampler : defaultSystemSampler;
    this.traceSeq = 0;
    this.sessions = new Map();
    this.ready = [];
  }

  stateOf(sessionId) {
    let state = this.sessions.get(sessionId);
    if (state === undefined) {
      state = {
        sessionId,
        pendingInboxes: [],
        pendingClient: [],
        calls: [],
        turn: null,
        auxTitleRequests: 0,
      };
      this.sessions.set(sessionId, state);
    }
    return state;
  }

  sample() {
    try {
      const value = this.sampler();
      if (value !== null && typeof value === 'object') {
        if (JSON.stringify(value).length <= MAX_SAMPLE_TOKENS) return value;
      }
    } catch {
      /* ignore */
    }
    return undefined;
  }

  // ── client marks ──────────────────────────────────────────────────────────

  /**
   * Accept one client mark payload. `phase: 'submit'` carries T0/T1 and binds
   * a client traceId to the next kernel turn; `phase: 'final'` carries
   * T9/T10/T11 and is emitted as a separate `client-marks` record for joining.
   */
  noteClientMarks(payload) {
    if (payload === null || typeof payload !== 'object') return false;
    const traceId = typeof payload.traceId === 'string' && TRACE_ID_RE.test(payload.traceId) ? payload.traceId : null;
    const sessionId = safeShort(payload.sessionId, 160);
    if (traceId === null || sessionId === null) return false;
    const now = this.now();
    const marks = {};
    for (const node of ['T0', 'T1', 'T9', 'T10', 'T11']) {
      const raw = payload.marks && typeof payload.marks === 'object' ? payload.marks[node] : payload[node];
      const value = sanitizeMarkTime(raw, now);
      if (value !== null) marks[node] = value;
    }
    const phase = payload.phase === 'final' ? 'final' : 'submit';
    if (phase === 'submit') {
      if (marks.T0 === undefined && marks.T1 === undefined) return false;
      const state = this.stateOf(sessionId);
      const existing = state.pendingClient.find((item) => item.traceId === traceId);
      const entry = {
        traceId,
        sessionId,
        t0: marks.T0,
        t1: marks.T1 ?? marks.T0,
        receivedAt: now,
      };
      if (existing !== undefined) Object.assign(existing, entry);
      else state.pendingClient.push(entry);
      this.trimPendingClient(state);
      return true;
    }
    if (marks.T9 === undefined && marks.T10 === undefined && marks.T11 === undefined) return false;
    const record = {
      v: 1,
      kind: 'client-marks',
      traceId,
      sessionId,
      marks,
      receivedAt: now,
    };
    if (typeof payload.renderMs === 'number' && isFiniteNumber(payload.renderMs) && payload.renderMs >= 0 && payload.renderMs <= 120_000) {
      record.renderMs = Math.round(payload.renderMs * 10) / 10;
    }
    if (typeof payload.firstVisibleChars === 'number' && Number.isSafeInteger(payload.firstVisibleChars) && payload.firstVisibleChars >= 0 && payload.firstVisibleChars <= 100_000) {
      record.firstVisibleChars = payload.firstVisibleChars;
    }
    this.ready.push(record);
    return true;
  }

  trimPendingClient(state) {
    const now = this.now();
    state.pendingClient = state.pendingClient.filter((item) => now - item.receivedAt <= PENDING_CLIENT_TTL_MS);
    while (state.pendingClient.length > MAX_PENDING_CLIENT) state.pendingClient.shift();
  }

  bindClientTrace(state, t2) {
    this.trimPendingClient(state);
    if (state.pendingClient.length === 0) return undefined;
    let picked;
    for (const item of state.pendingClient) {
      const t1 = item.t1 ?? item.t0;
      if (!isFiniteNumber(t1)) continue;
      if (t1 > t2 + 5_000) continue;
      if (t2 - t1 > T2_BIND_WINDOW_MS) continue;
      if (picked === undefined || (item.t1 ?? 0) > (picked.t1 ?? 0)) picked = item;
    }
    if (picked === undefined) return undefined;
    state.pendingClient = state.pendingClient.filter((item) => item !== picked);
    return picked;
  }

  // ── llm/stream wrapper ────────────────────────────────────────────────────

  /**
   * Wrap the `llm/stream` waterfall. Returns the downstream stream unchanged
   * except for timing/classification around iteration. Auxiliary calls
   * (`purpose` set) are passed through untouched.
   */
  wrapLlmStream(options, next) {
    if (options === null || typeof options !== 'object' || options.sessionId === undefined || options.purpose !== undefined) {
      return next();
    }
    let call;
    try {
      const sessionId = String(options.sessionId);
      const state = this.stateOf(sessionId);
      call = {
        sessionId,
        provider: safeShort(options.provider, 80) ?? undefined,
        model: safeShort(options.model, 120) ?? undefined,
        t5: this.now(),
        t6: undefined,
        t7: undefined,
        t8: undefined,
        tLast: undefined,
        tEnd: undefined,
        usage: {},
        finishKind: undefined,
        chunks: 0,
        error: false,
        closed: false,
      };
      state.calls.push(call);
      while (state.calls.length > MAX_SESSION_CALLS) state.calls.shift();
    } catch {
      // Setup failures must not break the provider call; fall through unwrapped.
      return next();
    }
    let inner;
    try {
      inner = next();
    } catch (error) {
      call.error = true;
      call.tEnd = this.now();
      throw error;
    }
    if (inner === null || inner === undefined) {
      call.tEnd = this.now();
      return inner;
    }
    return this.iterateCall(call, inner);
  }

  noteChunk(call, chunk, t) {
    call.chunks += 1;
    call.tLast = t;
    if (call.t6 === undefined) call.t6 = t;
    const classified = classifyChunk(chunk);
    switch (classified.kind) {
      case 'reasoning':
        if (call.t7 === undefined) call.t7 = t;
        break;
      case 'text':
        if (classified.visible && call.t8 === undefined) call.t8 = t;
        break;
      case 'usage':
        addUsage(call.usage, classified.usage);
        break;
      case 'finish':
        call.finishKind = classified.finishKind ?? call.finishKind;
        break;
      default:
        break;
    }
  }

  async *iterateCall(call, inner) {
    try {
      for await (const chunk of inner) {
        this.noteChunk(call, chunk, this.now());
        yield chunk;
      }
    } catch (error) {
      call.error = true;
      throw error;
    } finally {
      call.closed = true;
      call.tEnd = this.now();
    }
  }

  // ── live assistant-stream frames ──────────────────────────────────────────

  noteStreamFrame(sessionId, frame, receivedAt = this.now()) {
    if (frame === null || typeof frame !== 'object') return;
    if (frame.type === 'start') {
      const state = this.stateOf(sessionId);
      const call = state.calls.find((item) => item.firstFrameAt === undefined && item.t5 <= receivedAt + 1_000);
      if (call !== undefined) call.firstFrameAt = receivedAt;
      return;
    }
    if (frame.type !== 'chunk') return;
    const state = this.sessions.get(sessionId);
    const call = state?.calls.find((item) => item.firstFrameAt !== undefined && item.dispatchLagMs === undefined);
    if (call !== undefined && isFiniteNumber(frame.time)) {
      const lag = receivedAt - frame.time;
      if (Number.isFinite(lag) && lag >= 0 && lag <= 60_000) {
        call.dispatchLagMs = Math.round(lag * 10) / 10;
      }
    }
    const turn = state?.turn;
    if (turn === undefined || turn === null) return;
    const chunk = frame.chunk && typeof frame.chunk === 'object' ? frame.chunk : null;
    if (chunk === null) return;
    const time = isFiniteNumber(frame.time) ? frame.time : receivedAt;
    if (chunk.type === 'reasoning-delta' && isFiniteNumber(time)) {
      turn.frameT7 = turn.frameT7 === undefined ? time : Math.min(turn.frameT7, time);
    } else if (chunk.type === 'text-delta' && isVisibleText(chunk.text) && isFiniteNumber(time)) {
      turn.frameT8 = turn.frameT8 === undefined ? time : Math.min(turn.frameT8, time);
    }
  }

  // ── durable session events ────────────────────────────────────────────────

  noteSessionEvent(sessionId, event) {
    if (event === null || typeof event !== 'object' || typeof event.type !== 'string') return;
    const type = event.type;
    const time = isFiniteNumber(event.time) ? event.time : this.now();
    const data = event.data !== null && typeof event.data === 'object' ? event.data : {};
    const state = this.stateOf(sessionId);

    switch (type) {
      case 'agent/inbox/spliced': {
        const inserted = Array.isArray(data.inserted) ? data.inserted : [];
        let hasUserPrompt = false;
        let sourceKind;
        for (const message of inserted) {
          if (message !== null && typeof message === 'object' && message.role === 'user') {
            hasUserPrompt = true;
            const kind = message.source?.kind;
            if (typeof kind === 'string') sourceKind = kind;
            break;
          }
        }
        if (!hasUserPrompt) return;
        if (state.turn !== null && data.target === 'next-step') {
          state.turn.steeringInputs = (state.turn.steeringInputs ?? 0) + 1;
          return;
        }
        state.pendingInboxes.push({ time, sourceKind });
        if (state.pendingInboxes.length > 8) state.pendingInboxes.shift();
        return;
      }
      case 'turn/start': {
        if (state.turn !== null) this.finalizeTurn(state, { complete: false, reason: 'turn-restarted' });
        const turnNumber = data.turn;
        let t2 = time;
        let t2Source = 'turn/start';
        const inboxIndex = state.pendingInboxes.findIndex((item) => item.time <= time && time - item.time <= 300_000);
        if (inboxIndex !== -1) {
          const picked = state.pendingInboxes[inboxIndex];
          state.pendingInboxes.splice(0, inboxIndex + 1);
          t2 = picked.time;
          t2Source = 'agent/inbox/spliced';
        }
        state.turn = {
          turn: turnNumber,
          tStart: time,
          t2,
          t2Source,
          lastContextTime: undefined,
          lastContextType: undefined,
          t4: undefined,
          t4Source: undefined,
          steps: [],
          contextEvents: [],
          usage: {},
          tools: [],
          pendingTools: new Map(),
          assistantEvents: 0,
          attemptEvents: 0,
          streamT6: undefined,
          streamT7: undefined,
          streamT8: undefined,
          streamTLast: undefined,
          streamTextChars: 0,
          streamReasoningChars: 0,
          streamToolCalls: 0,
          frameT7: undefined,
          frameT8: undefined,
          streamWindowMs: 0,
          streamFirstTime: undefined,
          systemStart: this.sample(),
          route: undefined,
          auxTitleRequests: 0,
        };
        return;
      }
      case 'system/message':
      case 'user/message': {
        if (state.turn === null) return;
        state.turn.lastContextTime = time;
        state.turn.lastContextType = type;
        state.turn.contextEvents.push({ type, time });
        if (state.turn.contextEvents.length > 64) state.turn.contextEvents.shift();
        return;
      }
      case 'request/header': {
        if (state.turn === null) return;
        const config = data.header?.config;
        if (config !== null && typeof config === 'object') {
          state.turn.route = {
            provider: safeShort(config.provider, 80) ?? undefined,
            model: safeShort(config.model, 120) ?? undefined,
            reasoningEffort: safeShort(config.reasoningEffort, 40) ?? undefined,
            toolCount: Array.isArray(data.header?.tools) ? data.header.tools.length : 0,
          };
        }
        state.turn.lastContextTime = time;
        state.turn.lastContextType = type;
        state.turn.contextEvents.push({ type, time });
        if (state.turn.contextEvents.length > 64) state.turn.contextEvents.shift();
        return;
      }
      case 'request/context': {
        if (state.turn === null) return;
        if (state.turn.route === undefined) {
          state.turn.route = {
            provider: safeShort(data.provider, 80) ?? undefined,
            model: safeShort(data.model, 120) ?? undefined,
          };
        }
        if (isFiniteNumber(data.contextWindow)) state.turn.contextWindow = data.contextWindow;
        state.turn.lastContextTime = time;
        state.turn.lastContextType = type;
        state.turn.contextEvents.push({ type, time });
        if (state.turn.contextEvents.length > 64) state.turn.contextEvents.shift();
        return;
      }
      case 'step/start': {
        if (state.turn === null) return;
        if (isFiniteNumber(data.step) && !state.turn.steps.includes(data.step)) state.turn.steps.push(data.step);
        return;
      }
      case 'assistant/message':
      case 'assistant/attempt': {
        if (state.turn === null) return;
        if (type === 'assistant/message') state.turn.assistantEvents += 1;
        else state.turn.attemptEvents += 1;
        const summary = scanStream(data.stream);
        const first = summary.firstChunkTime;
        if (first !== undefined) {
          state.turn.streamT6 = state.turn.streamT6 === undefined ? first : Math.min(state.turn.streamT6, first);
          state.turn.streamFirstTime = state.turn.streamFirstTime === undefined ? first : Math.min(state.turn.streamFirstTime, first);
        }
        if (summary.firstReasoningTime !== undefined) {
          state.turn.streamT7 = state.turn.streamT7 === undefined ? summary.firstReasoningTime : Math.min(state.turn.streamT7, summary.firstReasoningTime);
        }
        if (summary.firstVisibleTextTime !== undefined) {
          state.turn.streamT8 = state.turn.streamT8 === undefined ? summary.firstVisibleTextTime : Math.min(state.turn.streamT8, summary.firstVisibleTextTime);
        }
        if (summary.lastChunkTime !== undefined) {
          state.turn.streamTLast = state.turn.streamTLast === undefined ? summary.lastChunkTime : Math.max(state.turn.streamTLast, summary.lastChunkTime);
          if (first !== undefined && summary.lastChunkTime >= first) {
            state.turn.streamWindowMs += summary.lastChunkTime - first;
          }
        }
        state.turn.streamTextChars += summary.textChars;
        state.turn.streamReasoningChars += summary.reasoningChars;
        state.turn.streamToolCalls += summary.toolCallIds;
        if (type === 'assistant/message') {
          const usage = normalizeUsage(data.usage) ?? summary.usage;
          if (usage) addUsage(state.turn.usage, usage);
        }
        if (state.turn.route === undefined) {
          const source = data.message?.source;
          if (source !== null && typeof source === 'object') {
            state.turn.route = {
              provider: safeShort(source.provider, 80) ?? undefined,
              model: safeShort(source.model, 120) ?? undefined,
            };
          }
        }
        return;
      }
      case 'tool/call': {
        if (state.turn === null) return;
        if (state.turn.tools.length + state.turn.pendingTools.size >= MAX_TOOLS_PER_TURN) return;
        const callId = safeShort(data.callId, 160);
        const entry = {
          name: safeShort(data.name, 80) ?? 'unknown',
          step: isFiniteNumber(data.step) ? data.step : undefined,
          startedAt: time,
          durationMs: undefined,
          isError: undefined,
          resultChars: undefined,
        };
        if (callId !== null) state.turn.pendingTools.set(callId, entry);
        else state.turn.tools.push(entry);
        return;
      }
      case 'tool/result': {
        if (state.turn === null) return;
        const message = data.message;
        const callId = safeShort(message?.toolCallId, 160);
        let entry;
        if (callId !== null) {
          entry = state.turn.pendingTools.get(callId);
          if (entry !== undefined) state.turn.pendingTools.delete(callId);
        }
        if (entry === undefined) return;
        entry.durationMs = deltaMs(entry.startedAt, time) ?? undefined;
        entry.isError = message?.isError === true;
        let chars = 0;
        if (Array.isArray(message?.content)) {
          for (const block of message.content) {
            if (block !== null && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string') {
              chars += block.text.length;
            }
          }
        }
        entry.resultChars = chars;
        state.turn.tools.push(entry);
        return;
      }
      case 'session/title-llm-request': {
        state.auxTitleRequests += 1;
        if (state.turn !== null) state.turn.auxTitleRequests += 1;
        return;
      }
      case 'turn/end': {
        if (state.turn === null) return;
        const reasonKind = typeof data.reason?.kind === 'string' ? data.reason.kind : null;
        if (reasonKind === 'aborted' || reasonKind === 'error' || reasonKind === 'interrupted') {
          state.turn.endReason = reasonKind;
        }
        this.finalizeTurn(state, { complete: true, reason: reasonKind, t11: time });
        return;
      }
      default:
        return;
    }
  }

  // ── finalization ──────────────────────────────────────────────────────────

  finalizeTurn(state, { complete, reason, t11 }) {
    const turn = state.turn;
    state.turn = null;
    if (turn === null || turn === undefined) return;
    const endTime = t11 ?? this.now();
    const pendingTools = [...turn.pendingTools.values()];
    for (const entry of pendingTools) turn.tools.push(entry);
    turn.pendingTools.clear();

    // Calls that started during this turn window belong to this turn.
    const calls = [];
    const remaining = [];
    for (const call of state.calls) {
      const t5 = call.t5;
      if (isFiniteNumber(t5) && t5 >= turn.t2 - 1_000 && t5 <= endTime + 1_000) calls.push(call);
      else remaining.push(call);
    }
    state.calls = remaining;

    let t4 = turn.t4;
    let t4Source = turn.t4Source;
    if (t4 === undefined && turn.contextEvents.length > 0) {
      const firstCall = calls.reduce((min, call) => (call.t5 < min ? call.t5 : min), Infinity);
      const limit = Number.isFinite(firstCall) ? firstCall : endTime;
      for (const item of turn.contextEvents) {
        if (item.time <= limit && (t4 === undefined || item.time >= t4)) {
          t4 = item.time;
          t4Source = item.type;
        }
      }
    }

    const callT5 = calls.filter((call) => isFiniteNumber(call.t5)).reduce((min, call) => Math.min(min, call.t5), Infinity);
    const callT6 = calls.filter((call) => isFiniteNumber(call.t6)).reduce((min, call) => Math.min(min, call.t6), Infinity);
    const callT7 = calls.filter((call) => isFiniteNumber(call.t7)).reduce((min, call) => Math.min(min, call.t7), Infinity);
    const callT8 = calls.filter((call) => isFiniteNumber(call.t8)).reduce((min, call) => Math.min(min, call.t8), Infinity);

    const minOf = (...values) => {
      const finite = values.filter(isFiniteNumber);
      return finite.length > 0 ? Math.min(...finite) : undefined;
    };

    const nodes = {
      T2: turn.t2,
      T4: t4,
      T5: Number.isFinite(callT5) ? callT5 : undefined,
      T6: minOf(turn.streamT6, Number.isFinite(callT6) ? callT6 : undefined),
      T7: minOf(turn.streamT7, turn.frameT7, Number.isFinite(callT7) ? callT7 : undefined),
      T8: minOf(turn.streamT8, turn.frameT8, Number.isFinite(callT8) ? callT8 : undefined),
      T11: complete ? endTime : undefined,
    };

    // Token usage comes from durable assistant/message events when present;
    // live call usage only fills fields the durable settlement did not carry
    // (for example an attempt that never settled).
    const liveUsage = {};
    for (const call of calls) addUsage(liveUsage, call.usage);
    const tokens = {};
    for (const field of ['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'totalTokens']) {
      if (isFiniteNumber(turn.usage[field])) tokens[field] = turn.usage[field];
      else if (isFiniteNumber(liveUsage[field])) tokens[field] = liveUsage[field];
    }

    let streamWindowMs = turn.streamWindowMs;
    if (!(streamWindowMs > 0)) {
      for (const call of calls) {
        if (isFiniteNumber(call.t6) && isFiniteNumber(call.tLast) && call.tLast >= call.t6) {
          streamWindowMs += call.tLast - call.t6;
        }
      }
    }
    const outputTokens = tokens.outputTokens;
    const outputSpeedTps = outputTokens !== undefined && streamWindowMs > 0
      ? Math.round((outputTokens / (streamWindowMs / 1000)) * 10) / 10
      : undefined;

    const client = this.bindClientTrace(state, turn.t2);
    const traceId = client !== undefined
      ? client.traceId
      : `h-${String(sessionIdOf(turn, state) ?? 's').slice(0, 8)}-${turn.turn ?? 0}-${Math.round(turn.t2)}`;
    this.traceSeq += 1;

    const record = {
      v: 1,
      kind: 'host-trace',
      traceId,
      traceSource: client !== undefined ? 'client-bound' : 'host-only',
      sessionId: state.sessionId,
      turn: turn.turn,
      complete,
      endReason: reason ?? null,
      nodes,
      segments: {
        T2_T4: deltaMs(nodes.T2, nodes.T4) ?? undefined,
        T4_T5: deltaMs(nodes.T4, nodes.T5) ?? undefined,
        T5_T6: deltaMs(nodes.T5, nodes.T6) ?? undefined,
        T6_T7: deltaMs(nodes.T6, nodes.T7) ?? undefined,
        T7_T8: deltaMs(nodes.T7, nodes.T8) ?? undefined,
        T6_T8: deltaMs(nodes.T6, nodes.T8) ?? undefined,
        T8_T11: deltaMs(nodes.T8, nodes.T11) ?? undefined,
        T2_T11: deltaMs(nodes.T2, nodes.T11) ?? undefined,
      },
      t2Source: turn.t2Source,
      t4Source: t4Source ?? null,
      route: turn.route ?? null,
      steps: turn.steps.length,
      modelCalls: calls.length > 0 ? calls.length : turn.assistantEvents + turn.attemptEvents,
      settledModelEvents: { message: turn.assistantEvents, attempt: turn.attemptEvents },
      stream: {
        chunks: calls.reduce((sum, call) => sum + call.chunks, 0),
        textChars: turn.streamTextChars,
        reasoningChars: turn.streamReasoningChars,
        toolCallsInStream: turn.streamToolCalls,
        windowMs: streamWindowMs > 0 ? Math.round(streamWindowMs * 10) / 10 : undefined,
      },
      tokens,
      cacheHitRatio: cacheHitRatio(tokens) ?? undefined,
      outputSpeedTps,
      toolCalls: turn.tools.map((tool) => ({
        name: tool.name,
        step: tool.step,
        durationMs: tool.durationMs,
        isError: tool.isError,
        resultChars: tool.resultChars,
      })),
      dispatch: {
        frames: calls.filter((call) => isFiniteNumber(call.dispatchLagMs)).map((call) => call.dispatchLagMs),
        firstFrameLagMs: calls.find((call) => isFiniteNumber(call.dispatchLagMs))?.dispatchLagMs,
      },
      system: {
        start: turn.systemStart,
        end: this.sample(),
      },
      client: client !== undefined
        ? { traceId: client.traceId, t0: client.t0, t1: client.t1, receivedAt: client.receivedAt }
        : undefined,
      auxTitleRequests: turn.auxTitleRequests,
      unobservable: [
        ...(client === undefined ? ['T0', 'T1', 'T9', 'T10'] : ['T9', 'T10']),
        'T3',
        'dns',
        'connect',
        'tls',
        'browser-memory',
      ],
      sampledAt: this.now(),
    };
    this.ready.push(record);
  }

  drain() {
    return this.ready.splice(0);
  }

  dispose() {
    this.sessions.clear();
    this.ready.length = 0;
  }
}

function sessionIdOf(turn, state) {
  return state?.sessionId ?? turn?.sessionId;
}

export { deltaMs, summarizeSamples, scanStream, NODES } from './timeline.js';

export function isClientMarkShape(payload) {
  return payload !== null && typeof payload === 'object' && typeof payload.traceId === 'string' && typeof payload.sessionId === 'string';
}

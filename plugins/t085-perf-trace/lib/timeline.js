/**
 * Pure timeline helpers shared by the live trace collector and the offline
 * baseline report. No node:* imports so the same file stays usable in a bundle.
 *
 * Time units: absolute timestamps are epoch milliseconds (Date.now()), durations
 * are milliseconds. Nothing in here stores message text; only lengths and
 * timestamps are derived from streams.
 */

export const NODES = Object.freeze([
  'T0', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11',
]);

export function isVisibleText(text) {
  return typeof text === 'string' && /\S/.test(text);
}

export function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function minTime(current, candidate) {
  if (!isFiniteNumber(candidate)) return current;
  return current === undefined || candidate < current ? candidate : current;
}

function maxTime(current, candidate) {
  if (!isFiniteNumber(candidate)) return current;
  return current === undefined || candidate > current ? candidate : current;
}

function runLastTime(time0, dt) {
  let time = time0;
  if (Array.isArray(dt)) {
    for (const gap of dt) if (isFiniteNumber(gap)) time += gap;
  }
  return time;
}

const USAGE_FIELDS = [
  'inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'totalTokens',
];

export function normalizeUsage(raw) {
  if (raw === null || typeof raw !== 'object') return null;
  const out = {};
  let any = false;
  for (const field of USAGE_FIELDS) {
    const value = raw[field];
    if (isFiniteNumber(value) && value >= 0) {
      out[field] = value;
      any = true;
    }
  }
  return any ? out : null;
}

export function addUsage(target, usage) {
  if (!usage) return target;
  for (const field of USAGE_FIELDS) {
    if (isFiniteNumber(usage[field])) target[field] = (target[field] ?? 0) + usage[field];
  }
  return target;
}

function normalizedFinishKind(chunk) {
  const reason = chunk.reason;
  if (reason === null || reason === undefined) return null;
  if (typeof reason === 'string') return reason;
  if (typeof reason === 'object' && typeof reason.kind === 'string') return reason.kind;
  return null;
}

/**
 * Summarize one durable compact Assistant stream (assistant/message or
 * assistant/attempt `data.stream`) into timings, counts and usage. Message
 * content is never copied out; only lengths and timestamps are returned.
 */
export function scanStream(stream) {
  const summary = {
    firstChunkTime: undefined,
    firstReasoningTime: undefined,
    firstVisibleTextTime: undefined,
    firstToolCallTime: undefined,
    lastChunkTime: undefined,
    chunkCount: 0,
    textChars: 0,
    reasoningChars: 0,
    toolCallIds: 0,
    usage: null,
    finishKind: null,
  };
  if (!Array.isArray(stream)) return summary;
  const toolIds = new Set();
  const textDeltaIndexes = new Set();
  const reasoningDeltaIndexes = new Set();
  let lastTextBlockTime;
  let lastReasoningBlockTime;

  for (const record of stream) {
    if (record === null || typeof record !== 'object') continue;

    if (record.type === 'chunk') {
      const chunk = record.chunk && typeof record.chunk === 'object' ? record.chunk : null;
      const time = isFiniteNumber(record.time) ? record.time : undefined;
      if (time !== undefined) {
        summary.firstChunkTime = minTime(summary.firstChunkTime, time);
        summary.lastChunkTime = maxTime(summary.lastChunkTime, time);
      }
      if (chunk === null) continue;
      summary.chunkCount += 1;
      switch (chunk.type) {
        case 'block-start':
          if (chunk.blockType === 'tool-call' && time !== undefined) {
            summary.firstToolCallTime = minTime(summary.firstToolCallTime, time);
          }
          break;
        case 'block-end': {
          const block = chunk.block && typeof chunk.block === 'object' ? chunk.block : null;
          if (block === null) break;
          if (block.type === 'text' && typeof block.text === 'string') {
            lastTextBlockTime = maxTime(lastTextBlockTime, time);
            if (isVisibleText(block.text) && time !== undefined) {
              summary.firstVisibleTextTime = minTime(summary.firstVisibleTextTime, time);
            }
            if (!textDeltaIndexes.has(chunk.index)) summary.textChars += block.text.length;
          } else if (block.type === 'reasoning' && typeof block.text === 'string') {
            lastReasoningBlockTime = maxTime(lastReasoningBlockTime, time);
            if (time !== undefined) summary.firstReasoningTime = minTime(summary.firstReasoningTime, time);
            if (!reasoningDeltaIndexes.has(chunk.index)) summary.reasoningChars += block.text.length;
          } else if (block.type === 'tool-call') {
            if (typeof block.id === 'string' && block.id !== '') toolIds.add(block.id);
            else summary.toolCallIds += 1;
            if (time !== undefined) summary.firstToolCallTime = minTime(summary.firstToolCallTime, time);
          }
          break;
        }
        case 'reasoning-delta':
          if (typeof chunk.text === 'string') {
            summary.reasoningChars += chunk.text.length;
            reasoningDeltaIndexes.add(chunk.index);
          }
          if (time !== undefined) summary.firstReasoningTime = minTime(summary.firstReasoningTime, time);
          break;
        case 'text-delta':
          if (typeof chunk.text === 'string') {
            summary.textChars += chunk.text.length;
            if (isVisibleText(chunk.text)) {
              textDeltaIndexes.add(chunk.index);
              if (time !== undefined) summary.firstVisibleTextTime = minTime(summary.firstVisibleTextTime, time);
            }
          }
          break;
        case 'usage': {
          const usage = normalizeUsage(chunk.usage);
          if (usage) summary.usage = usage;
          break;
        }
        case 'finish':
          summary.finishKind = normalizedFinishKind(chunk) ?? summary.finishKind;
          break;
        default:
          break;
      }
      continue;
    }

    if (record.type === 'text-chunks' || record.type === 'reasoning-chunks') {
      const texts = Array.isArray(record.texts) ? record.texts : [];
      const dt = Array.isArray(record.dt) ? record.dt : [];
      const time0 = isFiniteNumber(record.time0) ? record.time0 : undefined;
      if (time0 === undefined) continue;
      summary.firstChunkTime = minTime(summary.firstChunkTime, time0);
      summary.lastChunkTime = maxTime(summary.lastChunkTime, runLastTime(time0, dt));
      let time = time0;
      let chars = 0;
      for (let index = 0; index < texts.length; index += 1) {
        if (index > 0) time += isFiniteNumber(dt[index - 1]) ? dt[index - 1] : 0;
        const text = texts[index];
        if (typeof text !== 'string') continue;
        chars += text.length;
        if (record.type === 'text-chunks') {
          if (isVisibleText(text)) {
            textDeltaIndexes.add(record.index);
            summary.firstVisibleTextTime = minTime(summary.firstVisibleTextTime, time);
          }
        } else {
          summary.firstReasoningTime = minTime(summary.firstReasoningTime, time);
        }
      }
      if (record.type === 'text-chunks') summary.textChars += chars;
      else summary.reasoningChars += chars;
      continue;
    }

    if (record.type === 'tool-call-chunks') {
      const args = Array.isArray(record.args) ? record.args : [];
      const dt = Array.isArray(record.dt) ? record.dt : [];
      const time0 = isFiniteNumber(record.time0) ? record.time0 : undefined;
      if (time0 === undefined) continue;
      summary.firstChunkTime = minTime(summary.firstChunkTime, time0);
      summary.firstToolCallTime = minTime(summary.firstToolCallTime, time0);
      summary.lastChunkTime = maxTime(summary.lastChunkTime, runLastTime(time0, dt));
      if (typeof record.id === 'string' && record.id !== '') toolIds.add(record.id);
      else summary.toolCallIds += 1;
      // Argument deltas are not retained; only their arrival window matters.
      void args;
    }
  }

  summary.toolCallIds += toolIds.size;
  // Fallback when a provider emitted only finalized blocks but no deltas.
  if (summary.firstReasoningTime === undefined && lastReasoningBlockTime !== undefined) {
    summary.firstReasoningTime = lastReasoningBlockTime;
  }
  if (summary.firstVisibleTextTime === undefined && lastTextBlockTime !== undefined) {
    // A text block-end without a visible delta still means visible text arrived.
    summary.firstVisibleTextTime = lastTextBlockTime;
  }
  return summary;
}

/**
 * Classify one raw StreamChunk emitted by a provider adapter (the llm/stream
 * waterfall boundary). Used for live timing without retaining content.
 */
export function classifyChunk(chunk) {
  if (chunk === null || typeof chunk !== 'object') return { kind: 'other' };
  switch (chunk.type) {
    case 'reasoning-delta':
      return {
        kind: 'reasoning',
        chars: typeof chunk.text === 'string' ? chunk.text.length : 0,
      };
    case 'text-delta':
      return {
        kind: 'text',
        visible: isVisibleText(chunk.text),
        chars: typeof chunk.text === 'string' ? chunk.text.length : 0,
      };
    case 'block-end': {
      const block = chunk.block && typeof chunk.block === 'object' ? chunk.block : null;
      if (block?.type === 'text') {
        return { kind: 'text', visible: isVisibleText(block.text), chars: typeof block.text === 'string' ? block.text.length : 0 };
      }
      if (block?.type === 'reasoning') {
        return { kind: 'reasoning', chars: typeof block.text === 'string' ? block.text.length : 0 };
      }
      if (block?.type === 'tool-call') return { kind: 'tool' };
      return { kind: 'other' };
    }
    case 'block-start':
      return chunk.blockType === 'reasoning' ? { kind: 'reasoning-start' } : { kind: 'other' };
    case 'tool-call-delta':
      return { kind: 'tool' };
    case 'usage':
      return { kind: 'usage', usage: normalizeUsage(chunk.usage) };
    case 'finish':
      return { kind: 'finish', finishKind: normalizedFinishKind(chunk) };
    default:
      return { kind: 'other' };
  }
}

/** Nearest-rank quantile on an ascending sorted array. */
export function quantileAscending(sorted, p) {
  if (!Array.isArray(sorted) || sorted.length === 0) return null;
  const rank = Math.min(sorted.length, Math.max(1, Math.ceil(p * sorted.length)));
  return sorted[rank - 1];
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

/** Median uses the average of the two middle values for even sample counts. */
export function summarizeSamples(values) {
  const xs = values.filter(isFiniteNumber).sort((a, b) => a - b);
  if (xs.length === 0) return { n: 0, min: null, median: null, p95: null, max: null, mean: null };
  const middle = Math.floor(xs.length / 2);
  const median = xs.length % 2 === 1 ? xs[middle] : (xs[middle - 1] + xs[middle]) / 2;
  const sum = xs.reduce((acc, value) => acc + value, 0);
  return {
    n: xs.length,
    min: round1(xs[0]),
    median: round1(median),
    p95: round1(quantileAscending(xs, 0.95)),
    max: round1(xs[xs.length - 1]),
    mean: round1(sum / xs.length),
  };
}

/** Positive finite delta between two absolute epoch-ms timestamps, else null. */
export function deltaMs(from, to) {
  if (!isFiniteNumber(from) || !isFiniteNumber(to)) return null;
  const value = to - from;
  return Number.isFinite(value) && value >= 0 ? value : null;
}

export function cacheHitRatio(tokens) {
  if (!tokens) return null;
  const input = isFiniteNumber(tokens.inputTokens) ? tokens.inputTokens : 0;
  const cacheRead = isFiniteNumber(tokens.cacheReadTokens) ? tokens.cacheReadTokens : 0;
  const cacheWrite = isFiniteNumber(tokens.cacheWriteTokens) ? tokens.cacheWriteTokens : 0;
  const pressure = input + cacheRead + cacheWrite;
  if (!(pressure > 0)) return null;
  return Math.round((cacheRead / pressure) * 1000) / 1000;
}

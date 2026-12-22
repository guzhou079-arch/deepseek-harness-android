// Cordis wiring for the light/full agent chain. Kernel imports are injected by
// lib/index.js so the controller can be exercised with a fake context offline.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import {
  DEFAULTS,
  SECTION_NAME,
  buildLightCard,
  classifyRoute,
  compactInstructions,
  mergeConfig,
  parseCommand,
  projectFullAssembly,
  projectLightAssembly,
  textOfContent,
} from './chain.js';

function resolveHome(deps, config) {
  if (typeof deps.home === 'string' && deps.home) return deps.home;
  if (typeof config.home === 'string' && config.home) return config.home;
  const env = deps.env || process.env;
  if (typeof env.DSH_HOME === 'string' && env.DSH_HOME) return env.DSH_HOME;
  return path.join(env.HOME || process.cwd(), 'payload', 'dshhome');
}

function sidOf(agent) {
  return agent?.session?.id || agent?.session?.sessionId || agent?.id || 'unknown';
}

function createTrace(home, rawConfig, deps) {
  const env = deps.env || process.env;
  const file = typeof rawConfig.traceFile === 'string' && rawConfig.traceFile
    ? rawConfig.traceFile
    : env.DSH_T086_TRACE_FILE || path.join(home, 't086-agent-chain.log');
  const now = deps.now || (() => Date.now());
  const write = deps.trace || ((line) => {
    try { fs.appendFileSync(file, line + '\n'); } catch { /* tracing must not affect replies */ }
  });
  return (event) => {
    try { write(JSON.stringify({ t: now(), ...event })); } catch { /* ignore */ }
  };
}

function normalizeMessage(args) {
  if (args && typeof args === 'object' && args.chain) {
    return { chain: args.chain, reason: args.reason };
  }
  return { chain: '', reason: '' };
}

export function createController(rawConfig = {}, deps = {}) {
  const defineTool = deps.defineTool || ((tool) => tool);
  const home = resolveHome(deps, rawConfig);
  const configFile = typeof rawConfig.configFile === 'string' && rawConfig.configFile
    ? (path.isAbsolute(rawConfig.configFile) ? rawConfig.configFile : path.join(home, rawConfig.configFile))
    : path.join(home, 'agent-chain.json');
  const trace = createTrace(home, rawConfig, deps);
  const states = new WeakMap();

  function liveConfig() {
    let fileConfig = {};
    try {
      const raw = JSON.parse(fs.readFileSync(configFile, 'utf8'));
      if (raw && typeof raw === 'object') fileConfig = raw;
    } catch {
      /* missing/invalid override file means "use the shipped config" */
    }
    const base = mergeConfig(DEFAULTS, rawConfig);
    return mergeConfig(mergeConfig(base, fileConfig), { configFile: undefined });
  }

  function stateFor(agent) {
    if (!agent || typeof agent !== 'object') return undefined;
    let state = states.get(agent);
    if (!state) {
      state = { mode: null, source: 'none', restriction: undefined, allowed: undefined, allowKey: undefined, cardDigest: undefined };
      states.set(agent, state);
    }
    return state;
  }

  function modeOf(agent, live) {
    const state = stateFor(agent);
    return state?.mode || live.fallbackMode || 'full';
  }

  function liftRestriction(state) {
    if (!state) return;
    if (typeof state.restriction === 'function') {
      try { state.restriction(); } catch { /* already disposed with the agent scope */ }
    }
    state.restriction = undefined;
    state.allowed = undefined;
    state.allowKey = undefined;
  }

  function applyRestriction(agent, live, state) {
    const tools = agent?.ctx?.tools;
    if (!tools || typeof tools.restrict !== 'function') return false;
    let restrictable;
    try {
      const names = typeof tools.names === 'function' ? tools.names(agent) : undefined;
      restrictable = names?.restrictable;
    } catch {
      restrictable = undefined;
    }
    if (!restrictable || typeof restrictable.has !== 'function') return false;
    const candidates = [...(live.lightTools || []), live.metaTool].filter((name) => typeof name === 'string' && name);
    const allow = [...new Set(candidates)].filter((name) => restrictable.has(name));
    // An empty allow list would silence every tool: fail open to the full set instead.
    if (allow.length === 0) return false;
    if (allow.length === restrictable.size) return false;
    const key = allow.join(',');
    if (state.restriction && state.allowKey === key) return true;
    liftRestriction(state);
    try {
      state.restriction = tools.restrict({ allow });
      state.allowed = allow;
      state.allowKey = key;
      return true;
    } catch (error) {
      trace({ ev: 'restrict-fail', sid: sidOf(agent), msg: String(error?.message || error) });
      return false;
    }
  }

  function setMode(agent, mode, source, live, reason) {
    const state = stateFor(agent);
    if (!state) return;
    state.mode = mode;
    state.source = source;
    if (!live.enabled || mode !== 'light') liftRestriction(state);
    else applyRestriction(agent, live, state);
    trace({
      ev: 'mode',
      sid: sidOf(agent),
      mode,
      source,
      reason,
      tools: state.allowed ? state.allowed.length : 'all',
    });
  }

  function ensureRestriction(agent, live, state) {
    if (state.mode === 'light') applyRestriction(agent, live, state);
    else liftRestriction(state);
  }

  function classifyMessage(agent, state, message, live) {
    const text = textOfContent(message?.content);
    const cmd = parseCommand(text, live.commandPrefix);
    if (cmd) return { chain: cmd.chain, reason: 'explicit' };
    const route = classifyRoute(text, live);
    if (state.mode === 'full' && route.chain === 'light' && live.stickyFull) {
      return { chain: 'full', reason: 'sticky-full' };
    }
    return route;
  }

  function onInboxInserted(payload) {
    try {
      const agent = payload?.agent;
      const message = payload?.message;
      if (!agent) return;
      const live = liveConfig();
      const state = stateFor(agent);
      if (!live.enabled) {
        liftRestriction(state);
        state.mode = null;
        return;
      }
      const kinds = Array.isArray(live.userKinds) ? live.userKinds : ['user'];
      if (!message || !kinds.includes(message.source?.kind)) return;
      const route = classifyMessage(agent, state, message, live);
      setMode(agent, route.chain, route.reason === 'explicit' ? 'command' : 'heuristic', live, route.reason);
    } catch (error) {
      trace({ ev: 'insert-error', msg: String(error?.message || error) });
    }
  }

  function onStatus(payload) {
    try {
      if (payload?.status !== 'running') return;
      const agent = payload.agent;
      if (!agent) return;
      const live = liveConfig();
      const state = stateFor(agent);
      if (!live.enabled) {
        liftRestriction(state);
        state.mode = null;
        return;
      }
      if (state.mode === null) return; // unknown session keeps the fallback (full) until a human message classifies it
      ensureRestriction(agent, live, state);
    } catch (error) {
      trace({ ev: 'status-error', msg: String(error?.message || error) });
    }
  }

  async function onPreStep(payload, next) {
    const decision = await next();
    try {
      if (!decision || decision.kind === 'reject') return decision;
      const agent = payload?.agent;
      if (!agent) return decision;
      const live = liveConfig();
      const state = stateFor(agent);
      if (!live.enabled || modeOf(agent, live) !== 'light') return decision;
      const opts = live.lightInstructions || {};
      const messages = Array.isArray(decision.messages) ? decision.messages : [];
      const kept = [];
      const digestParts = [];
      let droppedCatalog = 0;
      let droppedInstructions = 0;
      for (const message of messages) {
        const kind = message?.source?.kind;
        if (kind === 'skill-catalog') { droppedCatalog += 1; continue; }
        if (kind === 'agent-instructions') {
          if (opts.mode === 'keep') { kept.push(message); continue; }
          if (opts.mode === 'drop') { droppedInstructions += 1; continue; }
          const result = compactInstructions(textOfContent(message.content), opts);
          if (result.action === 'compact') {
            digestParts.push(result.text);
            droppedInstructions += 1;
            continue;
          }
          if (result.action === 'keep') { kept.push(message); continue; }
          droppedInstructions += 1;
          continue;
        }
        kept.push(message);
      }
      if (digestParts.length > 0) {
        const card = buildLightCard(digestParts.join('\n\n'), live);
        const digest = createHash('sha1').update(card).digest('hex');
        // The compact card is logged once per content; repeated steps must not
        // append duplicate instruction messages to the durable history.
        if (state.cardDigest !== digest) {
          state.cardDigest = digest;
          kept.push({
            id: randomUUID(),
            role: 'user',
            source: { kind: 't086-light-instructions' },
            content: [{ type: 'text', text: card }],
          });
        }
      }
      if (droppedCatalog || droppedInstructions) {
        trace({
          ev: 'pre-step',
          sid: sidOf(agent),
          droppedCatalog,
          droppedInstructions,
          card: digestParts.length > 0 ? 1 : 0,
        });
      }
      return { ...decision, messages: kept };
    } catch (error) {
      trace({ ev: 'pre-step-error', msg: String(error?.message || error) });
      return decision;
    }
  }

  async function onSystemAssemble(assembly, context, next) {
    let out = assembly;
    if (typeof next === 'function') {
      try { out = await next(); } catch { out = assembly; }
    }
    try {
      const agent = context?.agent;
      const live = liveConfig();
      if (!agent) return out;
      const state = stateFor(agent);
      if (!live.enabled) {
        liftRestriction(state);
        return out;
      }
      const mode = modeOf(agent, live);
      if (mode !== 'light') return projectFullAssembly(out);
      let allowed;
      if (state.restriction && Array.isArray(state.allowed)) {
        allowed = state.allowed;
      } else {
        // Restriction unavailable: every tool stays declared, so keep every tool guidance too.
        allowed = new Set();
        for (const section of out.sections || []) {
          if (section.name.startsWith('tool:')) allowed.add(section.name.slice(5));
        }
        allowed = [...allowed];
      }
      const projected = projectLightAssembly(out, live, allowed);
      trace({
        ev: 'assemble',
        sid: sidOf(agent),
        mode,
        droppedSections: projected.droppedSections.length,
        contexts: (projected.assembly.contexts || []).length,
      });
      return projected.assembly;
    } catch (error) {
      trace({ ev: 'assemble-error', msg: String(error?.message || error) });
      return out;
    }
  }

  function registerTool(ctx) {
    const base = mergeConfig(DEFAULTS, rawConfig);
    const name = base.metaTool || 'agent_chain';
    const tool = defineTool({
      name,
      description: '切换当前会话的 Agent 执行链路。chain="full" 切到完整链路（全部工具、完整系统提示与完整指令，下一步生效，历史保留）；chain="light" 切回轻量链路。轻量链路下遇到需要文件/命令/编程/办公/自动化/手机操作/长任务时调用它。',
      parameters: {
        chain: { type: 'string', required: true, description: '目标链路：full 或 light' },
        reason: { type: 'string', description: '为什么需要切换，简短一句' },
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: { text: { type: 'string', required: true } },
        },
        render: (_args, value) => [{ type: 'text', text: value.text }],
      },
      async execute(args, exec) {
        const agent = exec?.agent;
        const wanted = normalizeMessage(args);
        if (!agent) return { text: '当前没有可切换的会话。' };
        if (wanted.chain !== 'full' && wanted.chain !== 'light') {
          return { text: 'chain 只能是 "full" 或 "light"。' };
        }
        const live = liveConfig();
        if (!live.enabled) {
          return { text: '链路切换插件未启用，当前按完整链路执行。' };
        }
        setMode(agent, wanted.chain, 'tool', live, wanted.reason || 'tool');
        return {
          text: wanted.chain === 'full'
            ? '已切换到完整链路：下一步起恢复全部工具、完整系统提示与完整指令；当前会话历史保留。'
            : '已切换到轻量链路：下一步起只声明轻量工具，指令按轻量卡片下发。',
        };
      },
    });
    ctx.tools.register(tool);
    return tool;
  }

  function apply(ctx) {
    const live = liveConfig();
    if (live.enabled) {
      trace({ ev: 'apply', enabled: true, metaTool: live.metaTool });
    }
    registerTool(ctx);
    ctx.on('agent/inbox/inserted', onInboxInserted);
    ctx.on('agent/status', onStatus);
    ctx.on('agent/pre-step', onPreStep, { global: true, prepend: true });
    ctx.on('system-prompt/assemble', onSystemAssemble, { global: true, prepend: true });
  }

  return {
    apply,
    // Exposed for tests/measurement only.
    _internal: { liveConfig, stateFor, setMode, applyRestriction, liftRestriction, modeOf, onInboxInserted, onStatus, onPreStep, onSystemAssemble, configFile },
  };
}

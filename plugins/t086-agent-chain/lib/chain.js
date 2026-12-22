// Pure routing/context logic for the light/full agent chain.
// Kept free of kernel imports so it can be tested and measured offline.

export const SECTION_NAME = 't086:chain';
export const SECTION_ORDER = 400;

export const DEFAULTS = {
  enabled: true,
  // Sessions with no classified user message (scheduled jobs, subagents, IM relays)
  // keep the full tool set; only an explicit human message earns the light chain.
  fallbackMode: 'full',
  stickyFull: true,
  lightTools: ['web_search', 'web_fetch', 'ask_user_question'],
  metaTool: 'agent_chain',
  userKinds: ['user'],
  commandPrefix: '/t086',
  dropSectionPatterns: [
    'team:*',
    'context:file-reference',
    'mcp:*',
    'mcp-resource-servers',
    'ui:*',
    'harness:source',
    'app:*',
  ],
  keepContextPrefixes: ['working-directory', 'sandbox:policy', 'approval:policy'],
  lightInstructions: {
    // compact: when keepHeadings lists section titles, keep only those sections and
    // drop the rest of the static instructions. Default empty so nothing is dropped
    // until a profile opts in; missing headings fail open (keep the full text).
    mode: 'compact',
    keepHeadings: [],
    maxBytes: 6000,
    fallback: 'keep',
  },
  trace: true,
};

const FULL_PATTERNS = [
  ['coding', /(写|改|修|重构|调试|跑|执行|新建|创建|删除|移除|重命名|编辑|打开).{0,8}(代码|文件|目录|文件夹|脚本|项目|仓库|函数|类|配置|json|yaml|yml|js|ts|py|java|sh|apk|patch|markdown)|写代码|编程|写个|脚本|报错|异常|堆栈|编译|构建|打包|部署|npm|pnpm|git\b|commit|终端|命令行|\bshell\b|\bbash\b|\badb\b|python|node\s|依赖|单测|测试|debug|bug|refactor|实现|开发|修复|排查/i],
  ['files', /(读取|写入|保存到|另存为|导出|导入|合并|拆分|转换|整理|分析).{0,8}(文件|表格|文档|数据|日志|文件夹|目录)|[a-z0-9_-]+\.(js|ts|mjs|cjs|json|md|xlsx|docx|pptx|csv|pdf|zip|apk|sh|java|kt)\b|\/(sdcard|data|storage)\/|~?\//i],
  ['office', /(表格|excel|xlsx|word|docx|ppt|pptx|幻灯片|演示文稿|csv|排版|公文)/i],
  ['automation', /(自动化|定时|提醒我|闹钟|每天|每周|循环|任务队列|定时任务|\bcron\b|schedule|轮询|守护)/i],
  ['phone', /(手机|安卓|android|无障碍|虚拟屏|点击|滑动|截图|屏幕|打开.{0,4}(app|应用)|微信|支付宝|淘宝|qq|通知|验证码|剪贴板|\bnfc\b)/i],
  ['longtask', /(规划|计划|分步|拆解|深度研究|调研|多轮|持续|审计|审查|评测|复验|分析一下这个|帮我做.{0,6}(系统|平台|工具|插件)|长任务|workflow|子代理|subagent|并行|批量)/i],
];

// Pure knowledge questions may mention a technical word without needing any tool.
const PURE_QUESTION_RE = /(什么是|是什么|为什么|怎么理解|是什么意思|什么意思|介绍一下|解释一下|区别|原理|科普|讲讲|说说|聊聊|历史|定义|啥是)/;
const ACTION_VERB_RE = /(帮我|请|写|改|做|生成|运行|执行|操作|查一下|搜索|搜一下|下载|安装|配置|部署|打开|创建|删除|保存|导出|发送)/;

function globToRegExp(pattern) {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp('^' + escaped + '$');
}

export function mergeConfig(base, override) {
  const out = { ...base };
  if (!override || typeof override !== 'object') return out;
  for (const [key, value] of Object.entries(override)) {
    if (value === undefined) continue;
    if (key === 'lightInstructions' && value && typeof value === 'object') {
      out.lightInstructions = { ...base.lightInstructions, ...value };
    } else {
      out[key] = value;
    }
  }
  return out;
}

export function textOfContent(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .filter((block) => block && block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('\n');
}

/** Parse an explicit chain command. Only a whole-message command counts. */
export function parseCommand(text, prefix = DEFAULTS.commandPrefix) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return undefined;
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const p = new RegExp(`^${escaped}(?:\\s+|[:：])(full|light)\\s*$`, 'i').exec(trimmed);
  if (p) return { chain: p[1].toLowerCase(), explicit: true };
  if (/^(请)?(切到|切换到|用|走)?(完整链路|轻量链路|full|light)(模式|链路)?[。.!！]?$/i.test(trimmed)) {
    return { chain: /完整|full/i.test(trimmed) ? 'full' : 'light', explicit: true };
  }
  return undefined;
}

/**
 * Route a human message to light or full. A full-trigger word inside a plain
 * knowledge question stays light; anything that names an operation goes full.
 */
export function classifyRoute(text, config = DEFAULTS) {
  const raw = String(text || '').trim();
  if (!raw) return { chain: config.fallbackMode || 'full', reason: 'empty' };
  const cmd = parseCommand(raw, config.commandPrefix);
  if (cmd) return { chain: cmd.chain, reason: 'explicit' };
  for (const [name, re] of FULL_PATTERNS) {
    if (re.test(raw)) {
      const pureQuestion = PURE_QUESTION_RE.test(raw) && !ACTION_VERB_RE.test(raw);
      if (!pureQuestion) return { chain: 'full', reason: `full-trigger:${name}` };
    }
  }
  return { chain: 'light', reason: 'default-light' };
}

/**
 * Keep only the requested markdown headings of injected workspace instructions.
 * Returns { action: 'keep' } when nothing matched so the caller can fail open.
 */
export function compactInstructions(text, opts = {}) {
  const options = { ...DEFAULTS.lightInstructions, ...opts };
  const mode = options.mode || 'compact';
  if (mode === 'keep') return { action: 'keep' };
  if (mode === 'drop') return { action: 'drop' };
  const source = String(text || '');
  if (!source.trim()) return { action: 'drop' };
  const lines = source.split('\n');
  const keep = new Set((options.keepHeadings || []).map((h) => String(h).trim()).filter(Boolean));
  const pieces = [];
  let current = { heading: null, lines: [] };
  const flush = () => {
    if (current.heading === null) {
      if (current.lines.length) pieces.push({ heading: null, text: current.lines.join('\n') });
      return;
    }
    if (keep.has(current.heading)) {
      pieces.push({ heading: current.heading, text: ['## ' + current.heading, ...current.lines].join('\n') });
    }
  };
  for (const line of lines) {
    const m = /^##\s+(.+?)\s*$/.exec(line);
    if (m) {
      flush();
      current = { heading: m[1], lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  flush();
  const matched = pieces.some((piece) => piece.heading !== null);
  if (!matched) {
    if (options.fallback === 'drop') return { action: 'drop' };
    return { action: 'keep' };
  }
  let out = pieces.map((piece) => piece.text.trim()).filter(Boolean).join('\n\n');
  const maxBytes = Number.isFinite(options.maxBytes) && options.maxBytes > 0 ? options.maxBytes : 0;
  if (maxBytes > 0 && Buffer.byteLength(out, 'utf8') > maxBytes) {
    let cut = out;
    while (Buffer.byteLength(cut, 'utf8') > maxBytes - 64 && cut.length > 0) {
      cut = cut.slice(0, Math.max(0, Math.floor(cut.length * 0.9)));
    }
    out = cut.replace(/\s+$/, '') + '\n\n（轻量链路过长，其余按需召回）';
  }
  return { action: 'compact', text: out };
}

export function buildLightNotice(config = DEFAULTS) {
  const tools = (config.lightTools || []).filter(Boolean);
  const list = tools.length ? tools.join(' / ') : '无';
  const meta = config.metaTool || 'agent_chain';
  return [
    '【轻量链路】当前回合按轻量链路执行，只声明了少量工具（' + list + '）。',
    '闲聊、问答、简单查询直接回答；需要联网核实就用 web_search/web_fetch，不要编造最新事实。',
    '如果任务实际需要读写文件、运行命令、编程、处理办公文档、自动化、手机操作或长任务，立即调用 ' + meta
      + ' 工具并传 chain: "full"（可附 reason）；下一步会恢复全部工具和完整上下文，当前会话历史保留。',
    '不要假装完成当前工具做不到的事，也不要跳过必要搜索、验证或权限检查。',
  ].join('\n');
}

export function buildLightCard(compactedText, config = DEFAULTS) {
  return [
    '（轻量链路下发的精简指令卡：只保留常驻身份与最近状态；规则/记忆索引未常驻，按需召回或切完整链路后再下发。）',
    '',
    String(compactedText || '').trim(),
  ].join('\n');
}

export function matchSectionPattern(name, patterns) {
  for (const pattern of patterns || []) {
    try {
      if (globToRegExp(pattern).test(name)) return true;
    } catch {
      /* a malformed pattern must not drop anything */
    }
  }
  return false;
}

export function keepContext(name, config = DEFAULTS) {
  const prefixes = config.keepContextPrefixes || [];
  return prefixes.some((prefix) => name === prefix || name.startsWith(prefix + ':') || name.startsWith(prefix));
}

function toolSectionName(sectionName) {
  return sectionName.startsWith('tool:') ? sectionName.slice(5) : null;
}

export function shouldDropSection(section, config, allowedTools) {
  if (!section || section.name === SECTION_NAME) return false;
  const tool = toolSectionName(section.name);
  if (tool !== null) return !allowedTools.has(tool);
  return matchSectionPattern(section.name, config.dropSectionPatterns);
}

/** Project an assembled prompt into the light chain: drop heavy sections, keep persona/identity. */
export function projectLightAssembly(assembly, config, allowedToolNames) {
  const allowed = new Set(allowedToolNames || []);
  const notice = buildLightNotice(config);
  const dropped = [];
  const sections = (assembly.sections || []).map((section) => {
    if (section.name === SECTION_NAME) {
      return { ...section, text: notice, order: SECTION_ORDER, interpolate: false };
    }
    if (shouldDropSection(section, config, allowed)) {
      dropped.push(section.name);
      // Empty text (not removal) lets the kernel admit a retirement notice instead of keeping stale text.
      return { ...section, text: '' };
    }
    return section;
  });
  if (!sections.some((section) => section.name === SECTION_NAME)) {
    sections.push({ name: SECTION_NAME, order: SECTION_ORDER, text: notice, interpolate: false });
  }
  const contexts = (assembly.contexts || []).filter((entry) => keepContext(entry.name, config));
  return {
    assembly: { ...assembly, sections, contexts },
    droppedSections: dropped,
  };
}

/** Full chain keeps every section; the chain notice is retired with empty text. */
export function projectFullAssembly(assembly) {
  const sections = (assembly.sections || []).map((section) => (
    section.name === SECTION_NAME
      ? { ...section, text: '', order: SECTION_ORDER, interpolate: false }
      : section
  ));
  if (!sections.some((section) => section.name === SECTION_NAME)) {
    sections.push({ name: SECTION_NAME, order: SECTION_ORDER, text: '', interpolate: false });
  }
  return { ...assembly, sections };
}

export function summarizeAssembly(assembly, tools) {
  const sectionBytes = (assembly.sections || []).reduce((sum, section) => sum + Buffer.byteLength(String(section.text || ''), 'utf8'), 0);
  const contextBytes = (assembly.contexts || []).reduce((sum, entry) => sum + Buffer.byteLength(String(entry.text || ''), 'utf8'), 0);
  const toolBytes = Array.isArray(tools) ? Buffer.byteLength(JSON.stringify(tools), 'utf8') : 0;
  return {
    sections: (assembly.sections || []).length,
    sectionBytes,
    contexts: (assembly.contexts || []).length,
    contextBytes,
    tools: Array.isArray(tools) ? tools.length : 0,
    toolBytes,
    totalBytes: sectionBytes + contextBytes + toolBytes,
  };
}

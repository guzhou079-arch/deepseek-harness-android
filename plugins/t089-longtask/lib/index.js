// t089-longtask host plugin: long-task delivery guards on top of the kernel
// tool pipeline. Source lives in plugins/t089-longtask; the plugin only wraps
// the public `tools/execute` waterfall and registers three bookkeeping tools.
import { defineTool } from '@deepseek-ai/dsh-tools';
import {
  EffectsLedger,
  PlanStore,
  ScopeStore,
  DuplicateErrorTracker,
  createExecutionWrapper,
  loadConfig,
  cwdOf,
  sessionIdOf,
} from './core.js';

export const name = 't089-longtask';
export const inject = ['tools', 'systemPrompt'];

const TEXT_OUTPUT = {
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: { text: { type: 'string', required: true } },
  },
  render: (_args, value) => [{ type: 'text', text: value.text }],
};

const SYSTEM_GUIDANCE = `长任务纪律（t089）：
- 任何会产生外部后果的操作（发送消息、下单/付款、删除、发布、提交推送、写外部系统）先调用 t089_effects 的 begin(key, effect)，完成后 complete(key, result) 或 fail(key, error)。同一 key 已完成时不要重复执行，直接复用记录结果；状态为 in_flight 说明结果未确认，恢复后先核实外部真实状态，再 complete(verified=true) 或 fail，再决定是否重做。
- 长任务用 t089_plan（或 todo_write）维护步骤状态；恢复或并行会话保存时带 expectedRevision，冲突先合并当前计划。
- 多会话改同一仓库时先 t089_scopes claim 互不重叠的路径（目录前缀即可），遇到冲突换路径或等对方 release；合并按文件所有权收口，需要隔离时用独立 worktree。
- 同一工具同一参数的调用连续失败达到阈值会被阻断，此时改参数、换路径或先修根因，不要原样重试。`;

export function apply(ctx, config = {}) {
  const cfg = loadConfig({ config });
  if (!cfg.enabled) return;

  const { stateDir } = cfg;
  const clock = () => Date.now();
  const effects = new EffectsLedger(stateDir, { clock });
  const plans = new PlanStore(stateDir, { clock });
  const scopes = new ScopeStore(stateDir, { clock });
  const tracker = new DuplicateErrorTracker({ ...cfg.duplicateError, clock });

  const emit = (event) => {
    try {
      ctx.logger?.debug?.('t089-longtask', JSON.stringify(event));
    } catch {
      // Logging must never affect tool execution.
    }
  };

  ctx.effect(() => ctx.tools.register(defineTool({
    name: 't089_effects',
    description:
      '外部影响操作的幂等账本。会产生外部后果、重试或会话恢复后可能重复的动作（发送消息、下单/付款、删除、发布、提交、写外部系统等），执行前先 begin(key, effect)，成功后再 complete(key, result)。' +
      '同一 key 已完成时 begin 不再放行并返回记录结果；状态 in_flight 表示上次结果未确认，先核实外部真实状态再 complete(verified) 或 fail。action=check 只查状态，action=list 列最近记录。',
    parameters: {
      action: { type: 'string', required: true, enum: ['check', 'begin', 'complete', 'fail', 'list'], description: '要做的账本操作。' },
      key: { type: 'string', description: '稳定的幂等键（如 "send:weekly-report:2026-12-21"）；check/begin/complete/fail 必填。' },
      effect: { type: 'string', description: '外部影响说明，如「发送邮件给某人」「删除 X」。' },
      result: { type: 'string', description: 'complete 时的结果摘要，供恢复后直接复用。' },
      error: { type: 'string', description: 'fail 时的失败原因。' },
      verified: { type: 'boolean', description: '完成或标记失败前是否已核实外部真实状态（恢复后的调和路径应传 true）。' },
      force: { type: 'boolean', description: 'begin 时强制重开；仅当已确认外部未生效时使用。' },
      limit: { type: 'integer', description: 'list 返回条数上限。' },
    },
    output: TEXT_OUTPUT,
    isConcurrencySafe: (args) => args && (args.action === 'check' || args.action === 'list'),
    async execute(args, exec) {
      const session = sessionIdOf(exec);
      const key = typeof args.key === 'string' ? args.key.trim() : '';
      const needKey = ['check', 'begin', 'complete', 'fail'];
      if (needKey.includes(args.action) && key === '') throw new Error('key is required for action=' + args.action);
      if (args.action === 'check') {
        const entry = effects.get(key);
        return {
          text: entry
            ? `状态：${entry.status}。${entry.status === 'done' ? '已完成，结果：' + (entry.result || '（无摘要）') + '。不要重复执行。' : entry.status === 'in_flight' ? '进行中/未确认：先核实外部真实状态，再 complete 或 fail。' : '上次失败：' + (entry.error || '（无原因）') + '；确认未生效后才可重新 begin。'}`
            : `状态：not_found（key=${key}）。尚无执行记录，可以 begin 后执行。`,
        };
      }
      if (args.action === 'begin') {
        const res = effects.begin({ key, effect: args.effect || '', session, force: args.force === true });
        if (!res.proceed) {
          return {
            text: res.status === 'done'
              ? `已存在完成记录，未放行重复执行。结果：${res.entry.result || '（无摘要）'}。直接把该结果当作本次执行结果，不要再次产生同样外部影响。`
              : `该 key 上次执行后未确认完成（in_flight）。先核实外部真实状态：已生效则 complete(verified=true)，未生效则 fail(verified=true) 后再 begin，不要盲目重跑。`,
          };
        }
        return {
          text: `已登记并放行（key=${key}）。${res.entry && res.entry.attempts > 1 ? '注意：这是该键的再次尝试，确认过外部状态未生效。' : '执行完成后调用 complete 记录结果；失败则 fail。'}`,
        };
      }
      if (args.action === 'complete') {
        const entry = effects.complete({ key, result: args.result || '', session, verified: args.verified === true });
        return { text: `已记录完成（key=${key}，结果：${entry.result || '（无摘要）'}）。` };
      }
      if (args.action === 'fail') {
        effects.fail({ key, error: args.error || '', session, verified: args.verified === true });
        return { text: `已记录失败（key=${key}）：${args.error || '（无原因）'}。` };
      }
      const rows = effects.list(args.limit);
      return {
        text: rows.length === 0
          ? '账本为空。'
          : '最近的外部影响记录：\n' + rows.map((e) => `- ${e.key} [${e.status}] ${e.effect || ''}${e.result ? ' => ' + e.result : ''}${e.error ? ' ! ' + e.error : ''}`).join('\n'),
      };
    },
  })), 't089-longtask.t089_effects');

  ctx.effect(() => ctx.tools.register(defineTool({
    name: 't089_plan',
    description:
      '跨会话、跨重启的持久计划。save 整表替换 steps 并递增 revision（带 expectedRevision 时做比较交换，冲突返回当前计划，先合并再重存）；load 读取计划并指出当前未完成步骤；list 列出最近计划。用于长任务、中断恢复与交接。',
    parameters: {
      action: { type: 'string', required: true, enum: ['save', 'load', 'list'], description: '计划操作。' },
      key: { type: 'string', description: '计划键（如 "t089:repo-task"）；save/load 必填。' },
      steps: {
        type: 'array',
        description: 'save 时的完整步骤表（整表替换）；每步包含 id、title、status（pending/in_progress/done/blocked）与可选 note。',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            id: { type: 'string', required: true, description: '步骤稳定 id。' },
            title: { type: 'string', required: true, description: '步骤标题。' },
            status: { type: 'string', enum: ['pending', 'in_progress', 'done', 'blocked'], description: '步骤状态，默认 pending。' },
            note: { type: 'string', description: '可选备注/交接信息。' },
          },
        },
      },
      note: { type: 'string', description: '计划级备注（当前工作、阻塞、下一步）。' },
      expectedRevision: { type: 'integer', description: 'save 时的比较交换版本号，来自 load/list。' },
      limit: { type: 'integer', description: 'list 返回条数上限。' },
    },
    output: TEXT_OUTPUT,
    isConcurrencySafe: (args) => args && (args.action === 'list' || args.action === 'load'),
    async execute(args, exec) {
      const key = typeof args.key === 'string' ? args.key.trim() : '';
      if (args.action === 'load') {
        if (key === '') throw new Error('key is required for action=load');
        const plan = plans.load(key);
        if (!plan.exists) return { text: `没有计划（key=${key}）。` };
        const current = plan.steps.find((s) => s.status !== 'done') || null;
        return {
          text:
            `计划 ${plan.key}（revision ${plan.revision}，更新于 ${new Date(plan.updatedAt).toISOString()}，cwd=${plan.cwd || '（未记录）'}）\n` +
            plan.steps.map((s) => `- [${s.status}] ${s.id}: ${s.title}${s.note ? ' — ' + s.note : ''}`).join('\n') +
            `\n当前步骤：${current ? `${current.id}: ${current.title} (${current.status})` : '全部完成'}` +
            (plan.note ? `\n备注：${plan.note}` : '') +
            `\n下一步：用 expectedRevision=${plan.revision} 保存更新后的步骤。`,
        };
      }
      if (args.action === 'save') {
        if (key === '') throw new Error('key is required for action=save');
        const res = plans.save({
          key,
          steps: args.steps,
          note: args.note,
          cwd: cwdOf(exec),
          session: sessionIdOf(exec),
          expectedRevision: args.expectedRevision,
        });
        if (!res.ok && res.conflict) {
          const cur = res.current || {};
          return {
            text:
              `保存冲突（比较交换失败）：当前 revision 是 ${cur.revision}，不是 ${args.expectedRevision}。` +
              `先 load 当前计划合并后再保存。当前计划：\n` +
              (Array.isArray(cur.steps) ? cur.steps.map((s) => `- [${s.status}] ${s.id}: ${s.title}${s.note ? ' — ' + s.note : ''}`).join('\n') : ''),
          };
        }
        const plan = res.plan;
        const current = plan.steps.find((s) => s.status !== 'done') || null;
        return {
          text: `已保存计划 ${plan.key}（revision ${plan.revision}）。当前步骤：${current ? `${current.id}: ${current.title} (${current.status})` : '全部完成'}。`,
        };
      }
      const rows = plans.list({ limit: args.limit });
      return {
        text: rows.length === 0
          ? '没有持久计划。'
          : '最近计划：\n' + rows.map((r) => `- ${r.key} rev ${r.revision} [${r.done}/${r.total}] ${r.current ? `当前 ${r.current.id}: ${r.current.title}` : '全部完成'}`).join('\n'),
      };
    },
  })), 't089-longtask.t089_plan');

  ctx.effect(() => ctx.tools.register(defineTool({
    name: 't089_scopes',
    description:
      '多会话同仓库的文件所有权（建议性，不锁文件系统）。claim 用工作区相对路径（文件或目录前缀）认领所有权，与其它 owner 重叠时拒绝并列出冲突；release 释放（不传 paths 释放该 owner 全部）；list 查看当前认领。写之前先 claim，冲突时换路径或协调；owner 不传时默认为当前会话。',
    parameters: {
      action: { type: 'string', required: true, enum: ['claim', 'release', 'list'], description: '所有权操作。' },
      owner: { type: 'string', description: '所有者标识，如会话 id 或 agent 名；省略时用当前会话 id。' },
      paths: { type: 'array', items: { type: 'string' }, description: '工作区相对路径（目录前缀也可）；claim 必填，release 省略表示释放该 owner 全部。' },
      task: { type: 'string', description: '本次认领对应的任务/说明。' },
      id: { type: 'string', description: 'release 时按认领 id 精确释放。' },
    },
    output: TEXT_OUTPUT,
    isConcurrencySafe: (args) => args && args.action === 'list',
    async execute(args, exec) {
      const owner = typeof args.owner === 'string' && args.owner.trim() !== '' ? args.owner.trim() : sessionIdOf(exec);
      if (args.action === 'claim') {
        const res = scopes.claim({ owner, paths: args.paths, task: args.task || '' });
        if (!res.ok) {
          return {
            text: '所有权冲突，未认领：\n' + res.conflicts.map((c) => `- ${c.path} 与 ${c.owner} 的 ${c.otherPath} 重叠${c.task ? '（' + c.task + '）' : ''}`).join('\n') + '\n换不重叠路径，或等对方 release 后再认领。',
          };
        }
        return { text: `已认领：${owner} → ${res.claim.paths.join(', ')}` };
      }
      if (args.action === 'release') {
        const res = scopes.release({ owner, paths: args.paths, id: args.id });
        return { text: `已释放（owner=${owner}）。当前剩余认领：${res.claims.length === 0 ? '无' : res.claims.map((c) => c.owner + ':' + c.paths.join(',')).join('；')}` };
      }
      const claims = scopes.list();
      return {
        text: claims.length === 0
          ? '当前没有文件认领。'
          : '当前文件认领：\n' + claims.map((c) => `- ${c.owner}: ${c.paths.join(', ')}${c.task ? '（' + c.task + '）' : ''}`).join('\n'),
      };
    },
  })), 't089-longtask.t089_scopes');

  const wrapper = createExecutionWrapper({ config: cfg, tracker, onEvent: emit });
  ctx.on('tools/execute', async (exec, next) => wrapper(exec, next));

  if (ctx.systemPrompt && typeof ctx.systemPrompt.section === 'function') {
    try {
      ctx.systemPrompt.section({
        name: 't089:longtask',
        retirement: 't089 long-task bookkeeping tools are no longer available. Their guidance no longer applies.',
        order: typeof ctx.systemPrompt.getSectionOrder === 'function' ? ctx.systemPrompt.getSectionOrder('TOOL_JOBS') : undefined,
        text: SYSTEM_GUIDANCE,
      });
    } catch {
      // Guidance is optional; tool registration and guards still work without it.
    }
  }
}

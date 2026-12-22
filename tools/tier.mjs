#!/usr/bin/env node
/**
 * 智力分档器（DeepSeek-V4.1-flash 的 low / high / max 自动分工）
 *
 * 机制（已实测）：引擎 RPC `session/selectModel` 可**当场**给某个会话设定
 * provider/model/reasoningEffort，不需要重启引擎、不需要重装 —— 并且会把选择
 * 写进 profile 的 agent-default-model 条目（= 变成后续默认，直到下次改）。
 * 见记忆库里关于模型分档的条目与同目录的 rpc-call.mjs。
 *
 * 用法：
 *   node tier.mjs low|high|max                 # 显式设档
 *   node tier.mjs --auto "用户这句话……"        # 按规则自动判档后设置
 *   node tier.mjs --auto --dry "……"            # 只判档不设置
 *   node tier.mjs --show                       # 显示当前档
 *
 * 环境变量：DSH_SESSION_ID（默认从 session/list 取"正在跑的这个"）
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { DSH_HOME } from './lib/paths.cjs';

const HERE = new URL('.', import.meta.url).pathname;
const RPC = `${HERE}rpc-call.mjs`;
const APP = DSH_HOME.replace(/\/payload\/dshhome\/?$/, '');
const PROFILE = `${APP}/payload/dshhome/profiles/web/cordis.patch.yml`;
const PROVIDER = process.env.DSH_TIER_PROVIDER || 'deepseek-official';
const MODEL = process.env.DSH_TIER_MODEL || 'deepseek-flash';
const LEVELS = ['low', 'high', 'max'];

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const auto = args.includes('--auto');
const show = args.includes('--show');
const forceProvider = args.includes('--force-provider');
const text = args.find((a) => !a.startsWith('--') && !LEVELS.includes(a));

/** 当前生效配置：provider/model/reasoningEffort（从 profile 的 agent-default-model 读）。 */
function currentConfig() {
  try {
    const y = fs.readFileSync(PROFILE, 'utf8');
    const seg = y.slice(y.indexOf('id: agent-default-model'));
    const provider = /provider:\s*([\w.-]+)/.exec(seg)?.[1];
    const model = /model:\s*([\w.-]+)/.exec(seg)?.[1];
    const effort = /reasoningEffort:\s*(\w+)/.exec(seg)?.[1];
    return { provider, model, effort };
  } catch { return {}; }
}

/** 当前生效档位：reasoningEffort（兼容旧调用）。 */
function currentLevel() {
  return currentConfig().effort;
}

/**
 * 启发式判档（确定性、零成本；宁可判高不判低，判错只差一档）。
 * @returns {'low'|'high'|'max'}
 */
export function classify(s) {
  const t = (s || '').trim();
  if (!t) return 'high';
  const MAX = /装机|发版|出包|会审|多模型|架构|设计|重构|迁移|删|密钥|签名|内核|协议|编译|根因|为什么.*(没|不).*(生效|work)|不可逆|回滚|审查|review|规划|总计划|数据库|权限|注入|遮罩|RPC|插件|算法|优化|性能|安全|并发|写(进|入)记忆|事实|验证机制/;
  const LOW = /^(看|查|读|列|找|数|算|统计|翻译|总结|现在|今天|多少|几(点|个)|有(没有|没)|是不是|提醒我|记一下|帮我(看|查|读)|打开|关闭|截图|发个|通知)/;
  const MAX_HINT = /(用|要|按)\s*(max|最大|最高)|仔细想|想清楚|认真想|别省钱|往死里想/;
  const LOW_HINT = /(省点钱|随便|简单点|不用太认真|快点)/;
  if (MAX_HINT.test(t)) return 'max';
  if (LOW_HINT.test(t)) return 'low';
  if (MAX.test(t)) return 'max';
  if (LOW.test(t) && t.length < 40) return 'low';
  return 'high';
}

function rpc(method, argsObj) {
  const out = execFileSync('node', [RPC, method, JSON.stringify(argsObj)], { encoding: 'utf8' });
  const j = JSON.parse(out);
  if (!j.result?.ok) throw new Error(out);
  return j.result.value;
}

function sessionId() {
  if (process.env.DSH_SESSION_ID) return process.env.DSH_SESSION_ID;
  const v = rpc('session/list', {});
  const items = v.items ?? [];
  // 正在跑、且不是空会话的那个就是"我"
  const mine = items.find((i) => i.running && !i.blank) ?? items.find((i) => !i.blank) ?? items[0];
  if (!mine) throw new Error('找不到会话');
  return mine.sessionId;
}

const level = show ? null : (auto ? classify(text) : args.find((a) => LEVELS.includes(a)));
if (!show && !LEVELS.includes(level)) {
  console.error('用法: node tier.mjs low|high|max | --auto "文本" | --show [--dry] [--force-provider]');
  process.exit(2);
}

const cfg = currentConfig();
const before = cfg.effort;

// ⚠️ 守卫：tier.mjs 只适合 DeepSeek 会话，会强制切 provider
if (!show && !dry && cfg.provider && cfg.provider !== PROVIDER && !forceProvider) {
  console.error(`✗ 当前在 ${cfg.provider}/${cfg.model}，tier.mjs 会强制切成 ${PROVIDER}/${MODEL}`);
  console.error(`  如果确实要切（会离开当前模型），加 --force-provider`);
  console.error(`  或者改用：node tools/switch-model.mjs ds --effort ${level}`);
  process.exit(3);
}

if (show) { 
  console.log(JSON.stringify({ 
    current: before, 
    provider: cfg.provider, 
    model: cfg.model, 
    profile: PROFILE 
  })); 
  process.exit(0); 
}
if (auto) console.error(`[tier] 判档 ${before ?? '?'} → ${level}${dry ? ' (dry)' : ''}  依据: ${JSON.stringify((text || '').slice(0, 60))}`);
if (dry) { console.log(JSON.stringify({ level, before, applied: false })); process.exit(0); }

if (before === level && !process.env.DSH_TIER_FORCE) {
  console.log(JSON.stringify({ level, before, applied: false, reason: 'already' }));
  process.exit(0);
}
const v = rpc('session/selectModel', { sessionId: sessionId(), provider: PROVIDER, model: MODEL, reasoningEffort: level });
console.log(JSON.stringify({ level, before, applied: true, selected: v.selected }));

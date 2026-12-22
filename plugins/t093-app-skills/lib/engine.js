import { SkillError } from './errors.js'
import { learnSkillFromTrajectory } from './learner.js'
import { runSkill } from './runner.js'
import { mergePolicy } from './schema.js'

function normalizeQuery(text) {
  return String(text ?? '').toLowerCase().replace(/\s+/g, '')
}

function queryTokens(text) {
  const value = normalizeQuery(text)
  const tokens = new Set()
  for (const word of value.match(/[a-z0-9]{2,}/g) ?? []) tokens.add(word)
  const cjk = value.replace(/[^\u3400-\u9fff]/g, '')
  for (let i = 0; i + 1 < cjk.length; i += 1) tokens.add(cjk.slice(i, i + 2))
  return tokens
}

function scoreSkill(skill, intent) {
  const query = normalizeQuery(intent)
  if (query.length === 0) return 0
  const tokens = queryTokens(intent)
  let score = 0
  for (const keyword of skill.intent?.keywords ?? [skill.name]) {
    const normalized = normalizeQuery(keyword)
    if (normalized.length === 0) continue
    if (query.includes(normalized)) score += 5
    let overlap = 0
    for (const token of queryTokens(keyword)) {
      if (tokens.has(token)) overlap += 1
    }
    score += overlap
  }
  return score
}

export class SkillEngine {
  constructor({ store, clock = () => Date.now(), policy = {} }) {
    if (!store) throw new SkillError('ENGINE_CONFIG', 'SkillEngine 需要 SkillStore')
    this.store = store
    this.clock = clock
    this.policy = policy
    store.init()
  }

  learn(trajectory, { now = this.clock() } = {}) {
    const skill = learnSkillFromTrajectory(trajectory, { now, policy: this.policy })
    let existing = null
    try { existing = this.store.get(skill.id) } catch { existing = null }
    if (existing) skill.revision = existing.revision
    return this.store.save(skill)
  }

  findSkills({ package: pkg, intent = '', includeInactive = false } = {}) {
    const { skills, errors } = this.store.list()
    const scored = []
    for (const skill of skills) {
      if (pkg !== undefined && skill.app.package !== pkg) continue
      if (!includeInactive && (skill.status === 'retired' || skill.status === 'quarantined')) continue
      const score = scoreSkill(skill, intent)
      if (intent.length > 0 && score <= 0) continue
      scored.push({ skill, score, status: skill.status })
    }
    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      const rateA = a.skill.stats.successRate ?? 0
      const rateB = b.skill.stats.successRate ?? 0
      if (rateB !== rateA) return rateB - rateA
      return a.skill.id.localeCompare(b.skill.id)
    })
    return { matches: scored, errors }
  }

  async run({ skillId, runtime, vars = {}, secrets = {}, confirm, mode } = {}) {
    if (typeof skillId !== 'string' || skillId.length === 0) {
      return { ok: false, status: 'blocked', code: 'SKILL_NOT_FOUND', error: { code: 'SKILL_NOT_FOUND', message: '缺少 skillId' }, countsAsSkillFailure: false }
    }
    let skill
    try {
      skill = this.store.get(skillId)
    } catch (error) {
      return { ok: false, status: 'blocked', code: error.code ?? 'STORE_CORRUPT', error: { code: error.code ?? 'STORE_CORRUPT', message: error.message }, countsAsSkillFailure: false }
    }
    if (!skill) {
      return { ok: false, status: 'blocked', code: 'SKILL_NOT_FOUND', error: { code: 'SKILL_NOT_FOUND', message: `技能不存在: ${skillId}` }, countsAsSkillFailure: false }
    }
    const now = this.clock()
    let info = null
    try {
      info = typeof runtime?.appInfo === 'function' ? await runtime.appInfo() : null
    } catch {
      info = null
    }
    const appVersion = info && info.package === skill.app.package ? info.versionName : undefined
    let eligibility = { ok: true, mode: mode ?? 'reuse' }
    if (appVersion !== undefined) {
      eligibility = this.store.eligibility(skill, { now, appVersion })
      if (!eligibility.ok) {
        const message = {
          SKILL_QUARANTINED: '技能连续失败已隔离，需人工复核后重置，不会无限自动重试',
          SKILL_COOLDOWN: '技能刚失败处于冷却期，稍后再试或交还探索流程',
          SKILL_STALE: '技能页面特征已失效，需重新探索并学习',
          SKILL_RETIRED: '技能已停用',
          NEEDS_REVALIDATION: '应用版本变化后需要重新验证',
        }[eligibility.code] ?? eligibility.code
        return {
          ok: false,
          status: 'degraded',
          skillId: skill.id,
          skillName: skill.name,
          skillRevision: skill.revision ?? null,
          mode: null,
          durationMs: 0,
          executedSteps: 0,
          actions: [],
          modelCalls: 0,
          error: { code: eligibility.code, message, stepId: null, stepIndex: null },
          degrade: { to: 'explore', reason: eligibility.code, message, checkpoint: null },
          verification: { ok: false },
          countsAsSkillFailure: false,
          skill,
        }
      }
    }
    const policy = mergePolicy(skill.policy, this.policy)
    const result = await runSkill({
      skill,
      runtime,
      vars,
      secrets,
      confirm,
      clock: this.clock,
      policy,
      mode: mode ?? eligibility.mode,
    })
    const shouldRecord = result.status === 'ok' || result.countsAsSkillFailure === true
    if (!shouldRecord) {
      return { ...result, skill }
    }
    let updated
    try {
      updated = this.store.recordRun(skill.id, {
        ok: result.status === 'ok',
        code: result.error?.code ?? null,
        mode: result.mode,
        durationMs: result.durationMs,
        appVersion: appVersion ?? null,
        now: this.clock(),
      })
    } catch (error) {
      return {
        ...result,
        skill,
        storeError: { code: error.code ?? 'STORE_WRITE_FAILED', message: error.message },
      }
    }
    return { ...result, skill: updated }
  }

  resetSkill(skillId) {
    return this.store.resetForRevalidation(skillId)
  }
}

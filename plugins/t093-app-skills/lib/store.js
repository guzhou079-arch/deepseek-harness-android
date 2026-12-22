import fs from 'node:fs'
import path from 'node:path'
import { SkillError } from './errors.js'
import { assertValidSkill, mergePolicy, validateSkill } from './schema.js'

const ID_RE = /^[a-z0-9][a-z0-9._-]{2,120}$/

// Failures that indicate the saved flow no longer matches the app UI; after
// such a failure the skill is marked stale and auto-reuse stops until an
// explicit revalidation, rather than repeating a failing flow.
const PAGE_FAILURE_CODES = new Set([
  'PRECONDITION_MISMATCH',
  'STEP_PAGE_MISMATCH',
  'TARGET_NOT_FOUND',
  'TARGET_NOT_ACTIONABLE',
  'TARGET_NOT_EDITABLE',
  'AMBIGUOUS_TARGET',
  'AMBIGUOUS_ANCHOR',
  'ANCHOR_NOT_FOUND',
  'EXPECT_TIMEOUT',
  'SUCCESS_NOT_VERIFIED',
])

export function isPageFailure(code) {
  return PAGE_FAILURE_CODES.has(code)
}

export function skillFileName(id) {
  if (!ID_RE.test(String(id ?? ''))) throw new SkillError('SKILL_ID', `非法技能 id: ${String(id)}`)
  return `${id}.json`
}

export class SkillStore {
  constructor({ dir, clock = () => Date.now(), policy = {} }) {
    if (!dir) throw new SkillError('STORE_CONFIG', 'SkillStore 需要 dir')
    this.dir = path.resolve(dir)
    this.clock = clock
    this.policy = policy
    this.tmpSeq = 0
  }

  init() {
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 })
    return this
  }

  filePath(id) {
    return path.join(this.dir, skillFileName(id))
  }

  get(id) {
    const file = this.filePath(id)
    if (!fs.existsSync(file)) return null
    let parsed
    try {
      parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
    } catch (error) {
      throw new SkillError('STORE_CORRUPT', `技能文件无法解析: ${id}: ${error.message}`)
    }
    const errors = validateSkill(parsed)
    if (errors.length > 0) {
      throw new SkillError('STORE_CORRUPT', `技能文件校验失败: ${id}: ${errors.map((e) => e.path).join(',')}`)
    }
    return parsed
  }

  list() {
    if (!fs.existsSync(this.dir)) return { skills: [], errors: [] }
    const errors = []
    const skills = []
    for (const name of fs.readdirSync(this.dir).sort()) {
      if (!name.endsWith('.json') || name.startsWith('.')) continue
      const id = name.slice(0, -'.json'.length)
      try {
        const skill = this.get(id)
        if (skill) skills.push(skill)
      } catch (error) {
        errors.push({ file: name, code: error.code ?? 'STORE_CORRUPT', message: error.message })
      }
    }
    return { skills, errors }
  }

  save(skill, { expectedRevision } = {}) {
    assertValidSkill(skill)
    this.init()
    const file = this.filePath(skill.id)
    let current = null
    if (fs.existsSync(file)) {
      try { current = JSON.parse(fs.readFileSync(file, 'utf8')) } catch { current = null }
    }
    const currentRevision = Number.isInteger(current?.revision) ? current.revision : 0
    const expected = expectedRevision ?? skill.revision
    if (expected !== undefined && expected !== currentRevision) {
      throw new SkillError('REVISION_CONFLICT', `技能 ${skill.id} 版本冲突（期望 ${expected}，实际 ${currentRevision}）`)
    }
    const next = { ...skill, revision: currentRevision + 1 }
    const errors = validateSkill(next)
    if (errors.length > 0) {
      throw new SkillError('SKILL_INVALID', `保存前校验失败: ${errors.map((e) => `${e.path}:${e.message}`).join('; ')}`)
    }
    const tmp = path.join(this.dir, `.${skill.id}.tmp-${process.pid}-${this.tmpSeq++}`)
    fs.writeFileSync(tmp, JSON.stringify(next, null, 2) + '\n', { mode: 0o600 })
    try { fs.chmodSync(tmp, 0o600) } catch { /* filesystems without chmod still keep the atomic rename */ }
    fs.renameSync(tmp, file)
    try { fs.chmodSync(file, 0o600) } catch { /* best effort */ }
    return next
  }

  delete(id) {
    const file = this.filePath(id)
    if (fs.existsSync(file)) fs.unlinkSync(file)
  }

  eligibility(skill, { now = this.clock(), appVersion } = {}) {
    const policy = mergePolicy(skill.policy, this.policy)
    if (skill.status === 'retired') return { ok: false, code: 'SKILL_RETIRED', degrade: true }
    if (skill.status === 'quarantined') {
      return {
        ok: false,
        code: 'SKILL_QUARANTINED',
        degrade: true,
        reason: skill.quarantineReason ?? null,
        retryAt: skill.cooldownUntil ?? null,
      }
    }
    if (typeof skill.cooldownUntil === 'number' && skill.cooldownUntil > now) {
      return { ok: false, code: 'SKILL_COOLDOWN', degrade: true, retryAt: skill.cooldownUntil }
    }
    if (skill.status === 'stale') {
      return { ok: false, code: 'SKILL_STALE', degrade: true, reason: skill.staleReason ?? null }
    }
    if (appVersion !== undefined && skill.stats.lastValidatedVersion !== appVersion) {
      if (policy.revalidateOnVersionChange !== true) return { ok: false, code: 'NEEDS_REVALIDATION', degrade: true }
      return { ok: true, mode: 'revalidate', reason: 'APP_VERSION_CHANGED' }
    }
    return { ok: true, mode: 'reuse' }
  }

  recordRun(id, { ok, code = null, mode = 'reuse', durationMs = 0, appVersion = null, now = this.clock() } = {}) {
    const skill = this.get(id)
    if (!skill) throw new SkillError('SKILL_NOT_FOUND', `技能不存在: ${id}`)
    const policy = mergePolicy(skill.policy, this.policy)
    const stamp = new Date(now).toISOString()
    const stats = skill.stats
    const previousRuns = stats.runs
    const previousAvg = typeof stats.avgDurationMs === 'number' ? stats.avgDurationMs : null
    stats.runs += 1
    stats.lastRunAt = stamp
    stats.avgDurationMs = previousAvg === null
      ? durationMs
      : ((previousAvg * previousRuns) + durationMs) / stats.runs
    if (ok) {
      stats.successes += 1
      stats.consecutiveFailures = 0
      stats.lastValidatedAt = stamp
      if (appVersion !== null) stats.lastValidatedVersion = appVersion
      skill.status = 'validated'
      skill.staleReason = null
      skill.cooldownUntil = 0
      skill.quarantineReason = null
      skill.quarantinedAt = null
    } else {
      stats.failures += 1
      stats.consecutiveFailures += 1
      const failureCode = code ?? 'UNKNOWN_FAILURE'
      if (stats.consecutiveFailures >= policy.maxConsecutiveFailures) {
        skill.status = 'quarantined'
        skill.quarantineReason = failureCode
        skill.quarantinedAt = stamp
        skill.cooldownUntil = now + policy.cooldownMs
      } else {
        skill.cooldownUntil = now + policy.cooldownMs
        if (isPageFailure(failureCode)) {
          skill.status = 'stale'
          skill.staleReason = failureCode
        }
      }
    }
    stats.successRate = stats.runs > 0 ? stats.successes / stats.runs : null
    stats.history = Array.isArray(stats.history) ? stats.history : []
    stats.history.push({
      at: stamp,
      ok: Boolean(ok),
      code: code ?? null,
      mode,
      durationMs,
      appVersion,
    })
    while (stats.history.length > policy.maxHistory) stats.history.shift()
    return this.save(skill, { expectedRevision: Number.isInteger(skill.revision) ? skill.revision : 0 })
  }

  // Explicit reset after quarantine/stale. It never auto-runs a previously
  // failed flow forever: only the next guarded run may revalidate it, and the
  // failure counter is kept so repeated failed resets still end in quarantine.
  resetForRevalidation(id, { now = this.clock() } = {}) {
    const skill = this.get(id)
    if (!skill) throw new SkillError('SKILL_NOT_FOUND', `技能不存在: ${id}`)
    skill.status = 'validated'
    skill.staleReason = null
    skill.cooldownUntil = 0
    skill.quarantineReason = null
    skill.quarantinedAt = null
    // Force the next run into guarded revalidation mode.
    skill.stats.lastValidatedVersion = null
    return this.save(skill, { expectedRevision: Number.isInteger(skill.revision) ? skill.revision : 0 })
  }
}

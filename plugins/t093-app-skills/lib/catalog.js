function slug(text) {
  return String(text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

export function catalogSkillName(skill) {
  const tail = slug(String(skill.id).split('.').pop()).slice(-24)
  const app = slug(String(skill.app.package).split('.').pop() || 'app')
  return `app-skill-${app}-${tail}`.replace(/-+/g, '-').replace(/^-+|-+$/g, '')
}

function featureText(feature) {
  return `${feature.kind}=${JSON.stringify(feature.value)}${feature.match && feature.match !== 'exact' ? ` (${feature.match})` : ''}`
}

function locatorText(locator) {
  if (!locator) return '（无目标）'
  const parts = []
  for (const key of ['text', 'textContains', 'textRegex', 'desc', 'descContains', 'descRegex', 'role', 'className', 'resourceId', 'match', 'index']) {
    if (locator[key] !== undefined) parts.push(`${key}=${JSON.stringify(locator[key])}`)
  }
  if (locator.relative) {
    parts.push(`relative=${locator.relative.direction} of ${locatorText(locator.relative.of)}`)
  }
  return parts.join(' ') || '（无）'
}

// Model-facing description. It exposes semantics and variable names only;
// runtime input values and secrets are never part of the rendered skill.
export function renderSkillMarkdown(skill) {
  const lines = []
  lines.push(`# ${skill.name}`)
  lines.push('')
  lines.push(skill.goal)
  lines.push('')
  lines.push(`- 应用: ${skill.app.package} @ ${skill.app.version}`)
  lines.push(`- 状态: ${skill.status}，历史成功率: ${skill.stats.successRate === null ? '暂无' : `${Math.round(skill.stats.successRate * 100)}%`}（${skill.stats.successes}/${skill.stats.runs}）`)
  lines.push(`- 最近验证: ${skill.stats.lastValidatedAt ?? '从未'}`)
  if (skill.sensitivity?.requiresConfirmation) {
    lines.push(`- 安全: 含敏感步骤 ${skill.sensitivity.sensitiveSteps.join(', ')}，运行时必须获得用户确认`)
  }
  if (skill.sensitivity?.secretInputs?.length) {
    lines.push(`- 秘密输入（运行时提供，不落盘）: ${skill.sensitivity.secretInputs.join(', ')}`)
  }
  lines.push('')
  lines.push('## 前置条件')
  lines.push(`- 起始页面: ${skill.preconditions.startPage ?? '未指定'}`)
  lines.push(`- 所需权限: ${(skill.preconditions.requiredPermissions ?? []).join(', ')}`)
  lines.push('')
  lines.push('## 页面特征')
  for (const [pageId, features] of Object.entries(skill.pages)) {
    lines.push(`- ${pageId}: ${features.map(featureText).join('; ')}`)
  }
  lines.push('')
  lines.push('## 步骤')
  skill.steps.forEach((step, index) => {
    let line = `${index + 1}. [${step.id}] ${step.do}`
    if (step.page) line += `（页面 ${step.page}）`
    if (step.target) line += ` 目标: ${locatorText(step.target)}`
    if (step.input) line += ` 输入变量: {{${step.input.variable}}}${step.input.kind !== 'text' ? ` (${step.input.kind})` : ''}`
    if (step.expect?.page) line += ` → 期望页面 ${step.expect.page}`
    if (step.expect?.features?.length) line += ` → 期望特征 ${step.expect.features.map(featureText).join('; ')}`
    if (step.sensitive) line += ' 【敏感操作，需确认】'
    if (step.when) line += ' 【条件步骤】'
    lines.push(line)
  })
  lines.push('')
  lines.push('## 成功验证')
  if (skill.success.page) lines.push(`- 页面: ${skill.success.page}`)
  for (const feature of skill.success.features ?? []) lines.push(`- 特征: ${featureText(feature)}`)
  for (const feature of skill.success.anyOf ?? []) lines.push(`- 任一特征: ${featureText(feature)}`)
  lines.push('')
  if (skill.failureRecovery?.length) {
    lines.push('## 失败恢复')
    for (const rule of skill.failureRecovery) {
      lines.push(`- ${rule.match.code ?? featureText(rule.match.feature)} → ${rule.action}${rule.target ? ` ${locatorText(rule.target)}` : ''}（最多 ${rule.maxAttempts ?? 1} 次）`)
    }
    lines.push('')
  }
  lines.push('## 使用纪律')
  lines.push('- 只在本技能声明的前置条件与页面特征都成立时执行；任何一步不匹配立即降级回探索，不猜坐标、不猜重复控件。')
  lines.push('- 应用版本变化或页面变化后先重新验证；连续失败会被隔离，不无限自动重试。')
  lines.push('- 发消息、购买、付款、删除等敏感操作必须由用户确认；密码/验证码/支付信息只从运行时秘密源取，不落盘。')
  return lines.join('\n') + '\n'
}

export function toSkillCandidate(skill, { path = '' } = {}) {
  const name = catalogSkillName(skill)
  const candidate = {
    name,
    description: skill.goal.slice(0, 200),
    whenToUse: `用户要求「${skill.name}」且当前应用是 ${skill.app.package} 时。`,
    invocation: { modelInvocable: true, userInvocable: true },
    provider: 'app-skills',
    source: 'custom',
    rank: 300,
    locator: { path: path || `${skill.id}.json`, directory: path ? path.replace(/\/[^/]*$/u, '') : '' },
    resourceBase: { kind: 'directory', path: '' },
    metadata: { skillId: skill.id, appPackage: skill.app.package, appVersion: skill.app.version, status: skill.status },
  }
  return candidate
}

// Read-only provider view for the kernel `skills` service. It never executes
// anything; execution must go through the engine's tool/adapter wiring.
export function createSkillProvider({ store, pathFor } = {}) {
  if (!store) throw new Error('createSkillProvider 需要 store')
  const byName = new Map()
  return {
    name: 'app-skills',
    async list() {
      byName.clear()
      const { skills, errors } = store.list()
      const candidates = []
      for (const skill of skills) {
        if (skill.status === 'retired' || skill.status === 'quarantined') continue
        const path = typeof pathFor === 'function' ? pathFor(skill) : `${skill.id}.json`
        const candidate = toSkillCandidate(skill, { path })
        byName.set(candidate.name, skill.id)
        candidates.push(candidate)
      }
      return { candidates, complete: errors.length === 0 }
    },
    async get(candidate) {
      const id = byName.get(candidate?.name) ?? candidate?.metadata?.skillId
      if (!id) return undefined
      const skill = store.get(id)
      if (!skill) return undefined
      const markdown = renderSkillMarkdown(skill)
      return {
        name: catalogSkillName(skill),
        description: skill.goal.slice(0, 200),
        whenToUse: `用户要求「${skill.name}」且当前应用是 ${skill.app.package} 时。`,
        invocation: { modelInvocable: true, userInvocable: true },
        source: 'custom',
        provider: 'app-skills',
        path: candidate?.locator?.path,
        content: markdown,
        metadata: { skillId: skill.id, appPackage: skill.app.package, appVersion: skill.app.version },
      }
    },
  }
}

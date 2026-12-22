import { SkillError, isSkillError } from './errors.js'
import { mergePolicy } from './schema.js'
import {
  identifyPage,
  nodeLabel,
  nodeMatchesFeature,
  normalizeSnapshot,
  pageMatches,
  snapshotToken,
} from './tree.js'
import { resolveAssertion, resolveInputTarget, resolveTapTarget } from './selectors.js'
import {
  SECRET_INPUT_KINDS,
  SENSITIVE_INPUT_KINDS,
  permissionDialogTerm,
  sensitiveTerm,
} from './safety.js'

const REQUIRED_PERMISSIONS = ['accessibility', 'appAuthorized']

function asSkillError(error, fallbackCode) {
  if (isSkillError(error)) return error
  if (error && typeof error.code === 'string') return new SkillError(error.code, error.message ?? String(error))
  return new SkillError(fallbackCode, error?.message ?? String(error))
}

function shortLabel(text) {
  return String(text ?? '').slice(0, 60)
}

export async function runSkill({
  skill,
  runtime,
  vars = {},
  secrets = {},
  confirm,
  clock = () => Date.now(),
  policy: enginePolicy,
  mode: requestedMode,
}) {
  if (!skill || typeof skill !== 'object') throw new SkillError('SKILL_INVALID', 'runSkill 需要技能对象')
  if (!runtime || typeof runtime.observe !== 'function' || typeof runtime.act !== 'function') {
    throw new SkillError('RUNTIME_INVALID', 'runtime 需要 observe()/act()')
  }
  const startedAt = clock()
  const policy = mergePolicy(skill.policy, enginePolicy)
  const actions = []
  const skipped = []
  let executedSteps = 0
  let mode = requestedMode ?? 'reuse'
  let snapshot = null

  const finish = (fields) => ({
    ok: false,
    status: 'degraded',
    skillId: skill.id,
    skillName: skill.name,
    skillRevision: skill.revision ?? null,
    mode,
    startedAt,
    durationMs: clock() - startedAt,
    executedSteps,
    skipped,
    actions: actions.slice(),
    modelCalls: 0,
    ...fields,
  })

  async function observe() {
    let raw
    try {
      raw = await runtime.observe()
    } catch (error) {
      throw asSkillError(error, 'OBSERVE_FAILED')
    }
    const next = normalizeSnapshot(raw, { package: skill.app.package })
    if (next.package && next.package !== skill.app.package) {
      throw new SkillError('APP_MISMATCH', `当前应用 ${next.package} 不是技能目标 ${skill.app.package}`)
    }
    snapshot = next
    return next
  }

  function conditionHolds(condition, snap) {
    if (!condition) return true
    if (condition.page !== undefined && !pageMatches(snap, skill.pages?.[condition.page])) return false
    if (condition.feature !== undefined && !snap.nodes.some((n) => nodeMatchesFeature(n, condition.feature))) return false
    if (condition.allOf && !condition.allOf.every((c) => conditionHolds(c, snap))) return false
    if (condition.anyOf && !condition.anyOf.some((c) => conditionHolds(c, snap))) return false
    if (condition.not && conditionHolds(condition.not, snap)) return false
    return true
  }

  function expectHolds(expect, snap) {
    if (!expect) return true
    if (expect.page !== undefined && !pageMatches(snap, skill.pages?.[expect.page])) return false
    if (expect.features !== undefined && !expect.features.every((f) => snap.nodes.some((n) => nodeMatchesFeature(n, f)))) return false
    return true
  }

  function successHolds(snap) {
    const success = skill.success
    if (success.page !== undefined && !pageMatches(snap, skill.pages?.[success.page])) return false
    if (success.features !== undefined && !success.features.every((f) => snap.nodes.some((n) => nodeMatchesFeature(n, f)))) return false
    if (success.anyOf !== undefined && !success.anyOf.some((f) => snap.nodes.some((n) => nodeMatchesFeature(n, f)))) return false
    return true
  }

  async function waitUntil(predicate, timeoutMs, pollMs) {
    let snap = await observe()
    const deadline = clock() + timeoutMs
    let polls = 0
    while (!predicate(snap)) {
      if (clock() >= deadline) return { ok: false, snapshot: snap }
      if (typeof runtime.sleep === 'function') await runtime.sleep(pollMs)
      else {
        // A runtime without sleep gets two immediate re-observes; more would spin hot.
        if (polls >= 2) return { ok: false, snapshot: snap }
        polls += 1
      }
      snap = await observe()
    }
    return { ok: true, snapshot: snap }
  }

  const blocked = (code, message, extra = {}) => finish({
    status: 'blocked',
    error: { code, message: message ?? code, stepId: null, stepIndex: null },
    countsAsSkillFailure: false,
    ...extra,
  })

  const degraded = (code, message, extra = {}) => {
    const stepIndex = extra.stepIndex ?? null
    const stepId = extra.stepId ?? null
    const checkpoint = {
      stepIndex,
      stepId,
      page: extra.page ?? (snapshot ? identifyPage(skill, snapshot) : null),
    }
    return finish({
      status: 'degraded',
      error: { code, message, stepId, stepIndex },
      degrade: { to: 'explore', reason: code, message, checkpoint },
      verification: { ok: false },
      countsAsSkillFailure: extra.countsAsSkillFailure !== false,
      ...(extra.extraFields ?? {}),
    })
  }

  // ---------- preconditions & permissions ----------
  let info
  try {
    info = typeof runtime.appInfo === 'function' ? await runtime.appInfo() : null
  } catch (error) {
    return blocked('APP_INFO_FAILED', error?.message ?? '无法读取应用信息')
  }
  if (!info || info.package !== skill.app.package) {
    return degraded('APP_MISMATCH', `当前应用不是 ${skill.app.package}`, { countsAsSkillFailure: false })
  }
  let permissions = {}
  try {
    permissions = (typeof runtime.permissions === 'function' ? await runtime.permissions() : {}) ?? {}
  } catch (error) {
    return blocked('PERMISSION_CHECK_FAILED', error?.message ?? '无法读取权限状态')
  }
  const requiredPermissions = new Set([...REQUIRED_PERMISSIONS, ...(skill.preconditions?.requiredPermissions ?? [])])
  for (const key of requiredPermissions) {
    if (permissions[key] !== true) {
      return blocked('PERMISSION_DENIED', `缺少必要权限: ${key}；学习与执行都不绕过权限`)
    }
  }
  if (skill.preconditions?.appForeground !== false && info.foreground === false) {
    return degraded('APP_NOT_FOREGROUND', '目标应用不在前台，交还探索流程/用户切换到应用', { countsAsSkillFailure: false })
  }
  if (requestedMode === undefined) {
    mode = skill.stats?.lastValidatedVersion === info.versionName ? 'reuse' : 'revalidate'
  }
  if (mode === 'reuse' && skill.stats?.lastValidatedVersion !== info.versionName) {
    if (policy.revalidateOnVersionChange !== true) {
      return blocked('NEEDS_REVALIDATION', '应用版本已变化，需要重新验证后再复用')
    }
    mode = 'revalidate'
  }

  // ---------- bounded recovery ----------
  const ruleAttempts = new Map()
  let recoveries = 0

  async function actOnNode(action, node, snap, { stepId, value } = {}) {
    if (typeof runtime.currentSnapshotVersion === 'function') {
      const current = await runtime.currentSnapshotVersion()
      if (current !== undefined && current !== null && String(current) !== snapshotToken(snap)) {
        return { stale: true }
      }
    }
    try {
      const result = await runtime.act({
        action,
        nodeId: node?.id ?? null,
        snapshotId: snap.snapshotId ?? null,
        snapshotVersion: snap.snapshotVersion ?? null,
        package: skill.app.package,
        stepId: stepId ?? null,
        value,
      })
      if (result && result.ok === false) {
        throw new SkillError(result.code ?? 'ACTION_FAILED', result.message ?? '动作执行失败')
      }
      return { stale: false, result }
    } catch (error) {
      throw asSkillError(error, 'ACTION_FAILED')
    }
  }

  async function confirmSensitive(step, node, action) {
    const label = nodeLabel(node)
    const permissionTerm = permissionDialogTerm(label)
    if (permissionTerm) {
      return { denied: true, code: 'PERMISSION_BYPASS_FORBIDDEN', message: `拒绝自动操作权限/系统界面: ${shortLabel(label)}` }
    }
    const term = sensitiveTerm(label)
    const paymentInput = step.do === 'input' && SENSITIVE_INPUT_KINDS.has(step.input?.kind ?? '')
    const needsConfirm = step.sensitive === true || Boolean(term) || paymentInput
    if (!needsConfirm) return { approved: true }
    const request = {
      skillId: skill.id,
      skillName: skill.name,
      stepId: step.id,
      action,
      target: shortLabel(label),
      term: term ?? step.input?.kind ?? 'sensitive',
      summary: `敏感操作需要确认：${action}${label ? `「${shortLabel(label)}」` : ''}`,
    }
    if (typeof confirm !== 'function') {
      return { approved: false, needsConfirmation: true, request }
    }
    let approved = false
    try { approved = Boolean(await confirm(request)) } catch { approved = false }
    if (!approved) return { approved: false, denied: true, code: 'USER_DENIED', request }
    return { approved: true, request }
  }

  async function tryRecovery(code, snap) {
    if (!Array.isArray(skill.failureRecovery) || skill.failureRecovery.length === 0) return { ok: false, code: 'NO_RECOVERY_RULE' }
    for (let idx = 0; idx < skill.failureRecovery.length; idx += 1) {
      const rule = skill.failureRecovery[idx]
      const match = rule.match ?? {}
      const codeMatches = match.code !== undefined && match.code === code
      const featureMatches = match.feature !== undefined && snap.nodes.some((n) => nodeMatchesFeature(n, match.feature))
      if (!codeMatches && !featureMatches) continue
      if (recoveries >= policy.maxRecoveryActions) return { ok: false, code: 'RECOVERY_BUDGET_EXHAUSTED' }
      const used = ruleAttempts.get(idx) ?? 0
      if (used >= (rule.maxAttempts ?? 1)) continue
      ruleAttempts.set(idx, used + 1)
      recoveries += 1
      if (rule.action === 'explore' || rule.action === 'abort') {
        return { ok: false, code: 'RECOVERY_ESCALATE' }
      }
      if (rule.action === 'retry-step' || rule.action === 'wait') {
        return { ok: true, retried: true, snapshot: await observe() }
      }
      if (rule.action === 'back') {
        await runtime.act({ action: 'back', nodeId: null, snapshotId: snap.snapshotId ?? null, package: skill.app.package, stepId: null })
        actions.push({ stepId: null, action: 'back', target: '恢复', ok: true })
        return { ok: true, retried: true, snapshot: await observe() }
      }
      if (rule.action === 'dismiss') {
        let target
        try {
          target = resolveTapTarget(snap, rule.target)
        } catch (error) {
          return { ok: false, code: asSkillError(error).code }
        }
        const gate = await confirmSensitive({ id: null, do: 'tap', sensitive: false }, target.node, 'dismiss')
        if (gate.needsConfirmation) return { ok: false, code: 'CONFIRMATION_REQUIRED', pending: gate.request }
        if (gate.denied) return { ok: false, code: gate.code ?? 'USER_DENIED' }
        const acted = await actOnNode('tap', target.node, snap, { stepId: null })
        if (acted.stale) return { ok: false, code: 'STALE_SNAPSHOT' }
        actions.push({ stepId: null, action: 'dismiss', target: shortLabel(nodeLabel(target.node)), ok: true })
        return { ok: true, retried: true, snapshot: await observe() }
      }
      return { ok: false, code: 'RECOVERY_UNSUPPORTED' }
    }
    return { ok: false, code: 'NO_RECOVERY_RULE' }
  }

  // ---------- start ----------
  try {
    snapshot = await observe()
  } catch (error) {
    const err = asSkillError(error, 'OBSERVE_FAILED')
    if (err.code === 'APP_MISMATCH') return degraded('APP_MISMATCH', err.message, { countsAsSkillFailure: false })
    return blocked('OBSERVE_FAILED', err.message)
  }

  const startPage = skill.preconditions?.startPage
  if (startPage !== undefined && !pageMatches(snapshot, skill.pages[startPage])) {
    const rec = await tryRecovery('PRECONDITION_MISMATCH', snapshot)
    if (rec.pending) return finish({ status: 'needs-confirmation', pending: rec.pending, countsAsSkillFailure: false })
    if (rec.ok && rec.retried) snapshot = rec.snapshot ?? await observe()
    if (!pageMatches(snapshot, skill.pages[startPage])) {
      return degraded('PRECONDITION_MISMATCH', `起始页面不符合前置条件 ${startPage}`, { stepIndex: 0, page: startPage })
    }
  }

  // ---------- steps ----------
  for (let index = 0; index < skill.steps.length; index += 1) {
    const step = skill.steps[index]
    if (step.when !== undefined && !conditionHolds(step.when, snapshot)) {
      skipped.push(step.id)
      continue
    }
    let tries = 0
    let stepDone = false
    let actionDone = false
    let failure = null
    while (!stepDone) {
      tries += 1
      if (tries > 2) break
      try {
        if (step.page !== undefined && !pageMatches(snapshot, skill.pages[step.page])) {
          const rec = await tryRecovery('STEP_PAGE_MISMATCH', snapshot)
          if (rec.pending) return finish({ status: 'needs-confirmation', pending: rec.pending, countsAsSkillFailure: false })
          if (rec.ok && rec.retried) { snapshot = rec.snapshot ?? await observe(); continue }
          throw new SkillError('STEP_PAGE_MISMATCH', `步骤 ${step.id} 期望页面 ${step.page}，当前页面不匹配`)
        }
        if (!actionDone) {
          if (step.do === 'tap') {
            const resolved = resolveTapTarget(snapshot, step.target)
            const gate = await confirmSensitive(step, resolved.node, 'tap')
            if (gate.needsConfirmation) return finish({ status: 'needs-confirmation', pending: gate.request, countsAsSkillFailure: false })
            if (gate.denied) {
              if (gate.code === 'PERMISSION_BYPASS_FORBIDDEN') {
                return degraded('PERMISSION_BYPASS_FORBIDDEN', gate.message ?? '拒绝自动操作权限/系统界面', { stepIndex: index, stepId: step.id, countsAsSkillFailure: false })
              }
              return finish({ status: 'denied', error: { code: gate.code, message: gate.message ?? '用户拒绝敏感操作', stepId: step.id, stepIndex: index }, countsAsSkillFailure: false, degrade: { to: 'user', reason: gate.code } })
            }
            const acted = await actOnNode('tap', resolved.node, snapshot, { stepId: step.id })
            if (acted.stale) { snapshot = await observe(); continue }
            actions.push({ stepId: step.id, action: 'tap', target: shortLabel(nodeLabel(resolved.node)), ok: true })
            executedSteps += 1
            actionDone = true
          } else if (step.do === 'input') {
            const resolved = resolveInputTarget(snapshot, step.target)
            const declared = (skill.inputs ?? []).find((entry) => entry.name === step.input.variable)
            const kind = step.input.kind ?? declared?.kind ?? 'text'
            const secret = SECRET_INPUT_KINDS.has(kind) || SECRET_INPUT_KINDS.has(declared?.kind ?? '') || declared?.secret === true
            let value
            if (secret) {
              value = secrets?.[step.input.variable]
              if (typeof value !== 'string' || value.length === 0) {
                return finish({ status: 'blocked', error: { code: 'MISSING_SECRET', message: `缺少运行时秘密变量 ${step.input.variable}`, stepId: step.id, stepIndex: index }, countsAsSkillFailure: false })
              }
            } else {
              value = vars?.[step.input.variable]
              if (typeof value === 'number') value = String(value)
              if (typeof value !== 'string' || value.length === 0) {
                return finish({ status: 'blocked', error: { code: 'MISSING_INPUT', message: `缺少运行时输入变量 ${step.input.variable}`, stepId: step.id, stepIndex: index }, countsAsSkillFailure: false })
              }
            }
            const gate = await confirmSensitive(step, resolved.node, 'input')
            if (gate.needsConfirmation) return finish({ status: 'needs-confirmation', pending: gate.request, countsAsSkillFailure: false })
            if (gate.denied) {
              if (gate.code === 'PERMISSION_BYPASS_FORBIDDEN') {
                return degraded('PERMISSION_BYPASS_FORBIDDEN', gate.message ?? '拒绝自动操作权限/系统界面', { stepIndex: index, stepId: step.id, countsAsSkillFailure: false })
              }
              return finish({ status: 'denied', error: { code: gate.code, message: gate.message ?? '用户拒绝敏感操作', stepId: step.id, stepIndex: index }, countsAsSkillFailure: false, degrade: { to: 'user', reason: gate.code } })
            }
            const acted = await actOnNode('input', resolved.node, snapshot, { stepId: step.id, value })
            if (acted.stale) { snapshot = await observe(); continue }
            // Input values (especially secrets) are never written into action logs.
            actions.push({ stepId: step.id, action: 'input', target: shortLabel(nodeLabel(resolved.node)), variable: step.input.variable, kind, ok: true })
            executedSteps += 1
            actionDone = true
          } else if (step.do === 'back') {
            const acted = await actOnNode('back', null, snapshot, { stepId: step.id })
            if (acted.stale) { snapshot = await observe(); continue }
            actions.push({ stepId: step.id, action: 'back', target: '返回', ok: true })
            executedSteps += 1
            actionDone = true
          } else if (step.do === 'assert') {
            if (step.target !== undefined && !resolveAssertion(snapshot, step.target).matched) {
              throw new SkillError('ASSERT_FAILED', `步骤 ${step.id} 断言目标不存在`)
            }
            if (step.expect !== undefined && !expectHolds(step.expect, snapshot)) {
              throw new SkillError('ASSERT_FAILED', `步骤 ${step.id} 断言页面条件不成立`)
            }
            actionDone = true
          } else if (step.do === 'wait') {
            if (step.expect !== undefined) {
              const waited = await waitUntil((snap) => expectHolds(step.expect, snap), step.timeoutMs ?? policy.verifyTimeoutMs, policy.pollMs)
              if (!waited.ok) throw new SkillError('WAIT_TIMEOUT', `步骤 ${step.id} 等待页面条件超时`)
              snapshot = waited.snapshot
            }
            if (step.target !== undefined && !resolveAssertion(snapshot, step.target).matched) {
              throw new SkillError('WAIT_TIMEOUT', `步骤 ${step.id} 等待目标超时`)
            }
            actionDone = true
          } else {
            throw new SkillError('STEP_DO_UNSUPPORTED', `不支持的步骤动作: ${String(step.do)}`)
          }
        }
        if (step.expect !== undefined) {
          const waited = await waitUntil((snap) => expectHolds(step.expect, snap), step.timeoutMs ?? policy.verifyTimeoutMs, policy.pollMs)
          if (!waited.ok) {
            const rec = await tryRecovery('EXPECT_TIMEOUT', waited.snapshot)
            if (rec.pending) return finish({ status: 'needs-confirmation', pending: rec.pending, countsAsSkillFailure: false })
            if (rec.ok && rec.retried) {
              snapshot = rec.snapshot ?? await observe()
              const recheck = await waitUntil((snap) => expectHolds(step.expect, snap), Math.min(200, policy.verifyTimeoutMs), policy.pollMs)
              if (recheck.ok) { snapshot = recheck.snapshot; stepDone = true; break }
            }
            throw new SkillError('EXPECT_TIMEOUT', `步骤 ${step.id} 执行后页面未达到预期`)
          }
          snapshot = waited.snapshot
        } else {
          snapshot = await observe()
        }
        stepDone = true
      } catch (error) {
        const err = asSkillError(error, 'STEP_FAILED')
        if (err.code === 'PERMISSION_BYPASS_FORBIDDEN') {
          return degraded('PERMISSION_BYPASS_FORBIDDEN', err.message, { stepIndex: index, stepId: step.id, countsAsSkillFailure: false })
        }
        if (err.code === 'STALE_SNAPSHOT') {
          snapshot = await observe()
          continue
        }
        const rec = await tryRecovery(err.code, snapshot)
        if (rec.pending) return finish({ status: 'needs-confirmation', pending: rec.pending, countsAsSkillFailure: false })
        if (rec.ok && rec.retried) { snapshot = rec.snapshot ?? await observe(); continue }
        failure = { error: err, recoveryCode: rec.code }
        break
      }
    }
    if (!stepDone) {
      const error = failure?.error ?? new SkillError('STEP_RETRY_EXHAUSTED', `步骤 ${step.id} 重试预算耗尽`)
      return degraded(error.code, error.message, {
        stepIndex: index,
        stepId: step.id,
        page: step.page ?? null,
        extraFields: failure?.recoveryCode ? { recovery: { code: failure.recoveryCode } } : {},
      })
    }
  }

  // ---------- success verification ----------
  let verification
  try {
    verification = await waitUntil((snap) => successHolds(snap), policy.verifyTimeoutMs, policy.pollMs)
  } catch (error) {
    const err = asSkillError(error, 'VERIFY_FAILED')
    return degraded('SUCCESS_NOT_VERIFIED', err.message, { stepIndex: skill.steps.length - 1 })
  }
  if (!verification.ok) {
    const rec = await tryRecovery('SUCCESS_NOT_VERIFIED', verification.snapshot)
    if (rec.pending) return finish({ status: 'needs-confirmation', pending: rec.pending, countsAsSkillFailure: false })
    if (rec.ok && rec.retried) {
      snapshot = rec.snapshot ?? await observe()
      const recheck = await waitUntil((snap) => successHolds(snap), Math.min(300, policy.verifyTimeoutMs), policy.pollMs)
      if (recheck.ok) {
        verification = recheck
        snapshot = recheck.snapshot
      }
    }
    if (!verification.ok) {
      return degraded('SUCCESS_NOT_VERIFIED', '技能执行完成但成功验证未通过', { stepIndex: skill.steps.length - 1 })
    }
  }
  return finish({
    ok: true,
    status: 'ok',
    verification: { ok: true, page: identifyPage(skill, snapshot) },
    countsAsSkillFailure: false,
  })
}

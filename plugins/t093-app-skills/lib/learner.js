import crypto from 'node:crypto'
import { SkillError } from './errors.js'
import { DEFAULT_POLICY, SKILL_SCHEMA, STEP_DO, assertValidSkill } from './schema.js'
import {
  SENSITIVE_INPUT_KINDS,
  SECRET_INPUT_KINDS,
  isForbiddenPackage,
  looksLikeSecretValue,
  permissionDialogTerm,
  scrubText,
  secretLabelHint,
  sensitiveTerm,
} from './safety.js'
import { normalizeSnapshot } from './tree.js'

const VARIABLE_RE = /^[A-Za-z_][A-Za-z0-9_]{0,40}$/

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function containsExcluded(value, excludedValues) {
  const text = String(value ?? '')
  if (text.length === 0) return false
  return excludedValues.some((v) => typeof v === 'string' && v.length >= 2 && text.includes(v))
}

// Short (1-2 char) values are often ordinary words that show up in generic
// labels; only longer values or whole-string equality count as leakage.
function containsInputData(value, excludedValues) {
  const text = String(value ?? '').trim()
  if (text.length === 0) return false
  return excludedValues.some((v) => typeof v === 'string' && v.length >= 3
    && (text === v || text.includes(v)))
}

function excludedList(trajectory) {
  const list = []
  if (isObject(trajectory.vars)) list.push(...Object.values(trajectory.vars))
  if (isObject(trajectory.secrets)) list.push(...Object.values(trajectory.secrets))
  for (const step of trajectory.steps ?? []) {
    if (typeof step?.input?.value === 'string') list.push(step.input.value)
    if (typeof step?.value === 'string') list.push(step.value)
  }
  return list.filter((v) => typeof v === 'string' && v.length >= 2)
}

// Page features must stay structural: titles and control labels are stable,
// list content and typed values are user data and are intentionally excluded.
export function extractPageFeatures(snapshot, { excludeValues = [], maxTitles = 2, maxControls = 6 } = {}) {
  const snap = normalizeSnapshot(snapshot)
  const features = []
  const seen = new Set()
  const usable = (text) => {
    const t = String(text ?? '').trim()
    if (t.length === 0 || t.length > 40) return null
    if (containsExcluded(t, excludeValues)) return null
    if (looksLikeSecretValue(t)) return null
    const scrubbed = scrubText(t, excludeValues)
    if (scrubbed !== t) return null
    return scrubbed
  }
  const add = (feature) => {
    const key = `${feature.kind}:${String(feature.value)}`
    if (seen.has(key)) return
    seen.add(key)
    features.push(feature)
  }
  const sorted = [...snap.nodes].sort((a, b) => {
    if (a.depth !== b.depth) return a.depth - b.depth
    if (a.bounds.y !== b.bounds.y) return a.bounds.y - b.bounds.y
    return a.bounds.x - b.bounds.x
  })
  for (const node of sorted) {
    if (features.length >= maxTitles) break
    if (node.editable || node.clickable === true) continue
    if (node.depth > 1) continue
    if (node.role === 'EditText' || node.role === 'Input') continue
    const label = usable(node.text)
    if (label) add({ kind: 'text', value: label, match: 'exact' })
  }
  let controls = 0
  for (const node of sorted) {
    if (controls >= maxControls) break
    if (!(node.clickable === true || node.editable === true)) continue
    // An editable node's text may hold typed user data; only its hint/desc is structural.
    const label = usable(node.editable ? node.desc : (node.text || node.desc))
    if (!label) continue
    const key = `${node.editable ? 'desc' : 'text'}:${label}`
    if (seen.has(key)) continue
    add({ kind: node.editable ? 'desc' : 'text', value: label, match: 'exact' })
    controls += 1
  }
  if (features.length === 0) {
    const fallback = sorted.find((node) => node.role)
    if (fallback) features.push({ kind: 'role', value: fallback.role })
  }
  return features
}

function sanitizeString(value, excludedValues, { rejectTainted = true, path = 'value' } = {}) {
  const text = String(value ?? '')
  if (rejectTainted && containsInputData(text, excludedValues)) {
    throw new SkillError('SKILL_PRIVACY_TAINTED', `${path} 含有用户输入/秘密值，不能沉淀为技能锚点`)
  }
  if (looksLikeSecretValue(text)) {
    throw new SkillError('SECRET_VALUE_FORBIDDEN', `${path} 疑似卡号/验证码/token，不能写入技能`)
  }
  const scrubValues = excludedValues.filter((v) => typeof v === 'string' && v.length >= 3)
  return scrubText(text, scrubValues)
}

function sanitizeFeature(feature, excludedValues, path) {
  if (!isObject(feature)) throw new SkillError('FEATURE_INVALID', `${path} 不是对象`)
  const out = { kind: feature.kind }
  if (typeof feature.value === 'boolean') out.value = feature.value
  else if (typeof feature.value === 'number') out.value = sanitizeString(feature.value, excludedValues, { path })
  else out.value = sanitizeString(feature.value, excludedValues, { path })
  if (feature.match !== undefined) out.match = feature.match
  return out
}

function sanitizeLocator(locator, excludedValues, path) {
  if (!isObject(locator)) throw new SkillError('LOCATOR_INVALID', `${path} 不是语义定位对象`)
  const out = {}
  for (const key of ['text', 'textContains', 'desc', 'descContains']) {
    if (locator[key] !== undefined) out[key] = sanitizeString(locator[key], excludedValues, { path: `${path}.${key}` })
  }
  for (const key of ['textRegex', 'descRegex']) {
    if (locator[key] !== undefined) out[key] = sanitizeString(locator[key], excludedValues, { path: `${path}.${key}` })
  }
  for (const key of ['role', 'className', 'resourceId']) {
    if (locator[key] !== undefined) out[key] = String(locator[key])
  }
  for (const key of ['clickable', 'editable', 'checked', 'scrollable']) {
    if (typeof locator[key] === 'boolean') out[key] = locator[key]
  }
  if (locator.match !== undefined) out.match = locator.match
  if (locator.index !== undefined) out.index = locator.index
  if (locator.relative !== undefined) {
    if (!isObject(locator.relative)) throw new SkillError('LOCATOR_RELATIVE', `${path}.relative 不是对象`)
    out.relative = {
      of: sanitizeLocator(locator.relative.of, excludedValues, `${path}.relative.of`),
      direction: locator.relative.direction,
    }
    if (locator.relative.maxDistance !== undefined) out.relative.maxDistance = locator.relative.maxDistance
  }
  // Coordinate fields are dropped on purpose: only semantics and relative
  // position may be persisted; validation rejects a locator left without them.
  return out
}

// Only the last gate (validateSkill) decides whether a learned skill is
// complete, but provenance checks here stop unsafe flows before they become skills.
export function learnSkillFromTrajectory(trajectory, { now = Date.now(), policy: enginePolicy } = {}) {
  if (!isObject(trajectory)) throw new SkillError('TRAJECTORY_INVALID', 'trajectory 必须是对象')
  if (trajectory.verification?.verified !== true) {
    throw new SkillError('UNVERIFIED_TRAJECTORY', '只有成功验证过的流程才能沉淀为技能')
  }
  const app = trajectory.app
  if (!isObject(app) || typeof app.package !== 'string' || !app.package.includes('.')) {
    throw new SkillError('APP_INVALID', 'trajectory.app 需要 package/versionName')
  }
  const version = app.versionName ?? app.version
  if (typeof version !== 'string' || version.trim().length === 0) {
    throw new SkillError('APP_VERSION', 'trajectory.app 需要 versionName')
  }
  if (isForbiddenPackage(app.package)) {
    throw new SkillError('PERMISSION_BYPASS_FORBIDDEN', '不得学习系统设置/权限/安装器界面的操作')
  }
  if (Array.isArray(trajectory.observedPackages) && trajectory.observedPackages.some((pkg) => isForbiddenPackage(pkg))) {
    throw new SkillError('PERMISSION_BYPASS_FORBIDDEN', '探索过程经过了系统权限/安装器界面，学习不能绕过权限，交还用户手动授权')
  }
  if (!Array.isArray(trajectory.steps) || trajectory.steps.length === 0) {
    throw new SkillError('TRAJECTORY_INVALID', 'trajectory.steps 不能为空')
  }
  if (trajectory.steps.some((step) => step?.bypassPermission === true || step?.systemDialog === true)) {
    throw new SkillError('PERMISSION_BYPASS_FORBIDDEN', '步骤涉及系统权限/对话框，不能沉淀为技能')
  }

  const excludedValues = excludedList(trajectory)
  const name = sanitizeString(trajectory.name, excludedValues, { path: 'name' })
  const goal = sanitizeString(trajectory.goal, excludedValues, { path: 'goal' })
  if (name.length === 0 || goal.length === 0) throw new SkillError('TRAJECTORY_INVALID', 'name/goal 不能为空')
  const keywords = (trajectory.intent?.keywords ?? [trajectory.name]).map((k) => sanitizeString(k, excludedValues, { path: 'intent.keywords' })).filter(Boolean)

  if (!isObject(trajectory.pages) || Object.keys(trajectory.pages).length === 0) {
    throw new SkillError('TRAJECTORY_INVALID', 'trajectory.pages 需要提供访问过的页面快照')
  }
  const pages = {}
  for (const [pageId, entry] of Object.entries(trajectory.pages)) {
    let features
    if (Array.isArray(entry?.features)) {
      features = entry.features.map((f, i) => sanitizeFeature(f, excludedValues, `pages.${pageId}[${i}]`))
    } else {
      const snapshot = normalizeSnapshot(entry?.snapshot ?? entry, { package: app.package })
      features = extractPageFeatures(snapshot, { excludeValues: excludedValues })
    }
    if (!Array.isArray(features) || features.length === 0) {
      throw new SkillError('PAGE_FEATURES', `页面 ${pageId} 无法提取结构特征（可能全是用户数据）`)
    }
    pages[pageId] = features
  }

  const inputsByName = new Map()
  const declaredInputs = new Map()
  for (const entry of trajectory.inputs ?? []) {
    if (!isObject(entry) || typeof entry.name !== 'string') continue
    declaredInputs.set(entry.name, entry)
  }
  const steps = []
  const stepIds = new Set()
  trajectory.steps.forEach((rawStep, index) => {
    const doValue = rawStep.do ?? rawStep.type
    if (!STEP_DO.includes(doValue)) {
      throw new SkillError('STEP_DO', `不支持的探索动作: ${String(doValue)}`)
    }
    let id = typeof rawStep.id === 'string' ? rawStep.id : `s${index + 1}`
    while (stepIds.has(id)) id = `${id}_${index}`
    stepIds.add(id)
    const step = { id, do: doValue }

    if (doValue === 'tap' || doValue === 'input') {
      if (!rawStep.target) throw new SkillError('STEP_TARGET', `步骤 ${id} 缺少语义 target`)
      step.target = sanitizeLocator(rawStep.target, excludedValues, `steps[${index}].target`)
    } else if (rawStep.target !== undefined) {
      step.target = sanitizeLocator(rawStep.target, excludedValues, `steps[${index}].target`)
    }

    if (doValue === 'input') {
      const rawInput = isObject(rawStep.input) ? rawStep.input : {}
      const variable = rawInput.variable ?? rawStep.variable ?? `input_${index + 1}`
      if (!VARIABLE_RE.test(variable)) throw new SkillError('INPUT_VARIABLE', `非法输入变量名: ${String(variable)}`)
      const declared = declaredInputs.get(variable)
      const label = [rawStep.target?.desc, rawStep.target?.text, rawInput.description].filter(Boolean).join(' ')
      let kind = rawInput.kind ?? declared?.kind ?? 'text'
      if (kind === 'text' && secretLabelHint(label)) kind = 'password'
      const secretKind = SECRET_INPUT_KINDS.has(kind) || declared?.secret === true
      const entry = {
        name: variable,
        kind: secretKind && kind === 'text' ? 'secret' : kind,
        required: declared?.required !== false,
        description: typeof declared?.description === 'string'
          ? sanitizeString(declared.description, excludedValues, { path: `inputs.${variable}.description` })
          : '',
        secret: secretKind,
      }
      if (!inputsByName.has(variable)) inputsByName.set(variable, entry)
      step.input = { variable, kind: entry.kind, required: entry.required }
    }

    if (rawStep.page !== undefined) step.page = rawStep.page
    if (rawStep.expect !== undefined) {
      if (!isObject(rawStep.expect)) throw new SkillError('EXPECT_INVALID', `步骤 ${id} expect 非法`)
      const expect = {}
      if (rawStep.expect.page !== undefined) expect.page = rawStep.expect.page
      if (rawStep.expect.features !== undefined) {
        expect.features = rawStep.expect.features.map((f, i) => sanitizeFeature(f, excludedValues, `steps[${index}].expect.features[${i}]`))
      }
      step.expect = expect
    }
    if (rawStep.when !== undefined && isObject(rawStep.when)) {
      step.when = {
        ...(rawStep.when.page !== undefined ? { page: rawStep.when.page } : {}),
        ...(rawStep.when.feature !== undefined ? { feature: sanitizeFeature(rawStep.when.feature, excludedValues, `steps[${index}].when.feature`) } : {}),
      }
    }
    const label = [rawStep.target?.text, rawStep.target?.desc].filter(Boolean).join(' ')
    if (permissionDialogTerm(label)) {
      throw new SkillError('PERMISSION_BYPASS_FORBIDDEN', `步骤 ${id} 点击的是权限/系统弹窗控件，学习不能绕过权限`)
    }
    const sensitive = rawStep.sensitive === true
      || (doValue === 'tap' && Boolean(sensitiveTerm(label)))
      || (doValue === 'input' && SENSITIVE_INPUT_KINDS.has(step.input?.kind ?? ''))
    if (sensitive) step.sensitive = true
    if (typeof rawStep.timeoutMs === 'number') step.timeoutMs = rawStep.timeoutMs
    steps.push(step)
  })

  // Infer inputs that only appeared on steps.
  const inputs = [...inputsByName.values()]
  for (const step of steps) {
    if (step.do !== 'input') continue
    if (!inputs.some((entry) => entry.name === step.input.variable)) {
      const declared = declaredInputs.get(step.input.variable)
      if (declared) {
        const kind = declared.kind ?? 'text'
        inputs.push({
          name: declared.name,
          kind,
          required: declared.required !== false,
          description: typeof declared.description === 'string' ? declared.description : '',
          secret: SECRET_INPUT_KINDS.has(kind) || declared.secret === true,
        })
      }
    }
  }

  if (!isObject(trajectory.success)) throw new SkillError('TRAJECTORY_INVALID', 'trajectory.success 必须描述成功状态')
  const success = {}
  if (trajectory.success.page !== undefined) success.page = trajectory.success.page
  if (trajectory.success.features !== undefined) {
    success.features = trajectory.success.features.map((f, i) => sanitizeFeature(f, excludedValues, `success.features[${i}]`))
  }
  if (trajectory.success.anyOf !== undefined) {
    success.anyOf = trajectory.success.anyOf.map((f, i) => sanitizeFeature(f, excludedValues, `success.anyOf[${i}]`))
  }

  const failureRecovery = (trajectory.failureRecovery ?? []).map((rule, i) => {
    if (!isObject(rule)) throw new SkillError('RECOVERY_RULE', `failureRecovery[${i}] 非法`)
    const match = {}
    if (rule.match?.code !== undefined) match.code = rule.match.code
    if (rule.match?.feature !== undefined) match.feature = sanitizeFeature(rule.match.feature, excludedValues, `failureRecovery[${i}].match.feature`)
    const out = { match, action: rule.action }
    if (rule.action === 'dismiss') {
      out.target = sanitizeLocator(rule.target, excludedValues, `failureRecovery[${i}].target`)
    }
    if (rule.maxAttempts !== undefined) out.maxAttempts = rule.maxAttempts
    return out
  })

  const policy = { ...DEFAULT_POLICY, ...(enginePolicy ?? {}), ...(trajectory.policy ?? {}) }
  const nowIso = new Date(now).toISOString()
  const session = isObject(trajectory.session) ? trajectory.session : {}
  const hash = crypto.createHash('sha256').update(`${app.package}|${name}|${goal}`).digest('hex').slice(0, 10)
  const id = `${app.package.toLowerCase()}.skill-${hash}`
  const sessionId = typeof session.id === 'string' && session.id.length > 0 && !looksLikeSecretValue(session.id)
    ? session.id.slice(0, 32)
    : 'exploration'

  const skill = {
    schema: SKILL_SCHEMA,
    id,
    revision: 0,
    name,
    goal,
    intent: { keywords: keywords.length > 0 ? [...new Set(keywords)] : [name] },
    app: {
      package: app.package,
      version,
      ...(Number.isInteger(app.versionCode) ? { versionCode: app.versionCode } : {}),
    },
    preconditions: {
      appForeground: true,
      startPage: trajectory.startPage ?? 'home',
      requiredPermissions: ['accessibility', 'appAuthorized'],
    },
    pages,
    steps,
    success,
    failureRecovery,
    policy,
    inputs,
    sensitivity: {
      requiresConfirmation: steps.some((step) => step.sensitive === true),
      sensitiveSteps: steps.filter((step) => step.sensitive === true).map((step) => step.id),
      secretInputs: inputs.filter((entry) => entry.secret === true).map((entry) => entry.name),
    },
    stats: {
      createdAt: nowIso,
      learnedFrom: sessionId,
      lastValidatedAt: nowIso,
      lastValidatedVersion: version,
      lastRunAt: nowIso,
      runs: 1,
      successes: 1,
      failures: 0,
      consecutiveFailures: 0,
      successRate: 1,
      avgDurationMs: typeof session.durationMs === 'number' ? session.durationMs : null,
      history: [{
        at: nowIso,
        ok: true,
        code: 'LEARNED',
        mode: 'explore',
        durationMs: typeof session.durationMs === 'number' ? session.durationMs : 0,
        appVersion: version,
      }],
      baseline: {
        modelCalls: typeof session.modelCalls === 'number' ? session.modelCalls : 0,
        durationMs: typeof session.durationMs === 'number' ? session.durationMs : 0,
        actions: typeof session.actions === 'number' ? session.actions : steps.length,
      },
    },
    status: 'validated',
  }
  assertValidSkill(skill)
  return skill
}

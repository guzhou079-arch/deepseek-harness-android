import { SkillError } from './errors.js'
import { looksLikeSecretValue } from './safety.js'

export const SKILL_SCHEMA = 'dsh.app-skill/v1'

export const STATUSES = Object.freeze(['validated', 'stale', 'quarantined', 'retired'])

export const DEFAULT_POLICY = Object.freeze({
  maxConsecutiveFailures: 2,
  cooldownMs: 10 * 60 * 1000,
  maxRecoveryActions: 2,
  verifyTimeoutMs: 1500,
  pollMs: 100,
  revalidateOnVersionChange: true,
  maxHistory: 50,
})

export const LIMITS = Object.freeze({
  maxSteps: 40,
  maxPages: 20,
  maxPageFeatures: 12,
  maxRecoveryRules: 8,
  maxInputs: 12,
})

export const STEP_DO = Object.freeze(['tap', 'input', 'back', 'wait', 'assert'])

export const FEATURE_KINDS = Object.freeze([
  'text', 'desc', 'role', 'resourceId', 'className', 'package',
  'editable', 'checked', 'selected', 'clickable',
])

const LOCATOR_ALLOWED = new Set([
  'text', 'textContains', 'textRegex', 'desc', 'descContains', 'descRegex',
  'role', 'className', 'resourceId', 'clickable', 'editable', 'checked',
  'match', 'index', 'relative', 'scrollable',
])

// Coordinates are deliberately rejected even when a semantic locator is also
// present: a persisted skill must stay valid after layout shifts and resolution.
const LOCATOR_FORBIDDEN = new Set([
  'x', 'y', 'fx', 'fy', 'coords', 'bounds', 'position', 'positionHint',
  'point', 'center', 'px', 'py', 'left', 'top', 'width', 'height',
])

const LOCATOR_SEMANTIC_KEYS = [
  'text', 'textContains', 'textRegex', 'desc', 'descContains', 'descRegex', 'resourceId', 'relative',
]

export const RECOVERY_ACTIONS = Object.freeze(['dismiss', 'back', 'wait', 'retry-step', 'explore', 'abort'])

export const INPUT_KINDS = Object.freeze(['text', 'secret', 'otp', 'password', 'payment'])

const SECRET_FIELD_KEYS = new Set([
  'password', 'passwd', 'otp', 'verificationCode', 'cardNumber', 'cvv', 'paymentInfo',
  'credentials', 'accessToken', 'refreshToken', 'passwordValue', 'pinValue', 'secretValue',
])

const ROOT_ALLOWED = new Set([
  'schema', 'id', 'revision', 'name', 'goal', 'intent', 'app', 'preconditions', 'pages', 'steps',
  'success', 'failureRecovery', 'policy', 'inputs', 'sensitivity', 'stats', 'status',
  'staleReason', 'cooldownUntil', 'quarantineReason', 'quarantinedAt',
])

const INPUT_LITERAL_KEYS = ['value', 'text', 'literal', 'default', 'secretValue']

const PACKAGE_RE = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$/
const SKILL_ID_RE = /^[a-z0-9][a-z0-9._-]{2,120}$/
const PAGE_ID_RE = /^[a-z][a-z0-9_-]{0,31}$/
const VARIABLE_RE = /^[A-Za-z_][A-Za-z0-9_]{0,40}$/
const CODE_RE = /^[A-Z][A-Z0-9_]{1,40}$/

export class SkillValidationError extends SkillError {
  constructor(errors) {
    super('SKILL_INVALID', `invalid app skill: ${errors.map((e) => `${e.path}: ${e.message}`).join('; ')}`)
    this.name = 'SkillValidationError'
    this.errors = errors
  }
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function isIsoLike(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)
}

function validateFeature(feature, path, errors) {
  if (!isObject(feature)) {
    errors.push({ code: 'FEATURE_INVALID', path, message: '页面特征必须是对象' })
    return
  }
  const allowed = new Set(['kind', 'value', 'match'])
  for (const key of Object.keys(feature)) {
    if (!allowed.has(key)) errors.push({ code: 'FEATURE_UNKNOWN_KEY', path: `${path}.${key}`, message: '未知的页面特征字段' })
  }
  if (!FEATURE_KINDS.includes(feature.kind)) {
    errors.push({ code: 'FEATURE_KIND', path: `${path}.kind`, message: `不支持的页面特征类型: ${String(feature.kind)}` })
    return
  }
  const booleanKinds = new Set(['editable', 'checked', 'selected', 'clickable'])
  if (booleanKinds.has(feature.kind)) {
    if (typeof feature.value !== 'boolean') {
      errors.push({ code: 'FEATURE_VALUE', path: `${path}.value`, message: `${feature.kind} 特征的值必须是布尔` })
    }
  } else if (!isNonEmptyString(feature.value)) {
    errors.push({ code: 'FEATURE_VALUE', path: `${path}.value`, message: '页面特征的文本值不能为空' })
  }
  if (feature.match !== undefined) {
    if (!['exact', 'contains', 'regex'].includes(feature.match)) {
      errors.push({ code: 'FEATURE_MATCH', path: `${path}.match`, message: 'match 只能是 exact/contains/regex' })
    } else if (feature.match === 'regex' && typeof feature.value === 'string') {
      try { new RegExp(feature.value) } catch {
        errors.push({ code: 'FEATURE_REGEX', path: `${path}.value`, message: '页面特征正则无法编译' })
      }
    }
  }
}

function validateLocator(locator, path, errors, { allowRelative = true } = {}) {
  if (!isObject(locator)) {
    errors.push({ code: 'LOCATOR_INVALID', path, message: 'target 必须是语义定位对象' })
    return false
  }
  let ok = true
  for (const key of Object.keys(locator)) {
    if (LOCATOR_FORBIDDEN.has(key)) {
      errors.push({ code: 'COORDINATE_NOT_ALLOWED', path: `${path}.${key}`, message: '技能不得保存固定点击坐标；请用控件语义、页面特征或 relative 相对位置' })
      ok = false
    } else if (!LOCATOR_ALLOWED.has(key)) {
      errors.push({ code: 'LOCATOR_UNKNOWN_KEY', path: `${path}.${key}`, message: '未知的定位字段' })
      ok = false
    }
  }
  if (!LOCATOR_SEMANTIC_KEYS.some((key) => locator[key] !== undefined)) {
    errors.push({ code: 'LOCATOR_NOT_SEMANTIC', path, message: 'target 必须包含文本/描述/资源 id/相对位置等语义定位' })
    ok = false
  }
  for (const key of ['text', 'textContains', 'desc', 'descContains']) {
    if (locator[key] !== undefined && !isNonEmptyString(locator[key])) {
      errors.push({ code: 'LOCATOR_VALUE', path: `${path}.${key}`, message: '定位文本不能为空' })
      ok = false
    }
  }
  for (const key of ['textRegex', 'descRegex']) {
    if (locator[key] !== undefined) {
      if (!isNonEmptyString(locator[key])) {
        errors.push({ code: 'LOCATOR_VALUE', path: `${path}.${key}`, message: '定位正则不能为空' })
        ok = false
      } else {
        try { new RegExp(locator[key]) } catch {
          errors.push({ code: 'LOCATOR_REGEX', path: `${path}.${key}`, message: '定位正则无法编译' })
          ok = false
        }
      }
    }
  }
  if (locator.match !== undefined && !['exact', 'contains', 'regex'].includes(locator.match)) {
    errors.push({ code: 'LOCATOR_MATCH', path: `${path}.match`, message: 'match 只能是 exact/contains/regex' })
    ok = false
  }
  if (locator.index !== undefined && (!Number.isInteger(locator.index) || locator.index < 0)) {
    errors.push({ code: 'LOCATOR_INDEX', path: `${path}.index`, message: 'index 必须是非负整数' })
    ok = false
  }
  for (const key of ['clickable', 'editable', 'checked', 'scrollable']) {
    if (locator[key] !== undefined && typeof locator[key] !== 'boolean') {
      errors.push({ code: 'LOCATOR_FLAG', path: `${path}.${key}`, message: `${key} 必须是布尔` })
      ok = false
    }
  }
  if (locator.relative !== undefined) {
    if (!allowRelative) {
      errors.push({ code: 'LOCATOR_RELATIVE_NESTED', path: `${path}.relative`, message: 'relative 不允许嵌套' })
      ok = false
    } else if (!isObject(locator.relative)) {
      errors.push({ code: 'LOCATOR_RELATIVE', path: `${path}.relative`, message: 'relative 必须是对象' })
      ok = false
    } else {
      const rel = locator.relative
      for (const key of Object.keys(rel)) {
        if (!['of', 'direction', 'maxDistance'].includes(key)) {
          errors.push({ code: 'LOCATOR_UNKNOWN_KEY', path: `${path}.relative.${key}`, message: '未知的相对定位字段' })
          ok = false
        }
      }
      if (!['rightOf', 'leftOf', 'above', 'below'].includes(rel.direction)) {
        errors.push({ code: 'LOCATOR_DIRECTION', path: `${path}.relative.direction`, message: 'direction 只能是 rightOf/leftOf/above/below' })
        ok = false
      }
      if (rel.maxDistance !== undefined && (typeof rel.maxDistance !== 'number' || !(rel.maxDistance > 0))) {
        errors.push({ code: 'LOCATOR_DISTANCE', path: `${path}.relative.maxDistance`, message: 'maxDistance 必须是正数' })
        ok = false
      }
      if (rel.of === undefined) {
        errors.push({ code: 'LOCATOR_RELATIVE', path: `${path}.relative.of`, message: 'relative.of 不能为空' })
        ok = false
      } else if (!validateLocator(rel.of, `${path}.relative.of`, errors, { allowRelative: false })) {
        ok = false
      }
    }
  }
  return ok
}

function validateExpect(expect, path, errors, pageIds) {
  if (!isObject(expect)) {
    errors.push({ code: 'EXPECT_INVALID', path, message: 'expect 必须是对象' })
    return
  }
  const allowed = new Set(['page', 'features'])
  for (const key of Object.keys(expect)) {
    if (!allowed.has(key)) errors.push({ code: 'EXPECT_UNKNOWN_KEY', path: `${path}.${key}`, message: '未知的 expect 字段' })
  }
  if (expect.page === undefined && expect.features === undefined) {
    errors.push({ code: 'EXPECT_EMPTY', path, message: 'expect 至少要有 page 或 features' })
  }
  if (expect.page !== undefined) {
    if (!isNonEmptyString(expect.page) || !pageIds.has(expect.page)) {
      errors.push({ code: 'PAGE_UNKNOWN', path: `${path}.page`, message: `引用了不存在的页面: ${String(expect.page)}` })
    }
  }
  if (expect.features !== undefined) {
    if (!Array.isArray(expect.features) || expect.features.length === 0) {
      errors.push({ code: 'EXPECT_FEATURES', path: `${path}.features`, message: 'expect.features 必须是非空数组' })
    } else {
      expect.features.forEach((f, i) => validateFeature(f, `${path}.features[${i}]`, errors))
    }
  }
}

function validateCondition(condition, path, errors, pageIds) {
  if (!isObject(condition)) {
    errors.push({ code: 'CONDITION_INVALID', path, message: '条件必须是对象' })
    return
  }
  const allowed = new Set(['page', 'feature', 'allOf', 'anyOf', 'not'])
  const keys = Object.keys(condition)
  for (const key of keys) {
    if (!allowed.has(key)) errors.push({ code: 'CONDITION_UNKNOWN_KEY', path: `${path}.${key}`, message: '未知的条件字段' })
  }
  if (keys.length === 0) {
    errors.push({ code: 'CONDITION_EMPTY', path, message: '条件不能为空' })
    return
  }
  if (condition.page !== undefined) {
    if (!isNonEmptyString(condition.page) || !pageIds.has(condition.page)) {
      errors.push({ code: 'PAGE_UNKNOWN', path: `${path}.page`, message: `引用了不存在的页面: ${String(condition.page)}` })
    }
  }
  if (condition.feature !== undefined) validateFeature(condition.feature, `${path}.feature`, errors)
  for (const key of ['allOf', 'anyOf']) {
    if (condition[key] !== undefined) {
      if (!Array.isArray(condition[key]) || condition[key].length === 0) {
        errors.push({ code: 'CONDITION_LIST', path: `${path}.${key}`, message: `${key} 必须是非空数组` })
      } else {
        condition[key].forEach((c, i) => validateCondition(c, `${path}.${key}[${i}]`, errors, pageIds))
      }
    }
  }
  if (condition.not !== undefined) validateCondition(condition.not, `${path}.not`, errors, pageIds)
}

function validateInputStep(input, path, errors, inputsByName) {
  if (!isObject(input)) {
    errors.push({ code: 'INPUT_INVALID', path, message: 'input 必须是对象' })
    return
  }
  const allowed = new Set(['variable', 'kind', 'required', 'description'])
  for (const key of Object.keys(input)) {
    if (INPUT_LITERAL_KEYS.includes(key)) {
      errors.push({ code: 'INPUT_LITERAL_NOT_ALLOWED', path: `${path}.${key}`, message: '不得保存输入字面值；值由运行时按变量名提供，密码/验证码等秘密只能运行时传入' })
    } else if (!allowed.has(key)) {
      errors.push({ code: 'INPUT_UNKNOWN_KEY', path: `${path}.${key}`, message: '未知的 input 字段' })
    }
  }
  if (!isNonEmptyString(input.variable) || !VARIABLE_RE.test(input.variable)) {
    errors.push({ code: 'INPUT_VARIABLE', path: `${path}.variable`, message: 'variable 必须是合法变量名' })
  }
  if (input.kind !== undefined && !INPUT_KINDS.includes(input.kind)) {
    errors.push({ code: 'INPUT_KIND', path: `${path}.kind`, message: `不支持的输入类型: ${String(input.kind)}` })
  }
  if (input.required !== undefined && typeof input.required !== 'boolean') {
    errors.push({ code: 'INPUT_REQUIRED', path: `${path}.required`, message: 'required 必须是布尔' })
  }
  if (input.description !== undefined && typeof input.description !== 'string') {
    errors.push({ code: 'INPUT_DESCRIPTION', path: `${path}.description`, message: 'description 必须是字符串' })
  }
  if (isNonEmptyString(input.variable) && inputsByName instanceof Set && !inputsByName.has(input.variable)) {
    errors.push({ code: 'INPUT_UNDECLARED', path: `${path}.variable`, message: `变量 ${input.variable} 未在 inputs 声明` })
  }
}

function validateStats(stats, path, errors) {
  if (!isObject(stats)) {
    errors.push({ code: 'STATS_INVALID', path, message: 'stats 必须是对象' })
    return
  }
  const allowed = new Set([
    'createdAt', 'learnedFrom', 'lastValidatedAt', 'lastValidatedVersion', 'lastRunAt',
    'runs', 'successes', 'failures', 'consecutiveFailures', 'successRate', 'avgDurationMs',
    'history', 'baseline',
  ])
  for (const key of Object.keys(stats)) {
    if (!allowed.has(key)) errors.push({ code: 'STATS_UNKNOWN_KEY', path: `${path}.${key}`, message: '未知的统计字段' })
  }
  for (const key of ['runs', 'successes', 'failures', 'consecutiveFailures']) {
    if (!Number.isInteger(stats[key]) || stats[key] < 0) {
      errors.push({ code: 'STATS_COUNT', path: `${path}.${key}`, message: `${key} 必须是非负整数` })
    }
  }
  if (stats.successRate !== null && stats.successRate !== undefined) {
    if (typeof stats.successRate !== 'number' || stats.successRate < 0 || stats.successRate > 1) {
      errors.push({ code: 'STATS_RATE', path: `${path}.successRate`, message: 'successRate 必须在 0-1 之间或为 null' })
    }
  }
  for (const key of ['createdAt', 'lastValidatedAt', 'lastRunAt']) {
    if (stats[key] !== null && stats[key] !== undefined && !isIsoLike(stats[key])) {
      errors.push({ code: 'STATS_TIME', path: `${path}.${key}`, message: `${key} 必须是 ISO 时间或 null` })
    }
  }
  if (stats.lastValidatedVersion !== null && stats.lastValidatedVersion !== undefined && typeof stats.lastValidatedVersion !== 'string') {
    errors.push({ code: 'STATS_VERSION', path: `${path}.lastValidatedVersion`, message: 'lastValidatedVersion 必须是字符串或 null' })
  }
  if (stats.avgDurationMs !== null && stats.avgDurationMs !== undefined && (typeof stats.avgDurationMs !== 'number' || stats.avgDurationMs < 0)) {
    errors.push({ code: 'STATS_DURATION', path: `${path}.avgDurationMs`, message: 'avgDurationMs 必须是非负数字或 null' })
  }
  if (stats.history !== undefined) {
    if (!Array.isArray(stats.history)) {
      errors.push({ code: 'STATS_HISTORY', path: `${path}.history`, message: 'history 必须是数组' })
    } else {
      stats.history.forEach((entry, i) => {
        const p = `${path}.history[${i}]`
        if (!isObject(entry)) {
          errors.push({ code: 'STATS_HISTORY_ENTRY', path: p, message: '历史条目必须是对象' })
          return
        }
        for (const key of Object.keys(entry)) {
          if (!['at', 'ok', 'code', 'mode', 'durationMs', 'appVersion'].includes(key)) {
            errors.push({ code: 'STATS_HISTORY_KEY', path: `${p}.${key}`, message: '历史条目只允许元数据字段' })
          }
        }
        if (!isIsoLike(entry.at)) errors.push({ code: 'STATS_HISTORY_TIME', path: `${p}.at`, message: 'at 必须是 ISO 时间' })
        if (typeof entry.ok !== 'boolean') errors.push({ code: 'STATS_HISTORY_OK', path: `${p}.ok`, message: 'ok 必须是布尔' })
        if (entry.code !== null && entry.code !== undefined && (typeof entry.code !== 'string' || entry.code.length > 60)) {
          errors.push({ code: 'STATS_HISTORY_CODE', path: `${p}.code`, message: 'code 必须是短字符串或 null' })
        }
        if (entry.durationMs !== undefined && (typeof entry.durationMs !== 'number' || entry.durationMs < 0)) {
          errors.push({ code: 'STATS_HISTORY_DURATION', path: `${p}.durationMs`, message: 'durationMs 必须是非负数字' })
        }
      })
    }
  }
  if (stats.baseline !== undefined) {
    if (!isObject(stats.baseline)) {
      errors.push({ code: 'STATS_BASELINE', path: `${path}.baseline`, message: 'baseline 必须是对象' })
    } else {
      for (const key of Object.keys(stats.baseline)) {
        if (!['modelCalls', 'durationMs', 'actions'].includes(key)) {
          errors.push({ code: 'STATS_BASELINE_KEY', path: `${path}.baseline.${key}`, message: '未知的基线字段' })
        }
      }
    }
  }
}

function scanPrivacy(value, path, errors) {
  if (typeof value === 'string') {
    if (looksLikeSecretValue(value)) {
      errors.push({ code: 'SECRET_VALUE_FORBIDDEN', path, message: '疑似卡号/验证码/token 的字面值不得写入技能' })
    }
    return
  }
  if (Array.isArray(value)) {
    value.forEach((entry, i) => scanPrivacy(entry, `${path}[${i}]`, errors))
    return
  }
  if (!isObject(value)) return
  for (const [key, child] of Object.entries(value)) {
    if (SECRET_FIELD_KEYS.has(key)) {
      errors.push({ code: 'SECRET_FIELD_FORBIDDEN', path: `${path}.${key}`, message: '技能不得包含密码/验证码/支付信息字段' })
    }
    if (key === 'input' && isObject(child)) {
      for (const literalKey of INPUT_LITERAL_KEYS) {
        if (child[literalKey] !== undefined) {
          errors.push({ code: 'INPUT_LITERAL_NOT_ALLOWED', path: `${path}.input.${literalKey}`, message: '输入值不得落盘，只能保存变量名' })
        }
      }
    }
    scanPrivacy(child, `${path}.${key}`, errors)
  }
}

export function validateSkill(skill) {
  const errors = []
  if (!isObject(skill)) {
    return [{ code: 'SKILL_INVALID', path: '$', message: '技能必须是对象' }]
  }
  for (const key of Object.keys(skill)) {
    if (!ROOT_ALLOWED.has(key)) {
      errors.push({ code: 'SKILL_UNKNOWN_KEY', path: key, message: '未知的技能字段' })
    }
  }
  if (skill.revision !== undefined && (!Number.isInteger(skill.revision) || skill.revision < 0)) {
    errors.push({ code: 'SKILL_REVISION', path: 'revision', message: 'revision 必须是非负整数' })
  }
  if (skill.staleReason !== undefined && skill.staleReason !== null && typeof skill.staleReason !== 'string') {
    errors.push({ code: 'SKILL_STALE_REASON', path: 'staleReason', message: 'staleReason 必须是字符串或 null' })
  }
  if (skill.cooldownUntil !== undefined && (typeof skill.cooldownUntil !== 'number' || skill.cooldownUntil < 0)) {
    errors.push({ code: 'SKILL_COOLDOWN', path: 'cooldownUntil', message: 'cooldownUntil 必须是非负时间戳' })
  }
  if (skill.quarantineReason !== undefined && skill.quarantineReason !== null && typeof skill.quarantineReason !== 'string') {
    errors.push({ code: 'SKILL_QUARANTINE', path: 'quarantineReason', message: 'quarantineReason 必须是字符串或 null' })
  }
  if (skill.quarantinedAt !== undefined && skill.quarantinedAt !== null && !isIsoLike(skill.quarantinedAt)) {
    errors.push({ code: 'SKILL_QUARANTINE', path: 'quarantinedAt', message: 'quarantinedAt 必须是 ISO 时间或 null' })
  }
  if (skill.schema !== SKILL_SCHEMA) {
    errors.push({ code: 'SCHEMA_VERSION', path: 'schema', message: `schema 必须是 ${SKILL_SCHEMA}` })
  }
  if (!isNonEmptyString(skill.id) || !SKILL_ID_RE.test(skill.id)) {
    errors.push({ code: 'SKILL_ID', path: 'id', message: 'id 必须匹配 ^[a-z0-9][a-z0-9._-]{2,120}$' })
  }
  if (!isNonEmptyString(skill.name) || skill.name.length > 80) {
    errors.push({ code: 'SKILL_NAME', path: 'name', message: 'name 必须是 1-80 字的字符串' })
  }
  if (!isNonEmptyString(skill.goal) || skill.goal.length > 200) {
    errors.push({ code: 'SKILL_GOAL', path: 'goal', message: 'goal 必须是 1-200 字的字符串' })
  }
  if (!STATUSES.includes(skill.status)) {
    errors.push({ code: 'SKILL_STATUS', path: 'status', message: `status 必须是 ${STATUSES.join('/')}` })
  }

  if (!isObject(skill.app)) {
    errors.push({ code: 'APP_INVALID', path: 'app', message: 'app 必须是对象' })
  } else {
    if (!isNonEmptyString(skill.app.package) || !PACKAGE_RE.test(skill.app.package)) {
      errors.push({ code: 'APP_PACKAGE', path: 'app.package', message: 'app.package 必须是合法包名' })
    }
    if (!isNonEmptyString(skill.app.version)) {
      errors.push({ code: 'APP_VERSION', path: 'app.version', message: 'app.version 必须是应用版本名' })
    }
    if (skill.app.versionCode !== undefined && !Number.isInteger(skill.app.versionCode)) {
      errors.push({ code: 'APP_VERSION_CODE', path: 'app.versionCode', message: 'app.versionCode 必须是整数' })
    }
  }

  if (!isObject(skill.preconditions)) {
    errors.push({ code: 'PRECONDITIONS_INVALID', path: 'preconditions', message: 'preconditions 必须是对象' })
  } else {
    const allowed = new Set(['appForeground', 'startPage', 'requiredPermissions'])
    for (const key of Object.keys(skill.preconditions)) {
      if (!allowed.has(key)) errors.push({ code: 'PRECONDITIONS_UNKNOWN_KEY', path: `preconditions.${key}`, message: '未知的前置条件字段' })
    }
    if (skill.preconditions.appForeground !== undefined && typeof skill.preconditions.appForeground !== 'boolean') {
      errors.push({ code: 'PRECONDITIONS_FLAG', path: 'preconditions.appForeground', message: 'appForeground 必须是布尔' })
    }
    if (skill.preconditions.requiredPermissions !== undefined) {
      if (!Array.isArray(skill.preconditions.requiredPermissions) || skill.preconditions.requiredPermissions.some((p) => !['accessibility', 'appAuthorized'].includes(p))) {
        errors.push({ code: 'PRECONDITIONS_PERMISSIONS', path: 'preconditions.requiredPermissions', message: 'requiredPermissions 只允许 accessibility/appAuthorized' })
      }
    }
  }

  if (!isObject(skill.pages) || Object.keys(skill.pages).length === 0) {
    errors.push({ code: 'PAGES_INVALID', path: 'pages', message: 'pages 必须是非空对象' })
  } else {
    const pageIds = new Set(Object.keys(skill.pages))
    if (pageIds.size > LIMITS.maxPages) {
      errors.push({ code: 'PAGES_LIMIT', path: 'pages', message: `页面数不能超过 ${LIMITS.maxPages}` })
    }
    for (const [pageId, features] of Object.entries(skill.pages)) {
      if (!PAGE_ID_RE.test(pageId)) {
        errors.push({ code: 'PAGE_ID', path: `pages.${pageId}`, message: '页面 id 必须是小写标识符' })
      }
      if (!Array.isArray(features) || features.length === 0 || features.length > LIMITS.maxPageFeatures) {
        errors.push({ code: 'PAGE_FEATURES', path: `pages.${pageId}`, message: `页面特征必须是 1-${LIMITS.maxPageFeatures} 项数组` })
        continue
      }
      features.forEach((f, i) => validateFeature(f, `pages.${pageId}[${i}]`, errors))
    }
    if (skill.preconditions && skill.preconditions.startPage !== undefined && !pageIds.has(skill.preconditions.startPage)) {
      errors.push({ code: 'PAGE_UNKNOWN', path: 'preconditions.startPage', message: `引用了不存在的页面: ${String(skill.preconditions.startPage)}` })
    }

    // inputs must be known before steps are validated.
    const inputsByName = new Set()
    if (skill.inputs !== undefined) {
      if (!Array.isArray(skill.inputs) || skill.inputs.length > LIMITS.maxInputs) {
        errors.push({ code: 'INPUTS_INVALID', path: 'inputs', message: `inputs 必须是数组且不超过 ${LIMITS.maxInputs} 项` })
      } else {
        skill.inputs.forEach((input, i) => {
          const p = `inputs[${i}]`
          if (!isObject(input)) {
            errors.push({ code: 'INPUTS_ENTRY', path: p, message: 'inputs 条目必须是对象' })
            return
          }
          for (const key of Object.keys(input)) {
            if (!['name', 'description', 'kind', 'required', 'secret'].includes(key)) {
              errors.push({ code: 'INPUTS_UNKNOWN_KEY', path: `${p}.${key}`, message: '未知的 inputs 字段' })
            }
          }
          if (!isNonEmptyString(input.name) || !VARIABLE_RE.test(input.name)) {
            errors.push({ code: 'INPUTS_NAME', path: `${p}.name`, message: '变量名不合法' })
          } else if (inputsByName.has(input.name)) {
            errors.push({ code: 'INPUTS_DUPLICATE', path: `${p}.name`, message: `变量 ${input.name} 重复声明` })
          } else {
            inputsByName.add(input.name)
          }
          if (input.kind !== undefined && !INPUT_KINDS.includes(input.kind)) {
            errors.push({ code: 'INPUTS_KIND', path: `${p}.kind`, message: '不支持的输入类型' })
          }
          if (input.secret !== undefined && typeof input.secret !== 'boolean') {
            errors.push({ code: 'INPUTS_SECRET', path: `${p}.secret`, message: 'secret 必须是布尔' })
          }
        })
      }
    }

    if (!Array.isArray(skill.steps) || skill.steps.length === 0 || skill.steps.length > LIMITS.maxSteps) {
      errors.push({ code: 'STEPS_INVALID', path: 'steps', message: `steps 必须是 1-${LIMITS.maxSteps} 项数组` })
    } else {
      const stepIds = new Set()
      skill.steps.forEach((step, i) => {
        const p = `steps[${i}]`
        if (!isObject(step)) {
          errors.push({ code: 'STEP_INVALID', path: p, message: '步骤必须是对象' })
          return
        }
        const allowed = new Set(['id', 'do', 'target', 'input', 'page', 'expect', 'when', 'sensitive', 'timeoutMs'])
        for (const key of Object.keys(step)) {
          if (key === 'x' || key === 'y' || key === 'fx' || key === 'fy' || key === 'coords') {
            errors.push({ code: 'COORDINATE_NOT_ALLOWED', path: `${p}.${key}`, message: '步骤不得保存固定点击坐标' })
          } else if (!allowed.has(key)) {
            errors.push({ code: 'STEP_UNKNOWN_KEY', path: `${p}.${key}`, message: '未知的步骤字段' })
          }
        }
        if (!isNonEmptyString(step.id) || !/^[a-z][a-z0-9_-]{0,30}$/.test(step.id)) {
          errors.push({ code: 'STEP_ID', path: `${p}.id`, message: '步骤 id 不合法' })
        } else if (stepIds.has(step.id)) {
          errors.push({ code: 'STEP_ID_DUPLICATE', path: `${p}.id`, message: `步骤 id ${step.id} 重复` })
        } else {
          stepIds.add(step.id)
        }
        if (!STEP_DO.includes(step.do)) {
          errors.push({ code: 'STEP_DO', path: `${p}.do`, message: `不支持的步骤动作: ${String(step.do)}` })
        }
        if (step.page !== undefined) {
          if (!isNonEmptyString(step.page) || !pageIds.has(step.page)) {
            errors.push({ code: 'PAGE_UNKNOWN', path: `${p}.page`, message: `引用了不存在的页面: ${String(step.page)}` })
          }
        }
        if (step.sensitive !== undefined && typeof step.sensitive !== 'boolean') {
          errors.push({ code: 'STEP_SENSITIVE', path: `${p}.sensitive`, message: 'sensitive 必须是布尔' })
        }
        if (step.timeoutMs !== undefined && (typeof step.timeoutMs !== 'number' || step.timeoutMs < 50 || step.timeoutMs > 60000)) {
          errors.push({ code: 'STEP_TIMEOUT', path: `${p}.timeoutMs`, message: 'timeoutMs 必须在 50-60000 之间' })
        }
        const needsTarget = step.do === 'tap' || step.do === 'input'
        if (needsTarget && step.target === undefined) {
          errors.push({ code: 'STEP_TARGET', path: `${p}.target`, message: `${step.do} 步骤必须提供语义 target` })
        }
        if (step.target !== undefined) validateLocator(step.target, `${p}.target`, errors)
        if (step.do === 'back' && step.target !== undefined) {
          errors.push({ code: 'STEP_TARGET', path: `${p}.target`, message: 'back 步骤不应带 target' })
        }
        if (step.do === 'input') {
          if (step.input === undefined) {
            errors.push({ code: 'STEP_INPUT', path: `${p}.input`, message: 'input 步骤必须声明输入变量' })
          } else {
            validateInputStep(step.input, `${p}.input`, errors, inputsByName)
          }
        } else if (step.input !== undefined) {
          errors.push({ code: 'STEP_INPUT', path: `${p}.input`, message: '只有 input 步骤可以带 input' })
        }
        if ((step.do === 'wait' || step.do === 'assert') && step.expect === undefined && step.target === undefined) {
          errors.push({ code: 'STEP_EXPECT', path: `${p}.expect`, message: `${step.do} 步骤需要 expect 或 target` })
        }
        if (step.expect !== undefined) validateExpect(step.expect, `${p}.expect`, errors, pageIds)
        if (step.when !== undefined) validateCondition(step.when, `${p}.when`, errors, pageIds)
      })
    }
  }

  if (!isObject(skill.success)) {
    errors.push({ code: 'SUCCESS_INVALID', path: 'success', message: 'success 必须是对象' })
  } else {
    const pageIds = isObject(skill.pages) ? new Set(Object.keys(skill.pages)) : new Set()
    for (const key of Object.keys(skill.success)) {
      if (!['page', 'features', 'anyOf'].includes(key)) {
        errors.push({ code: 'SUCCESS_UNKNOWN_KEY', path: `success.${key}`, message: '未知的成功验证字段' })
      }
    }
    if (skill.success.page === undefined && skill.success.features === undefined && skill.success.anyOf === undefined) {
      errors.push({ code: 'SUCCESS_EMPTY', path: 'success', message: '成功验证至少需要 page/features/anyOf 之一' })
    }
    if (skill.success.page !== undefined && (!isNonEmptyString(skill.success.page) || !pageIds.has(skill.success.page))) {
      errors.push({ code: 'PAGE_UNKNOWN', path: 'success.page', message: `引用了不存在的页面: ${String(skill.success.page)}` })
    }
    if (skill.success.features !== undefined) {
      if (!Array.isArray(skill.success.features) || skill.success.features.length === 0) {
        errors.push({ code: 'SUCCESS_FEATURES', path: 'success.features', message: 'success.features 必须是非空数组' })
      } else {
        skill.success.features.forEach((f, i) => validateFeature(f, `success.features[${i}]`, errors))
      }
    }
    if (skill.success.anyOf !== undefined) {
      if (!Array.isArray(skill.success.anyOf) || skill.success.anyOf.length === 0) {
        errors.push({ code: 'SUCCESS_ANYOF', path: 'success.anyOf', message: 'success.anyOf 必须是非空数组' })
      } else {
        skill.success.anyOf.forEach((f, i) => validateFeature(f, `success.anyOf[${i}]`, errors))
      }
    }
  }

  if (skill.failureRecovery !== undefined) {
    if (!Array.isArray(skill.failureRecovery) || skill.failureRecovery.length > LIMITS.maxRecoveryRules) {
      errors.push({ code: 'RECOVERY_INVALID', path: 'failureRecovery', message: `failureRecovery 必须是数组且不超过 ${LIMITS.maxRecoveryRules} 条` })
    } else {
      skill.failureRecovery.forEach((rule, i) => {
        const p = `failureRecovery[${i}]`
        if (!isObject(rule)) {
          errors.push({ code: 'RECOVERY_RULE', path: p, message: '失败恢复规则必须是对象' })
          return
        }
        for (const key of Object.keys(rule)) {
          if (!['match', 'action', 'target', 'maxAttempts'].includes(key)) {
            errors.push({ code: 'RECOVERY_UNKNOWN_KEY', path: `${p}.${key}`, message: '未知的失败恢复字段' })
          }
        }
        if (!isObject(rule.match) || (rule.match.code === undefined && rule.match.feature === undefined)) {
          errors.push({ code: 'RECOVERY_MATCH', path: `${p}.match`, message: '失败恢复规则需要 match.code 或 match.feature' })
        } else {
          if (rule.match.code !== undefined && (typeof rule.match.code !== 'string' || !CODE_RE.test(rule.match.code))) {
            errors.push({ code: 'RECOVERY_CODE', path: `${p}.match.code`, message: 'match.code 必须是错误码' })
          }
          if (rule.match.feature !== undefined) validateFeature(rule.match.feature, `${p}.match.feature`, errors)
        }
        if (!RECOVERY_ACTIONS.includes(rule.action)) {
          errors.push({ code: 'RECOVERY_ACTION', path: `${p}.action`, message: `不支持的恢复动作: ${String(rule.action)}` })
        }
        if (rule.action === 'dismiss') {
          if (rule.target === undefined) errors.push({ code: 'RECOVERY_TARGET', path: `${p}.target`, message: 'dismiss 恢复需要语义 target' })
          else validateLocator(rule.target, `${p}.target`, errors)
        } else if (rule.target !== undefined) {
          errors.push({ code: 'RECOVERY_TARGET', path: `${p}.target`, message: '只有 dismiss 可以带 target' })
        }
        if (rule.maxAttempts !== undefined && (!Number.isInteger(rule.maxAttempts) || rule.maxAttempts < 1 || rule.maxAttempts > 2)) {
          errors.push({ code: 'RECOVERY_ATTEMPTS', path: `${p}.maxAttempts`, message: 'maxAttempts 只能是 1 或 2' })
        }
      })
    }
  }

  if (skill.policy !== undefined) {
    if (!isObject(skill.policy)) {
      errors.push({ code: 'POLICY_INVALID', path: 'policy', message: 'policy 必须是对象' })
    } else {
      for (const [key, value] of Object.entries(skill.policy)) {
        if (!(key in DEFAULT_POLICY)) {
          errors.push({ code: 'POLICY_UNKNOWN_KEY', path: `policy.${key}`, message: '未知的策略字段' })
        }
      }
      if (skill.policy.maxConsecutiveFailures !== undefined && (!Number.isInteger(skill.policy.maxConsecutiveFailures) || skill.policy.maxConsecutiveFailures < 1 || skill.policy.maxConsecutiveFailures > 10)) {
        errors.push({ code: 'POLICY_VALUE', path: 'policy.maxConsecutiveFailures', message: '必须在 1-10 之间' })
      }
      if (skill.policy.cooldownMs !== undefined && (!Number.isInteger(skill.policy.cooldownMs) || skill.policy.cooldownMs < 0 || skill.policy.cooldownMs > 24 * 60 * 60 * 1000)) {
        errors.push({ code: 'POLICY_VALUE', path: 'policy.cooldownMs', message: '必须在 0-24h 之间' })
      }
      if (skill.policy.maxRecoveryActions !== undefined && (!Number.isInteger(skill.policy.maxRecoveryActions) || skill.policy.maxRecoveryActions < 0 || skill.policy.maxRecoveryActions > 5)) {
        errors.push({ code: 'POLICY_VALUE', path: 'policy.maxRecoveryActions', message: '必须在 0-5 之间' })
      }
      if (skill.policy.verifyTimeoutMs !== undefined && (typeof skill.policy.verifyTimeoutMs !== 'number' || skill.policy.verifyTimeoutMs < 100 || skill.policy.verifyTimeoutMs > 30000)) {
        errors.push({ code: 'POLICY_VALUE', path: 'policy.verifyTimeoutMs', message: '必须在 100-30000 之间' })
      }
      if (skill.policy.pollMs !== undefined && (!Number.isInteger(skill.policy.pollMs) || skill.policy.pollMs < 10 || skill.policy.pollMs > 2000)) {
        errors.push({ code: 'POLICY_VALUE', path: 'policy.pollMs', message: '必须在 10-2000 之间' })
      }
      if (skill.policy.revalidateOnVersionChange !== undefined && typeof skill.policy.revalidateOnVersionChange !== 'boolean') {
        errors.push({ code: 'POLICY_VALUE', path: 'policy.revalidateOnVersionChange', message: '必须是布尔' })
      }
      if (skill.policy.maxHistory !== undefined && (!Number.isInteger(skill.policy.maxHistory) || skill.policy.maxHistory < 1 || skill.policy.maxHistory > 200)) {
        errors.push({ code: 'POLICY_VALUE', path: 'policy.maxHistory', message: '必须在 1-200 之间' })
      }
    }
  }

  if (skill.stats !== undefined) validateStats(skill.stats, 'stats', errors)
  else errors.push({ code: 'STATS_INVALID', path: 'stats', message: 'stats 必填（最近验证时间/历史成功率）' })

  if (skill.sensitivity !== undefined) {
    if (!isObject(skill.sensitivity)) {
      errors.push({ code: 'SENSITIVITY_INVALID', path: 'sensitivity', message: 'sensitivity 必须是对象' })
    } else {
      for (const key of ['requiresConfirmation', 'sensitiveSteps', 'secretInputs']) {
        if (skill.sensitivity[key] === undefined) errors.push({ code: 'SENSITIVITY_FIELD', path: `sensitivity.${key}`, message: `缺少 ${key}` })
      }
      if (skill.sensitivity.requiresConfirmation !== undefined && typeof skill.sensitivity.requiresConfirmation !== 'boolean') {
        errors.push({ code: 'SENSITIVITY_FLAG', path: 'sensitivity.requiresConfirmation', message: '必须是布尔' })
      }
      if (skill.sensitivity.sensitiveSteps !== undefined && !Array.isArray(skill.sensitivity.sensitiveSteps)) {
        errors.push({ code: 'SENSITIVITY_STEPS', path: 'sensitivity.sensitiveSteps', message: '必须是步骤 id 数组' })
      }
      if (skill.sensitivity.secretInputs !== undefined && !Array.isArray(skill.sensitivity.secretInputs)) {
        errors.push({ code: 'SENSITIVITY_SECRETS', path: 'sensitivity.secretInputs', message: '必须是变量名数组' })
      }
    }
  }

  if (skill.intent !== undefined) {
    if (!isObject(skill.intent) || (skill.intent.keywords !== undefined && (!Array.isArray(skill.intent.keywords) || skill.intent.keywords.some((k) => !isNonEmptyString(k))))) {
      errors.push({ code: 'INTENT_INVALID', path: 'intent', message: 'intent.keywords 必须是字符串数组' })
    }
  }

  scanPrivacy(skill, '$', errors)
  return errors
}

export function assertValidSkill(skill) {
  const errors = validateSkill(skill)
  if (errors.length > 0) throw new SkillValidationError(errors)
  return skill
}

export function mergePolicy(skillPolicy, enginePolicy) {
  return { ...DEFAULT_POLICY, ...(skillPolicy ?? {}), ...(enginePolicy ?? {}) }
}

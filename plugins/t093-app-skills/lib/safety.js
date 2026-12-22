// Safety rules shared by the learner, validator, selector and runner.
// Keywords are patterns (not hard-coded app labels) so a renamed button with the
// same meaning still trips the confirmation gate.

export const SENSITIVE_WORDS = [
  /发送给?/, /发出/, /发消息/, /发送消息/, /回复/, /群发/,
  /支付/, /付款/, /购买/, /下单/, /提交订单/, /结算/, /确认订单/, /转账/, /提现/, /充值/,
  /删除/, /移除/, /清空/, /注销/, /解绑/, /退订/, /退出登录/,
  /发布/, /提交/,
  /send/i, /pay/i, /buy/i, /purchase/i, /checkout/i, /order/i, /transfer/i,
  /delete/i, /remove/i, /clear/i, /unsubscribe/i, /publish/i, /submit/i, /post/i,
]

// Actions whose user confirmation is mandatory before execution.
export const SENSITIVE_INPUT_KINDS = new Set(['payment'])

// Input kinds whose values are secrets and must never be persisted.
export const SECRET_INPUT_KINDS = new Set(['secret', 'otp', 'password', 'payment'])

// Packages whose screens are permission/system surfaces. A learned skill may not
// automate them: the user grants permissions manually, learning must not wrap that.
export const FORBIDDEN_PACKAGES = new Set([
  'com.android.settings',
  'com.android.permissioncontroller',
  'com.google.android.permissioncontroller',
  'com.android.packageinstaller',
  'com.google.android.packageinstaller',
  'com.android.systemui',
])

const PERMISSION_DIALOG_WORDS = [
  /允许.*权限/, /开启.*权限/, /授予.*权限/, /无障碍服务/, /允许安装/, /安装未知应用/,
]

const SECRET_LABEL_HINTS = [
  /密码/, /口令/, /验证码/, /动态码/, /支付密码/, /卡号/, /cvv/i, /password/i, /passcode/i,
  /otp/i, /verification code/i, /one[- ]time/i, /card number/i, /pin\b/i,
]

const TOKEN_LIKE_RE = /^[A-Za-z0-9+/=_-]{24,}$/
const CARD_LIKE_RE = /(?:\d{4}[ -]){3}\d{4}/
const LONG_DIGITS_RE = /^\d{9,19}$/

/** Returns the matched sensitive term for an action label, or null. */
export function sensitiveTerm(text) {
  const value = String(text ?? '').trim()
  if (value.length === 0) return null
  for (const re of SENSITIVE_WORDS) {
    const m = value.match(re)
    if (m) return m[0]
  }
  return null
}

/** True when a target label looks like a permission/system dialog control. */
export function permissionDialogTerm(text) {
  const value = String(text ?? '').trim()
  if (value.length === 0) return null
  for (const re of PERMISSION_DIALOG_WORDS) {
    const m = value.match(re)
    if (m) return m[0]
  }
  return null
}

/** True when a field label/hint suggests the input carries a credential or payment secret. */
export function secretLabelHint(text) {
  const value = String(text ?? '').trim()
  if (value.length === 0) return null
  for (const re of SECRET_LABEL_HINTS) {
    const m = value.match(re)
    if (m) return m[0]
  }
  return null
}

/**
 * Detects values that must never be persisted verbatim: card-like numbers,
 * long digit codes and token-shaped strings. Short ordinary text is allowed
 * only after scrubbing against the run's input values.
 */
export function looksLikeSecretValue(value) {
  const s = String(value ?? '').trim()
  if (s.length === 0) return false
  if (CARD_LIKE_RE.test(s)) return true
  if (LONG_DIGITS_RE.test(s)) return true
  if (TOKEN_LIKE_RE.test(s) && /\d/.test(s) && /[A-Za-z]/.test(s)) return true
  return false
}

/**
 * Replaces occurrences of runtime-provided values in stored strings. Values
 * shorter than 2 chars are skipped to avoid destroying labels; longer values
 * are removed entirely so a skill never carries user data.
 */
export function scrubText(text, excludedValues) {
  let out = String(text ?? '')
  if (!Array.isArray(excludedValues) || excludedValues.length === 0) return out
  const values = excludedValues
    .map((v) => String(v ?? ''))
    .filter((v) => v.length >= 2)
    .sort((a, b) => b.length - a.length)
  for (const value of values) {
    if (out.includes(value)) out = out.split(value).join('')
  }
  return out.replace(/\s+/g, ' ').trim()
}

export function isForbiddenPackage(pkg) {
  return FORBIDDEN_PACKAGES.has(String(pkg ?? ''))
}

// Every failure that crosses the engine boundary carries a stable code so that
// degradation and quarantine decisions do not depend on message text.
export class SkillError extends Error {
  constructor(code, message, details) {
    super(message)
    this.name = 'SkillError'
    this.code = code
    if (details !== undefined) this.details = details
  }
}

export function skillError(code, message, details) {
  return new SkillError(code, message, details)
}

export function isSkillError(value, code) {
  return value instanceof SkillError && (code === undefined || value.code === code)
}

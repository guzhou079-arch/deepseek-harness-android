import path from 'node:path'
import { createSkillProvider } from './catalog.js'
import { SkillEngine } from './engine.js'
import { SkillStore } from './store.js'

export { SkillError } from './errors.js'
export { validateSkill, assertValidSkill, DEFAULT_POLICY, SKILL_SCHEMA } from './schema.js'
export { SkillStore } from './store.js'
export { SkillEngine } from './engine.js'
export { runSkill } from './runner.js'
export { learnSkillFromTrajectory, extractPageFeatures } from './learner.js'
export { normalizeSnapshot, parseCuaTree, pageMatches, identifyPage } from './tree.js'
export { createSkillProvider, renderSkillMarkdown, toSkillCandidate } from './catalog.js'

export const name = 't093-app-skills'
export const inject = []

// Dark by default: the offline prototype is complete, but execution still
// needs a concrete mobile runtime adapter (t091) and a host-side confirmation
// channel before this plugin may observe or act on a device.
export function apply(ctx, config = {}) {
  if (config.enabled !== true) return undefined
  const dshHome = process.env.DSH_HOME || ''
  // Refuse to fall back to a relative cwd directory; callers must give an
  // absolute storeDir or run with DSH_HOME set.
  const storeDir = config.storeDir || (dshHome ? path.join(dshHome, 'storages', 'app-skills') : null)
  if (!storeDir) {
    try { ctx.logger?.warn?.('t093-app-skills enabled without storeDir/DSH_HOME; skipped') } catch { /* logging is optional */ }
    return undefined
  }
  const policy = config.policy ?? {}
  const store = new SkillStore({ dir: storeDir, policy }).init()
  const engine = new SkillEngine({ store, policy })
  try {
    ctx.logger?.info?.(`t093-app-skills enabled: store=${storeDir}`)
  } catch { /* logging must not block plugin load */ }
  const registerProvider = (scope) => {
    if (!scope?.skills || typeof scope.skills.registerProvider !== 'function') return
    scope.effect?.(() => scope.skills.registerProvider(() => createSkillProvider({
      store,
      pathFor: (skill) => path.join(storeDir, `${skill.id}.json`),
    })))
  }
  if (typeof ctx.inject === 'function') ctx.inject(['skills'], registerProvider)
  return engine
}

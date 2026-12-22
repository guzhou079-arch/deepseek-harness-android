import { SkillError } from './errors.js'
import { isActionable, matchText, shortRole } from './tree.js'

// Semantic resolution only: the skill stores labels/roles/relative positions,
// the runtime supplies the node tree and the executor gets a fresh node id.
// Ambiguous matches fail instead of guessing, because a wrong tap may be
// irreversible (send/delete/pay) and the model is not watching a reuse run.

export function matchesPredicates(node, locator) {
  if (locator.text !== undefined && !matchText(node.text, locator.text, locator.match ?? 'exact')) return false
  if (locator.textContains !== undefined && !matchText(node.text, locator.textContains, 'contains')) return false
  if (locator.textRegex !== undefined) {
    try { if (!new RegExp(locator.textRegex).test(node.text)) return false } catch { return false }
  }
  if (locator.desc !== undefined && !matchText(node.desc, locator.desc, locator.match ?? 'exact')) return false
  if (locator.descContains !== undefined && !matchText(node.desc, locator.descContains, 'contains')) return false
  if (locator.descRegex !== undefined) {
    try { if (!new RegExp(locator.descRegex).test(node.desc)) return false } catch { return false }
  }
  if (locator.role !== undefined && node.role !== locator.role) {
    if (!(node.className === '' && shortRole(locator.role) === node.role)) return false
  }
  if (locator.className !== undefined) {
    const wanted = String(locator.className)
    if (!(node.className === wanted || (node.className === '' && node.role === shortRole(wanted)))) return false
  }
  if (locator.resourceId !== undefined && node.resourceId !== locator.resourceId) return false
  if (locator.clickable !== undefined && Boolean(node.clickable) !== locator.clickable) return false
  if (locator.editable !== undefined && Boolean(node.editable) !== locator.editable) return false
  if (locator.checked !== undefined && Boolean(node.checked) !== locator.checked) return false
  if (locator.scrollable !== undefined && Boolean(node.scrollable) !== locator.scrollable) return false
  return true
}

function boundsOf(node) {
  const b = node?.bounds ?? {}
  const x = Number(b.x ?? 0)
  const y = Number(b.y ?? 0)
  const width = Number(b.width ?? 0)
  const height = Number(b.height ?? 0)
  return { x, y, width, height, right: x + width, bottom: y + height, cx: x + width / 2, cy: y + height / 2 }
}

function directionMatches(candidate, anchor, direction, maxDistance) {
  const c = boundsOf(candidate)
  const a = boundsOf(anchor)
  const verticalOverlap = Math.min(c.bottom, a.bottom) - Math.max(c.y, a.y)
  const horizontalOverlap = Math.min(c.right, a.right) - Math.max(c.x, a.x)
  let ok = false
  let distance = 0
  if (direction === 'rightOf') {
    ok = c.x >= a.right - 2 && verticalOverlap > 0
    distance = Math.hypot(c.cx - a.cx, c.cy - a.cy)
  } else if (direction === 'leftOf') {
    ok = c.right <= a.x + 2 && verticalOverlap > 0
    distance = Math.hypot(c.cx - a.cx, c.cy - a.cy)
  } else if (direction === 'below') {
    ok = c.y >= a.bottom - 2 && horizontalOverlap > 0
    distance = Math.hypot(c.cx - a.cx, c.cy - a.cy)
  } else if (direction === 'above') {
    ok = c.bottom <= a.y + 2 && horizontalOverlap > 0
    distance = Math.hypot(c.cx - a.cx, c.cy - a.cy)
  }
  if (!ok) return null
  if (maxDistance !== undefined && distance > maxDistance) return null
  return distance
}

function pickIndex(list, index) {
  if (index === undefined) return list
  if (!Number.isInteger(index) || index < 0 || index >= list.length) return []
  return [list[index]]
}

export function findSemanticMatches(snapshot, locator, { includeDisabled = false } = {}) {
  if (!snapshot || !Array.isArray(snapshot.nodes)) {
    throw new SkillError('SNAPSHOT_INVALID', '观察结果缺少节点列表')
  }
  let candidates = snapshot.nodes.filter((node) => {
    if (!includeDisabled && node.enabled === false) return false
    return matchesPredicates(node, locator)
  })
  if (locator.relative !== undefined) {
    const rel = locator.relative
    const anchors = findSemanticMatches(snapshot, rel.of, { includeDisabled: true })
    if (anchors.length === 0) throw new SkillError('ANCHOR_NOT_FOUND', '相对定位的锚点节点不存在')
    if (anchors.length > 1) throw new SkillError('AMBIGUOUS_ANCHOR', `相对定位锚点不唯一（${anchors.length} 个）`)
    const anchor = anchors[0]
    const scored = []
    for (const node of candidates) {
      if (node.id === anchor.id) continue
      const distance = directionMatches(node, anchor, rel.direction, rel.maxDistance)
      if (distance !== null) scored.push({ node, distance })
    }
    scored.sort((a, b) => a.distance - b.distance)
    candidates = scored.map((entry) => entry.node)
  }
  return pickIndex(candidates, locator.index)
}

function ancestorChain(snapshot, node) {
  const byId = new Map(snapshot.nodes.map((n) => [n.id, n]))
  const chain = []
  let current = node
  const seen = new Set()
  while (current && current.parentId && !seen.has(current.parentId)) {
    seen.add(current.parentId)
    current = byId.get(current.parentId)
    if (current) chain.push(current)
  }
  return chain
}

function descendantsOf(snapshot, node) {
  const byId = new Map(snapshot.nodes.map((n) => [n.id, n]))
  return snapshot.nodes.filter((candidate) => {
    let current = candidate
    const seen = new Set()
    while (current && current.parentId && !seen.has(current.parentId)) {
      if (current.parentId === node.id) return true
      seen.add(current.parentId)
      current = byId.get(current.parentId)
    }
    return false
  })
}

export function resolveTapTarget(snapshot, locator) {
  const matches = findSemanticMatches(snapshot, locator)
  if (matches.length === 0) throw new SkillError('TARGET_NOT_FOUND', '页面上找不到语义匹配的控件')
  const actionable = matches.filter((node) => isActionable(node, 'tap'))
  if (actionable.length === 1) return { node: actionable[0], semanticMatches: matches.length }
  if (actionable.length > 1) {
    throw new SkillError('AMBIGUOUS_TARGET', `语义匹配到 ${actionable.length} 个可点击控件，拒绝猜测`)
  }
  if (matches.length === 1) {
    for (const ancestor of ancestorChain(snapshot, matches[0])) {
      if (isActionable(ancestor, 'tap')) return { node: ancestor, semanticMatches: 1 }
    }
    throw new SkillError('TARGET_NOT_ACTIONABLE', '匹配到的控件不可点击，且没有可点击祖先')
  }
  throw new SkillError('AMBIGUOUS_TARGET', `语义匹配到 ${matches.length} 个控件，拒绝猜测`)
}

export function resolveInputTarget(snapshot, locator) {
  const matches = findSemanticMatches(snapshot, locator)
  if (matches.length === 0) throw new SkillError('TARGET_NOT_FOUND', '页面上找不到语义匹配的输入框')
  const editable = matches.filter((node) => isActionable(node, 'edit'))
  if (editable.length === 1) return { node: editable[0], semanticMatches: matches.length }
  if (editable.length > 1) throw new SkillError('AMBIGUOUS_TARGET', '匹配到多个可输入控件，拒绝猜测')
  if (matches.length !== 1) throw new SkillError('AMBIGUOUS_TARGET', '匹配到多个控件且都不是输入框，拒绝猜测')
  const descendants = descendantsOf(snapshot, matches[0]).filter((node) => isActionable(node, 'edit'))
  if (descendants.length === 1) return { node: descendants[0], semanticMatches: 1 }
  if (descendants.length > 1) throw new SkillError('AMBIGUOUS_TARGET', '匹配节点下有多个输入框，拒绝猜测')
  for (const ancestor of ancestorChain(snapshot, matches[0])) {
    if (isActionable(ancestor, 'edit')) return { node: ancestor, semanticMatches: 1 }
  }
  throw new SkillError('TARGET_NOT_EDITABLE', '匹配到的控件不可输入')
}

export function resolveAssertion(snapshot, locator) {
  const matches = findSemanticMatches(snapshot, locator, { includeDisabled: true })
  return { matched: matches.length > 0, matches }
}

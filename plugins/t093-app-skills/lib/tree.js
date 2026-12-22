import { SkillError } from './errors.js'

// A snapshot is the only input the skill runner trusts for page/feature checks.
// Structured nodes (the future semantic tree) and the current /cua/snapshot text
// format are normalized into the same shape so skills stay runtime-agnostic.

export function shortRole(className) {
  const value = String(className ?? '')
  if (value.length === 0) return 'Node'
  const dot = value.lastIndexOf('.')
  return dot >= 0 ? value.slice(dot + 1) : value
}

function toBool(value, fallback = false) {
  return typeof value === 'boolean' ? value : fallback
}

function normalizeBounds(raw) {
  const b = raw && typeof raw === 'object' ? raw : {}
  const pick = (...keys) => {
    for (const key of keys) {
      if (typeof raw?.[key] === 'number') return raw[key]
    }
    return undefined
  }
  return {
    x: typeof b.x === 'number' ? b.x : (pick('left') ?? 0),
    y: typeof b.y === 'number' ? b.y : (pick('top') ?? 0),
    width: typeof b.width === 'number' ? b.width : (pick('w') ?? 0),
    height: typeof b.height === 'number' ? b.height : (pick('h') ?? 0),
  }
}

export function normalizeNode(raw, index = 0) {
  const node = raw && typeof raw === 'object' ? raw : {}
  const actions = Array.isArray(node.actions) ? node.actions.map((a) => String(a)) : []
  const className = String(node.className ?? node.class ?? '')
  const source = String(node.source ?? 'accessibility')
  const explicitClickable = typeof node.clickable === 'boolean' ? node.clickable : undefined
  const clickable = explicitClickable ?? actions.includes('click')
  const editable = typeof node.editable === 'boolean' ? node.editable : actions.includes('setText')
  const id = node.id ?? node.nodeId ?? node.elementId ?? `n${index + 1}`
  return {
    id: String(id),
    parentId: node.parentId ?? node.parent ?? null,
    depth: Number.isInteger(node.depth) ? node.depth : 0,
    role: String(node.role ?? shortRole(className)),
    className,
    package: String(node.package ?? node.packageName ?? ''),
    text: String(node.text ?? node.label ?? ''),
    desc: String(node.desc ?? node.description ?? node.contentDescription ?? ''),
    resourceId: String(node.resourceId ?? node.viewId ?? ''),
    clickable,
    editable,
    scrollable: toBool(node.scrollable, false),
    checkable: toBool(node.checkable, false),
    checked: toBool(node.checked, false),
    selected: toBool(node.selected, false),
    enabled: node.enabled !== false && node.disabled !== true,
    focused: toBool(node.focused, false),
    bounds: normalizeBounds(node.bounds ?? node),
    actions,
    source,
    confidence: typeof node.confidence === 'number' ? node.confidence : 1,
  }
}

// Reads a quoted string that starts at `start` (the opening quote) and returns
// the unescaped value plus the index after the closing quote.
function readQuoted(text, start) {
  let i = start + 1
  let value = ''
  while (i < text.length) {
    const ch = text[i]
    if (ch === '\\') {
      const next = text[i + 1]
      if (next === 'n') { value += '\n'; i += 2; continue }
      if (next === 't') { value += '\t'; i += 2; continue }
      if (next === 'r') { value += '\r'; i += 2; continue }
      if (next === 'b') { value += '\b'; i += 2; continue }
      if (next === 'f') { value += '\f'; i += 2; continue }
      if (next === 'u') {
        const hex = text.slice(i + 2, i + 6)
        if (/^[0-9a-fA-F]{4}$/.test(hex)) {
          value += String.fromCharCode(parseInt(hex, 16))
          i += 6
          continue
        }
      }
      value += next ?? ''
      i += 2
      continue
    }
    if (ch === '"') return { value, end: i + 1 }
    value += ch
    i += 1
  }
  return { value, end: i }
}

function parseDetailBlock(content) {
  const details = {}
  let i = 0
  while (i < content.length) {
    while (i < content.length && /\s/.test(content[i])) i += 1
    if (i >= content.length) break
    let keyEnd = i
    while (keyEnd < content.length && content[keyEnd] !== '=' && !/\s/.test(content[keyEnd])) keyEnd += 1
    const key = content.slice(i, keyEnd)
    i = keyEnd
    if (content[i] !== '=') {
      while (i < content.length && !/\s/.test(content[i])) i += 1
      continue
    }
    i += 1
    if (content[i] === '"') {
      const quoted = readQuoted(content, i)
      details[key] = quoted.value
      i = quoted.end
    } else if (content[i] === '[') {
      let j = i + 1
      let raw = ''
      while (j < content.length) {
        if (content[j] === '\\' && content[j + 1] === ',') { raw += ','; j += 2; continue }
        if (content[j] === ']') break
        raw += content[j]
        j += 1
      }
      details.actions = raw.length === 0 ? [] : raw.split(',')
      i = j + 1
    } else {
      let j = i
      while (j < content.length && !/\s/.test(content[j])) j += 1
      const token = content.slice(i, j)
      details[key] = token === 'true' ? true : token === 'false' ? false : token
      i = j
    }
  }
  return details
}

// Parses lines like `[e2] Button text="设置" clickable @48,120 300x70 {class="..." ...}`.
export function parseCuaTree(tree, meta = {}) {
  const lines = String(tree ?? '').split(/\r?\n/)
  const nodes = []
  const ancestors = []
  for (const line of lines) {
    if (line.trim().length === 0) continue
    const m = line.match(/^(\s*)\[e(\d+)\]\s+(\S+)(.*)$/)
    if (!m) continue
    const depth = Math.floor(m[1].length / 2)
    const rest = m[4] ?? ''
    const node = normalizeNode({
      id: `e${m[2]}`,
      depth,
      role: m[3],
      className: '',
      text: '',
      desc: '',
      clickable: false,
      editable: false,
      scrollable: false,
      checkable: false,
      checked: false,
      selected: false,
      enabled: true,
      focused: false,
      actions: [],
    })
    let i = 0
    while (i < rest.length) {
      while (i < rest.length && /\s/.test(rest[i])) i += 1
      if (i >= rest.length) break
      if (rest.startsWith('text="', i)) {
        const q = readQuoted(rest, i + 'text='.length)
        node.text = q.value
        i = q.end
      } else if (rest.startsWith('desc="', i)) {
        const q = readQuoted(rest, i + 'desc='.length)
        node.desc = q.value
        i = q.end
      } else if (rest[i] === '@') {
        const b = rest.slice(i).match(/^@(-?\d+),(-?\d+)\s+(\d+)x(\d+)/)
        if (b) {
          node.bounds = { x: Number(b[1]), y: Number(b[2]), width: Number(b[3]), height: Number(b[4]) }
          i += b[0].length
        } else {
          i += 1
        }
      } else if (rest[i] === '{') {
        let j = i + 1
        let inQuote = false
        for (; j < rest.length; j += 1) {
          const ch = rest[j]
          if (ch === '\\') { j += 1; continue }
          if (ch === '"') { inQuote = !inQuote; continue }
          if (ch === '}' && !inQuote) break
        }
        const details = parseDetailBlock(rest.slice(i + 1, j))
        if (typeof details.class === 'string') node.className = details.class
        if (typeof details.pkg === 'string') node.package = details.pkg
        if (typeof details.id === 'string') node.resourceId = details.id
        if (Array.isArray(details.actions)) node.actions = details.actions
        if (typeof details.enabled === 'boolean') node.enabled = details.enabled
        if (typeof details.focused === 'boolean') node.focused = details.focused
        i = j + 1
      } else {
        let j = i
        while (j < rest.length && !/\s/.test(rest[j])) j += 1
        const flag = rest.slice(i, j)
        if (flag === 'clickable') node.clickable = true
        else if (flag === 'editable') node.editable = true
        else if (flag === 'scrollable') node.scrollable = true
        else if (flag === 'checkable') node.checkable = true
        else if (flag === 'checked') node.checked = true
        else if (flag === 'selected') node.selected = true
        else if (flag === 'disabled') node.enabled = false
        i = j
      }
    }
    if (node.actions.includes('click')) node.clickable = true
    if (node.actions.includes('setText') || node.actions.includes('setValue')) node.editable = true
    node.parentId = depth > 0 ? (ancestors[depth - 1]?.id ?? null) : null
    ancestors[depth] = node
    ancestors.length = depth + 1
    nodes.push(node)
  }
  return {
    snapshotId: meta.snapshotId ?? null,
    snapshotVersion: meta.snapshotVersion ?? null,
    windowId: meta.windowId ?? null,
    package: meta.package ?? null,
    displayId: meta.displayId ?? null,
    truncated: meta.truncated === true,
    nodes,
  }
}

function attachParents(nodes) {
  const ancestors = []
  for (const node of nodes) {
    if (node.parentId === null || node.parentId === undefined) {
      node.parentId = node.depth > 0 ? (ancestors[node.depth - 1]?.id ?? null) : null
    }
    ancestors[node.depth] = node
    ancestors.length = node.depth + 1
  }
  return nodes
}

export function normalizeSnapshot(raw, options = {}) {
  if (raw === null || raw === undefined) {
    throw new SkillError('SNAPSHOT_INVALID', '观察结果为空')
  }
  if (typeof raw === 'string') {
    return parseCuaTree(raw, { package: options.package ?? null })
  }
  const meta = {
    snapshotId: raw.snapshotId ?? null,
    snapshotVersion: raw.snapshotVersion ?? null,
    windowId: raw.windowId ?? null,
    package: raw.package ?? raw.appPackage ?? options.package ?? null,
    displayId: raw.displayId ?? null,
    truncated: raw.truncated === true,
  }
  if (Array.isArray(raw.nodes)) {
    const nodes = attachParents(raw.nodes.map((n, i) => normalizeNode(n, i)))
    return { ...meta, nodes }
  }
  if (Array.isArray(raw.elements)) {
    const nodes = attachParents(raw.elements.map((n, i) => normalizeNode(n, i)))
    return { ...meta, nodes }
  }
  if (typeof raw.tree === 'string') {
    const parsed = parseCuaTree(raw.tree, meta)
    return { ...parsed, ...meta, nodes: parsed.nodes }
  }
  throw new SkillError('SNAPSHOT_INVALID', '无法识别的观察结果：缺少 nodes/tree')
}

export function matchText(actual, expected, mode = 'exact') {
  const a = String(actual ?? '').replace(/\s+/g, ' ').trim()
  const e = String(expected ?? '').replace(/\s+/g, ' ').trim()
  if (mode === 'contains') return a.includes(e)
  if (mode === 'regex') {
    try { return new RegExp(e).test(a) } catch { return false }
  }
  return a === e
}

export function nodeMatchesFeature(node, feature) {
  if (!node || !feature) return false
  switch (feature.kind) {
    case 'text': return matchText(node.text, feature.value, feature.match ?? 'exact')
    case 'desc': return matchText(node.desc, feature.value, feature.match ?? 'exact')
    case 'role': return node.role === feature.value
    case 'resourceId': return node.resourceId === feature.value
    case 'className': return node.className === feature.value
    case 'package': return node.package === feature.value
    case 'editable': return Boolean(node.editable) === feature.value
    case 'checked': return Boolean(node.checked) === feature.value
    case 'selected': return Boolean(node.selected) === feature.value
    case 'clickable': return Boolean(node.clickable) === feature.value
    default: return false
  }
}

export function snapshotHasFeature(snapshot, feature) {
  return snapshot.nodes.some((node) => nodeMatchesFeature(node, feature))
}

export function pageMatches(snapshot, features) {
  if (!Array.isArray(features)) return false
  if (features.length === 0) return true
  return features.every((feature) => snapshotHasFeature(snapshot, feature))
}

export function identifyPage(skill, snapshot) {
  let best = null
  for (const [pageId, features] of Object.entries(skill.pages ?? {})) {
    if (!pageMatches(snapshot, features)) continue
    if (best === null || features.length > best.count) best = { pageId, count: features.length }
  }
  return best?.pageId ?? null
}

// A node is actionable only when the runtime says so. Visual-only nodes (OCR,
// icon or region guesses) additionally need high confidence; plain OCR text is
// never treated as clickable on its own.
export function isActionable(node, kind = 'tap') {
  if (!node || node.enabled === false) return false
  const source = node.source ?? 'accessibility'
  if (source !== 'accessibility') {
    if ((node.confidence ?? 0) < 0.8) return false
    if (kind === 'tap' && node.clickable !== true) return false
    if (kind === 'edit' && node.editable !== true) return false
  }
  if (kind === 'tap') {
    return node.clickable === true || node.checkable === true || (Array.isArray(node.actions) && node.actions.includes('click'))
  }
  if (kind === 'edit') return node.editable === true
  if (kind === 'scroll') return node.scrollable === true
  return true
}

export function snapshotToken(snapshot) {
  const id = snapshot?.snapshotId ?? ''
  const version = snapshot?.snapshotVersion ?? ''
  return `${String(id)}|${String(version)}`
}

export function nodeLabel(node) {
  return [node?.text, node?.desc].filter((v) => typeof v === 'string' && v.trim().length > 0).join(' / ')
}

// NativeClient 已把归一化坐标和缩放后的图像像素换算为窗口单位。这里只做取整与边界校验。
export const ACTIONS = Object.freeze([
  'launchApp', 'click', 'drag', 'scroll', 'typeText', 'paste', 'pressKey', 'invoke', 'setValue',
])

const WINDOW_ID = /^display:(0|[1-9]\d{0,8})$/

function requireThat(ok, code, message) {
  if (!ok) throw Object.assign(new Error(message), { code })
}

function integer(n, min, max) {
  requireThat(Number.isSafeInteger(n) && n >= min && n <= max, 'INVALID_ARGUMENT', `整数必须在 ${min}..${max} 范围内`)
  return n
}

function pixel(n, size) {
  requireThat(Number.isFinite(n) && n >= 0 && n < size, 'INVALID_ARGUMENT', '坐标超出目标窗口')
  return Math.floor(n)
}

function text(value) {
  requireThat(typeof value === 'string' && value.length <= 8192 && !value.includes('\0') && value.isWellFormed(),
    'INVALID_ARGUMENT', '只接受不超过 8192 个 UTF-16 单元的有效纯文本')
  return value
}

// 正增量显示上方或左方的内容，对应向下或向右滑动；不能从边缘反向重定位手指。
function scrollEnd(start, lines, size) {
  const delta = integer(lines, -10, 10) * Math.max(1, Math.round(size / 16))
  const end = Math.max(0, Math.min(size - 1, start + delta))
  requireThat(!delta || end !== start, 'INVALID_ARGUMENT', '滚动起点位于边缘，请改用窗口内部坐标')
  return end
}

/**
 * 把上游动作参数映射为壳的固定动作和整型输入。目标窗口来自本连接最近一次观察
 * （listWindows/getState/screenshot）；主屏 display:0 与已有 DSH 虚拟屏一视同仁。
 * @param {string} method
 * @param {Record<string, any>} p
 * @param {{package: string, authorizationId: string, running: boolean, launchWindowId?: string,
 *   windows?: Map<string, {bounds?: {x: number, y: number, width: number, height: number}, snapshotId?: string}>}} target
 */
export function actionBody(method, p, target) {
  requireThat(ACTIONS.includes(method), 'UNSUPPORTED_OPERATION', '不支持此操作')
  requireThat(target, 'APP_NOT_SELECTED', '请先通过 getApp 选择并授权应用')
  requireThat(!p.useSystemInput && !p.moveBy && !p.normalized && (p.mouseButton === undefined || p.mouseButton === 'left') &&
    (p.modifiers === undefined || (Array.isArray(p.modifiers) && !p.modifiers.length)),
    'UNSUPPORTED_OPERATION', '不支持桌面修饰键、系统输入或非左键操作')
  const body = { package: target.package, authorizationId: target.authorizationId, action: method }
  if (method === 'launchApp') {
    requireThat(p.windowId === undefined, 'UNSUPPORTED_OPERATION', 'launchApp 不接受 windowId')
    requireThat(typeof target.launchWindowId === 'string' && WINDOW_ID.test(target.launchWindowId),
      'WINDOW_CHANGED', '没有可启动的目标窗口')
    // 主屏允许把已运行/后台的应用再次带回前台；虚拟屏不允许迁移已打开的应用。
    requireThat(target.launchWindowId === 'display:0' || !target.running,
      'UNSUPPORTED_OPERATION', '不能迁移已运行的应用或重定向启动屏幕')
    body.windowId = target.launchWindowId
    return body
  }
  requireThat(typeof p.windowId === 'string' && WINDOW_ID.test(p.windowId),
    'WINDOW_CHANGED', '操作必须指定已读取的窗口（display:<id>，主屏为 display:0）')
  const window = target.windows?.get?.(p.windowId)
  requireThat(window && window.bounds, 'WINDOW_CHANGED', '请先读取目标窗口（listWindows/getState/screenshot）')
  const { bounds, snapshotId } = window
  body.windowId = p.windowId
  body.width = integer(bounds.width, 1, 32768)
  body.height = integer(bounds.height, 1, 32768)
  if (p.snapshotId !== undefined) {
    requireThat(typeof p.snapshotId === 'string' && p.snapshotId.length > 0, 'INVALID_ARGUMENT', '无效的快照编号')
    requireThat(p.snapshotId === snapshotId, 'STALE_SNAPSHOT', '请在本连接重新读取目标窗口的快照')
    body.snapshotId = p.snapshotId
  }
  if (method === 'invoke' || method === 'setValue' || (method === 'click' && p.elementId !== undefined)) {
    requireThat(body.snapshotId && typeof p.elementId === 'string' && /^e[1-9]\d{0,4}$/.test(p.elementId),
      'INVALID_ARGUMENT', '元素操作需要 snapshotId 和 elementId')
    requireThat(p.x === undefined && p.y === undefined && !p.holdMs && (p.clickCount ?? 1) === 1,
      'UNSUPPORTED_OPERATION', '元素只支持单击或设置值')
    body.action = method === 'setValue' ? 'setValue' : 'invoke'
    body.element = integer(Number(p.elementId.slice(1)), 1, 10000)
    if (method === 'setValue') body.text = text(p.value)
  } else if (method === 'typeText' || method === 'paste') {
    requireThat(p.format === undefined || p.format === 'text', 'UNSUPPORTED_OPERATION', '不支持 HTML 粘贴')
    body.action = 'insert'
    body.text = text(p.text)
    if (method === 'paste' && p.maxClipboardBytes !== undefined) {
      requireThat(Buffer.byteLength(body.text) <= p.maxClipboardBytes, 'INVALID_ARGUMENT', '超过粘贴大小上限')
    }
  } else if (method === 'pressKey') {
    const key = typeof p.key === 'string' ? p.key.toLowerCase() : ''
    requireThat(['back', 'enter', 'backspace', 'tab', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key),
      'UNSUPPORTED_OPERATION', '仅支持 Back、Enter、Backspace、Tab 和方向键')
    body.key = key
  } else if (method === 'drag') {
    body.x = pixel(p.fromX, body.width)
    body.y = pixel(p.fromY, body.height)
    body.toX = pixel(p.toX, body.width)
    body.toY = pixel(p.toY, body.height)
    requireThat(body.x !== body.toX || body.y !== body.toY, 'INVALID_ARGUMENT', '拖动起止位置相同')
    body.durationMs = integer(p.durationMs ?? 300, 1, 5000)
  } else {
    body.x = pixel(p.x, body.width)
    body.y = pixel(p.y, body.height)
    if (method === 'click') {
      requireThat((p.clickCount ?? 1) === 1, 'UNSUPPORTED_OPERATION', '不支持可能跨窗口的连续点击')
      body.holdMs = integer(p.holdMs ?? 0, 0, 5000)
    } else {
      requireThat(p.deltaLinesX || p.deltaLinesY, 'INVALID_ARGUMENT', '滚动量不能为零')
      body.action = 'drag'
      body.toX = scrollEnd(body.x, p.deltaLinesX, body.width)
      body.toY = scrollEnd(body.y, p.deltaLinesY, body.height)
      body.durationMs = 300
    }
  }
  return body
}

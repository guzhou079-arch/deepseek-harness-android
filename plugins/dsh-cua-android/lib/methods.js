/**
 * CUA native 方法 → 壳 /cua/* HTTP 路由的映射（P0 只读）。
 *
 * 只实现 capabilities.methods 里的 7 个方法；任何输入/启动/元素动作在通道白名单处就被拒。
 * 壳响应在这里做字段校验与形状归一，避免把协议坏数据交给 dsh-cua 的 zod 校验切成连接失败。
 */

export const P0_METHODS = Object.freeze([
  'getCapabilities',
  'listApps',
  'findApps',
  'getApp',
  'listWindows',
  'getState',
  'screenshot',
])

export const WINDOW_ID_RE = /^display:(0|[1-9][0-9]{0,8})$/

/** 原生专属方法也不在 P0 白名单里；给更准确的拒绝码，避免权限页出现误导性错误。 */
const NATIVE_ONLY_REJECTIONS = new Map([
  ['permissionStatus', {
    code: 'UNSUPPORTED_PLATFORM',
    message: 'Android 没有 dsh-cua 的 systemPermissions 平台分支（仅 darwin/windows）；P0 不提供系统权限状态，应用授权仍由 getApp 的审批卡处理',
  }],
  ['requestPermission', {
    code: 'UNSUPPORTED_PLATFORM',
    message: 'Android P0 不能通过 CUA 申请系统权限；无障碍请让用户在系统设置里手动开启',
  }],
  ['openPermissionSettings', {
    code: 'UNSUPPORTED_PLATFORM',
    message: 'Android P0 不提供 CUA 跳转系统权限设置；请让用户从系统设置进入无障碍',
  }],
  ['applicationIcons', {
    code: 'UNSUPPORTED_OPERATION',
    message: 'Android P0 的 getApp 直接返回图标（applicationIcon），不支持按路径批量取图标',
  }],
])

function methodError(code, message) {
  const error = new Error(message)
  error.code = code
  return error
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function packageOfHandle(appHandle) {
  if (typeof appHandle !== 'string' || !appHandle.startsWith('pkg:')) {
    throw methodError('INVALID_ARGUMENT', 'appHandle 必须是 getApp 返回的 pkg:<package> 句柄')
  }
  const pkg = appHandle.slice(4)
  if (pkg.length === 0 || pkg.includes(':')) {
    throw methodError('INVALID_ARGUMENT', `appHandle 包名非法: ${appHandle}`)
  }
  return pkg
}

function requireWindowId(windowId) {
  if (typeof windowId !== 'string' || windowId.length === 0) {
    throw methodError('UNSUPPORTED_OPERATION', 'Android P0 是窗口级观察：请先 app.getWindows() 拿 windowId，再在 window 上 getAccessibilityTree()（不提供应用级树）')
  }
  if (!WINDOW_ID_RE.test(windowId)) {
    throw methodError('INVALID_ARGUMENT', `windowId 必须形如 display:<id>: ${windowId}`)
  }
  return windowId
}

function mapWindows(body) {
  if (!isObject(body) || !Array.isArray(body.windows)) {
    throw methodError('BRIDGE_PROTOCOL', '/cua/* 响应缺少 windows 数组')
  }
  return body.windows.map((window, index) => {
    if (!isObject(window) || typeof window.windowId !== 'string' || !WINDOW_ID_RE.test(window.windowId)) {
      throw methodError('BRIDGE_PROTOCOL', `/cua/* windows[${index}] 的 windowId 非法`)
    }
    const bounds = isObject(window.bounds) ? window.bounds : {}
    const keys = ['x', 'y', 'width', 'height']
    if (!keys.every((key) => typeof bounds[key] === 'number' && Number.isFinite(bounds[key])) || bounds.width <= 0 || bounds.height <= 0) {
      throw methodError('BRIDGE_PROTOCOL', `/cua/* windows[${index}] 的 bounds 非法`)
    }
    return {
      windowId: window.windowId,
      appName: typeof window.appName === 'string' ? window.appName : '',
      title: typeof window.title === 'string' ? window.title : '',
      bounds: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
      isOnScreen: window.isOnScreen !== false,
      onCurrentSpace: typeof window.onCurrentSpace === 'boolean' ? window.onCurrentSpace : null,
    }
  })
}

function mapAppRows(body, nameField) {
  if (!isObject(body) || !Array.isArray(body.apps)) {
    throw methodError('BRIDGE_PROTOCOL', '/cua/apps 响应缺少 apps 数组')
  }
  return body.apps.map((app, index) => {
    if (!isObject(app) || typeof app.package !== 'string' || app.package.length === 0) {
      throw methodError('BRIDGE_PROTOCOL', `/cua/apps apps[${index}] 的 package 非法`)
    }
    const label = typeof app.name === 'string' && app.name.length > 0
      ? app.name
      : (typeof app.displayName === 'string' && app.displayName.length > 0 ? app.displayName : app.package)
    const row = {
      id: app.package,
      identity: null,
      isRunning: app.isRunning === true,
    }
    if (nameField === 'displayName') {
      row.displayName = label
    } else {
      row.name = label
      row.bundleId = app.package
    }
    return row
  })
}

/**
 * @param {{ bridge: { call: Function }, timeoutMs?: number, logger?: (message: string) => void }} deps
 */
export function createMethods(deps) {
  const { bridge } = deps || {}
  if (!bridge || typeof bridge.call !== 'function') throw new TypeError('createMethods requires a bridge')
  const defaultTimeoutMs = Number.isFinite(deps.timeoutMs) && deps.timeoutMs > 0 ? Math.floor(deps.timeoutMs) : undefined

  const callBridge = (spec) => bridge.call({
    ...spec,
    timeoutMs: spec.timeoutMs !== undefined ? spec.timeoutMs : defaultTimeoutMs,
  })

  async function getCapabilities(params, context) {
    const status = await callBridge({ method: 'GET', path: '/cua/status', signal: context.signal })
    return {
      permissions: {
        accessibility: status.accessibility === true,
        screenRecording: status.screenRecording === true,
      },
      sessionLocked: typeof status.sessionLocked === 'boolean' ? status.sessionLocked : null,
    }
  }

  async function listApps(params, context) {
    const body = await callBridge({ method: 'GET', path: '/cua/apps', signal: context.signal })
    return mapAppRows(body, 'name')
  }

  async function findApps(params, context) {
    const query = params.query
    if (query !== null && typeof query !== 'string') {
      throw methodError('INVALID_ARGUMENT', 'query 必须是字符串或 null')
    }
    if (typeof query === 'string' && query.length > 0 && query.trim().length === 0) {
      throw methodError('INVALID_ARGUMENT', 'query 不能只是空白；要列全部请传 null 或空串')
    }
    const maxAppMatches = Number.isInteger(params.maxAppMatches) && params.maxAppMatches > 0 ? params.maxAppMatches : 20
    const search = typeof query === 'string' && query.length > 0 ? query : undefined
    const body = await callBridge({ method: 'GET', path: '/cua/apps', query: { q: search }, signal: context.signal })
    const rows = mapAppRows(body, 'displayName')
    if (search !== undefined && rows.length > maxAppMatches) {
      throw methodError('TOO_MANY_MATCHES', `query 匹配到 ${rows.length} 个应用（上限 ${maxAppMatches}）；请给更具体的查询`)
    }
    return rows
  }

  async function getApp(params, context) {
    const selector = params.selector
    if (typeof selector !== 'string' || selector.length === 0) {
      throw methodError('INVALID_ARGUMENT', 'selector 不能为空')
    }
    const body = await callBridge({
      method: 'GET',
      path: '/cua/app/get',
      query: { selector, icon: 1 },
      signal: context.signal,
    })
    if (!isObject(body) || typeof body.package !== 'string' || body.package.length === 0) {
      throw methodError('BRIDGE_PROTOCOL', '/cua/app/get 响应缺少 package')
    }
    const authorization = isObject(body.authorization) ? body.authorization : null
    if (!authorization || typeof authorization.id !== 'string' || !/^[a-f0-9]{64}$/.test(authorization.id)
      || typeof authorization.name !== 'string' || authorization.name.length === 0) {
      throw methodError('BRIDGE_PROTOCOL', '/cua/app/get 响应的 authorization 非法（需要 64 位 hex id 与 name）')
    }
    const auth = { id: authorization.id, name: authorization.name }
    if (isObject(authorization.attributes)) auth.attributes = authorization.attributes
    const result = {
      appHandle: typeof body.appHandle === 'string' && body.appHandle.length > 0 ? body.appHandle : `pkg:${body.package}`,
      name: typeof body.name === 'string' && body.name.length > 0 ? body.name : authorization.name,
      bundleId: body.package,
      running: body.running === true,
      authorization: auth,
    }
    if (typeof body.applicationIcon === 'string' && body.applicationIcon.length <= 65536
      && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(body.applicationIcon)) {
      result.applicationIcon = body.applicationIcon
    }
    return result
  }

  async function listWindows(params, context) {
    const pkg = packageOfHandle(params.appHandle)
    const body = await callBridge({
      method: 'GET',
      path: '/cua/windows',
      query: { package: pkg },
      signal: context.signal,
    })
    return mapWindows(body)
  }

  async function getState(params, context) {
    const pkg = packageOfHandle(params.appHandle)
    const windowId = requireWindowId(params.windowId)
    const request = { package: pkg, windowId }
    if (Number.isInteger(params.maxElements)) request.maxElements = params.maxElements
    if (Number.isInteger(params.maxDepth)) request.maxDepth = params.maxDepth
    if (typeof params.details === 'boolean') request.details = params.details
    if (typeof params.includeMenus === 'boolean') request.includeMenus = params.includeMenus
    if (typeof params.showDiff === 'boolean') request.showDiff = params.showDiff
    const body = await callBridge({ method: 'POST', path: '/cua/snapshot', body: request, signal: context.signal })
    if (!isObject(body) || typeof body.snapshotId !== 'string' || body.snapshotId.length === 0) {
      throw methodError('BRIDGE_PROTOCOL', '/cua/snapshot 响应缺少 snapshotId')
    }
    if (typeof body.tree !== 'string') throw methodError('BRIDGE_PROTOCOL', '/cua/snapshot 响应缺少 tree 字符串')
    if (body.windowId !== windowId) {
      throw methodError('WINDOW_CHANGED', `快照属于 ${String(body.windowId)} 而不是请求的 ${windowId}；请重新 listWindows/getState`)
    }
    const windows = mapWindows(body)
    const result = {
      appHandle: params.appHandle,
      windowId,
      focusedWindowId: windowId,
      snapshotId: body.snapshotId,
      tree: body.tree,
      windows,
      truncated: body.truncated === true,
    }
    if (body.hasUnreadableElements === true) result.hasUnreadableElements = true
    return result
  }

  async function screenshot(params, context) {
    const pkg = packageOfHandle(params.appHandle)
    const windowId = requireWindowId(params.windowId)
    const body = await callBridge({
      method: 'GET',
      path: '/cua/screenshot',
      query: { package: pkg, windowId },
      signal: context.signal,
    })
    if (!isObject(body)) throw methodError('BRIDGE_PROTOCOL', '/cua/screenshot 响应非法')
    if (body.mimeType !== 'image/png') throw methodError('BRIDGE_PROTOCOL', `/cua/screenshot mimeType 必须是 image/png，实际 ${String(body.mimeType)}`)
    if (typeof body.data !== 'string' || body.data.length === 0) {
      throw methodError('BRIDGE_PROTOCOL', '/cua/screenshot 缺少 data')
    }
    if (Buffer.from(body.data, 'base64').toString('base64') !== body.data) {
      throw methodError('BRIDGE_PROTOCOL', '/cua/screenshot data 不是规范 base64')
    }
    if (!Number.isInteger(body.pixelWidth) || body.pixelWidth <= 0
      || !Number.isInteger(body.pixelHeight) || body.pixelHeight <= 0) {
      throw methodError('BRIDGE_PROTOCOL', '/cua/screenshot 像素尺寸非法')
    }
    if (body.windowId !== windowId) {
      throw methodError('WINDOW_CHANGED', `截图属于 ${String(body.windowId)} 而不是请求的 ${windowId}；请重新 listWindows`)
    }
    const bounds = isObject(body.bounds) ? body.bounds : {}
    if (!['x', 'y', 'width', 'height'].every((key) => typeof bounds[key] === 'number' && Number.isFinite(bounds[key]))
      || bounds.width <= 0 || bounds.height <= 0) {
      throw methodError('BRIDGE_PROTOCOL', '/cua/screenshot bounds 非法')
    }
    const coordinateSpace = body.coordinateSpace === 'window-points' || body.coordinateSpace === 'window-pixels'
      ? body.coordinateSpace
      : 'window-pixels'
    return {
      mimeType: 'image/png',
      data: body.data,
      pixelWidth: body.pixelWidth,
      pixelHeight: body.pixelHeight,
      windowId,
      bounds: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
      coordinateSpace,
    }
  }

  const handlers = {
    getCapabilities,
    listApps,
    findApps,
    getApp,
    listWindows,
    getState,
    screenshot,
  }

  return {
    supported: P0_METHODS,
    /**
     * @param {string} method
     * @param {Record<string, unknown>} params
     * @param {{ signal?: AbortSignal }} [context]
     */
    async dispatch(method, params, context = {}) {
      const handler = handlers[method]
      if (!handler) {
        throw methodError('UNSUPPORTED_OPERATION', `P0 只读 provider 不支持方法 ${method}`)
      }
      if (params !== undefined && !isObject(params)) {
        throw methodError('INVALID_ARGUMENT', 'params 必须是对象')
      }
      return handler(params || {}, { signal: context.signal })
    },
    /** 白名单外的 method 一律拒绝并给出错误码；通道用它回 error 帧而不杀连接。 */
    rejectUnsupported(method) {
      const known = NATIVE_ONLY_REJECTIONS.get(method)
      if (known) return { ...known }
      return {
        code: 'UNSUPPORTED_OPERATION',
        message: `P0 只读 provider 不支持方法 ${method}；可用：${P0_METHODS.join(', ')}`,
      }
    },
  }
}

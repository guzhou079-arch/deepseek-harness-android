/**
 * 壳系统桥（127.0.0.1:APP_BRIDGE_PORT，默认 3081）的 HTTP 客户端。
 *
 * 只走回环、只认 X-DSH-Token 请求头（token 来自引擎环境 APP_LOCAL_TOKEN，不写日志、不进 URL）。
 * 统一把传输/HTTP/业务错误映射成带 code 的 BridgeError，通道据此回 error 帧而不杀连接。
 */
import http from 'node:http'

export const BRIDGE_HOST = '127.0.0.1'
export const BRIDGE_DEFAULT_PORT = 3081
export const MIN_TOKEN_LENGTH = 16
export const DEFAULT_TIMEOUT_MS = 20000

const LOOPBACK = new Set(['127.0.0.1'])

export class BridgeError extends Error {
  /**
   * @param {string} code - BRIDGE_* / 壳业务码（如 ACCESSIBILITY_UNAVAILABLE）/ NATIVE_CANCELLED
   * @param {string} message - 可读诊断，不含 token
   * @param {{ status?: number, cause?: unknown }} [options]
   */
  constructor(code, message, options = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause })
    this.name = 'BridgeError'
    this.code = code
    if (options.status !== undefined) this.status = options.status
  }
}

/** 读取并校验桥配置；永不在返回值之外暴露 token。 */
export function readBridgeConfig(env = process.env, overrides = {}) {
  const rawPort = overrides.port ?? env.APP_BRIDGE_PORT ?? env.APP_NOTIFY_PORT ?? BRIDGE_DEFAULT_PORT
  const port = Number.parseInt(String(rawPort), 10)
  const rawToken = overrides.token !== undefined ? overrides.token : env.APP_LOCAL_TOKEN
  const token = typeof rawToken === 'string' ? rawToken : ''
  const validPort = Number.isInteger(port) && port > 0 && port <= 65535
  const validToken = token.length >= MIN_TOKEN_LENGTH
  const missing = []
  if (!validPort) missing.push('APP_BRIDGE_PORT')
  if (!validToken) missing.push('APP_LOCAL_TOKEN')
  const host = typeof overrides.host === 'string' && LOOPBACK.has(overrides.host) ? overrides.host : BRIDGE_HOST
  return {
    host,
    port: validPort ? port : 0,
    token: validToken ? token : '',
    configured: missing.length === 0,
    missing,
  }
}

function encodeQuery(query) {
  if (!query || typeof query !== 'object') return ''
  const parts = []
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue
    // encodeURIComponent 把空格编码为 %20；壳桥不做 + → 空格转换，不能改用 URLSearchParams。
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
  }
  return parts.length > 0 ? `?${parts.join('&')}` : ''
}

function httpRequest({ config, method, path, bodyText, timeoutMs, signal }) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new BridgeError('NATIVE_CANCELLED', 'Operation cancelled'))
      return
    }
    const headers = {
      'X-DSH-Token': config.token,
      Accept: 'application/json',
    }
    let payload = null
    if (bodyText !== null) {
      payload = Buffer.from(bodyText, 'utf8')
      headers['Content-Type'] = 'application/json; charset=utf-8'
      headers['Content-Length'] = String(payload.length)
    }
    let settled = false
    let timer = null
    let request = null
    let aborted = false
    const cleanup = () => {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      if (signal) signal.removeEventListener('abort', onAbort)
    }
    const finish = (fn, value) => {
      if (settled) return
      settled = true
      cleanup()
      fn(value)
    }
    const onAbort = () => {
      aborted = true
      if (request) request.destroy()
      finish(reject, new BridgeError('NATIVE_CANCELLED', 'Operation cancelled'))
    }
    if (signal) signal.addEventListener('abort', onAbort, { once: true })
    try {
      request = http.request({
        host: config.host,
        port: config.port,
        path,
        method,
        headers,
        agent: false,
      }, (response) => {
        const chunks = []
        let bytes = 0
        response.on('data', (chunk) => {
          chunks.push(chunk)
          bytes += chunk.length
          if (bytes > 64 * 1024 * 1024) {
            request.destroy()
            finish(reject, new BridgeError('BRIDGE_PROTOCOL', '桥响应超过 64MB 上限'))
          }
        })
        response.on('error', (error) => {
          if (aborted) return
          finish(reject, new BridgeError('BRIDGE_UNAVAILABLE', `读取桥响应失败: ${error.message}`, { cause: error }))
        })
        response.on('end', () => {
          const status = Number(response.statusCode) || 0
          const text = Buffer.concat(chunks).toString('utf8')
          let parsed = null
          let parseError = null
          try {
            parsed = text.length > 0 ? JSON.parse(text) : null
          } catch (error) {
            parseError = error
          }
          if (status === 401 || status === 403) {
            finish(reject, new BridgeError('BRIDGE_UNAUTHORIZED', `系统桥拒绝访问（HTTP ${status}）；请重启壳/引擎或确认 APP_LOCAL_TOKEN 一致`, { status }))
            return
          }
          if (status === 404 || status === 405) {
            finish(reject, new BridgeError('BRIDGE_UNAVAILABLE', `壳系统桥没有该路由（HTTP ${status}）；壳版本可能过旧，缺少 /cua/* 路由`, { status }))
            return
          }
          if (parseError !== null || parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
            finish(reject, new BridgeError('BRIDGE_PROTOCOL', `桥响应不是合法 JSON 对象（HTTP ${status}）`, { status, cause: parseError ?? undefined }))
            return
          }
          if (parsed.ok === false) {
            const code = typeof parsed.code === 'string' && parsed.code.length > 0 ? parsed.code : 'BRIDGE_PROTOCOL'
            const message = typeof parsed.error === 'string' && parsed.error.length > 0
              ? parsed.error
              : `系统桥返回失败（${code}，HTTP ${status}）`
            finish(reject, new BridgeError(code, message, { status }))
            return
          }
          if (status < 200 || status >= 300) {
            finish(reject, new BridgeError('BRIDGE_PROTOCOL', `系统桥返回异常 HTTP ${status}`, { status }))
            return
          }
          if (parsed.ok !== true) {
            finish(reject, new BridgeError('BRIDGE_PROTOCOL', '桥响应缺少 ok=true'))
            return
          }
          finish(resolve, parsed)
        })
      })
      request.on('error', (error) => {
        if (aborted || settled) return
        if (error && error.code === 'ECONNREFUSED') {
          finish(reject, new BridgeError('BRIDGE_UNAVAILABLE', `连不上壳系统桥 127.0.0.1:${config.port}（ECONNREFUSED）；请确认壳在运行`, { cause: error }))
          return
        }
        finish(reject, new BridgeError('BRIDGE_UNAVAILABLE', `连接壳系统桥失败: ${error.message}`, { cause: error }))
      })
      timer = setTimeout(() => {
        if (request) request.destroy()
        finish(reject, new BridgeError('BRIDGE_TIMEOUT', `系统桥请求超时（${timeoutMs}ms）`))
      }, timeoutMs)
      if (timer.unref) timer.unref()
      if (payload) request.write(payload)
      request.end()
    } catch (error) {
      finish(reject, new BridgeError('BRIDGE_UNAVAILABLE', `发起系统桥请求失败: ${error.message}`, { cause: error }))
    }
  })
}

/**
 * 创建桥客户端。
 * @param {NodeJS.ProcessEnv} [env]
 * @param {{ port?: number, token?: string, host?: string, timeoutMs?: number, logger?: (message: string) => void }} [options]
 */
export function createBridge(env = process.env, options = {}) {
  const config = readBridgeConfig(env, options)
  const defaultTimeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
    ? Math.floor(options.timeoutMs)
    : DEFAULT_TIMEOUT_MS
  const logger = typeof options.logger === 'function' ? options.logger : null

  return {
    config,
    get configured() {
      return config.configured
    },
    /**
     * @param {{ method?: string, path: string, query?: Record<string, unknown>, body?: unknown, signal?: AbortSignal, timeoutMs?: number }} spec
     */
    async call(spec) {
      const { method = 'GET', path, query, body, signal } = spec || {}
      if (typeof path !== 'string' || !path.startsWith('/')) throw new BridgeError('BRIDGE_PROTOCOL', '桥请求路径必须以 / 开头')
      if (!config.configured) {
        const hint = config.missing.length > 0 ? config.missing.join('、') : 'APP_BRIDGE_PORT/APP_LOCAL_TOKEN'
        throw new BridgeError('BRIDGE_CONFIG_MISSING', `缺少 ${hint}：工程环境未注入壳系统桥端口或本地 token`)
      }
      const timeoutMs = Number.isFinite(spec?.timeoutMs) && spec.timeoutMs > 0 ? Math.floor(spec.timeoutMs) : defaultTimeoutMs
      let bodyText = null
      if (body !== undefined) {
        try {
          bodyText = JSON.stringify(body)
        } catch (error) {
          throw new BridgeError('BRIDGE_PROTOCOL', `请求体无法序列化为 JSON: ${error.message}`, { cause: error })
        }
      }
      const target = path + encodeQuery(query)
      try {
        return await httpRequest({
          config,
          method: String(method).toUpperCase(),
          path: target,
          bodyText,
          timeoutMs,
          signal,
        })
      } catch (error) {
        if (logger && error && typeof error.code === 'string') {
          // 只记录路径与错误码/消息；token、请求体与响应正文永不进日志。
          logger(`[cua-android bridge] ${String(method).toUpperCase()} ${path} -> ${error.code}: ${error.message}`)
        }
        throw error
      }
    },
  }
}

/**
 * 进程内 NativeChannel 实现：把 dsh-cua NativeClient 的 stdin JSONL 请求转成方法调用，
 * 结果/错误按 {id, result|error} 帧写回 stdout。
 *
 * 帧协议（与 dsh-cua native-client 一致）：
 *   宿主→通道：{"id","method","params",("prepare":true)?}、{"type":"cancel","id"}、{"type":"dispatch","id"}
 *   通道→宿主：{"id","result"}、{"id","error":{"code","message"}}
 *
 * 只有不可恢复的协议错误才 destroy stdout；方法错误、桥错误、取消都只回 error 帧，连接保持。
 */
import { PassThrough, Writable } from 'node:stream'
import { StringDecoder } from 'node:string_decoder'

function noop() {}

export class AndroidChannel {
  /**
   * @param {{ methods: { supported: readonly string[], dispatch: Function, rejectUnsupported?: Function }, logger?: (message: string) => void }} options
   */
  constructor(options) {
    if (!options || !options.methods || typeof options.methods.dispatch !== 'function') {
      throw new TypeError('AndroidChannel requires methods with dispatch()')
    }
    const methods = options.methods
    this.methods = methods
    this.supported = new Set(Array.isArray(methods.supported) ? methods.supported : [])
    this.logger = typeof options.logger === 'function' ? options.logger : noop
    this.closed = false
    this.pending = new Map()
    this.chain = Promise.resolve()
    this._buffer = ''
    this._decoder = new StringDecoder('utf8')
    this._resolveDone = noop
    this._resolveClosed = noop
    this.done = new Promise((resolve) => { this._resolveDone = resolve })
    this._closedPromise = new Promise((resolve) => { this._resolveClosed = resolve })
    this.stdout = new PassThrough()

    const self = this
    this.stdin = new Writable({
      write(chunk, encoding, callback) {
        try {
          self._onText(self._decoder.write(chunk))
          callback()
        } catch (error) {
          callback(error)
        }
      },
      final(callback) {
        try {
          self._onText(self._decoder.end())
        } catch (error) {
          callback(error)
          return
        }
        self.close()
        callback()
      },
      destroy(error, callback) {
        self.close()
        callback(error)
      },
    })
  }

  /** 正在等待应答的请求数（含排队中的取消前请求）。 */
  get pendingCount() {
    return this.pending.size
  }

  _onText(text) {
    if (!text) return
    this._buffer += text
    for (;;) {
      const newline = this._buffer.indexOf('\n')
      if (newline < 0) return
      const line = this._buffer.slice(0, newline).replace(/\r$/, '')
      this._buffer = this._buffer.slice(newline + 1)
      if (line.trim().length === 0) continue
      let frame
      try {
        frame = JSON.parse(line)
      } catch (error) {
        this._protocolFailure(`无效的 JSONL 请求帧: ${error.message}`)
        return
      }
      this._onFrame(frame)
      if (this.closed) return
    }
  }

  _onFrame(frame) {
    if (this.closed) return
    if (frame === null || typeof frame !== 'object' || Array.isArray(frame)) {
      this._protocolFailure('请求帧必须是 JSON 对象')
      return
    }
    if (frame.type !== undefined) {
      if (frame.type === 'cancel') {
        if (typeof frame.id === 'string') this._cancel(frame.id)
        return
      }
      if (frame.type === 'dispatch') return
      // 不认识的控制帧忽略，给未来的宿主帧留兼容空间，不杀连接。
      this.logger(`[cua-android channel] ignored control frame type=${String(frame.type)}`)
      return
    }
    const id = typeof frame.id === 'string' ? frame.id : (typeof frame.id === 'number' ? String(frame.id) : '')
    if (id.length === 0 || typeof frame.method !== 'string' || frame.method.length === 0) {
      this._protocolFailure('请求帧缺少 id 或 method')
      return
    }
    const params = frame.params === undefined || frame.params === null ? {} : frame.params
    if (typeof params !== 'object' || Array.isArray(params)) {
      this._writeError(id, 'INVALID_ARGUMENT', 'params 必须是 JSON 对象')
      return
    }
    this._enqueue(id, frame.method, params)
  }

  _enqueue(id, method, params) {
    const controller = new AbortController()
    const entry = { id, method, controller }
    this.pending.set(id, entry)
    this.chain = this.chain.then(() => this._runRequest(entry, params)).catch((error) => {
      this.logger(`[cua-android channel] request task failed: ${error && error.message ? error.message : String(error)}`)
    })
  }

  async _runRequest(entry, params) {
    const id = entry.id
    try {
      if (entry.controller.signal.aborted) throw makeError('NATIVE_CANCELLED', 'Operation cancelled')
      if (!this.supported.has(entry.method)) {
        const rejection = typeof this.methods.rejectUnsupported === 'function'
          ? this.methods.rejectUnsupported(entry.method)
          : { code: 'UNSUPPORTED_OPERATION', message: `Unsupported method: ${entry.method}` }
        throw makeError(rejection.code || 'UNSUPPORTED_OPERATION', rejection.message || `Unsupported method: ${entry.method}`)
      }
      const result = await this.methods.dispatch(entry.method, params, { signal: entry.controller.signal })
      if (this.closed) return
      if (entry.controller.signal.aborted) {
        this._writeError(id, 'NATIVE_CANCELLED', 'Operation cancelled')
        return
      }
      if (result === undefined) {
        this._writeError(id, 'PROVIDER_FAILED', `方法 ${entry.method} 没有返回结果`)
        return
      }
      this._writeResult(id, result)
    } catch (error) {
      if (this.closed) return
      if (entry.controller.signal.aborted) {
        this._writeError(id, 'NATIVE_CANCELLED', 'Operation cancelled')
        return
      }
      const code = error && typeof error.code === 'string' && error.code.length > 0 ? error.code : 'PROVIDER_FAILED'
      const message = error && error.message ? String(error.message) : String(error)
      this._writeError(id, code, message)
    } finally {
      if (this.pending.get(id) === entry) this.pending.delete(id)
    }
  }

  _cancel(id) {
    const entry = this.pending.get(id)
    if (entry) {
      try {
        entry.controller.abort()
      } catch {}
    }
  }

  _writable() {
    return !this.closed && !this.stdout.destroyed && !this.stdout.writableEnded
  }

  _writeResult(id, result) {
    if (!this._writable()) return
    let line
    try {
      line = `${JSON.stringify({ id, result })}\n`
    } catch (error) {
      this._writeError(id, 'PROVIDER_FAILED', `结果无法序列化为 JSON: ${error.message}`)
      return
    }
    this.stdout.write(line)
  }

  _writeError(id, code, message) {
    if (!this._writable()) return
    let line
    try {
      line = `${JSON.stringify({ id, error: { code: String(code), message: String(message) } })}\n`
    } catch {
      line = `${JSON.stringify({ id, error: { code: 'PROVIDER_FAILED', message: 'error frame serialization failed' } })}\n`
    }
    this.stdout.write(line)
  }

  _protocolFailure(message) {
    this.logger(`[cua-android channel] protocol failure: ${message}`)
    const error = makeError('NATIVE_PROTOCOL', message)
    if (!this.closed) {
      try {
        this.stdout.destroy(error)
      } catch {}
      this.close()
    }
  }

  /**
   * 关闭连接：中止所有在途/排队请求，结束 stdout，resolve done。
   * waitForClose() 在排队任务都收尾后 resolve（中止的信号会很快结束 HTTP 请求）。
   */
  close() {
    if (this.closed) return
    this.closed = true
    for (const entry of this.pending.values()) {
      try {
        entry.controller.abort()
      } catch {}
    }
    try {
      if (!this.stdout.destroyed) this.stdout.end()
    } catch {}
    this._resolveDone()
    this.chain.then(() => this._resolveClosed(), () => this._resolveClosed())
  }

  waitForClose() {
    return this._closedPromise
  }
}

function makeError(code, message) {
  const error = new Error(message)
  error.code = code
  return error
}

export default AndroidChannel

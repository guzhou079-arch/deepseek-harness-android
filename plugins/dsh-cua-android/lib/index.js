/**
 * dsh-cua-android：官方 Computer Use 的 Android provider（Host-only Cordis 插件）。
 *
 * P0 只读：通过进程内 NativeChannel 把 dsh-cua 的 native 请求转成壳系统桥（127.0.0.1:3081）
 * 的 /cua/* HTTP 调用；能力表只有观察方法，不声明 systemInput，不提供任何输入或 launch。
 * 复用 dsh-cua 的同意审批/截图入库/对象 API，不新增 native helper 进程。
 */
import { CuaConfig, installCua } from '@deepseek-ai/dsh-cua'
import { COMMON_GUIDANCE, PLATFORM_INPUT_NOTES } from '@deepseek-ai/dsh-cua/guidance'
import { AndroidChannel } from './channel.js'
import { createBridge } from './bridge.js'
import { createMethods, P0_METHODS } from './methods.js'
import { CAPABILITIES, composeAndroidGuidance } from './guidance.js'

/** Loader identity（与 profile 行 id 对齐；包名是 dsh-cua-android）。 */
export const name = 'cua-android'

/** dsh-cua 的 installCua 需要这些服务；storageDomain/userQuestions 等由内核按需通过 ctx.get 取。 */
export const inject = ['computerUse', 'tools', 'systemPrompt', 'agents']

/** 直接复用内核的 CuaConfig，避免从 profile 解析另一套 schemastery/zod。 */
export const Config = CuaConfig

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {Record<string, any>} config
 */
export function apply(ctx, config) {
  const logger = (message) => {
    try {
      if (ctx.logger && typeof ctx.logger.debug === 'function') ctx.logger.debug(message)
    } catch {}
  }
  // 桥超时比 dsh-cua 的请求超时略长：让宿主先发 cancel 帧中止 HTTP，而不是同时报 BRIDGE_TIMEOUT。
  const hostTimeout = config && Number.isFinite(config.timeoutMs) ? config.timeoutMs : 30000
  const bridgeTimeoutMs = Math.max(2000, hostTimeout + 2000)
  const bridge = createBridge(process.env, { timeoutMs: bridgeTimeoutMs })
  const methods = createMethods({ bridge, logger })
  if (!P0_METHODS.every((method) => CAPABILITIES.methods.includes(method))) {
    throw new Error('dsh-cua-android: CAPABILITIES.methods 与 P0 方法白名单不一致')
  }

  installCua(ctx, config, {
    // NativeClient 不读这个路径，只把它附在 native 配置里传给 createChannel；通道走 HTTP 桥。
    helperPath: 'android-bridge',
    createChannel: (_owner, _nativeConfig) => new AndroidChannel({ methods, logger }),
    getGuidance: (_kind, systemInput) => composeAndroidGuidance(COMMON_GUIDANCE, PLATFORM_INPUT_NOTES, systemInput),
    capabilities: CAPABILITIES,
    permissionParameters: () => ({}),
    acceptsPidSelector: false,
  })
}

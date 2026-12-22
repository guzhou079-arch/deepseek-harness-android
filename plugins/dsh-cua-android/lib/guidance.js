/**
 * Android CUA provider 的固定能力声明与平台指南（纯模块，不依赖内核，verify.mjs 可直接导入）。
 *
 * 能力表在 installCua 时固定：P0 只读，methods 只列观察方法；systemInput 不声明。
 * 指南把官方 COMMON_GUIDANCE 里的占位符换成 Android 事实，再追加平台注记。
 */

/** @type {Readonly<{platform: string, methods: readonly string[], appLevelAccessibility: boolean, keyboard: readonly string[], browser: boolean, coordinateSpace: string}>} */
export const CAPABILITIES = Object.freeze({
  platform: 'android',
  methods: Object.freeze([
    'getCapabilities',
    'listApps',
    'findApps',
    'getApp',
    'listWindows',
    'getState',
    'screenshot',
  ]),
  appLevelAccessibility: false,
  keyboard: Object.freeze(['window']),
  browser: false,
  coordinateSpace: 'screenshot-pixels',
})

export const ANDROID_PROVIDER_NOTES = `Android provider (shell-v2 /cua bridge) — read-only P0 build.
Methods reported by getCapabilities are the complete supported set: getCapabilities, listApps, findApps, getApp, listWindows, getState, screenshot. There are no input methods (no click, drag, scroll, typeText, paste, pressKey, sendKeyEvent, mouseMove, toggleMouse, invoke, setValue, performAction, selectText) and no launchApp, activate, show or app-level accessibility. Do not call them; if the task needs input or launching an app, tell the user this Android build only observes and ask them to operate the phone themselves.`

export const ANDROID_INPUT_NOTES = `Android input notes: this provider has no system keyboard or mouse. useSystemInput is unavailable, and mouseMove, toggleMouse, sendKeyEvent and pressKey are not supported.`

export const ANDROID_PLATFORM_NOTES = `Android platform notes:
- Windows are display-scoped: windowId is "display:<id>" (display:0 is the physical screen; a virtual display has its own id). One window is the target app's foreground session on that display. Split-screen, floating windows and picture-in-picture are not supported as separate windows.
- Accessibility is window-scoped only (appLevelAccessibility=false): getAccessibilityTree()/getState() requires a windowId from app.getWindows(). There is no app-level tree. Element ids are opaque ("e12") and only valid for the latest snapshot; STALE_SNAPSHOT means read a fresh tree.
- The tree is a sparse semantic tree: containers with no text, description, clickability, editability, scrollability or checkable state are omitted; indentation is depth. details=true adds class, package, view id and action names. showDiff and includeMenus are accepted but ignored and return a full tree. Text over 500 characters is truncated with an ellipsis.
- Only the foreground app on a physical display can be observed or captured. There is no Level 4 background operation for the physical screen in this build, and virtual displays are not exposed in P0. Launch and foreground activation are not implemented: if the target app is not running or not in front, ask the user to open it and call getApp again.
- Screenshots come from the whole display, not from a single window. FLAG_SECURE or protected content fails with SCREENSHOT_FAILED. Screenshot bounds are the display's pointer pixel space; the host maps screenshot pixels and relative coordinates (0..999) to it.
- permissions.accessibility=false means the Android accessibility service is off. Do not try to enable it yourself; ask the user to enable 系统设置 → 无障碍 → DeepSeek Harness 屏幕助手. sessionLocked=true or SESSION_LOCKED means ask the user to unlock the phone first.
- listApps/findApps return launchable Android apps. isRunning is only an approximation from visible accessibility windows, so a background app may show false. getApp uses the host's normal application consent card; never bypass a denial. If getApp returns running=false, the host may attempt launchApp, which this P0 provider rejects; ask the user to open the app manually instead.
- Observing another app can conflict with the user's own use of the phone. Make sure the user has agreed to let you observe the app before reading its tree or screenshots, and avoid reading sensitive screens unasked.`

/** 仅用于测试/文档：平台注记拼成一段纯文本。 */
export function androidNotesText() {
  return [ANDROID_PROVIDER_NOTES, ANDROID_INPUT_NOTES, ANDROID_PLATFORM_NOTES].join('\n\n')
}

/**
 * 官方 COMMON_GUIDANCE + Android 注记。
 * 兼容官方占位符缺失/改名：找不到占位符时把输入说明追加在末尾，不静默丢掉 Android 限制。
 */
export function composeAndroidGuidance(commonGuidance, platformInputNotes, _systemInput = false) {
  if (typeof commonGuidance !== 'string' || commonGuidance.length === 0) {
    throw new TypeError('composeAndroidGuidance requires the official COMMON_GUIDANCE string')
  }
  const placeholder = typeof platformInputNotes === 'string' && platformInputNotes.length > 0
    ? platformInputNotes
    : '{platform-input-notes}'
  let guidance = commonGuidance
  if (guidance.includes(placeholder)) {
    guidance = guidance.split(placeholder).join(ANDROID_INPUT_NOTES)
  } else {
    guidance = `${guidance}\n\n${ANDROID_INPUT_NOTES}`
  }
  return `${ANDROID_PROVIDER_NOTES}\n\n${guidance}\n\n${ANDROID_PLATFORM_NOTES}`
}

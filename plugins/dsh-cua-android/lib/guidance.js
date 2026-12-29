/**
 * Android CUA provider 的固定能力声明与平台指南（纯模块，不依赖内核，verify.mjs 可直接导入）。
 *
 * 能力表与通道共用白名单；systemInput 不声明。
 * 指南把官方 COMMON_GUIDANCE 里的占位符换成 Android 事实，再追加平台注记。
 */

import { METHODS } from './methods.js'

export const CAPABILITIES = Object.freeze({
  platform: 'android',
  methods: METHODS,
  appLevelAccessibility: false,
  keyboard: Object.freeze(['window']),
  browser: false,
  coordinateSpace: 'screenshot-pixels',
})

export const ANDROID_PROVIDER_NOTES = `Android Computer Use: ${METHODS.join(', ')}. Only these methods are available. Android constraints override desktop examples. Actions target the selected app's foreground window on a display: display:0 is the main phone screen, and an existing DSH virtual display (display:<id>) is also a valid target. A window is valid only while that app is in front on that display; never redirect a failed operation to another window.`

export const ANDROID_INPUT_NOTES = `Android input: first select the app with getApp (host approval), then list its windows with listWindows and pass the chosen windowId on every action. Use invoke or click with a fresh snapshotId and elementId, or a single left click (holdMs <= 5000), drag or scroll at coordinates. No system input, desktop modifiers, held inputs or double clicks. typeText and plain-text paste insert into a focused editable node without using the clipboard. setValue replaces editable text. pressKey accepts Back, Enter, Backspace, Tab and arrow keys. Re-read state after each action; do not retry blindly.`

export const ANDROID_PLATFORM_NOTES = `Android platform notes:
- Windows are display-scoped: windowId is "display:<id>". display:0 is the main phone screen; an existing DSH virtual display has its own id and is optional. One window is the target app's foreground session on that display. Split-screen, floating windows and picture-in-picture are not supported as separate windows.
- Accessibility is window-scoped only (appLevelAccessibility=false): getAccessibilityTree()/getState() requires a windowId from app.getWindows(). There is no app-level tree. Element ids are opaque ("e12") and only valid for the latest snapshot; STALE_SNAPSHOT means read a fresh tree.
- The tree is a sparse semantic tree: containers with no text, description, clickability, editability, scrollability or checkable state are omitted; indentation is depth. details=true adds class, package, view id and action names. showDiff and includeMenus are accepted but ignored and return a full tree. Text over 500 characters is truncated with an ellipsis.
- Only the foreground app on the selected display can be controlled. getApp always requires the host's per-application approval; observe only apps the user has approved. If the app has no operable foreground window (not running, or running in the background), getApp reports running=false and the host may automatically launch it; launchApp starts it on the main display and waits until it is confirmed in front before returning. A replaced virtual display invalidates its selection.
- Screenshots come from the whole display, not from a single window. FLAG_SECURE or protected content fails with SCREENSHOT_FAILED. Screenshot bounds are the display's pointer pixel space; the host maps screenshot pixels and relative coordinates (0..999) to it.
- permissions.accessibility=false means the Android accessibility service is off. Do not try to enable it yourself; ask the user to enable 系统设置 → 无障碍 → DeepSeek Harness 屏幕助手. sessionLocked=true or SESSION_LOCKED means ask the user to unlock the phone first.
- listApps/findApps return launchable Android apps. isRunning is an approximation from visible accessibility windows; for getApp, running means an operable foreground window exists. getApp uses the host's application consent card. Never bypass a denial or move an app that is already in front on another display.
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

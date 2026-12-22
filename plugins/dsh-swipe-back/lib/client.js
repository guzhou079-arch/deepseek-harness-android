/**
 * dsh-swipe-back —— 会话行手势（保留原包名与 Loader id，避免配置迁移）。
 *
 * 仅处理会话行内部的单指横划：右滑切换置顶，左滑归档。动作仍由 workspace
 * 自带的行按钮执行，权限检查、运行中会话的归档确认、归档后的撤销 Toast
 * 都沿用同一实现，不在插件里复制会话数据操作。
 *
 * 屏幕左右边缘、聊天页、设置页与浏览器历史一律不接管，返回交给 Android
 * 系统导航和 ShellActivity。方向未锁定前不 preventDefault，纵向滚动保持原生。
 */
window.__ModuleLoader__.load({
  id: 'dsh-swipe-back',
  factory: () => {
    const PLUGIN_ID = 'dsh-swipe-back'
    const ROW_SELECTOR = '[data-row-key^="session:"]'
    const QUICK_ACTION_SELECTOR = '[class*="rowQuickActions"] button'
    const INTERACTIVE_SELECTOR =
      'button, a, input, textarea, select, [contenteditable="true"], [role="button"], [role="menu"], [class*="rowActions"]'
    /* 给系统边缘返回留足手势区；具体系统手势也可能在到达 WebView 前就消费。 */
    const EDGE_GUARD_PX = 32
    const DIRECTION_SLOP = 12
    const MIN_DX = 72
    const DY_RATIO = 0.55
    const MAX_MS = 1000
    const SWALLOW_MS = 350

    let workspaceText = (key) => key
    let swipe = null
    let swallowedRow = null
    let swallowUntil = 0

    function rowOf(target) {
      if (!target || typeof target.closest !== 'function') return null
      return target.closest(ROW_SELECTOR)
    }

    function interactive(target) {
      return target !== null
        && typeof target.closest === 'function'
        && target.closest(INTERACTIVE_SELECTOR) !== null
    }

    function actionButton(row, keys) {
      const labels = keys.map((key) => workspaceText(key))
      const buttons = row.querySelectorAll(QUICK_ACTION_SELECTOR)
      for (const button of buttons) {
        if (labels.includes(button.getAttribute('aria-label'))) return button
      }
      return null
    }

    function onTouchStart(event) {
      swipe = null
      if (event.touches.length !== 1) return
      const touch = event.touches[0]
      if (touch.clientX < EDGE_GUARD_PX || touch.clientX > window.innerWidth - EDGE_GUARD_PX) return
      const row = rowOf(event.target)
      if (row === null || interactive(event.target)) return
      swipe = {
        row,
        x: touch.clientX,
        y: touch.clientY,
        t: event.timeStamp,
        horizontal: false,
      }
    }

    function onTouchMove(event) {
      const state = swipe
      if (state === null) return
      if (event.touches.length !== 1) {
        swipe = null
        return
      }
      const touch = event.touches[0]
      const dx = touch.clientX - state.x
      const dy = touch.clientY - state.y
      const ax = Math.abs(dx)
      const ay = Math.abs(dy)

      if (!state.horizontal) {
        if (ay >= DIRECTION_SLOP && ay > ax) {
          swipe = null
          return
        }
        if (ax < DIRECTION_SLOP || ax <= ay * 1.25) return
        state.horizontal = true
      }
      /* 只有明确横划才抑制原生的纵向滚动/后续 click。 */
      if (event.cancelable) event.preventDefault()
    }

    function onTouchEnd(event) {
      const state = swipe
      swipe = null
      if (state === null || !state.horizontal || event.changedTouches.length !== 1) return
      const touch = event.changedTouches[0]
      const dx = touch.clientX - state.x
      const dy = Math.abs(touch.clientY - state.y)
      const ms = event.timeStamp - state.t
      if (Math.abs(dx) < MIN_DX || dy > Math.abs(dx) * DY_RATIO || ms < 0 || ms > MAX_MS) return

      /* 即使当前权限下没有对应按钮，横划末端也不能误触打开会话。 */
      swallowedRow = state.row
      swallowUntil = performance.now() + SWALLOW_MS
      const button = dx > 0
        ? actionButton(state.row, ['menu.pinSession', 'menu.unpinSession'])
        : actionButton(state.row, ['menu.archiveSession'])
      if (button !== null) button.click()
    }

    function onTouchCancel() {
      swipe = null
    }

    function onClickCapture(event) {
      if (performance.now() >= swallowUntil) {
        swallowUntil = 0
        swallowedRow = null
        return
      }
      if (rowOf(event.target) !== swallowedRow) return
      swallowUntil = 0
      swallowedRow = null
      event.preventDefault()
      event.stopImmediatePropagation()
    }

    function apply(ctx) {
      workspaceText = ctx.locale.bind('workspace')
      const passive = { capture: true, passive: true }
      const move = { capture: true, passive: false }
      const bindings = [
        ['touchstart', onTouchStart, passive],
        ['touchmove', onTouchMove, move],
        ['touchend', onTouchEnd, passive],
        ['touchcancel', onTouchCancel, passive],
        ['click', onClickCapture, true],
      ]
      for (const [type, handler, options] of bindings) {
        document.addEventListener(type, handler, options)
      }
      ctx.effect(() => () => {
        for (const [type, handler, options] of bindings) {
          document.removeEventListener(type, handler, options)
        }
        swipe = null
        swallowedRow = null
        swallowUntil = 0
        workspaceText = (key) => key
      }, 'swipe-back: session-row gestures')
    }

    return { name: PLUGIN_ID, inject: ['locale'], apply }
  },
})

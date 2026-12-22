/**
 * t085-perf-trace client plugin: browser-side marks for T0, T1, T9, T10, T11.
 *
 * T0  user click on Send / Enter in the composer
 * T1  client issues POST /api/session/prompt (submission starts)
 * T9  first visible assistant text appears in the chat DOM (proxy for
 *     "frontend received visible text")
 * T10 double-rAF after that DOM commit (proxy for "first character painted")
 * T11 turn finished: the running indicator was seen and then disappeared
 *
 * Marks are metadata only and are POSTed to the host plugin's authenticated
 * `/perf-trace/mark` route. No message text, draft content or request body is
 * stored or sent; the fetch wrapper only reads the session id when it is
 * present as a plain string.
 */
window.__ModuleLoader__.load({
  id: 't085-perf-trace',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });

    const inject = ['slots'];
    const MARK_PATH = '/perf-trace/mark';
    const ASSISTANT_SELECTOR = '[data-chat-flow-kind="assistant-step"]';
    const RUNNING_SELECTOR = '[data-chat-running]';
    const STALE_TRACE_MS = 180000;
    const SEND_PATTERN = /(发送|send|提交|submit)/i;
    const STOP_PATTERN = /(停止|stop|cancel|取消)/i;

    let nativeFetch = null;
    let trace = null;
    let currentSessionId = null;
    let queuedMarks = [];
    let observer = null;
    let baseline = new Map();

    function now() {
      return Date.now();
    }

    function randomSuffix() {
      try {
        const buf = new Uint8Array(6);
        if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
          window.crypto.getRandomValues(buf);
          return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
        }
      } catch {
        /* ignore */
      }
      return Math.random().toString(16).slice(2, 14);
    }

    function makeTraceId() {
      return `t085-${Date.now().toString(36)}-${randomSuffix()}`;
    }

    function visibleTextLength(element) {
      try {
        const text = element.textContent || '';
        return text.replace(/\s+/g, '').length;
      } catch {
        return 0;
      }
    }

    function snapshotAssistantNodes() {
      const map = new Map();
      try {
        for (const node of document.querySelectorAll(ASSISTANT_SELECTOR)) {
          map.set(node, visibleTextLength(node));
        }
      } catch {
        /* ignore */
      }
      return map;
    }

    function sendMark(payload) {
      if (nativeFetch === null) return;
      try {
        void nativeFetch(MARK_PATH, {
          method: 'POST',
          credentials: 'same-origin',
          keepalive: true,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        }).catch(() => {});
      } catch {
        /* mark delivery is best-effort */
      }
    }

    function flushQueuedMarks() {
      if (nativeFetch === null || currentSessionId === null || queuedMarks.length === 0) return;
      const pending = queuedMarks;
      queuedMarks = [];
      for (const payload of pending) {
        payload.sessionId = currentSessionId;
        sendMark(payload);
      }
    }

    function queueOrSend(payload) {
      if (currentSessionId !== null) {
        payload.sessionId = currentSessionId;
        sendMark(payload);
      } else {
        queuedMarks.push(payload);
        if (queuedMarks.length > 8) queuedMarks.shift();
      }
    }

    function newTrace(t0, t1) {
      return {
        traceId: makeTraceId(),
        t0,
        t1,
        t9: undefined,
        t10: undefined,
        t11: undefined,
        sawRunning: false,
        renderMs: undefined,
      };
    }

    function startTrace(t0) {
      trace = newTrace(t0, undefined);
      baseline = snapshotAssistantNodes();
    }

    function marksOf(active) {
      const marks = {};
      if (active.t0 !== undefined) marks.T0 = active.t0;
      if (active.t1 !== undefined) marks.T1 = active.t1;
      if (active.t9 !== undefined) marks.T9 = active.t9;
      if (active.t10 !== undefined) marks.T10 = active.t10;
      if (active.t11 !== undefined) marks.T11 = active.t11;
      return marks;
    }

    function sendFinal() {
      if (trace === null) return;
      const marks = marksOf(trace);
      if (marks.T9 === undefined && marks.T10 === undefined && marks.T11 === undefined) return;
      const payload = { phase: 'final', traceId: trace.traceId, marks };
      if (trace.renderMs !== undefined) payload.renderMs = trace.renderMs;
      queueOrSend(payload);
    }

    function markT1() {
      const t1 = now();
      if (trace === null || (trace.t1 !== undefined && t1 - trace.t1 > STALE_TRACE_MS)) {
        // No captured click (for example a programmatic send); still trace T1.
        trace = newTrace(undefined, t1);
        baseline = snapshotAssistantNodes();
      } else if (trace.t1 === undefined) {
        trace.t1 = t1;
      } else {
        return;
      }
      const marks = {};
      if (trace.t0 !== undefined) marks.T0 = trace.t0;
      marks.T1 = trace.t1;
      queueOrSend({ phase: 'submit', traceId: trace.traceId, marks });
    }

    function markT9() {
      if (trace === null || trace.t9 !== undefined) return;
      trace.t9 = now();
      const raf = typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame.bind(window)
        : (fn) => setTimeout(fn, 16);
      // Double rAF waits for the frame that committed the visible text to paint.
      raf(() => {
        raf(() => {
          if (trace === null || trace.t10 !== undefined) return;
          trace.t10 = now();
          if (trace.t9 !== undefined) trace.renderMs = Math.max(0, trace.t10 - trace.t9);
          sendFinal();
        });
      });
    }

    function markT11() {
      if (trace === null || trace.t9 === undefined || trace.t11 !== undefined) return;
      trace.t11 = now();
      sendFinal();
    }

    function checkAssistantVisible() {
      if (trace === null || trace.t9 !== undefined) return;
      let found = false;
      try {
        for (const node of document.querySelectorAll(ASSISTANT_SELECTOR)) {
          const length = visibleTextLength(node);
          if (length === 0) continue;
          const before = baseline.has(node) ? baseline.get(node) : 0;
          if (!baseline.has(node) || length > before) {
            found = true;
            break;
          }
        }
      } catch {
        /* ignore */
      }
      if (found) markT9();
    }

    function checkRunningState() {
      if (trace === null) return;
      let running = false;
      try {
        running = document.querySelector(RUNNING_SELECTOR) !== null;
      } catch {
        running = false;
      }
      if (running) {
        trace.sawRunning = true;
        return;
      }
      if (trace.sawRunning && trace.t9 !== undefined) markT11();
    }

    function installObserver() {
      try {
        observer = new MutationObserver(() => {
          try {
            checkAssistantVisible();
            checkRunningState();
          } catch {
            /* ignore */
          }
        });
        observer.observe(document.body, {
          subtree: true,
          childList: true,
          characterData: true,
          attributes: true,
          attributeFilter: ['data-chat-running'],
        });
      } catch {
        observer = null;
      }
    }

    function isSendButton(target) {
      if (target === null || target === undefined || typeof target.closest !== 'function') return false;
      const button = target.closest('button');
      if (button === null) return false;
      try {
        const label = [
          button.getAttribute('aria-label'),
          button.getAttribute('title'),
          button.getAttribute('data-action'),
          button.getAttribute('data-testid'),
          button.textContent,
        ].filter((part) => typeof part === 'string').join(' ');
        if (STOP_PATTERN.test(label)) return false;
        return SEND_PATTERN.test(label);
      } catch {
        return false;
      }
    }

    function isEditableTarget(target) {
      if (target === null || target === undefined) return false;
      const tag = String(target.tagName || '').toLowerCase();
      if (tag === 'textarea') return true;
      if (tag === 'input') {
        const type = String(target.getAttribute?.('type') || 'text').toLowerCase();
        return type === 'text' || type === 'search' || type === 'url';
      }
      return target.isContentEditable === true;
    }

    function extractSessionIdFromBody(body) {
      if (typeof body !== 'string' || body.length > 200000) return null;
      try {
        const parsed = JSON.parse(body);
        const args = parsed && typeof parsed === 'object' && parsed.args && typeof parsed.args === 'object' ? parsed.args : parsed;
        const candidate = args?.sessionId ?? args?.session?.sessionId ?? args?.address?.sessionId;
        return typeof candidate === 'string' && candidate.length > 0 && candidate.length <= 160 ? candidate : null;
      } catch {
        return null;
      }
    }

    function installListeners() {
      const onClick = (event) => {
        try {
          if (isSendButton(event.target)) startTrace(now());
        } catch {
          /* ignore */
        }
      };
      const onKeyDown = (event) => {
        try {
          if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
          if (!isEditableTarget(event.target)) return;
          if (event.ctrlKey || event.metaKey || event.altKey) return;
          startTrace(now());
        } catch {
          /* ignore */
        }
      };
      document.addEventListener('click', onClick, true);
      document.addEventListener('keydown', onKeyDown, true);
      return () => {
        document.removeEventListener('click', onClick, true);
        document.removeEventListener('keydown', onKeyDown, true);
      };
    }

    function isPromptRequest(input, init) {
      try {
        const url = typeof input === 'string'
          ? new URL(input, window.location.href)
          : input instanceof URL
            ? input
            : new URL(input?.url ?? '', window.location.href);
        const method = String(init?.method ?? (input && typeof input === 'object' ? input.method : 'GET')).toUpperCase();
        return method === 'POST' && /\/api\/session\/prompt(?:\?|$)/.test(url.pathname + url.search);
      } catch {
        return false;
      }
    }

    function installFetchHook() {
      if (typeof window.fetch !== 'function') return () => {};
      const original = window.fetch.bind(window);
      nativeFetch = original;
      const wrapped = function (input, init) {
        try {
          if (!isPromptRequest(input, init)) return original(input, init);
          markT1();
          if (trace !== null && currentSessionId === null && typeof init?.body === 'string') {
            const candidate = extractSessionIdFromBody(init.body);
            if (candidate !== null) {
              currentSessionId = candidate;
              flushQueuedMarks();
            }
          }
        } catch {
          /* never break the request */
        }
        return original(input, init);
      };
      window.fetch = wrapped;
      return () => {
        if (window.fetch === wrapped) window.fetch = original;
      };
    }

    /**
     * Register a null-rendering slot entry solely to learn the active session id.
     * It adds no DOM and mirrors the pattern used by other chat-adjacent
     * plugins.
     */
    function registerContextSlot(ctx) {
      ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
        name: 'conversation.chat.turnTail',
        id: 't085-perf-trace-context',
        order: 95,
        inject: (sessionId) => {
          if (typeof sessionId === 'string' && sessionId !== '') {
            currentSessionId = sessionId;
            flushQueuedMarks();
          }
          return {};
        },
      }, () => null));
    }

    function apply(ctx) {
      installObserver();
      const removeListeners = installListeners();
      const restoreFetch = installFetchHook();
      registerContextSlot(ctx);
      // Read-only debug handle: timestamps only, never message content.
      try {
        window.__t085Trace = {
          snapshot() {
            if (trace === null) return null;
            return {
              traceId: trace.traceId,
              t0: trace.t0 ?? null,
              t1: trace.t1 ?? null,
              t9: trace.t9 ?? null,
              t10: trace.t10 ?? null,
              t11: trace.t11 ?? null,
            };
          },
        };
      } catch {
        /* ignore */
      }
      ctx.effect(() => () => {
        try { observer?.disconnect(); } catch { /* ignore */ }
        observer = null;
        try { removeListeners(); } catch { /* ignore */ }
        try { restoreFetch(); } catch { /* ignore */ }
        trace = null;
        queuedMarks = [];
      }, 't085-perf-trace: cleanup');
    }

    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  },
});

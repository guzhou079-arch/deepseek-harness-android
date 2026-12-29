// 函数体会被注入种子模块。正文只在输入模块内流转，授权永不写入存储。
export function createHandoff(link, win) {
  const key = 'dsh.h12.draft';
  const listeners = new Set();
  let text = '', state = 'draft', intent, binding;
  const set = next => {
    if (state === next) return;
    state = next;
    for (const fn of listeners) fn();
  };
  const clearBackup = () => { try { win.sessionStorage.removeItem(key); } catch {} };
  try {
    const saved = JSON.parse(win.sessionStorage.getItem(key));
    if (typeof saved?.text === 'string' && saved.target === link.initialSession) text = saved.text;
  } catch {}
  const cancel = () => {
    if (!intent) return;
    intent = undefined;
    set('draft');
  };
  const revoke = event => {
    if ((event.type === 'pointerdown' || event.type === 'keydown') && event.target?.closest?.('[data-h12-queue]')) return;
    cancel();
  };
  for (const type of ['beforeinput','compositionstart','pointerdown','keydown','pagehide','popstate','hashchange']) {
    win.addEventListener(type, revoke, true);
  }
  win.document.addEventListener('visibilitychange', () => { if (win.document.hidden) cancel(); });
  win.addEventListener('pagehide', () => {
    if (!text) return;
    try { win.sessionStorage.setItem(key, JSON.stringify({target:link.initialSession,text})); } catch {}
  });
  link.subscribe(() => {
    if (!['starting','syncing','online'].includes(link.snapshot())) cancel();
  });
  const plain = value => !!value.trim() && !value.trimStart().startsWith('/');
  const canArm = () => !binding && plain(text) && !win.document.hidden && !!link.initialSession &&
    ['starting','syncing'].includes(link.snapshot()) && link.selectedSession() === link.initialSession;
  return {
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    snapshot: () => state,
    get text() { return text; },
    update(value) {
      if (value === text) return;
      cancel();
      text = value;
      clearBackup();
    },
    canArm, cancel,
    arm(value, composing) {
      if (intent || composing || value !== text || !canArm()) return;
      intent = {text, target:link.initialSession};
      set('queued');
    },
    // 首次打开后固定归属；不能把未恢复的旧对话当作新对话。
    attach(id, keyboard, append = false) {
      if (!text || (binding && !append)) return false;
      if (!link.accepts(id) || link.selectedSession() !== id || (binding && binding !== id)) {
        cancel(); set('conflict'); return false;
      }
      binding = id;
      const result = keyboard.requestDraftInitialization({prompt:text, whenDraftExists:append?'append':'keep'});
      const applied = append ? keyboard.snapshot.draft.endsWith(text) : keyboard.snapshot.draft === text;
      if (result !== 'applied' || !applied) {
        cancel(); set('conflict'); return false;
      }
      if (intent) intent.keyboard = keyboard;
      text = '';
      clearBackup();
      link.transferred();
      set(intent ? 'armed' : 'done');
      return true;
    },
    finish(id, keyboard, allowed, submit) {
      if (state !== 'armed' || !intent) return;
      const job = intent;
      intent = undefined;
      set('done');
      if (!allowed || !link.info.fullReady || link.snapshot() !== 'online' || win.document.hidden ||
          !binding || binding !== id || job.target !== id || link.selectedSession() !== id ||
          job.keyboard !== keyboard || keyboard.editor?.isComposing() || keyboard.snapshot.phase !== 'plain' ||
          keyboard.snapshot.draft !== job.text || keyboard.snapshot.attachmentIds.length || keyboard.snapshot.queue.length) return;
      submit();
    }
  };
}

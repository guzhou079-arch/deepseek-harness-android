#!/usr/bin/env node
/**
 * console-plugin-render-test.mjs —— 在 node 里把 dsh-android-console 的客户端半边**真跑一遍**。
 *
 * 为什么要有它：这一页只在 App 的 WebView 里渲染，装机前没法肉眼验。而"能不能渲染"
 * 恰恰是最容易出错的地方（拼错变量、拿不到组件、hooks 顺序错…）——这些都会在
 * 真机上表现为**整页空白或崩掉设置弹窗**。
 *
 * 做法：用一个最小 React 桩（useState/useEffect/useCallback/useRef/Component + jsx 运行时）
 * 把 client.js 加载起来，注册到假 slots，然后**逐页渲染**：
 *   主页 → 授予权限 → 插件 → 自建环境 → 日志，并模拟点击（含二次确认条）、
 *   以及"没有 dshshell 桥"时的降级文案。
 * 任何引用错误 / 拼写错误 / hooks 用错都会在这里抛出来。
 *
 * 用法：node scripts/console-plugin-render-test.mjs [client.js 路径]
 * 退出码 0 = 全部渲染通过。
 */
import fs from 'node:fs';
import path from 'node:path';

const SRC = process.argv[2]
  || path.join(process.env.DSH_PROJECT || '/sdcard/DeepSeekHarness/projects/dsh-android',
    'plugins/dsh-android-console/lib/client.js');

const code = fs.readFileSync(SRC, 'utf8');

// ------------------------------------------------------------------ 最小 React
let hooks = [];
let cursor = 0;
let pending = false;
let inRender = false;

const React = {
  useState(init) {
    // ⚠ 必须把当前实例的 hooks 数组**闭包捕获**：setter 会在渲染之外被调用，
    //   那时模块级 hooks 已经被还原成外层的了（第一版就栽在这，子页全点不动）。
    const arr = hooks;
    const i = cursor++;
    if (!(i in arr)) arr[i] = typeof init === 'function' ? init() : init;
    return [arr[i], (v) => { arr[i] = typeof v === 'function' ? v(arr[i]) : v; pending = true; }];
  },
  useEffect() { cursor++; },
  useCallback(fn) { cursor++; return fn; },
  useRef(v) { cursor++; return { current: v === undefined ? null : v }; },
  Component: class Component {
    constructor(props) { this.props = props || {}; this.state = {}; }
    setState(next) { Object.assign(this.state, typeof next === 'function' ? next(this.state) : next); pending = true; }
  },
};

const Fragment = Symbol('Fragment');
const jsx = (type, props, key) => ({ __el: true, type, props: props || {}, key });
const jsxs = jsx;
const jsxRuntime = { jsx, jsxs, Fragment };

// ------------------------------------------------- 最小 primitives（真组件在浏览器里）
function passthrough(name) {
  const Fn = (props) => jsx(name, props || {});
  Fn.displayName = name;
  return Fn;
}
const primitives = {
  Button: passthrough('Button'),
  Switch: passthrough('Switch'),
  SegmentedControl: passthrough('SegmentedControl'),
  Modal: passthrough('Modal'),          // 真件会 portal 到 body —— 这里的重点就是"用没用它"
  Toast: passthrough('Toast'),
  IconChevronLeftOutlineRegular: passthrough('IconChevronLeft'),
  IconChevronRightOutlineRegular: passthrough('IconChevronRight'),
  // 与真件逐字一致的实现（primitives/lib/index.js 的 fileSizeText）
  fileSizeText(bytes) {
    if (bytes < 1024) return bytes + 'B';
    const kb = bytes / 1024;
    if (kb < 1024) return (kb < 10 ? kb.toFixed(1) : Math.round(kb)) + 'KB';
    const mb = kb / 1024;
    if (mb < 1024) return (mb < 10 ? mb.toFixed(1) : Math.round(mb)) + 'MB';
    const gb = mb / 1024;
    return (gb < 10 ? gb.toFixed(1) : Math.round(gb)) + 'GB';
  },
};

// --------------------------------------------------------------- 假 window/壳
const acts = [];
const sampleState = {
  version: '1.31 · 内核 0.2.0-rc.2',
  extract: { ready: true, busy: false, state: '已解压', meta: '运行环境与内核树已就绪' },
  engine: { running: true, booting: false, busy: false, state: '引擎运行中', meta: '端口 3080 · 已运行 3 分 · 通知 3081' },
  rescue: { safeMode: false, fails: 0, warn: false, desc: '引擎起不来时……' },
  theme: { mode: 0, label: '跟随系统' },
  perm: {
    summary: '已授权 3 / 8',
    rows: [
      { id: 'storage', title: '所有文件访问', desc: '读写 /sdcard', ok: true, disabled: false, state: '已授权' },
      { id: 'root', title: 'root（超级用户）', desc: '替代 Shizuku', ok: false, disabled: true, state: '本机无 root' },
      { id: 'a11y', title: '无障碍服务', desc: '读屏 / 点屏', ok: false, disabled: false, state: '未授权' },
    ],
  },
  workspace: { path: '', unset: true },
  plugins: {
    summary: '已启用 6 / 10',
    rows: [
      { id: 'tool-vscreen', title: 'dsh-tool-vscreen', desc: '虚拟屏', on: true },
      { id: 'pwsh-sandbox', title: 'dsh-pwsh-sandbox', desc: '无 pwsh', on: false },
    ],
  },
  buildEnv: {
    installed: false, summary: '未安装', statusText: '未安装 —— 装上之后……', installing: false,
    stage: '', resolving: false, err: '', sources: [{ index: 0, label: 'GitHub' }, { index: 1, label: 'Gitee' }],
  },
  log: { summary: 'dsh-web.log · 120 KB · 10-07 01:31', path: '/data/user/0/com.deepseek.harness/files/dsh-web.log' },
  life: {
    daemonRunning: true,
    todayExpense: 61.0,
    todayIncome: 0.0,
    monthExpense: 641.47,
    monthIncome: 1698.45,
    monthTxCount: 73,
    summary: '🟢 守护中 · 今日支出 ¥61.00 · 📦 待取快递 1 件',
    packages: [{ id: 1, pickup_code: '88-3-4012', station: '5栋大堂丰巢柜', carrier: '顺丰', created_at: Date.now() }],
    codes: [{ id: 1, code: '719305', source: '中国移动', created_at: Date.now() }],
    transactions: [{ id: 1, type: 'expense', amount: 28.5, merchant: '美团外卖', category: '餐饮', account: '微信支付', created_at: Date.now() }],
    tasks: [{ id: 'morning_brief', name: '晨间早报', cron_expr: 'daily:08:30', enabled: true, next_run_at: Date.now() + 3600000 }],
    balances: [
      { account: '农业银行(0770)', amount: 1069.97, merchant: '川链动万商科技', at: Date.now() },
      { account: '招商银行(1234)', amount: 8888.88, merchant: '瑞幸', at: Date.now() - 60000 },
    ],
    latestBalance: { account: '农业银行(0770)', amount: 1069.97, at: Date.now() },
  },
};

let bridgeOn = true;
const win = {
  __ModuleLoader__: { load: (reg) => { win.__reg = reg; } },
  dshshell: {
    ctlState: () => JSON.stringify(sampleState),
    ctlAct: (id, arg) => { acts.push([id, arg]); return '{"ok":true}'; },
  },
  addEventListener() {}, removeEventListener() {},
  get dshshell2() { return undefined; },
};
const doc = {
  querySelector: () => null,
  createElement: () => ({ dataset: {}, style: {}, textContent: '', appendChild() {} }),
  head: { appendChild() {} },
};

globalThis.window = win;
globalThis.document = doc;

// ------------------------------------------------------------------ 加载插件
const requireStub = (spec) => {
  if (spec === 'react') return React;
  if (spec === 'react/jsx-runtime') return jsxRuntime;
  if (spec === '@deepseek-ai/dsh-client-ui-primitives') return primitives;
  throw new Error('未预期的 require: ' + spec);
};

// eslint-disable-next-line no-new-func
new Function('window', 'document', 'require', code)(win, doc, requireStub);

if (!win.__reg) throw new Error('client.js 没有调用 window.__ModuleLoader__.load');
const mod = win.__reg.factory(requireStub);
if (typeof mod.apply !== 'function') throw new Error('插件没有导出 apply');

// settings.section 有多个注册者（控制台 / 文档预览 / 桌宠），只按 name 取会留下最后一个 ——
// 拿到的是桌宠页，于是所有控制台断言都在桌宠页上找东西。按 id 取，并按 id 留档。
let Section = null;
const Sections = {};
let Overlay = null;
let ComposerDock = null;
const ctx = {
  inject: (_dependencies, fn) => fn(ctx),
  // 客户端半边在 apply() 里 T = ctx.locale.bind(NS) —— 缺了 locale，apply 当场抛错，
  // 后面的断言一条都跑不到。旧副本不碰 locale，给了它也无害。
  locale: {
    register: () => {},
    bind: () => (key) => key,
  },
  // 词表和 effect 一样是副作用登记：真框架里它们被 ctx 接管，桩里跑一遍就够了。
  effect: (fn) => { fn(); return () => {}; },
  slots: {
    inject: (name, fn) => { fn(); },
    register: (options, component) => {
      if (options.name === 'settings.section') {
        Sections[options.id] = component;
        if (options.id === 'android-console') Section = component;
      }
      if (options.name === 'shell.overlay') Overlay = component;
      if (options.name === 'conversation.composer.dock') ComposerDock = component;
      return () => {};
    },
  },
};
mod.apply(ctx);
if (Section === null) throw new Error('没有注册任何 settings.section');
if (Overlay === null) throw new Error('没有注册 shell.overlay（分享到货提示就看不到）');
if (ComposerDock === null) throw new Error('没有注册 conversation.composer.dock（分享卡片就没了）');

// ------------------------------------------------------------------ 渲染驱动
// 组件实例按**位置路径**记忆（这样 setState 之后重渲染能取回同一份 hooks）。
const instances = new Map();

function isClass(type) {
  return typeof type === 'function' && type.prototype && typeof type.prototype.render === 'function';
}

function expand(node, path) {
  if (node === null || node === undefined || node === false || node === true) return null;
  if (typeof node === 'string' || typeof node === 'number') return node;
  if (Array.isArray(node)) return node.map((n, i) => expand(n, path + '.' + i));
  if (!node.__el) return node;
  const key = path + '>' + String((node.type && node.type.name) || node.type);
  if (typeof node.type === 'function') {
    const inst = instances.get(key) || { hooks: [] };
    instances.set(key, inst);
    const savedHooks = hooks;
    const savedCursor = cursor;
    hooks = inst.hooks;
    cursor = 0;
    let out;
    try {
      if (isClass(node.type)) {
        const c = new node.type(node.props);
        c.state = c.state || {};
        out = c.render();
      } else {
        out = node.type(node.props);
      }
    } finally {
      hooks = savedHooks;
      cursor = savedCursor;
    }
    return expand(out, key);
  }
  const props = Object.assign({}, node.props, { children: expand(node.props && node.props.children, key) });
  if (node.props && node.props.footer) props.footer = expand(node.props.footer, key + '.footer');
  return { __el: true, type: node.type, props: props, key: node.key };
}

/** 渲染到状态稳定（最多 N 轮，防死循环）。默认渲染设置页；传 Component 可渲染别的槽位组件。 */
function settle(props, Component) {
  const Root = Component || Section;
  let tree = null;
  for (let i = 0; i < 12; i++) {
    pending = false;
    const el = (() => { cursor = 0; inRender = true; try { return Root(props || { close() {} }); } finally { inRender = false; } })();
    tree = expand(el, 'root.' + (Component ? String(Component.name) : 'Section'));
    if (!pending) return tree;
  }
  throw new Error('渲染没有稳定下来（可能 setState 死循环）');
}

function walk(node, fn) {
  if (node === null || node === undefined || node === false) return;
  if (Array.isArray(node)) { for (const n of node) walk(n, fn); return; }
  if (typeof node !== 'object') return;
  if (node.__el) {
    fn(node);
    walk(node.props && node.props.children, fn);
    walk(node.props && node.props.footer, fn);
    walk(node.props && node.props.text, fn);
    walk(node.props && node.props.description, fn);
    // Toast 的动作是 [{prefix, label, onClick}]，真件把它们渲染成可点文字；
    // 这里包成元素递出去，好让 texts()/findByText()/点击断言都看得见。
    const actions = node.props && node.props.actions;
    if (Array.isArray(actions)) {
      for (const action of actions) fn({ __el: true, type: 'ToastAction', props: Object.assign({}, action, { children: action && action.label }) });
    }
  }
}

/** 收集树里所有可见文本（用于断言文案在页面上）。 */
// children 经常是数组（比如「一个圆点 + 一句话」），早先只收 props.children 是字符串的节点，
// 于是 hero 标题这种数组写法永远读不到、断言只能绕过它。这里按 DOM 的语义深度遍历，
// 字符串落到哪儿都算可见文本。
function texts(tree) {
  const out = [];
  (function visit(node) {
    if (typeof node === 'string') { out.push(node); return; }
    if (node === null || node === undefined || node === false || node === true) return;
    if (Array.isArray(node)) { for (const n of node) visit(n); return; }
    if (typeof node !== 'object') return;
    if (node.__el) {
      const p = node.props || {};
      visit(p.children);
      visit(p.footer);
      visit(p.text);
      visit(p.description);
      if (Array.isArray(p.actions)) for (const a of p.actions) visit(a && a.label);
    }
  })(tree);
  return out.join(' | ');
}

/** 全树里有几个某种 type 的元素（用来断言"用的是 Modal 弹层"）。 */
function countType(tree, type) {
  let n = 0;
  walk(tree, (el) => { if (el.type === type) n++; });
  return n;
}

function findByText(tree, text) {
  let hit = null;
  walk(tree, (el) => {
    if (hit) return;
    const c = el.props && el.props.children;
    if (typeof c === 'string' && c.indexOf(text) >= 0) hit = el;
  });
  return hit;
}

/** 点一个"标题行"（Row 的 onClick 挂在最外层 div 上）。 */
function clickByText(tree, text) {
  // 前序遍历时外层容器先被访问，而它的子树里也含这段文字 —— 取「第一个命中」会点到
  // 页面外框（它的 onClick 是关闭/返回），于是本该进二级页的点击把页面退回主页。
  // 两轮：先认文字直接挂在自己身上的（最精确），再退回扫一层子元素；两轮都取最深的那
  // 个命中，最深通常就是真正承载文字的那一行或那个按钮。
  const direct = [];
  const nested = [];
  walk(tree, (el) => {
    if (!el.props || typeof el.props.onClick !== 'function') return;
    if (typeof el.props.children === 'string' && el.props.children.indexOf(text) >= 0) {
      direct.push(el);
      return;
    }
    if (typeof el.props.footer !== 'undefined' && texts(el.props.footer).indexOf(text) >= 0) {
      direct.push(el);
      return;
    }
    let has = false;
    walk(el.props.children, (inner) => {
      if (typeof (inner.props && inner.props.children) === 'string'
        && inner.props.children.indexOf(text) >= 0) has = true;
    });
    if (has) nested.push(el);
  });
  const target = direct.length ? direct[direct.length - 1]
    : (nested.length ? nested[nested.length - 1] : null);
  if (!target) throw new Error('点不到：' + text);
  target.props.onClick({ stopPropagation() {} });
}


/** 回到干净的主页（每个子页用例互不干扰，别让上一个用例的 page 状态留下来）。 */
function freshMain() {
  instances.clear();
  return settle({ close() {} });
}

/**
 * 直接渲染一个独立注册的设置分区。
 * 引擎不再把所有页塞进一个主页，而是按 settings.section 拆成若干平级分区 ——
 * 这些页在主页上没有入口行可点，只能从注册表里按 id 拿。拿不到说明拆分表漏了这个 id。
 */
function section(id) {
  const C = Sections[id];
  if (!C) throw new Error('没有注册分区：' + id + '（已注册：' + Object.keys(Sections).join(', ') + '）');
  instances.clear();
  return settle({ close() {} }, C);
}

// 当前 IA：控制台只注册一个入口（android-console），主页是一张 Bento 概览，
// 各子页靠点格子/目录行里的 setPage 进去，不再是十几个平级 settings.section。
// 所以「进某一页」= 从主页点文字，而不是按 id 去注册表里拿。
// 早先还留着 hasSplit 双路断言，那套平级分区的写法已经删干净了，双路只会让断言永远走旧分支。
function openPage(rowText) {
  clickByText(freshMain(), rowText);
  return settle({ close() {} });
}

/** 在同一页上重渲染（确认弹层这类）：instances 按位置记忆 hooks，page 状态留着。 */
function rerenderPage() {
  return settle({ close() {} });
}

/** 回主页：清实例重建（page 是 useState 惰性值，不清就还停在上一个子页）。 */
function leavePage() {
  instances.clear();
}

const checks = [];
function ok(name) { checks.push([true, name]); console.log('  ✅ ' + name); }
function bad(name, err) { checks.push([false, name]); console.log('  ❌ ' + name + ' → ' + (err && err.message ? err.message : err)); }

function step(name, fn) {
  try { fn(); ok(name); } catch (e) { bad(name, e); }
}

console.log('== 渲染测试：' + SRC + ' ==');

let main;
step('主页渲染（引擎运行中）：引擎卡 + 四格 + 两组目录', () => {
  main = settle({ close() {} });
  const t = texts(main);
  // 一页式 IA：13 个旧入口并成「一张引擎卡 + 2×2 摘要格 + 两组目录行 + 单行关于」。
  // 断言的是每一格/每一行的标题都在，漏掉任何一格都算结构退化。
  const want = ['本地内核运行中', '模型分工', '插件与技能', '本地知识库', '语音与桌宠',
    '权限与数据', '系统权限', '局域网访问', '生活与账本',
    '维护与关于', '备份与迁移', '运行日志', '安全模式', '自建环境', '介绍与说明'];
  for (const w of want) {
    if (t.indexOf(w) < 0) throw new Error('主页缺文案：' + w);
  }
  // 旧版主页那几条（品牌行、「已解压」、导出数据之类）已经并进引擎卡与子页，别偷偷回来。
  for (const gone of ['DEEPSEEK HARNESS', '导出全部数据', '回到界面', '界面主题']) {
    if (t.indexOf(gone) >= 0) throw new Error('主页不该再有：' + gone);
  }
});

step('模型分工分区：角色名单与目标模型', () => {
  // 角色名单以 client.js 的 MODEL_ROLES 为准（用户可在设置里改，默认仍是这 7 个）。
  // 这里断言完整清单而不是「包含『模型』」，否则角色改名/漏渲染都测不出来。
  // 不断言「已暂停」：角色的暂停状态来自引擎侧 model-roles.json（/android-console-roles），
  // 这套桩没有那个 endpoint，而且 useEffect 是空实现（远端角色回来也没有第二次渲染窗口）——
  // 留着它就是一条永远不会成立的断言。改成断言这页结构性、与数据无关的那几块。
  const text = texts(openPage('模型分工'));
  for (const want of ['当前使用', '按任务选择',
    '前端 UI 与审美', '后端与复杂编码', '需求分析与拆解', '中文长文与翻译',
    '测试与第二遍查错', '日常工作', '轻量与重复任务',
    '应用配置', '目标模型']) {
    if (!text.includes(want)) throw new Error('模型页缺文案：' + want);
  }
});

step('引擎运行中不再有「回到界面」（多此一举的那个按钮）', () => {
  const t = texts(main);
  if (t.indexOf('回到界面') >= 0) throw new Error('「回到界面」还在');
  if (t.indexOf('重启') < 0) throw new Error('运行态的重启按钮丢了');
});

step('界面主题已从控制台挪走（别偷偷回来）', () => {
  const t = texts(main);
  if (t.indexOf('界面主题') >= 0) throw new Error('「界面主题」又出现在主页上了');
  let seg = null;
  walk(main, (el) => { if (el.type === 'SegmentedControl') seg = el; });
  if (seg) throw new Error('主页不该再有主题分段控件');
});

step('权限页：所有文件访问 / root / 工作区', () => {
  const tree = openPage('系统权限');
  const t = texts(tree);
  for (const want of ['所有文件访问', 'root（超级用户）', '本机无 root', 'AI 工作区', '去授权']) {
    if (t.indexOf(want) < 0) throw new Error('权限页缺：' + want);
  }
  clickByText(tree, '去授权');
  if (acts[acts.length - 1][0] !== 'perm.action') throw new Error('去授权没有发 perm.action');
  leavePage();
});

step('子页：插件（开关 + 重启生效）', () => {
  const tree = openPage('插件与技能');
  const t = texts(tree);
  for (const want of ['dsh-tool-vscreen', 'dsh-pwsh-sandbox', '重启引擎生效']) {
    if (t.indexOf(want) < 0) throw new Error('插件页缺：' + want);
  }
  let sw = null;
  walk(tree, (el) => { if (el.type === 'Switch' && el.props.checked === true) sw = el; });
  if (!sw) throw new Error('没找到处于打开状态的 Switch');
  sw.props.onChange(false);
  if (acts[acts.length - 1][0] !== 'plugin.toggle') throw new Error('开关没有发 plugin.toggle');
  instances.clear();
});

step('子页：自建环境（给 AI 用的工具，说清装完能干什么；两个仓库对等）', () => {
  const tree = openPage('自建环境');
  const t = texts(tree);
  if (t.indexOf('GitHub') < 0 || t.indexOf('Gitee') < 0) throw new Error('自建环境页缺来源按钮');
  // 这页的读者是刚装完 App 的人，头一句必须先回答「装完能让我干什么」——
  // 早先那句写的是「你可以自己编译打包」，把给 AI 用的工具说成了要人敲命令。
  if (t.indexOf('你不用自己敲命令') < 0) throw new Error('自建环境页没先说明「工具是给 AI 用的」');
  // 「装的是什么」和「会碰到什么」两组得有；尤其签名钥匙那条，写错一句就是别人的数据没了。
  for (const want of ['装上的是什么', '出包时会碰到的三件事', '不是同一把钥匙', '版本号得显式写']) {
    if (t.indexOf(want) < 0) throw new Error('自建环境页缺：' + want);
  }
  // 分卷落点曾经写成「App 私有目录」，与 BuildEnvInstaller.STORE 相反（那是在 sdcard 上）。
  // 这里不写绝对路径：那条字面量会被「随包路径」硬门禁判死 —— 沙盒/别的手机上没有 /sdcard。
  if (t.indexOf('DeepSeekHarness/buildenv') < 0) throw new Error('自建环境页把分卷落点写错了');
  if (t.indexOf('App 私有目录下的 buildenv') >= 0) throw new Error('自建环境页又把分卷落点写成私有了');
  const variants = [];
  walk(tree, (el) => { if (el.type === 'Button' && typeof el.props.children === 'string') variants.push(el.props.variant); });
  if (variants.indexOf('primary') >= 0) throw new Error('自建环境页还有 primary 实心按钮');
  clickByText(tree, '从 GitHub 下载安装');
  const withConfirm = rerenderPage();
  if (texts(withConfirm).indexOf('确定') < 0) throw new Error('没有出现二次确认');
  if (countType(withConfirm, 'Modal') !== 1) throw new Error('确认不是 Modal 弹层 —— 又写回页面末尾的内联条了（用户报过这个）');
  clickByText(withConfirm, '取消');
  instances.clear();
});

step('子页：日志', () => {
  const tree = openPage('运行日志');
  const t = texts(tree);
  for (const want of ['查看日志', '分享', '清空日志']) {
    if (t.indexOf(want) < 0) throw new Error('日志页缺：' + want);
  }
  clickByText(tree, '清空日志');
  const c = rerenderPage();
  if (texts(c).indexOf('确定') < 0) throw new Error('清空日志没有二次确认');
  instances.clear();
});

step('子页：安全模式（一句话说清它做了什么，再给开关）', () => {
  const tree = openPage('安全模式');
  const t = texts(tree);
  for (const want of ['安全模式', '安全模式启动', '用户层旁置']) {
    if (t.indexOf(want) < 0) throw new Error('安全模式页缺：' + want);
  }
  clickByText(tree, '安全模式启动');
  const c = rerenderPage();
  if (texts(c).indexOf('确定') < 0) throw new Error('进安全模式没有二次确认');
  clickByText(c, '确定');
  if (acts[acts.length - 1][0] !== 'rescue.toggle') throw new Error('没有发 rescue.toggle，实际 ' + JSON.stringify(acts[acts.length - 1]));
  instances.clear();
});

step('子页：备份与迁移（一键备份 / 一键还原在前，只留旧备份导入）', () => {
  // 备份、时光机、导入合并成一件事：上面两个按钮打包全部资产，旧 zip 只剩「导入」一个入口。
  // 旧格式导出已经没有意义（新备份连记忆一起打），再留着等于让用户以为自己还得选格式。
  const tree = openPage('备份与迁移');
  const t = texts(tree);
  for (const want of ['备份与迁移', '备份与还原', '一键备份全部', '立即备份', '一键还原',
    '导入旧备份', '从备份导入还原']) {
    if (t.indexOf(want) < 0) throw new Error('备份页缺文案：' + want);
  }
  // 旧格式导出入口不该再回来
  for (const gone of ['导出全部数据', '旧版数据包']) {
    if (t.indexOf(gone) >= 0) throw new Error('备份页不该再有：' + gone);
  }
  if (!(t.indexOf('一键备份全部') < t.indexOf('导入旧备份'))) {
    throw new Error('备份页顺序不对：「一键备份全部」应排在「导入旧备份」之前');
  }
  clickByText(tree, '立即备份');
  if (acts[acts.length - 1][0] !== 'snapshot') throw new Error('「立即备份」没有发 snapshot 动作');
  instances.clear();
  freshMain();
});

step('生活页：包裹 / 记账 / 验证码 / 定时任务', () => {
  const tree = openPage('生活与账本');
  const t = texts(tree);
  for (const want of ['智能生活助理', '待取快递包裹', '88-3-4012', '今日记账与消费流水', '美团外卖', '最近验证码', '719305']) {
    if (t.indexOf(want) < 0) throw new Error('生活助理页缺文案：' + want);
  }
  if (!t.includes('定时自动化任务') && !t.includes('定时任务')) throw new Error('生活助理页缺定时任务');
  // 记账卡要显示余额（从动账通知正文里读出来的账户余额）
  for (const want of ['账户余额：', '农业银行(0770) ¥1069.97', '招商银行(1234) ¥8888.88']) {
    if (t.indexOf(want) < 0) throw new Error('记账卡缺余额：' + want);
  }
  // 记账卡还要显示月净额（= 本月收入 − 本月支出，跟着 /life/api/status 的 month* 字段走）。
  // 桩数据 monthIncome=1698.45、monthExpense=641.47，所以 1698.45 − 641.47 = 1056.98 > 0，
  // 标签取的是「本月净收入」；负数时 client.js 会改成「本月净支出」并给绝对值。
  // 注意：文本节点会被 trim，标签后面那个空格不保证留下，所以别在断言里带尾空格。
  for (const want of ['本月净收入', '¥1056.98', '支出 ¥641.47', '收入 ¥1698.45', '73 笔']) {
    if (t.indexOf(want) < 0) throw new Error('记账卡缺月净额：' + want);
  }
  clickByText(tree, '立即执行');
  if (acts[acts.length - 1][0] !== 'life.task.run' || acts[acts.length - 1][1] !== 'morning_brief') {
    throw new Error('点「立即执行」没有发出 life.task.run:morning_brief，实际 ' + JSON.stringify(acts[acts.length - 1]));
  }
  // 删除键：先二次确认，再发 life.task.delete（带 source/id）
  clickByText(tree, '删除');
  // 重渲染必须还渲生活页本身：settle() 不传组件时渲的是主页，确认弹层当然看不见 ——
  // 会误报「没有二次确认」。
  const conf = rerenderPage();
  if (texts(conf).indexOf('确定') < 0) throw new Error('删除定时任务没有二次确认');
  clickByText(conf, '确定');
  const delAct = acts[acts.length - 1];
  if (delAct[0] !== 'life.task.delete') throw new Error('删除没有发出 life.task.delete，实际 ' + delAct[0]);
  let delArg = null;
  try { delArg = JSON.parse(delAct[1]); } catch (e) { throw new Error('删除参数不是 JSON: ' + delAct[1]); }
  if (delArg.id !== 'morning_brief' || delArg.source !== 'life') throw new Error('删除参数不对: ' + delAct[1]);
  clickByText(tree, '已取');
  if (acts[acts.length - 1][0] !== 'life.pkg.pick' || acts[acts.length - 1][1] !== '1') {
    throw new Error('点击已取没有发出 life.pkg.pick:1');
  }
  clickByText(tree, '复制');
  if (acts[acts.length - 1][0] !== 'life.code.copy' || acts[acts.length - 1][1] !== '719305') {
    throw new Error('点击复制没有发出 life.code.copy:719305');
  }
  leavePage();
});

step('语音页：热词唤醒 / TTS 音色 / 试听', () => {
  const tree = openPage('语音与桌宠');
  const t = texts(tree);
  // 音色那块两组副本叫法不同：新版是「官方音色（点击切换）」（只列官方两个 voice_id，
  // 自定义音色交给模型自己定义），旧版是「精选音色预设库」。副本合并前按实际渲染到的那个断言。
  const voiceTitle = t.indexOf('官方音色（点击切换）') >= 0 ? '官方音色（点击切换）' : '精选音色预设库';
  for (const want of ['语音交互与 TTS 调音台', '语音热词唤醒', '自定义唤醒词', 'TTS 播报引擎', voiceTitle, '播报语速', '试听文案与声音测试']) {
    if (t.indexOf(want) < 0) throw new Error('语音调音台页缺文案：' + want);
  }
  clickByText(tree, '提示音');
  if (acts[acts.length - 1][0] !== 'voice.test.tone') {
    throw new Error('点击提示音没有发出 voice.test.tone');
  }
  clickByText(tree, '实时开麦');
  if (acts[acts.length - 1][0] !== 'voice.test.listen') {
    throw new Error('点击实时开麦没有发出 voice.test.listen');
  }
  leavePage();
});

step('知识库页：检索 / 剪藏', () => {
  const t = texts(openPage('本地知识库'));
  for (const want of ['本地知识库与全域检索', '本地全域秒级检索', '随手剪藏', '保存并索引']) {
    if (t.indexOf(want) < 0) throw new Error('本地知识库页缺文案：' + want);
  }
  leavePage();
});

step('局域网页：访问地址 / 剪贴板 / 文件箱', () => {
  const t = texts(openPage('局域网访问'));
  for (const want of ['局域网协同与隔空投送', '局域网访问地址', '跨设备双向剪贴板', '隔空投送文件箱']) {
    if (t.indexOf(want) < 0) throw new Error('局域网协同页缺文案：' + want);
  }
  leavePage();
});

step('主页「关于」进二级页，三份说明都在里面且都有内容', () => {
  const about = texts(openPage('介绍与说明'));
  for (const want of ['关于', '版本与更新', '检查更新', '说明', '介绍', '开源说明', '问题自查',
    '反馈', 'QQ 交流群', '开源主页与 Star 支持']) {
    if (about.indexOf(want) < 0) throw new Error('关于页缺文案：' + want);
  }
  const cases = [
    ['介绍', ['里面有什么', '和电脑版 DSH 的关系', '体积与占用', '数据在哪']],
    ['开源说明', ['本仓库主体', '虚拟屏（vscreen）', '上游与依赖', '看 LICENSE', '看第三方声明']],
    ['问题自查', ['引擎起不来', '装不上', 'root / Shizuku', '想自己出包', '看常见问题', '看自建环境与出包']],
  ];
  for (const [row, wants] of cases) {
    instances.clear();
    const tree = openPage('介绍与说明');
    clickByText(tree, row);
    // 实例按「根路径 + 组件名」记忆；这里必须省略第二个参数，让根路径沿用
    // root.Section —— 传 Section 会把 key 变成 root.ConsoleSectionGuarded，
    // 每次 settle 都重建实例，page 被打回主页，点行进子页的断言就永远看不到子页。
    const t = texts(settle({ close() {} }));
    if (t.indexOf(row) < 0) throw new Error(row + '页没有标题');
    for (const w of wants) {
      if (t.indexOf(w) < 0) { console.log('[DBG] ' + row + ' 子页文本:', JSON.stringify(t)); throw new Error(row + '页缺文案：' + w); }
    }
  }
  instances.clear();
  settle({ close() {} });   // 收尾回主页，别把页状态带给后面的用例
});

step('确认弹层必须 portal（Modal），不能是页面末尾的内联条 —— 用户报过的"点重启没反应"', () => {
  const tree = freshMain();
  clickByText(tree, '重启');
  const withConfirm = settle({ close() {} });
  if (countType(withConfirm, 'Modal') !== 1) throw new Error('没有用 Modal');
  // 页面主体里不许再出现内联确认条那套 class
  let inline = 0;
  walk(withConfirm, (el) => {
    const c = el.props && el.props.className;
    if (typeof c === 'string' && c.indexOf('ctl-confirm') >= 0) inline++;
  });
  if (inline !== 0) throw new Error('还在用页面内联确认条');
  clickByText(withConfirm, '取消');
});

step('动作反馈用 Toast（同样 portal，不随滚动跑掉）', () => {
  const tree = freshMain();
  clickByText(tree, '重启');
  let modal = settle({ close() {} });
  clickByText(modal, '确定');
  const after = settle({ close() {} });
  if (countType(after, 'Toast') < 1) throw new Error('确认之后没有 Toast 反馈');
  const t = texts(after);
  if (t.indexOf('正在重启引擎') < 0) throw new Error('Toast 文案不对：' + t.slice(0, 120));
  if (acts[acts.length - 1][0] !== 'engine.restart') throw new Error('没有发出 engine.restart');
});

step('二次确认：重启要确认，点「确定」真的发动作', () => {
  const tree = freshMain();
  clickByText(tree, '重启');
  const withConfirm = settle({ close() {} });
  if (texts(withConfirm).indexOf('确定') < 0) throw new Error('重启没有弹确认');
  const before = acts.length;
  clickByText(withConfirm, '确定');
  settle({ close() {} });
  if (acts.length !== before + 1 || acts[acts.length - 1][0] !== 'engine.restart') {
    throw new Error('确认后没有发出 engine.restart');
  }
});

step('没有 dshshell 桥时降级为说明文案（不白屏）', () => {
  const saved = win.dshshell;
  win.dshshell = undefined;
  instances.clear();          // 状态是 useState 惰性读的：不清实例就还是旧状态
  try {
    const tree = settle({ close() {} });
    const t = texts(tree);
    if (t.indexOf('控制台只在安卓应用内可用') < 0) throw new Error('没有降级文案');
  } finally {
    win.dshshell = saved;
    instances.clear();
  }
});

step('引擎未启动时的主页（主按钮是「启动」，状态改为引擎未运行）', () => {
  const saved = JSON.stringify(sampleState);
  sampleState.engine = { running: false, booting: false, busy: false, state: '未启动', meta: '点「启动引擎」开始 · 端口 3080' };
  sampleState.extract = { ready: false, busy: false, state: '未解压', meta: '需要解压运行环境与内核' };
  instances.clear();          // 同上：换状态要换实例
  try {
    const tree = settle({ close() {} });
    const t = texts(tree);
    if (t.indexOf('引擎未运行') < 0) throw new Error('没显示「引擎未运行」');
    clickByText(tree, '启动');
    if (acts[acts.length - 1][0] !== 'engine.start') throw new Error('没有发 engine.start');
  } finally {
    const back = JSON.parse(saved);
    sampleState.engine = back.engine;
    sampleState.extract = back.extract;
    instances.clear();
  }
});

// ------------------------------------------------ 分享到货横幅（shell.overlay）
// 背景：分享卡片只挂在聊天输入框里；用户停在设置页/控制台时**看不到任何东西**，
// 两次真实分享就这样烂在 cache 里（2026-10-15）。这里验：帧级浮层真的注册了、
// 有桥有分享时能渲染出横幅、文案里带文件名/大小/落盘目录，且「忽略」会回执删除。
step('分享到货横幅：有分享时挂到帧级浮层并说清落点', () => {
  const shareState = {
    ok: true, count: 2,
    batch: { id: 'old-batch', files: [{ index: 0, name: '旧文件.pdf', bytes: 100 }] },
    latest: {
      id: 'new-batch', createdAt: Date.now(), text: '',
      files: [{ index: 0, name: '评星的项目方案.pptx', bytes: 441946 }],
      errors: [], archive: '/sdcard/DeepSeekHarness/shares/2026-10-15',
    },
  };
  const acked = [];
  win.__DSH_INPUT_TOKEN = 'test-token';
  win.dshinput = {
    shareState: () => JSON.stringify(shareState),
    shareAck: (token, id) => { acked.push([token, id]); return '{"ok":true}'; },
  };
  try {
    // 纯文案函数（与组件走同一份代码）
    const text = mod.shareNoticeText(shareState);
    if (text.indexOf('评星的项目方案.pptx') < 0) throw new Error('文案没带文件名：' + text);
    if (text.indexOf('432KB') < 0) throw new Error('文案没带大小：' + text);   // 441946B → ≥10KB 取整为 432KB（与真件 fileSizeText 一致）
    if (text.indexOf('/sdcard/DeepSeekHarness/shares/2026-10-15') < 0) throw new Error('文案没带落盘目录：' + text);
    if (text.indexOf('另有 1 条待处理') < 0) throw new Error('文案没报还有几条：' + text);
    // 真渲染一次：横幅必须出现，且「忽略」回执删的是**这一条**
    instances.clear();
    const tree = settle({}, Overlay);
    if (countType(tree, 'Toast') !== 1) throw new Error('没有渲染出 Toast 横幅');
    const rendered = texts(tree);
    if (rendered.indexOf('评星的项目方案.pptx') < 0) throw new Error('横幅文案缺文件名');
    const ignore = findByText(tree, '忽略');
    if (!ignore || typeof ignore.props.onClick !== 'function') throw new Error('横幅上没有「忽略」动作');
    ignore.props.onClick({ stopPropagation() {} });
    if (acked.length !== 1 || acked[0][1] !== 'new-batch') throw new Error('「忽略」没有删除最新那条：' + JSON.stringify(acked));
    // 没有桥（桌面浏览器）时必须安静降级，不许抛
    win.__DSH_INPUT_TOKEN = undefined; delete win.dshinput;
    instances.clear();
    if (settle({}, Overlay) !== null) throw new Error('没有桥时应该什么都不渲染');
  } finally {
    delete win.__DSH_INPUT_TOKEN; delete win.dshinput;
    instances.clear();
  }
});

const failed = checks.filter(([good]) => !good).length;
console.log('---');
console.log(failed === 0
  ? '✅ 渲染测试全部通过（' + checks.length + ' 项）'
  : '⛔ 渲染测试失败 ' + failed + ' / ' + checks.length);
process.exit(failed === 0 ? 0 : 1);

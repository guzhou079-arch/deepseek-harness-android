/**
 * dsh-plugin-another-me —— 客户端半边：侧边栏「另一个我」图标 + 对话面板
 *
 * 面板 = iframe 到 /another-me/（引擎自己挂的路由，同源、带认证）。
 * 图标画成两个人形，右边那个半透明 —— 「另一个我」。
 * 不打包、不带 css：改完刷新页面就生效。
 */
window.__ModuleLoader__.load({
  id: 'dsh-plugin-another-me',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });

    const jsx = require('react/jsx-runtime').jsx;
    const react = require('react');

    const PANEL_ID = 'another-me';
    const SRC = '/another-me/';

    function TwinIcon({ size }) {
      const s = size || 16;
      const st = { stroke: 'currentColor', strokeWidth: 1.15, fill: 'none', strokeLinecap: 'round' };
      return jsx('svg', {
        width: s, height: s, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true',
        children: [
          jsx('circle', { key: 'a', cx: 5.2, cy: 4.9, r: 2.0, ...st }),
          jsx('path', { key: 'b', d: 'M2.0 13.5c0-1.9 1.4-3.4 3.2-3.4s3.2 1.5 3.2 3.4', ...st }),
          jsx('g', {
            key: 'c', opacity: 0.45, children: [
              jsx('circle', { cx: 10.8, cy: 4.9, r: 2.0, ...st }),
              jsx('path', { d: 'M7.6 13.5c0-1.9 1.4-3.4 3.2-3.4s3.2 1.5 3.2 3.4', ...st }),
            ],
          }),
        ],
      });
    }

    function TwinPanel() {
      const [state, setState] = react.useState('checking');
      react.useEffect(() => {
        let alive = true;
        fetch(SRC + 'api/status', { cache: 'no-store' })
          .then((r) => { if (alive) setState(r.ok ? 'ok' : 'down'); })
          .catch(() => { if (alive) setState('down'); });
        return () => { alive = false; };
      }, []);

      if (state === 'checking') {
        return jsx('div', { style: { padding: 18, fontSize: 13, opacity: 0.7 }, children: T("正在连接…") });
      }
      if (state === 'down') {
        return jsx('div', {
          style: { padding: 18, fontSize: 13, lineHeight: 1.75 },
          children: [
            jsx('div', { key: 't', style: { fontWeight: 600, marginBottom: 6 }, children: T("面板没挂上") }),
            jsx('div', {
              key: 'd', style: { opacity: 0.75 },
              children: T("插件路由没起来。先重启 App；还不行就删掉 node_modules/dsh-plugin-another-me 和 profiles/web/cordis.patch.yml 里那段 insert，重启即恢复。"),
            }),
          ],
        });
      }
      return jsx('iframe', {
        src: SRC,
        title: T("另一个我"),
        style: { border: 0, width: '100%', height: '100%', display: 'block', background: 'transparent' },
      });
    }

    const NS = "dsh-plugin-another-me";
/** 中文原文即 key：zh 不需要词典（缺词回落成 key 本身），只维护 en。 */
const en = {
 "正在连接…": "Connecting…",
 "面板没挂上": "Panel did not mount",
 "插件路由没起来。先重启 App；还不行就删掉 node_modules/dsh-plugin-another-me 和 profiles/web/cordis.patch.yml 里那段 insert，重启即恢复。": "The plugin route did not start. Restart the App first; if that fails, remove node_modules/dsh-plugin-another-me and its insert block in profiles/web/cordis.patch.yml, then restart.",
 "另一个我": "Another me"
};
const ja = {
  '正在连接…': '接続中…',
  '面板没挂上': 'パネルが読み込まれていません',
  '插件路由没起来。先重启 App；还不行就删掉 node_modules/dsh-plugin-another-me 和 profiles/web/cordis.patch.yml 里那段 insert，重启即恢复。': 'プラグインのルートが起動していません。まず App を再起動してください。それでもだめなら node_modules/dsh-plugin-another-me と profiles/web/cordis.patch.yml の該当する insert ブロックを削除し、再起動すると復旧します。',
  '另一个我': 'もう一人の私'
};
const es = {
  '正在连接…': 'Conectando…',
  '面板没挂上': 'El panel no se ha montado',
  '插件路由没起来。先重启 App；还不行就删掉 node_modules/dsh-plugin-another-me 和 profiles/web/cordis.patch.yml 里那段 insert，重启即恢复。': 'La ruta del plugin no se inició. Reinicia la app primero; si sigue fallando, elimina node_modules/dsh-plugin-another-me y su bloque insert en profiles/web/cordis.patch.yml, y luego reinicia.',
  '另一个我': 'Otro yo'
};
const fr = {
  '正在连接…': 'Connexion…',
  '面板没挂上': 'Le panneau ne s\'est pas monté',
  '插件路由没起来。先重启 App；还不行就删掉 node_modules/dsh-plugin-another-me 和 profiles/web/cordis.patch.yml 里那段 insert，重启即恢复。': 'La route du plugin ne s\'est pas lancée. Redémarrez d\'abord l\'application ; si cela ne suffit pas, supprimez node_modules/dsh-plugin-another-me et son bloc insert dans profiles/web/cordis.patch.yml, puis redémarrez.',
  '另一个我': 'Un autre moi'
};
const de = {
  '正在连接…': 'Verbinde…',
  '面板没挂上': 'Das Panel wurde nicht eingebunden',
  '插件路由没起来。先重启 App；还不行就删掉 node_modules/dsh-plugin-another-me 和 profiles/web/cordis.patch.yml 里那段 insert，重启即恢复。': 'Die Plugin-Route wurde nicht gestartet. Starte zuerst die App neu; falls das nicht hilft, entferne node_modules/dsh-plugin-another-me und den entsprechenden insert-Block in profiles/web/cordis.patch.yml, und starte neu.',
  '另一个我': 'Ein anderes Ich'
};
const ru = {
  '正在连接…': 'Подключение…',
  '面板没挂上': 'Панель не подключилась',
  '插件路由没起来。先重启 App；还不行就删掉 node_modules/dsh-plugin-another-me 和 profiles/web/cordis.patch.yml 里那段 insert，重启即恢复。': 'Маршрут плагина не запустился. Сначала перезапустите приложение; если не поможет, удалите node_modules/dsh-plugin-another-me и блок insert в profiles/web/cordis.patch.yml, затем перезапустите.',
  '另一个我': 'Другой я'
};
const pt = {
  '正在连接…': 'Conectando…',
  '面板没挂上': 'O painel não foi montado',
  '插件路由没起来。先重启 App；还不行就删掉 node_modules/dsh-plugin-another-me 和 profiles/web/cordis.patch.yml 里那段 insert，重启即恢复。': 'A rota do plugin não foi iniciada. Reinicie o app primeiro; se ainda falhar, remova node_modules/dsh-plugin-another-me e o bloco insert em profiles/web/cordis.patch.yml, e reinicie.',
  '另一个我': 'Outro eu'
};
let T = (key, params) => {
  const template = key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (m, name) => (name in params ? String(params[name]) : m));
};

const inject = ['slots', 'layout', 'locale'];

    function apply(ctx) {
  T = ctx.locale.bind(NS);
  // 当前语言是中文时，查找链是「zh → en」；只登记 en 的话，中文界面里这一片会整块落到英文。
  // zh 的词条就是中文原文本身，照 en 的键生成同形词典；en 里没有的键仍由查找链落到 key。
  ctx.effect(() => ctx.locale.register(NS, { en: en, zh: Object.fromEntries(Object.keys(en).map((key) => [key, key])), ja: ja, es: es, fr: fr, de: de, ru: ru, pt: pt }), "dsh-plugin-another-me: en");
      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: PANEL_ID,
        inject: () => ({}),
      }, TwinPanel));

      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 55,
        label: () => T("另一个我"),
      }, TwinIcon));
    }

    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  },
});

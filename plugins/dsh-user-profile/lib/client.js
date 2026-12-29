/**
 * dsh-user-profile —— 客户端半边：侧边栏「我」入口 + 资料面板
 *
 * 面板是 iframe，内容由引擎自己的 /user-profile 提供（同源、带认证，见 lib/index.js）。
 * 图标画成 16px 描边 SVG，跟侧栏那排图标同风格（不用 emoji、不用文字）。
 */
window.__ModuleLoader__.load({
  id: 'dsh-user-profile',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });

    const jsx = require('react/jsx-runtime').jsx;
    const react = require('react');

    const PANEL_ID = 'user-profile';

    /** 「我」的图标：一个头 + 肩膀的极简人形。 */
    function ProfileIcon({ size }) {
      const s = size || 16;
      const stroke = { stroke: 'currentColor', strokeWidth: 1.15, fill: 'none' };
      return jsx('svg', {
        width: s, height: s, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true',
        children: [
          jsx('circle', { key: 'a', cx: 8, cy: 5.1, r: 2.55, ...stroke }),
          jsx('path', {
            key: 'b',
            d: 'M3.15 13.1c0-2.35 2.17-3.85 4.85-3.85s4.85 1.5 4.85 3.85',
            ...stroke,
          }),
        ],
      });
    }

    function ProfilePanel() {
      const [state, setState] = react.useState('checking');
      const [src, setSrc] = react.useState(null);

      react.useEffect(() => {
        let alive = true;
        // 只看「有没有响应」：200/5xx 都交给页面显示真原因（同 memory-ui 的教训）
        fetch('/user-profile/api/profile', { cache: 'no-store' })
          .then((r) => {
            const ct = (r.headers && typeof r.headers.get === 'function' && r.headers.get('content-type')) || '';
            if (r.ok || ct.indexOf('application/json') >= 0) return '/user-profile/';
            return Promise.reject(new Error('HTTP ' + r.status));
          })
          .then((base) => { if (alive) { setSrc(base); setState('ok'); } })
          .catch(() => { if (alive) setState('down'); });
        return () => { alive = false; };
      }, []);

      if (state === 'checking') {
        return jsx('div', { style: { padding: 18, fontSize: 13, opacity: 0.7 }, children: T("正在连接…") });
      }
      if (state === 'down') {
        return jsx('div', { style: { padding: 18, fontSize: 13, lineHeight: 1.75 }, children: [
          jsx('div', { key: 't', style: { fontWeight: 600, marginBottom: 6 }, children: T("用户资料服务未就绪") }),
          jsx('div', { key: 'd', style: { opacity: 0.75 }, children: T("插件刚装好时需要重启一次 App（引擎会重新加载插件）。") }),
        ] });
      }
      return jsx('iframe', {
        src,
        title: T("用户资料"),
        style: { border: 0, width: '100%', height: '100%', display: 'block', background: 'transparent' },
      });
    }

    const NS = "dsh-user-profile";
/** 中文原文即 key：zh 不需要词典（缺词回落成 key 本身），只维护 en。 */
const en = {
 "正在连接…": "Connecting…",
 "用户资料服务未就绪": "User profile service is not ready",
 "插件刚装好时需要重启一次 App（引擎会重新加载插件）。": "Restart the App once after installing the plugin (the engine reloads plugins).",
 "用户资料": "User profile",
 "用户设定": "User settings"
};
const ja = {
  '正在连接…': '接続中…',
  '用户资料服务未就绪': 'ユーザープロフィールサービスが準備できていません',
  '插件刚装好时需要重启一次 App（引擎会重新加载插件）。': 'プラグインをインストールした直後は、App を一度再起動してください（エンジンがプラグインを再読み込みします）。',
  '用户资料': 'ユーザープロフィール',
  '用户设定': 'ユーザー設定'
};
const es = {
  '正在连接…': 'Conectando…',
  '用户资料服务未就绪': 'El servicio de perfil de usuario no está listo',
  '插件刚装好时需要重启一次 App（引擎会重新加载插件）。': 'Reinicia la app una vez después de instalar el plugin (el motor recarga los plugins).',
  '用户资料': 'Perfil de usuario',
  '用户设定': 'Ajustes de usuario'
};
const fr = {
  '正在连接…': 'Connexion…',
  '用户资料服务未就绪': 'Le service de profil utilisateur n\'est pas prêt',
  '插件刚装好时需要重启一次 App（引擎会重新加载插件）。': 'Redémarrez l\'application une fois après avoir installé le plugin (le moteur recharge les plugins).',
  '用户资料': 'Profil utilisateur',
  '用户设定': 'Paramètres utilisateur'
};
const de = {
  '正在连接…': 'Verbinde…',
  '用户资料服务未就绪': 'Der Benutzerprofildienst ist nicht bereit',
  '插件刚装好时需要重启一次 App（引擎会重新加载插件）。': 'Starte die App nach der Installation des Plugins einmal neu (die Engine lädt die Plugins neu).',
  '用户资料': 'Benutzerprofil',
  '用户设定': 'Benutzereinstellungen'
};
const ru = {
  '正在连接…': 'Подключение…',
  '用户资料服务未就绪': 'Сервис профиля пользователя не готов',
  '插件刚装好时需要重启一次 App（引擎会重新加载插件）。': 'После установки плагина перезапустите приложение один раз (движок перезагрузит плагины).',
  '用户资料': 'Профиль пользователя',
  '用户设定': 'Настройки пользователя'
};
const pt = {
  '正在连接…': 'Conectando…',
  '用户资料服务未就绪': 'O serviço de perfil de usuário não está pronto',
  '插件刚装好时需要重启一次 App（引擎会重新加载插件）。': 'Reinicie o app uma vez após instalar o plugin (o motor recarrega os plugins).',
  '用户资料': 'Perfil de usuário',
  '用户设定': 'Configurações de usuário'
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
  ctx.effect(() => ctx.locale.register(NS, { en: en, zh: Object.fromEntries(Object.keys(en).map((key) => [key, key])), ja: ja, es: es, fr: fr, de: de, ru: ru, pt: pt }), "dsh-user-profile: en");
      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: PANEL_ID,
        inject: () => ({}),
      }, ProfilePanel));

      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 40,
        label: () => T("用户设定"),
      }, ProfileIcon));
    }

    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  },
});

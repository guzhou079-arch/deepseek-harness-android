/**
 * dsh-doc-actions —— 文件预览上的安卓文件动作
 *
 * 为什么需要它：
 *   内核的 @deepseek-ai/dsh-host-open-in-app 里，OPEN_IN_APP_CATALOG 只声明了
 *   darwin / win32 / linux 三套平台，**没有 android**。于是文件预览右上角那个
 *   「显示文件位置」在手机上是结构性死路 —— 点了只会得到
 *   「无法显示文件位置，请重试」，而且重试多少次都一样。
 *
 *   1.42 起 App 壳新增了一个 /open 桥（127.0.0.1:3081），用系统自带的
 *   DocumentsProvider 构造 content:// URI，把文件交给系统应用。
 *
 *   壳自 v1.55 起给三个本地桥统一加了 X-DSH-Token 鉴权，密钥只在 App 进程与引擎
 *   env 里，页面拿不到 —— 所以这里不直连桥，只 POST 同源 /doc-actions/open 交给
 *   Node 半边（lib/index.js）带密钥转发。
 *   本插件只负责在预览工具栏上放三个按钮，并把 absolutePath 发过去。
 *
 * 按钮：
 *   打开     → 系统默认应用（apk 进安装器，视频进播放器，图片进相册）
 *   文件夹   → 文件管理器打开所在目录
 *   分享     → 系统分享面板
 *
 * 失败要把原因显示出来，别做成"点了没反应"——这是这轮改版的初衷。
 */
window.__ModuleLoader__.load({
  id: 'dsh-doc-actions',
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });

    const React = require('react');
    const h = React.createElement;

    /**
     * 唯一路径：引擎侧代发。壳要求 X-DSH-Token，密钥只在 App 进程与引擎 env 里，
     * 页面拿不到 —— 直连壳必被 401 拒，所以不留直连兜底（页面与壳同包出厂，
     * 「新页面配不校验密钥的旧壳」这种组合不存在）。
     */
    const SERVER_ROUTE = '/doc-actions/open';

    /** 只留 id；标签在渲染时取词，语言切换后无需重建数组。 */
    const ACTIONS = [
      { id: 'view' },
      { id: 'reveal' },
      { id: 'share' },
    ];

    const NS = 'dsh-doc-actions';
    const zh = {
      'view.label': '打开', 'view.title': '用系统应用打开',
      'reveal.label': '文件夹', 'reveal.title': '打开所在文件夹',
      'share.label': '分享', 'share.title': '分享这个文件',
      bridgeDown: '连不上 App 桥（壳没响应，或引擎没拿到本机密钥）',
      bridgeHttp: 'App 桥返回 HTTP {status}',
      bridgeNoRoute: '引擎侧没有转发路由（HTTP {status}；插件比引擎新，重装一次即可）',
      bridgeBad: 'App 桥返回了无法解析的内容',
      openFailed: '打开失败',
      'view.done': '已交给系统打开',
      'reveal.done': '已打开所在文件夹',
      'share.done': '已调起系统分享',
      'reveal.fallback': '系统没认文件夹，已改为直接打开文件',
    }
    const en = {
      'view.label': 'Open', 'view.title': 'Open with a system app',
      'reveal.label': 'Folder', 'reveal.title': 'Open the containing folder',
      'share.label': 'Share', 'share.title': 'Share this file',
      bridgeDown: 'Cannot reach the App bridge (shell not responding, or the engine has no local key)',
      bridgeHttp: 'App bridge returned HTTP {status}',
      bridgeNoRoute: 'The engine has no forwarding route (HTTP {status}; the plugin is newer than the engine — reinstall to fix)',
      bridgeBad: 'App bridge returned an unparseable response',
      openFailed: 'Open failed',
      'view.done': 'Opened with a system app',
      'reveal.done': 'Opened the containing folder',
      'share.done': 'Share sheet opened',
      'reveal.fallback': 'The folder was not recognized; the file was opened directly',
    }
    const ja = {
      'view.label': '開く',
      'view.title': 'システムアプリで開く',
      'reveal.label': 'フォルダー',
      'reveal.title': '保存先のフォルダーを開く',
      'share.label': '共有',
      'share.title': 'このファイルを共有',
      bridgeDown: 'App ブリッジに接続できません（シェルが応答しないか、エンジンがローカルキーを取得していません）',
      bridgeHttp: 'App ブリッジが HTTP {status} を返しました',
      bridgeNoRoute: 'エンジン側に転送ルートがありません（HTTP {status}。プラグインがエンジンより新しいためです。再インストールすると解消します）',
      bridgeBad: 'App ブリッジが解釈できない応答を返しました',
      openFailed: '開けませんでした',
      'view.done': 'システムアプリで開きました',
      'reveal.done': '保存先のフォルダーを開きました',
      'share.done': '共有メニューを開きました',
      'reveal.fallback': 'フォルダーとして認識されなかったため、ファイルを直接開きました',
    }
    const es = {
      'view.label': 'Abrir',
      'view.title': 'Abrir con una app del sistema',
      'reveal.label': 'Carpeta',
      'reveal.title': 'Abrir la carpeta contenedora',
      'share.label': 'Compartir',
      'share.title': 'Compartir este archivo',
      bridgeDown: 'No se puede conectar con el puente de la app (el shell no responde o el motor no tiene la clave local)',
      bridgeHttp: 'El puente de la app devolvió HTTP {status}',
      bridgeNoRoute: 'El motor no tiene una ruta de reenvío (HTTP {status}; el plugin es más nuevo que el motor — reinstala para solucionarlo)',
      bridgeBad: 'El puente de la app devolvió una respuesta que no se puede analizar',
      openFailed: 'No se pudo abrir',
      'view.done': 'Abierto con una app del sistema',
      'reveal.done': 'Se abrió la carpeta contenedora',
      'share.done': 'Se abrió el menú de compartir',
      'reveal.fallback': 'No se reconoció la carpeta; el archivo se abrió directamente',
    }
    const fr = {
      'view.label': 'Ouvrir',
      'view.title': 'Ouvrir avec une application système',
      'reveal.label': 'Dossier',
      'reveal.title': 'Ouvrir le dossier contenant le fichier',
      'share.label': 'Partager',
      'share.title': 'Partager ce fichier',
      bridgeDown: 'Impossible de joindre le pont de l\'application (le shell ne répond pas, ou le moteur n\'a pas de clé locale)',
      bridgeHttp: 'Le pont de l\'application a renvoyé HTTP {status}',
      bridgeNoRoute: 'Le moteur n\'a pas de route de transfert (HTTP {status} ; le plugin est plus récent que le moteur — réinstallez pour corriger)',
      bridgeBad: 'Le pont de l\'application a renvoyé une réponse illisible',
      openFailed: 'Échec de l\'ouverture',
      'view.done': 'Ouvert avec une application système',
      'reveal.done': 'Le dossier contenant le fichier a été ouvert',
      'share.done': 'Le menu de partage s\'est ouvert',
      'reveal.fallback': 'Le dossier n\'a pas été reconnu ; le fichier a été ouvert directement',
    }
    const de = {
      'view.label': 'Öffnen',
      'view.title': 'Mit einer System-App öffnen',
      'reveal.label': 'Ordner',
      'reveal.title': 'Übergeordneten Ordner öffnen',
      'share.label': 'Teilen',
      'share.title': 'Diese Datei teilen',
      bridgeDown: 'Die App-Brücke ist nicht erreichbar (Shell antwortet nicht oder die Engine hat keinen lokalen Schlüssel)',
      bridgeHttp: 'Die App-Brücke hat HTTP {status} zurückgegeben',
      bridgeNoRoute: 'Die Engine hat keine Weiterleitungsroute (HTTP {status}; das Plugin ist neuer als die Engine – Neuinstallation behebt das)',
      bridgeBad: 'Die App-Brücke hat eine nicht auswertbare Antwort zurückgegeben',
      openFailed: 'Öffnen fehlgeschlagen',
      'view.done': 'Mit einer System-App geöffnet',
      'reveal.done': 'Übergeordneter Ordner geöffnet',
      'share.done': 'Teilen-Menü geöffnet',
      'reveal.fallback': 'Der Ordner wurde nicht erkannt; die Datei wurde direkt geöffnet',
    }
    const ru = {
      'view.label': 'Открыть',
      'view.title': 'Открыть в системном приложении',
      'reveal.label': 'Папка',
      'reveal.title': 'Открыть папку с файлом',
      'share.label': 'Поделиться',
      'share.title': 'Поделиться этим файлом',
      bridgeDown: 'Не удалось связаться с мостом приложения (оболочка не отвечает или движок не получил локальный ключ)',
      bridgeHttp: 'Мост приложения вернул HTTP {status}',
      bridgeNoRoute: 'У движка нет маршрута переадресации (HTTP {status}; плагин новее движка — переустановите, чтобы исправить)',
      bridgeBad: 'Мост приложения вернул неразбираемый ответ',
      openFailed: 'Не удалось открыть',
      'view.done': 'Открыто в системном приложении',
      'reveal.done': 'Папка с файлом открыта',
      'share.done': 'Открыто меню «Поделиться»',
      'reveal.fallback': 'Папка не распознана; файл открыт напрямую',
    }
    const pt = {
      'view.label': 'Abrir',
      'view.title': 'Abrir com um app do sistema',
      'reveal.label': 'Pasta',
      'reveal.title': 'Abrir a pasta que contém o arquivo',
      'share.label': 'Compartilhar',
      'share.title': 'Compartilhar este arquivo',
      bridgeDown: 'Não foi possível conectar à ponte do aplicativo (o shell não respondeu ou o motor não tem a chave local)',
      bridgeHttp: 'A ponte do aplicativo retornou HTTP {status}',
      bridgeNoRoute: 'O motor não tem uma rota de encaminhamento (HTTP {status}; o plugin é mais novo que o motor — reinstale para corrigir)',
      bridgeBad: 'A ponte do aplicativo retornou uma resposta impossível de analisar',
      openFailed: 'Falha ao abrir',
      'view.done': 'Aberto com um app do sistema',
      'reveal.done': 'A pasta de origem foi aberta',
      'share.done': 'O menu de compartilhamento foi aberto',
      'reveal.fallback': 'A pasta não foi reconhecida; o arquivo foi aberto diretamente',
    }
    let T = (key, params) => {
      const template = zh[key] === undefined ? key : zh[key];
      if (!params) return template;
      return template.replace(/\{(\w+)\}/g, (m, name) => (name in params ? String(params[name]) : m));
    };

    const styles = {
      row: {
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        flexShrink: 0,
      },
      button: {
        appearance: 'none',
        border: '1px solid var(--dsw-alias-border-l3, rgba(127,127,127,0.28))',
        background: 'transparent',
        color: 'var(--dsw-alias-label-secondary, #8b949e)',
        borderRadius: '999px',
        padding: '3px 9px',
        fontSize: '12px',
        lineHeight: '16px',
        cursor: 'pointer',
        whiteSpace: 'nowrap',
      },
      buttonBusy: {
        opacity: 0.5,
      },
    };

    /** 读一次应答体；不是 JSON 就说"答得不对"，别把 HTML 错误页当结果。 */
    async function readResult(response) {
      try {
        const value = await response.json();
        return value !== null && typeof value === 'object' ? value : { ok: false, error: T('bridgeBad') };
      } catch (error) {
        return { ok: false, error: T('bridgeBad') };
      }
    }

    /** 发一次打开；返回 {ok, error?}。失败要把原因说清楚，别做成"点了没反应"。 */
    async function runOpen(path, action) {
      const payload = JSON.stringify({ path, action });
      // 引擎侧代发：密钥在 Node 半边，页面不碰。只有这一条路，没有可退的第二步。
      let viaServer;
      try {
        viaServer = await fetch(SERVER_ROUTE, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: payload,
        });
      } catch (error) {
        // 同源请求都发不出去：引擎重启中，或页面自己离线。
        return { ok: false, error: T('bridgeDown') };
      }
      if (viaServer.ok) return await readResult(viaServer);
      // 404/405 = 引擎侧没有这条转发路由（插件比引擎新）。状态码带进文案：
      // 下一轮排查的人第一个念头就是「是不是又 404 了」，实际可能是 405。
      if (viaServer.status === 404 || viaServer.status === 405) {
        return { ok: false, error: T('bridgeNoRoute', { status: viaServer.status }) };
      }
      // 400 这类校验失败，原因在 JSON 里（例如「路径不在允许的目录内」）；只报状态码会把
      // 用户能照着改的信息丢掉。
      const rejected = await readResult(viaServer);
      if (rejected !== undefined && rejected !== null && typeof rejected.error === 'string' && rejected.error !== '') {
        return { ok: false, error: rejected.error };
      }
      return { ok: false, error: T('bridgeHttp', { status: viaServer.status }) };
    }

    /**
     * 预览工具栏上的三个按钮。
     * props 由宿主拼好：{ absolutePath }（见 documentpreview 的 fileOwner）。
     */
    function DocActions(props) {
      const path = props === undefined ? undefined : props.absolutePath;
      const [busy, setBusy] = React.useState('');
      // { tone: 'error' | 'ok', text }。提示挂到 body 上：预览头部很窄，内联文案会被挤出去，
      // 看起来就跟点了没反应一样。
      const [notice, setNotice] = React.useState(undefined);

      const timer = React.useRef(undefined);
      React.useEffect(() => () => {
        if (timer.current !== undefined) clearTimeout(timer.current);
      }, []);

      const clearTimer = () => {
        if (timer.current !== undefined) {
          clearTimeout(timer.current);
          timer.current = undefined;
        }
      };
      const dismissNotice = () => {
        clearTimer();
        setNotice(undefined);
      };

      React.useEffect(() => {
        if (notice === undefined || typeof document === 'undefined' || !document.body) return undefined;
        const el = document.createElement('div');
        el.setAttribute('role', notice.tone === 'error' ? 'alert' : 'status');
        el.setAttribute('aria-live', notice.tone === 'error' ? 'assertive' : 'polite');
        el.setAttribute('data-doc-actions-toast', notice.tone);
        el.textContent = notice.text;
        el.style.cssText = [
          'position:fixed',
          'left:50%',
          'bottom:calc(env(safe-area-inset-bottom, 0px) + 28px)',
          'transform:translateX(-50%)',
          'z-index:2147483647',
          'max-width:min(92vw, 440px)',
          'box-sizing:border-box',
          'padding:10px 14px',
          'border-radius:10px',
          'background:rgba(32,33,36,0.96)',
          'color:#fff',
          'font-size:13px',
          'line-height:18px',
          'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
          'text-align:center',
          'box-shadow:0 6px 24px rgba(0,0,0,0.32)',
          'border-left:3px solid ' + (notice.tone === 'error' ? '#f85149' : '#3fb950'),
          'overflow-wrap:anywhere',
          'cursor:pointer',
        ].join(';');
        const dismiss = () => dismissNotice();
        el.addEventListener('click', dismiss);
        document.body.appendChild(el);
        return () => {
          el.removeEventListener('click', dismiss);
          el.remove();
        };
      }, [notice]);

      const showNotice = (tone, text) => {
        clearTimer();
        setNotice({ tone, text });
        timer.current = setTimeout(() => {
          timer.current = undefined;
          setNotice(undefined);
        }, tone === 'error' ? 8000 : 2500);
      };

      const run = (action) => {
        if (path === undefined || path === '' || busy !== '') return;
        setBusy(action);
        dismissNotice();
        runOpen(path, action).then((result) => {
          setBusy('');
          if (result !== undefined && result !== null && result.ok === true) {
            const doneKey = action === 'reveal' && result.fallback === true ? 'reveal.fallback' : action + '.done';
            showNotice('ok', T(doneKey));
            return;
          }
          const reason = result !== undefined && result !== null && result.error ? result.error : T('openFailed');
          showNotice('error', reason);
        });
      };

      if (path === undefined || path === '') return null;

      return h(
        'div',
        { style: styles.row, 'data-doc-actions': true },
        ...ACTIONS.map((action) =>
          h(
            'button',
            {
              key: action.id,
              type: 'button',
              title: T(action.id + '.title'),
              style: busy === action.id ? { ...styles.button, ...styles.buttonBusy } : styles.button,
              disabled: busy !== '',
              onClick: () => run(action.id),
              'data-doc-action': action.id,
            },
            busy === action.id ? '…' : T(action.id + '.label'),
          ),
        ),
      );
    }

    function apply(ctx) {
      T = ctx.locale.bind(NS);
      ctx.effect(() => ctx.locale.register(NS, 'zh', zh), 'doc-actions: zh');
      ctx.effect(() => ctx.locale.register(NS, 'en', en), 'doc-actions: en');
      ctx.effect(() => ctx.locale.register(NS, 'ja', ja), 'doc-actions: ja');
      ctx.effect(() => ctx.locale.register(NS, 'es', es), 'doc-actions: es');
      ctx.effect(() => ctx.locale.register(NS, 'fr', fr), 'doc-actions: fr');
      ctx.effect(() => ctx.locale.register(NS, 'de', de), 'doc-actions: de');
      ctx.effect(() => ctx.locale.register(NS, 'ru', ru), 'doc-actions: ru');
      ctx.effect(() => ctx.locale.register(NS, 'pt', pt), 'doc-actions: pt');
      ctx.effect(
        () =>
          ctx.slots.inject('sidebar.right.tab.document.actions', () =>
            ctx.slots.register(
              {
                name: 'sidebar.right.tab.document.actions',
                id: '@local/dsh-doc-actions/file-actions',
              },
              DocActions,
            ),
          ),
        'doc-actions: file actions',
      );
    }

    exports.DocActions = DocActions;
    exports.runOpen = runOpen;
    exports.apply = apply;
    exports.inject = ['slots', 'locale'];
    return module.exports;
  },
});

// dsh-user-profile —— 面板页面（服务端直出 HTML，无构建、无外部依赖、离线可用）
//
// v4 · 「点开再选」：所有选项从原生 select / 刻度轨道，统一改成
//   一行标签 + 右侧胶囊按钮（像模型选择器），点开从底部升起一张磨砂玻璃抽屉。
// - 抽屉：backdrop-filter 磨砂 + 顶部高光 + 把手 + 遮罩，点遮罩/选项/Esc 关闭。
// - 页面骨架沿用 v3：打标题、留白分层、成段文字共用左侧竖线、单行输入底线。
// - 保留 v3 修掉的那个坑：轨道类元素不再用写死的 top（v3 已删刻度，此处为约束备忘）。
// 刻意不用：原生 select 弹窗、分组卡片、分隔行、右对齐裸值、emoji 图标。

export const PAGE = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="dark light">
<title data-i18n="用户设定">用户设定</title>
<style>
  :root{
    --bg:#0e0e10; --tx:#ececee; --tx2:#b2b2b9; --dim:#86868e; --faint:#55555c;
    --line:rgba(255,255,255,.14); --line-soft:rgba(255,255,255,.06);
    --field:rgba(255,255,255,.07); --sheet:rgba(24,24,28,.72);
    --sheet-hi:rgba(255,255,255,.07);
    --acc:#8399ff; --acc-ring:rgba(131,153,255,.22);
    --on-acc:#0c0e1c; --err:#f08b6f; --safe:env(safe-area-inset-bottom,0px);
    --ease:cubic-bezier(.2,.7,.3,1); --sheet-ease:cubic-bezier(.22,.9,.28,1);
  }
  @media (prefers-color-scheme:light){
    :root{
      --bg:#f8f8f6; --tx:#17171a; --tx2:#46464d; --dim:#75757d; --faint:#a9a9b0;
      --line:rgba(0,0,0,.14); --line-soft:rgba(0,0,0,.07);
      --field:rgba(0,0,0,.05); --sheet:rgba(255,255,255,.74);
      --sheet-hi:rgba(255,255,255,.85);
      --acc:#3a5bdc; --acc-ring:rgba(58,91,220,.15);
      --on-acc:#fff; --err:#c2462b;
    }
  }
  *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  html,body{margin:0;padding:0}
  body{
    background:var(--bg); color:var(--tx);
    font:16px/1.7 system-ui,-apple-system,"PingFang SC","HarmonyOS Sans SC","MiSans","Noto Sans CJK SC","Source Han Sans SC",sans-serif;
    padding:40px 22px calc(112px + var(--safe)); max-width:600px; margin:0 auto;
    -webkit-font-smoothing:antialiased; line-break:strict; text-autospace:normal;
  }
  header{margin-bottom:48px}
  h1{margin:0 0 10px; font-size:28px; line-height:1.3; font-weight:650}
  .lede{margin:0; font-size:15px; line-height:1.75; color:var(--dim)}

  section + section{margin-top:56px}
  h2{margin:0 0 24px; font-size:18px; line-height:1.4; font-weight:600}
  .sub{margin:-16px 0 22px; font-size:14px; line-height:1.7; color:var(--dim)}

  .field{margin-bottom:32px}
  .field:last-child{margin-bottom:0}
  .field > label{display:block; margin-bottom:4px; font-size:14px; font-weight:500; color:var(--tx2)}
  .meta{display:flex; justify-content:space-between; align-items:baseline; gap:16px;
    margin-top:8px; font-size:13px; line-height:1.6; color:var(--dim)}
  .count{flex:none; color:var(--faint); font-variant-numeric:tabular-nums; transition:color .16s ease}
  .count.near{color:var(--err)}

  input[type=text]{
    display:block; width:100%; font:inherit; font-size:20px; font-weight:500; color:var(--tx);
    background:transparent no-repeat 0 100%/0 2px;
    background-image:linear-gradient(var(--acc),var(--acc)); background-origin:border-box;
    border:0; border-bottom:1px solid var(--line); border-radius:0;
    padding:8px 0 10px; outline:0;
    transition:background-size .18s var(--ease);
  }
  input[type=text]:focus{background-size:100% 2px}
  ::placeholder{color:var(--faint); opacity:1}

  .rail{border-left:2px solid var(--line); padding-left:16px; transition:border-color .16s ease}
  .rail:focus-within{border-left-color:var(--acc)}
  textarea{
    display:block; width:100%; font:inherit; font-size:16px; line-height:1.8; color:var(--tx);
    background:transparent; border:0; border-radius:0; outline:0; padding:2px 0;
    min-height:116px; max-height:208px; resize:none; overflow-y:auto;
  }

  /* ── 选项行：左标签 + 右胶囊（像模型选择器） ── */
  .opts-list{margin-top:8px}
  .row{display:flex; align-items:center; justify-content:space-between; gap:14px;
    padding:13px 0; border-bottom:1px solid var(--line-soft)}
  .row:last-child{border-bottom:0}
  .row .lab{font-size:15px; color:var(--tx2); min-width:0}
  .pill{
    flex:none; display:inline-flex; align-items:center; gap:9px;
    font:inherit; font-size:15px; font-weight:500; color:var(--tx);
    background:var(--field); border:0; border-radius:999px;
    padding:8px 13px 8px 15px; cursor:pointer;
    transition:background-color .16s ease, transform .12s var(--ease);
  }
  .pill:active{transform:scale(.965)}
  .pill:focus-visible{outline:2px solid var(--acc-ring); outline-offset:2px}
  .pill .chev{width:8px; height:8px; margin-top:-3px; flex:none;
    border-right:1.6px solid var(--dim); border-bottom:1.6px solid var(--dim);
    transform:rotate(45deg); transition:border-color .16s ease}
  .pill:active .chev{border-color:var(--tx2)}
  .pill .v{white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:11em}

  /* ── 遮罩 ── */
  .scrim{
    position:fixed; inset:0; z-index:40;
    background:rgba(0,0,0,.45);
    opacity:0; pointer-events:none;
    transition:opacity .24s var(--ease);
    -webkit-backdrop-filter:blur(2px); backdrop-filter:blur(2px);
  }
  .scrim.on{opacity:1; pointer-events:auto}

  /* ── 抽屉：磨砂玻璃 ── */
  .sheet{
    position:fixed; left:0; right:0; bottom:0; z-index:41;
    padding:0 18px calc(14px + var(--safe));
    border-radius:24px 24px 0 0;
    background-color:var(--sheet);
    background-image:linear-gradient(180deg,var(--sheet-hi),rgba(255,255,255,0) 46%);
    -webkit-backdrop-filter:blur(30px) saturate(1.7);
    backdrop-filter:blur(30px) saturate(1.7);
    border-top:1px solid var(--line);
    box-shadow:0 -18px 60px rgba(0,0,0,.34);
    transform:translateY(102%);
    transition:transform .3s var(--sheet-ease);
    max-height:82vh; overflow:auto; overscroll-behavior:contain;
    max-width:600px; margin:0 auto;
  }
  .sheet.on{transform:translateY(0)}
  .grab{width:36px; height:4px; border-radius:2px; background:var(--line);
    margin:10px auto 4px}
  .sheet h3{margin:6px 0 4px; font-size:15px; font-weight:600; color:var(--tx2);
    text-align:center; letter-spacing:0}
  .opt{
    display:flex; align-items:center; justify-content:space-between; gap:16px;
    width:100%; font:inherit; font-size:16px; line-height:1.5; text-align:left; color:var(--tx);
    background:transparent; border:0; border-radius:12px;
    padding:14px 12px; margin:2px 0; cursor:pointer;
    transition:background-color .14s ease;
  }
  .opt:active{background:var(--field)}
  .opt .tick{width:17px; height:17px; flex:none; opacity:0;
    transition:opacity .14s ease}
  .opt[aria-selected=true]{color:var(--acc); font-weight:600}
  .opt[aria-selected=true] .tick{opacity:1}
  .opt:focus-visible{outline:2px solid var(--acc-ring); outline-offset:-2px}

  /* ── 预览 ── */
  pre{margin:0; white-space:pre-wrap; word-break:break-word;
    font:inherit; font-size:15px; line-height:1.8; color:var(--tx2)}

  /* ── 错误 ── */
  .err{border-left:2px solid var(--err); padding:3px 0 3px 16px; margin-bottom:30px;
    font-size:14px; line-height:1.65; color:var(--err); word-break:break-word}

  /* ── 保存 ── */
  .bar{
    position:fixed; left:0; right:0; bottom:0; z-index:30;
    padding:12px 22px calc(12px + var(--safe));
    background:var(--bg);
  }
  .bar::before{content:""; position:absolute; left:0; right:0; bottom:100%; height:28px;
    background:linear-gradient(to top,var(--bg),rgba(0,0,0,0)); pointer-events:none}
  .bar button{
    display:block; width:100%; max-width:556px; margin:0 auto;
    font:inherit; font-size:16px; font-weight:600; letter-spacing:0;
    color:var(--bg); background:var(--tx); border:0; border-radius:12px;
    padding:15px; cursor:pointer;
    transition:opacity .16s ease,transform .12s var(--ease),background-color .16s ease,color .16s ease;
  }
  .bar button:active{transform:scale(.98); opacity:.86}
  .bar button[disabled]{opacity:.5}
  .bar button.done{background:var(--acc); color:var(--on-acc)}

  @media (prefers-reduced-motion:reduce){
    *{transition-duration:.01ms !important}
  }
</style>
</head>
<body>

<header>
  <h1 data-i18n="用户设定">用户设定</h1>
  <p class="lede" data-i18n="你怎么被称呼，以及它该怎么认识你、怎么跟你说话。改完保存，下一条消息生效。">你怎么被称呼，以及它该怎么认识你、怎么跟你说话。改完保存，下一条消息生效。</p>
</header>

<div id="err"></div>

<section>
  <h2 data-i18n="关于你">关于你</h2>

  <div class="field">
    <label for="nickname" data-i18n="称呼">称呼</label>
    <input type="text" id="nickname" data-i18n-ph="怎么称呼你" placeholder="怎么称呼你" autocomplete="off" autocapitalize="off" spellcheck="false">
  </div>

  <div class="field">
    <label for="aboutMe" data-i18n="它该知道的事">它该知道的事</label>
    <div class="rail">
      <textarea id="aboutMe" maxlength="500" data-i18n-ph="在做什么、常遇到什么、不喜欢被怎么说话……&#10;比如：这个 App 是我自己在手机上编译维护的，别给我绕远路的方案。" placeholder="在做什么、常遇到什么、不喜欢被怎么说话……&#10;比如：这个 App 是我自己在手机上编译维护的，别给我绕远路的方案。"></textarea>
    </div>
    <div class="meta">
      <span data-i18n="写具体的事，比写形容词有用。">写具体的事，比写形容词有用。</span>
      <span class="count" id="count">0 / 500</span>
    </div>
  </div>
</section>

<section>
  <h2 data-i18n="说话方式">说话方式</h2>
  <div class="opts-list">
    <div class="row">
      <span class="lab" data-i18n="基础风格">基础风格</span>
      <button class="pill" id="style" data-key="style" data-v="friendly"><span class="v">亲和友善</span><i class="chev"></i></button>
    </div>
    <div class="row">
      <span class="lab" data-i18n="亲切程度">亲切程度</span>
      <button class="pill" data-key="warmth" data-v="high"><span class="v">增强</span><i class="chev"></i></button>
    </div>
    <div class="row">
      <span class="lab" data-i18n="热情程度">热情程度</span>
      <button class="pill" data-key="energy" data-v="high"><span class="v">增强</span><i class="chev"></i></button>
    </div>
    <div class="row">
      <span class="lab" data-i18n="主动程度">主动程度</span>
      <button class="pill" data-key="proactive" data-v="default"><span class="v">有必要才补</span><i class="chev"></i></button>
    </div>
    <div class="row">
      <span class="lab" data-i18n="表情符号">表情符号</span>
      <button class="pill" data-key="emoji" data-v="high"><span class="v">增强</span><i class="chev"></i></button>
    </div>
  </div>
</section>

<section>
  <h2 data-i18n="它会读到的话">它会读到的话</h2>
  <p class="sub" data-i18n="下面这段会原样写进提示词，所见即所注入。">下面这段会原样写进提示词，所见即所注入。</p>
  <div class="rail"><pre id="preview"></pre></div>
</section>

<div class="bar"><button id="save" data-i18n="保存">保存</button></div>

<div class="scrim" id="scrim"></div>
<div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetTitle">
  <div class="grab"></div>
  <h3 id="sheetTitle"></h3>
  <div id="opts"></div>
</div>

<script>
(function(){
  var LANG=(function(){
var __dshL='';
try{var __dshCs=document.cookie.split(';');for(var __dshI=0;__dshI<__dshCs.length;__dshI++){var __dshS=__dshCs[__dshI].trim();if(__dshS.indexOf('dsh_locale=')===0){__dshL=decodeURIComponent(__dshS.slice(11));break;}}}catch(__dshE){}
if(!__dshL){try{var __dshP=window.dshNativeLocale&&JSON.parse(window.dshNativeLocale.read()||'{}');if(__dshP&&__dshP.preference)__dshL=__dshP.preference;}catch(__dshE2){}}
if(!__dshL){try{var __dshPl=window.parent&&window.parent.document&&window.parent.document.documentElement.lang;if(__dshPl)__dshL=__dshPl;}catch(__dshE3){}}
if(!__dshL)__dshL=(navigator.language||'zh');
__dshL=String(__dshL).toLowerCase().split('-')[0];
return ['zh','en','ja','es','fr','de','ru','pt'].indexOf(__dshL)>=0?__dshL:(__dshL.indexOf('zh')===0?'zh':'en');
})();
try{document.documentElement.lang=LANG;}catch(__dshELocale){}
  var I18N={"zh":{},"en":{"亲和友善，温和健谈":"Friendly, warm and talkative","专业可靠，精确克制":"Professional, precise and restrained","直言不讳，直率乐观":"Blunt, direct and optimistic","天马行空，有趣味":"Imaginative and playful","高效务实，简练直白":"Efficient, practical and concise","吐槽达人，犀利但有分寸":"Sharp-tongued but tasteful","偏低":"Low","默认":"Default","偏高":"High","答完就停，不追加建议":"Stop after answering, no extra suggestions","有必要时才补一句":"Add a line only when needed","答完给判断或下一步，主动递出":"Give a verdict or next step, offer it proactively","尽量不用":"Avoid when possible","偶尔，不刻意":"Occasionally, not forced","偶尔一个，放句尾":"One now and then, at the end","基础风格":"Base style","亲和友善 · 温和健谈":"Friendly · warm and talkative","专业可靠 · 精确克制":"Professional · precise and restrained","直言不讳 · 直率乐观":"Blunt · direct and optimistic","天马行空 · 有趣味":"Imaginative · playful","高效务实 · 简练直白":"Efficient · concise","吐槽达人 · 犀利有分寸":"Sharp-tongued · tasteful","亲切程度":"Closeness","减弱":"Less","增强":"More","热情程度":"Enthusiasm","主动程度":"Initiative","答完就停":"Stop after","有必要才补":"Only if needed","主动递一句":"Offer a line","表情符号":"Emoji","亲和友善":"Friendly","专业可靠":"Professional","直言不讳":"Blunt","天马行空":"Imaginative","高效务实":"Efficient","吐槽达人":"Sharp","读取失败：":"Read failed: ","（当前是默认值，保存会覆盖）":" (currently the default; saving overwrites it)","连不上引擎：":"Cannot reach the engine: ","保存中…":"Saving…","保存被拒":"Save rejected","已保存":"Saved","保存":"Save","保存失败：":"Save failed: ","用户设定":"User settings","你怎么被称呼，以及它该怎么认识你、怎么跟你说话。改完保存，下一条消息生效。":"How you are addressed, and how it should know you and speak with you. Save your changes; they take effect on the next message.","关于你":"About you","称呼":"Name","怎么称呼你":"How should it address you?","它该知道的事":"What it should know","在做什么、常遇到什么、不喜欢被怎么说话……\n比如：这个 App 是我自己在手机上编译维护的，别给我绕远路的方案。":"What you are doing, what you often run into, how you dislike being spoken to…\nFor example: I build and maintain this App myself on my phone, so don't give me detours.","写具体的事，比写形容词有用。":"Concrete details are more useful than adjectives.","说话方式":"Speaking style","它会读到的话":"What it will read","下面这段会原样写进提示词，所见即所注入。":"This text is written verbatim into the prompt; what you see is what gets injected."},"ja":{"亲和友善，温和健谈":"フレンドリーで温かく、おしゃべり","专业可靠，精确克制":"プロフェッショナル、正確かつ抑制された","直言不讳，直率乐观":"率直で率直かつ楽観的","天马行空，有趣味":"想像力豊かで遊び心たっぷり","高效务实，简练直白":"効率的、実用的、簡潔","吐槽达人，犀利但有分寸":"毒舌だけど味わい深い","偏低":"低い","默认":"デフォルト","偏高":"高い","答完就停，不追加建议":"回答後に停止します。追加の提案はありません","有必要时才补一句":"必要な場合にのみ行を追加します","答完给判断或下一步，主动递出":"評決や次のステップを与える、積極的に提案する","尽量不用":"可能な限り避ける","偶尔，不刻意":"強制ではない場合もありますが、","偶尔一个，放句尾":"時々、最後に","基础风格":"ベーススタイル","亲和友善 · 温和健谈":"フレンドリー・温かくておしゃべり","专业可靠 · 精确克制":"プロフェッショナル · 正確かつ抑制された","直言不讳 · 直率乐观":"鈍感・直接的かつ楽観的","天马行空 · 有趣味":"想像力豊か・遊び心がある","高效务实 · 简练直白":"効率的・簡潔","吐槽达人 · 犀利有分寸":"毒舌・味わい深い","亲切程度":"親密さ","减弱":"少ない","增强":"もっと","热情程度":"熱意","主动程度":"主導権","答完就停":"後に停止","有必要才补":"必要な場合のみ","主动递一句":"回線を提供する","表情符号":"絵文字","亲和友善":"フレンドリー","专业可靠":"プロ","直言不讳":"鈍い","天马行空":"想像力豊かな","高效务实":"効率的","吐槽达人":"シャープ","读取失败：":"読み取りに失敗しました: ","（当前是默认值，保存会覆盖）":" (現在はデフォルトです。保存すると上書きされます)","连不上引擎：":"エンジンに到達できません: ","保存中…":"保存中…","保存被拒":"保存が拒否されました","已保存":"保存されました","保存":"保存","保存失败：":"保存に失敗しました: ","用户设定":"ユーザー設定","你怎么被称呼，以及它该怎么认识你、怎么跟你说话。改完保存，下一条消息生效。":"あなたがどのように話しかけられるか、そしてそれがあなたをどのように認識し、あなたに話しかけるべきか。変更を保存します。それらは次のメッセージから有効になります。","关于你":"あなたについて","称呼":"名前","怎么称呼你":"どのようにあなたに呼びかけるべきでしょうか？","它该知道的事":"知るべきこと","在做什么、常遇到什么、不喜欢被怎么说话……\n比如：这个 App 是我自己在手机上编译维护的，别给我绕远路的方案。":"あなたがしていること、よく遭遇すること、話しかけられるのが嫌なこと…\n例: 私はこのアプリを自分で携帯電話で構築して保守しているので、寄り道はしないでください。","写具体的事，比写形容词有用。":"形容詞よりも具体的な詳細の方が役に立ちます。","说话方式":"話し方","它会读到的话":"何を読むのか","下面这段会原样写进提示词，所见即所注入。":"このテキストはプロンプトにそのまま書き込まれます。目に見えるものが注入されるものです。"},"es":{"亲和友善，温和健谈":"Amable, cálido y comunicativo.","专业可靠，精确克制":"Profesional, preciso y sobrio.","直言不讳，直率乐观":"Contundente, directo y optimista","天马行空，有趣味":"Imaginativo y juguetón","高效务实，简练直白":"Eficiente, práctico y conciso.","吐槽达人，犀利但有分寸":"De lengua afilada pero de buen gusto.","偏低":"Bajo","默认":"Por defecto","偏高":"Alto","答完就停，不追加建议":"Detente después de responder, no hay sugerencias adicionales.","有必要时才补一句":"Agregue una línea solo cuando sea necesario","答完给判断或下一步，主动递出":"Da un veredicto o próximo paso, ofrécelo de forma proactiva","尽量不用":"Evitar cuando sea posible","偶尔，不刻意":"De vez en cuando, no forzado","偶尔一个，放句尾":"Uno de vez en cuando, al final","基础风格":"Estilo básico","亲和友善 · 温和健谈":"Amable · cálido y comunicativo","专业可靠 · 精确克制":"Profesional · preciso y sobrio","直言不讳 · 直率乐观":"Contundente · directo y optimista","天马行空 · 有趣味":"Imaginativo · juguetón","高效务实 · 简练直白":"Eficiente · conciso","吐槽达人 · 犀利有分寸":"De lengua afilada · de buen gusto","亲切程度":"Cercanía","减弱":"Menos","增强":"Más","热情程度":"Entusiasmo","主动程度":"Iniciativa","答完就停":"detenerse después","有必要才补":"Sólo si es necesario","主动递一句":"ofrecer una línea","表情符号":"emojis","亲和友善":"Amigable","专业可靠":"Profesional","直言不讳":"Desafilado","天马行空":"Imaginativo","高效务实":"Eficiente","吐槽达人":"Afilado","读取失败：":"Error de lectura: ","（当前是默认值，保存会覆盖）":" (actualmente el valor predeterminado; al guardarlo se sobrescribe)","连不上引擎：":"No se puede alcanzar el motor: ","保存中…":"Ahorro…","保存被拒":"Guardar rechazado","已保存":"Guardado","保存":"Ahorrar","保存失败：":"Error al guardar: ","用户设定":"Configuraciones de usuario","你怎么被称呼，以及它该怎么认识你、怎么跟你说话。改完保存，下一条消息生效。":"Cómo se dirige a ti, y cómo debe conocerte y hablar contigo. Guarde sus cambios; entran en vigor en el siguiente mensaje.","关于你":"Acerca de ti","称呼":"Nombre","怎么称呼你":"¿Cómo debería dirigirse a usted?","它该知道的事":"lo que debe saber","在做什么、常遇到什么、不喜欢被怎么说话……\n比如：这个 App 是我自己在手机上编译维护的，别给我绕远路的方案。":"Qué estás haciendo, con qué te encuentras a menudo, cómo no te gusta que te hablen...\nPor ejemplo: yo mismo construyo y mantengo esta aplicación en mi teléfono, así que no me desvíes.","写具体的事，比写形容词有用。":"Los detalles concretos son más útiles que los adjetivos.","说话方式":"estilo de hablar","它会读到的话":"que leerá","下面这段会原样写进提示词，所见即所注入。":"Este texto está escrito palabra por palabra en el mensaje; lo que ves es lo que se inyecta."},"fr":{"亲和友善，温和健谈":"Convivial, chaleureux et bavard","专业可靠，精确克制":"Professionnel, précis et retenu","直言不讳，直率乐观":"Franc, direct et optimiste","天马行空，有趣味":"Imaginatif et ludique","高效务实，简练直白":"Efficace, pratique et concis","吐槽达人，犀利但有分寸":"Langue acérée mais de bon goût","偏低":"Faible","默认":"Défaut","偏高":"Haut","答完就停，不追加建议":"Arrêtez-vous après avoir répondu, pas de suggestions supplémentaires","有必要时才补一句":"Ajoutez une ligne uniquement lorsque cela est nécessaire","答完给判断或下一步，主动递出":"Donnez un verdict ou la prochaine étape, proposez-le de manière proactive","尽量不用":"A éviter quand c'est possible","偶尔，不刻意":"Parfois, pas forcé","偶尔一个，放句尾":"Un de temps en temps, à la fin","基础风格":"Style de base","亲和友善 · 温和健谈":"Sympathique · chaleureux et bavard","专业可靠 · 精确克制":"Professionnel · précis et retenu","直言不讳 · 直率乐观":"Franc · direct et optimiste","天马行空 · 有趣味":"Imaginatif · ludique","高效务实 · 简练直白":"Efficace · concis","吐槽达人 · 犀利有分寸":"Langue acérée · de bon goût","亲切程度":"Proximité","减弱":"Moins","增强":"Plus","热情程度":"Enthousiasme","主动程度":"Initiative","答完就停":"Arrêtez-vous après","有必要才补":"Seulement si nécessaire","主动递一句":"Proposer une ligne","表情符号":"Émoji","亲和友善":"Amical","专业可靠":"Professionnel","直言不讳":"Émoussé","天马行空":"Imaginatif","高效务实":"Efficace","吐槽达人":"Pointu","读取失败：":"Échec de la lecture : ","（当前是默认值，保存会覆盖）":" (actuellement la valeur par défaut ; l'enregistrement l'écrase)","连不上引擎：":"Impossible d'atteindre le moteur : ","保存中…":"Économie…","保存被拒":"Enregistrer rejeté","已保存":"Enregistré","保存":"Sauvegarder","保存失败：":"Échec de l'enregistrement : ","用户设定":"Paramètres utilisateur","你怎么被称呼，以及它该怎么认识你、怎么跟你说话。改完保存，下一条消息生效。":"Comment on s'adresse à vous et comment il doit vous connaître et vous parler. Enregistrez vos modifications ; ils prennent effet au prochain message.","关于你":"Au propos de vous","称呼":"Nom","怎么称呼你":"Comment devrait-il s’adresser à vous ?","它该知道的事":"Ce qu'il devrait savoir","在做什么、常遇到什么、不喜欢被怎么说话……\n比如：这个 App 是我自己在手机上编译维护的，别给我绕远路的方案。":"Ce que vous faites, ce que vous rencontrez souvent, la façon dont vous n'aimez pas qu'on vous parle…\nPar exemple : je crée et gère cette application moi-même sur mon téléphone, alors ne me faites pas de détours.","写具体的事，比写形容词有用。":"Les détails concrets sont plus utiles que les adjectifs.","说话方式":"Style de parole","它会读到的话":"Ce qu'il lira","下面这段会原样写进提示词，所见即所注入。":"Ce texte est écrit textuellement dans l'invite ; ce que vous voyez, c'est ce qui est injecté."},"de":{"亲和友善，温和健谈":"Freundlich, warmherzig und gesprächig","专业可靠，精确克制":"Professionell, präzise und zurückhaltend","直言不讳，直率乐观":"Unverblümt, direkt und optimistisch","天马行空，有趣味":"Fantasievoll und verspielt","高效务实，简练直白":"Effizient, praktisch und prägnant","吐槽达人，犀利但有分寸":"Scharfzüngig, aber geschmackvoll","偏低":"Niedrig","默认":"Standard","偏高":"Hoch","答完就停，不追加建议":"Hören Sie auf, nachdem Sie geantwortet haben, keine zusätzlichen Vorschläge","有必要时才补一句":"Fügen Sie nur bei Bedarf eine Zeile hinzu","答完给判断或下一步，主动递出":"Sagen Sie ein Urteil oder den nächsten Schritt, bieten Sie ihn proaktiv an","尽量不用":"Vermeiden Sie es, wenn möglich","偶尔，不刻意":"Gelegentlich, nicht gezwungen","偶尔一个，放句尾":"Eines ab und zu, am Ende","基础风格":"Basisstil","亲和友善 · 温和健谈":"Freundlich · warmherzig und gesprächig","专业可靠 · 精确克制":"Professionell · präzise und zurückhaltend","直言不讳 · 直率乐观":"Unverblümt · direkt und optimistisch","天马行空 · 有趣味":"Fantasievoll · verspielt","高效务实 · 简练直白":"Effizient · prägnant","吐槽达人 · 犀利有分寸":"Scharfzüngig · geschmackvoll","亲切程度":"Nähe","减弱":"Weniger","增强":"Mehr","热情程度":"Begeisterung","主动程度":"Initiative","答完就停":"Hören Sie danach auf","有必要才补":"Nur bei Bedarf","主动递一句":"Bieten Sie eine Zeile an","表情符号":"Emoji","亲和友善":"Freundlich","专业可靠":"Professional","直言不讳":"Unverblümt","天马行空":"Fantasievoll","高效务实":"Effizient","吐槽达人":"Scharf","读取失败：":"Lesen fehlgeschlagen: ","（当前是默认值，保存会覆盖）":" (derzeit die Standardeinstellung; beim Speichern wird sie überschrieben)","连不上引擎：":"Kann den Motor nicht erreichen: ","保存中…":"Sparen…","保存被拒":"Speichern abgelehnt","已保存":"Gespeichert","保存":"Speichern","保存失败：":"Speichern fehlgeschlagen: ","用户设定":"Benutzereinstellungen","你怎么被称呼，以及它该怎么认识你、怎么跟你说话。改完保存，下一条消息生效。":"Wie Sie angesprochen werden und wie es Sie kennen und mit Ihnen sprechen soll. Speichern Sie Ihre Änderungen; Sie werden mit der nächsten Nachricht wirksam.","关于你":"Über dich","称呼":"Name","怎么称呼你":"Wie soll es Sie ansprechen?","它该知道的事":"Was es wissen sollte","在做什么、常遇到什么、不喜欢被怎么说话……\n比如：这个 App 是我自己在手机上编译维护的，别给我绕远路的方案。":"Was Sie tun, worauf Sie oft stoßen, wie sehr Sie es nicht mögen, wenn mit Ihnen gesprochen wird … \nZum Beispiel: Ich erstelle und verwalte diese App selbst auf meinem Telefon, also geben Sie mir keine Umwege.","写具体的事，比写形容词有用。":"Konkrete Details sind nützlicher als Adjektive.","说话方式":"Sprechstil","它会读到的话":"Was es lesen wird","下面这段会原样写进提示词，所见即所注入。":"Dieser Text wird wörtlich in die Eingabeaufforderung geschrieben; Was Sie sehen, ist das, was injiziert wird."},"ru":{"亲和友善，温和健谈":"Дружелюбный, теплый и разговорчивый","专业可靠，精确克制":"Профессионально, точно и сдержанно","直言不讳，直率乐观":"Прямой, прямой и оптимистичный","天马行空，有趣味":"Воображаемый и игривый","高效务实，简练直白":"Эффективный, практичный и лаконичный","吐槽达人，犀利但有分寸":"Острый на язык, но со вкусом","偏低":"Низкий","默认":"По умолчанию","偏高":"Высокий","答完就停，不追加建议":"Остановиться после ответа, никаких дополнительных предложений","有必要时才补一句":"Добавляйте строку только при необходимости","答完给判断或下一步，主动递出":"Дайте вердикт или следующий шаг, предлагайте его заранее","尽量不用":"Избегайте, когда это возможно","偶尔，不刻意":"Иногда, не принудительно","偶尔一个，放句尾":"Один время от времени, в конце","基础风格":"Базовый стиль","亲和友善 · 温和健谈":"Дружелюбный · теплый и разговорчивый","专业可靠 · 精确克制":"Профессиональный · точный и сдержанный","直言不讳 · 直率乐观":"Тупой · прямой и оптимистичный","天马行空 · 有趣味":"творческий · игривый","高效务实 · 简练直白":"Эффективный · лаконичный","吐槽达人 · 犀利有分寸":"Острый на язык · вкусный","亲切程度":"Близость","减弱":"Меньше","增强":"Более","热情程度":"Энтузиазм","主动程度":"Инициатива","答完就停":"Остановиться после","有必要才补":"Только в случае необходимости","主动递一句":"Предложить линию","表情符号":"Эмодзи","亲和友善":"Дружелюбно","专业可靠":"Профессиональный","直言不讳":"Тупой","天马行空":"творческий","高效务实":"Эффективный","吐槽达人":"Острый","读取失败：":"Прочитать не удалось: ","（当前是默认值，保存会覆盖）":" (в настоящее время значение по умолчанию; при сохранении оно перезаписывается)","连不上引擎：":"Невозможно добраться до двигателя: ","保存中…":"Сохранение…","保存被拒":"Сохранить отклонено","已保存":"Сохранено","保存":"Сохранять","保存失败：":"Сохранить не удалось: ","用户设定":"Пользовательские настройки","你怎么被称呼，以及它该怎么认识你、怎么跟你说话。改完保存，下一条消息生效。":"Как к вам обращаются, и как оно должно вас знать и говорить с вами. Сохраните изменения; они вступят в силу в следующем сообщении.","关于你":"О вас","称呼":"Имя","怎么称呼你":"Как оно должно относиться к вам?","它该知道的事":"Что он должен знать","在做什么、常遇到什么、不喜欢被怎么说话……\n比如：这个 App 是我自己在手机上编译维护的，别给我绕远路的方案。":"Что вы делаете, с чем часто сталкиваетесь, как вам не нравится, когда с вами разговаривают…\nНапример: я сам создаю и поддерживаю это приложение на своем телефоне, так что не отвлекайте меня.","写具体的事，比写形容词有用。":"Конкретные детали более полезны, чем прилагательные.","说话方式":"Стиль речи","它会读到的话":"Что он будет читать","下面这段会原样写进提示词，所见即所注入。":"Этот текст дословно записывается в подсказку; то, что вы видите, это то, что вводится."},"pt":{"亲和友善，温和健谈":"Amigável, caloroso e falante","专业可靠，精确克制":"Profissional, preciso e contido","直言不讳，直率乐观":"Contundente, direto e otimista","天马行空，有趣味":"Imaginativo e lúdico","高效务实，简练直白":"Eficiente, prático e conciso","吐槽达人，犀利但有分寸":"Língua afiada, mas de bom gosto","偏低":"Baixo","默认":"Padrão","偏高":"Alto","答完就停，不追加建议":"Pare depois de responder, sem sugestões extras","有必要时才补一句":"Adicione uma linha somente quando necessário","答完给判断或下一步，主动递出":"Dê um veredicto ou próximo passo, ofereça-o de forma proativa","尽量不用":"Evite quando possível","偶尔，不刻意":"Ocasionalmente, não forçado","偶尔一个，放句尾":"Um de vez em quando, no final","基础风格":"Estilo básico","亲和友善 · 温和健谈":"Amigável · caloroso e falante","专业可靠 · 精确克制":"Profissional · preciso e contido","直言不讳 · 直率乐观":"Contundente · direto e otimista","天马行空 · 有趣味":"Imaginativo · brincalhão","高效务实 · 简练直白":"Eficiente · conciso","吐槽达人 · 犀利有分寸":"Língua afiada · de bom gosto","亲切程度":"Proximidade","减弱":"Menos","增强":"Mais","热情程度":"Entusiasmo","主动程度":"Iniciativa","答完就停":"Pare depois","有必要才补":"Somente se necessário","主动递一句":"Ofereça uma linha","表情符号":"Emoji","亲和友善":"Amigável","专业可靠":"Profissional","直言不讳":"Cego","天马行空":"Imaginativo","高效务实":"Eficiente","吐槽达人":"Afiado","读取失败：":"Falha na leitura: ","（当前是默认值，保存会覆盖）":" (atualmente o padrão; salvar o substitui)","连不上引擎：":"Não é possível alcançar o motor: ","保存中…":"Salvando…","保存被拒":"Salvar rejeitado","已保存":"Salvo","保存":"Salvar","保存失败：":"Falha ao salvar: ","用户设定":"Configurações do usuário","你怎么被称呼，以及它该怎么认识你、怎么跟你说话。改完保存，下一条消息生效。":"Como você é tratado e como ele deve conhecê-lo e falar com você. Salve suas alterações; eles entram em vigor na próxima mensagem.","关于你":"Sobre você","称呼":"Nome","怎么称呼你":"Como isso deve se dirigir a você?","它该知道的事":"O que deveria saber","在做什么、常遇到什么、不喜欢被怎么说话……\n比如：这个 App 是我自己在手机上编译维护的，别给我绕远路的方案。":"O que você está fazendo, o que você encontra com frequência, como você não gosta que falem com você...\nPor exemplo: eu mesmo construo e mantenho este aplicativo no meu telefone, então não me faça desvios.","写具体的事，比写形容词有用。":"Detalhes concretos são mais úteis que adjetivos.","说话方式":"Estilo de falar","它会读到的话":"O que vai ler","下面这段会原样写进提示词，所见即所注入。":"Este texto é escrito literalmente no prompt; o que você vê é o que é injetado."}};
  function t(k){var d=I18N[LANG]||{};return d[k]!==undefined?d[k]:k;}
  function applyI18n(){
    document.querySelectorAll('[data-i18n]').forEach(function(el){el.textContent=t(el.getAttribute('data-i18n'));});
    document.querySelectorAll('[data-i18n-ph]').forEach(function(el){el.setAttribute('placeholder',t(el.getAttribute('data-i18n-ph')));});
    document.querySelectorAll('[data-i18n-al]').forEach(function(el){el.setAttribute('aria-label',t(el.getAttribute('data-i18n-al')));});
  }
  applyI18n();
  var API='/user-profile/api/profile';
  var F={nickname:'',aboutMe:'',style:'friendly',warmth:'high',energy:'high',proactive:'default',emoji:'high'};
  var STYLE={friendly:t("亲和友善，温和健谈"),professional:t("专业可靠，精确克制"),direct:t("直言不讳，直率乐观"),playful:t("天马行空，有趣味"),efficient:t("高效务实，简练直白"),sharp:t("吐槽达人，犀利但有分寸")};
  var LVL={low:t("偏低"),default:t("默认"),high:t("偏高")};
  var PROACTIVE={low:t("答完就停，不追加建议"),default:t("有必要时才补一句"),high:t("答完给判断或下一步，主动递出")};
  var EMOJI={low:t("尽量不用"),default:t("偶尔，不刻意"),high:t("偶尔一个，放句尾")};

  var FIELDS={
    style:{title:t("基础风格"),opts:[['friendly',t("亲和友善 · 温和健谈")],['professional',t("专业可靠 · 精确克制")],['direct',t("直言不讳 · 直率乐观")],['playful',t("天马行空 · 有趣味")],['efficient',t("高效务实 · 简练直白")],['sharp',t("吐槽达人 · 犀利有分寸")]]},
    warmth:{title:t("亲切程度"),opts:[['low',t("减弱")],['default',t("默认")],['high',t("增强")]]},
    energy:{title:t("热情程度"),opts:[['low',t("减弱")],['default',t("默认")],['high',t("增强")]]},
    proactive:{title:t("主动程度"),opts:[['low',t("答完就停")],['default',t("有必要才补")],['high',t("主动递一句")]]},
    emoji:{title:t("表情符号"),opts:[['low',t("减弱")],['default',t("默认")],['high',t("增强")]]}
  };
  var SHORT={friendly:t("亲和友善"),professional:t("专业可靠"),direct:t("直言不讳"),playful:t("天马行空"),efficient:t("高效务实"),sharp:t("吐槽达人")};
  var TICK='<svg class="tick" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 10.5l4 4 8-9" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  var state=Object.assign({},F);
  function $(id){return document.getElementById(id);}
  function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
  function labelOf(key,v){
    var o=FIELDS[key].opts;
    for(var i=0;i<o.length;i++) if(o[i][0]===v) return o[i][1];
    return v;
  }
  function shortOf(key,v){
    if(key==='style') return SHORT[v]||labelOf(key,v);
    return labelOf(key,v);
  }

  function persona(p){
    var out=[];
    if(p.nickname&&p.nickname.trim())out.push('对方希望被叫作「'+p.nickname.trim()+'」。');
    if(p.aboutMe && p.aboutMe.trim()){
      out.push('');
      out.push('关于他（这是你要记住的）：');
      out.push(p.aboutMe.trim());
    }
    out.push('');
    out.push('说话基调：'+(STYLE[p.style]||STYLE.friendly)+'。');
    out.push('- 亲切程度：'+LVL[p.warmth]+'。'+(p.warmth==='high'?'用「你」「咱们」，不用「您」。':p.warmth==='low'?'保持专业距离，少用亲昵称呼。':'自然即可。'));
    out.push('- 热情程度：'+LVL[p.energy]+'。'+(p.energy==='high'?'愿意多说一句，但不堆感叹号。':p.energy==='low'?'只说必要的话，不扩写。':'按内容需要。'));
    out.push('- 主动程度：'+(PROACTIVE[p.proactive]||PROACTIVE.default)+'。');
    out.push('- 表情符号：'+(EMOJI[p.emoji]||EMOJI.default)+'。');
    out.push('- 不确定就说不确定；不总结、不喊口号、不反问「还需要什么」。');
    return out.join('\\n');
  }

  function syncPills(p){
    var pills=document.querySelectorAll('.pill');
    for(var i=0;i<pills.length;i++){
      var k=pills[i].getAttribute('data-key');
      var v=p[k];
      pills[i].setAttribute('data-v',v);
      pills[i].querySelector('.v').textContent=shortOf(k,v);
    }
  }

  function grow(){
    var t=$('aboutMe');
    t.style.height='auto';
    // 高度上限锁死：空内容或 WebView 把 scrollHeight 算大时，也不会把整页撑开
    t.style.height=Math.min(208,Math.max(116,t.scrollHeight||0))+'px';
    var n=(t.value||'').length;
    var c=$('count');
    c.textContent=n+' / 500';
    c.className='count'+(n>=450?' near':'');
  }

  function paint(){
    state.nickname=$('nickname').value;
    state.aboutMe=$('aboutMe').value;
    syncPills(state);
    $('preview').textContent=persona(state);
    grow();
    return state;
  }

  function fill(p){
    state=Object.assign({},F,p);
    $('nickname').value=state.nickname||'';
    $('aboutMe').value=state.aboutMe||'';
    paint();
  }

  /* ── 抽屉 ── */
  var curKey=null, lastFocus=null;
  function openSheet(key){
    curKey=key;
    var f=FIELDS[key];
    $('sheetTitle').textContent=f.title;
    var html='';
    for(var i=0;i<f.opts.length;i++){
      var o=f.opts[i];
      var on=(state[key]===o[0])?'true':'false';
      html+='<button class="opt" data-v="'+o[0]+'" aria-selected="'+on+'"><span>'+esc(o[1])+'</span>'+TICK+'</button>';
    }
    $('opts').innerHTML=html;
    $('scrim').classList.add('on');
    $('sheet').classList.add('on');
    lastFocus=document.activeElement;
    var sel=$('opts').querySelector('.opt[aria-selected="true"]');
    if(sel) setTimeout(function(){ sel.focus({preventScroll:true}); },60);
  }
  function closeSheet(){
    $('scrim').classList.remove('on');
    $('sheet').classList.remove('on');
    curKey=null;
    if(lastFocus && lastFocus.focus) lastFocus.focus({preventScroll:true});
  }

  $('opts').addEventListener('click',function(ev){
    var b=ev.target.closest('.opt');
    if(!b||!curKey) return;
    state[curKey]=b.getAttribute('data-v');
    paint();
    closeSheet();
  });
  $('scrim').addEventListener('click',closeSheet);
  $('sheet').addEventListener('click',function(ev){ if(ev.target.id==='sheet') closeSheet(); });
  document.addEventListener('keydown',function(ev){
    if(ev.key==='Escape' && curKey) closeSheet();
  });

  var pills=document.querySelectorAll('.pill');
  for(var i=0;i<pills.length;i++){
    (function(p){
      p.addEventListener('click',function(){ openSheet(p.getAttribute('data-key')); });
    })(pills[i]);
  }

  $('nickname').addEventListener('input',paint);
  $('aboutMe').addEventListener('input',paint);

  function boot(){
    fetch(API,{cache:'no-store'}).then(function(r){return r.json();}).then(function(p){
      if(p && p._error){
        $('err').innerHTML='<div class="err">'+t('读取失败：')+esc(p._error)+t('（当前是默认值，保存会覆盖）')+'</div>';
      }
      fill(p||F);
    }).catch(function(e){
      $('err').innerHTML='<div class="err">'+t('连不上引擎：')+esc(e&&e.message||e)+'</div>';
      fill(F);
    });
  }

  $('save').addEventListener('click',function(){
    var btn=this; paint();
    btn.disabled=true; btn.textContent=t("保存中…"); btn.className='';
    fetch(API,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(state)})
      .then(function(r){ if(!r.ok) throw new Error('HTTP '+r.status); return r.json(); })
      .then(function(res){
        if(!res.ok) throw new Error(t("保存被拒"));
        $('err').innerHTML='';
        fill(res.profile);
        btn.textContent=t("已保存"); btn.className='done'; btn.disabled=true;
        setTimeout(function(){ btn.textContent=t("保存"); btn.className=''; btn.disabled=false; },1500);
      })
      .catch(function(e){
        $('err').innerHTML='<div class="err">'+t('保存失败：')+esc(e&&e.message||e)+'</div>';
        window.scrollTo({top:0,behavior:'smooth'});
        btn.textContent=t("保存"); btn.disabled=false;
      });
  });

  boot();
})();
</script>
</body>
</html>`;

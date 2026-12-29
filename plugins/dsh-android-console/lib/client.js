/**
 * dsh-android-console —— 客户端半边：DSH 设置里的安卓设置二级页
 *
 * 给每个安卓功能一个独立的设置入口（模型分工 / 系统权限 / 插件开关 / 语音 /
 * 生活助理 / 本地知识库 / 局域网协同 / 备份与迁移 / 日志 / 安全模式 / 自建环境 /
 * 关于），另外注册文档预览与桌宠两个入口。
 *
 * 动作怎么落地：需要系统能力的动作经 `window.dshshell.ctlAct(id, arg)` 回到壳里执行，
 * 状态经 `window.dshshell.ctlState()` 取回（JSON 字符串）；语音 / 生活 / 知识库 /
 * 局域网 / 文档预览另有 node 侧 HTTP API。在桌面浏览器里没有这条桥，页面会明确说明，
 * 而不是白屏或假装成功。
 *
 * 只用两个外部模块：react 与 @deepseek-ai/dsh-client-ui-primitives。
 */
window.__ModuleLoader__.load({
  id: 'dsh-android-console',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });

    const NS = 'dsh-android-console';
    /** 中文原文即 key：zh 不需要词典（缺词回落成 key 本身），只维护 en。 */
    const en = {
 "引擎起不来、或者怀疑某个插件把配置写坏了，用它排除：先用最保守的配置把引擎拉起来，能起来就说明问题在配置层，不是内核坏了。": "Use this when the engine will not start or a plugin is suspected of breaking the config: bring the engine up on the most conservative config. If it starts, the problem is in the config layer, not the kernel.",
 "现在": "Now",
 "当前是正常启动": "Currently a normal start",
 "引擎正跑在出厂配置上，你装的插件和改过的 patch 都没生效。": "The engine is running on the factory config; the plugins you installed and the patches you edited are not active.",
 "引擎跑在你自己的配置上。怀疑配置坏了的时候，从这里进一次安全模式。": "The engine is running on your own config. When you suspect the config is broken, start safe mode from here.",
 "它动了什么，没动什么": "What it touches, what it keeps",
 "动的只有用户层配置": "Only the user-layer config is touched",
 "用户层旁置只涉及 profile 里的 cordis.patch.yml 这一份：插件注册、自己加的技能、改过的 patch 都记在这里。旁置之后，引擎回到出厂配置。": "Setting the user layer aside touches one file: cordis.patch.yml in the profile. Plugin registrations, skills you added and patches you edited all live there. Once set aside, the engine falls back to the factory config.",
 "会话、账号、设置原封不动": "Sessions, accounts and settings stay untouched",
 "历史会话、模型凭据、设置项各自存在别的文件里，安全模式不碰。所以进去之后旧对话还在，只是插件和自定义通道暂时不出现。": "Chat history, model credentials and settings live in other files that safe mode never touches. Old conversations stay available; only plugins and custom channels are temporarily absent.",
 "旁置不等于删除：原文件会改名留一份带时间后缀的副本。退出安全模式时还回去；万一找不回来，用「备份与迁移」里的备份还原。": "Setting it aside is not deleting it: the file is renamed to a timestamped copy. Exiting safe mode restores it. If it cannot be recovered, restore from Backup &amp; Migration.",
 "搜关键字，比如 AGENT-TURN-ERROR": "Search, e.g. AGENT-TURN-ERROR",
 "只看错误": "Errors only",
 "滤框架日志": "Hide framework logs",
 " 行": " lines",
 "跟随": "Follow",
 "读取中…": "Loading…",
 "刷新": "Refresh",
 "这个环境没有 fetch": "No fetch in this environment",
 "没有匹配的日志": "No matching log lines",
 "共 {total} 行 · 命中 {matched} · 显示 {shown}": "{total} lines total · {matched} matched · {shown} shown",
 " · 折叠框架日志 {n} 行": " · {n} framework lines folded",
 " · 另有 {n} 条模型轮询失败": " · {n} model-listing retries failed",
 "内嵌查看不可用：": "Inline viewer unavailable: ",
 "（引擎重启后才会挂上这个接口；下面三个按钮始终可用）": " (the endpoint appears after an engine restart; the three buttons below always work)",
 "上面是内嵌查看器：能搜、能按级别筛、能盯着最新几行。下面三个按钮走系统：在独立查看器里打开全文、走系统分享、清空重来。清空不影响正在运行的引擎。": "The inline viewer above can search, filter by level and follow the newest lines. The three buttons below go through the system: open the full text in a separate viewer, share it, or clear it. Clearing does not affect the running engine.",
 "window.dshinput 缺失": "window.dshinput is missing",
 "window.__DSH_INPUT_TOKEN 未注入": "window.__DSH_INPUT_TOKEN was not injected",
 "宿主没给 inputActions": "The host did not provide inputActions",
 "会话未就绪 sessionId=undefined": "Session not ready: sessionId=undefined",
 "⚠ 分享桥未就绪：": "⚠ Share bridge not ready: ",
 "重新加载页面": "Reload the page",
 "收到分享": "Share received",
 " · 待处理 ": " · pending ",
 " 条": " item(s)",
 "副本：": "Copy: ",
 "正在接收…": "Receiving…",
 "清理收件箱": "Clear inbox",
 "加入草稿": "Add to draft",
 "忽略": "Ignore",
 "聊天已切换，分享仍保留在收件箱": "Chat switched; the share stays in the inbox",
 "（另有 ": " (",
 " 条待处理）": " more pending)",
 "，副本已存到 ": ", copy saved to ",
 "收到分享：": "Share received: ",
 "读不到安装状态：": "Cannot read install state: ",
 "启动下载失败：": "Failed to start download: ",
 "正在读取…": "Loading…",
 "已安装 v": "Installed v",
 "（占用 ": " (using ",
 "正在下载 ": "Downloading ",
 "正在解压…": "Extracting…",
 "安装失败：": "Install failed: ",
 "未知错误": "Unknown error",
 "未安装": "Not installed",
 "文档预览组件": "Document preview component",
 "docx / xlsx / pptx 的预览需要一个 LibreOffice 引擎（下载约 48MB，装好后占约 150MB）。它不随安装包分发，用到再装；装好立即生效，不用重启。不装只影响这几种文档的预览，其它功能不受影响。": "Previewing docx / xlsx / pptx needs a LibreOffice engine (about 48MB to download, about 150MB installed). It is not bundled with the App; install it on demand. It takes effect immediately without a restart. Skipping it only affects previews for these formats.",
 "正在启动…": "Starting…",
 "下载并安装（约 48MB）": "Download and install (~48MB)",
 "我在。": "I am here.",
 "别戳，痒。": "Stop poking, that tickles.",
 "慢慢来，不着急。": "Take your time, no rush.",
 "写完这段就歇会儿。": "Take a break after this part.",
 "今天也一起加油。": "Let us do our best today too.",
 "记得喝水。": "Remember to drink water.",
 "这个 bug 会怕你的。": "This bug is afraid of you.",
 "摸鱼也是正经事。": "Slacking off is legitimate work too.",
 "嗯……让我想想。": "Hmm… let me think.",
 "你忙，我就在旁边。": "You work; I will stay right here.",
 "我是阴阳鱼。按住我可以拖到别处。": "I am Yin-Yang Fish. Hold me to drag me elsewhere.",
 "阴阳鱼：点一下互动，按住拖动": "Yin-Yang Fish: tap to interact, hold to drag",
 "请求超时": "Request timed out",
 "悬浮窗还没启动，先点「召回桌宠」。": "The overlay is not running yet. Tap \"Recall pet\" first.",
 "连不上 App 本地桥，刷新页面再试。": "Cannot reach the App local bridge. Refresh the page and try again.",
 "动作没有成功，再点一次试试。": "The action did not succeed. Tap once more.",
 "状态读取失败": "Failed to read status",
 "连不上 App 本地桥（127.0.0.1:3081）": "Cannot reach the App local bridge (127.0.0.1:3081)",
 "动作失败": "Action failed",
 "已生效。": "Applied.",
 "桌宠已收起。": "Pet hidden.",
 "桌宠已召回，正在当前界面显示。": "Pet recalled and now showing on this screen.",
 "桌宠面板已打开。": "Pet panel opened.",
 "流体云已开启。": "Fluid cloud enabled.",
 "流体云已关闭。": "Fluid cloud disabled.",
 "悬浮屏预览已开启。": "Virtual screen preview enabled.",
 "悬浮屏预览已关闭。": "Virtual screen preview disabled.",
 "状态已刷新。": "Status refreshed.",
 "检测中…": "Checking…",
 "未连接": "Not connected",
 "未运行": "Not running",
 "在线": "Online",
 "已隐藏": "Hidden",
 "状态读不到：": "Cannot read status: ",
 "改完立即生效。点「召回桌宠」会取消贴边半藏，直接把它叫到当前界面；状态每 5 秒自动刷新。": "Changes apply immediately. \"Recall pet\" cancels the edge-docking and brings it to this screen; status refreshes every 5 seconds.",
 "悬浮窗现在没开：打开「显示桌宠」或点「召回桌宠」即可。": "The overlay is off. Turn on \"Show pet\" or tap \"Recall pet\".",
 "阴阳鱼": "Yin-Yang Fish",
 "轻点 → 台词": "Tap → line",
 "点台词 → 面板": "Tap line → panel",
 "长按 → 说话": "Hold → speak",
 "桌宠设置": "Pet settings",
 "显示桌宠": "Show pet",
 "在桌面和其他应用上显示整只阴阳鱼（蓝鲸=DeepSeek，黑鲸=Harness）。点一下互动，按住拖动；分离/合一/循环三种形态由悬浮窗面板切换；关掉即收起悬浮窗。": "Show the whole Yin-Yang Fish over the launcher and other apps (blue whale = DeepSeek, black whale = Harness). Tap to interact, hold to drag; switch among separated, merged, and loop forms from the overlay panel. Turning it off hides the overlay.",
 "流体云": "Fluid cloud",
 "AI 回复时把一张卡片飘到桌宠旁边；通知栏按钮也能开关。": "Float a card next to the pet when the AI replies; the notification button toggles it too.",
 "悬浮屏预览": "Virtual screen preview",
 "把虚拟屏画面实时缩到桌宠上看，适合盯自动化在做什么。": "Mirror the virtual screen onto the pet in real time, handy for watching automation run.",
 "召回中…": "Recalling…",
 "召回桌宠": "Recall pet",
 "打开中…": "Opening…",
 "打开桌宠面板": "Open pet panel",
 "刷新中…": "Refreshing…",
 "刷新状态": "Refresh status",
 "sessions.selectModel 不可用": "sessions.selectModel is unavailable",
 "切换失败": "Switch failed",
 "文档预览": "Document preview",
 "分享到货提示": "Share arrival toast",
 "桌宠": "Pet",
 "最新一条": "Newest",
 "最旧一条": "Oldest",
 "最多 2.5 秒空白": "Up to 2.5s of silence",
 "需要在本应用内使用": "Must be used inside this App",
 "小鲸鱼,DeepSeek": "Whale,DeepSeek",
 "星蓝 · 官方女声": "Star Blue · official female",
 "官方/自然/沉稳": "official / natural / calm",
 "潮汐 · 官方男声": "Tide · official male",
 "官方/低沉/叙事": "official / low / narrative",
 "自定义模型": "Custom model",
 "填自己的 URL / Key / 模型名": "Fill in your own URL / Key / model name",
 "确认": "Confirm",
 "关闭": "Close",
 "取消": "Cancel",
 "确定": "OK",
 "前端 UI 与审美": "Frontend UI and aesthetics",
 "界面设计、交互细节、视觉打磨和前端实现": "Interface design, interaction details, visual polish and frontend implementation",
 "需求拆解、方案取舍、写清验收标准": "Requirement breakdown, option trade-offs, and clear acceptance criteria",
 "发行包审计": "Release package audit",
 "发行包安全/权限/门禁/隐私独立审计，不给实现方背书": "Independent audit of release-package security, permissions, gates and privacy; does not endorse the implementer",
 "后端与复杂编码": "Backend and complex coding",
 "服务端、数据链路、疑难排错和复杂仓库修改": "Server side, data pipelines, hard debugging and large repo changes",
 "需求分析与拆解": "Requirement analysis and breakdown",
 "临时把本会话切到 Kimi max 拆需求，拆完切回；日常需求分析用子代理跑": "Temporarily switch this session to Kimi max to break down requirements, then switch back; use a subagent for routine analysis",
 "中文长文与翻译": "Long-form Chinese and translation",
 "中文长文、翻译和文档改写；不做需求或生活常识终审": "Long Chinese text, translation and document rewriting; no final review of requirements or common sense",
 "Go · Qwen 默认档": "Go · Qwen default tier",
 "测试与第二遍查错": "Testing and second-pass review",
 "测试用例、静态查错和代码复检；不派读图任务": "Test cases, static checks and code re-review; no image-reading tasks",
 "日常工作": "Daily work",
 "日常问答、常规脚本、文档和一般工具任务": "Everyday Q&A, routine scripts, docs and general tool tasks",
 "轻量与重复任务": "Light and repetitive tasks",
 "取数、转格式、摘要、分类和批量重复任务": "Data extraction, format conversion, summaries, classification and batch repetitive tasks",
 "尚未读取": "Not read yet",
 "模型服务还在启动，稍后点“刷新状态”重试": "The model service is still starting; tap \"Refresh status\" in a moment",
 "诊断失败 ": "Diagnosis failed ",
 "读不到模型服务：sessions=": "Cannot read the model service: sessions=",
 "，模型目录=": ", model catalog=",
 "当前会话": "Current session",
 "有多个会话在主视图，请先打开一个会话。": "Several sessions are open in the main view; open one first.",
 "目标会话已离开主视图，请重新打开后再切换。": "The target session left the main view; reopen it and switch again.",
 "DeepSeek 官方已暂停使用。": "DeepSeek official is currently suspended.",
 "目标模型不在当前目录中，请刷新后再试。": "The target model is not in the current catalog; refresh and try again.",
 "该模型未提供此思考档位，请重新选择。": "This model does not offer that reasoning tier; pick another.",
 "当前已使用此配置。": "This configuration is already active.",
 "模型切换未成功": "Model switch did not succeed",
 "已切换为 ": "Switched to ",
 "，后续请求使用新配置。": "; later requests use the new configuration.",
 "模型分工": "Model roles",
 "按任务手动选模型。当前页面只操作正在打开的会话，切换时也会更新引擎默认模型。": "Pick a model per task. This page only affects the session that is open, and switching also updates the engine default model.",
 "当前使用": "In use",
 " · 思考深度 ": " · reasoning depth ",
 "模型默认": "model default",
 "先打开一个会话，再进入模型分工": "Open a session first, then open Model roles",
 "修改角色：": "Edit role: ",
 "厂商 (provider)": "Provider",
 "模型 id": "Model id",
 " · 档位 ": " · tier ",
 "思考深度": "Reasoning depth",
 "保存": "Save",
 "恢复默认": "Restore default",
 "按任务选择": "Pick by task",
 "已暂停": "Suspended",
 "使用中": "In use",
 "暂不使用": "Not in use",
 "目录中不可用": "Unavailable in catalog",
 "已选定": "Selected",
 "选择此角色": "Use this role",
 "更换模型": "Change model",
 "本次配置": "This configuration",
 "目标模型": "Target model",
 "保持当前档位 / 模型默认": "Keep current tier / model default",
 "此模型未声明思考档位，使用模型默认值。": "This model declares no reasoning tiers; the model default applies.",
 "正在切换…": "Switching…",
 "应用配置": "Apply configuration",
 "回到上一次配置": "Back to the previous configuration",
 "保持当前模型": "Keep the current model",
 "参考倍率来自既有角色配置，可能变化，也不是每条消息的实际价格。模型目录可用不代表账户有余额；此页不发起付费试聊。": "Reference multipliers come from existing role configuration, may change, and are not the actual price of each message. A model being available does not mean the account has balance; this page does not start paid trials.",
 "日常与重复任务中的 DeepSeek 走 dp 中继，不使用 DeepSeek 官方余额。切换模型会把当前对话上下文交给对应服务。": "DeepSeek for daily and repetitive tasks goes through the dp relay and does not use the official DeepSeek balance. Switching models hands the current conversation context to the corresponding service.",
 "应用模型配置": "Apply model configuration",
 "，思考深度 ": ", reasoning depth ",
 "周日": "Sun",
 "周一": "Mon",
 "周二": "Tue",
 "周三": "Wed",
 "周四": "Thu",
 "周五": "Fri",
 "周六": "Sat",
 "年": "Y",
 "月": "M",
 "日 ": "D ",
 "（今天）": " (today)",
 "（昨天）": " (yesterday)",
 "读取失败（HTTP ": "Read failed (HTTP ",
 "消费": "Spending",
 "自动记账": "Auto bookkeeping",
 "全部账目": "All entries",
 "正在读取全部账目…": "Loading all entries…",
 "暂时无法读取账目，请重试。": "Cannot read entries right now; try again.",
 "自动记账 + 手工补录的全部流水，按天倒序。共 ": "All flows from auto bookkeeping plus manual entries, newest day first. Total ",
 " 笔：支出 ¥": " entries: spent ¥",
 "，收入 ¥": ", received ¥",
 "读取失败：": "Read failed: ",
 "这里还没有账目。": "No entries here yet.",
 "已加载合计 · 支出 ": "Loaded so far · spent ",
 " 收入 ": " received ",
 "加载中…": "Loading…",
 "重试读取": "Retry",
 "加载更多（还有 ": "Load more (",
 " 笔）": " left)",
 "你好！我是 DeepSeek 智能语音分身，随时为您服务。": "Hello! I am the DeepSeek voice companion, at your service.",
 "这一页通过手机壳的桥（dshshell）执行解压 / 起引擎 / 授权等动作；桌面浏览器里没有这条通道。": "This page uses the shell bridge (dshshell) to extract, start the engine and grant permissions; a desktop browser has no such channel.",
 "进入模型分工": "Open Model roles",
 "授予权限": "Grant permission",
 "root / Shizuku 二选一即可（root 优先）。root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；设备没 root 时这一项显示": "Either root or Shizuku is enough (root preferred). root can only be granted to this App by you in a root manager (Magisk / KernelSU); on a device without root this item shows",
 "管理": "Manage",
 "去授权": "Authorize",
 "AI 工作区（可选）": "AI workspace (optional)",
 "未设置（AI 文件操作在内部目录）": "Not set (AI file operations stay in the internal directory)",
 "选择": "Choose",
 "更改": "Change",
 "插件": "Plugins",
 "关掉的插件不加载：工具不进 AI 的工具表，也少占上下文。改动在重启引擎后生效。": "Disabled plugins do not load: their tools stay out of the AI tool table and take less context. Changes take effect after restarting the engine.",
 "重启引擎": "Restart engine",
 "插件的加载与关闭要重启引擎才生效。": "Loading and disabling plugins takes effect only after restarting the engine.",
 "正在重启引擎…": "Restarting the engine…",
 "重启引擎生效": "Restart the engine to apply",
 "自建环境": "Self-build environment",
 "正在安装，请保持网络与前台。": "Installing; keep the network on and the App in the foreground.",
 "取消安装": "Cancel install",
 "重新安装自建环境": "Reinstall self-build environment",
 "下载并安装自建环境": "Download and install self-build environment",
 "重新安装 / 修复自建环境？": "Reinstall / repair the self-build environment?",
 "开始下载并安装自建环境？": "Start downloading and installing the self-build environment?",
 "（约 193MB，保持前台与网络）": " (about 193MB; keep it in the foreground with network)",
 "已开始下载安装…": "Download started…",
 "用 ": "Use ",
 " 重新安装 / 修复": " to reinstall / repair",
 "从 ": "Download from ",
 " 下载安装": " and install",
 "正在查询…": "Checking…",
 "重新查询两个仓库": "Re-check both repositories",
 "查询两个仓库": "Check both repositories",
 "（由 App 指定）": " (set by the App)",
 "当前：": "Current: ",
 "从应用私有目录加载 · 切换会重启一次引擎": "Loaded from the app private directory · switching restarts the engine once",
 "从 APK 的 payload/dshroot 加载 · 永远兜底": "Loaded from the APK payload/dshroot · always the fallback",
 "（使用中）": " (in use)",
 "切换到 ": "Switch to ",
 "切换中，引擎会重启…": "Switching; the engine restarts…",
 "切换": "Switch",
 "已删除": "Deleted",
 "删除": "Delete",
 "已安装": "Installed",
 "先校验 sha256，再解压到应用私有目录（约十几秒到一分钟），不会重启引擎。": "Verify sha256, then extract into the app private directory (tens of seconds to a minute); the engine is not restarted.",
 "安装中…": "Installing…",
 "安装": "Install",
 "可安装": "Installable",
 "目录：": "Directory: ",
 "已回退，下次启动引擎生效": "Fell back; takes effect on the next engine start",
 "语音交互与 TTS 调音台": "Voice interaction and TTS mixer",
 "全能语音中枢：支持端侧低功耗语音唤醒、多模型超自然 TTS 音色调优、一句话连贯问答与小鲸鱼悬浮球对讲。": "All-in-one voice hub: on-device low-power wake word, multi-model natural TTS tuning, one-shot Q&A and walkie-talkie via the whale ball.",
 "⚡ 语音唤醒与识别 (Wake-up & STT)": "⚡ Wake word and speech recognition (Wake-up & STT)",
 "语音热词唤醒": "Wake word",
 "🟢 待命监听中 · 喊出唤醒词自动开麦（支持一句话直达）": "🟢 Listening · say the wake word to open the mic (one-shot supported)",
 "已关闭（更省电，仍可通过长按悬浮球或耳机按键随时唤醒）": "Off (saves power; still wakeable by holding the floating ball or a headset button)",
 "自定义唤醒词": "Custom wake word",
 "当前唤醒词：": "Current wake word: ",
 "（支持同音字与拼音智能容错）": " (homophones and pinyin are tolerated)",
 "请输入自定义唤醒词（支持多个，逗号隔开）：": "Enter a custom wake word (several allowed, comma separated):",
 "修改": "Edit",
 "唤醒交互模式": "Wake interaction mode",
 "双步交互：喊唤醒词 ➔ 叮~ 冒泡提示 ➔ 等待您说指令": "Two-step: say the wake word ➔ ding ➔ wait for your command",
 "一句话直达：一口气说「小鲸鱼 帮我查天气」连贯执行（推荐）": "One-shot: say \"Whale, check the weather\" in one breath (recommended)",
 "一句话直达": "One-shot",
 "双步等待": "Two-step",
 "🔊 TTS 语音模型与音色调音台": "🔊 TTS models and voice mixer",
 "自动朗读": "Auto read aloud",
 "开启后助手每条回复自动朗读；关掉就完全安静": "Read every assistant reply aloud; turn it off for complete silence",
 "开启": "On",
 "TTS 播报引擎": "TTS engine",
 "官方接口或你自己的模型，两条都真能出声": "The official endpoint or your own model; both really produce audio",
 "DeepSeek 官方": "DeepSeek official",
 "官方音色（点击切换）": "Official voices (tap to switch)",
 "已切换音色：": "Voice switched: ",
 "播报语速": "Speaking rate",
 "当前倍速：": "Current rate: ",
 "x（标准为 1.0x）": "x (1.0x is standard)",
 "0.8x 舒缓": "0.8x slow",
 "1.0x 标准": "1.0x standard",
 "1.25x 快速": "1.25x fast",
 "1.5x 极速": "1.5x fastest",
 "⚙️ 云端 TTS / 中转站 API 配置": "⚙️ Cloud TTS / relay API configuration",
 "支持 OpenAI、CosyVoice、豆包TTS、FishSpeech 等兼容接口": "Works with OpenAI-compatible endpoints such as CosyVoice, Doubao TTS and FishSpeech",
 "API 地址，如 https://api.openai.com/v1/audio/speech": "API URL, e.g. https://api.openai.com/v1/audio/speech",
 "API Key (sk-...)，留空默认使用系统环境变量": "API Key (sk-...); leave blank to use the system environment variable",
 "模型名称，如 tts-1 / cosyvoice-v1 / doubao-tts": "Model name, e.g. tts-1 / cosyvoice-v1 / doubao-tts",
 "音色名（可选，照你的模型文档填，如 alloy / zh_female_1）": "Voice name (optional; follow your model docs, e.g. alloy / zh_female_1)",
 "拉到 ": "Fetched ",
 " 个音色": " voices",
 "没拉到音色，手填就行": "No voices fetched; just type one",
 "🔄 拉取音色列表": "🔄 Fetch voice list",
 "已选音色：": "Selected voice: ",
 "🎧 实时试听与对讲调音 (Live Audition)": "🎧 Live audition and tuning",
 "🎵 试听文案与声音测试": "🎵 Sample text and sound test",
 "输入试听文案...": "Enter sample text...",
 "正在生成并播报语音…": "Generating and playing audio…",
 "正在播报…": "Speaking…",
 "🎵 试听当前音色": "🎵 Audition current voice",
 "已播放提示音": "Prompt sound played",
 "🔔 提示音": "🔔 Prompt sound",
 "已开麦收音": "Mic is open",
 "🎤 实时开麦": "🎤 Open mic",
 "💡 提示：按蓝牙耳机播放/暂停键，或长按桌宠小鲸鱼悬浮球，也可一键唤醒语音对讲。": "💡 Tip: press play/pause on a Bluetooth headset, or hold the whale ball, to wake voice chat.",
 "智能生活助理": "Smart life assistant",
 "全自动无感感知：短信/通知验证码自动提取写入剪贴板、微信/支付宝/银行动账自动记账、快递取件码聚合与定时任务调度。": "Fully automatic sensing: extract verification codes from SMS and notifications into the clipboard, book WeChat/Alipay/bank transactions, aggregate parcel pickup codes and schedule tasks.",
 "生活助理守护进程：运行中": "Life assistant daemon: running",
 "生活助理守护进程：未运行": "Life assistant daemon: not running",
 "正在实时监听系统通知流，自动提取验证码、记账与包裹": "Listening to the system notification stream for codes, transactions and parcels",
 "启动后可在后台自动感知通知并写入剪贴板与记账数据库": "Once started it senses notifications in the background and writes them to the clipboard and ledger",
 "正在重启守护进程…": "Restarting the daemon…",
 "重启": "Restart",
 "已停止守护进程": "Daemon stopped",
 "停止": "Stop",
 "正在启动守护进程…": "Starting the daemon…",
 "启动守护": "Start daemon",
 "🌟 情境模式与每日简报": "🌟 Context modes and daily briefings",
 "正在生成晨间生活早报…": "Generating the morning briefing…",
 "早报已生成并推送系统通知": "Morning briefing generated and pushed as a notification",
 "☀️ 晨间早报": "☀️ Morning briefing",
 "正在生成晚间收支复盘…": "Generating the evening review…",
 "复盘已生成并推送系统通知": "Review generated and pushed as a notification",
 "🌙 晚间复盘": "🌙 Evening review",
 "早晨汇总包裹与记账预算，夜间复盘今日开销流水与未取提醒": "Summarize parcels and budgets in the morning; review today spending and unclaimed items at night",
 "📦 待取快递包裹 (": "📦 Parcels to collect (",
 "件)": ")",
 "正在扫描历史通知…": "Scanning past notifications…",
 "扫描通知": "Scan notifications",
 "🎉 暂无待取包裹，所有快递都已取完！": "🎉 No parcels waiting; everything is collected!",
 "快递": "Parcel",
 "快递驿站/柜": "Parcel station / locker",
 "已标记取件完成": "Marked as collected",
 "已取": "Collected",
 "💰 今日记账与消费流水": "💰 Today bookkeeping and spending",
 "支出: ": "Spent: ",
 "  收入: ": "  Received: ",
 "账户余额：": "Account balance: ",
 "账户": "Account",
 "本月净收入 ": "Net income this month ",
 "本月净支出 ": "Net spending this month ",
 " · 支出 ¥": " · spent ¥",
 " / 收入 ¥": " / received ¥",
 "今日暂无新记账记录。收到微信/支付宝/银行支付通知时将自动记账。": "No new entries today. Transactions are booked automatically when WeChat/Alipay/bank payment notifications arrive.",
 "今日还有 ": "Also today: ",
 " 笔未显示（进「全部账目」看）": " more entries hidden (open \"All entries\")",
 "全部账目（共 ": "All entries (",
 " 笔）›": ") ›",
 "📱 最近验证码": "📱 Recent codes",
 "收到自动复制进剪贴板": "Auto-copied to the clipboard when received",
 "暂无最近验证码记录。": "No recent codes.",
 "短信验证码": "SMS code",
 "验证码已复制": "Code copied",
 "复制": "Copy",
 "⏰ 定时任务 (": "⏰ Scheduled tasks (",
 "项)": ")",
 "生活助理任务读取失败: ": "Failed to read life assistant tasks: ",
 "暂无等待触发的任务。": "No pending tasks.",
 "App 闹钟": "App alarm",
 "生活助理": "Life assistant",
 "每天": "Every day",
 "每 ": "Every ",
 " 分钟": " min",
 "一次性": "Once",
 "等待触发": "Pending",
 " · 下次: ": " · next: ",
 "正在执行生活助理任务…": "Running life assistant task…",
 "立即执行": "Run now",
 "取消请求已提交": "Cancel request submitted",
 "删除定时任务": "Delete scheduled task",
 "确定删除 App 闹钟任务「": "Delete the App alarm task \"",
 "」？会从任务列表里移除。注意：已经注册进系统的闹钟在老版本 App 上撤不掉，可能仍触发最后一次。": "\"? It is removed from the list. Note: an alarm already registered with the system cannot be revoked by older App versions and may still fire once.",
 "确定永久删除生活助理任务「": "Permanently delete the life assistant task \"",
 "」？删除后不会再触发，也无法从界面恢复。": "\"? It will never fire again and cannot be restored from the UI.",
 "已删除任务: ": "Deleted task: ",
 "最近执行记录 (": "Recent runs (",
 "暂无 App 闹钟执行记录。": "No App alarm runs yet.",
 "取消 = 暂停（阻止后续触发，已开始的会继续）；删除 = 从列表永久移除。App 闹钟任务的登记行会被清掉，但老版本 App 里已注册进系统的闹钟撤不掉，可能仍触发最后一次。": "Cancel = pause (blocks future triggers; already-started ones continue); Delete = remove permanently. The App alarm registration row is cleared, but an alarm already registered with the system by older App versions cannot be revoked and may still fire once.",
 "系统权限": "System permissions",
 "本地知识库": "Local knowledge base",
 "局域网协同": "LAN collaboration",
 "本地知识库与全域检索": "Local knowledge base and global search",
 "零 Token 开销端侧语义检索：全域扫描手机 Download / Documents 目录文档，支持随时快速剪藏笔记并实时构建倒排索引。": "Zero-token on-device semantic search: scans documents under Download / Documents, and supports quick clips that build an inverted index in real time.",
 "🔍 本地全域秒级检索": "🔍 Local instant search",
 "输入问题、代码关键词或文档标题...": "Enter a question, code keyword or document title...",
 "检索中…": "Searching…",
 "搜索": "Search",
 "未找到相关匹配段落。": "No matching passages found.",
 "📝 随手剪藏 (Quick Clip)": "📝 Quick clip",
 "笔记/剪藏标题 (如: 关键配置备份)": "Note / clip title (e.g. key config backup)",
 "粘贴网页摘录、代码片段或备忘事项...": "Paste a web excerpt, code snippet or memo...",
 "剪藏成功并已自动建立索引！": "Clipped and indexed automatically!",
 "剪藏失败: ": "Clip failed: ",
 "保存并索引": "Save and index",
 "📚 已建索引库 (": "📚 Indexed libraries (",
 " 个)": ")",
 "暂无已构建知识库。": "No knowledge base built yet.",
 "文件: ": "Files: ",
 " 个 · 切片: ": " · chunks: ",
 "局域网协同与隔空投送": "LAN collaboration and AirDrop",
 "局域网访问": "LAN access",
 "已开启 · 引擎绑 ": "On · engine bound to ",
 " · 同网段浏览器可直连": " · browsers on the same subnet can connect",
 "已关闭 · 只有手机自己能打开。开启会重启引擎（几秒）": "Off · only the phone itself can connect. Enabling restarts the engine (a few seconds)",
 "已开启，引擎重启中…": "Enabled; the engine is restarting…",
 "已关闭局域网访问": "LAN access disabled",
 "操作失败": "Operation failed",
 " · 带登录令牌，点开即用": " · carries the login token, open and go",
 " · 无令牌，需手动带 token": " · no token, add it manually",
 "令牌走明文 HTTP（同网段可嗅探），只在可信 Wi-Fi 下开启；不用时记得关掉。": "The token travels over plain HTTP (sniffable on the same subnet); enable only on trusted Wi-Fi and turn it off when done.",
 "🌐 局域网访问地址": "🌐 LAN address",
 "未连接局域网 Wi-Fi。请连接同一 Wi-Fi 后刷新。": "Not connected to a LAN Wi-Fi. Connect to the same Wi-Fi and refresh.",
 " · 电脑浏览器直接打开": " · open directly in a desktop browser",
 "📋 跨设备双向剪贴板": "📋 Two-way clipboard",
 "输入文本推送至手机剪贴板...": "Type text to push to the phone clipboard...",
 "当前手机剪贴板: ": "Current phone clipboard: ",
 "空": "empty",
 "已同步推送到手机剪贴板": "Pushed to the phone clipboard",
 "推送到手机": "Push to phone",
 "📦 隔空投送文件箱 (": "📦 Transfer inbox (",
 "暂无投送文件。电脑端可通过 /lan-mesh 接口快速投送文件至手机。": "No files transferred. Send files to the phone through the /lan-mesh endpoint.",
 "日志": "Logs",
 "「查看」直接看末尾 200 行；「分享」调用系统分享（QQ / 微信 / 邮件…都能选），正文里带完整日志路径与末尾 400 行。日志会随使用不断追加，太长不好读时可「清空日志」。": "\"View\" shows the last 200 lines; \"Share\" opens the system share sheet (QQ / WeChat / mail…) with the full log path and the last 400 lines. The log keeps growing; use \"Clear log\" when it gets too long.",
 "查看日志": "View log",
 "分享": "Share",
 "清空日志": "Clear log",
 "\\n\\n清空不影响正在运行的引擎，之后的新日志会继续正常写入。": "\\n\\nClearing does not affect the running engine; new log lines keep being written.",
 "日志已清空": "Log cleared",
 "运行环境": "Runtime",
 "重新解压": "Re-extract",
 "会覆盖内部运行环境与内核树（会话 / 凭证 / 设置都在 dshhome，不受影响）。继续？": "This overwrites the internal runtime and kernel tree (sessions, credentials and settings live in dshhome and are unaffected). Continue?",
 "正在重新解压…": "Re-extracting…",
 "解压中…": "Extracting…",
 "解压文件": "Extract files",
 "当前会话会被中断一会儿，界面会自己连回来。": "The current session is interrupted briefly; the UI reconnects by itself.",
 "停止引擎": "Stop engine",
 "停止后这个设置页也会跟着断开，需要重新启动引擎。": "Stopping also disconnects this settings page; start the engine again.",
 "正在停止引擎…": "Stopping the engine…",
 "启动中…": "Starting…",
 "启动引擎": "Start engine",
 "运行中": "Running",
 "端口": "Port",
 "引擎与维护": "Engine and maintenance",
 "引擎状态每 2 秒自动刷新。端口、重新检测和内核版本在「安卓壳设置」里。": "Engine status refreshes every 2 seconds. Port, recheck and kernel version are in Android shell settings.",
 "通知历史": "Notification history",
 "查看最近 100 条 AI 通知的完整内容": "View the full content of the last 100 AI notifications",
 "查看": "View",
 "暂无通知": "No notifications yet",
 "读取通知历史失败：": "Failed to read notification history: ",
 "（无标题）": "(untitled)",
 "救援": "Rescue",
 "安全模式：已开启": "Safe mode: on",
 "安全模式": "Safe mode",
 "退出安全模式": "Exit safe mode",
 "安全模式启动": "Start in safe mode",
 "会把旁置的用户层还回去，并重启引擎。": "Restores the sidelined user layer and restarts the engine.",
 "会旁置 profile 的用户层，用出厂配置启动引擎（会话 / 凭证 / 设置都还在）。": "Sidelined the profile user layer and starts the engine with factory configuration (sessions, credentials and settings remain).",
 "正在退出安全模式…": "Exiting safe mode…",
 "正在进入安全模式…": "Entering safe mode…",
 "导出全部数据": "Export all data",
 "把 dshhome（会话/凭证/设置）打包至 DSH_Backups": "Package dshhome (sessions/credentials/settings) into DSH_Backups",
 "导出": "Export",
 "从备份导入还原": "Restore from backup",
 "选择之前导出的 zip 压缩包，还原 dshhome": "Pick a previously exported zip to restore dshhome",
 "选择文件": "Choose file",
 "从时光机快照还原": "Restore from time machine snapshot",
 "选择时光机生成的 .dshbackup，还原全站资产（记忆 / 会话 / 配置）": "Pick a .dshbackup from the time machine to restore everything (memory / sessions / config)",
 "备份与恢复": "Backup and restore",
 "导出 / 导入 dshhome，或从时光机快照还原全站资产": "Export / import dshhome, or restore everything from a time machine snapshot",
 "导出的是 dshhome（会话 / 凭证 / 设置）。导入与快照还原会覆盖同名内容，动手前先导一份现在的。": "Exports dshhome (sessions / credentials / settings). Import and snapshot restore overwrite same-named content, so export a copy first.",
 "会用压缩包里的 dshhome 覆盖现在这份（会话 / 凭证 / 设置）。继续？": "Overwrites the current dshhome (sessions / credentials / settings) with the one in the archive. Continue?",
 "会覆盖记忆库、会话与配置。继续？": "Overwrites the memory store, sessions and config. Continue?",
 "正在还原…": "Restoring…",
 "运行": "Runtime",
 "恢复": "Recovery",
 "内核与环境": "Kernel and environment",
 "关于": "About",
 "知识库": "Knowledge base",
 "权限": "Permissions",
 "语音": "Voice",
 "局域网": "LAN",
 "生活": "Life",
 "账本": "Ledger",
 "设置": "Settings",
 "查看当前模型 · 按任务切换 · 调整思考深度": "See the current model · switch per task · adjust reasoning depth",
 "进入": "Open",
 "验证码 · 待取快递 · 自动记账 · 定时任务": "Codes · parcels · bookkeeping · scheduled tasks",
 "守护中": "Running",
 "未启动": "Not started",
 "秒级全文搜索 · 随手剪藏 · 0 Token 端侧 RAG": "Instant full-text search · quick clips · zero-token on-device RAG",
 " 个库": " libraries",
 "已就绪": "Ready",
 "跨设备剪贴板双向同步 · 电脑文件秒传投送": "Two-way clipboard sync · instant file transfer from desktop",
 " 个IP": " IPs",
 "语音唤醒 · 多模型 TTS 音色 · 实时对讲调音": "Wake word · multi-model TTS voices · live tuning",
 "已开启": "On",
 "已配置": "Configured",
 "存储 · 通知 · 悬浮窗 · 电池 · root · Shizuku · 无障碍": "Storage · notifications · overlay · battery · root · Shizuku · accessibility",
 "关掉用不到的，省上下文": "Turn off what you do not use to save context",
 "在手机上自己编译 / 打包 / 签名（可选，约 193MB）": "Compile / package / sign on the phone (optional, about 193MB)",
 "时光机全站备份": "Time machine full backup",
 "一键打包记忆库、历史会话与配置": "Package the memory store, session history and config in one tap",
 "立即备份": "Back up now",
 "界面主题": "Theme",
 "跟随系统": "Follow system",
 "浅色": "Light",
 "深色": "Dark",
 "检查更新": "Check for updates",
 "安卓壳设置": "Android shell settings",
 "引擎端口 · 版本与内核信息": "Engine port · version and kernel info",
 "当前版本 ": "Current version ",
 "检查": "Check",
 "QQ 交流群": "QQ group",
 "群号 1050918023 · 装不上、想问两句都可以来": "Group 1050918023 · drop by if install fails or you have questions",
 "正在打开 QQ 群…": "Opening the QQ group…",
 "群号 1050918023，复制到 QQ 里搜索即可": "Group 1050918023; copy it and search in QQ",
 "加入": "Join",
 "开源主页与 Star 支持": "Open-source page and Star support",
 "欢迎前往 GitHub 给作者点一颗 ⭐ 支持！": "Drop a ⭐ on GitHub to support the author!",
 "正在打开 GitHub 开源主页…": "Opening the GitHub page…",
 "去 Star ⭐": "Star it ⭐",
 "覆盖安装后需要重新解压；平时只用到「启动引擎」。": "After reinstalling, re-extract; day to day you only need \"Start engine\".",
 "需要在更新后的安卓 App 内使用": "Requires the updated Android App",
 "无效附件大小": "Invalid attachment size",
 "分享附件总量超过 32MB": "Shared attachments exceed 32MB in total",
 "附件分块不完整": "Attachment chunks incomplete",
 "附件长度不匹配": "Attachment length mismatch",
 "草稿暂时不可编辑，请稍后重试": "The draft cannot be edited right now; try again later",
 "草稿已改变，请重新选择加入草稿": "The draft changed; choose \"Add to draft\" again",
 "听写已加入草稿": "Dictation added to the draft",
 "草稿已改变，转写已保留，可手动加入": "The draft changed; the transcript is kept and can be added manually",
 "未识别到内容": "Nothing recognized",
 "听写已取消": "Dictation cancelled",
 "自动挂载失败：": "Auto-mount failed: ",
 "，可点「加入草稿」": "; tap \"Add to draft\"",
 "App 没响应，等两秒再点一次。": "The App did not respond; wait two seconds and tap again.",
 "root / Shizuku 二选一即可（root 优先）。root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；设备没 root 时这一项显示「本机无 root」。": "Either root or Shizuku is enough (root preferred). root can only be granted to this App by you in a root manager (Magisk / KernelSU); on a device without root this item shows \"no root on this device\".",
 "内核就是引擎跑的那棵 node 包（bin.js + node_modules），随 APK 一起出厂，不经任何替换。": "The kernel is the node package the engine runs (bin.js + node_modules). It ships inside the APK and is never replaced.",
 "介绍": "About this App",
 "开源说明": "Open source",
 "问题自查": "Troubleshoot it yourself",
 "插件开关": "Plugins",
 "关掉的插件不加载，改完重启引擎生效": "Disabled plugins are not loaded; restart the engine after changing",
 "这个 App 是什么、里面有什么、占多少空间": "What this App is, what is inside, how much space it takes",
 "MIT 为主，虚拟屏那部分来自 Operit": "Mostly MIT; the virtual display part comes from Operit",
 "起不来、装不上、权限没反应，先看这里": "Will not start, will not install, permissions not working — look here first",
 "正在用浏览器打开…": "Opening in the browser…",
 "把电脑上的 DeepSeek Harness 整个搬进安卓：引擎、会话、插件、技能、记忆都在本机跑，不依赖电脑，也不是网页套壳。": "The desktop DeepSeek Harness, moved onto Android: engine, sessions, plugins, skills and memory all run on this phone. No computer needed, and it is not a website wrapped in an app.",
 "里面有什么": "What is inside",
 "和电脑版 DSH 的关系": "How it relates to desktop DSH",
 "内核是同一套 @deepseek-ai/dsh，能力对齐；差别在壳 —— 手机上多了无障碍、通知、NFC、悬浮球、虚拟屏这些「系统级手脚」，也多了对应的权限要你给。": "The kernel is the same @deepseek-ai/dsh, so capabilities line up. The difference is the shell: on a phone you get accessibility, notifications, NFC, the floating ball and the virtual display — and the permissions that come with them.",
 "体积与占用": "Size and footprint",
 "安装包约 117 MB；安装后应用数据约 0.6 GB（运行时 + 引擎 + 会话）；构建环境另外按需下载，约 193 MB、解压后约 340 MB。不需要 root，只有虚拟屏这类特权能力才要 root 或 Shizuku。": "The APK is about 117 MB; app data after install is about 0.6 GB (runtime, engine and sessions). The build environment is a separate on-demand download, about 193 MB, roughly 340 MB once extracted. No root is required — only privileged features such as the virtual display need root or Shizuku.",
 "数据在哪": "Where the data lives",
 "全部在应用私有目录里，卸载即清空 —— 所以升级请覆盖安装，不要卸载重装。要挪机器或怕出事，用「恢复 → 备份与恢复」导出成单个文件。": "Everything sits in the app private directory and is wiped on uninstall — so upgrade by installing over the top, never by uninstalling first. To move phones or stay safe, export it as a single file from Restore → Backup and restore.",
 "本仓库整体是 MIT：你可以自由使用、修改、再发布，保留版权声明与许可原文即可。": "The repository as a whole is MIT: use it, change it, republish it freely — just keep the copyright notice and the license text.",
 "本仓库主体": "The repository itself",
 "App 外壳、四个自研插件、随包技能、补丁面、构建脚本与文档 —— MIT License，Copyright (c) 2026 zhou-gu24。": "The App shell, the four first-party plugins, the bundled skills, the patch surface, the build scripts and the docs — MIT License, Copyright (c) 2026 zhou-gu24.",
 "虚拟屏（vscreen）": "Virtual display (vscreen)",
 "这一块移植自 Operit 的 shower 模块，按 LGPL-3.0 分发。改它的文件要沿用 LGPL-3.0 并保留原始声明；仓库其余部分不受影响，不必跟着开源。本仓库本身就是它的完整对应源码，随时可以取下来自己编译。": "This part is ported from Operit's shower module and ships under LGPL-3.0. If you modify those files they must stay LGPL-3.0 with the original notices intact; the rest of the repository is unaffected and does not have to follow. This repository is itself the complete corresponding source — take it and build it whenever you like.",
 "上游与依赖": "Upstream and dependencies",
 "旧安卓壳与适配层": "Old Android shell and adaptation layer",
 "旧版安卓壳与适配层来自 woaiys3 的 deepseek-harness-android-app（MIT License，Copyright (c) 2026 woaiys3）这份早期 DSH 安卓移植：壳骨架（WebView + Service 结构、payload 打包、权限引导）与当时的安卓适配都出自那份代码，本项目早期也在其上做过补丁与增强；此后旧壳与旧适配层一直没再专门优化。": "The old Android shell and adaptation layer come from woaiys3's deepseek-harness-android-app (MIT License, Copyright (c) 2026 woaiys3), an early DSH Android port: the shell skeleton (WebView + Service structure, payload packaging, permission onboarding) and the Android adaptation of that time both came from that codebase; this project also added patches and enhancements on top in its early days, after which the old shell and adaptation layer were not specifically maintained.",
 "当前的壳与适配层（已重构）": "Current shell and adaptation layer (rebuilt)",
 "现在的安卓壳（shell-v2）与适配层（统一的系统桥，图像、文件锁、PTY、ripgrep 与平台桥）已重构：壳核心、系统桥与平台桥都是新写的实现，不再沿用旧壳的 MainActivity；旧壳（v118）冻结只读、仅作历史参照，不参与当前版本的发货。旧骨架的 MIT 版权与许可声明保留在 LICENSE / THIRD_PARTY_NOTICES 和本节中。": "The current Android shell (shell-v2) and adaptation layer (a unified system bridge for images, file locks, PTY, ripgrep and platform bridges) have been rebuilt: the shell core, system bridge and platform bridges are new implementations and no longer use the old shell's MainActivity. The old shell (v118) is frozen read-only as historical reference only and does not ship with the current release. The old skeleton's MIT copyright and license notices remain in LICENSE / THIRD_PARTY_NOTICES and in this section.",
 "引擎内核是 @deepseek-ai/dsh，版权归 DeepSeek，本项目不对它主张任何权利；Shizuku 走 Apache-2.0；APK 内的 Node 运行时与 npm 依赖各归原许可。": "The engine kernel is @deepseek-ai/dsh, copyright DeepSeek, and this project claims no rights over it. Shizuku is Apache-2.0. The bundled Node runtime and npm dependencies keep their own licenses.",
 "随包技能": "Bundled skills",
 "部分技能的交互与原型思路借鉴自 DSH 与开源社区的创作者，针对安卓端重写过，不是原样搬运。": "Some skills took their interaction design and early prototypes from DSH and open-source community authors, then were rewritten for Android rather than copied as-is.",
 "看 LICENSE": "Read the LICENSE",
 "看第三方声明": "Read third-party notices",
 "下面按「最常见、最容易自己解决」排序。真解决不了，把版本号、机型、Android 版本、复现步骤和日志带上，去群里或 Issue 说。": "Ordered by how common and how self-fixable each problem is. If it really will not budge, bring the version, phone model, Android version, steps to reproduce and the log to the group or an Issue.",
 "引擎起不来 / 一直转圈": "The engine will not start / spins forever",
 "首次启动在解压运行时（几百 MB），视机型 1–3 分钟，先给它时间。反复失败看「恢复 → 安全模式」：它会旁置坏掉的配置、不动你的数据，通常能救回来。曾经装过插件把配置写坏的，基本都在这一步好。": "The first launch is extracting the runtime (several hundred MB) and takes 1–3 minutes depending on the phone, so give it time. If it keeps failing, try Restore → Safe mode: it sets the broken config aside without touching your data and usually recovers. Configs broken by a plugin are almost always fixed here.",
 "装不上 / 覆盖安装失败": "Will not install / install-over fails",
 "报 UPDATE_INCOMPATIBLE 说明手机上已有签名不同的同名包（官方原版、别人的包、或你自己出的包），不是故障。⛔ 先别卸载：先「恢复 → 备份与恢复」导出全部数据，再决定。报 VERSION_DOWNGRADE 是要装的版本更低，换新版本或先备份再卸载。解析包错误一般是下载不完整，重下并核对 SHA-256。": "UPDATE_INCOMPATIBLE means a same-name app with a different signature is already installed (the official build, someone else's build, or your own) — it is not a fault. ⛔ Do not uninstall yet: export everything from Restore → Backup and restore first, then decide. VERSION_DOWNGRADE means the package is older than what you have; use a newer build, or back up and uninstall. A parse error usually means an incomplete download — download again and check the SHA-256.",
 "root / Shizuku 显示未授权": "root / Shizuku shows unauthorized",
 "root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；没 root 的设备这一项会写「本机无 root」。Shizuku 要在 Shizuku 应用里授权本应用，并且每次重启后重新启动 Shizuku 服务。两个都没有也能聊天，只是特权类功能不可用。": "root can only be granted to this App by you in a root manager (Magisk / KernelSU); on a device without root this item says \"no root on this device\". Shizuku must grant this App in the Shizuku app, and the Shizuku service has to be started again after every reboot. You can chat without either — only privileged features are unavailable.",
 "想自己出包": "Build your own package",
 "先装「自建环境」（主包不含，约 193MB 下载 / 解压后约 340MB）。装完你在对话里说一句「出个包」就行，编译、打包、签名、装机我全在这台手机上做完，不用你敲命令。": "Install the build environment first (not shipped in the main package; about 193MB to download, roughly 340MB extracted). Once it is ready, just say \"build a package\" in the chat and I will compile, package, sign and install it on this phone — no commands for you to type.",
 "看常见问题": "Read the FAQ",
 "看自建环境与出包": "Read the self-build guide",
 "版本与更新": "Version and updates",
 "说明": "About this app",
 "反馈": "Feedback",
 "版本、开源说明、常见问题与反馈": "Version, licenses, troubleshooting and feedback",
 "备份与迁移": "Backup and migration",
 "一键打包全部（含记忆库与会话），或从备份整体还原": "Back up everything (memory and sessions included), or restore from one backup",
 "一次打包全部：记忆库、所有会话、模型通道、账号凭据、技能与工具，存到 Download/DSH_Backups。还原前会自动先存一份当前状态。": "One pass packs everything: memory store, every session, model channels, account credentials, skills and tools, saved to Download/DSH_Backups. A snapshot of the current state is taken automatically before any restore.",
 "备份与还原": "Backup and restore",
 "一键备份全部": "Back up everything",
 "记忆库 + 历史会话 + 全部配置，打成一个 .dshbackup": "Memory store, session history and all configuration packed into one .dshbackup",
 "一键还原": "Restore everything",
 "选 .dshbackup，整体覆盖记忆库、会话与配置": "Pick a .dshbackup to overwrite the memory store, sessions and configuration",
 "会用备份里的记忆库、所有会话与配置覆盖现在这份。还原前会先自动存一份当前状态。继续？": "This overwrites the current memory store, sessions and configuration with the ones in the backup. The current state is snapshotted first. Continue?",
 "导入旧备份": "Import legacy backup",
 "选择旧版导出的 zip 压缩包，还原 dshhome": "Pick a zip exported by the older version and restore dshhome from it",
 "只有旧版导出的 zip 才走这里。旧格式不含记忆库，要连记忆一起备份，用上面的「一键备份全部」。": "Only zips exported by older versions go here. The legacy format carries no memory store; to include memory, use Back up everything above.",
 "用出厂配置启动引擎：会话、凭证、设置都还在，只把 profile 的用户层旁置。怀疑是自己改坏了的时候，先在这儿进一次，能起来就说明问题在配置里。": "Starts the engine with factory config: sessions, credentials and settings are kept; only the profile user layer is set aside. If you suspect your own edits broke something, try this first.",
 "这套工具是给我用的，你不用自己敲命令。装上之后，你在对话里说一句「出个包」或者「重新打一版」，我就自己编译、打包、签名、装机 —— 全程在这台手机上，不碰电脑。": "These tools are for me to use; you do not have to type any commands. Once installed, just say \"build a package\" or \"rebuild it\" in the chat and I will compile, package, sign and install it myself — entirely on this phone, no computer involved.",
 "装上的是什么": "What gets installed",
 "下载 193MB，解压 340MB": "193MB to download, 340MB once extracted",
 "三个分卷，整包 201,977,543 字节；解压出来 1999 个条目、339MB。不装也能用 App，只是不能在这台手机上出包。": "Three volumes, 201,977,543 bytes in total; extracting yields 1999 entries and 339MB. The App works without it; you just cannot build packages on this phone.",
 "这台机器上现在约 1.7GB": "About 1.7GB on this phone right now",
 "比解压出来的多出约 1.4GB，都是解压之后才用 apk add 补装的：chromium 240MB、tesseract 语言包 65MB、中日韩字体 92MB、gcc 和 python 各几十兆。出包本身只要 JDK 和那套工具链，补装的是别的活要用的。": "That is roughly 1.4GB more than the extracted size, installed afterwards with apk add: chromium 240MB, tesseract language data 65MB, CJK fonts 92MB, gcc and python tens of megabytes each. Building a package itself needs only the JDK and the toolchain; the extras serve other work.",
 "一个 Alpine 加一套安卓工具链": "One Alpine rootfs plus an Android toolchain",
 "Alpine 里带 OpenJDK 17 负责编译；工具链是 android.jar 和 d8 负责打包、apksigner 负责签名。都是出包那几步要用的东西。": "The Alpine rootfs carries OpenJDK 17 for compiling; the toolchain supplies android.jar and d8 for packaging and apksigner for signing. All of it is what the build steps need.",
 "⚠️ 解压必须落在内部存储：Alpine 里有九百多个符号链接，/sdcard 是 FUSE，存不了符号链接，放上去全变坏链接。下载好的分卷放在手机存储的 DeepSeekHarness/buildenv，卸载 App 也不会丢；解压出来的在 App 私有目录，卸载才清 —— 所以重装之后不用重新下载，重新解压一次就行。": "⚠️ Extraction must land on internal storage: the Alpine rootfs holds over nine hundred symlinks, and /sdcard is FUSE, which cannot store symlinks — put it there and every link breaks. The downloaded volumes live in DeepSeekHarness/buildenv on shared storage and survive uninstalling the App; the extracted files live in the app private directory and are cleared only on uninstall — so after reinstalling you never download again, just extract once more.",
 "出包时会碰到的三件事": "Three things you will run into when building",
 "装机那一下，这个对话会断": "Installing cuts this conversation",
 "覆盖安装会杀掉正在运行的 App，引擎跟着重启。所以在对话里让我出包时，最后一步我会先跟你说一声，不会闷头装。": "An overwrite install kills the running App, and the engine restarts with it. So when you ask me to build, I will tell you before that last step instead of installing silently.",
 "自己用的包和发给别人的包不是同一把钥匙": "Your own build and a build you hand out use different keys",
 "你今天装的这份用装机钥匙，自建出来的包签同一把就能原地覆盖；发给别人的发行包必须用发行钥匙，签错了他只能卸载重装，数据全没。": "The copy you installed today is signed with the install key; a self-built package signed with that same key overwrites it in place. A package you hand to someone else must use the distribution key — sign it wrong and they can only uninstall and reinstall, losing all their data.",
 "版本号得显式写": "The version number must be set explicitly",
 "不写就沿用骨架的旧版本号，比已装的那份低时系统会直接拒装，看起来像包坏了。": "Leave it out and the skeleton's old version number carries over; when it is lower than the installed one the system refuses the install outright, which looks like a broken package.",
 "自己出一次包": "Building a package yourself",
 "一条命令就够": "One command does it",
 "在源码目录里跑这行：编译 App 侧 Java、套 overlay、打包、写版本、签名、自检，全是它。两个环境变量自己填，版本号编码要比手机上已装的大。": "Run this in the source directory: it compiles the App-side Java, applies the overlay, packs, writes the version, signs and self-checks. Fill in the two environment variables yourself; the version code must be higher than what is installed.",
 "拆开跑也行": "Or run the steps separately",
 "想看清每一步就拆成下面几行。注意这里没带启动页那两个 asset：改过启动页的话，还是用上面那条命令。": "Split it into the lines below when you want to see each step. Note these carry neither splash-screen asset: if you changed the splash screen, use the one-liner above instead.",
 "复制出包命令": "Copy build commands",
 "出包命令已复制": "Build commands copied",
 "复制没成功，手动选中上面那几行吧": "Copy failed; select the lines above by hand",
 "GitHub · 欢迎 Star 支持": "GitHub · stars welcome",
 "MIT 与第三方许可": "MIT and third-party licenses",
 "一个内置的 Node 运行时加引擎内核，一个装技能的 dshhome 层，四个自研插件（设置二级页、虚拟屏、通知、文件），还有三十多个随包技能。数据都在应用私有目录，不占主屏可见空间。": "A bundled Node runtime plus the engine kernel, a dshhome layer that holds the skills, four first-party plugins (settings pages, virtual display, notifications, files), and 30-plus bundled skills. All data lives in the app private directory and takes no visible space on the home screen.",
 "先关掉这一页再进来试试；还不行就重启 App。": "Close this page and open it again; if it still fails, restart the app.",
 "全部在应用私有目录里，卸载即清空 —— 所以升级请覆盖安装，不要卸载重装。要挪机器或怕出事，用「备份与迁移」导出成单个文件。": "Everything sits in the app private directory and is wiped on uninstall — so upgrade by installing over the top, never by uninstalling first. To move phones or stay safe, export it as a single file from Backup & migration.",
 "它通过手机壳的桥（dshshell）读取状态与执行动作；桌面浏览器里没有这条通道。": "It reads state and runs actions through the phone shell bridge (dshshell); a desktop browser has no such channel.",
 "常见问题自查": "Troubleshooting",
 "应用": "App",
 "开源主页": "Source repository",
 "报 UPDATE_INCOMPATIBLE 说明手机上已有签名不同的同名包（官方原版、别人的包、或你自己出的包），不是故障。先别卸载：先「备份与迁移」导出全部数据，再决定。报 VERSION_DOWNGRADE 是要装的版本更低，换新版本或先备份再卸载。解析包错误一般是下载不完整，重下并核对 SHA-256。": "UPDATE_INCOMPATIBLE means a same-name package with a different signature is already installed (the official build, someone else's build or your own) — it is not a failure. Do not uninstall yet: export all data from Backup & migration first, then decide. VERSION_DOWNGRADE means the package you are installing is older; install a newer one or back up before uninstalling. A parse error usually means an incomplete download; download again and verify the SHA-256.",
 "支持": "Support",
 "设置页出错了": "This settings page failed",
 "说明类型": "Document type",
 "这一页只在安卓应用内可用": "This page is only available inside the Android app",
 "这个 App 是什么": "What this app is",
 "这个项目": "This project",
 "首次启动在解压运行时（几百 MB），视机型 1–3 分钟，先给它时间。反复失败看「安全模式」：它会旁置坏掉的配置、不动你的数据，通常能救回来。曾经装过插件把配置写坏的，基本都在这一步好。": "First launch extracts the runtime (several hundred MB) and takes 1–3 minutes depending on the device; give it time. If it keeps failing, go to Safe mode: it sets aside the broken config without touching your data, which usually recovers it. Most plugin-broken configs are fixed here.",
 " · 正在安装，请保持网络与前台。": " · Installing; keep the app in the foreground with network available.",
 " · 装好立即生效，不用重启": " · takes effect immediately, no restart needed",
 " 项": " items",
 " 项 · 本机不支持 ": " items · unsupported on this device ",
 "待处理 ": "Pending ",
 "待处理 {pending} 项 · 本机不支持 {blocked} 项": "{pending} pending · {blocked} unsupported on this device",
 "AI 工作区": "AI workspace",
 "API Key": "API Key",
 "API 地址": "API URL",
 "docx / xlsx / pptx 的页面预览": "Page preview for docx / xlsx / pptx",
 "一个 .dshbackup 文件，打包记忆库、所有会话、模型通道、账号凭据、技能与工具。": "One .dshbackup file packing the memory database, all sessions, model routes, account credentials, skills and tools.",
 "一口气说「小鲸鱼，帮我查天气」，连贯执行。": "Say “小鲸鱼, what's the weather” in one breath and it runs end to end.",
 "上一次": "Previous",
 "下载": "Download",
 "下载中 ": "Downloading ",
 "下载约 48MB，解压后约 150MB": "About 48 MB download, about 150 MB after extraction",
 "不可用": "Unavailable",
 "今日支出与未取提醒": "Today's spending and unclaimed items",
 "今日记账": "Today's ledger",
 "从备份文件还原": "Restore from backup file",
 "从旧版 zip 导入还原": "Import and restore from legacy zip",
 "旧版 zip 导入（已停用）": "Legacy zip import (disabled)",
 "已停用：旧版 zip 不再支持导入还原，请使用上面的 .dshbackup 全站备份。": "Disabled: importing a legacy zip is no longer supported; use the .dshbackup full backup above.",
 "只支持 .dshbackup 全站备份还原；旧版 zip 格式已不再支持导入。还原前都会自动先存一份当前状态。": "Only .dshbackup full-backup restore is supported; legacy zip import is no longer available. A snapshot of the current state is saved before restoring.",
 "已取消 · 新壳固定只监听 127.0.0.1（H05 局域网访问已取消）": "Cancelled · the new shell listens only on 127.0.0.1 (LAN access was cancelled in H05)",
 "局域网访问已在 H05 取消：引擎固定只监听 127.0.0.1；跨设备剪贴板与文件箱仍按 node 侧接口工作。": "LAN access was cancelled in H05: the engine listens only on 127.0.0.1. Cross-device clipboard and the file box still work through node-side APIs.",
 "令牌走明文 HTTP，同网段可嗅探，只在可信 Wi-Fi 下开启；不用时记得关掉。": "The token travels over plain HTTP and can be sniffed on the same network; enable it only on trusted Wi-Fi and turn it off when done.",
 "体积": "Size",
 "余额": "Balance",
 "保持当前": "Keep current",
 "免令牌": "No token",
 "全站备份": "Full backup",
 "全部": "All",
 "全部流水": "All entries",
 "关掉的插件不加载：工具不进 AI 的工具表，也少占上下文。": "Disabled plugins do not load: their tools leave the AI tool list and take no context.",
 "剪藏": "Clips",
 "加装": "Add-ons",
 "包裹与今日预算": "Packages and today's budget",
 "占用": "Footprint",
 "占用本地空间约 ": "Uses about ",
 "去 Star": "Star",
 "只支持旧版导出的压缩包；不含记忆库，会覆盖 dshhome": "Only packages exported by older versions; they contain no memory database and overwrite dshhome",
 "只旁置": "Sets aside only",
 "可出包": "Ready to build",
 "唤醒": "Wake",
 "唤醒后的交互": "After wake-up",
 "唤醒词": "Wake words",
 "喊唤醒词后会有提示，等你把指令说完。": "After the wake word it prompts you, then waits for your command.",
 "回复结束后自动播报": "Read replies aloud automatically",
 "壳侧尚未提供安全模式状态": "The shell does not provide safe-mode state yet",
 "壳侧尚未提供插件数据": "The shell does not provide plugin data yet",
 "壳侧尚未提供权限数据": "The shell does not provide permission data yet",
 "壳侧尚未提供自建环境状态": "The shell does not provide build environment state yet",
 "AI 回复时会在桌宠旁飘出一张小卡片，显示最新一段回复。": "A small card floats out next to the pet when the AI replies, showing the latest reply.",
 "在主屏上显示虚拟屏的预览小窗，可展开、缩放，点画面即可操作。": "Shows a small preview window of the virtual screen on the main screen; expand it, zoom, and tap the picture to operate it.",
 "复制地址": "Copy address",
 "复制失败": "Copy failed",
 "存到 Download/DSH_Backups": "Saved to Download/DSH_Backups",
 "它不随安装包分发，用到再装（下载约 48MB）。不装只影响这几种文档的预览，其它功能不受影响。": "It is not bundled with the APK; install it when needed (about 48 MB download). Without it only previews of these document types are unavailable; everything else still works.",
 "安装中": "Installing",
 "安装失败": "Install failed",
 "完全不动": "Untouched",
 "官方": "Official",
 "官方音色": "Official voices",
 "定时任务": "Scheduled tasks",
 "实时开麦": "Live microphone",
 "局域网访问开关依赖壳的 /lan 路由与真实 LAN 绑定（H05）；新壳尚未迁移，这里先禁用。跨设备剪贴板与文件箱仍按 node 侧接口工作。": "The LAN access switch depends on the shell's /lan route and real LAN binding (H05); the new shell has not migrated them, so this switch is disabled here. Cross-device clipboard and the file box still work through the node-side APIs.",
 "已启用": "enabled",
 "已复制地址": "Address copied",
 "带令牌": "With token",
 "开关": "Switches",
 "开麦": "Mic on",
 "当前手机剪贴板": "Phone clipboard",
 "当前状态": "Current state",
 "待取包裹": "Packages to pick up",
 "待命监听中 · 喊出唤醒词自动开麦": "Listening · say a wake word to open the mic",
 "待处理": "Pending",
 "待授权": "Needs permission",
 "思考深度 ": "Reasoning ",
 "手机出包工具链": "On-device build toolchain",
 "拉取音色": "Fetch voices",
 "按蓝牙耳机播放/暂停键，或长按桌宠小鲸鱼悬浮球，也可一键唤醒语音对讲。": "Press play/pause on a Bluetooth headset, or hold the whale pet floating ball, to wake voice intercom.",
 "推送文本": "Text to push",
 "提示音": "Prompt tone",
 "搜索插件": "Search plugins",
 "搜索日志": "Search log",
 "搜索本机文档": "Search local documents",
 "播放": "Play",
 "支出": "Spent",
 "支出 ¥{expense} · 收入 ¥{income}": "Spent ¥{expense} · received ¥{income}",
 "支持多个唤醒词，逗号隔开；同音字与拼音也会容错。": "Multiple wake words are supported, separated by commas; homophones and pinyin are tolerated.",
 "收入": "Received",
 "收入 ¥{income} · 共 {total} 笔 · 按天倒序": "Received ¥{income} · {total} entries · newest first",
 "改动在重启引擎后生效。关掉不加载，打开则等下次启动时加载。": "Changes take effect after restarting the engine. Disabled plugins stay unloaded; enabled ones load on next start.",
 "文件箱": "File box",
 "新建剪藏": "New clip",
 "日志级别": "Log level",
 "旧格式不含记忆库；要连记忆一起备份，用上面的「全站备份」。还原前都会自动先存一份当前状态。": "Older packages do not include the memory database; use Full backup above to include it. A current snapshot is saved automatically before restoring.",
 "还原前都会自动先存一份当前状态。": "A snapshot of the current state is saved automatically before restoring.",
 "晚间复盘": "Evening review",
 "晨间早报": "Morning brief",
 "暂无待取包裹。": "No packages waiting for pickup.",
 "最近验证码": "Recent codes",
 "有改动，重启引擎后生效": "Changes pending; restart the engine to apply",
 "朗读": "Read aloud",
 "本机不支持": "Not supported",
 "权限已就绪": "Permissions ready",
 "权限待处理": "Permissions to handle",
 "查看全文": "View full log",
 "标题": "Title",
 "模型名称": "Model name",
 "正在读取音色…": "Loading voices…",
 "正文": "Content",
 "没拉到音色也可以手填。": "You can also type a voice name manually.",
 "没有插件。": "No plugins.",
 "清空": "Clear",
 "清空不影响正在运行的引擎，之后的新日志会继续正常写入。": "Clearing does not affect the running engine; new logs will keep being written.",
 "索引库": "Indexes",
 "结果": "Results",
 "自定义": "Custom",
 "自定义 TTS 接口": "Custom TTS endpoint",
 "角色": "Roles",
 "解压": "Extract",
 "解压必须落在内部存储：Alpine 里有九百多个符号链接，/sdcard 是 FUSE，存不了符号链接，放上去全变坏链接。下载好的分卷放在手机存储的 DeepSeekHarness/buildenv，卸载 App 也不会丢；解压出来的在 App 私有目录，卸载才清 —— 所以重装之后不用重新下载，重新解压一次就行。": "Extraction must stay on internal storage: Alpine contains hundreds of symlinks and /sdcard is FUSE, which cannot hold symlinks — they all become broken links there. Downloaded volumes live in DeepSeekHarness/buildenv on shared storage and survive an uninstall; extracted files live in the app private directory and are removed on uninstall. After reinstalling you do not need to download again — just extract once.",
 "警告": "Warnings",
 "试听": "Preview",
 "试听文案": "Sample text",
 "语音交互": "Voice",
 "调整": "Adjust",
 "跟随最新": "Follow latest",
 "跨设备互联：电脑浏览器直连手机上的 DSH，支持跨设备剪贴板双向同步与大文件拖拽隔空投送。": "Cross-device link: open the phone's DSH from a desktop browser, with two-way clipboard sync and drag-and-drop large-file transfer.",
 "跨设备剪贴板": "Cross-device clipboard",
 "运行时": "Runtime",
 "还原": "Restore",
 "这一页需要壳侧返回 state.buildEnv；当前壳还没有这份数据。": "This page needs the shell to return state.buildEnv; the current shell does not provide it yet.",
 "这一页需要壳侧返回 state.perm；当前壳还没有这份数据。": "This page needs the shell to return state.perm; the current shell does not provide it yet.",
 "这一页需要壳侧返回 state.plugins；当前壳还没有这份数据。": "This page needs the shell to return state.plugins; the current shell does not provide it yet.",
 "选 .dshbackup，覆盖记忆库、会话与配置；还原前会先自动存一份当前状态": "Pick a .dshbackup file; overwrites the memory database, sessions and config; a current snapshot is saved automatically first",
 "重新安装": "Reinstall",
 "错误": "Errors",
 "需要壳侧返回 state.rescue；当前壳还没有这份数据。": "The shell needs to return state.rescue; the current shell does not provide it yet.",
 "音色名（可选）": "Voice name (optional)",
 "预览引擎": "Preview engine",
 "（空）": "(empty)",
 "这里列的是 profile 用户层可切换的插件；随包根层的工具插件由安装包托管，不在这一页。android-console（设置页宿主）也被排除，免得把自己关掉。": "This list shows plugins toggleable in the profile user layer; the bundled root-layer tool plugins are managed by the package and are not listed here. android-console (the settings host) is excluded too so it cannot disable itself.",
 "热词/连续唤醒、提示音/开麦、云端 TTS 音频播放均由壳侧接管；热词待命依赖系统语音识别。": "Wake-word / continuous wake, prompt tones / mic capture and cloud TTS audio playback are all handled by the shell; wake-word standby relies on the system speech recognition.",
};
    /* dsh-android-console: extra locale dictionaries (generated by inject-console.cjs) */
    const ja = {
  "引擎起不来、或者怀疑某个插件把配置写坏了，用它排除：先用最保守的配置把引擎拉起来，能起来就说明问题在配置层，不是内核坏了。": "エンジンが起動しない、またはプラグインが設定を壊した疑いがある場合は、これで切り分けます。最も保守的な設定でエンジンを起動してみてください。起動できれば、原因は設定レイヤーにあり、カーネルの問題ではありません。",
  "现在": "現在",
  "当前是正常启动": "現在は通常起動",
  "引擎正跑在出厂配置上，你装的插件和改过的 patch 都没生效。": "エンジンは工場出荷時の設定で動作中です。インストールしたプラグインと変更したパッチは有効になっていません。",
  "引擎跑在你自己的配置上。怀疑配置坏了的时候，从这里进一次安全模式。": "エンジンはあなた独自の設定で動作中です。設定が壊れた疑いがあるときは、ここからセーフモードで一度起動してください。",
  "它动了什么，没动什么": "何が変わり、何が残るか",
  "动的只有用户层配置": "変更されるのはユーザーレイヤーの設定だけ",
  "用户层旁置只涉及 profile 里的 cordis.patch.yml 这一份：插件注册、自己加的技能、改过的 patch 都记在这里。旁置之后，引擎回到出厂配置。": "ユーザーレイヤーの退避対象は、プロファイル内の cordis.patch.yml の1ファイルだけです。プラグインの登録、追加したスキル、変更したパッチはすべてここに記録されています。退避すると、エンジンは工場出荷時の設定に戻ります。",
  "会话、账号、设置原封不动": "セッション・アカウント・設定はそのまま",
  "历史会话、模型凭据、设置项各自存在别的文件里，安全模式不碰。所以进去之后旧对话还在，只是插件和自定义通道暂时不出现。": "履歴セッション、モデルの認証情報、設定項目はそれぞれ別のファイルにあり、セーフモードはこれらに触れません。そのため、セーフモードに入っても過去の会話は残り、プラグインとカスタムチャンネルだけが一時的に表示されなくなります。",
  "旁置不等于删除：原文件会改名留一份带时间后缀的副本。退出安全模式时还回去；万一找不回来，用「备份与迁移」里的备份还原。": "退避は削除ではありません。元のファイルはタイムスタンプ付きのコピーとして改名して残ります。セーフモードを終了すると元に戻ります。万一見つからない場合は、「バックアップと移行」にあるバックアップから復元してください。",
  "搜关键字，比如 AGENT-TURN-ERROR": "キーワードで検索（例: AGENT-TURN-ERROR）",
  "只看错误": "エラーのみ表示",
  "滤框架日志": "フレームワークログを非表示",
  " 行": " 行",
  "跟随": "追従",
  "读取中…": "読み込み中…",
  "刷新": "更新",
  "这个环境没有 fetch": "この環境には fetch がありません",
  "没有匹配的日志": "一致するログはありません",
  "共 {total} 行 · 命中 {matched} · 显示 {shown}": "全 {total} 行 · 一致 {matched} · 表示 {shown}",
  " · 折叠框架日志 {n} 行": " · 折りたたんだフレームワークログ {n} 行",
  " · 另有 {n} 条模型轮询失败": " · ほかに {n} 件のモデルポーリング失敗",
  "内嵌查看不可用：": "インラインビューアーは利用できません：",
  "（引擎重启后才会挂上这个接口；下面三个按钮始终可用）": "（エンジンを再起動してからこのエンドポイントが有効になります。下の3つのボタンは常に使えます）",
  "上面是内嵌查看器：能搜、能按级别筛、能盯着最新几行。下面三个按钮走系统：在独立查看器里打开全文、走系统分享、清空重来。清空不影响正在运行的引擎。": "上のインラインビューアーでは、検索、レベル別の絞り込み、最新行の追従ができます。下の3つのボタンはシステム経由で、全文を別のビューアーで開く、システム共有する、クリアしてやり直す、の3つです。クリアしても実行中のエンジンには影響しません。",
  "window.dshinput 缺失": "window.dshinput がありません",
  "window.__DSH_INPUT_TOKEN 未注入": "window.__DSH_INPUT_TOKEN が注入されていません",
  "宿主没给 inputActions": "ホストから inputActions が提供されていません",
  "会话未就绪 sessionId=undefined": "セッションの準備ができていません: sessionId=undefined",
  "⚠ 分享桥未就绪：": "⚠ 共有ブリッジの準備ができていません：",
  "重新加载页面": "ページを再読み込み",
  "收到分享": "共有を受信",
  " · 待处理 ": " · 待機中 ",
  " 条": " 件",
  "副本：": "コピー：",
  "正在接收…": "受信中…",
  "清理收件箱": "受信トレイをクリア",
  "加入草稿": "下書きに追加",
  "忽略": "無視",
  "聊天已切换，分享仍保留在收件箱": "チャットを切り替えました。共有は受信トレイに残っています",
  "（另有 ": "（ほかに ",
  " 条待处理）": " 件の保留中）",
  "，副本已存到 ": "、コピーを保存しました: ",
  "收到分享：": "共有を受信：",
  "读不到安装状态：": "インストール状態を読み取れません：",
  "启动下载失败：": "ダウンロードの開始に失敗しました：",
  "正在读取…": "読み込み中…",
  "已安装 v": "インストール済み v",
  "（占用 ": "（使用量 ",
  "正在下载 ": "ダウンロード中 ",
  "正在解压…": "展開中…",
  "安装失败：": "インストールに失敗しました：",
  "未知错误": "不明なエラー",
  "未安装": "未インストール",
  "文档预览组件": "ドキュメントプレビューコンポーネント",
  "docx / xlsx / pptx 的预览需要一个 LibreOffice 引擎（下载约 48MB，装好后占约 150MB）。它不随安装包分发，用到再装；装好立即生效，不用重启。不装只影响这几种文档的预览，其它功能不受影响。": "docx / xlsx / pptx のプレビューには LibreOffice エンジンが必要です（ダウンロード約48MB、インストール後は約150MB）。アプリには同梱されていないため、使うときにインストールします。インストール後はすぐに有効になり、再起動は不要です。インストールしなくても、これらの形式のプレビューに影響するだけで、ほかの機能には影響しません。",
  "正在启动…": "起動中…",
  "下载并安装（约 48MB）": "ダウンロードしてインストール（約48MB）",
  "我在。": "ここにいるよ。",
  "别戳，痒。": "つつかないで、くすぐったいから。",
  "慢慢来，不着急。": "ゆっくりでいいよ、急がなくて。",
  "写完这段就歇会儿。": "この部分を書き終えたら、ちょっと休憩しよう。",
  "今天也一起加油。": "今日も一緒に頑張ろう。",
  "记得喝水。": "水を飲むのを忘れないでね。",
  "这个 bug 会怕你的。": "このバグ、君のこと怖がってるよ。",
  "摸鱼也是正经事。": "サボるのも立派な仕事のうち。",
  "嗯……让我想想。": "うーん……ちょっと考えさせて。",
  "你忙，我就在旁边。": "君が忙しいあいだ、そばにいるよ。",
  "我是阴阳鱼。按住我可以拖到别处。": "陰陽魚だよ。長押しすると、ほかの場所へドラッグできるよ。",
  "阴阳鱼：点一下互动，按住拖动": "陰陽魚：タップでふれあい、長押しでドラッグ",
  "请求超时": "リクエストがタイムアウトしました",
  "悬浮窗还没启动，先点「召回桌宠」。": "フローティングウィンドウがまだ起動していません。「ペットを呼び出す」を先にタップしてください。",
  "连不上 App 本地桥，刷新页面再试。": "App のローカルブリッジに接続できません。ページを再読み込みして再試行してください。",
  "动作没有成功，再点一次试试。": "操作に失敗しました。もう一度タップしてください。",
  "状态读取失败": "状態の読み取りに失敗しました",
  "连不上 App 本地桥（127.0.0.1:3081）": "App のローカルブリッジに接続できません（127.0.0.1:3081）",
  "动作失败": "操作に失敗しました",
  "已生效。": "反映しました。",
  "桌宠已收起。": "ペットを非表示にしました。",
  "桌宠已召回，正在当前界面显示。": "ペットを呼び出し、現在の画面に表示しています。",
  "桌宠面板已打开。": "ペットパネルを開きました。",
  "流体云已开启。": "フルードクラウドを有効にしました。",
  "流体云已关闭。": "フルードクラウドを無効にしました。",
  "悬浮屏预览已开启。": "仮想画面プレビューを有効にしました。",
  "悬浮屏预览已关闭。": "仮想画面プレビューを無効にしました。",
  "状态已刷新。": "状態を更新しました。",
  "检测中…": "確認中…",
  "未连接": "未接続",
  "未运行": "停止中",
  "在线": "オンライン",
  "已隐藏": "非表示",
  "状态读不到：": "状態を読み取れません：",
  "改完立即生效。点「召回桌宠」会取消贴边半藏，直接把它叫到当前界面；状态每 5 秒自动刷新。": "変更はすぐに反映されます。「ペットを呼び出す」をタップすると端への半隠れを解除し、現在の画面に直接呼び出します。状態は5秒ごとに自動更新されます。",
  "悬浮窗现在没开：打开「显示桌宠」或点「召回桌宠」即可。": "フローティングウィンドウが現在オフです。「ペットを表示」をオンにするか、「ペットを呼び出す」をタップしてください。",
  "阴阳鱼": "陰陽魚",
  "轻点 → 台词": "タップ → セリフ",
  "点台词 → 面板": "セリフをタップ → パネル",
  "长按 → 说话": "長押し → 発話",
  "桌宠设置": "ペット設定",
  "显示桌宠": "ペットを表示",
  "在桌面和其他应用上显示整只阴阳鱼（蓝鲸=DeepSeek，黑鲸=Harness）。点一下互动，按住拖动；分离/合一/循环三种形态由悬浮窗面板切换；关掉即收起悬浮窗。": "ランチャーやほかのアプリの上に陰陽魚を丸ごと表示します（青いクジラ = DeepSeek、黒いクジラ = Harness）。タップでふれあい、長押しでドラッグ。分離・合一・ループの3形態はフローティングウィンドウのパネルで切り替えます。オフにするとフローティングウィンドウを非表示にします。",
  "流体云": "フルードクラウド",
  "AI 回复时把一张卡片飘到桌宠旁边；通知栏按钮也能开关。": "AI が返信すると、カードがペットの横にフワッと表示されます。通知バーのボタンでもオン・オフできます。",
  "悬浮屏预览": "仮想画面プレビュー",
  "把虚拟屏画面实时缩到桌宠上看，适合盯自动化在做什么。": "仮想画面の映像をリアルタイムで縮小してペットに表示します。自動化が何をしているか見守るのに便利です。",
  "召回中…": "呼び出し中…",
  "召回桌宠": "ペットを呼び出す",
  "打开中…": "開いています…",
  "打开桌宠面板": "ペットパネルを開く",
  "刷新中…": "更新中…",
  "刷新状态": "状態を更新",
  "sessions.selectModel 不可用": "sessions.selectModel は利用できません",
  "切换失败": "切り替えに失敗しました",
  "文档预览": "ドキュメントプレビュー",
  "分享到货提示": "共有受信トースト",
  "桌宠": "ペット",
  "最新一条": "最新",
  "最旧一条": "最古",
  "最多 2.5 秒空白": "最大2.5秒の無音",
  "需要在本应用内使用": "このアプリ内で使用してください",
  "小鲸鱼,DeepSeek": "小鲸鱼,DeepSeek",
  "星蓝 · 官方女声": "スターブルー · 公式女性ボイス",
  "官方/自然/沉稳": "公式 / ナチュラル / 落ち着き",
  "潮汐 · 官方男声": "タイド · 公式男性ボイス",
  "官方/低沉/叙事": "公式 / 低め / 物語調",
  "自定义模型": "カスタムモデル",
  "填自己的 URL / Key / 模型名": "自分の URL / Key / モデル名を入力",
  "确认": "確認",
  "关闭": "閉じる",
  "取消": "キャンセル",
  "确定": "OK",
  "前端 UI 与审美": "フロントエンド UI と美意識",
  "界面设计、交互细节、视觉打磨和前端实现": "インターフェースのデザイン、インタラクションの細部、ビジュアルの磨き込み、フロントエンド実装",
 "需求拆解、方案取舍、写清验收标准": "要件の分解、方針の取捨選択、受け入れ基準の明確化",
 "发行包审计": "リリースパッケージ監査",
 "发行包安全/权限/门禁/隐私独立审计，不给实现方背书": "リリースパッケージのセキュリティ・権限・ゲート・プライバシーを独立監査（実装者を後押ししない）",
  "后端与复杂编码": "バックエンドと複雑なコーディング",
  "服务端、数据链路、疑难排错和复杂仓库修改": "サーバー側、データパイプライン、難しいデバッグ、大規模リポジトリの変更",
  "需求分析与拆解": "要件の分析と分解",
  "临时把本会话切到 Kimi max 拆需求，拆完切回；日常需求分析用子代理跑": "このセッションを一時的に Kimi max に切り替えて要件を分解し、終わったら戻します。日常的な要件分析はサブエージェントで実行します。",
  "中文长文与翻译": "中国語の長文と翻訳",
  "中文长文、翻译和文档改写；不做需求或生活常识终审": "中国語の長文、翻訳、文書の書き換え。要件や生活常識の最終チェックはしません。",
  "Go · Qwen 默认档": "Go · Qwen デフォルト枠",
  "测试与第二遍查错": "テストと二次チェック",
  "测试用例、静态查错和代码复检；不派读图任务": "テストケース、静的チェック、コードの再レビュー。画像読み取りのタスクは割り当てません。",
  "日常工作": "日常業務",
  "日常问答、常规脚本、文档和一般工具任务": "日常的な質問応答、定型的なスクリプト、ドキュメント、一般的なツールタスク",
  "轻量与重复任务": "軽量・反復タスク",
  "取数、转格式、摘要、分类和批量重复任务": "データ抽出、形式変換、要約、分類、一括の反復タスク",
  "尚未读取": "まだ読み込んでいません",
  "模型服务还在启动，稍后点“刷新状态”重试": "モデルサービスはまだ起動中です。しばらくしてから「状態を更新」をタップして再試行してください。",
  "诊断失败 ": "診断に失敗しました ",
  "读不到模型服务：sessions=": "モデルサービスを読み取れません：sessions=",
  "，模型目录=": "、モデルカタログ=",
  "当前会话": "現在のセッション",
  "有多个会话在主视图，请先打开一个会话。": "メインビューに複数のセッションが開いています。先に1つセッションを開いてください。",
  "目标会话已离开主视图，请重新打开后再切换。": "対象のセッションがメインビューから外れました。再度開いてから切り替えてください。",
  "DeepSeek 官方已暂停使用。": "DeepSeek 公式は現在一時停止中です。",
  "目标模型不在当前目录中，请刷新后再试。": "対象のモデルは現在のカタログにありません。更新してから再試行してください。",
  "该模型未提供此思考档位，请重新选择。": "このモデルにはその思考レベルがありません。別のものを選択してください。",
  "当前已使用此配置。": "この設定はすでに使用中です。",
  "模型切换未成功": "モデルの切り替えに失敗しました",
  "已切换为 ": "切り替えました: ",
  "，后续请求使用新配置。": "、以降のリクエストには新しい設定が使われます。",
  "模型分工": "モデルの役割",
  "按任务手动选模型。当前页面只操作正在打开的会话，切换时也会更新引擎默认模型。": "タスクごとにモデルを手動で選びます。このページは現在開いているセッションだけを操作し、切り替えるとエンジンのデフォルトモデルも更新されます。",
  "当前使用": "使用中",
  " · 思考深度 ": " · 思考の深さ ",
  "模型默认": "モデルのデフォルト",
  "先打开一个会话，再进入模型分工": "先にセッションを開いてから、モデルの役割へ進んでください",
  "修改角色：": "役割を編集：",
  "厂商 (provider)": "プロバイダー (provider)",
  "模型 id": "モデル id",
  " · 档位 ": " · レベル ",
  "思考深度": "思考の深さ",
  "保存": "保存",
  "恢复默认": "デフォルトに戻す",
  "按任务选择": "タスク別に選ぶ",
  "已暂停": "一時停止中",
  "使用中": "使用中",
  "暂不使用": "今回は使わない",
  "目录中不可用": "カタログで利用不可",
  "已选定": "選択済み",
  "选择此角色": "この役割を選択",
  "更换模型": "モデルを変更",
  "本次配置": "今回の設定",
  "目标模型": "対象モデル",
  "保持当前档位 / 模型默认": "現在のレベルを維持 / モデルのデフォルト",
  "此模型未声明思考档位，使用模型默认值。": "このモデルは思考レベルを宣言していないため、モデルのデフォルト値を使用します。",
  "正在切换…": "切り替え中…",
  "应用配置": "設定を適用",
  "回到上一次配置": "前回の設定に戻る",
  "保持当前模型": "現在のモデルを維持",
  "参考倍率来自既有角色配置，可能变化，也不是每条消息的实际价格。模型目录可用不代表账户有余额；此页不发起付费试聊。": "参考倍率は既存の役割設定に基づくもので、変わる可能性があり、1メッセージあたりの実際の価格ではありません。モデルカタログに載っていてもアカウントに残高があるとは限りません。このページから有料のテスト会話は開始しません。",
  "日常与重复任务中的 DeepSeek 走 dp 中继，不使用 DeepSeek 官方余额。切换模型会把当前对话上下文交给对应服务。": "日常・反復タスクの DeepSeek は dp リレーを経由し、DeepSeek 公式の残高は使いません。モデルを切り替えると、現在の会話のコンテキストが対応するサービスに渡されます。",
  "应用模型配置": "モデル設定を適用",
  "，思考深度 ": "、思考の深さ ",
  "周日": "日",
  "周一": "月",
  "周二": "火",
  "周三": "水",
  "周四": "木",
  "周五": "金",
  "周六": "土",
  "年": "年",
  "月": "か月",
  "日 ": "日 ",
  "（今天）": "（今日）",
  "（昨天）": "（昨日）",
  "读取失败（HTTP ": "読み取りに失敗しました（HTTP ",
  "消费": "支出",
  "自动记账": "自動記帳",
  "全部账目": "すべての記録",
  "正在读取全部账目…": "すべての記録を読み込み中…",
  "暂时无法读取账目，请重试。": "現在、記録を読み込めません。再試行してください。",
  "自动记账 + 手工补录的全部流水，按天倒序。共 ": "自動記帳と手動入力のすべての取引を日付の新しい順に表示。合計 ",
  " 笔：支出 ¥": " 件：支出 ¥",
  "，收入 ¥": "、収入 ¥",
  "读取失败：": "読み取りに失敗しました：",
  "这里还没有账目。": "まだ記録がありません。",
  "已加载合计 · 支出 ": "読み込み済み合計 · 支出 ",
  " 收入 ": " 収入 ",
  "加载中…": "読み込み中…",
  "重试读取": "再読み込み",
  "加载更多（还有 ": "さらに読み込む（残り ",
  " 笔）": " 件）",
  "你好！我是 DeepSeek 智能语音分身，随时为您服务。": "こんにちは！DeepSeek のスマート音声アシスタントです。いつでもお手伝いします。",
  "这一页通过手机壳的桥（dshshell）执行解压 / 起引擎 / 授权等动作；桌面浏览器里没有这条通道。": "このページはアプリのシェルブリッジ（dshshell）経由で展開・エンジン起動・権限付与などの操作を行います。デスクトップブラウザにはこの経路がありません。",
  "进入模型分工": "モデルの役割へ進む",
  "授予权限": "権限を付与",
  "root / Shizuku 二选一即可（root 优先）。root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；设备没 root 时这一项显示": "root か Shizuku のどちらかで十分です（root が優先）。root は root マネージャー（Magisk / KernelSU）で、あなたがこのアプリに付与する必要があります。root のない端末では、この項目は次のように表示されます：",
  "管理": "管理",
  "去授权": "認証する",
  "AI 工作区（可选）": "AI ワークスペース（任意）",
  "未设置（AI 文件操作在内部目录）": "未設定（AI のファイル操作は内部ディレクトリで行います）",
  "选择": "選択",
  "更改": "変更",
  "插件": "プラグイン",
  "关掉的插件不加载：工具不进 AI 的工具表，也少占上下文。改动在重启引擎后生效。": "オフにしたプラグインは読み込まれません。ツールは AI のツール一覧に入らず、コンテキストも節約できます。変更はエンジンの再起動後に反映されます。",
  "重启引擎": "エンジンを再起動",
  "插件的加载与关闭要重启引擎才生效。": "プラグインの読み込みと停止は、エンジンを再起動しないと反映されません。",
  "正在重启引擎…": "エンジンを再起動中…",
  "重启引擎生效": "エンジンを再起動すると反映",
  "自建环境": "セルフビルド環境",
  "正在安装，请保持网络与前台。": "インストール中です。ネットワークを維持し、アプリを前面に置いたままにしてください。",
  "取消安装": "インストールをキャンセル",
  "重新安装自建环境": "セルフビルド環境を再インストール",
  "下载并安装自建环境": "セルフビルド環境をダウンロードしてインストール",
  "重新安装 / 修复自建环境？": "セルフビルド環境を再インストール / 修復しますか？",
  "开始下载并安装自建环境？": "セルフビルド環境のダウンロードとインストールを開始しますか？",
  "（约 193MB，保持前台与网络）": "（約193MB、アプリを前面に置いたままネットワークを維持してください）",
  "已开始下载安装…": "ダウンロードとインストールを開始しました…",
  "用 ": "「",
  " 重新安装 / 修复": "」で再インストール / 修復",
  "从 ": "「",
  " 下载安装": "」からダウンロードしてインストール",
  "正在查询…": "確認中…",
  "重新查询两个仓库": "2つのリポジトリを再確認",
  "查询两个仓库": "2つのリポジトリを確認",
  "（由 App 指定）": "（アプリが指定）",
  "当前：": "現在：",
  "从应用私有目录加载 · 切换会重启一次引擎": "アプリのプライベートディレクトリから読み込み · 切り替えるとエンジンが一度再起動します",
  "从 APK 的 payload/dshroot 加载 · 永远兜底": "APK の payload/dshroot から読み込み · 常にフォールバック",
  "（使用中）": "（使用中）",
  "切换到 ": "切り替え先: ",
  "切换中，引擎会重启…": "切り替え中です。エンジンが再起動します…",
  "切换": "切り替え",
  "已删除": "削除済み",
  "删除": "削除",
  "已安装": "インストール済み",
  "先校验 sha256，再解压到应用私有目录（约十几秒到一分钟），不会重启引擎。": "先に sha256 を検証し、アプリのプライベートディレクトリに展開します（十数秒から1分程度）。エンジンは再起動しません。",
  "安装中…": "インストール中…",
  "安装": "インストール",
  "可安装": "インストール可能",
  "目录：": "ディレクトリ：",
  "已回退，下次启动引擎生效": "フォールバックしました。次回のエンジン起動時に反映されます",
  "语音交互与 TTS 调音台": "音声インタラクションと TTS ミキサー",
  "全能语音中枢：支持端侧低功耗语音唤醒、多模型超自然 TTS 音色调优、一句话连贯问答与小鲸鱼悬浮球对讲。": "オールインワンの音声ハブ：端末側の低消費電力ウェイクワード、複数モデルの自然な TTS 音色調整、一息での連続 Q&A、クジラのフローティングボールによる通話に対応。",
  "⚡ 语音唤醒与识别 (Wake-up & STT)": "⚡ 音声ウェイクと認識 (Wake-up & STT)",
  "语音热词唤醒": "音声ウェイクワード",
  "🟢 待命监听中 · 喊出唤醒词自动开麦（支持一句话直达）": "🟢 待機中 · ウェイクワードを言うとマイクが自動でオンになります（一息モード対応）",
  "已关闭（更省电，仍可通过长按悬浮球或耳机按键随时唤醒）": "オフ（省電力。フローティングボールの長押しやヘッドセットのボタンでいつでも起動できます）",
  "自定义唤醒词": "カスタムウェイクワード",
  "当前唤醒词：": "現在のウェイクワード：",
  "（支持同音字与拼音智能容错）": "（同音異義字とピンインの寛容なマッチングに対応）",
  "请输入自定义唤醒词（支持多个，逗号隔开）：": "カスタムウェイクワードを入力（複数可、カンマ区切り）：",
  "修改": "変更",
  "唤醒交互模式": "ウェイク時のインタラクションモード",
  "双步交互：喊唤醒词 ➔ 叮~ 冒泡提示 ➔ 等待您说指令": "2段階：ウェイクワードを言う ➔ ピコンと通知が出る ➔ 指示を待つ",
  "一句话直达：一口气说「小鲸鱼 帮我查天气」连贯执行（推荐）": "一息モード：一気に「小鲸鱼 天気を調べて」と言って連続実行（推奨）",
  "一句话直达": "一息モード",
  "双步等待": "2段階待機",
  "🔊 TTS 语音模型与音色调音台": "🔊 TTS 音声モデルと音色ミキサー",
  "自动朗读": "自動読み上げ",
  "开启后助手每条回复自动朗读；关掉就完全安静": "オンにするとアシスタントの返信を毎回読み上げます。オフにすると完全に無音になります",
  "开启": "オン",
  "TTS 播报引擎": "TTS 再生エンジン",
  "官方接口或你自己的模型，两条都真能出声": "公式エンドポイントか、あなたのモデルのどちらでも実際に音声を出せます",
  "DeepSeek 官方": "DeepSeek 公式",
  "官方音色（点击切换）": "公式音色（タップして切り替え）",
  "已切换音色：": "音色を切り替えました: ",
  "播报语速": "読み上げ速度",
  "当前倍速：": "現在の速度：",
  "x（标准为 1.0x）": "x（標準は 1.0x）",
  "0.8x 舒缓": "0.8x ゆっくり",
  "1.0x 标准": "1.0x 標準",
  "1.25x 快速": "1.25x 速め",
  "1.5x 极速": "1.5x 最速",
  "⚙️ 云端 TTS / 中转站 API 配置": "⚙️ クラウド TTS / 中継 API 設定",
  "支持 OpenAI、CosyVoice、豆包TTS、FishSpeech 等兼容接口": "OpenAI、CosyVoice、Doubao TTS、FishSpeech などの互換 API に対応",
  "API 地址，如 https://api.openai.com/v1/audio/speech": "API アドレス（例: https://api.openai.com/v1/audio/speech）",
  "API Key (sk-...)，留空默认使用系统环境变量": "API Key (sk-...)。空欄の場合はシステム環境変数を使用します",
  "模型名称，如 tts-1 / cosyvoice-v1 / doubao-tts": "モデル名（例: tts-1 / cosyvoice-v1 / doubao-tts）",
  "音色名（可选，照你的模型文档填，如 alloy / zh_female_1）": "音色名（任意。モデルのドキュメントに従って入力。例: alloy / zh_female_1）",
  "拉到 ": "音色を",
  " 个音色": " 個取得しました",
  "没拉到音色，手填就行": "音色を取得できませんでした。手動で入力してください",
  "🔄 拉取音色列表": "🔄 音色リストを取得",
  "已选音色：": "選択した音色: ",
  "🎧 实时试听与对讲调音 (Live Audition)": "🎧 リアルタイム試聴と通話の調整 (Live Audition)",
  "🎵 试听文案与声音测试": "🎵 試聴テキストと音声テスト",
  "输入试听文案...": "試聴テキストを入力...",
  "正在生成并播报语音…": "音声を生成して再生中…",
  "正在播报…": "再生中…",
  "🎵 试听当前音色": "🎵 現在の音色を試聴",
  "已播放提示音": "通知音を再生しました",
  "🔔 提示音": "🔔 通知音",
  "已开麦收音": "マイクをオンにしました",
  "🎤 实时开麦": "🎤 マイクをオンにする",
  "💡 提示：按蓝牙耳机播放/暂停键，或长按桌宠小鲸鱼悬浮球，也可一键唤醒语音对讲。": "💡 ヒント：Bluetooth ヘッドセットの再生/一時停止ボタンを押すか、クジラのペットのフローティングボールを長押しすると、音声通話をワンタッチで起動できます。",
  "智能生活助理": "スマート生活アシスタント",
  "全自动无感感知：短信/通知验证码自动提取写入剪贴板、微信/支付宝/银行动账自动记账、快递取件码聚合与定时任务调度。": "全自動の認識：SMS・通知から確認コードを自動抽出してクリップボードに書き込み、WeChat・Alipay・銀行の入出金を自動記帳、宅配便の受取コードを集約し、タスクをスケジュールします。",
  "生活助理守护进程：运行中": "生活アシスタントのデーモン：実行中",
  "生活助理守护进程：未运行": "生活アシスタントのデーモン：停止中",
  "正在实时监听系统通知流，自动提取验证码、记账与包裹": "システム通知ストリームをリアルタイムで監視し、確認コード・入出金・荷物を自動で抽出しています",
  "启动后可在后台自动感知通知并写入剪贴板与记账数据库": "起動するとバックグラウンドで通知を自動認識し、クリップボードと記帳データベースに書き込みます",
  "正在重启守护进程…": "デーモンを再起動中…",
  "重启": "再起動",
  "已停止守护进程": "デーモンを停止しました",
  "停止": "停止",
  "正在启动守护进程…": "デーモンを起動中…",
  "启动守护": "デーモンを起動",
  "🌟 情境模式与每日简报": "🌟 シーン別モードと毎日のブリーフィング",
  "正在生成晨间生活早报…": "朝の生活ブリーフィングを生成中…",
  "早报已生成并推送系统通知": "朝のブリーフィングを生成し、システム通知で送信しました",
  "☀️ 晨间早报": "☀️ 朝のブリーフィング",
  "正在生成晚间收支复盘…": "夜の収支レビューを生成中…",
  "复盘已生成并推送系统通知": "レビューを生成し、システム通知で送信しました",
  "🌙 晚间复盘": "🌙 夜の振り返り",
  "早晨汇总包裹与记账预算，夜间复盘今日开销流水与未取提醒": "朝は荷物と記帳予算をまとめ、夜は今日の支出と未受取のリマインダーを振り返ります",
  "📦 待取快递包裹 (": "📦 受取待ちの荷物 (",
  "件)": "件)",
  "正在扫描历史通知…": "過去の通知をスキャン中…",
  "扫描通知": "通知をスキャン",
  "🎉 暂无待取包裹，所有快递都已取完！": "🎉 受取待ちの荷物はありません。すべて受け取り済みです！",
  "快递": "荷物",
  "快递驿站/柜": "宅配便の受取所 / ロッカー",
  "已标记取件完成": "受取済みにしました",
  "已取": "受取済み",
  "💰 今日记账与消费流水": "💰 今日の記帳と支出履歴",
  "支出: ": "支出: ",
  "  收入: ": "  収入: ",
  "账户余额：": "口座残高: ",
  "账户": "口座",
  "本月净收入 ": "今月の純収入 ",
  "本月净支出 ": "今月の純支出 ",
  " · 支出 ¥": " · 支出 ¥",
  " / 收入 ¥": " / 収入 ¥",
  "今日暂无新记账记录。收到微信/支付宝/银行支付通知时将自动记账。": "今日の新しい記帳はまだありません。WeChat / Alipay / 銀行の支払い通知を受け取ると自動で記帳されます。",
  "今日还有 ": "今日はほかに ",
  " 笔未显示（进「全部账目」看）": " 件非表示（「すべての記録」で確認）",
  "全部账目（共 ": "すべての記録（全 ",
  " 笔）›": " 件）›",
  "📱 最近验证码": "📱 最近の確認コード",
  "收到自动复制进剪贴板": "受信すると自動でクリップボードにコピーされます",
  "暂无最近验证码记录。": "最近の確認コードの記録はありません。",
  "短信验证码": "SMS 確認コード",
  "验证码已复制": "確認コードをコピーしました",
  "复制": "コピー",
  "⏰ 定时任务 (": "⏰ スケジュール済みタスク (",
  "项)": "件)",
  "生活助理任务读取失败: ": "生活アシスタントのタスクを読み取れませんでした: ",
  "暂无等待触发的任务。": "待機中のタスクはありません。",
  "App 闹钟": "App アラーム",
  "生活助理": "生活アシスタント",
  "每天": "毎日",
  "每 ": "毎 ",
  " 分钟": " 分",
  "一次性": "1回のみ",
  "等待触发": "待機中",
  " · 下次: ": " · 次回: ",
  "正在执行生活助理任务…": "生活アシスタントのタスクを実行中…",
  "立即执行": "今すぐ実行",
  "取消请求已提交": "キャンセルリクエストを送信しました",
  "删除定时任务": "スケジュール済みタスクを削除",
  "确定删除 App 闹钟任务「": "App アラームタスク「",
  "」？会从任务列表里移除。注意：已经注册进系统的闹钟在老版本 App 上撤不掉，可能仍触发最后一次。": "」を削除しますか？タスク一覧から削除されます。注意：すでにシステムに登録されたアラームは旧バージョンの App では取り消せず、最後の1回が発火する可能性があります。",
  "确定永久删除生活助理任务「": "生活アシスタントのタスク「",
  "」？删除后不会再触发，也无法从界面恢复。": "」を完全に削除しますか？削除すると二度と発火せず、画面から復元することもできません。",
  "已删除任务: ": "タスクを削除しました: ",
  "最近执行记录 (": "最近の実行履歴 (",
  "暂无 App 闹钟执行记录。": "App アラームの実行履歴はまだありません。",
  "取消 = 暂停（阻止后续触发，已开始的会继续）；删除 = 从列表永久移除。App 闹钟任务的登记行会被清掉，但老版本 App 里已注册进系统的闹钟撤不掉，可能仍触发最后一次。": "キャンセル = 一時停止（今後の発火を止め、開始済みのものは継続）、削除 = リストから完全に削除。App アラームタスクの登録行は消えますが、旧バージョンの App でシステムに登録済みのアラームは取り消せず、最後の1回が発火する可能性があります。",
  "系统权限": "システム権限",
 "本地知识库": "ローカル知識ベース",
 "局域网协同": "LAN 連携",
 "本地知识库与全域检索": "ローカル知識ベースと全体検索",
  "零 Token 开销端侧语义检索：全域扫描手机 Download / Documents 目录文档，支持随时快速剪藏笔记并实时构建倒排索引。": "トークン消費ゼロの端末内セマンティック検索：端末の Download / Documents ディレクトリの文書を全体スキャンし、いつでも素早くクリップしたノートをリアルタイムに転置インデックスへ登録します。",
  "🔍 本地全域秒级检索": "🔍 ローカル全体を秒単位で検索",
  "输入问题、代码关键词或文档标题...": "質問、コードのキーワード、文書タイトルを入力...",
  "检索中…": "検索中…",
  "搜索": "検索",
  "未找到相关匹配段落。": "一致する段落が見つかりませんでした。",
  "📝 随手剪藏 (Quick Clip)": "📝 クイッククリップ (Quick Clip)",
  "笔记/剪藏标题 (如: 关键配置备份)": "ノート / クリップのタイトル（例: 重要な設定のバックアップ）",
  "粘贴网页摘录、代码片段或备忘事项...": "Web ページの抜粋、コードスニペット、メモを貼り付け...",
  "剪藏成功并已自动建立索引！": "クリップして自動でインデックスを作成しました！",
  "剪藏失败: ": "クリップに失敗しました: ",
  "保存并索引": "保存してインデックスを作成",
  "📚 已建索引库 (": "📚 作成済みのインデックス (",
  " 个)": " 件)",
  "暂无已构建知识库。": "作成済みの知識ベースはまだありません。",
  "文件: ": "ファイル: ",
  " 个 · 切片: ": " 件 · チャンク: ",
  "局域网协同与隔空投送": "LAN 連携と AirDrop",
  "局域网访问": "LAN アクセス",
  "已开启 · 引擎绑 ": "オン · エンジンのバインド先 ",
  " · 同网段浏览器可直连": " · 同じサブネットのブラウザから直接接続できます",
  "已关闭 · 只有手机自己能打开。开启会重启引擎（几秒）": "オフ · スマホ本体からのみ接続できます。オンにするとエンジンが再起動します（数秒）",
  "已开启，引擎重启中…": "オンにしました。エンジンを再起動中…",
  "已关闭局域网访问": "LAN アクセスをオフにしました",
  "操作失败": "操作に失敗しました",
  " · 带登录令牌，点开即用": " · ログイントークン付き、開くだけですぐ使えます",
  " · 无令牌，需手动带 token": " · トークンなし、手動で token を付ける必要があります",
  "令牌走明文 HTTP（同网段可嗅探），只在可信 Wi-Fi 下开启；不用时记得关掉。": "トークンは平文 HTTP で送られます（同じサブネット内で傍受可能）。信頼できる Wi-Fi でのみオンにし、使わないときはオフにしてください。",
  "🌐 局域网访问地址": "🌐 LAN アクセスアドレス",
  "未连接局域网 Wi-Fi。请连接同一 Wi-Fi 后刷新。": "LAN の Wi-Fi に接続していません。同じ Wi-Fi に接続してから更新してください。",
  " · 电脑浏览器直接打开": " · PC のブラウザで直接開けます",
  "📋 跨设备双向剪贴板": "📋 デバイス間の双方向クリップボード",
  "输入文本推送至手机剪贴板...": "テキストを入力してスマホのクリップボードに送信...",
  "当前手机剪贴板: ": "現在のスマホのクリップボード: ",
  "空": "空",
  "已同步推送到手机剪贴板": "スマホのクリップボードに送信しました",
  "推送到手机": "スマホに送信",
  "📦 隔空投送文件箱 (": "📦 AirDrop ファイルボックス (",
  "暂无投送文件。电脑端可通过 /lan-mesh 接口快速投送文件至手机。": "転送されたファイルはありません。PC から /lan-mesh エンドポイント経由ですぐにファイルをスマホへ送れます。",
  "日志": "ログ",
  "「查看」直接看末尾 200 行；「分享」调用系统分享（QQ / 微信 / 邮件…都能选），正文里带完整日志路径与末尾 400 行。日志会随使用不断追加，太长不好读时可「清空日志」。": "「表示」で末尾200行を直接確認でき、「共有」でシステム共有（QQ / WeChat / メールなど）を呼び出します。本文には完全なログパスと末尾400行が含まれます。ログは使用に伴って増え続けるため、長くなりすぎたら「ログを消去」してください。",
  "查看日志": "ログを見る",
  "分享": "共有",
  "清空日志": "ログを消去",
  "\\n\\n清空不影响正在运行的引擎，之后的新日志会继续正常写入。": "\\n\\n消去しても実行中のエンジンには影響しません。以降の新しいログも通常どおり書き込まれます。",
  "日志已清空": "ログを消去しました",
  "运行环境": "実行環境",
  "重新解压": "再展開",
  "会覆盖内部运行环境与内核树（会话 / 凭证 / 设置都在 dshhome，不受影响）。继续？": "内部の実行環境とカーネルツリーを上書きします（セッション / 認証情報 / 設定は dshhome にあり影響しません）。続行しますか？",
  "正在重新解压…": "再展開中…",
  "解压中…": "展開中…",
  "解压文件": "ファイルを展開",
  "当前会话会被中断一会儿，界面会自己连回来。": "現在のセッションは一時的に切断されますが、画面は自動で再接続します。",
  "停止引擎": "エンジンを停止",
  "停止后这个设置页也会跟着断开，需要重新启动引擎。": "停止するとこの設定ページも切断されます。エンジンを再起動してください。",
  "正在停止引擎…": "エンジンを停止中…",
  "启动中…": "起動中…",
  "启动引擎": "エンジンを起動",
  "运行中": "実行中",
  "端口": "ポート",
  "引擎与维护": "エンジンとメンテナンス",
  "引擎状态每 2 秒自动刷新。端口、重新检测和内核版本在「安卓壳设置」里。": "エンジンの状態は2秒ごとに自動更新されます。ポート、再検出、カーネルバージョンは「Android シェル設定」にあります。",
  "通知历史": "通知履歴",
  "查看最近 100 条 AI 通知的完整内容": "最近の AI 通知100件の全文を表示",
  "查看": "表示",
  "暂无通知": "通知はまだありません",
  "读取通知历史失败：": "通知履歴の読み取りに失敗しました：",
  "（无标题）": "（タイトルなし）",
  "救援": "レスキュー",
  "安全模式：已开启": "セーフモード：オン",
  "安全模式": "セーフモード",
  "退出安全模式": "セーフモードを終了",
  "安全模式启动": "セーフモードで起動",
  "会把旁置的用户层还回去，并重启引擎。": "退避したユーザーレイヤーを元に戻し、エンジンを再起動します。",
  "会旁置 profile 的用户层，用出厂配置启动引擎（会话 / 凭证 / 设置都还在）。": "プロファイルのユーザーレイヤーを退避し、工場出荷時の設定でエンジンを起動します（セッション / 認証情報 / 設定は残ります）。",
  "正在退出安全模式…": "セーフモードを終了中…",
  "正在进入安全模式…": "セーフモードに入っています…",
  "导出全部数据": "すべてのデータをエクスポート",
  "把 dshhome（会话/凭证/设置）打包至 DSH_Backups": "dshhome（セッション / 認証情報 / 設定）を DSH_Backups にパッケージ",
  "导出": "エクスポート",
  "从备份导入还原": "バックアップから復元",
  "选择之前导出的 zip 压缩包，还原 dshhome": "以前エクスポートした zip を選んで dshhome を復元",
  "选择文件": "ファイルを選択",
  "从时光机快照还原": "タイムマシンのスナップショットから復元",
  "选择时光机生成的 .dshbackup，还原全站资产（记忆 / 会话 / 配置）": "タイムマシンが生成した .dshbackup を選び、全体の資産（記憶 / セッション / 設定）を復元",
  "备份与恢复": "バックアップと復元",
  "导出 / 导入 dshhome，或从时光机快照还原全站资产": "dshhome のエクスポート / インポート、またはタイムマシンのスナップショットから全資産を復元",
  "导出的是 dshhome（会话 / 凭证 / 设置）。导入与快照还原会覆盖同名内容，动手前先导一份现在的。": "エクスポートされるのは dshhome（セッション / 認証情報 / 設定）です。インポートやスナップショットからの復元は同名の内容を上書きするので、先に現在のものをエクスポートしておいてください。",
  "会用压缩包里的 dshhome 覆盖现在这份（会话 / 凭证 / 设置）。继续？": "アーカイブ内の dshhome で現在の dshhome（セッション / 認証情報 / 設定）を上書きします。続行しますか？",
  "会覆盖记忆库、会话与配置。继续？": "記憶ストア、セッション、設定を上書きします。続行しますか？",
  "正在还原…": "復元中…",
  "运行": "実行環境",
  "恢复": "復旧",
  "内核与环境": "カーネルと環境",
  "关于": "このアプリについて",
  "知识库": "知識ベース",
  "权限": "権限",
  "语音": "音声",
  "局域网": "LAN",
  "生活": "生活",
  "账本": "家計簿",
  "设置": "設定",
  "查看当前模型 · 按任务切换 · 调整思考深度": "現在のモデルを確認 · タスク別に切り替え · 思考の深さを調整",
  "进入": "開く",
  "验证码 · 待取快递 · 自动记账 · 定时任务": "確認コード · 受取待ちの荷物 · 自動記帳 · スケジュール済みタスク",
  "守护中": "実行中",
  "未启动": "未起動",
  "秒级全文搜索 · 随手剪藏 · 0 Token 端侧 RAG": "秒単位の全文検索 · クイッククリップ · トークン0の端末内 RAG",
  " 个库": " ライブラリ",
  "已就绪": "準備完了",
  "跨设备剪贴板双向同步 · 电脑文件秒传投送": "デバイス間クリップボードの双方向同期 · PC からのファイル即時転送",
  " 个IP": " 個の IP",
  "语音唤醒 · 多模型 TTS 音色 · 实时对讲调音": "音声ウェイク · 複数モデルの TTS 音色 · リアルタイム通話調整",
  "已开启": "オン",
  "已配置": "設定済み",
  "存储 · 通知 · 悬浮窗 · 电池 · root · Shizuku · 无障碍": "ストレージ · 通知 · フローティングウィンドウ · バッテリー · root · Shizuku · アクセシビリティ",
  "关掉用不到的，省上下文": "使わないものはオフにして、コンテキストを節約",
  "在手机上自己编译 / 打包 / 签名（可选，约 193MB）": "スマホ上で自分でコンパイル / パッケージ / 署名（任意、約193MB）",
  "时光机全站备份": "タイムマシンの全体バックアップ",
  "一键打包记忆库、历史会话与配置": "記憶ストア、履歴セッション、設定をワンタップでパッケージ",
  "立即备份": "今すぐバックアップ",
  "界面主题": "テーマ",
  "跟随系统": "システムに合わせる",
  "浅色": "ライト",
  "深色": "ダーク",
  "检查更新": "アップデートを確認",
  "安卓壳设置": "Android シェル設定",
  "引擎端口 · 版本与内核信息": "エンジンポート · バージョンとカーネル情報",
  "当前版本 ": "現在のバージョン ",
  "检查": "確認",
  "QQ 交流群": "QQ 交流グループ",
  "群号 1050918023 · 装不上、想问两句都可以来": "グループ番号 1050918023 · インストールできないときや質問があるときはどうぞ",
  "正在打开 QQ 群…": "QQ グループを開いています…",
  "群号 1050918023，复制到 QQ 里搜索即可": "グループ番号 1050918023。コピーして QQ で検索してください",
  "加入": "参加",
  "开源主页与 Star 支持": "オープンソースページと Star での応援",
  "欢迎前往 GitHub 给作者点一颗 ⭐ 支持！": "GitHub で作者に ⭐ を付けて応援してください！",
  "正在打开 GitHub 开源主页…": "GitHub のオープンソースページを開いています…",
  "去 Star ⭐": "Star する ⭐",
  "覆盖安装后需要重新解压；平时只用到「启动引擎」。": "上書きインストール後は再展開が必要です。普段は「エンジンを起動」だけで足ります。",
  "需要在更新后的安卓 App 内使用": "更新後の Android アプリ内で使用してください",
  "无效附件大小": "添付ファイルのサイズが無効です",
  "分享附件总量超过 32MB": "共有する添付ファイルの合計が 32MB を超えています",
  "附件分块不完整": "添付ファイルのチャンクが不完全です",
  "附件长度不匹配": "添付ファイルの長さが一致しません",
  "草稿暂时不可编辑，请稍后重试": "下書きは一時的に編集できません。しばらくしてから再試行してください",
  "草稿已改变，请重新选择加入草稿": "下書きが変更されました。「下書きに追加」をもう一度選んでください",
  "听写已加入草稿": "ディクテーションを下書きに追加しました",
  "草稿已改变，转写已保留，可手动加入": "下書きが変更されました。書き起こしは保持されているので、手動で追加できます",
  "未识别到内容": "内容を認識できませんでした",
  "听写已取消": "ディクテーションをキャンセルしました",
  "自动挂载失败：": "自動マウントに失敗しました：",
  "，可点「加入草稿」": "。「下書きに追加」をタップできます",
  "App 没响应，等两秒再点一次。": "App が応答しません。2秒待ってからもう一度タップしてください。",
  "root / Shizuku 二选一即可（root 优先）。root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；设备没 root 时这一项显示「本机无 root」。": "root か Shizuku のどちらかで十分です（root が優先）。root は root マネージャー（Magisk / KernelSU）で、あなたがこのアプリに付与する必要があります。root のない端末では、この項目に「本機に root なし」と表示されます。",
  "内核就是引擎跑的那棵 node 包（bin.js + node_modules），随 APK 一起出厂，不经任何替换。": "カーネルはエンジンが実行する node パッケージ（bin.js + node_modules）です。APK に同梱されて出荷され、置き換えられることはありません。",
  "介绍": "このアプリについて",
  "开源说明": "オープンソースについて",
  "问题自查": "セルフ診断",
  "插件开关": "プラグインのオン・オフ",
  "关掉的插件不加载，改完重启引擎生效": "オフにしたプラグインは読み込まれません。変更後はエンジンを再起動すると反映されます",
  "这个 App 是什么、里面有什么、占多少空间": "この App とは何か、中身は何か、どれくらいの容量を使うか",
  "MIT 为主，虚拟屏那部分来自 Operit": "主に MIT、仮想画面の部分は Operit 由来",
  "起不来、装不上、权限没反应，先看这里": "起動しない、インストールできない、権限が反応しない。まずはここを確認",
  "正在用浏览器打开…": "ブラウザで開いています…",
  "把电脑上的 DeepSeek Harness 整个搬进安卓：引擎、会话、插件、技能、记忆都在本机跑，不依赖电脑，也不是网页套壳。": "PC の DeepSeek Harness を丸ごと Android へ：エンジン、セッション、プラグイン、スキル、記憶はすべて端末内で動作し、PC には依存しません。Web サイトのラッパーでもありません。",
  "里面有什么": "中身",
  "和电脑版 DSH 的关系": "PC 版 DSH との関係",
  "内核是同一套 @deepseek-ai/dsh，能力对齐；差别在壳 —— 手机上多了无障碍、通知、NFC、悬浮球、虚拟屏这些「系统级手脚」，也多了对应的权限要你给。": "カーネルは同じ @deepseek-ai/dsh なので、機能は揃っています。違いはシェルです。スマホにはアクセシビリティ、通知、NFC、フローティングボール、仮想画面といった「システムレベルの手足」が加わり、それに対応する権限の付与も必要になります。",
  "体积与占用": "サイズと使用容量",
  "安装包约 117 MB；安装后应用数据约 0.6 GB（运行时 + 引擎 + 会话）；构建环境另外按需下载，约 193 MB、解压后约 340 MB。不需要 root，只有虚拟屏这类特权能力才要 root 或 Shizuku。": "APK は約 117MB、インストール後のアプリデータは約 0.6GB（ランタイム + エンジン + セッション）です。ビルド環境は別途必要時にダウンロードし、約 193MB、展開後は約 340MB です。root は不要で、仮想画面のような特権機能にだけ root か Shizuku が必要です。",
  "数据在哪": "データの場所",
  "全部在应用私有目录里，卸载即清空 —— 所以升级请覆盖安装，不要卸载重装。要挪机器或怕出事，用「恢复 → 备份与恢复」导出成单个文件。": "すべてアプリのプライベートディレクトリにあり、アンインストールすると消去されます。そのためアップデートは上書きインストールで行い、アンインストールしてから入れ直さないでください。機種変更や万が一に備えて、「復旧 → バックアップと復元」から1つのファイルにエクスポートしておけます。",
  "本仓库整体是 MIT：你可以自由使用、修改、再发布，保留版权声明与许可原文即可。": "このリポジトリ全体は MIT ライセンスです。自由に使用、変更、再配布できます。著作権表示とライセンス原文は残してください。",
  "本仓库主体": "本リポジトリの本体",
  "App 外壳、四个自研插件、随包技能、补丁面、构建脚本与文档 —— MIT License，Copyright (c) 2026 zhou-gu24。": "App シェル、4つの自製プラグイン、同梱スキル、パッチ面、ビルドスクリプトとドキュメント —— MIT License、Copyright (c) 2026 zhou-gu24。",
  "虚拟屏（vscreen）": "仮想画面（vscreen）",
  "这一块移植自 Operit 的 shower 模块，按 LGPL-3.0 分发。改它的文件要沿用 LGPL-3.0 并保留原始声明；仓库其余部分不受影响，不必跟着开源。本仓库本身就是它的完整对应源码，随时可以取下来自己编译。": "この部分は Operit の shower モジュールから移植され、LGPL-3.0 で配布されています。そのファイルを変更する場合は LGPL-3.0 を引き継ぎ、元の表示を保持する必要があります。リポジトリのその他の部分は影響を受けず、合わせてオープンソースにする必要はありません。このリポジトリ自体が対応する完全なソースコードであり、いつでも取得して自分でビルドできます。",
  "上游与依赖": "上流と依存関係",
  "旧安卓壳与适配层": "旧 Android シェルとアダプテーション層",
  "旧版安卓壳与适配层来自 woaiys3 的 deepseek-harness-android-app（MIT License，Copyright (c) 2026 woaiys3）这份早期 DSH 安卓移植：壳骨架（WebView + Service 结构、payload 打包、权限引导）与当时的安卓适配都出自那份代码，本项目早期也在其上做过补丁与增强；此后旧壳与旧适配层一直没再专门优化。": "旧 Android シェルとアダプテーション層は、woaiys3 の deepseek-harness-android-app（MIT License、Copyright (c) 2026 woaiys3）という初期の DSH Android 移植に由来します。シェルの骨組み（WebView + Service 構成、payload パッケージング、権限オンボーディング）と当時の Android アダプテーションはすべてそのコードから来ており、このプロジェクトも初期にその上でパッチや拡張を行っていました。その後、旧シェルと旧アダプテーション層は特に最適化されていません。",
  "当前的壳与适配层（已重构）": "現在のシェルとアダプテーション層（再構築済み）",
  "现在的安卓壳（shell-v2）与适配层（统一的系统桥，图像、文件锁、PTY、ripgrep 与平台桥）已重构：壳核心、系统桥与平台桥都是新写的实现，不再沿用旧壳的 MainActivity；旧壳（v118）冻结只读、仅作历史参照，不参与当前版本的发货。旧骨架的 MIT 版权与许可声明保留在 LICENSE / THIRD_PARTY_NOTICES 和本节中。": "現在の Android シェル（shell-v2）とアダプテーション層（画像、ファイルロック、PTY、ripgrep、プラットフォームブリッジを統一したシステムブリッジ）は再構築されました。シェルコア、システムブリッジ、プラットフォームブリッジはすべて新規実装で、旧シェルの MainActivity は使っていません。旧シェル（v118）は読み取り専用で凍結され、歴史的な参照のみで、現在のリリースには含まれません。旧骨組みの MIT 著作権とライセンス表示は LICENSE / THIRD_PARTY_NOTICES と本セクションに残されています。",
  "引擎内核是 @deepseek-ai/dsh，版权归 DeepSeek，本项目不对它主张任何权利；Shizuku 走 Apache-2.0；APK 内的 Node 运行时与 npm 依赖各归原许可。": "エンジンのカーネルは @deepseek-ai/dsh で、著作権は DeepSeek にあります。このプロジェクトはそれに対していかなる権利も主張しません。Shizuku は Apache-2.0 です。APK 内の Node ランタイムと npm 依存関係は、それぞれ元のライセンスに従います。",
  "随包技能": "同梱スキル",
  "部分技能的交互与原型思路借鉴自 DSH 与开源社区的创作者，针对安卓端重写过，不是原样搬运。": "一部のスキルは、インタラクションとプロトタイプのアイデアを DSH やオープンソースコミュニティの作成者から借り、Android 向けに書き直したもので、そのままコピーしたものではありません。",
  "看 LICENSE": "LICENSE を見る",
  "看第三方声明": "サードパーティ通知を見る",
  "下面按「最常见、最容易自己解决」排序。真解决不了，把版本号、机型、Android 版本、复现步骤和日志带上，去群里或 Issue 说。": "以下は「よくある順、自分で解決しやすい順」に並べています。どうしても解決できない場合は、バージョン番号、機種、Android バージョン、再現手順、ログを添えてグループか Issue で伝えてください。",
  "引擎起不来 / 一直转圈": "エンジンが起動しない / ずっと読み込み中のまま",
  "首次启动在解压运行时（几百 MB），视机型 1–3 分钟，先给它时间。反复失败看「恢复 → 安全模式」：它会旁置坏掉的配置、不动你的数据，通常能救回来。曾经装过插件把配置写坏的，基本都在这一步好。": "初回起動はランタイム（数百MB）を展開するため、機種によって1〜3分かかります。まずは待ってみてください。何度も失敗する場合は「復旧 → セーフモード」を試してください。壊れた設定を退避し、データには触れずに、たいてい復旧できます。プラグインを入れて設定を壊してしまったケースは、ほとんどここで直ります。",
  "装不上 / 覆盖安装失败": "インストールできない / 上書きインストールに失敗する",
  "报 UPDATE_INCOMPATIBLE 说明手机上已有签名不同的同名包（官方原版、别人的包、或你自己出的包），不是故障。⛔ 先别卸载：先「恢复 → 备份与恢复」导出全部数据，再决定。报 VERSION_DOWNGRADE 是要装的版本更低，换新版本或先备份再卸载。解析包错误一般是下载不完整，重下并核对 SHA-256。": "UPDATE_INCOMPATIBLE が表示されるのは、署名の異なる同名パッケージがすでにインストールされているためです（公式版、他人のビルド、自分でビルドしたものなど）。故障ではありません。⛔ すぐにアンインストールせず、まず「復旧 → バックアップと復元」からすべてのデータをエクスポートしてから判断してください。VERSION_DOWNGRADE は、インストールしようとしているバージョンが現在より低いときに出ます。新しいバージョンにしたり、バックアップしてからアンインストールしたりしてください。パッケージ解析エラーは通常ダウンロードが不完全なためです。ダウンロードし直し、SHA-256 を確認してください。",
  "root / Shizuku 显示未授权": "root / Shizuku が「未認証」と表示される",
  "root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；没 root 的设备这一项会写「本机无 root」。Shizuku 要在 Shizuku 应用里授权本应用，并且每次重启后重新启动 Shizuku 服务。两个都没有也能聊天，只是特权类功能不可用。": "root は root マネージャー（Magisk / KernelSU）で、あなたがこのアプリに付与する必要があります。root のない端末では、この項目に「本機に root なし」と表示されます。Shizuku は Shizuku アプリでこのアプリを認証し、再起動のたびに Shizuku サービスを再起動する必要があります。どちらもなくてもチャットはできますが、特権機能だけが使えません。",
  "想自己出包": "自分でパッケージをビルドしたい",
  "先装「自建环境」（主包不含，约 193MB 下载 / 解压后约 340MB）。装完你在对话里说一句「出个包」就行，编译、打包、签名、装机我全在这台手机上做完，不用你敲命令。": "まず「セルフビルド環境」をインストールしてください（メインパッケージには含まれず、ダウンロード約193MB、展開後は約340MB）。準備ができたら、チャットで「パッケージを作って」と言うだけです。コンパイル、パッケージング、署名、インストールはすべてこのスマホ上で私が終わらせます。コマンドを打つ必要はありません。",
  "看常见问题": "よくある質問を見る",
  "看自建环境与出包": "セルフビルド環境とパッケージ作成ガイドを見る",
  "版本与更新": "バージョンと更新",
  "说明": "このアプリについて",
  "反馈": "フィードバック",
  "版本、开源说明、常见问题与反馈": "バージョン、オープンソース、よくある質問、フィードバック",
  "备份与迁移": "バックアップと移行",
  "一键打包全部（含记忆库与会话），或从备份整体还原": "すべてをワンタップでパッケージ（記憶ストアとセッションを含む）、またはバックアップから全体を復元",
  "一次打包全部：记忆库、所有会话、模型通道、账号凭据、技能与工具，存到 Download/DSH_Backups。还原前会自动先存一份当前状态。": "1回で全部をパッケージ：記憶ストア、すべてのセッション、モデルチャンネル、アカウントの認証情報、スキルとツールを Download/DSH_Backups に保存します。復元前には現在の状態が自動で保存されます。",
  "备份与还原": "バックアップと復元",
  "一键备份全部": "すべてをワンタップでバックアップ",
  "记忆库 + 历史会话 + 全部配置，打成一个 .dshbackup": "記憶ストア + 履歴セッション + すべての設定を、1つの .dshbackup にまとめます",
  "一键还原": "ワンタップで復元",
  "选 .dshbackup，整体覆盖记忆库、会话与配置": ".dshbackup を選び、記憶ストア、セッション、設定を丸ごと上書きします",
  "会用备份里的记忆库、所有会话与配置覆盖现在这份。还原前会先自动存一份当前状态。继续？": "バックアップ内の記憶ストア、すべてのセッション、設定で現在のものを上書きします。復元前に現在の状態が自動で保存されます。続行しますか？",
  "导入旧备份": "旧バックアップをインポート",
  "选择旧版导出的 zip 压缩包，还原 dshhome": "旧バージョンがエクスポートした zip を選び、dshhome を復元",
  "只有旧版导出的 zip 才走这里。旧格式不含记忆库，要连记忆一起备份，用上面的「一键备份全部」。": "旧バージョンがエクスポートした zip だけがここに該当します。旧形式には記憶ストアが含まれないため、記憶も一緒にバックアップするには上の「すべてをワンタップでバックアップ」を使ってください。",
  "用出厂配置启动引擎：会话、凭证、设置都还在，只把 profile 的用户层旁置。怀疑是自己改坏了的时候，先在这儿进一次，能起来就说明问题在配置里。": "工場出荷時の設定でエンジンを起動します。セッション、認証情報、設定は残し、プロファイルのユーザーレイヤーだけを退避します。自分で変更して壊した疑いがあるときは、まずここから一度入ってみてください。起動できれば原因は設定にあります。",
  "这套工具是给我用的，你不用自己敲命令。装上之后，你在对话里说一句「出个包」或者「重新打一版」，我就自己编译、打包、签名、装机 —— 全程在这台手机上，不碰电脑。": "このツールは私が使うためのもので、あなたがコマンドを打つ必要はありません。インストール後、チャットで「パッケージを作って」または「もう一版ビルドして」と言えば、私がコンパイル、パッケージング、署名、インストールまで行います。すべてこのスマホの上で完結し、PC は使いません。",
  "装上的是什么": "インストールされるもの",
  "下载 193MB，解压 340MB": "ダウンロード 193MB、展開後 340MB",
  "三个分卷，整包 201,977,543 字节；解压出来 1999 个条目、339MB。不装也能用 App，只是不能在这台手机上出包。": "3つの分割ファイル、合計 201,977,543 バイト。展開すると 1999 個のエントリ、339MB になります。インストールしなくてもアプリは使えますが、このスマホでパッケージを作れなくなります。",
  "这台机器上现在约 1.7GB": "この端末では現在約 1.7GB",
  "比解压出来的多出约 1.4GB，都是解压之后才用 apk add 补装的：chromium 240MB、tesseract 语言包 65MB、中日韩字体 92MB、gcc 和 python 各几十兆。出包本身只要 JDK 和那套工具链，补装的是别的活要用的。": "展開後のサイズより約 1.4GB 多いのは、展開後に apk add で追加インストールしたものです：chromium 240MB、tesseract の言語データ 65MB、CJK フォント 92MB、gcc と python がそれぞれ数十MB。パッケージ作成自体に必要なのは JDK とそのツールチェーンだけで、追加分は別の作業に使います。",
  "一个 Alpine 加一套安卓工具链": "Alpine ひとつと Android ツールチェーン一式",
  "Alpine 里带 OpenJDK 17 负责编译；工具链是 android.jar 和 d8 负责打包、apksigner 负责签名。都是出包那几步要用的东西。": "Alpine にはコンパイル用の OpenJDK 17 が入っています。ツールチェーンにはパッケージング用の android.jar と d8、署名用の apksigner があります。どれもパッケージ作成の各ステップで使うものです。",
  "⚠️ 解压必须落在内部存储：Alpine 里有九百多个符号链接，/sdcard 是 FUSE，存不了符号链接，放上去全变坏链接。下载好的分卷放在手机存储的 DeepSeekHarness/buildenv，卸载 App 也不会丢；解压出来的在 App 私有目录，卸载才清 —— 所以重装之后不用重新下载，重新解压一次就行。": "⚠️ 展開先は内部ストレージ必須です：Alpine には900以上のシンボリックリンクがあり、/sdcard は FUSE のためシンボリックリンクを保存できず、置くと全部壊れたリンクになります。ダウンロードした分割ファイルは共有ストレージの DeepSeekHarness/buildenv にあり、アプリをアンインストールしても失われません。展開されたファイルはアプリのプライベートディレクトリにあり、アンインストール時だけ消去されます。そのため再インストール後は再ダウンロード不要で、もう一度展開するだけです。",
  "出包时会碰到的三件事": "パッケージ作成で出会う3つのこと",
  "装机那一下，这个对话会断": "インストールの瞬間、この会話は途切れます",
  "覆盖安装会杀掉正在运行的 App，引擎跟着重启。所以在对话里让我出包时，最后一步我会先跟你说一声，不会闷头装。": "上書きインストールは実行中の App を終了させ、エンジンもそれに伴って再起動します。そのため、チャットでパッケージ作成を頼まれたとき、最後のステップの前に一声かけます。黙ってインストールすることはありません。",
  "自己用的包和发给别人的包不是同一把钥匙": "自分用のビルドと配布用のビルドは別の鍵です",
  "你今天装的这份用装机钥匙，自建出来的包签同一把就能原地覆盖；发给别人的发行包必须用发行钥匙，签错了他只能卸载重装，数据全没。": "今日インストールしたこの版はインストール用の鍵で署名されています。セルフビルドしたパッケージも同じ鍵で署名すれば、そのまま上書きできます。ほかの人に渡す配布パッケージは配布用の鍵でなければならず、間違った鍵で署名すると相手はアンインストールして入れ直すしかなく、データがすべて失われます。",
  "版本号得显式写": "バージョン番号は明示的に指定が必要",
  "不写就沿用骨架的旧版本号，比已装的那份低时系统会直接拒装，看起来像包坏了。": "指定しないと骨組みの古いバージョン番号がそのまま使われ、インストール済みの版より低いとシステムがインストールを拒否し、パッケージが壊れているように見えます。",
  "自己出一次包": "自分でパッケージをビルドする",
  "一条命令就够": "コマンド1つで完了",
  "在源码目录里跑这行：编译 App 侧 Java、套 overlay、打包、写版本、签名、自检，全是它。两个环境变量自己填，版本号编码要比手机上已装的大。": "ソースディレクトリでこの行を実行します。App 側の Java のコンパイル、overlay の適用、パッケージング、バージョンの書き込み、署名、自己チェックをすべて行います。2つの環境変数は自分で入力してください。バージョンコードはスマホにインストール済みのものより大きくする必要があります。",
  "拆开跑也行": "ステップを分けて実行しても可",
  "想看清每一步就拆成下面几行。注意这里没带启动页那两个 asset：改过启动页的话，还是用上面那条命令。": "各ステップを確認したい場合は、下の数行に分けて実行してください。ここには起動画面の2つの asset が含まれていないことに注意してください。起動画面を変更した場合は、上のコマンドを使ってください。",
  "复制出包命令": "パッケージ作成コマンドをコピー",
  "出包命令已复制": "パッケージ作成コマンドをコピーしました",
  "复制没成功，手动选中上面那几行吧": "コピーに失敗しました。上の数行を手動で選択してください",
  "GitHub · 欢迎 Star 支持": "GitHub · Star での応援を歓迎",
  "MIT 与第三方许可": "MIT とサードパーティライセンス",
  "一个内置的 Node 运行时加引擎内核，一个装技能的 dshhome 层，四个自研插件（设置二级页、虚拟屏、通知、文件），还有三十多个随包技能。数据都在应用私有目录，不占主屏可见空间。": "同梱の Node ランタイムとエンジンカーネル、スキルを入れる dshhome レイヤー、4つの自製プラグイン（設定のサブページ、仮想画面、通知、ファイル）、それに30以上の同梱スキル。データはすべてアプリのプライベートディレクトリにあり、ホーム画面の見える容量を占有しません。",
  "先关掉这一页再进来试试；还不行就重启 App。": "このページをいったん閉じてからもう一度開いてみてください。それでもだめなら App を再起動してください。",
  "全部在应用私有目录里，卸载即清空 —— 所以升级请覆盖安装，不要卸载重装。要挪机器或怕出事，用「备份与迁移」导出成单个文件。": "すべてアプリのプライベートディレクトリにあり、アンインストールすると消去されます。そのためアップデートは上書きインストールで行い、アンインストールしてから入れ直さないでください。機種変更や万が一に備えて、「バックアップと移行」から1つのファイルにエクスポートしておけます。",
  "它通过手机壳的桥（dshshell）读取状态与执行动作；桌面浏览器里没有这条通道。": "スマホのシェルブリッジ（dshshell）を通じて状態を読み取り、操作を実行します。デスクトップブラウザにはこの経路がありません。",
  "常见问题自查": "よくある問題のセルフチェック",
  "应用": "アプリ",
  "开源主页": "オープンソースページ",
  "报 UPDATE_INCOMPATIBLE 说明手机上已有签名不同的同名包（官方原版、别人的包、或你自己出的包），不是故障。先别卸载：先「备份与迁移」导出全部数据，再决定。报 VERSION_DOWNGRADE 是要装的版本更低，换新版本或先备份再卸载。解析包错误一般是下载不完整，重下并核对 SHA-256。": "UPDATE_INCOMPATIBLE と表示されるのは、署名の異なる同名パッケージがすでにインストールされているためです（公式版、他人のパッケージ、自分でビルドしたパッケージなど）。故障ではありません。すぐにアンインストールせず、まず「バックアップと移行」からすべてのデータをエクスポートしてから判断してください。VERSION_DOWNGRADE は、インストールしようとしているバージョンが低い場合に出ます。新しいバージョンにしたり、バックアップしてからアンインストールしたりしてください。解析エラーは通常ダウンロードが不完全なためです。再ダウンロードし、SHA-256 を確認してください。",
  "支持": "サポート",
  "设置页出错了": "設定ページでエラーが発生しました",
  "说明类型": "ドキュメントの種類",
  "这一页只在安卓应用内可用": "このページは Android アプリ内でのみ利用できます",
  "这个 App 是什么": "この App とは",
  "这个项目": "このプロジェクト",
  "首次启动在解压运行时（几百 MB），视机型 1–3 分钟，先给它时间。反复失败看「安全模式」：它会旁置坏掉的配置、不动你的数据，通常能救回来。曾经装过插件把配置写坏的，基本都在这一步好。": "初回起動はランタイム（数百MB）を展開するため、機種によって1〜3分かかります。まずは待ってみてください。何度も失敗する場合は「セーフモード」を見てください。壊れた設定を退避し、データには触れず、たいてい復旧できます。プラグインを入れて設定を壊してしまったケースは、ほとんどここで直ります。",
  " · 正在安装，请保持网络与前台。": " · インストール中です。ネットワークを維持し、アプリを前面に置いたままにしてください。",
  " · 装好立即生效，不用重启": " · インストール後すぐに有効になり、再起動は不要です",
  " 项": " 件",
  " 项 · 本机不支持 ": " 件 · この端末は非対応 ",
  "待处理 ": "保留中 ",
  "待处理 {pending} 项 · 本机不支持 {blocked} 项": "保留中 {pending} 件 · この端末は非対応 {blocked} 件",
  "AI 工作区": "AI ワークスペース",
  "API Key": "API Key",
  "API 地址": "API アドレス",
  "docx / xlsx / pptx 的页面预览": "docx / xlsx / pptx のページプレビュー",
  "一个 .dshbackup 文件，打包记忆库、所有会话、模型通道、账号凭据、技能与工具。": "記憶データベース、すべてのセッション、モデルチャンネル、アカウントの認証情報、スキルとツールをまとめた1つの .dshbackup ファイル。",
  "一口气说「小鲸鱼，帮我查天气」，连贯执行。": "一息で「小鲸鱼、天気を調べて」と言うと、続けて実行します。",
  "上一次": "前回",
  "下载": "ダウンロード",
  "下载中 ": "ダウンロード中 ",
  "下载约 48MB，解压后约 150MB": "ダウンロード約 48MB、展開後約 150MB",
  "不可用": "利用不可",
  "今日支出与未取提醒": "今日の支出と未受取のリマインダー",
  "今日记账": "今日の記帳",
  "从备份文件还原": "バックアップファイルから復元",
  "从旧版 zip 导入还原": "旧バージョンの zip からインポートして復元",
  "旧版 zip 导入（已停用）": "旧バージョンの zip インポート（廃止）",
  "已停用：旧版 zip 不再支持导入还原，请使用上面的 .dshbackup 全站备份。": "廃止：旧バージョンの zip のインポート復元はサポートされなくなりました。上の .dshbackup 全体バックアップを使ってください。",
  "只支持 .dshbackup 全站备份还原；旧版 zip 格式已不再支持导入。还原前都会自动先存一份当前状态。": ".dshbackup の全体バックアップからの復元のみ対応しています。旧バージョンの zip 形式のインポートは廃止されました。復元前には現在の状態が自動で保存されます。",
  "已取消 · 新壳固定只监听 127.0.0.1（H05 局域网访问已取消）": "キャンセル · 新しいシェルは 127.0.0.1 のみをリッスンします（H05 で LAN アクセスは廃止）",
  "局域网访问已在 H05 取消：引擎固定只监听 127.0.0.1；跨设备剪贴板与文件箱仍按 node 侧接口工作。": "H05 で LAN アクセスは廃止されました。エンジンは 127.0.0.1 のみをリッスンします。デバイス間クリップボードとファイルボックスは、引き続き node 側のインターフェースで動作します。",
  "令牌走明文 HTTP，同网段可嗅探，只在可信 Wi-Fi 下开启；不用时记得关掉。": "トークンは平文 HTTP で送られるため、同じネットワーク内で傍受される可能性があります。信頼できる Wi-Fi でのみオンにし、使わないときはオフにしてください。",
  "体积": "サイズ",
  "余额": "残高",
  "保持当前": "現在のまま",
  "免令牌": "トークン不要",
  "全站备份": "全体バックアップ",
  "全部": "すべて",
  "全部流水": "すべての取引",
  "关掉的插件不加载：工具不进 AI 的工具表，也少占上下文。": "オフにしたプラグインは読み込まれません。ツールは AI のツール一覧から外れ、コンテキストも消費しません。",
  "剪藏": "クリップ",
  "加装": "追加インストール",
  "包裹与今日预算": "荷物と今日の予算",
  "占用": "使用量",
  "占用本地空间约 ": "ローカル空間 約 ",
  "去 Star": "Star する",
  "只支持旧版导出的压缩包；不含记忆库，会覆盖 dshhome": "旧バージョンがエクスポートした圧縮ファイルのみ対応。記憶ストアは含まれず、dshhome を上書きします",
  "只旁置": "退避のみ",
  "可出包": "パッケージ作成可能",
  "唤醒": "ウェイク",
  "唤醒后的交互": "ウェイク後のインタラクション",
  "唤醒词": "ウェイクワード",
  "喊唤醒词后会有提示，等你把指令说完。": "ウェイクワードを言うと通知が出て、指示を言い終えるのを待ちます。",
  "回复结束后自动播报": "返信後に自動で読み上げ",
  "壳侧尚未提供安全模式状态": "シェル側はまだセーフモードの状態を提供していません",
  "壳侧尚未提供插件数据": "シェル側はまだプラグインのデータを提供していません",
  "壳侧尚未提供权限数据": "シェル側はまだ権限データを提供していません",
  "壳侧尚未提供自建环境状态": "シェル側はまだセルフビルド環境の状態を提供していません",
  "AI 回复时会在桌宠旁飘出一张小卡片，显示最新一段回复。": "AI が返信すると、ペットの横に小さなカードが浮かび、最新の返信を表示します。",
  "在主屏上显示虚拟屏的预览小窗，可展开、缩放，点画面即可操作。": "メイン画面に仮想画面のプレビュー小窓を表示します。展開や拡大縮小ができ、画面をタップして操作できます。",
  "复制地址": "アドレスをコピー",
  "复制失败": "コピーに失敗しました",
  "存到 Download/DSH_Backups": "Download/DSH_Backups に保存",
  "它不随安装包分发，用到再装（下载约 48MB）。不装只影响这几种文档的预览，其它功能不受影响。": "APK には同梱されていないため、必要時にインストールします（ダウンロード約 48MB）。インストールしなくても、これらの形式のプレビューに影響するだけで、ほかの機能には影響しません。",
  "安装中": "インストール中",
  "安装失败": "インストールに失敗",
  "完全不动": "まったく変更しない",
  "官方": "公式",
  "官方音色": "公式音色",
  "定时任务": "スケジュール済みタスク",
  "实时开麦": "リアルタイムマイク",
  "局域网访问开关依赖壳的 /lan 路由与真实 LAN 绑定（H05）；新壳尚未迁移，这里先禁用。跨设备剪贴板与文件箱仍按 node 侧接口工作。": "LAN アクセスのスイッチはシェルの /lan ルートと実際の LAN バインド（H05）に依存しています。新しいシェルはまだ移行していないため、ここでは無効にしています。デバイス間クリップボードとファイルボックスは、引き続き node 側のインターフェースで動作します。",
  "已启用": "有効",
  "已复制地址": "アドレスをコピーしました",
  "带令牌": "トークン付き",
  "开关": "スイッチ",
  "开麦": "マイクオン",
  "当前手机剪贴板": "スマホの現在のクリップボード",
  "当前状态": "現在の状態",
  "待取包裹": "受取待ちの荷物",
  "待命监听中 · 喊出唤醒词自动开麦": "待機中 · ウェイクワードを言うとマイクが自動でオン",
  "待处理": "保留中",
  "待授权": "権限待ち",
  "思考深度 ": "思考の深さ ",
  "手机出包工具链": "スマホ上でのパッケージ作成ツールチェーン",
  "拉取音色": "音色を取得",
  "按蓝牙耳机播放/暂停键，或长按桌宠小鲸鱼悬浮球，也可一键唤醒语音对讲。": "Bluetooth ヘッドセットの再生/一時停止ボタンを押すか、クジラのペットのフローティングボールを長押しすると、音声通話をワンタッチで起動できます。",
  "推送文本": "送信するテキスト",
  "提示音": "通知音",
  "搜索插件": "プラグインを検索",
  "搜索日志": "ログを検索",
  "搜索本机文档": "端末内の文書を検索",
  "播放": "再生",
  "支出": "支出",
  "支出 ¥{expense} · 收入 ¥{income}": "支出 ¥{expense} · 収入 ¥{income}",
  "支持多个唤醒词，逗号隔开；同音字与拼音也会容错。": "複数のウェイクワードに対応（カンマ区切り）。同音異義字とピンインにも寛容に対応します。",
  "收入": "収入",
  "收入 ¥{income} · 共 {total} 笔 · 按天倒序": "収入 ¥{income} · 全 {total} 件 · 日付の新しい順",
  "改动在重启引擎后生效。关掉不加载，打开则等下次启动时加载。": "変更はエンジンの再起動後に反映されます。オフにしたプラグインは読み込まれず、オンにしたプラグインは次回起動時に読み込まれます。",
  "文件箱": "ファイルボックス",
  "新建剪藏": "新しいクリップ",
  "日志级别": "ログレベル",
  "旧格式不含记忆库；要连记忆一起备份，用上面的「全站备份」。还原前都会自动先存一份当前状态。": "旧形式には記憶ストアが含まれません。記憶も一緒にバックアップするには、上の「全体バックアップ」を使ってください。復元前には現在の状態が自動で保存されます。",
  "还原前都会自动先存一份当前状态。": "復元前には現在の状態が自動的に保存されます。",
  "晚间复盘": "夜の振り返り",
  "晨间早报": "朝のブリーフィング",
  "暂无待取包裹。": "受取待ちの荷物はありません。",
  "最近验证码": "最近の確認コード",
  "有改动，重启引擎后生效": "変更あり、エンジンを再起動すると反映",
  "朗读": "読み上げ",
  "本机不支持": "この端末は非対応",
  "权限已就绪": "権限の準備完了",
  "权限待处理": "権限の対応待ち",
  "查看全文": "全文を見る",
  "标题": "タイトル",
  "模型名称": "モデル名",
  "正在读取音色…": "音色を読み込み中…",
  "正文": "本文",
  "没拉到音色也可以手填。": "音色を取得できなくても手動で入力できます。",
  "没有插件。": "プラグインはありません。",
  "清空": "クリア",
  "清空不影响正在运行的引擎，之后的新日志会继续正常写入。": "クリアしても実行中のエンジンには影響せず、以降の新しいログも通常どおり書き込まれます。",
  "索引库": "インデックス",
  "结果": "結果",
  "自定义": "カスタム",
  "自定义 TTS 接口": "カスタム TTS エンドポイント",
  "角色": "役割",
  "解压": "展開",
  "解压必须落在内部存储：Alpine 里有九百多个符号链接，/sdcard 是 FUSE，存不了符号链接，放上去全变坏链接。下载好的分卷放在手机存储的 DeepSeekHarness/buildenv，卸载 App 也不会丢；解压出来的在 App 私有目录，卸载才清 —— 所以重装之后不用重新下载，重新解压一次就行。": "展開先は内部ストレージにしてください。Alpine には900以上のシンボリックリンクがあり、/sdcard は FUSE のためシンボリックリンクを保存できず、置くと全部壊れたリンクになります。ダウンロードした分割ファイルは共有ストレージの DeepSeekHarness/buildenv にあり、アプリをアンインストールしても失われません。展開されたファイルはアプリのプライベートディレクトリにあり、アンインストール時に消去されます。そのため再インストール後は再ダウンロード不要で、もう一度展開するだけです。",
  "警告": "警告",
  "试听": "試聴",
  "试听文案": "試聴テキスト",
  "语音交互": "音声インタラクション",
  "调整": "調整",
  "跟随最新": "最新に追従",
  "跨设备互联：电脑浏览器直连手机上的 DSH，支持跨设备剪贴板双向同步与大文件拖拽隔空投送。": "デバイス間連携：PC のブラウザからスマホの DSH に直接接続でき、デバイス間クリップボードの双方向同期と、大きなファイルのドラッグ＆ドロップ転送に対応します。",
  "跨设备剪贴板": "デバイス間クリップボード",
  "运行时": "ランタイム",
  "还原": "復元",
  "这一页需要壳侧返回 state.buildEnv；当前壳还没有这份数据。": "このページにはシェル側が state.buildEnv を返す必要があります。現在のシェルにはまだこのデータがありません。",
  "这一页需要壳侧返回 state.perm；当前壳还没有这份数据。": "このページにはシェル側が state.perm を返す必要があります。現在のシェルにはまだこのデータがありません。",
  "这一页需要壳侧返回 state.plugins；当前壳还没有这份数据。": "このページにはシェル側が state.plugins を返す必要があります。現在のシェルにはまだこのデータがありません。",
  "选 .dshbackup，覆盖记忆库、会话与配置；还原前会先自动存一份当前状态": ".dshbackup を選ぶと、記憶ストア、セッション、設定を上書きします。復元前には現在の状態が自動で保存されます",
  "重新安装": "再インストール",
  "错误": "エラー",
  "需要壳侧返回 state.rescue；当前壳还没有这份数据。": "シェル側が state.rescue を返す必要があります。現在のシェルにはまだこのデータがありません。",
  "音色名（可选）": "音色名（任意）",
  "预览引擎": "プレビューエンジン",
  "（空）": "（空）",
  "这里列的是 profile 用户层可切换的插件；随包根层的工具插件由安装包托管，不在这一页。android-console（设置页宿主）也被排除，免得把自己关掉。": "ここに並ぶのは profile のユーザーレイヤーで切り替えられるプラグインです。同梱のルートレイヤーのツールプラグインはインストールパッケージが管理するため、このページには含まれません。android-console（設定ページのホスト）も、自分自身をオフにできてしまわないよう除外されています。",
  "热词/连续唤醒、提示音/开麦、云端 TTS 音频播放均由壳侧接管；热词待命依赖系统语音识别。": "ホットワード / 連続ウェイク、通知音 / マイク取り込み、クラウド TTS の音声再生は、いずれもシェル側が担当します。ホットワードの待機はシステムの音声認識に依存します。"
};
    const es = {
  "引擎起不来、或者怀疑某个插件把配置写坏了，用它排除：先用最保守的配置把引擎拉起来，能起来就说明问题在配置层，不是内核坏了。": "Úsalo cuando el motor no arranque o sospeches que algún complemento dañó la configuración: inicia el motor con la configuración más conservadora. Si arranca, el problema está en la capa de configuración, no en el kernel.",
  "现在": "Ahora",
  "当前是正常启动": "Actualmente, un inicio normal",
  "引擎正跑在出厂配置上，你装的插件和改过的 patch 都没生效。": "El motor está usando la configuración de fábrica; los complementos que instalaste y los parches que editaste no están activos.",
  "引擎跑在你自己的配置上。怀疑配置坏了的时候，从这里进一次安全模式。": "El motor usa tu propia configuración. Si sospechas que la configuración está dañada, inicia el modo seguro desde aquí.",
  "它动了什么，没动什么": "Qué toca y qué conserva",
  "动的只有用户层配置": "Solo se toca la configuración de la capa de usuario",
  "用户层旁置只涉及 profile 里的 cordis.patch.yml 这一份：插件注册、自己加的技能、改过的 patch 都记在这里。旁置之后，引擎回到出厂配置。": "Apartar la capa de usuario solo afecta a un archivo: cordis.patch.yml dentro del perfil. Ahí se guardan los registros de complementos, las habilidades que agregaste y los parches que editaste. Al apartarla, el motor vuelve a la configuración de fábrica.",
  "会话、账号、设置原封不动": "Las sesiones, las cuentas y la configuración quedan intactas",
  "历史会话、模型凭据、设置项各自存在别的文件里，安全模式不碰。所以进去之后旧对话还在，只是插件和自定义通道暂时不出现。": "El historial de conversaciones, las credenciales de los modelos y los ajustes están en otros archivos que el modo seguro no toca. Por eso tus conversaciones antiguas siguen ahí; solo faltan temporalmente los complementos y los canales personalizados.",
  "旁置不等于删除：原文件会改名留一份带时间后缀的副本。退出安全模式时还回去；万一找不回来，用「备份与迁移」里的备份还原。": "Apartar no es borrar: el archivo original se renombra y queda una copia con sufijo de tiempo. Al salir del modo seguro se restaura. Si no se puede recuperar, restáuralo desde «Copia de seguridad &amp; migración».",
  "搜关键字，比如 AGENT-TURN-ERROR": "Busca una palabra clave, por ejemplo AGENT-TURN-ERROR",
  "只看错误": "Solo errores",
  "滤框架日志": "Ocultar registros del framework",
  " 行": " líneas",
  "跟随": "Seguir",
  "读取中…": "Cargando…",
  "刷新": "Actualizar",
  "这个环境没有 fetch": "En este entorno no hay fetch",
  "没有匹配的日志": "No hay líneas de registro que coincidan",
  "共 {total} 行 · 命中 {matched} · 显示 {shown}": "{total} líneas en total · {matched} coincidencias · {shown} mostradas",
  " · 折叠框架日志 {n} 行": " · {n} líneas del framework ocultas",
  " · 另有 {n} 条模型轮询失败": " · {n} reintentos fallidos de listado de modelos",
  "内嵌查看不可用：": "Visor integrado no disponible: ",
  "（引擎重启后才会挂上这个接口；下面三个按钮始终可用）": " (el endpoint aparece tras reiniciar el motor; los tres botones de abajo funcionan siempre)",
  "上面是内嵌查看器：能搜、能按级别筛、能盯着最新几行。下面三个按钮走系统：在独立查看器里打开全文、走系统分享、清空重来。清空不影响正在运行的引擎。": "El visor integrado de arriba permite buscar, filtrar por nivel y seguir las últimas líneas. Los tres botones de abajo usan el sistema: abrir el texto completo en un visor independiente, compartirlo o borrarlo para empezar de nuevo. Borrarlo no afecta al motor en marcha.",
  "window.dshinput 缺失": "Falta window.dshinput",
  "window.__DSH_INPUT_TOKEN 未注入": "No se inyectó window.__DSH_INPUT_TOKEN",
  "宿主没给 inputActions": "El host no proporcionó inputActions",
  "会话未就绪 sessionId=undefined": "Sesión no lista: sessionId=undefined",
  "⚠ 分享桥未就绪：": "⚠ Puente de compartir no listo: ",
  "重新加载页面": "Recargar la página",
  "收到分享": "Elemento compartido recibido",
  " · 待处理 ": " · pendientes: ",
  " 条": " elemento(s)",
  "副本：": "Copia: ",
  "正在接收…": "Recibiendo…",
  "清理收件箱": "Limpiar bandeja de entrada",
  "加入草稿": "Agregar al borrador",
  "忽略": "Ignorar",
  "聊天已切换，分享仍保留在收件箱": "El chat cambió; lo compartido sigue en la bandeja de entrada",
  "（另有 ": " (también hay ",
  " 条待处理）": " pendientes)",
  "，副本已存到 ": ", copia guardada en ",
  "收到分享：": "Elemento compartido recibido: ",
  "读不到安装状态：": "No se puede leer el estado de instalación: ",
  "启动下载失败：": "No se pudo iniciar la descarga: ",
  "正在读取…": "Leyendo…",
  "已安装 v": "Instalado v",
  "（占用 ": " (ocupa ",
  "正在下载 ": "Descargando ",
  "正在解压…": "Extrayendo…",
  "安装失败：": "Error de instalación: ",
  "未知错误": "Error desconocido",
  "未安装": "No instalado",
  "文档预览组件": "Componente de vista previa de documentos",
  "docx / xlsx / pptx 的预览需要一个 LibreOffice 引擎（下载约 48MB，装好后占约 150MB）。它不随安装包分发，用到再装；装好立即生效，不用重启。不装只影响这几种文档的预览，其它功能不受影响。": "Para ver docx / xlsx / pptx hace falta un motor LibreOffice (unos 48 MB de descarga y unos 150 MB instalado). No se incluye en la app; se instala cuando lo necesitas. Surte efecto al instante, sin reiniciar. Si no lo instalas, solo se pierde la vista previa de esos formatos; el resto funciona igual.",
  "正在启动…": "Iniciando…",
  "下载并安装（约 48MB）": "Descargar e instalar (unos 48 MB)",
  "我在。": "Estoy aquí.",
  "别戳，痒。": "No me pinches, me da cosquillas.",
  "慢慢来，不着急。": "Tómate tu tiempo, sin prisa.",
  "写完这段就歇会儿。": "Cuando termines este tramo, descansa un poco.",
  "今天也一起加油。": "Hoy también, vamos con todo.",
  "记得喝水。": "Acuérdate de beber agua.",
  "这个 bug 会怕你的。": "Este bug te teme.",
  "摸鱼也是正经事。": "Hacer el vago también cuenta como trabajo.",
  "嗯……让我想想。": "Mmm… déjame pensar.",
  "你忙，我就在旁边。": "Tú a lo tuyo; yo me quedo aquí al lado.",
  "我是阴阳鱼。按住我可以拖到别处。": "Soy Yin-Yang Fish. Mantenme pulsado para arrastrarme a otro sitio.",
  "阴阳鱼：点一下互动，按住拖动": "Yin-Yang Fish: toca para interactuar, mantén pulsado para arrastrar",
  "请求超时": "Se agotó el tiempo de espera",
  "悬浮窗还没启动，先点「召回桌宠」。": "La ventana flotante aún no está activa. Toca primero «Llamar a la mascota».",
  "连不上 App 本地桥，刷新页面再试。": "No se puede conectar al puente local de la app. Recarga la página e inténtalo de nuevo.",
  "动作没有成功，再点一次试试。": "La acción no se completó. Toca otra vez.",
  "状态读取失败": "No se pudo leer el estado",
  "连不上 App 本地桥（127.0.0.1:3081）": "No se puede conectar al puente local de la app (127.0.0.1:3081)",
  "动作失败": "La acción falló",
  "已生效。": "Aplicado.",
  "桌宠已收起。": "Mascota oculta.",
  "桌宠已召回，正在当前界面显示。": "Mascota recuperada; ya aparece en esta pantalla.",
  "桌宠面板已打开。": "Panel de la mascota abierto.",
  "流体云已开启。": "Nube fluida activada.",
  "流体云已关闭。": "Nube fluida desactivada.",
  "悬浮屏预览已开启。": "Vista previa de pantalla virtual activada.",
  "悬浮屏预览已关闭。": "Vista previa de pantalla virtual desactivada.",
  "状态已刷新。": "Estado actualizado.",
  "检测中…": "Comprobando…",
  "未连接": "Sin conexión",
  "未运行": "No está en ejecución",
  "在线": "En línea",
  "已隐藏": "Oculto",
  "状态读不到：": "No se puede leer el estado: ",
  "改完立即生效。点「召回桌宠」会取消贴边半藏，直接把它叫到当前界面；状态每 5 秒自动刷新。": "Los cambios se aplican al instante. «Llamar a la mascota» cancela el anclaje medio oculto del borde y la trae a esta pantalla; el estado se actualiza cada 5 segundos.",
  "悬浮窗现在没开：打开「显示桌宠」或点「召回桌宠」即可。": "La ventana flotante está apagada: activa «Mostrar mascota» o toca «Llamar a la mascota».",
  "阴阳鱼": "Yin-Yang Fish",
  "轻点 → 台词": "Toca → frase",
  "点台词 → 面板": "Toca la frase → panel",
  "长按 → 说话": "Mantén pulsado → hablar",
  "桌宠设置": "Ajustes de la mascota",
  "显示桌宠": "Mostrar mascota",
  "在桌面和其他应用上显示整只阴阳鱼（蓝鲸=DeepSeek，黑鲸=Harness）。点一下互动，按住拖动；分离/合一/循环三种形态由悬浮窗面板切换；关掉即收起悬浮窗。": "Muestra la Yin-Yang Fish completa sobre la pantalla de inicio y otras apps (ballena azul = DeepSeek, ballena negra = Harness). Toca para interactuar, mantén pulsado para arrastrar; las formas separada, unida y en bucle se cambian desde el panel de la ventana flotante; si lo apagas, se oculta la ventana flotante.",
  "流体云": "Nube fluida",
  "AI 回复时把一张卡片飘到桌宠旁边；通知栏按钮也能开关。": "Muestra una tarjeta junto a la mascota cuando la IA responde; el botón de la barra de notificaciones también lo activa o desactiva.",
  "悬浮屏预览": "Vista previa de pantalla virtual",
  "把虚拟屏画面实时缩到桌宠上看，适合盯自动化在做什么。": "Refleja en tiempo real la pantalla virtual en la mascota, útil para vigilar qué hace la automatización.",
  "召回中…": "Llamando…",
  "召回桌宠": "Llamar a la mascota",
  "打开中…": "Abriendo…",
  "打开桌宠面板": "Abrir panel de la mascota",
  "刷新中…": "Actualizando…",
  "刷新状态": "Actualizar estado",
  "sessions.selectModel 不可用": "sessions.selectModel no está disponible",
  "切换失败": "Error al cambiar",
  "文档预览": "Vista previa de documentos",
  "分享到货提示": "Aviso al recibir un elemento compartido",
  "桌宠": "Mascota",
  "最新一条": "El más reciente",
  "最旧一条": "El más antiguo",
  "最多 2.5 秒空白": "Hasta 2,5 s de silencio",
  "需要在本应用内使用": "Debe usarse dentro de esta app",
  "小鲸鱼,DeepSeek": "小鲸鱼,DeepSeek",
  "星蓝 · 官方女声": "Star Blue · voz femenina oficial",
  "官方/自然/沉稳": "oficial / natural / serena",
  "潮汐 · 官方男声": "Tide · voz masculina oficial",
  "官方/低沉/叙事": "oficial / grave / narrativa",
  "自定义模型": "Modelo personalizado",
  "填自己的 URL / Key / 模型名": "Introduce tu propia URL / Key / nombre de modelo",
  "确认": "Confirmar",
  "关闭": "Cerrar",
  "取消": "Cancelar",
  "确定": "Aceptar",
  "前端 UI 与审美": "UI de frontend y estética",
  "界面设计、交互细节、视觉打磨和前端实现": "Diseño de interfaz, detalles de interacción, pulido visual e implementación de frontend",
 "需求拆解、方案取舍、写清验收标准": "Desglose de requisitos, elección de alternativas y redacción de criterios de aceptación claros",
 "发行包审计": "Auditoría del paquete de lanzamiento",
 "发行包安全/权限/门禁/隐私独立审计，不给实现方背书": "Auditoría independiente de la seguridad, permisos, puertas y privacidad del paquete de lanzamiento; no avala al implementador",
  "后端与复杂编码": "Backend y programación compleja",
  "服务端、数据链路、疑难排错和复杂仓库修改": "Servidor, flujo de datos, depuración difícil y cambios en repositorios complejos",
  "需求分析与拆解": "Análisis y desglose de requisitos",
  "临时把本会话切到 Kimi max 拆需求，拆完切回；日常需求分析用子代理跑": "Cambia temporalmente esta sesión a Kimi max para desglosar requisitos y luego vuelve atrás; para el análisis diario usa un subagente",
  "中文长文与翻译": "Textos largos en chino y traducción",
  "中文长文、翻译和文档改写；不做需求或生活常识终审": "Textos largos en chino, traducción y reescritura de documentos; no hace revisión final de requisitos ni de sentido común",
  "Go · Qwen 默认档": "Go · nivel predeterminado de Qwen",
  "测试与第二遍查错": "Pruebas y segunda revisión de errores",
  "测试用例、静态查错和代码复检；不派读图任务": "Casos de prueba, revisión estática de errores y re-revisión de código; no recibe tareas de lectura de imágenes",
  "日常工作": "Trabajo diario",
  "日常问答、常规脚本、文档和一般工具任务": "Preguntas cotidianas, scripts habituales, documentos y tareas generales con herramientas",
  "轻量与重复任务": "Tareas ligeras y repetitivas",
  "取数、转格式、摘要、分类和批量重复任务": "Extracción de datos, conversión de formato, resúmenes, clasificación y tareas repetitivas en lote",
  "尚未读取": "Sin leer todavía",
  "模型服务还在启动，稍后点“刷新状态”重试": "El servicio de modelos aún se está iniciando; toca «Actualizar estado» en unos momentos",
  "诊断失败 ": "Diagnóstico fallido ",
  "读不到模型服务：sessions=": "No se puede leer el servicio de modelos: sessions=",
  "，模型目录=": ", catálogo de modelos=",
  "当前会话": "Sesión actual",
  "有多个会话在主视图，请先打开一个会话。": "Hay varias sesiones abiertas en la vista principal; abre una primero.",
  "目标会话已离开主视图，请重新打开后再切换。": "La sesión de destino salió de la vista principal; vuelve a abrirla y cámbiala de nuevo.",
  "DeepSeek 官方已暂停使用。": "DeepSeek oficial está en pausa.",
  "目标模型不在当前目录中，请刷新后再试。": "El modelo de destino no está en el catálogo actual; actualiza e inténtalo de nuevo.",
  "该模型未提供此思考档位，请重新选择。": "Este modelo no ofrece ese nivel de razonamiento; elige otro.",
  "当前已使用此配置。": "Esta configuración ya está en uso.",
  "模型切换未成功": "No se pudo cambiar el modelo",
  "已切换为 ": "Cambiado a ",
  "，后续请求使用新配置。": "; las siguientes peticiones usarán la nueva configuración.",
  "模型分工": "Roles de modelos",
  "按任务手动选模型。当前页面只操作正在打开的会话，切换时也会更新引擎默认模型。": "Elige un modelo según la tarea. Esta página solo actúa sobre la sesión abierta y, al cambiar, también actualiza el modelo predeterminado del motor.",
  "当前使用": "En uso",
  " · 思考深度 ": " · profundidad de razonamiento ",
  "模型默认": "predeterminado del modelo",
  "先打开一个会话，再进入模型分工": "Abre una sesión primero y luego entra en Roles de modelos",
  "修改角色：": "Editar rol: ",
  "厂商 (provider)": "Proveedor",
  "模型 id": "id del modelo",
  " · 档位 ": " · nivel ",
  "思考深度": "Profundidad de razonamiento",
  "保存": "Guardar",
  "恢复默认": "Restablecer predeterminado",
  "按任务选择": "Elegir según la tarea",
  "已暂停": "En pausa",
  "使用中": "En uso",
  "暂不使用": "No usar por ahora",
  "目录中不可用": "No disponible en el catálogo",
  "已选定": "Seleccionado",
  "选择此角色": "Usar este rol",
  "更换模型": "Cambiar modelo",
  "本次配置": "Esta configuración",
  "目标模型": "Modelo de destino",
  "保持当前档位 / 模型默认": "Mantener nivel actual / predeterminado del modelo",
  "此模型未声明思考档位，使用模型默认值。": "Este modelo no declara niveles de razonamiento; se usa el valor predeterminado del modelo.",
  "正在切换…": "Cambiando…",
  "应用配置": "Aplicar configuración",
  "回到上一次配置": "Volver a la configuración anterior",
  "保持当前模型": "Mantener el modelo actual",
  "参考倍率来自既有角色配置，可能变化，也不是每条消息的实际价格。模型目录可用不代表账户有余额；此页不发起付费试聊。": "Los multiplicadores de referencia vienen de la configuración de roles existente, pueden cambiar y no son el precio real de cada mensaje. Que un modelo esté disponible en el catálogo no significa que la cuenta tenga saldo; esta página no inicia pruebas de pago.",
  "日常与重复任务中的 DeepSeek 走 dp 中继，不使用 DeepSeek 官方余额。切换模型会把当前对话上下文交给对应服务。": "DeepSeek en tareas diarias y repetitivas pasa por el relay dp y no usa el saldo oficial de DeepSeek. Cambiar de modelo entrega el contexto actual de la conversación al servicio correspondiente.",
  "应用模型配置": "Aplicar configuración de modelos",
  "，思考深度 ": ", profundidad de razonamiento ",
  "周日": "dom",
  "周一": "lun",
  "周二": "mar",
  "周三": "mié",
  "周四": "jue",
  "周五": "vie",
  "周六": "sáb",
  "年": "año",
  "月": "mes",
  "日 ": "día ",
  "（今天）": " (hoy)",
  "（昨天）": " (ayer)",
  "读取失败（HTTP ": "Error de lectura (HTTP ",
  "消费": "Gasto",
  "自动记账": "Contabilidad automática",
  "全部账目": "Todos los registros",
  "正在读取全部账目…": "Cargando todos los registros…",
  "暂时无法读取账目，请重试。": "No se pueden leer los registros ahora; inténtalo de nuevo.",
  "自动记账 + 手工补录的全部流水，按天倒序。共 ": "Todos los movimientos de la contabilidad automática y los añadidos a mano, del día más reciente al más antiguo. Total ",
  " 笔：支出 ¥": " registros: gastos ¥",
  "，收入 ¥": ", ingresos ¥",
  "读取失败：": "Error de lectura: ",
  "这里还没有账目。": "Aquí todavía no hay registros.",
  "已加载合计 · 支出 ": "Cargado hasta ahora · gastos ",
  " 收入 ": " ingresos ",
  "加载中…": "Cargando…",
  "重试读取": "Reintentar lectura",
  "加载更多（还有 ": "Cargar más (quedan ",
  " 笔）": " registros)",
  "你好！我是 DeepSeek 智能语音分身，随时为您服务。": "¡Hola! Soy tu asistente de voz de DeepSeek; estoy a tu servicio.",
  "这一页通过手机壳的桥（dshshell）执行解压 / 起引擎 / 授权等动作；桌面浏览器里没有这条通道。": "Esta página usa el puente del shell (dshshell) para descomprimir, iniciar el motor, conceder permisos y demás; un navegador de escritorio no tiene ese canal.",
  "进入模型分工": "Entrar en Roles de modelos",
  "授予权限": "Conceder permiso",
  "root / Shizuku 二选一即可（root 优先）。root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；设备没 root 时这一项显示": "Basta con root o Shizuku (se prefiere root). root solo lo puedes conceder tú a esta app desde el gestor de root (Magisk / KernelSU); en un dispositivo sin root, este elemento muestra",
  "管理": "Administrar",
  "去授权": "Autorizar",
  "AI 工作区（可选）": "Espacio de trabajo de la IA (opcional)",
  "未设置（AI 文件操作在内部目录）": "Sin configurar (las operaciones de archivos de la IA quedan en el directorio interno)",
  "选择": "Elegir",
  "更改": "Cambiar",
  "插件": "Complementos",
  "关掉的插件不加载：工具不进 AI 的工具表，也少占上下文。改动在重启引擎后生效。": "Los complementos desactivados no se cargan: sus herramientas no entran en la tabla de herramientas de la IA y ocupan menos contexto. Los cambios se aplican al reiniciar el motor.",
  "重启引擎": "Reiniciar motor",
  "插件的加载与关闭要重启引擎才生效。": "Cargar o desactivar complementos surte efecto solo tras reiniciar el motor.",
  "正在重启引擎…": "Reiniciando el motor…",
  "重启引擎生效": "Reinicia el motor para aplicar",
  "自建环境": "Entorno de compilación propia",
  "正在安装，请保持网络与前台。": "Instalando; mantén la red activa y la app en primer plano.",
  "取消安装": "Cancelar instalación",
  "重新安装自建环境": "Reinstalar entorno de compilación propia",
  "下载并安装自建环境": "Descargar e instalar el entorno de compilación propia",
  "重新安装 / 修复自建环境？": "¿Reinstalar o reparar el entorno de compilación propia?",
  "开始下载并安装自建环境？": "¿Empezar la descarga e instalación del entorno de compilación propia?",
  "（约 193MB，保持前台与网络）": " (unos 193 MB; mantén la app en primer plano y con red)",
  "已开始下载安装…": "Descarga e instalación iniciadas…",
  "用 ": "Usa ",
  " 重新安装 / 修复": " para reinstalar o reparar",
  "从 ": "Descargar desde ",
  " 下载安装": " e instalar",
  "正在查询…": "Consultando…",
  "重新查询两个仓库": "Volver a consultar los dos repositorios",
  "查询两个仓库": "Consultar los dos repositorios",
  "（由 App 指定）": " (definido por la app)",
  "当前：": "Actual: ",
  "从应用私有目录加载 · 切换会重启一次引擎": "Se carga desde el directorio privado de la app · al cambiar se reinicia el motor una vez",
  "从 APK 的 payload/dshroot 加载 · 永远兜底": "Se carga desde payload/dshroot del APK · siempre como respaldo",
  "（使用中）": " (en uso)",
  "切换到 ": "Cambiar a ",
  "切换中，引擎会重启…": "Cambiando; el motor se reiniciará…",
  "切换": "Cambiar",
  "已删除": "Eliminado",
  "删除": "Eliminar",
  "已安装": "Instalado",
  "先校验 sha256，再解压到应用私有目录（约十几秒到一分钟），不会重启引擎。": "Verifica el sha256 y luego descomprime en el directorio privado de la app (entre unas decenas de segundos y un minuto); no reinicia el motor.",
  "安装中…": "Instalando…",
  "安装": "Instalar",
  "可安装": "Instalable",
  "目录：": "Directorio: ",
  "已回退，下次启动引擎生效": "Se revirtió; surtirá efecto la próxima vez que se inicie el motor",
  "语音交互与 TTS 调音台": "Interacción de voz y mezclador TTS",
  "全能语音中枢：支持端侧低功耗语音唤醒、多模型超自然 TTS 音色调优、一句话连贯问答与小鲸鱼悬浮球对讲。": "Centro de voz todo en uno: activación por voz de bajo consumo en el dispositivo, ajuste de tono TTS natural con varios modelos, preguntas y respuestas en una sola frase y walkie-talkie con la bola flotante 小鲸鱼.",
  "⚡ 语音唤醒与识别 (Wake-up & STT)": "⚡ Activación por voz y reconocimiento (Wake-up & STT)",
  "语音热词唤醒": "Activación por palabra clave",
  "🟢 待命监听中 · 喊出唤醒词自动开麦（支持一句话直达）": "🟢 Escuchando · di la palabra de activación y se abre el micrófono (admite una sola frase)",
  "已关闭（更省电，仍可通过长按悬浮球或耳机按键随时唤醒）": "Desactivado (ahorra energía; aún se puede activar manteniendo pulsada la bola flotante o un botón de los auriculares)",
  "自定义唤醒词": "Palabra de activación personalizada",
  "当前唤醒词：": "Palabra de activación actual: ",
  "（支持同音字与拼音智能容错）": " (tolera homófonos y pinyin)",
  "请输入自定义唤醒词（支持多个，逗号隔开）：": "Introduce una palabra de activación personalizada (pueden ser varias, separadas por comas):",
  "修改": "Editar",
  "唤醒交互模式": "Modo de interacción al activar",
  "双步交互：喊唤醒词 ➔ 叮~ 冒泡提示 ➔ 等待您说指令": "Dos pasos: di la palabra de activación ➔ ding ➔ espera a que digas tu orden",
  "一句话直达：一口气说「小鲸鱼 帮我查天气」连贯执行（推荐）": "Una sola frase: di «小鲸鱼, ¿qué tiempo hace?» de una vez y se ejecuta sin pausas (recomendado)",
  "一句话直达": "Una sola frase",
  "双步等待": "Dos pasos",
  "🔊 TTS 语音模型与音色调音台": "🔊 Modelos de voz TTS y mezclador de tono",
  "自动朗读": "Lectura en voz alta automática",
  "开启后助手每条回复自动朗读；关掉就完全安静": "Si lo activas, se lee en voz alta cada respuesta del asistente; si lo desactivas, todo queda en silencio",
  "开启": "Activado",
  "TTS 播报引擎": "Motor de reproducción TTS",
  "官方接口或你自己的模型，两条都真能出声": "La interfaz oficial o tu propio modelo; ambos producen audio de verdad",
  "DeepSeek 官方": "DeepSeek oficial",
  "官方音色（点击切换）": "Voces oficiales (toca para cambiar)",
  "已切换音色：": "Voz cambiada: ",
  "播报语速": "Velocidad de lectura",
  "当前倍速：": "Velocidad actual: ",
  "x（标准为 1.0x）": "x (lo estándar es 1.0x)",
  "0.8x 舒缓": "0.8x lenta",
  "1.0x 标准": "1.0x estándar",
  "1.25x 快速": "1.25x rápida",
  "1.5x 极速": "1.5x muy rápida",
  "⚙️ 云端 TTS / 中转站 API 配置": "⚙️ Configuración de TTS en la nube / API del relay",
  "支持 OpenAI、CosyVoice、豆包TTS、FishSpeech 等兼容接口": "Compatible con OpenAI, CosyVoice, Doubao TTS, FishSpeech y otras interfaces compatibles",
  "API 地址，如 https://api.openai.com/v1/audio/speech": "URL de la API, p. ej. https://api.openai.com/v1/audio/speech",
  "API Key (sk-...)，留空默认使用系统环境变量": "API Key (sk-...); si lo dejas vacío, se usa la variable de entorno del sistema",
  "模型名称，如 tts-1 / cosyvoice-v1 / doubao-tts": "Nombre del modelo, p. ej. tts-1 / cosyvoice-v1 / doubao-tts",
  "音色名（可选，照你的模型文档填，如 alloy / zh_female_1）": "Nombre de la voz (opcional; sigue la documentación de tu modelo, p. ej. alloy / zh_female_1)",
  "拉到 ": "Se obtuvieron ",
  " 个音色": " voces",
  "没拉到音色，手填就行": "No se obtuvieron voces; escríbela a mano",
  "🔄 拉取音色列表": "🔄 Obtener lista de voces",
  "已选音色：": "Voz seleccionada: ",
  "🎧 实时试听与对讲调音 (Live Audition)": "🎧 Audición en vivo y ajuste de voz para intercomunicador (Live Audition)",
  "🎵 试听文案与声音测试": "🎵 Texto de prueba y prueba de sonido",
  "输入试听文案...": "Escribe el texto de prueba...",
  "正在生成并播报语音…": "Generando y reproduciendo el audio…",
  "正在播报…": "Reproduciendo…",
  "🎵 试听当前音色": "🎵 Probar la voz actual",
  "已播放提示音": "Sonido de aviso reproducido",
  "🔔 提示音": "🔔 Sonido de aviso",
  "已开麦收音": "Micrófono abierto",
  "🎤 实时开麦": "🎤 Abrir micrófono",
  "💡 提示：按蓝牙耳机播放/暂停键，或长按桌宠小鲸鱼悬浮球，也可一键唤醒语音对讲。": "💡 Consejo: pulsa play/pausa en unos auriculares Bluetooth o mantén pulsada la bola flotante de la mascota 小鲸鱼 para activar la conversación por voz.",
  "智能生活助理": "Asistente de vida inteligente",
  "全自动无感感知：短信/通知验证码自动提取写入剪贴板、微信/支付宝/银行动账自动记账、快递取件码聚合与定时任务调度。": "Percepción automática total: extrae códigos de verificación de SMS y notificaciones y los copia al portapapeles, registra movimientos de WeChat/Alipay/bancos, agrupa códigos de recogida de paquetes y programa tareas.",
  "生活助理守护进程：运行中": "Demonio del asistente de vida: en ejecución",
  "生活助理守护进程：未运行": "Demonio del asistente de vida: detenido",
  "正在实时监听系统通知流，自动提取验证码、记账与包裹": "Escuchando en tiempo real el flujo de notificaciones del sistema para extraer códigos, registrar gastos y rastrear paquetes",
  "启动后可在后台自动感知通知并写入剪贴板与记账数据库": "Una vez iniciado, detecta notificaciones en segundo plano y las guarda en el portapapeles y en la base de datos de contabilidad",
  "正在重启守护进程…": "Reiniciando el demonio…",
  "重启": "Reiniciar",
  "已停止守护进程": "Demonio detenido",
  "停止": "Detener",
  "正在启动守护进程…": "Iniciando el demonio…",
  "启动守护": "Iniciar demonio",
  "🌟 情境模式与每日简报": "🌟 Modos de contexto y resumen diario",
  "正在生成晨间生活早报…": "Generando el resumen matinal…",
  "早报已生成并推送系统通知": "Resumen matinal generado y enviado como notificación del sistema",
  "☀️ 晨间早报": "☀️ Resumen matinal",
  "正在生成晚间收支复盘…": "Generando la revisión vespertina de ingresos y gastos…",
  "复盘已生成并推送系统通知": "Revisión generada y enviada como notificación del sistema",
  "🌙 晚间复盘": "🌙 Revisión vespertina",
  "早晨汇总包裹与记账预算，夜间复盘今日开销流水与未取提醒": "Por la mañana resume paquetes y presupuesto contable; por la noche revisa los gastos del día y los avisos sin reclamar",
  "📦 待取快递包裹 (": "📦 Paquetes por recoger (",
  "件)": ")",
  "正在扫描历史通知…": "Escaneando notificaciones anteriores…",
  "扫描通知": "Escanear notificaciones",
  "🎉 暂无待取包裹，所有快递都已取完！": "🎉 No hay paquetes pendientes; ¡todo recogido!",
  "快递": "Paquete",
  "快递驿站/柜": "Estación / taquilla de paquetes",
  "已标记取件完成": "Marcado como recogido",
  "已取": "Recogido",
  "💰 今日记账与消费流水": "💰 Contabilidad y gastos de hoy",
  "支出: ": "Gastos: ",
  "  收入: ": "  Ingresos: ",
  "账户余额：": "Saldo de la cuenta: ",
  "账户": "Cuenta",
  "本月净收入 ": "Ingresos netos de este mes ",
  "本月净支出 ": "Gastos netos de este mes ",
  " · 支出 ¥": " · gastos ¥",
  " / 收入 ¥": " / ingresos ¥",
  "今日暂无新记账记录。收到微信/支付宝/银行支付通知时将自动记账。": "Hoy no hay registros nuevos. Los movimientos se registran automáticamente cuando llega una notificación de pago de WeChat/Alipay/banco.",
  "今日还有 ": "También hoy: ",
  " 笔未显示（进「全部账目」看）": " registros ocultos (abre «Todos los registros»)",
  "全部账目（共 ": "Todos los registros (",
  " 笔）›": ") ›",
  "📱 最近验证码": "📱 Códigos recientes",
  "收到自动复制进剪贴板": "Se copian al portapapeles automáticamente al llegar",
  "暂无最近验证码记录。": "Aún no hay códigos recientes.",
  "短信验证码": "Código de SMS",
  "验证码已复制": "Código copiado",
  "复制": "Copiar",
  "⏰ 定时任务 (": "⏰ Tareas programadas (",
  "项)": ")",
  "生活助理任务读取失败: ": "No se pudieron leer las tareas del asistente de vida: ",
  "暂无等待触发的任务。": "No hay tareas pendientes.",
  "App 闹钟": "Alarma de la app",
  "生活助理": "Asistente de vida",
  "每天": "Cada día",
  "每 ": "Cada ",
  " 分钟": " min",
  "一次性": "Una sola vez",
  "等待触发": "Pendiente",
  " · 下次: ": " · próxima: ",
  "正在执行生活助理任务…": "Ejecutando tarea del asistente de vida…",
  "立即执行": "Ejecutar ahora",
  "取消请求已提交": "Solicitud de cancelación enviada",
  "删除定时任务": "Eliminar tarea programada",
  "确定删除 App 闹钟任务「": "¿Eliminar la alarma de la app «",
  "」？会从任务列表里移除。注意：已经注册进系统的闹钟在老版本 App 上撤不掉，可能仍触发最后一次。": "»? Se quitará de la lista de tareas. Nota: una alarma ya registrada en el sistema no se puede revocar en versiones antiguas de la app y podría activarse una última vez.",
  "确定永久删除生活助理任务「": "¿Eliminar permanentemente la tarea del asistente de vida «",
  "」？删除后不会再触发，也无法从界面恢复。": "»? Ya no se activará y no se podrá restaurar desde la interfaz.",
  "已删除任务: ": "Tarea eliminada: ",
  "最近执行记录 (": "Ejecuciones recientes (",
  "暂无 App 闹钟执行记录。": "Aún no hay ejecuciones de alarmas de la app.",
  "取消 = 暂停（阻止后续触发，已开始的会继续）；删除 = 从列表永久移除。App 闹钟任务的登记行会被清掉，但老版本 App 里已注册进系统的闹钟撤不掉，可能仍触发最后一次。": "Cancelar = pausar (bloquea las activaciones futuras; las que ya empezaron continúan); Eliminar = quitar de la lista para siempre. Se borra el registro de la alarma de la app, pero una alarma ya registrada en el sistema por versiones antiguas de la app no se puede revocar y podría activarse una última vez.",
  "系统权限": "Permisos del sistema",
 "本地知识库": "Base de conocimiento local",
 "局域网协同": "Colaboración en red local",
 "本地知识库与全域检索": "Base de conocimiento local y búsqueda global",
  "零 Token 开销端侧语义检索：全域扫描手机 Download / Documents 目录文档，支持随时快速剪藏笔记并实时构建倒排索引。": "Búsqueda semántica en el dispositivo con cero tokens: escanea documentos en las carpetas Download / Documents del teléfono y admite recortes rápidos que crean un índice invertido en tiempo real.",
  "🔍 本地全域秒级检索": "🔍 Búsqueda local instantánea",
  "输入问题、代码关键词或文档标题...": "Escribe una pregunta, palabra clave de código o título de documento...",
  "检索中…": "Buscando…",
  "搜索": "Buscar",
  "未找到相关匹配段落。": "No se encontraron párrafos que coincidan.",
  "📝 随手剪藏 (Quick Clip)": "📝 Recorte rápido (Quick Clip)",
  "笔记/剪藏标题 (如: 关键配置备份)": "Título de la nota / recorte (p. ej. copia de configuración clave)",
  "粘贴网页摘录、代码片段或备忘事项...": "Pega un fragmento de web, un bloque de código o una nota...",
  "剪藏成功并已自动建立索引！": "¡Recortado e indexado automáticamente!",
  "剪藏失败: ": "Error al recortar: ",
  "保存并索引": "Guardar e indexar",
  "📚 已建索引库 (": "📚 Bibliotecas indexadas (",
  " 个)": ")",
  "暂无已构建知识库。": "Aún no hay bases de conocimiento creadas.",
  "文件: ": "Archivos: ",
  " 个 · 切片: ": " · fragmentos: ",
  "局域网协同与隔空投送": "Colaboración en red local y envío inalámbrico",
  "局域网访问": "Acceso por LAN",
  "已开启 · 引擎绑 ": "Activado · motor enlazado a ",
  " · 同网段浏览器可直连": " · navegadores en la misma subred pueden conectarse",
  "已关闭 · 只有手机自己能打开。开启会重启引擎（几秒）": "Desactivado · solo el propio teléfono puede conectarse. Al activarlo se reinicia el motor (unos segundos)",
  "已开启，引擎重启中…": "Activado; el motor se está reiniciando…",
  "已关闭局域网访问": "Acceso por LAN desactivado",
  "操作失败": "La operación falló",
  " · 带登录令牌，点开即用": " · lleva token de inicio de sesión; se abre y funciona",
  " · 无令牌，需手动带 token": " · sin token; hay que añadirlo a mano",
  "令牌走明文 HTTP（同网段可嗅探），只在可信 Wi-Fi 下开启；不用时记得关掉。": "El token viaja por HTTP sin cifrar (se puede espiar en la misma subred); actívalo solo en Wi-Fi de confianza y desactívalo cuando no lo uses.",
  "🌐 局域网访问地址": "🌐 Dirección de acceso por LAN",
  "未连接局域网 Wi-Fi。请连接同一 Wi-Fi 后刷新。": "No hay conexión a una Wi-Fi de red local. Conéctate a la misma Wi-Fi y actualiza.",
  " · 电脑浏览器直接打开": " · ábrelo directamente en el navegador del ordenador",
  "📋 跨设备双向剪贴板": "📋 Portapapeles bidireccional entre dispositivos",
  "输入文本推送至手机剪贴板...": "Escribe texto para enviarlo al portapapeles del teléfono...",
  "当前手机剪贴板: ": "Portapapeles actual del teléfono: ",
  "空": "vacío",
  "已同步推送到手机剪贴板": "Enviado al portapapeles del teléfono",
  "推送到手机": "Enviar al teléfono",
  "📦 隔空投送文件箱 (": "📦 Bandeja de archivos recibidos (",
  "暂无投送文件。电脑端可通过 /lan-mesh 接口快速投送文件至手机。": "No hay archivos recibidos. Desde el ordenador puedes enviarlos al teléfono por el endpoint /lan-mesh.",
  "日志": "Registros",
  "「查看」直接看末尾 200 行；「分享」调用系统分享（QQ / 微信 / 邮件…都能选），正文里带完整日志路径与末尾 400 行。日志会随使用不断追加，太长不好读时可「清空日志」。": "«Ver» muestra las últimas 200 líneas; «Compartir» abre el menú de compartir del sistema (QQ / WeChat / correo…), con la ruta completa del registro y las últimas 400 líneas. El registro crece con el uso; cuando sea demasiado largo, usa «Vaciar registro».",
  "查看日志": "Ver registro",
  "分享": "Compartir",
  "清空日志": "Vaciar registro",
  "\\n\\n清空不影响正在运行的引擎，之后的新日志会继续正常写入。": "\\n\\nVaciar el registro no afecta al motor en marcha; los registros nuevos se seguirán escribiendo con normalidad.",
  "日志已清空": "Registro vaciado",
  "运行环境": "Entorno de ejecución",
  "重新解压": "Volver a extraer",
  "会覆盖内部运行环境与内核树（会话 / 凭证 / 设置都在 dshhome，不受影响）。继续？": "Sobrescribirá el entorno de ejecución interno y el árbol del kernel (las sesiones, credenciales y ajustes están en dshhome y no se tocan). ¿Continuar?",
  "正在重新解压…": "Volviendo a extraer…",
  "解压中…": "Extrayendo…",
  "解压文件": "Extraer archivos",
  "当前会话会被中断一会儿，界面会自己连回来。": "La sesión actual se interrumpirá un momento; la interfaz se reconectará sola.",
  "停止引擎": "Detener motor",
  "停止后这个设置页也会跟着断开，需要重新启动引擎。": "Al detenerlo, esta página de ajustes también se desconecta; hay que volver a iniciar el motor.",
  "正在停止引擎…": "Deteniendo el motor…",
  "启动中…": "Iniciando…",
  "启动引擎": "Iniciar motor",
  "运行中": "En ejecución",
  "端口": "Puerto",
  "引擎与维护": "Motor y mantenimiento",
  "引擎状态每 2 秒自动刷新。端口、重新检测和内核版本在「安卓壳设置」里。": "El estado del motor se actualiza cada 2 segundos. El puerto, la recomprobación y la versión del kernel están en Ajustes del shell de Android.",
  "通知历史": "Historial de notificaciones",
  "查看最近 100 条 AI 通知的完整内容": "Ver el contenido completo de las últimas 100 notificaciones de IA",
  "查看": "Ver",
  "暂无通知": "Aún no hay notificaciones",
  "读取通知历史失败：": "No se pudo leer el historial de notificaciones: ",
  "（无标题）": "(sin título)",
  "救援": "Rescate",
  "安全模式：已开启": "Modo seguro: activado",
  "安全模式": "Modo seguro",
  "退出安全模式": "Salir del modo seguro",
  "安全模式启动": "Iniciar en modo seguro",
  "会把旁置的用户层还回去，并重启引擎。": "Devuelve la capa de usuario apartada y reinicia el motor.",
  "会旁置 profile 的用户层，用出厂配置启动引擎（会话 / 凭证 / 设置都还在）。": "Aparta la capa de usuario del perfil e inicia el motor con la configuración de fábrica (las sesiones, credenciales y ajustes siguen ahí).",
  "正在退出安全模式…": "Saliendo del modo seguro…",
  "正在进入安全模式…": "Entrando en modo seguro…",
  "导出全部数据": "Exportar todos los datos",
  "把 dshhome（会话/凭证/设置）打包至 DSH_Backups": "Empaquetar dshhome (sesiones/credenciales/ajustes) en DSH_Backups",
  "导出": "Exportar",
  "从备份导入还原": "Restaurar desde copia de seguridad",
  "选择之前导出的 zip 压缩包，还原 dshhome": "Elige un zip exportado antes para restaurar dshhome",
  "选择文件": "Elegir archivo",
  "从时光机快照还原": "Restaurar desde una instantánea de la máquina del tiempo",
  "选择时光机生成的 .dshbackup，还原全站资产（记忆 / 会话 / 配置）": "Elige un .dshbackup creado por la máquina del tiempo para restaurar todo (memoria / sesiones / configuración)",
  "备份与恢复": "Copia de seguridad y restauración",
  "导出 / 导入 dshhome，或从时光机快照还原全站资产": "Exporta / importa dshhome o restaura todo desde una instantánea de la máquina del tiempo",
  "导出的是 dshhome（会话 / 凭证 / 设置）。导入与快照还原会覆盖同名内容，动手前先导一份现在的。": "Se exporta dshhome (sesiones / credenciales / ajustes). La importación y la restauración de instantáneas sobrescriben lo que tenga el mismo nombre; exporta una copia actual antes de hacerlo.",
  "会用压缩包里的 dshhome 覆盖现在这份（会话 / 凭证 / 设置）。继续？": "Sobrescribirá el dshhome actual (sesiones / credenciales / ajustes) con el del archivo. ¿Continuar?",
  "会覆盖记忆库、会话与配置。继续？": "Sobrescribirá la base de memoria, las sesiones y la configuración. ¿Continuar?",
  "正在还原…": "Restaurando…",
  "运行": "Ejecución",
  "恢复": "Recuperación",
  "内核与环境": "Kernel y entorno",
  "关于": "Acerca de",
  "知识库": "Base de conocimiento",
  "权限": "Permisos",
  "语音": "Voz",
  "局域网": "LAN",
  "生活": "Vida",
  "账本": "Libro de cuentas",
  "设置": "Ajustes",
  "查看当前模型 · 按任务切换 · 调整思考深度": "Ver el modelo actual · cambiar por tarea · ajustar la profundidad de razonamiento",
  "进入": "Entrar",
  "验证码 · 待取快递 · 自动记账 · 定时任务": "Códigos · paquetes pendientes · contabilidad automática · tareas programadas",
  "守护中": "En marcha",
  "未启动": "Sin iniciar",
  "秒级全文搜索 · 随手剪藏 · 0 Token 端侧 RAG": "Búsqueda de texto completo instantánea · recortes rápidos · RAG local sin tokens",
  " 个库": " bibliotecas",
  "已就绪": "Listo",
  "跨设备剪贴板双向同步 · 电脑文件秒传投送": "Sincronización bidireccional del portapapeles entre dispositivos · envío instantáneo de archivos desde el ordenador",
  " 个IP": " IP",
  "语音唤醒 · 多模型 TTS 音色 · 实时对讲调音": "Activación por voz · voces TTS de varios modelos · ajuste en vivo",
  "已开启": "Activado",
  "已配置": "Configurado",
  "存储 · 通知 · 悬浮窗 · 电池 · root · Shizuku · 无障碍": "Almacenamiento · notificaciones · ventana flotante · batería · root · Shizuku · accesibilidad",
  "关掉用不到的，省上下文": "Desactiva lo que no uses para ahorrar contexto",
  "在手机上自己编译 / 打包 / 签名（可选，约 193MB）": "Compila / empaqueta / firma en el teléfono (opcional, unos 193 MB)",
  "时光机全站备份": "Copia de seguridad completa de la máquina del tiempo",
  "一键打包记忆库、历史会话与配置": "Empaqueta la base de memoria, el historial de sesiones y la configuración con un toque",
  "立即备份": "Hacer copia ahora",
  "界面主题": "Tema de la interfaz",
  "跟随系统": "Seguir el sistema",
  "浅色": "Claro",
  "深色": "Oscuro",
  "检查更新": "Buscar actualizaciones",
  "安卓壳设置": "Ajustes del shell de Android",
  "引擎端口 · 版本与内核信息": "Puerto del motor · versión e información del kernel",
  "当前版本 ": "Versión actual ",
  "检查": "Comprobar",
  "QQ 交流群": "Grupo de QQ",
  "群号 1050918023 · 装不上、想问两句都可以来": "Número de grupo 1050918023 · entra si no consigues instalarlo o si tienes dudas",
  "正在打开 QQ 群…": "Abriendo el grupo de QQ…",
  "群号 1050918023，复制到 QQ 里搜索即可": "Número de grupo 1050918023; cópialo y búscalo en QQ",
  "加入": "Unirse",
  "开源主页与 Star 支持": "Página de código abierto y apoyo con Star",
  "欢迎前往 GitHub 给作者点一颗 ⭐ 支持！": "¡Pásate por GitHub y dale un ⭐ al autor!",
  "正在打开 GitHub 开源主页…": "Abriendo la página de GitHub…",
  "去 Star ⭐": "Dar una ⭐",
  "覆盖安装后需要重新解压；平时只用到「启动引擎」。": "Tras instalar encima hay que volver a extraer; en el día a día solo usarás «Iniciar motor».",
  "需要在更新后的安卓 App 内使用": "Debe usarse en la app de Android actualizada",
  "无效附件大小": "Tamaño de adjunto no válido",
  "分享附件总量超过 32MB": "Los adjuntos compartidos superan los 32 MB en total",
  "附件分块不完整": "Fragmentos de adjunto incompletos",
  "附件长度不匹配": "La longitud del adjunto no coincide",
  "草稿暂时不可编辑，请稍后重试": "El borrador no se puede editar ahora; inténtalo más tarde",
  "草稿已改变，请重新选择加入草稿": "El borrador cambió; vuelve a elegir «Añadir al borrador»",
  "听写已加入草稿": "El dictado se añadió al borrador",
  "草稿已改变，转写已保留，可手动加入": "El borrador cambió; la transcripción se conserva y se puede añadir a mano",
  "未识别到内容": "No se reconoció nada",
  "听写已取消": "Dictado cancelado",
  "自动挂载失败：": "Error al montar automáticamente: ",
  "，可点「加入草稿」": "; puedes tocar «Añadir al borrador»",
  "App 没响应，等两秒再点一次。": "La app no respondió; espera dos segundos y toca otra vez.",
  "root / Shizuku 二选一即可（root 优先）。root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；设备没 root 时这一项显示「本机无 root」。": "Basta con root o Shizuku (se prefiere root). root solo lo puedes conceder tú a esta app desde el gestor de root (Magisk / KernelSU); en un dispositivo sin root, este elemento muestra «no hay root en este dispositivo».",
  "内核就是引擎跑的那棵 node 包（bin.js + node_modules），随 APK 一起出厂，不经任何替换。": "El kernel es el paquete de node que ejecuta el motor (bin.js + node_modules). Viene de fábrica con el APK y no se sustituye nunca.",
  "介绍": "Acerca de esta app",
  "开源说明": "Código abierto",
  "问题自查": "Autodiagnóstico de problemas",
  "插件开关": "Complementos",
  "关掉的插件不加载，改完重启引擎生效": "Los complementos desactivados no se cargan; reinicia el motor tras cambiarlos",
  "这个 App 是什么、里面有什么、占多少空间": "Qué es esta app, qué contiene y cuánto espacio ocupa",
  "MIT 为主，虚拟屏那部分来自 Operit": "Principalmente MIT; la parte de pantalla virtual viene de Operit",
  "起不来、装不上、权限没反应，先看这里": "Si no arranca, no se instala o los permisos no responden, mira aquí primero",
  "正在用浏览器打开…": "Abriendo en el navegador…",
  "把电脑上的 DeepSeek Harness 整个搬进安卓：引擎、会话、插件、技能、记忆都在本机跑，不依赖电脑，也不是网页套壳。": "Todo el DeepSeek Harness de escritorio, trasladado a Android: el motor, las sesiones, los complementos, las habilidades y la memoria corren en el propio teléfono, sin depender de un ordenador y sin ser una web envuelta en una app.",
  "里面有什么": "Qué contiene",
  "和电脑版 DSH 的关系": "Relación con DSH de escritorio",
  "内核是同一套 @deepseek-ai/dsh，能力对齐；差别在壳 —— 手机上多了无障碍、通知、NFC、悬浮球、虚拟屏这些「系统级手脚」，也多了对应的权限要你给。": "El kernel es el mismo @deepseek-ai/dsh, con capacidades equivalentes; la diferencia está en el shell: en el teléfono tienes accesibilidad, notificaciones, NFC, bola flotante y pantalla virtual, funciones de nivel sistema que además piden sus permisos correspondientes.",
  "体积与占用": "Tamaño y espacio ocupado",
  "安装包约 117 MB；安装后应用数据约 0.6 GB（运行时 + 引擎 + 会话）；构建环境另外按需下载，约 193 MB、解压后约 340 MB。不需要 root，只有虚拟屏这类特权能力才要 root 或 Shizuku。": "El APK ocupa unos 117 MB; tras instalarlo, los datos de la app ocupan unos 0,6 GB (entorno de ejecución + motor + sesiones). El entorno de compilación se descarga aparte cuando lo necesitas: unos 193 MB y unos 340 MB una vez descomprimido. No hace falta root; solo funciones privilegiadas como la pantalla virtual necesitan root o Shizuku.",
  "数据在哪": "Dónde están los datos",
  "全部在应用私有目录里，卸载即清空 —— 所以升级请覆盖安装，不要卸载重装。要挪机器或怕出事，用「恢复 → 备份与恢复」导出成单个文件。": "Todo está en el directorio privado de la app y se borra al desinstalar; por eso, para actualizar, instala encima y no desinstales antes. Si cambias de teléfono o quieres estar protegido, expórtalo como un solo archivo desde «Recuperación → Copia de seguridad y restauración».",
  "本仓库整体是 MIT：你可以自由使用、修改、再发布，保留版权声明与许可原文即可。": "El repositorio en conjunto es MIT: puedes usarlo, modificarlo y redistribuirlo libremente; solo conserva el aviso de copyright y el texto de la licencia.",
  "本仓库主体": "El repositorio en sí",
  "App 外壳、四个自研插件、随包技能、补丁面、构建脚本与文档 —— MIT License，Copyright (c) 2026 zhou-gu24。": "El shell de la app, los cuatro complementos propios, las habilidades incluidas, la superficie de parches, los scripts de compilación y la documentación — MIT License, Copyright (c) 2026 zhou-gu24.",
  "虚拟屏（vscreen）": "Pantalla virtual (vscreen)",
  "这一块移植自 Operit 的 shower 模块，按 LGPL-3.0 分发。改它的文件要沿用 LGPL-3.0 并保留原始声明；仓库其余部分不受影响，不必跟着开源。本仓库本身就是它的完整对应源码，随时可以取下来自己编译。": "Esta parte se portó del módulo shower de Operit y se distribuye bajo LGPL-3.0. Si modificas esos archivos, deben seguir bajo LGPL-3.0 y conservar los avisos originales; el resto del repositorio no se ve afectado y no está obligado a seguir esa licencia. Este repositorio es en sí mismo el código fuente completo correspondiente: tómalo y compílalo cuando quieras.",
  "上游与依赖": "Upstream y dependencias",
  "旧安卓壳与适配层": "Shell Android antigua y capa de adaptación",
  "旧版安卓壳与适配层来自 woaiys3 的 deepseek-harness-android-app（MIT License，Copyright (c) 2026 woaiys3）这份早期 DSH 安卓移植：壳骨架（WebView + Service 结构、payload 打包、权限引导）与当时的安卓适配都出自那份代码，本项目早期也在其上做过补丁与增强；此后旧壳与旧适配层一直没再专门优化。": "El shell Android antigua y la capa de adaptación proceden de deepseek-harness-android-app de woaiys3 (MIT License, Copyright (c) 2026 woaiys3), un port temprano de DSH a Android: el esqueleto del shell (WebView + estructura de Service, empaquetado del payload, guía de permisos) y la adaptación de Android de entonces salieron de ese código. Este proyecto también aplicó parches y mejoras sobre él al principio; después, el shell antigua y su capa de adaptación no se volvieron a optimizar específicamente.",
  "当前的壳与适配层（已重构）": "Shell y capa de adaptación actuales (refactorizadas)",
  "现在的安卓壳（shell-v2）与适配层（统一的系统桥，图像、文件锁、PTY、ripgrep 与平台桥）已重构：壳核心、系统桥与平台桥都是新写的实现，不再沿用旧壳的 MainActivity；旧壳（v118）冻结只读、仅作历史参照，不参与当前版本的发货。旧骨架的 MIT 版权与许可声明保留在 LICENSE / THIRD_PARTY_NOTICES 和本节中。": "El shell Android actual (shell-v2) y la capa de adaptación (puente de sistema unificado para imágenes, bloqueos de archivos, PTY, ripgrep y puentes de plataforma) se reescribieron: el núcleo del shell, el puente de sistema y los puentes de plataforma son implementaciones nuevas y ya no usan la MainActivity del shell antigua. El shell antigua (v118) está congelada en solo lectura como referencia histórica y no forma parte de la versión actual. El copyright MIT y los avisos de licencia del esqueleto antiguo se conservan en LICENSE / THIRD_PARTY_NOTICES y en esta sección.",
  "引擎内核是 @deepseek-ai/dsh，版权归 DeepSeek，本项目不对它主张任何权利；Shizuku 走 Apache-2.0；APK 内的 Node 运行时与 npm 依赖各归原许可。": "El kernel del motor es @deepseek-ai/dsh, con copyright de DeepSeek; este proyecto no reclama ningún derecho sobre él. Shizuku usa Apache-2.0. El entorno de ejecución de Node incluido en el APK y las dependencias de npm mantienen sus propias licencias.",
  "随包技能": "Habilidades incluidas",
  "部分技能的交互与原型思路借鉴自 DSH 与开源社区的创作者，针对安卓端重写过，不是原样搬运。": "Algunas habilidades se inspiraron en la interacción y los prototipos de DSH y de creadores de la comunidad open source, pero se reescribieron para Android en lugar de copiarse tal cual.",
  "看 LICENSE": "Ver LICENSE",
  "看第三方声明": "Ver avisos de terceros",
  "下面按「最常见、最容易自己解决」排序。真解决不了，把版本号、机型、Android 版本、复现步骤和日志带上，去群里或 Issue 说。": "Abajo, ordenados de lo más común y fácil de resolver por tu cuenta a lo demás. Si de verdad no se arregla, trae la versión, el modelo de teléfono, la versión de Android, los pasos para reproducirlo y el registro al grupo o a un Issue.",
  "引擎起不来 / 一直转圈": "El motor no arranca / se queda cargando",
  "首次启动在解压运行时（几百 MB），视机型 1–3 分钟，先给它时间。反复失败看「恢复 → 安全模式」：它会旁置坏掉的配置、不动你的数据，通常能救回来。曾经装过插件把配置写坏的，基本都在这一步好。": "El primer arranque descomprime el entorno de ejecución (varios cientos de MB) y tarda de 1 a 3 minutos según el teléfono; dale tiempo. Si falla una y otra vez, ve a «Recuperación → Modo seguro»: aparta la configuración dañada sin tocar tus datos y suele recuperarse. Las configuraciones que un complemento estropeó casi siempre se arreglan aquí.",
  "装不上 / 覆盖安装失败": "No se instala / falla la instalación encima",
  "报 UPDATE_INCOMPATIBLE 说明手机上已有签名不同的同名包（官方原版、别人的包、或你自己出的包），不是故障。⛔ 先别卸载：先「恢复 → 备份与恢复」导出全部数据，再决定。报 VERSION_DOWNGRADE 是要装的版本更低，换新版本或先备份再卸载。解析包错误一般是下载不完整，重下并核对 SHA-256。": "UPDATE_INCOMPATIBLE significa que en el teléfono ya hay un paquete con el mismo nombre y otra firma (la oficial, el de otra persona o uno tuyo); no es una avería. ⛔ No desinstales todavía: exporta todos los datos desde «Recuperación → Copia de seguridad y restauración» y luego decide. VERSION_DOWNGRADE indica que la versión que quieres instalar es más antigua; usa una versión más nueva o haz copia y desinstala. Un error de análisis del paquete suele ser una descarga incompleta: vuelve a descargar y verifica el SHA-256.",
  "root / Shizuku 显示未授权": "root / Shizuku aparecen como no autorizados",
  "root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；没 root 的设备这一项会写「本机无 root」。Shizuku 要在 Shizuku 应用里授权本应用，并且每次重启后重新启动 Shizuku 服务。两个都没有也能聊天，只是特权类功能不可用。": "root solo lo puedes conceder tú a esta app desde el gestor de root (Magisk / KernelSU); en un dispositivo sin root, este elemento dirá «no hay root en este dispositivo». Shizuku debe autorizar esta app en la app Shizuku, y el servicio de Shizuku hay que volver a iniciarlo después de cada reinicio. Sin ninguno de los dos también puedes chatear; solo faltan las funciones privilegiadas.",
  "想自己出包": "Crear tu propio paquete",
  "先装「自建环境」（主包不含，约 193MB 下载 / 解压后约 340MB）。装完你在对话里说一句「出个包」就行，编译、打包、签名、装机我全在这台手机上做完，不用你敲命令。": "Instala primero el «Entorno de compilación propia» (no viene en el paquete principal; unos 193 MB de descarga y unos 340 MB descomprimido). Cuando esté listo, di «haz un paquete» en el chat y yo compilo, empaqueto, firmo e instalo todo en este teléfono; no tienes que escribir comandos.",
  "看常见问题": "Ver preguntas frecuentes",
  "看自建环境与出包": "Ver el entorno de compilación propia y la creación de paquetes",
  "版本与更新": "Versión y actualizaciones",
  "说明": "Acerca de esta app",
  "反馈": "Comentarios",
  "版本、开源说明、常见问题与反馈": "Versión, licencias, preguntas frecuentes y comentarios",
  "备份与迁移": "Copia de seguridad y migración",
  "一键打包全部（含记忆库与会话），或从备份整体还原": "Empaqueta todo con un toque (incluida la base de memoria y las sesiones) o restaura todo desde una copia",
  "一次打包全部：记忆库、所有会话、模型通道、账号凭据、技能与工具，存到 Download/DSH_Backups。还原前会自动先存一份当前状态。": "Empaqueta todo de una vez: base de memoria, todas las sesiones, canales de modelos, credenciales de cuentas, habilidades y herramientas; se guarda en Download/DSH_Backups. Antes de restaurar se guarda automáticamente un estado actual.",
  "备份与还原": "Copia de seguridad y restauración",
  "一键备份全部": "Hacer copia de todo",
  "记忆库 + 历史会话 + 全部配置，打成一个 .dshbackup": "Base de memoria + historial de sesiones + toda la configuración, en un solo .dshbackup",
  "一键还原": "Restaurar todo",
  "选 .dshbackup，整体覆盖记忆库、会话与配置": "Elige un .dshbackup para sobrescribir la base de memoria, las sesiones y la configuración",
  "会用备份里的记忆库、所有会话与配置覆盖现在这份。还原前会先自动存一份当前状态。继续？": "Sobrescribirá la base de memoria, las sesiones y la configuración actuales con las de la copia. Antes de restaurar se guarda automáticamente el estado actual. ¿Continuar?",
  "导入旧备份": "Importar copia antigua",
  "选择旧版导出的 zip 压缩包，还原 dshhome": "Elige un zip exportado por la versión anterior y restaura dshhome",
  "只有旧版导出的 zip 才走这里。旧格式不含记忆库，要连记忆一起备份，用上面的「一键备份全部」。": "Aquí solo van los zip de versiones anteriores. El formato antiguo no incluye la base de memoria; para incluirla, usa «Hacer copia de todo» de arriba.",
  "用出厂配置启动引擎：会话、凭证、设置都还在，只把 profile 的用户层旁置。怀疑是自己改坏了的时候，先在这儿进一次，能起来就说明问题在配置里。": "Inicia el motor con la configuración de fábrica: las sesiones, credenciales y ajustes se conservan; solo se aparta la capa de usuario del perfil. Si sospechas que lo estropeaste tú, prueba esto primero; si arranca, el problema está en la configuración.",
  "这套工具是给我用的，你不用自己敲命令。装上之后，你在对话里说一句「出个包」或者「重新打一版」，我就自己编译、打包、签名、装机 —— 全程在这台手机上，不碰电脑。": "Estas herramientas son para que las use yo; tú no tienes que escribir comandos. Una vez instaladas, di en el chat «haz un paquete» o «recompílalo», y yo compilo, empaqueto, firmo e instalo — todo en este teléfono, sin tocar el ordenador.",
  "装上的是什么": "Qué se instala",
  "下载 193MB，解压 340MB": "193 MB de descarga, 340 MB una vez descomprimido",
  "三个分卷，整包 201,977,543 字节；解压出来 1999 个条目、339MB。不装也能用 App，只是不能在这台手机上出包。": "Tres volúmenes, 201 977 543 bytes en total; al descomprimir salen 1999 entradas y 339 MB. La app funciona sin esto; solo no se pueden crear paquetes en este teléfono.",
  "这台机器上现在约 1.7GB": "En este teléfono ahora ocupa unos 1,7 GB",
  "比解压出来的多出约 1.4GB，都是解压之后才用 apk add 补装的：chromium 240MB、tesseract 语言包 65MB、中日韩字体 92MB、gcc 和 python 各几十兆。出包本身只要 JDK 和那套工具链，补装的是别的活要用的。": "Es unos 1,4 GB más que lo descomprimido; todo eso se instaló después con apk add: chromium 240 MB, paquetes de idioma de tesseract 65 MB, fuentes CJK 92 MB, gcc y python decenas de megas cada uno. Para crear paquetes solo hace falta el JDK y ese conjunto de herramientas; lo adicional sirve para otras tareas.",
  "一个 Alpine 加一套安卓工具链": "Un Alpine y un conjunto de herramientas de Android",
  "Alpine 里带 OpenJDK 17 负责编译；工具链是 android.jar 和 d8 负责打包、apksigner 负责签名。都是出包那几步要用的东西。": "Alpine trae OpenJDK 17 para compilar; el conjunto de herramientas es android.jar y d8 para empaquetar, y apksigner para firmar. Todo es lo que necesitan los pasos de creación del paquete.",
  "⚠️ 解压必须落在内部存储：Alpine 里有九百多个符号链接，/sdcard 是 FUSE，存不了符号链接，放上去全变坏链接。下载好的分卷放在手机存储的 DeepSeekHarness/buildenv，卸载 App 也不会丢；解压出来的在 App 私有目录，卸载才清 —— 所以重装之后不用重新下载，重新解压一次就行。": "⚠️ La extracción debe caer en el almacenamiento interno: Alpine tiene más de novecientos enlaces simbólicos y /sdcard es FUSE, que no puede guardarlos; si los pones ahí, todos los enlaces se rompen. Los volúmenes descargados se guardan en DeepSeekHarness/buildenv del almacenamiento del teléfono y no se pierden al desinstalar la app; lo extraído vive en el directorio privado de la app y solo se borra al desinstalar; por eso, tras reinstalar, no hay que descargar otra vez, solo extraer una vez más.",
  "出包时会碰到的三件事": "Tres cosas que te encontrarás al crear el paquete",
  "装机那一下，这个对话会断": "Al instalar, esta conversación se corta",
  "覆盖安装会杀掉正在运行的 App，引擎跟着重启。所以在对话里让我出包时，最后一步我会先跟你说一声，不会闷头装。": "Una instalación encima mata la app en ejecución y el motor se reinicia con ella. Por eso, cuando me pidas crear el paquete en el chat, te avisaré antes del último paso; no instalaré sin decir nada.",
  "自己用的包和发给别人的包不是同一把钥匙": "El paquete para uso propio y el que se comparte no usan la misma clave",
  "你今天装的这份用装机钥匙，自建出来的包签同一把就能原地覆盖；发给别人的发行包必须用发行钥匙，签错了他只能卸载重装，数据全没。": "La versión que instalaste hoy usa la clave de instalación; un paquete propio firmado con esa misma clave la sobrescribe en el sitio. Un paquete para otra persona debe usar la clave de distribución: si la firmas mal, solo podrá desinstalar y reinstalar, perdiendo todos sus datos.",
  "版本号得显式写": "El número de versión hay que escribirlo explícitamente",
  "不写就沿用骨架的旧版本号，比已装的那份低时系统会直接拒装，看起来像包坏了。": "Si no lo escribes, se hereda el número antiguo del esqueleto; si es menor que el instalado, el sistema rechaza la instalación y parece que el paquete está roto.",
  "自己出一次包": "Crear un paquete tú mismo",
  "一条命令就够": "Basta con un comando",
  "在源码目录里跑这行：编译 App 侧 Java、套 overlay、打包、写版本、签名、自检，全是它。两个环境变量自己填，版本号编码要比手机上已装的大。": "Ejecuta esta línea en el directorio del código fuente: compila el Java del lado de la app, aplica el overlay, empaqueta, escribe la versión, firma y se autocomprueba; lo hace todo. Rellena tú las dos variables de entorno; el número de versión debe ser mayor que el que tienes instalado.",
  "拆开跑也行": "También puedes ejecutarlo por pasos",
  "想看清每一步就拆成下面几行。注意这里没带启动页那两个 asset：改过启动页的话，还是用上面那条命令。": "Si quieres ver cada paso, divídelo en las líneas de abajo. Ojo: aquí no van los dos assets de la pantalla de inicio; si modificaste la pantalla de inicio, usa el comando de arriba.",
  "复制出包命令": "Copiar el comando de creación",
  "出包命令已复制": "Comando de creación copiado",
  "复制没成功，手动选中上面那几行吧": "No se pudo copiar; selecciona a mano las líneas de arriba",
  "GitHub · 欢迎 Star 支持": "GitHub · se agradecen las Stars",
  "MIT 与第三方许可": "MIT y licencias de terceros",
  "一个内置的 Node 运行时加引擎内核，一个装技能的 dshhome 层，四个自研插件（设置二级页、虚拟屏、通知、文件），还有三十多个随包技能。数据都在应用私有目录，不占主屏可见空间。": "Un entorno de ejecución de Node integrado con el kernel del motor, una capa dshhome para las habilidades, cuatro complementos propios (páginas de ajustes de segundo nivel, pantalla virtual, notificaciones, archivos) y más de treinta habilidades incluidas. Los datos están en el directorio privado de la app y no ocupan espacio visible en la pantalla de inicio.",
  "先关掉这一页再进来试试；还不行就重启 App。": "Cierra esta página y vuelve a entrar; si sigue fallando, reinicia la app.",
  "全部在应用私有目录里，卸载即清空 —— 所以升级请覆盖安装，不要卸载重装。要挪机器或怕出事，用「备份与迁移」导出成单个文件。": "Todo está en el directorio privado de la app y se borra al desinstalar; por eso, para actualizar, instala encima y no desinstales antes. Si cambias de teléfono o quieres estar protegido, expórtalo como un solo archivo desde «Copia de seguridad y migración».",
  "它通过手机壳的桥（dshshell）读取状态与执行动作；桌面浏览器里没有这条通道。": "Lee el estado y ejecuta acciones a través del puente del shell del teléfono (dshshell); un navegador de escritorio no tiene este canal.",
  "常见问题自查": "Autodiagnóstico de problemas frecuentes",
  "应用": "App",
  "开源主页": "Repositorio de código abierto",
  "报 UPDATE_INCOMPATIBLE 说明手机上已有签名不同的同名包（官方原版、别人的包、或你自己出的包），不是故障。先别卸载：先「备份与迁移」导出全部数据，再决定。报 VERSION_DOWNGRADE 是要装的版本更低，换新版本或先备份再卸载。解析包错误一般是下载不完整，重下并核对 SHA-256。": "UPDATE_INCOMPATIBLE significa que en el teléfono ya hay un paquete con el mismo nombre y otra firma (la oficial, el de otra persona o uno tuyo); no es una avería. No desinstales todavía: exporta todos los datos desde «Copia de seguridad y migración» y luego decide. VERSION_DOWNGRADE indica que la versión que quieres instalar es más antigua; instala una más nueva o haz copia y desinstala. Un error de análisis del paquete suele ser una descarga incompleta: vuelve a descargar y verifica el SHA-256.",
  "支持": "Soporte",
  "设置页出错了": "La página de ajustes ha fallado",
  "说明类型": "Tipo de documento",
  "这一页只在安卓应用内可用": "Esta página solo está disponible dentro de la app de Android",
  "这个 App 是什么": "Qué es esta app",
  "这个项目": "Este proyecto",
  "首次启动在解压运行时（几百 MB），视机型 1–3 分钟，先给它时间。反复失败看「安全模式」：它会旁置坏掉的配置、不动你的数据，通常能救回来。曾经装过插件把配置写坏的，基本都在这一步好。": "El primer arranque descomprime el entorno de ejecución (varios cientos de MB) y tarda de 1 a 3 minutos según el dispositivo; dale tiempo. Si falla una y otra vez, ve a «Modo seguro»: aparta la configuración dañada sin tocar tus datos y suele recuperarse. Las configuraciones que un complemento estropeó casi siempre se arreglan en este paso.",
  " · 正在安装，请保持网络与前台。": " · Instalando; mantén la app en primer plano y con red disponible.",
  " · 装好立即生效，不用重启": " · surte efecto al instante, sin reiniciar",
  " 项": " elementos",
  " 项 · 本机不支持 ": " elementos · no compatible con este dispositivo ",
  "待处理 ": "Pendientes ",
  "待处理 {pending} 项 · 本机不支持 {blocked} 项": "{pending} pendientes · {blocked} no compatibles con este dispositivo",
  "AI 工作区": "Espacio de trabajo de la IA",
  "API Key": "API Key",
  "API 地址": "URL de la API",
  "docx / xlsx / pptx 的页面预览": "Vista previa de páginas docx / xlsx / pptx",
  "一个 .dshbackup 文件，打包记忆库、所有会话、模型通道、账号凭据、技能与工具。": "Un archivo .dshbackup que empaqueta la base de memoria, todas las sesiones, canales de modelos, credenciales de cuentas, habilidades y herramientas.",
  "一口气说「小鲸鱼，帮我查天气」，连贯执行。": "Di «小鲸鱼, ¿qué tiempo hace?» de una vez y se ejecuta sin pausas.",
  "上一次": "Anterior",
  "下载": "Descargar",
  "下载中 ": "Descargando ",
  "下载约 48MB，解压后约 150MB": "Unos 48 MB de descarga y unos 150 MB tras descomprimir",
  "不可用": "No disponible",
  "今日支出与未取提醒": "Gastos de hoy y avisos sin recoger",
  "今日记账": "Contabilidad de hoy",
  "从备份文件还原": "Restaurar desde archivo de copia",
  "从旧版 zip 导入还原": "Importar y restaurar desde un zip antiguo",
  "旧版 zip 导入（已停用）": "Importación de zip antiguo (desactivada)",
  "已停用：旧版 zip 不再支持导入还原，请使用上面的 .dshbackup 全站备份。": "Desactivada: ya no se admite importar ni restaurar desde un zip antiguo; usa la copia completa .dshbackup de arriba.",
  "只支持 .dshbackup 全站备份还原；旧版 zip 格式已不再支持导入。还原前都会自动先存一份当前状态。": "Solo se admite restaurar la copia completa .dshbackup; ya no se admite importar el formato zip antiguo. Antes de restaurar se guarda automáticamente un estado actual.",
  "已取消 · 新壳固定只监听 127.0.0.1（H05 局域网访问已取消）": "Cancelado · la nueva shell solo escucha en 127.0.0.1 (el acceso por LAN se canceló en H05)",
  "局域网访问已在 H05 取消：引擎固定只监听 127.0.0.1；跨设备剪贴板与文件箱仍按 node 侧接口工作。": "El acceso por LAN se canceló en H05: el motor solo escucha en 127.0.0.1; el portapapeles entre dispositivos y la bandeja de archivos siguen funcionando mediante las API del lado de node.",
  "令牌走明文 HTTP，同网段可嗅探，只在可信 Wi-Fi 下开启；不用时记得关掉。": "El token viaja por HTTP sin cifrar y se puede espiar en la misma red; actívalo solo en Wi-Fi de confianza y desactívalo cuando no lo uses.",
  "体积": "Tamaño",
  "余额": "Saldo",
  "保持当前": "Mantener el actual",
  "免令牌": "Sin token",
  "全站备份": "Copia completa",
  "全部": "Todo",
  "全部流水": "Todos los movimientos",
  "关掉的插件不加载：工具不进 AI 的工具表，也少占上下文。": "Los complementos desactivados no se cargan: sus herramientas salen de la lista de herramientas de la IA y ocupan menos contexto.",
  "剪藏": "Recortes",
  "加装": "Complementos adicionales",
  "包裹与今日预算": "Paquetes y presupuesto de hoy",
  "占用": "Ocupación",
  "占用本地空间约 ": "Ocupa unos ",
  "去 Star": "Ir a Star",
  "只支持旧版导出的压缩包；不含记忆库，会覆盖 dshhome": "Solo admite paquetes exportados por versiones antiguas; no incluyen la base de memoria y sobrescriben dshhome",
  "只旁置": "Solo aparta",
  "可出包": "Listo para crear paquetes",
  "唤醒": "Activación",
  "唤醒后的交互": "Interacción tras activar",
  "唤醒词": "Palabras de activación",
  "喊唤醒词后会有提示，等你把指令说完。": "Tras decir la palabra de activación hay un aviso y luego espera a que termines tu orden.",
  "回复结束后自动播报": "Leer las respuestas en voz alta automáticamente",
  "壳侧尚未提供安全模式状态": "El shell aún no ofrece el estado del modo seguro",
  "壳侧尚未提供插件数据": "El shell aún no ofrece datos de complementos",
  "壳侧尚未提供权限数据": "El shell aún no ofrece datos de permisos",
  "壳侧尚未提供自建环境状态": "El shell aún no ofrece el estado del entorno de compilación propia",
  "AI 回复时会在桌宠旁飘出一张小卡片，显示最新一段回复。": "Cuando la IA responde, aparece una tarjeta flotante junto a la mascota con el último fragmento de la respuesta.",
  "在主屏上显示虚拟屏的预览小窗，可展开、缩放，点画面即可操作。": "Muestra una ventana de vista previa de la pantalla virtual en la pantalla de inicio; se puede expandir, escalar y tocar la imagen para operar.",
  "复制地址": "Copiar dirección",
  "复制失败": "Error al copiar",
  "存到 Download/DSH_Backups": "Guardado en Download/DSH_Backups",
  "它不随安装包分发，用到再装（下载约 48MB）。不装只影响这几种文档的预览，其它功能不受影响。": "No se incluye con el APK; se instala cuando lo necesitas (unos 48 MB de descarga). Si no lo instalas, solo se pierde la vista previa de estos tipos de documento; lo demás funciona igual.",
  "安装中": "Instalando",
  "安装失败": "Error de instalación",
  "完全不动": "Sin tocar",
  "官方": "Oficial",
  "官方音色": "Voces oficiales",
  "定时任务": "Tareas programadas",
  "实时开麦": "Micrófono en vivo",
  "局域网访问开关依赖壳的 /lan 路由与真实 LAN 绑定（H05）；新壳尚未迁移，这里先禁用。跨设备剪贴板与文件箱仍按 node 侧接口工作。": "El interruptor de acceso por LAN depende de la ruta /lan del shell y de un enlace LAN real (H05); la nueva shell aún no lo ha migrado, así que aquí se desactiva. El portapapeles entre dispositivos y la bandeja de archivos siguen funcionando mediante las API del lado de node.",
  "已启用": "activado",
  "已复制地址": "Dirección copiada",
  "带令牌": "Con token",
  "开关": "Interruptores",
  "开麦": "Micrófono activado",
  "当前手机剪贴板": "Portapapeles del teléfono",
  "当前状态": "Estado actual",
  "待取包裹": "Paquetes por recoger",
  "待命监听中 · 喊出唤醒词自动开麦": "Escuchando · di una palabra de activación para abrir el micrófono",
  "待处理": "Pendiente",
  "待授权": "Pendiente de autorización",
  "思考深度 ": "Razonamiento ",
  "手机出包工具链": "Conjunto de herramientas para crear paquetes en el teléfono",
  "拉取音色": "Obtener voces",
  "按蓝牙耳机播放/暂停键，或长按桌宠小鲸鱼悬浮球，也可一键唤醒语音对讲。": "Pulsa play/pausa en unos auriculares Bluetooth o mantén pulsada la bola flotante de la mascota 小鲸鱼 para activar la conversación por voz con un toque.",
  "推送文本": "Texto a enviar",
  "提示音": "Tono de aviso",
  "搜索插件": "Buscar complementos",
  "搜索日志": "Buscar en el registro",
  "搜索本机文档": "Buscar documentos locales",
  "播放": "Reproducir",
  "支出": "Gastos",
  "支出 ¥{expense} · 收入 ¥{income}": "Gastos ¥{expense} · ingresos ¥{income}",
  "支持多个唤醒词，逗号隔开；同音字与拼音也会容错。": "Se admiten varias palabras de activación separadas por comas; también se toleran homófonos y pinyin.",
  "收入": "Ingresos",
  "收入 ¥{income} · 共 {total} 笔 · 按天倒序": "Ingresos ¥{income} · {total} movimientos · del más reciente al más antiguo",
  "改动在重启引擎后生效。关掉不加载，打开则等下次启动时加载。": "Los cambios se aplican tras reiniciar el motor. Los desactivados no se cargan; los activados se cargan en el próximo inicio.",
  "文件箱": "Bandeja de archivos",
  "新建剪藏": "Nuevo recorte",
  "日志级别": "Nivel de registro",
  "旧格式不含记忆库；要连记忆一起备份，用上面的「全站备份」。还原前都会自动先存一份当前状态。": "El formato antiguo no incluye la base de memoria; para incluir la memoria, usa «Copia completa» de arriba. Antes de restaurar se guarda automáticamente un estado actual.",
  "还原前都会自动先存一份当前状态。": "Antes de restaurar se guarda automáticamente una instantánea del estado actual.",
  "晚间复盘": "Revisión vespertina",
  "晨间早报": "Resumen matinal",
  "暂无待取包裹。": "No hay paquetes por recoger.",
  "最近验证码": "Códigos recientes",
  "有改动，重启引擎后生效": "Hay cambios; reinicia el motor para aplicarlos",
  "朗读": "Lectura en voz alta",
  "本机不支持": "No compatible",
  "权限已就绪": "Permisos listos",
  "权限待处理": "Permisos pendientes",
  "查看全文": "Ver registro completo",
  "标题": "Título",
  "模型名称": "Nombre del modelo",
  "正在读取音色…": "Cargando voces…",
  "正文": "Contenido",
  "没拉到音色也可以手填。": "También puedes escribir el nombre de la voz a mano.",
  "没有插件。": "No hay complementos.",
  "清空": "Vaciar",
  "清空不影响正在运行的引擎，之后的新日志会继续正常写入。": "Vaciar no afecta al motor en marcha; los registros nuevos se seguirán escribiendo con normalidad.",
  "索引库": "Bibliotecas de índices",
  "结果": "Resultados",
  "自定义": "Personalizado",
  "自定义 TTS 接口": "Endpoint TTS personalizado",
  "角色": "Roles",
  "解压": "Extraer",
  "解压必须落在内部存储：Alpine 里有九百多个符号链接，/sdcard 是 FUSE，存不了符号链接，放上去全变坏链接。下载好的分卷放在手机存储的 DeepSeekHarness/buildenv，卸载 App 也不会丢；解压出来的在 App 私有目录，卸载才清 —— 所以重装之后不用重新下载，重新解压一次就行。": "La extracción debe quedarse en el almacenamiento interno: Alpine contiene más de novecientos enlaces simbólicos y /sdcard es FUSE, que no puede guardarlos; ahí todos se convierten en enlaces rotos. Los volúmenes descargados viven en DeepSeekHarness/buildenv del almacenamiento compartido y no se pierden al desinstalar; lo extraído vive en el directorio privado de la app y se borra al desinstalar. Tras reinstalar no hace falta volver a descargar: solo extraer una vez más.",
  "警告": "Advertencias",
  "试听": "Escuchar",
  "试听文案": "Texto de prueba",
  "语音交互": "Interacción de voz",
  "调整": "Ajustar",
  "跟随最新": "Seguir lo más reciente",
  "跨设备互联：电脑浏览器直连手机上的 DSH，支持跨设备剪贴板双向同步与大文件拖拽隔空投送。": "Conexión entre dispositivos: abre el DSH del teléfono desde el navegador de un ordenador, con sincronización bidireccional del portapapeles y arrastrar y soltar archivos grandes.",
  "跨设备剪贴板": "Portapapeles entre dispositivos",
  "运行时": "Entorno de ejecución",
  "还原": "Restaurar",
  "这一页需要壳侧返回 state.buildEnv；当前壳还没有这份数据。": "Esta página necesita que el shell devuelva state.buildEnv; el shell actual aún no tiene esos datos.",
  "这一页需要壳侧返回 state.perm；当前壳还没有这份数据。": "Esta página necesita que el shell devuelva state.perm; el shell actual aún no tiene esos datos.",
  "这一页需要壳侧返回 state.plugins；当前壳还没有这份数据。": "Esta página necesita que el shell devuelva state.plugins; el shell actual aún no tiene esos datos.",
  "选 .dshbackup，覆盖记忆库、会话与配置；还原前会先自动存一份当前状态": "Elige un .dshbackup para sobrescribir la base de memoria, las sesiones y la configuración; antes de restaurar se guarda automáticamente un estado actual",
  "重新安装": "Reinstalar",
  "错误": "Errores",
  "需要壳侧返回 state.rescue；当前壳还没有这份数据。": "Se necesita que el shell devuelva state.rescue; el shell actual aún no tiene esos datos.",
  "音色名（可选）": "Nombre de la voz (opcional)",
  "预览引擎": "Motor de vista previa",
  "（空）": "(vacío)",
  "这里列的是 profile 用户层可切换的插件；随包根层的工具插件由安装包托管，不在这一页。android-console（设置页宿主）也被排除，免得把自己关掉。": "Aquí se listan los complementos que se pueden activar o desactivar en la capa de usuario del perfil; los complementos de herramientas de la capa raíz que vienen con el paquete los administra el instalador y no aparecen aquí. android-console (el host de las páginas de ajustes) también se excluye para que no pueda desactivarse a sí mismo.",
  "热词/连续唤醒、提示音/开麦、云端 TTS 音频播放均由壳侧接管；热词待命依赖系统语音识别。": "La palabra de activación / activación continua, los tonos de aviso / la apertura del micrófono y la reproducción de audio TTS en la nube los gestional shell; la espera de la palabra de activación depende del reconocimiento de voz del sistema."
};
    const fr = {
  "引擎起不来、或者怀疑某个插件把配置写坏了，用它排除：先用最保守的配置把引擎拉起来，能起来就说明问题在配置层，不是内核坏了。": "Utilisez-le si le moteur ne démarre pas ou si vous soupçonnez un plugin d'avoir corrompu la configuration : démarrez le moteur avec la configuration la plus conservatrice. S'il démarre, le problème vient de la configuration, pas du noyau.",
  "现在": "Maintenant",
  "当前是正常启动": "Actuellement, démarrage normal",
  "引擎正跑在出厂配置上，你装的插件和改过的 patch 都没生效。": "Le moteur tourne sur la configuration d'usine ; les plugins que vous avez installés et les patchs que vous avez modifiés ne sont pas actifs.",
  "引擎跑在你自己的配置上。怀疑配置坏了的时候，从这里进一次安全模式。": "Le moteur tourne sur votre propre configuration. En cas de doute sur son intégrité, entrez une fois en mode sans échec depuis ici.",
  "它动了什么，没动什么": "Ce qu'il modifie, ce qu'il conserve",
  "动的只有用户层配置": "Seule la couche utilisateur est modifiée",
  "用户层旁置只涉及 profile 里的 cordis.patch.yml 这一份：插件注册、自己加的技能、改过的 patch 都记在这里。旁置之后，引擎回到出厂配置。": "La mise à l'écart de la couche utilisateur ne concerne qu'un seul fichier : cordis.patch.yml dans le dossier profile. Les plugins enregistrés, les compétences que vous avez ajoutées et les patchs modifiés y sont consignés. Une fois cette couche écartée, le moteur revient à la configuration d'usine.",
  "会话、账号、设置原封不动": "Sessions, comptes et réglages restent intacts",
  "历史会话、模型凭据、设置项各自存在别的文件里，安全模式不碰。所以进去之后旧对话还在，只是插件和自定义通道暂时不出现。": "L'historique des sessions, les identifiants des modèles et les réglages sont stockés dans d'autres fichiers que le mode sans échec ne touche pas. Vos anciennes conversations restent donc accessibles ; seuls les plugins et les canaux personnalisés sont temporairement absents.",
  "旁置不等于删除：原文件会改名留一份带时间后缀的副本。退出安全模式时还回去；万一找不回来，用「备份与迁移」里的备份还原。": "Mettre de côté n'est pas supprimer : le fichier d'origine est renommé pour en conserver une copie horodatée. Il est remis en place en quittant le mode sans échec ; s'il ne peut pas être récupéré, restaurez une sauvegarde depuis « Sauvegarde &amp; migration ».",
  "搜关键字，比如 AGENT-TURN-ERROR": "Rechercher un mot-clé, p. ex. AGENT-TURN-ERROR",
  "只看错误": "Erreurs uniquement",
  "滤框架日志": "Masquer les journaux du framework",
  " 行": " lignes",
  "跟随": "Suivre",
  "读取中…": "Chargement…",
  "刷新": "Actualiser",
  "这个环境没有 fetch": "fetch n'est pas disponible dans cet environnement",
  "没有匹配的日志": "Aucune ligne de journal correspondante",
  "共 {total} 行 · 命中 {matched} · 显示 {shown}": "{total} lignes au total · {matched} correspondances · {shown} affichées",
  " · 折叠框架日志 {n} 行": " · {n} lignes du framework masquées",
  " · 另有 {n} 条模型轮询失败": " · {n} échecs d'interrogation des modèles",
  "内嵌查看不可用：": "Visionneuse intégrée indisponible : ",
  "（引擎重启后才会挂上这个接口；下面三个按钮始终可用）": " (l'interface apparaît après un redémarrage du moteur ; les trois boutons ci-dessous fonctionnent toujours)",
  "上面是内嵌查看器：能搜、能按级别筛、能盯着最新几行。下面三个按钮走系统：在独立查看器里打开全文、走系统分享、清空重来。清空不影响正在运行的引擎。": "La visionneuse intégrée ci-dessus permet de chercher, de filtrer par niveau et de suivre les dernières lignes. Les trois boutons ci-dessous passent par le système : ouvrir tout le texte dans une visionneuse séparée, partager, ou vider. Vider n'affecte pas le moteur en cours d'exécution.",
  "window.dshinput 缺失": "window.dshinput est absent",
  "window.__DSH_INPUT_TOKEN 未注入": "window.__DSH_INPUT_TOKEN n'a pas été injecté",
  "宿主没给 inputActions": "L'hôte n'a pas fourni inputActions",
  "会话未就绪 sessionId=undefined": "Session non prête : sessionId=undefined",
  "⚠ 分享桥未就绪：": "⚠ Pont de partage non prêt : ",
  "重新加载页面": "Recharger la page",
  "收到分享": "Partage reçu",
  " · 待处理 ": " · en attente : ",
  " 条": " élément(s)",
  "副本：": "Copie : ",
  "正在接收…": "Réception…",
  "清理收件箱": "Vider la boîte de réception",
  "加入草稿": "Ajouter au brouillon",
  "忽略": "Ignorer",
  "聊天已切换，分享仍保留在收件箱": "La conversation a changé ; le partage reste dans la boîte de réception",
  "（另有 ": " (encore ",
  " 条待处理）": " en attente)",
  "，副本已存到 ": ", copie enregistrée dans ",
  "收到分享：": "Partage reçu : ",
  "读不到安装状态：": "Impossible de lire l'état d'installation : ",
  "启动下载失败：": "Échec du lancement du téléchargement : ",
  "正在读取…": "Lecture…",
  "已安装 v": "Version v",
  "（占用 ": " (utilise ",
  "正在下载 ": "Téléchargement ",
  "正在解压…": "Extraction…",
  "安装失败：": "Échec de l'installation : ",
  "未知错误": "Erreur inconnue",
  "未安装": "Non installé",
  "文档预览组件": "Composant d'aperçu de documents",
  "docx / xlsx / pptx 的预览需要一个 LibreOffice 引擎（下载约 48MB，装好后占约 150MB）。它不随安装包分发，用到再装；装好立即生效，不用重启。不装只影响这几种文档的预览，其它功能不受影响。": "L'aperçu des fichiers docx / xlsx / pptx nécessite un moteur LibreOffice (environ 48 Mo à télécharger, environ 150 Mo une fois installé). Il n'est pas fourni avec l'APK ; installez-le quand vous en avez besoin. Il prend effet immédiatement, sans redémarrage. Sans lui, seuls les aperçus de ces formats sont indisponibles ; le reste fonctionne.",
  "正在启动…": "Démarrage…",
  "下载并安装（约 48MB）": "Télécharger et installer (environ 48 Mo)",
  "我在。": "Je suis là.",
  "别戳，痒。": "Arrêtez de piquer, ça chatouille.",
  "慢慢来，不着急。": "Prenez votre temps, rien ne presse.",
  "写完这段就歇会儿。": "Faites une pause après ce paragraphe.",
  "今天也一起加油。": "On s'y met ensemble aujourd'hui aussi.",
  "记得喝水。": "Pensez à boire de l'eau.",
  "这个 bug 会怕你的。": "Ce bug vous craint.",
  "摸鱼也是正经事。": "Prendre une pause, c'est aussi du travail.",
  "嗯……让我想想。": "Euh… laissez-moi réfléchir.",
  "你忙，我就在旁边。": "Vous travaillez, je reste juste à côté.",
  "我是阴阳鱼。按住我可以拖到别处。": "Je suis Yin-Yang Fish. Maintenez-moi enfoncé pour me déplacer.",
  "阴阳鱼：点一下互动，按住拖动": "Yin-Yang Fish : touchez pour interagir, maintenez pour déplacer",
  "请求超时": "Délai de la requête dépassé",
  "悬浮窗还没启动，先点「召回桌宠」。": "La fenêtre flottante n'est pas encore lancée ; touchez d'abord « Rappeler la mascotte ».",
  "连不上 App 本地桥，刷新页面再试。": "Impossible de joindre le pont local de l'App ; actualisez la page et réessayez.",
  "动作没有成功，再点一次试试。": "L'action n'a pas abouti ; touchez à nouveau.",
  "状态读取失败": "Échec de la lecture de l'état",
  "连不上 App 本地桥（127.0.0.1:3081）": "Impossible de joindre le pont local de l'App (127.0.0.1:3081)",
  "动作失败": "Action échouée",
  "已生效。": "C'est appliqué.",
  "桌宠已收起。": "Mascotte masquée.",
  "桌宠已召回，正在当前界面显示。": "Mascotte rappelée, elle s'affiche sur l'écran actuel.",
  "桌宠面板已打开。": "Panneau de la mascotte ouvert.",
  "流体云已开启。": "Fluid Cloud activé.",
  "流体云已关闭。": "Fluid Cloud désactivé.",
  "悬浮屏预览已开启。": "Aperçu de l'écran virtuel activé.",
  "悬浮屏预览已关闭。": "Aperçu de l'écran virtuel désactivé.",
  "状态已刷新。": "État actualisé.",
  "检测中…": "Vérification…",
  "未连接": "Non connecté",
  "未运行": "Arrêté",
  "在线": "En ligne",
  "已隐藏": "Masqué",
  "状态读不到：": "Impossible de lire l'état : ",
  "改完立即生效。点「召回桌宠」会取消贴边半藏，直接把它叫到当前界面；状态每 5 秒自动刷新。": "Les modifications prennent effet immédiatement. « Rappeler la mascotte » annule l'ancrage sur le bord et l'amène directement sur l'écran actuel ; l'état s'actualise toutes les 5 secondes.",
  "悬浮窗现在没开：打开「显示桌宠」或点「召回桌宠」即可。": "La fenêtre flottante est désactivée : activez « Afficher la mascotte » ou touchez « Rappeler la mascotte ».",
  "阴阳鱼": "Yin-Yang Fish",
  "轻点 → 台词": "Appui léger → réplique",
  "点台词 → 面板": "Toucher la réplique → panneau",
  "长按 → 说话": "Appui long → parler",
  "桌宠设置": "Réglages de la mascotte",
  "显示桌宠": "Afficher la mascotte",
  "在桌面和其他应用上显示整只阴阳鱼（蓝鲸=DeepSeek，黑鲸=Harness）。点一下互动，按住拖动；分离/合一/循环三种形态由悬浮窗面板切换；关掉即收起悬浮窗。": "Affiche le Yin-Yang Fish complet sur l'écran d'accueil et dans les autres applications (baleine bleue = DeepSeek, baleine noire = Harness). Touchez pour interagir, maintenez pour déplacer ; les trois formes (séparée / unie / en boucle) se choisissent dans le panneau de la fenêtre flottante. Désactivé, la fenêtre flottante est masquée.",
  "流体云": "Fluid Cloud",
  "AI 回复时把一张卡片飘到桌宠旁边；通知栏按钮也能开关。": "Fait apparaître une carte à côté de la mascotte quand l'IA répond ; le bouton de la barre de notifications permet aussi de l'activer ou de le désactiver.",
  "悬浮屏预览": "Aperçu de l'écran virtuel",
  "把虚拟屏画面实时缩到桌宠上看，适合盯自动化在做什么。": "Affiche en temps réel l'écran virtuel en miniature sur la mascotte, pratique pour suivre une automatisation.",
  "召回中…": "Rappel…",
  "召回桌宠": "Rappeler la mascotte",
  "打开中…": "Ouverture…",
  "打开桌宠面板": "Ouvrir le panneau de la mascotte",
  "刷新中…": "Actualisation…",
  "刷新状态": "Actualiser l'état",
  "sessions.selectModel 不可用": "sessions.selectModel est indisponible",
  "切换失败": "Échec du changement",
  "文档预览": "Aperçu des documents",
  "分享到货提示": "Notification d'arrivée d'un partage",
  "桌宠": "Mascotte",
  "最新一条": "Le plus récent",
  "最旧一条": "Le plus ancien",
  "最多 2.5 秒空白": "Jusqu'à 2,5 s de silence",
  "需要在本应用内使用": "Utilisable uniquement dans cette application",
  "小鲸鱼,DeepSeek": "小鲸鱼,DeepSeek",
  "星蓝 · 官方女声": "Star Blue · voix féminine officielle",
  "官方/自然/沉稳": "officielle / naturelle / posée",
  "潮汐 · 官方男声": "Tide · voix masculine officielle",
  "官方/低沉/叙事": "officielle / grave / narrative",
  "自定义模型": "Modèle personnalisé",
  "填自己的 URL / Key / 模型名": "Renseignez votre URL / clé / nom de modèle",
  "确认": "Confirmer",
  "关闭": "Fermer",
  "取消": "Annuler",
  "确定": "OK",
  "前端 UI 与审美": "UI front-end et esthétique",
  "界面设计、交互细节、视觉打磨和前端实现": "Design d'interface, détails d'interaction, finition visuelle et implémentation front-end",
 "需求拆解、方案取舍、写清验收标准": "Décomposition des exigences, arbitrage des options et rédaction de critères d'acceptation clairs",
 "发行包审计": "Audit du paquet de publication",
 "发行包安全/权限/门禁/隐私独立审计，不给实现方背书": "Audit indépendant de la sécurité, des permissions, des contrôles et de la confidentialité du paquet de publication ; ne cautionne pas l'implémenteur",
  "后端与复杂编码": "Back-end et codage complexe",
  "服务端、数据链路、疑难排错和复杂仓库修改": "Côté serveur, chaînes de données, débogage difficile et modifications complexes de dépôts",
  "需求分析与拆解": "Analyse et découpage des besoins",
  "临时把本会话切到 Kimi max 拆需求，拆完切回；日常需求分析用子代理跑": "Basculez temporairement cette session sur Kimi max pour découper les besoins, puis revenez en arrière ; pour l'analyse courante, utilisez un sous-agent",
  "中文长文与翻译": "Textes longs en chinois et traduction",
  "中文长文、翻译和文档改写；不做需求或生活常识终审": "Textes longs en chinois, traduction et réécriture de documents ; pas de revue finale des besoins ni de bon sens courant",
  "Go · Qwen 默认档": "Go · niveau par défaut de Qwen",
  "测试与第二遍查错": "Tests et seconde passe de vérification",
  "测试用例、静态查错和代码复检；不派读图任务": "Cas de test, vérification statique et relecture du code ; pas de tâches de lecture d'images",
  "日常工作": "Travail quotidien",
  "日常问答、常规脚本、文档和一般工具任务": "Questions-réponses courantes, scripts habituels, documentation et tâches d'outils générales",
  "轻量与重复任务": "Tâches légères et répétitives",
  "取数、转格式、摘要、分类和批量重复任务": "Extraction de données, conversion de formats, résumés, classification et tâches répétitives en lot",
  "尚未读取": "Pas encore lu",
  "模型服务还在启动，稍后点“刷新状态”重试": "Le service de modèles démarre encore ; touchez « Actualiser l'état » dans un instant pour réessayer",
  "诊断失败 ": "Échec du diagnostic ",
  "读不到模型服务：sessions=": "Impossible de lire le service de modèles : sessions=",
  "，模型目录=": ", catalogue de modèles=",
  "当前会话": "Session actuelle",
  "有多个会话在主视图，请先打开一个会话。": "Plusieurs sessions sont ouvertes dans la vue principale ; ouvrez-en une d'abord.",
  "目标会话已离开主视图，请重新打开后再切换。": "La session cible a quitté la vue principale ; rouvrez-la puis changez à nouveau.",
  "DeepSeek 官方已暂停使用。": "DeepSeek officiel est actuellement suspendu.",
  "目标模型不在当前目录中，请刷新后再试。": "Le modèle cible n'est pas dans le catalogue actuel ; actualisez puis réessayez.",
  "该模型未提供此思考档位，请重新选择。": "Ce modèle ne propose pas ce niveau de raisonnement ; faites un autre choix.",
  "当前已使用此配置。": "Cette configuration est déjà active.",
  "模型切换未成功": "Le changement de modèle a échoué",
  "已切换为 ": "Basculé vers ",
  "，后续请求使用新配置。": " ; les requêtes suivantes utilisent la nouvelle configuration.",
  "模型分工": "Rôles des modèles",
  "按任务手动选模型。当前页面只操作正在打开的会话，切换时也会更新引擎默认模型。": "Choisissez un modèle selon la tâche. Cette page n'agit que sur la session ouverte ; le changement met aussi à jour le modèle par défaut du moteur.",
  "当前使用": "Utilisé actuellement",
  " · 思考深度 ": " · profondeur de raisonnement ",
  "模型默认": "défaut du modèle",
  "先打开一个会话，再进入模型分工": "Ouvrez d'abord une session, puis ouvrez Rôles des modèles",
  "修改角色：": "Modifier le rôle : ",
  "厂商 (provider)": "Fournisseur (provider)",
  "模型 id": "ID du modèle",
  " · 档位 ": " · niveau ",
  "思考深度": "Profondeur de raisonnement",
  "保存": "Enregistrer",
  "恢复默认": "Rétablir le défaut",
  "按任务选择": "Choisir selon la tâche",
  "已暂停": "Suspendu",
  "使用中": "Utilisé",
  "暂不使用": "Non utilisé",
  "目录中不可用": "Indisponible dans le catalogue",
  "已选定": "Sélectionné",
  "选择此角色": "Utiliser ce rôle",
  "更换模型": "Changer de modèle",
  "本次配置": "Cette configuration",
  "目标模型": "Modèle cible",
  "保持当前档位 / 模型默认": "Conserver le niveau actuel / défaut du modèle",
  "此模型未声明思考档位，使用模型默认值。": "Ce modèle ne déclare aucun niveau de raisonnement ; la valeur par défaut du modèle s'applique.",
  "正在切换…": "Changement…",
  "应用配置": "Appliquer la configuration",
  "回到上一次配置": "Revenir à la configuration précédente",
  "保持当前模型": "Conserver le modèle actuel",
  "参考倍率来自既有角色配置，可能变化，也不是每条消息的实际价格。模型目录可用不代表账户有余额；此页不发起付费试聊。": "Les multiplicateurs de référence proviennent de la configuration des rôles existants ; ils peuvent changer et ne correspondent pas au prix réel de chaque message. La disponibilité d'un modèle dans le catalogue ne signifie pas que le compte a du solde ; cette page ne lance pas d'essai payant.",
  "日常与重复任务中的 DeepSeek 走 dp 中继，不使用 DeepSeek 官方余额。切换模型会把当前对话上下文交给对应服务。": "Pour les tâches courantes et répétitives, DeepSeek passe par le relais dp et n'utilise pas le solde officiel DeepSeek. Changer de modèle transmet le contexte de la conversation en cours au service correspondant.",
  "应用模型配置": "Appliquer la configuration du modèle",
  "，思考深度 ": ", profondeur de raisonnement ",
  "周日": "dim.",
  "周一": "lun.",
  "周二": "mar.",
  "周三": "mer.",
  "周四": "jeu.",
  "周五": "ven.",
  "周六": "sam.",
  "年": "an",
  "月": "mois",
  "日 ": "jour ",
  "（今天）": " (aujourd'hui)",
  "（昨天）": " (hier)",
  "读取失败（HTTP ": "Échec de la lecture (HTTP ",
  "消费": "Dépenses",
  "自动记账": "Comptabilité automatique",
  "全部账目": "Toutes les écritures",
  "正在读取全部账目…": "Chargement de toutes les écritures…",
  "暂时无法读取账目，请重试。": "Impossible de lire les écritures pour le moment ; réessayez.",
  "自动记账 + 手工补录的全部流水，按天倒序。共 ": "Toutes les opérations de la comptabilité automatique et des ajouts manuels, du jour le plus récent au plus ancien. Total ",
  " 笔：支出 ¥": " écritures : dépenses ¥",
  "，收入 ¥": ", revenus ¥",
  "读取失败：": "Échec de la lecture : ",
  "这里还没有账目。": "Aucune écriture ici pour le moment.",
  "已加载合计 · 支出 ": "Total chargé · dépenses ",
  " 收入 ": " revenus ",
  "加载中…": "Chargement…",
  "重试读取": "Réessayer la lecture",
  "加载更多（还有 ": "Charger plus (encore ",
  " 笔）": " écritures)",
  "你好！我是 DeepSeek 智能语音分身，随时为您服务。": "Bonjour ! Je suis l'assistant vocal intelligent DeepSeek, à votre service à tout moment.",
  "这一页通过手机壳的桥（dshshell）执行解压 / 起引擎 / 授权等动作；桌面浏览器里没有这条通道。": "Cette page passe par le pont du shell Android (dshshell) pour extraire, démarrer le moteur, accorder des autorisations, etc. ; un navigateur sur ordinateur n'a pas ce canal.",
  "进入模型分工": "Ouvrir Rôles des modèles",
  "授予权限": "Accorder l'autorisation",
  "root / Shizuku 二选一即可（root 优先）。root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；设备没 root 时这一项显示": "root ou Shizuku suffit (root de préférence). root ne peut être accordé à cette application que par vous, dans un gestionnaire root (Magisk / KernelSU) ; sur un appareil sans root, cet élément affiche",
  "管理": "Gérer",
  "去授权": "Autoriser",
  "AI 工作区（可选）": "Espace de travail IA (facultatif)",
  "未设置（AI 文件操作在内部目录）": "Non défini (les opérations de fichiers de l'IA restent dans le répertoire interne)",
  "选择": "Choisir",
  "更改": "Modifier",
  "插件": "Plugins",
  "关掉的插件不加载：工具不进 AI 的工具表，也少占上下文。改动在重启引擎后生效。": "Les plugins désactivés ne se chargent pas : leurs outils ne figurent pas dans la table d'outils de l'IA et consomment moins de contexte. Les modifications prennent effet après le redémarrage du moteur.",
  "重启引擎": "Redémarrer le moteur",
  "插件的加载与关闭要重启引擎才生效。": "Le chargement et la désactivation des plugins ne prennent effet qu'après un redémarrage du moteur.",
  "正在重启引擎…": "Redémarrage du moteur…",
  "重启引擎生效": "Redémarrer le moteur pour appliquer",
  "自建环境": "Environnement de compilation",
  "正在安装，请保持网络与前台。": "Installation en cours ; gardez la connexion et l'application au premier plan.",
  "取消安装": "Annuler l'installation",
  "重新安装自建环境": "Réinstaller l'environnement de compilation",
  "下载并安装自建环境": "Télécharger et installer l'environnement de compilation",
  "重新安装 / 修复自建环境？": "Réinstaller / réparer l'environnement de compilation ?",
  "开始下载并安装自建环境？": "Commencer le téléchargement et l'installation de l'environnement de compilation ?",
  "（约 193MB，保持前台与网络）": " (environ 193 Mo ; gardez l'application au premier plan avec la connexion)",
  "已开始下载安装…": "Téléchargement lancé…",
  "用 ": "Utiliser ",
  " 重新安装 / 修复": " pour réinstaller / réparer",
  "从 ": "Télécharger depuis ",
  " 下载安装": " et installer",
  "正在查询…": "Vérification…",
  "重新查询两个仓库": "Revérifier les deux dépôts",
  "查询两个仓库": "Vérifier les deux dépôts",
  "（由 App 指定）": " (défini par l'App)",
  "当前：": "Actuel : ",
  "从应用私有目录加载 · 切换会重启一次引擎": "Chargé depuis le répertoire privé de l'application · le changement redémarre le moteur une fois",
  "从 APK 的 payload/dshroot 加载 · 永远兜底": "Chargé depuis payload/dshroot de l'APK · toujours le repli",
  "（使用中）": " (en cours d'utilisation)",
  "切换到 ": "Basculer vers ",
  "切换中，引擎会重启…": "Changement en cours, le moteur va redémarrer…",
  "切换": "Basculer",
  "已删除": "Supprimé",
  "删除": "Supprimer",
  "已安装": "Installé",
  "先校验 sha256，再解压到应用私有目录（约十几秒到一分钟），不会重启引擎。": "Vérification du sha256, puis extraction dans le répertoire privé de l'application (de quelques dizaines de secondes à une minute), sans redémarrer le moteur.",
  "安装中…": "Installation…",
  "安装": "Installer",
  "可安装": "Installable",
  "目录：": "Répertoire : ",
  "已回退，下次启动引擎生效": "Repli effectué ; actif au prochain démarrage du moteur",
  "语音交互与 TTS 调音台": "Interaction vocale et réglage TTS",
  "全能语音中枢：支持端侧低功耗语音唤醒、多模型超自然 TTS 音色调优、一句话连贯问答与小鲸鱼悬浮球对讲。": "Centre vocal tout-en-un : activation vocale basse consommation sur l'appareil, réglage naturel des voix TTS multi-modèles, questions-réponses d'une traite et intercom via la boule flottante 小鲸鱼.",
  "⚡ 语音唤醒与识别 (Wake-up & STT)": "⚡ Activation vocale et reconnaissance (Wake-up & STT)",
  "语音热词唤醒": "Activation par mot-clé vocal",
  "🟢 待命监听中 · 喊出唤醒词自动开麦（支持一句话直达）": "🟢 En écoute · dites le mot d'activation pour ouvrir le micro (mode une phrase disponible)",
  "已关闭（更省电，仍可通过长按悬浮球或耳机按键随时唤醒）": "Désactivé (plus économe ; vous pouvez toujours l'activer en maintenant la boule flottante ou avec un bouton du casque)",
  "自定义唤醒词": "Mot d'activation personnalisé",
  "当前唤醒词：": "Mot d'activation actuel : ",
  "（支持同音字与拼音智能容错）": " (tolérance aux homophones et au pinyin)",
  "请输入自定义唤醒词（支持多个，逗号隔开）：": "Saisissez un mot d'activation personnalisé (plusieurs possibles, séparés par des virgules) :",
  "修改": "Modifier",
  "唤醒交互模式": "Mode d'interaction après activation",
  "双步交互：喊唤醒词 ➔ 叮~ 冒泡提示 ➔ 等待您说指令": "Deux étapes : dites le mot d'activation ➔ ding ➔ attendez votre instruction",
  "一句话直达：一口气说「小鲸鱼 帮我查天气」连贯执行（推荐）": "Une phrase : dites « 小鲸鱼, quel temps fait-il » d'un trait (recommandé)",
  "一句话直达": "Une phrase",
  "双步等待": "Deux étapes",
  "🔊 TTS 语音模型与音色调音台": "🔊 Modèles TTS et réglage des voix",
  "自动朗读": "Lecture automatique",
  "开启后助手每条回复自动朗读；关掉就完全安静": "Lit à voix haute chaque réponse de l'assistant ; désactivé, silence total",
  "开启": "Activer",
  "TTS 播报引擎": "Moteur TTS",
  "官方接口或你自己的模型，两条都真能出声": "L'interface officielle ou votre propre modèle ; les deux produisent réellement du son",
  "DeepSeek 官方": "DeepSeek officiel",
  "官方音色（点击切换）": "Voix officielles (touchez pour changer)",
  "已切换音色：": "Voix changée : ",
  "播报语速": "Vitesse de lecture",
  "当前倍速：": "Vitesse actuelle : ",
  "x（标准为 1.0x）": "x (la norme est 1,0x)",
  "0.8x 舒缓": "0,8x lent",
  "1.0x 标准": "1,0x standard",
  "1.25x 快速": "1,25x rapide",
  "1.5x 极速": "1,5x très rapide",
  "⚙️ 云端 TTS / 中转站 API 配置": "⚙️ Configuration de l'API TTS cloud / relais",
  "支持 OpenAI、CosyVoice、豆包TTS、FishSpeech 等兼容接口": "Compatible avec les interfaces OpenAI, CosyVoice, Doubao TTS, FishSpeech, etc.",
  "API 地址，如 https://api.openai.com/v1/audio/speech": "URL de l'API, p. ex. https://api.openai.com/v1/audio/speech",
  "API Key (sk-...)，留空默认使用系统环境变量": "Clé API (sk-...), laissez vide pour utiliser la variable d'environnement système",
  "模型名称，如 tts-1 / cosyvoice-v1 / doubao-tts": "Nom du modèle, p. ex. tts-1 / cosyvoice-v1 / doubao-tts",
  "音色名（可选，照你的模型文档填，如 alloy / zh_female_1）": "Nom de la voix (facultatif, selon la documentation de votre modèle, p. ex. alloy / zh_female_1)",
  "拉到 ": "Récupéré ",
  " 个音色": " voix",
  "没拉到音色，手填就行": "Aucune voix récupérée ; saisissez-la à la main",
  "🔄 拉取音色列表": "🔄 Charger la liste des voix",
  "已选音色：": "Voix sélectionnée : ",
  "🎧 实时试听与对讲调音 (Live Audition)": "🎧 Écoute en direct et réglage vocal",
  "🎵 试听文案与声音测试": "🎵 Texte d'essai et test sonore",
  "输入试听文案...": "Saisissez le texte d'essai...",
  "正在生成并播报语音…": "Génération et lecture de l'audio…",
  "正在播报…": "Lecture en cours…",
  "🎵 试听当前音色": "🎵 Écouter la voix actuelle",
  "已播放提示音": "Signal sonore joué",
  "🔔 提示音": "🔔 Signal sonore",
  "已开麦收音": "Micro ouvert",
  "🎤 实时开麦": "🎤 Micro en direct",
  "💡 提示：按蓝牙耳机播放/暂停键，或长按桌宠小鲸鱼悬浮球，也可一键唤醒语音对讲。": "💡 Astuce : appuyez sur lecture/pause de votre casque Bluetooth, ou maintenez la boule flottante de la mascotte 小鲸鱼, pour activer l'intercom vocal.",
  "智能生活助理": "Assistant intelligent du quotidien",
  "全自动无感感知：短信/通知验证码自动提取写入剪贴板、微信/支付宝/银行动账自动记账、快递取件码聚合与定时任务调度。": "Détection entièrement automatique : extraction des codes de vérification des SMS et notifications vers le presse-papiers, comptabilisation automatique des mouvements WeChat / Alipay / bancaires, regroupement des codes de retrait de colis et planification de tâches.",
  "生活助理守护进程：运行中": "Démon de l'assistant du quotidien : en cours d'exécution",
  "生活助理守护进程：未运行": "Démon de l'assistant du quotidien : arrêté",
  "正在实时监听系统通知流，自动提取验证码、记账与包裹": "Écoute en temps réel le flux de notifications système : codes, comptabilité et colis détectés automatiquement",
  "启动后可在后台自动感知通知并写入剪贴板与记账数据库": "Une fois démarré, détecte les notifications en arrière-plan et les écrit dans le presse-papiers et la base de comptabilité",
  "正在重启守护进程…": "Redémarrage du démon…",
  "重启": "Redémarrer",
  "已停止守护进程": "Démon arrêté",
  "停止": "Arrêter",
  "正在启动守护进程…": "Démarrage du démon…",
  "启动守护": "Démarrer le démon",
  "🌟 情境模式与每日简报": "🌟 Modes contextuels et briefings quotidiens",
  "正在生成晨间生活早报…": "Génération du briefing matinal…",
  "早报已生成并推送系统通知": "Briefing matinal généré et envoyé en notification système",
  "☀️ 晨间早报": "☀️ Briefing du matin",
  "正在生成晚间收支复盘…": "Génération du bilan du soir…",
  "复盘已生成并推送系统通知": "Bilan généré et envoyé en notification système",
  "🌙 晚间复盘": "🌙 Bilan du soir",
  "早晨汇总包裹与记账预算，夜间复盘今日开销流水与未取提醒": "Le matin, résumé des colis et du budget ; le soir, bilan des dépenses du jour et rappels des colis non retirés",
  "📦 待取快递包裹 (": "📦 Colis à retirer (",
  "件)": " colis)",
  "正在扫描历史通知…": "Analyse des notifications passées…",
  "扫描通知": "Analyser les notifications",
  "🎉 暂无待取包裹，所有快递都已取完！": "🎉 Aucun colis en attente, tout est retiré !",
  "快递": "Colis",
  "快递驿站/柜": "Point relais / casier",
  "已标记取件完成": "Marqué comme retiré",
  "已取": "Retiré",
  "💰 今日记账与消费流水": "💰 Comptabilité et dépenses du jour",
  "支出: ": "Dépenses : ",
  "  收入: ": "  Revenus : ",
  "账户余额：": "Solde des comptes : ",
  "账户": "Compte",
  "本月净收入 ": "Revenus nets du mois ",
  "本月净支出 ": "Dépenses nettes du mois ",
  " · 支出 ¥": " · dépenses ¥",
  " / 收入 ¥": " / revenus ¥",
  "今日暂无新记账记录。收到微信/支付宝/银行支付通知时将自动记账。": "Aucune nouvelle écriture aujourd'hui. La comptabilisation se fait automatiquement à la réception des notifications de paiement WeChat / Alipay / banque.",
  "今日还有 ": "Aujourd'hui, encore ",
  " 笔未显示（进「全部账目」看）": " écritures masquées (ouvrez « Toutes les écritures »)",
  "全部账目（共 ": "Toutes les écritures (",
  " 笔）›": " écritures) ›",
  "📱 最近验证码": "📱 Codes récents",
  "收到自动复制进剪贴板": "Copiés automatiquement dans le presse-papiers à la réception",
  "暂无最近验证码记录。": "Aucun code récent.",
  "短信验证码": "Code SMS",
  "验证码已复制": "Code copié",
  "复制": "Copier",
  "⏰ 定时任务 (": "⏰ Tâches planifiées (",
  "项)": " tâches)",
  "生活助理任务读取失败: ": "Échec de la lecture des tâches de l'assistant du quotidien : ",
  "暂无等待触发的任务。": "Aucune tâche en attente de déclenchement.",
  "App 闹钟": "Alarme de l'App",
  "生活助理": "Assistant du quotidien",
  "每天": "Tous les jours",
  "每 ": "Toutes les ",
  " 分钟": " minutes",
  "一次性": "Une seule fois",
  "等待触发": "En attente",
  " · 下次: ": " · prochaine : ",
  "正在执行生活助理任务…": "Exécution de la tâche de l'assistant du quotidien…",
  "立即执行": "Exécuter maintenant",
  "取消请求已提交": "Demande d'annulation envoyée",
  "删除定时任务": "Supprimer la tâche planifiée",
  "确定删除 App 闹钟任务「": "Supprimer la tâche d'alarme de l'App « ",
  "」？会从任务列表里移除。注意：已经注册进系统的闹钟在老版本 App 上撤不掉，可能仍触发最后一次。": " » ? Elle est retirée de la liste. Remarque : une alarme déjà enregistrée auprès du système ne peut pas être révoquée par les anciennes versions de l'App et peut encore se déclencher une dernière fois.",
  "确定永久删除生活助理任务「": "Supprimer définitivement la tâche de l'assistant du quotidien « ",
  "」？删除后不会再触发，也无法从界面恢复。": " » ? Elle ne se déclenchera plus et ne peut pas être restaurée depuis l'interface.",
  "已删除任务: ": "Tâche supprimée : ",
  "最近执行记录 (": "Exécutions récentes (",
  "暂无 App 闹钟执行记录。": "Aucune exécution d'alarme de l'App pour le moment.",
  "取消 = 暂停（阻止后续触发，已开始的会继续）；删除 = 从列表永久移除。App 闹钟任务的登记行会被清掉，但老版本 App 里已注册进系统的闹钟撤不掉，可能仍触发最后一次。": "Annuler = mettre en pause (bloque les déclenchements suivants ; ceux déjà lancés continuent) ; Supprimer = retirer définitivement de la liste. La ligne d'enregistrement de la tâche d'alarme de l'App est effacée, mais une alarme déjà enregistrée auprès du système par les anciennes versions de l'App ne peut pas être révoquée et peut encore se déclencher une dernière fois.",
  "系统权限": "Autorisations système",
 "本地知识库": "Base de connaissances locale",
 "局域网协同": "Collaboration en réseau local",
 "本地知识库与全域检索": "Base de connaissances locale et recherche globale",
  "零 Token 开销端侧语义检索：全域扫描手机 Download / Documents 目录文档，支持随时快速剪藏笔记并实时构建倒排索引。": "Recherche sémantique locale sans coût en tokens : analyse les documents des dossiers Download / Documents du téléphone, avec captures rapides de notes et construction d'un index inversé en temps réel.",
  "🔍 本地全域秒级检索": "🔍 Recherche locale instantanée",
  "输入问题、代码关键词或文档标题...": "Saisissez une question, un mot-clé de code ou un titre de document...",
  "检索中…": "Recherche…",
  "搜索": "Rechercher",
  "未找到相关匹配段落。": "Aucun passage correspondant trouvé.",
  "📝 随手剪藏 (Quick Clip)": "📝 Capture rapide (Quick Clip)",
  "笔记/剪藏标题 (如: 关键配置备份)": "Titre de la note / capture (p. ex. sauvegarde de la configuration clé)",
  "粘贴网页摘录、代码片段或备忘事项...": "Collez un extrait de page web, un bout de code ou une note...",
  "剪藏成功并已自动建立索引！": "Capture enregistrée et indexée automatiquement !",
  "剪藏失败: ": "Échec de la capture : ",
  "保存并索引": "Enregistrer et indexer",
  "📚 已建索引库 (": "📚 Index créés (",
  " 个)": " bibliothèques)",
  "暂无已构建知识库。": "Aucune base de connaissances construite pour le moment.",
  "文件: ": "Fichiers : ",
  " 个 · 切片: ": " · segments : ",
  "局域网协同与隔空投送": "Collaboration en réseau local et transfert sans fil",
  "局域网访问": "Accès au réseau local",
  "已开启 · 引擎绑 ": "Activé · moteur lié à ",
  " · 同网段浏览器可直连": " · les navigateurs du même sous-réseau peuvent s'y connecter",
  "已关闭 · 只有手机自己能打开。开启会重启引擎（几秒）": "Désactivé · seul le téléphone peut y accéder. L'activation redémarre le moteur (quelques secondes)",
  "已开启，引擎重启中…": "Activé, le moteur redémarre…",
  "已关闭局域网访问": "Accès au réseau local désactivé",
  "操作失败": "Opération échouée",
  " · 带登录令牌，点开即用": " · jeton de connexion inclus, prêt à l'emploi",
  " · 无令牌，需手动带 token": " · sans jeton, à ajouter manuellement",
  "令牌走明文 HTTP（同网段可嗅探），只在可信 Wi-Fi 下开启；不用时记得关掉。": "Le jeton circule en HTTP clair (interceptable sur le même sous-réseau) ; activez uniquement sur un Wi-Fi de confiance et désactivez quand vous n'en avez plus besoin.",
  "🌐 局域网访问地址": "🌐 Adresse d'accès au réseau local",
  "未连接局域网 Wi-Fi。请连接同一 Wi-Fi 后刷新。": "Non connecté à un Wi-Fi local. Connectez-vous au même Wi-Fi puis actualisez.",
  " · 电脑浏览器直接打开": " · à ouvrir directement dans un navigateur sur ordinateur",
  "📋 跨设备双向剪贴板": "📋 Presse-papiers bidirectionnel entre appareils",
  "输入文本推送至手机剪贴板...": "Saisissez du texte à envoyer vers le presse-papiers du téléphone...",
  "当前手机剪贴板: ": "Presse-papiers actuel du téléphone : ",
  "空": "vide",
  "已同步推送到手机剪贴板": "Envoyé dans le presse-papiers du téléphone",
  "推送到手机": "Envoyer vers le téléphone",
  "📦 隔空投送文件箱 (": "📦 Boîte de transfert (",
  "暂无投送文件。电脑端可通过 /lan-mesh 接口快速投送文件至手机。": "Aucun fichier transféré. Depuis un ordinateur, envoyez rapidement des fichiers vers le téléphone via l'interface /lan-mesh.",
  "日志": "Journaux",
  "「查看」直接看末尾 200 行；「分享」调用系统分享（QQ / 微信 / 邮件…都能选），正文里带完整日志路径与末尾 400 行。日志会随使用不断追加，太长不好读时可「清空日志」。": "« Voir » affiche directement les 200 dernières lignes ; « Partager » ouvre le partage système (QQ / WeChat / e-mail… au choix), avec le chemin complet du journal et les 400 dernières lignes dans le texte. Le journal s'allonge à l'usage ; s'il devient trop long, utilisez « Vider le journal ».",
  "查看日志": "Voir le journal",
  "分享": "Partager",
  "清空日志": "Vider le journal",
  "\\n\\n清空不影响正在运行的引擎，之后的新日志会继续正常写入。": "\\n\\nVider n'affecte pas le moteur en cours d'exécution ; les nouveaux journaux continuent d'être écrits normalement.",
  "日志已清空": "Journal vidé",
  "运行环境": "Environnement d'exécution",
  "重新解压": "Réextraire",
  "会覆盖内部运行环境与内核树（会话 / 凭证 / 设置都在 dshhome，不受影响）。继续？": "Cela écrase l'environnement d'exécution interne et l'arborescence du noyau (les sessions, identifiants et réglages sont dans dshhome et ne sont pas affectés). Continuer ?",
  "正在重新解压…": "Réextraction…",
  "解压中…": "Extraction…",
  "解压文件": "Extraire les fichiers",
  "当前会话会被中断一会儿，界面会自己连回来。": "La session en cours sera interrompue un moment ; l'interface se reconnectera d'elle-même.",
  "停止引擎": "Arrêter le moteur",
  "停止后这个设置页也会跟着断开，需要重新启动引擎。": "Une fois arrêté, cette page de réglages se déconnecte aussi ; il faudra redémarrer le moteur.",
  "正在停止引擎…": "Arrêt du moteur…",
  "启动中…": "Démarrage…",
  "启动引擎": "Démarrer le moteur",
  "运行中": "En cours",
  "端口": "Port",
  "引擎与维护": "Moteur et maintenance",
  "引擎状态每 2 秒自动刷新。端口、重新检测和内核版本在「安卓壳设置」里。": "L'état du moteur s'actualise toutes les 2 secondes. Le port, la revérification et la version du noyau sont dans « Réglages du shell Android ».",
  "通知历史": "Historique des notifications",
  "查看最近 100 条 AI 通知的完整内容": "Voir le contenu complet des 100 dernières notifications de l'IA",
  "查看": "Voir",
  "暂无通知": "Aucune notification",
  "读取通知历史失败：": "Échec de la lecture de l'historique des notifications : ",
  "（无标题）": "(sans titre)",
  "救援": "Sauvetage",
  "安全模式：已开启": "Mode sans échec : activé",
  "安全模式": "Mode sans échec",
  "退出安全模式": "Quitter le mode sans échec",
  "安全模式启动": "Démarrer en mode sans échec",
  "会把旁置的用户层还回去，并重启引擎。": "Remet en place la couche utilisateur mise de côté et redémarre le moteur.",
  "会旁置 profile 的用户层，用出厂配置启动引擎（会话 / 凭证 / 设置都还在）。": "Met de côté la couche utilisateur de profile et démarre le moteur avec la configuration d'usine (sessions / identifiants / réglages conservés).",
  "正在退出安全模式…": "Sortie du mode sans échec…",
  "正在进入安全模式…": "Entrée en mode sans échec…",
  "导出全部数据": "Exporter toutes les données",
  "把 dshhome（会话/凭证/设置）打包至 DSH_Backups": "Archive dshhome (sessions/identifiants/réglages) dans DSH_Backups",
  "导出": "Exporter",
  "从备份导入还原": "Restaurer depuis une sauvegarde",
  "选择之前导出的 zip 压缩包，还原 dshhome": "Choisissez une archive zip exportée précédemment pour restaurer dshhome",
  "选择文件": "Choisir un fichier",
  "从时光机快照还原": "Restaurer depuis un instantané Time Machine",
  "选择时光机生成的 .dshbackup，还原全站资产（记忆 / 会话 / 配置）": "Choisissez un .dshbackup généré par Time Machine pour restaurer tous les actifs (mémoire / sessions / configuration)",
  "备份与恢复": "Sauvegarde et restauration",
  "导出 / 导入 dshhome，或从时光机快照还原全站资产": "Exporter / importer dshhome, ou restaurer tous les actifs depuis un instantané Time Machine",
  "导出的是 dshhome（会话 / 凭证 / 设置）。导入与快照还原会覆盖同名内容，动手前先导一份现在的。": "L'export contient dshhome (sessions / identifiants / réglages). L'import et la restauration d'instantané écrasent les contenus de même nom ; exportez d'abord une copie de l'état actuel.",
  "会用压缩包里的 dshhome 覆盖现在这份（会话 / 凭证 / 设置）。继续？": "Cela remplace le dshhome actuel (sessions / identifiants / réglages) par celui de l'archive. Continuer ?",
  "会覆盖记忆库、会话与配置。继续？": "Cela écrase la base de mémoire, les sessions et la configuration. Continuer ?",
  "正在还原…": "Restauration…",
  "运行": "Exécution",
  "恢复": "Récupération",
  "内核与环境": "Noyau et environnement",
  "关于": "À propos",
  "知识库": "Base de connaissances",
  "权限": "Autorisations",
  "语音": "Voix",
  "局域网": "Réseau local",
  "生活": "Quotidien",
  "账本": "Registre",
  "设置": "Réglages",
  "查看当前模型 · 按任务切换 · 调整思考深度": "Voir le modèle actuel · changer selon la tâche · ajuster la profondeur de raisonnement",
  "进入": "Ouvrir",
  "验证码 · 待取快递 · 自动记账 · 定时任务": "Codes · colis à retirer · comptabilité auto · tâches planifiées",
  "守护中": "En service",
  "未启动": "Non démarré",
  "秒级全文搜索 · 随手剪藏 · 0 Token 端侧 RAG": "Recherche plein texte instantanée · capture rapide · RAG local zéro token",
  " 个库": " bibliothèques",
  "已就绪": "Prêt",
  "跨设备剪贴板双向同步 · 电脑文件秒传投送": "Synchronisation bidirectionnelle du presse-papiers entre appareils · transfert instantané de fichiers depuis l'ordinateur",
  " 个IP": " adresses IP",
  "语音唤醒 · 多模型 TTS 音色 · 实时对讲调音": "Activation vocale · voix TTS multi-modèles · réglage de l'intercom en direct",
  "已开启": "Activé",
  "已配置": "Configuré",
  "存储 · 通知 · 悬浮窗 · 电池 · root · Shizuku · 无障碍": "Stockage · notifications · fenêtre flottante · batterie · root · Shizuku · accessibilité",
  "关掉用不到的，省上下文": "Désactivez ce qui ne vous sert pas pour économiser du contexte",
  "在手机上自己编译 / 打包 / 签名（可选，约 193MB）": "Compiler / packager / signer vous-même sur le téléphone (facultatif, environ 193 Mo)",
  "时光机全站备份": "Sauvegarde complète Time Machine",
  "一键打包记忆库、历史会话与配置": "Archive la base de mémoire, l'historique des sessions et la configuration en un seul geste",
  "立即备份": "Sauvegarder maintenant",
  "界面主题": "Thème de l'interface",
  "跟随系统": "Suivre le système",
  "浅色": "Clair",
  "深色": "Sombre",
  "检查更新": "Vérifier les mises à jour",
  "安卓壳设置": "Réglages du shell Android",
  "引擎端口 · 版本与内核信息": "Port du moteur · version et informations du noyau",
  "当前版本 ": "Version actuelle ",
  "检查": "Vérifier",
  "QQ 交流群": "Groupe QQ",
  "群号 1050918023 · 装不上、想问两句都可以来": "Groupe 1050918023 · venez si l'installation bloque ou pour poser vos questions",
  "正在打开 QQ 群…": "Ouverture du groupe QQ…",
  "群号 1050918023，复制到 QQ 里搜索即可": "Groupe 1050918023 ; copiez-le et recherchez-le dans QQ",
  "加入": "Rejoindre",
  "开源主页与 Star 支持": "Dépôt open source et soutien par des stars",
  "欢迎前往 GitHub 给作者点一颗 ⭐ 支持！": "N'hésitez pas à aller sur GitHub pour mettre une ⭐ à l'auteur !",
  "正在打开 GitHub 开源主页…": "Ouverture de la page GitHub du projet…",
  "去 Star ⭐": "Mettre une ⭐",
  "覆盖安装后需要重新解压；平时只用到「启动引擎」。": "Après une installation par-dessus, il faut réextraire ; au quotidien, seul « Démarrer le moteur » sert.",
  "需要在更新后的安卓 App 内使用": "Nécessite l'application Android mise à jour",
  "无效附件大小": "Taille de pièce jointe invalide",
  "分享附件总量超过 32MB": "Le total des pièces jointes partagées dépasse 32 Mo",
  "附件分块不完整": "Segments de pièce jointe incomplets",
  "附件长度不匹配": "Longueur de pièce jointe incohérente",
  "草稿暂时不可编辑，请稍后重试": "Le brouillon ne peut pas être modifié pour le moment ; réessayez plus tard",
  "草稿已改变，请重新选择加入草稿": "Le brouillon a changé ; choisissez à nouveau « Ajouter au brouillon »",
  "听写已加入草稿": "La dictée a été ajoutée au brouillon",
  "草稿已改变，转写已保留，可手动加入": "Le brouillon a changé ; la transcription est conservée et peut être ajoutée manuellement",
  "未识别到内容": "Aucun contenu reconnu",
  "听写已取消": "Dictée annulée",
  "自动挂载失败：": "Échec du montage automatique : ",
  "，可点「加入草稿」": " ; vous pouvez toucher « Ajouter au brouillon »",
  "App 没响应，等两秒再点一次。": "L'App ne répond pas ; attendez deux secondes et touchez à nouveau.",
  "root / Shizuku 二选一即可（root 优先）。root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；设备没 root 时这一项显示「本机无 root」。": "root ou Shizuku suffit (root de préférence). root ne peut être accordé à cette application que par vous, dans un gestionnaire root (Magisk / KernelSU) ; sur un appareil sans root, cet élément affiche « Pas de root sur cet appareil ».",
  "内核就是引擎跑的那棵 node 包（bin.js + node_modules），随 APK 一起出厂，不经任何替换。": "Le noyau est le paquet node que fait tourner le moteur (bin.js + node_modules) ; il est fourni avec l'APK et n'est jamais remplacé.",
  "介绍": "Présentation",
  "开源说明": "Licences open source",
  "问题自查": "Dépannage",
  "插件开关": "Activation des plugins",
  "关掉的插件不加载，改完重启引擎生效": "Les plugins désactivés ne se chargent pas ; redémarrez le moteur après modification",
  "这个 App 是什么、里面有什么、占多少空间": "Ce qu'est cette App, ce qu'elle contient et l'espace qu'elle occupe",
  "MIT 为主，虚拟屏那部分来自 Operit": "Surtout MIT ; la partie écran virtuel vient d'Operit",
  "起不来、装不上、权限没反应，先看这里": "Ne démarre pas, ne s'installe pas, autorisations sans effet : regardez ici d'abord",
  "正在用浏览器打开…": "Ouverture dans le navigateur…",
  "把电脑上的 DeepSeek Harness 整个搬进安卓：引擎、会话、插件、技能、记忆都在本机跑，不依赖电脑，也不是网页套壳。": "Le DeepSeek Harness de bureau, transporté tel quel sur Android : moteur, sessions, plugins, compétences et mémoire tournent tous sur le téléphone, sans ordinateur et sans simple habillage de site web.",
  "里面有什么": "Ce qu'elle contient",
  "和电脑版 DSH 的关系": "Rapport avec DSH sur ordinateur",
  "内核是同一套 @deepseek-ai/dsh，能力对齐；差别在壳 —— 手机上多了无障碍、通知、NFC、悬浮球、虚拟屏这些「系统级手脚」，也多了对应的权限要你给。": "Le noyau est le même @deepseek-ai/dsh, avec les mêmes capacités ; la différence est dans le shell : le téléphone ajoute l'accessibilité, les notifications, le NFC, la boule flottante et l'écran virtuel — ces « greffons système » — ainsi que les autorisations correspondantes à accorder.",
  "体积与占用": "Taille et espace occupé",
  "安装包约 117 MB；安装后应用数据约 0.6 GB（运行时 + 引擎 + 会话）；构建环境另外按需下载，约 193 MB、解压后约 340 MB。不需要 root，只有虚拟屏这类特权能力才要 root 或 Shizuku。": "L'APK fait environ 117 Mo ; les données de l'application après installation environ 0,6 Go (runtime + moteur + sessions) ; l'environnement de compilation se télécharge séparément à la demande, environ 193 Mo, environ 340 Mo une fois extrait. Aucun root n'est nécessaire ; seules les fonctions privilégiées comme l'écran virtuel demandent root ou Shizuku.",
  "数据在哪": "Où sont les données",
  "全部在应用私有目录里，卸载即清空 —— 所以升级请覆盖安装，不要卸载重装。要挪机器或怕出事，用「恢复 → 备份与恢复」导出成单个文件。": "Tout se trouve dans le répertoire privé de l'application et est effacé à la désinstallation — pour une mise à jour, installez par-dessus, ne désinstallez pas. Pour changer de téléphone ou par précaution, exportez un fichier unique depuis « Récupération → Sauvegarde et restauration ».",
  "本仓库整体是 MIT：你可以自由使用、修改、再发布，保留版权声明与许可原文即可。": "Le dépôt dans son ensemble est sous MIT : utilisez, modifiez et republiez librement, en conservant les mentions de copyright et le texte de la licence.",
  "本仓库主体": "Le dépôt principal",
  "App 外壳、四个自研插件、随包技能、补丁面、构建脚本与文档 —— MIT License，Copyright (c) 2026 zhou-gu24。": "Le shell de l'App, les quatre plugins maison, les compétences fournies, la surface de patchs, les scripts de compilation et la documentation — MIT License, Copyright (c) 2026 zhou-gu24.",
  "虚拟屏（vscreen）": "Écran virtuel (vscreen)",
  "这一块移植自 Operit 的 shower 模块，按 LGPL-3.0 分发。改它的文件要沿用 LGPL-3.0 并保留原始声明；仓库其余部分不受影响，不必跟着开源。本仓库本身就是它的完整对应源码，随时可以取下来自己编译。": "Cette partie est portée depuis le module shower d'Operit et distribuée sous LGPL-3.0. Si vous modifiez ces fichiers, ils doivent rester en LGPL-3.0 avec les mentions d'origine intactes ; le reste du dépôt n'est pas concerné et n'a pas à suivre. Ce dépôt est lui-même le code source correspondant complet : récupérez-le et compilez-le quand vous voulez.",
  "上游与依赖": "Amont et dépendances",
  "旧安卓壳与适配层": "Ancien shell Android et couche d'adaptation",
  "旧版安卓壳与适配层来自 woaiys3 的 deepseek-harness-android-app（MIT License，Copyright (c) 2026 woaiys3）这份早期 DSH 安卓移植：壳骨架（WebView + Service 结构、payload 打包、权限引导）与当时的安卓适配都出自那份代码，本项目早期也在其上做过补丁与增强；此后旧壳与旧适配层一直没再专门优化。": "L'ancien shell Android et sa couche d'adaptation viennent de deepseek-harness-android-app de woaiys3 (MIT License, Copyright (c) 2026 woaiys3), un premier portage Android de DSH : le squelette du shell (structure WebView + Service, packaging du payload, parcours d'autorisations) et l'adaptation Android de l'époque proviennent de ce code ; ce projet y a aussi ajouté des patchs et améliorations à ses débuts, puis l'ancien shell et l'ancienne couche d'adaptation n'ont plus été optimisés spécifiquement.",
  "当前的壳与适配层（已重构）": "Shell et couche d'adaptation actuels (refondus)",
  "现在的安卓壳（shell-v2）与适配层（统一的系统桥，图像、文件锁、PTY、ripgrep 与平台桥）已重构：壳核心、系统桥与平台桥都是新写的实现，不再沿用旧壳的 MainActivity；旧壳（v118）冻结只读、仅作历史参照，不参与当前版本的发货。旧骨架的 MIT 版权与许可声明保留在 LICENSE / THIRD_PARTY_NOTICES 和本节中。": "Le shell Android actuel (shell-v2) et la couche d'adaptation (pont système unifié pour les images, verrous de fichiers, PTY, ripgrep et ponts de plateforme) ont été refondus : le cœur du shell, le pont système et les ponts de plateforme sont de nouvelles implémentations et n'utilisent plus le MainActivity de l'ancien shell ; l'ancien shell (v118) est gelé en lecture seule, conservé uniquement comme référence historique, et ne fait pas partie de la version actuelle. Les mentions de copyright et de licence MIT du squelette d'origine restent dans LICENSE / THIRD_PARTY_NOTICES et dans cette section.",
  "引擎内核是 @deepseek-ai/dsh，版权归 DeepSeek，本项目不对它主张任何权利；Shizuku 走 Apache-2.0；APK 内的 Node 运行时与 npm 依赖各归原许可。": "Le noyau du moteur est @deepseek-ai/dsh, dont le copyright appartient à DeepSeek ; ce projet ne revendique aucun droit dessus. Shizuku est sous Apache-2.0. Le runtime Node intégré à l'APK et les dépendances npm conservent leurs licences respectives.",
  "随包技能": "Compétences fournies",
  "部分技能的交互与原型思路借鉴自 DSH 与开源社区的创作者，针对安卓端重写过，不是原样搬运。": "L'interaction et les prototypes de certaines compétences s'inspirent de créateurs de DSH et de la communauté open source ; elles ont été réécrites pour Android, pas copiées telles quelles.",
  "看 LICENSE": "Lire LICENSE",
  "看第三方声明": "Lire les mentions tierces",
  "下面按「最常见、最容易自己解决」排序。真解决不了，把版本号、机型、Android 版本、复现步骤和日志带上，去群里或 Issue 说。": "Classés du plus fréquent et du plus facile à résoudre seul au moins fréquent. Si rien ne marche, apportez le numéro de version, le modèle de téléphone, la version d'Android, les étapes de reproduction et le journal, et signalez-le dans le groupe ou dans une Issue.",
  "引擎起不来 / 一直转圈": "Le moteur ne démarre pas / tourne en boucle",
  "首次启动在解压运行时（几百 MB），视机型 1–3 分钟，先给它时间。反复失败看「恢复 → 安全模式」：它会旁置坏掉的配置、不动你的数据，通常能救回来。曾经装过插件把配置写坏的，基本都在这一步好。": "Au premier démarrage, le runtime est extrait (plusieurs centaines de Mo), ce qui prend 1 à 3 minutes selon le téléphone : laissez-lui le temps. En cas d'échecs répétés, essayez « Récupération → Mode sans échec » : il met de côté la configuration cassée sans toucher à vos données et débloque généralement la situation. Les configurations abîmées par un plugin se réparent presque toujours à cette étape.",
  "装不上 / 覆盖安装失败": "Impossible d'installer / échec de l'installation par-dessus",
  "报 UPDATE_INCOMPATIBLE 说明手机上已有签名不同的同名包（官方原版、别人的包、或你自己出的包），不是故障。⛔ 先别卸载：先「恢复 → 备份与恢复」导出全部数据，再决定。报 VERSION_DOWNGRADE 是要装的版本更低，换新版本或先备份再卸载。解析包错误一般是下载不完整，重下并核对 SHA-256。": "L'erreur UPDATE_INCOMPATIBLE signifie qu'un paquet du même nom avec une signature différente est déjà installé (build officiel, celui de quelqu'un d'autre ou le vôtre) ; ce n'est pas une panne. ⛔ Ne désinstallez pas tout de suite : exportez d'abord toutes les données depuis « Récupération → Sauvegarde et restauration », puis décidez. L'erreur VERSION_DOWNGRADE signifie que la version à installer est plus ancienne ; prenez une version plus récente, ou sauvegardez puis désinstallez. Une erreur d'analyse du paquet vient généralement d'un téléchargement incomplet ; retéléchargez et vérifiez le SHA-256.",
  "root / Shizuku 显示未授权": "root / Shizuku affiche « non autorisé »",
  "root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；没 root 的设备这一项会写「本机无 root」。Shizuku 要在 Shizuku 应用里授权本应用，并且每次重启后重新启动 Shizuku 服务。两个都没有也能聊天，只是特权类功能不可用。": "root ne peut être accordé à cette application que par vous, dans un gestionnaire root (Magisk / KernelSU) ; sur un appareil sans root, cet élément indique « Pas de root sur cet appareil ». Shizuku doit autoriser cette application dans l'application Shizuku, et le service Shizuku doit être relancé après chaque redémarrage. Vous pouvez discuter sans l'un comme sans l'autre ; seules les fonctions privilégiées sont indisponibles.",
  "想自己出包": "Compiler votre propre paquet",
  "先装「自建环境」（主包不含，约 193MB 下载 / 解压后约 340MB）。装完你在对话里说一句「出个包」就行，编译、打包、签名、装机我全在这台手机上做完，不用你敲命令。": "Installez d'abord l'environnement de compilation (absent du paquet principal ; environ 193 Mo à télécharger, environ 340 Mo une fois extrait). Une fois en place, dites simplement « compile un paquet » dans la conversation : compilation, packaging, signature et installation seront réalisés sur ce téléphone, sans que vous tapiez une commande.",
  "看常见问题": "Lire la FAQ",
  "看自建环境与出包": "Lire le guide de compilation",
  "版本与更新": "Version et mises à jour",
  "说明": "À propos de cette App",
  "反馈": "Retours",
  "版本、开源说明、常见问题与反馈": "Version, licences open source, FAQ et retours",
  "备份与迁移": "Sauvegarde et migration",
  "一键打包全部（含记忆库与会话），或从备份整体还原": "Tout archiver en un geste (mémoire et sessions incluses), ou restaurer l'ensemble depuis une sauvegarde",
  "一次打包全部：记忆库、所有会话、模型通道、账号凭据、技能与工具，存到 Download/DSH_Backups。还原前会自动先存一份当前状态。": "Tout archiver en une fois : base de mémoire, toutes les sessions, canaux de modèles, identifiants de compte, compétences et outils, enregistrés dans Download/DSH_Backups. Un instantané de l'état actuel est créé automatiquement avant toute restauration.",
  "备份与还原": "Sauvegarde et restauration",
  "一键备份全部": "Tout sauvegarder en un geste",
  "记忆库 + 历史会话 + 全部配置，打成一个 .dshbackup": "Base de mémoire + historique des sessions + toute la configuration, dans un seul .dshbackup",
  "一键还原": "Tout restaurer en un geste",
  "选 .dshbackup，整体覆盖记忆库、会话与配置": "Choisissez un .dshbackup pour remplacer la base de mémoire, les sessions et la configuration",
  "会用备份里的记忆库、所有会话与配置覆盖现在这份。还原前会先自动存一份当前状态。继续？": "Cela remplacera la base de mémoire, les sessions et la configuration actuelles par celles de la sauvegarde. Un instantané de l'état actuel est créé automatiquement avant la restauration. Continuer ?",
  "导入旧备份": "Importer une ancienne sauvegarde",
  "选择旧版导出的 zip 压缩包，还原 dshhome": "Choisissez une archive zip exportée par une ancienne version pour restaurer dshhome",
  "只有旧版导出的 zip 才走这里。旧格式不含记忆库，要连记忆一起备份，用上面的「一键备份全部」。": "Seules les archives zip exportées par les anciennes versions passent ici. L'ancien format ne contient pas la base de mémoire ; pour sauvegarder aussi la mémoire, utilisez « Tout sauvegarder en un geste » ci-dessus.",
  "用出厂配置启动引擎：会话、凭证、设置都还在，只把 profile 的用户层旁置。怀疑是自己改坏了的时候，先在这儿进一次，能起来就说明问题在配置里。": "Démarre le moteur avec la configuration d'usine : sessions, identifiants et réglages sont conservés ; seule la couche utilisateur de profile est mise de côté. Si vous pensez avoir cassé quelque chose vous-même, essayez d'abord ici : s'il démarre, le problème est dans la configuration.",
  "这套工具是给我用的，你不用自己敲命令。装上之后，你在对话里说一句「出个包」或者「重新打一版」，我就自己编译、打包、签名、装机 —— 全程在这台手机上，不碰电脑。": "Ces outils sont faits pour moi ; vous n'avez pas à taper de commandes. Une fois installés, dites simplement « compile un paquet » ou « refais une version » dans la conversation, et je compilerai, packagerai, signerai et installerai moi-même — tout se passe sur ce téléphone, sans ordinateur.",
  "装上的是什么": "Ce qui est installé",
  "下载 193MB，解压 340MB": "193 Mo à télécharger, 340 Mo une fois extrait",
  "三个分卷，整包 201,977,543 字节；解压出来 1999 个条目、339MB。不装也能用 App，只是不能在这台手机上出包。": "Trois volumes, 201 977 543 octets au total ; l'extraction donne 1999 entrées et 339 Mo. L'App fonctionne sans cela ; vous ne pouvez simplement pas compiler de paquet sur ce téléphone.",
  "这台机器上现在约 1.7GB": "Environ 1,7 Go utilisés sur ce téléphone",
  "比解压出来的多出约 1.4GB，都是解压之后才用 apk add 补装的：chromium 240MB、tesseract 语言包 65MB、中日韩字体 92MB、gcc 和 python 各几十兆。出包本身只要 JDK 和那套工具链，补装的是别的活要用的。": "Environ 1,4 Go de plus que la taille extraite, installés ensuite avec apk add : chromium 240 Mo, données de langue tesseract 65 Mo, polices CJK 92 Mo, gcc et python quelques dizaines de Mo chacun. La compilation n'a besoin que du JDK et de la chaîne d'outils ; le reste sert à d'autres tâches.",
  "一个 Alpine 加一套安卓工具链": "Un Alpine et une chaîne d'outils Android",
  "Alpine 里带 OpenJDK 17 负责编译；工具链是 android.jar 和 d8 负责打包、apksigner 负责签名。都是出包那几步要用的东西。": "L'Alpine contient OpenJDK 17 pour la compilation ; la chaîne d'outils fournit android.jar et d8 pour le packaging, et apksigner pour la signature. Tout cela sert aux étapes de compilation.",
  "⚠️ 解压必须落在内部存储：Alpine 里有九百多个符号链接，/sdcard 是 FUSE，存不了符号链接，放上去全变坏链接。下载好的分卷放在手机存储的 DeepSeekHarness/buildenv，卸载 App 也不会丢；解压出来的在 App 私有目录，卸载才清 —— 所以重装之后不用重新下载，重新解压一次就行。": "⚠️ L'extraction doit se faire sur le stockage interne : l'Alpine contient plus de neuf cents liens symboliques, et /sdcard est en FUSE, qui ne gère pas les liens symboliques — placés là-bas, ils deviennent tous des liens cassés. Les volumes téléchargés sont dans DeepSeekHarness/buildenv sur le stockage partagé et survivent à la désinstallation de l'App ; les fichiers extraits sont dans le répertoire privé de l'App et ne sont effacés qu'à la désinstallation — après une réinstallation, inutile de retélécharger, il suffit de réextraire une fois.",
  "出包时会碰到的三件事": "Trois choses à savoir lors de la compilation",
  "装机那一下，这个对话会断": "L'installation interrompt cette conversation",
  "覆盖安装会杀掉正在运行的 App，引擎跟着重启。所以在对话里让我出包时，最后一步我会先跟你说一声，不会闷头装。": "Une installation par-dessus tue l'App en cours d'exécution, et le moteur redémarre avec elle. Quand vous me demandez de compiler dans la conversation, je vous préviendrai donc avant la dernière étape, au lieu d'installer sans rien dire.",
  "自己用的包和发给别人的包不是同一把钥匙": "Votre paquet personnel et celui que vous partagez n'utilisent pas la même clé",
  "你今天装的这份用装机钥匙，自建出来的包签同一把就能原地覆盖；发给别人的发行包必须用发行钥匙，签错了他只能卸载重装，数据全没。": "La copie que vous avez installée aujourd'hui est signée avec la clé d'installation ; un paquet auto-compilé signé avec cette même clé l'écrase sur place. Un paquet destiné à quelqu'un d'autre doit utiliser la clé de distribution : mal signé, son destinataire n'aura qu'à désinstaller puis réinstaller, et perdra toutes ses données.",
  "版本号得显式写": "Le numéro de version doit être spécifié explicitement",
  "不写就沿用骨架的旧版本号，比已装的那份低时系统会直接拒装，看起来像包坏了。": "Si vous l'omettez, l'ancien numéro de version du squelette est repris ; s'il est inférieur à celui de la version installée, le système refuse l'installation, ce qui ressemble à un paquet corrompu.",
  "自己出一次包": "Compiler un paquet soi-même",
  "一条命令就够": "Une seule commande suffit",
  "在源码目录里跑这行：编译 App 侧 Java、套 overlay、打包、写版本、签名、自检，全是它。两个环境变量自己填，版本号编码要比手机上已装的大。": "Exécutez cette ligne dans le répertoire source : elle compile le Java côté App, applique l'overlay, package, écrit la version, signe et s'auto-vérifie. Renseignez vous-même les deux variables d'environnement ; le code de version doit être supérieur à celui installé sur le téléphone.",
  "拆开跑也行": "Ou exécutez les étapes séparément",
  "想看清每一步就拆成下面几行。注意这里没带启动页那两个 asset：改过启动页的话，还是用上面那条命令。": "Pour voir chaque étape, découpez en plusieurs lignes ci-dessous. Attention, celles-ci n'incluent pas les deux ressources de l'écran de démarrage : si vous l'avez modifié, utilisez plutôt la commande unique ci-dessus.",
  "复制出包命令": "Copier les commandes de compilation",
  "出包命令已复制": "Commandes de compilation copiées",
  "复制没成功，手动选中上面那几行吧": "La copie a échoué ; sélectionnez les lignes ci-dessus manuellement",
  "GitHub · 欢迎 Star 支持": "GitHub · les stars sont bienvenues",
  "MIT 与第三方许可": "Licences MIT et tierces",
  "一个内置的 Node 运行时加引擎内核，一个装技能的 dshhome 层，四个自研插件（设置二级页、虚拟屏、通知、文件），还有三十多个随包技能。数据都在应用私有目录，不占主屏可见空间。": "Un runtime Node intégré et son noyau de moteur, une couche dshhome pour les compétences, quatre plugins maison (pages de réglages, écran virtuel, notifications, fichiers) et plus de trente compétences incluses. Toutes les données sont dans le répertoire privé de l'application et n'occupent aucun espace visible sur l'écran d'accueil.",
  "先关掉这一页再进来试试；还不行就重启 App。": "Fermez cette page puis rouvrez-la ; si cela ne suffit pas, redémarrez l'App.",
  "全部在应用私有目录里，卸载即清空 —— 所以升级请覆盖安装，不要卸载重装。要挪机器或怕出事，用「备份与迁移」导出成单个文件。": "Tout est dans le répertoire privé de l'application et effacé à la désinstallation — pour une mise à jour, installez par-dessus, ne désinstallez pas. Pour changer de téléphone ou par précaution, exportez un fichier unique depuis « Sauvegarde et migration ».",
  "它通过手机壳的桥（dshshell）读取状态与执行动作；桌面浏览器里没有这条通道。": "Il lit l'état et exécute les actions via le pont du shell Android (dshshell) ; un navigateur sur ordinateur n'a pas ce canal.",
  "常见问题自查": "Dépannage",
  "应用": "Application",
  "开源主页": "Dépôt open source",
  "报 UPDATE_INCOMPATIBLE 说明手机上已有签名不同的同名包（官方原版、别人的包、或你自己出的包），不是故障。先别卸载：先「备份与迁移」导出全部数据，再决定。报 VERSION_DOWNGRADE 是要装的版本更低，换新版本或先备份再卸载。解析包错误一般是下载不完整，重下并核对 SHA-256。": "L'erreur UPDATE_INCOMPATIBLE signifie qu'un paquet du même nom avec une signature différente est déjà installé (build officiel, celui de quelqu'un d'autre ou le vôtre) ; ce n'est pas une panne. Ne désinstallez pas tout de suite : exportez d'abord toutes les données depuis « Sauvegarde et migration », puis décidez. L'erreur VERSION_DOWNGRADE signifie que la version à installer est plus ancienne ; prenez une version plus récente, ou sauvegardez puis désinstallez. Une erreur d'analyse du paquet vient généralement d'un téléchargement incomplet ; retéléchargez et vérifiez le SHA-256.",
  "支持": "Assistance",
  "设置页出错了": "La page de réglages a échoué",
  "说明类型": "Type de document",
  "这一页只在安卓应用内可用": "Cette page n'est disponible que dans l'application Android",
  "这个 App 是什么": "Ce qu'est cette App",
  "这个项目": "Ce projet",
  "首次启动在解压运行时（几百 MB），视机型 1–3 分钟，先给它时间。反复失败看「安全模式」：它会旁置坏掉的配置、不动你的数据，通常能救回来。曾经装过插件把配置写坏的，基本都在这一步好。": "Au premier démarrage, le runtime est extrait (plusieurs centaines de Mo), ce qui prend 1 à 3 minutes selon le téléphone : laissez-lui le temps. En cas d'échecs répétés, essayez « Mode sans échec » : il met de côté la configuration cassée sans toucher à vos données et débloque généralement la situation. Les configurations abîmées par un plugin se réparent presque toujours à cette étape.",
  " · 正在安装，请保持网络与前台。": " · Installation en cours ; gardez l'application au premier plan avec la connexion.",
  " · 装好立即生效，不用重启": " · actif immédiatement après l'installation, sans redémarrage",
  " 项": " éléments",
  " 项 · 本机不支持 ": " éléments · non pris en charge sur cet appareil ",
  "待处理 ": "À traiter ",
  "待处理 {pending} 项 · 本机不支持 {blocked} 项": "{pending} éléments à traiter · {blocked} non pris en charge sur cet appareil",
  "AI 工作区": "Espace de travail IA",
  "API Key": "Clé API",
  "API 地址": "URL de l'API",
  "docx / xlsx / pptx 的页面预览": "Aperçu des pages docx / xlsx / pptx",
  "一个 .dshbackup 文件，打包记忆库、所有会话、模型通道、账号凭据、技能与工具。": "Un seul fichier .dshbackup contenant la base de mémoire, toutes les sessions, les canaux de modèles, les identifiants de compte, les compétences et les outils.",
  "一口气说「小鲸鱼，帮我查天气」，连贯执行。": "Dites « 小鲸鱼, quel temps fait-il » d'une traite : l'action s'exécute d'un seul coup.",
  "上一次": "Précédent",
  "下载": "Télécharger",
  "下载中 ": "Téléchargement ",
  "下载约 48MB，解压后约 150MB": "Environ 48 Mo à télécharger, environ 150 Mo après extraction",
  "不可用": "Indisponible",
  "今日支出与未取提醒": "Dépenses du jour et rappels de colis non retirés",
  "今日记账": "Comptabilité du jour",
  "从备份文件还原": "Restaurer depuis un fichier de sauvegarde",
  "从旧版 zip 导入还原": "Importer et restaurer depuis un zip ancien",
  "旧版 zip 导入（已停用）": "Import de zip ancien (désactivé)",
  "已停用：旧版 zip 不再支持导入还原，请使用上面的 .dshbackup 全站备份。": "Désactivé : l'import d'anciens zip n'est plus pris en charge ; utilisez la sauvegarde complète .dshbackup ci-dessus.",
  "只支持 .dshbackup 全站备份还原；旧版 zip 格式已不再支持导入。还原前都会自动先存一份当前状态。": "Seule la restauration depuis une sauvegarde complète .dshbackup est prise en charge ; l'import des anciens zip n'est plus disponible. Un instantané de l'état actuel est créé automatiquement avant toute restauration.",
  "已取消 · 新壳固定只监听 127.0.0.1（H05 局域网访问已取消）": "Annulé · le nouveau shell n'écoute que sur 127.0.0.1 (accès au réseau local annulé en H05)",
  "局域网访问已在 H05 取消：引擎固定只监听 127.0.0.1；跨设备剪贴板与文件箱仍按 node 侧接口工作。": "L'accès au réseau local a été annulé en H05 : le moteur n'écoute que sur 127.0.0.1 ; le presse-papiers entre appareils et la boîte de fichiers fonctionnent toujours via les interfaces côté node.",
  "令牌走明文 HTTP，同网段可嗅探，只在可信 Wi-Fi 下开启；不用时记得关掉。": "Le jeton circule en HTTP clair, interceptable sur le même sous-réseau ; activez uniquement sur un Wi-Fi de confiance et désactivez quand vous n'en avez plus besoin.",
  "体积": "Taille",
  "余额": "Solde",
  "保持当前": "Conserver l'actuel",
  "免令牌": "Sans jeton",
  "全站备份": "Sauvegarde complète",
  "全部": "Tout",
  "全部流水": "Toutes les opérations",
  "关掉的插件不加载：工具不进 AI 的工具表，也少占上下文。": "Les plugins désactivés ne se chargent pas : leurs outils sortent de la liste d'outils de l'IA et consomment moins de contexte.",
  "剪藏": "Captures",
  "加装": "Compléments",
  "包裹与今日预算": "Colis et budget du jour",
  "占用": "Espace occupé",
  "占用本地空间约 ": "Occupe environ ",
  "去 Star": "Mettre une star",
  "只支持旧版导出的压缩包；不含记忆库，会覆盖 dshhome": "Seules les archives exportées par d'anciennes versions sont prises en charge ; sans base de mémoire, elles écrasent dshhome",
  "只旁置": "Mise à l'écart uniquement",
  "可出包": "Prêt à compiler",
  "唤醒": "Activation",
  "唤醒后的交互": "Interaction après l'activation",
  "唤醒词": "Mots d'activation",
  "喊唤醒词后会有提示，等你把指令说完。": "Après le mot d'activation, un signal retentit et le système attend votre instruction.",
  "回复结束后自动播报": "Lire automatiquement les réponses à la fin",
  "壳侧尚未提供安全模式状态": "Le shell ne fournit pas encore l'état du mode sans échec",
  "壳侧尚未提供插件数据": "Le shell ne fournit pas encore les données des plugins",
  "壳侧尚未提供权限数据": "Le shell ne fournit pas encore les données d'autorisations",
  "壳侧尚未提供自建环境状态": "Le shell ne fournit pas encore l'état de l'environnement de compilation",
  "AI 回复时会在桌宠旁飘出一张小卡片，显示最新一段回复。": "Quand l'IA répond, une petite carte apparaît à côté de la mascotte et affiche la dernière réponse.",
  "在主屏上显示虚拟屏的预览小窗，可展开、缩放，点画面即可操作。": "Affiche une petite fenêtre d'aperçu de l'écran virtuel sur l'écran principal ; agrandissez-la, zoomez et touchez l'image pour agir.",
  "复制地址": "Copier l'adresse",
  "复制失败": "Échec de la copie",
  "存到 Download/DSH_Backups": "Enregistré dans Download/DSH_Backups",
  "它不随安装包分发，用到再装（下载约 48MB）。不装只影响这几种文档的预览，其它功能不受影响。": "Il n'est pas fourni avec l'APK ; installez-le à l'usage (environ 48 Mo à télécharger). Sans lui, seuls les aperçus de ces types de documents sont indisponibles ; le reste fonctionne.",
  "安装中": "Installation",
  "安装失败": "Échec de l'installation",
  "完全不动": "Intact",
  "官方": "Officiel",
  "官方音色": "Voix officielles",
  "定时任务": "Tâches planifiées",
  "实时开麦": "Micro en direct",
  "局域网访问开关依赖壳的 /lan 路由与真实 LAN 绑定（H05）；新壳尚未迁移，这里先禁用。跨设备剪贴板与文件箱仍按 node 侧接口工作。": "L'interrupteur d'accès au réseau local dépend de la route /lan du shell et d'une vraie liaison LAN (H05) ; le nouveau shell ne les a pas encore migrés, l'option est donc désactivée ici. Le presse-papiers entre appareils et la boîte de fichiers fonctionnent toujours via les interfaces côté node.",
  "已启用": "Activé",
  "已复制地址": "Adresse copiée",
  "带令牌": "Avec jeton",
  "开关": "Interrupteurs",
  "开麦": "Ouvrir le micro",
  "当前手机剪贴板": "Presse-papiers actuel du téléphone",
  "当前状态": "État actuel",
  "待取包裹": "Colis à retirer",
  "待命监听中 · 喊出唤醒词自动开麦": "En écoute · dites le mot d'activation pour ouvrir le micro",
  "待处理": "En attente",
  "待授权": "Autorisation requise",
  "思考深度 ": "Profondeur de raisonnement ",
  "手机出包工具链": "Chaîne d'outils de compilation sur téléphone",
  "拉取音色": "Charger les voix",
  "按蓝牙耳机播放/暂停键，或长按桌宠小鲸鱼悬浮球，也可一键唤醒语音对讲。": "Appuyez sur lecture/pause de votre casque Bluetooth, ou maintenez la boule flottante de la mascotte 小鲸鱼, pour activer l'intercom vocal.",
  "推送文本": "Texte à envoyer",
  "提示音": "Signal sonore",
  "搜索插件": "Rechercher un plugin",
  "搜索日志": "Rechercher dans le journal",
  "搜索本机文档": "Rechercher dans les documents du téléphone",
  "播放": "Lire",
  "支出": "Dépenses",
  "支出 ¥{expense} · 收入 ¥{income}": "Dépenses ¥{expense} · revenus ¥{income}",
  "支持多个唤醒词，逗号隔开；同音字与拼音也会容错。": "Plusieurs mots d'activation sont acceptés, séparés par des virgules ; les homophones et le pinyin sont tolérés.",
  "收入": "Revenus",
  "收入 ¥{income} · 共 {total} 笔 · 按天倒序": "Revenus ¥{income} · {total} écritures · du plus récent au plus ancien",
  "改动在重启引擎后生效。关掉不加载，打开则等下次启动时加载。": "Les modifications prennent effet après redémarrage du moteur. Désactivé, le plugin ne se charge pas ; activé, il se charge au prochain démarrage.",
  "文件箱": "Boîte de fichiers",
  "新建剪藏": "Nouvelle capture",
  "日志级别": "Niveau de journal",
  "旧格式不含记忆库；要连记忆一起备份，用上面的「全站备份」。还原前都会自动先存一份当前状态。": "L'ancien format ne contient pas la base de mémoire ; pour sauvegarder aussi la mémoire, utilisez « Sauvegarde complète » ci-dessus. Un instantané de l'état actuel est créé automatiquement avant toute restauration.",
  "还原前都会自动先存一份当前状态。": "Un instantané de l'état actuel est enregistré automatiquement avant la restauration.",
  "晚间复盘": "Bilan du soir",
  "晨间早报": "Briefing du matin",
  "暂无待取包裹。": "Aucun colis à retirer.",
  "最近验证码": "Codes récents",
  "有改动，重启引擎后生效": "Modifications en attente ; redémarrez le moteur pour les appliquer",
  "朗读": "Lire à voix haute",
  "本机不支持": "Non pris en charge sur cet appareil",
  "权限已就绪": "Autorisations prêtes",
  "权限待处理": "Autorisations à traiter",
  "查看全文": "Voir le texte complet",
  "标题": "Titre",
  "模型名称": "Nom du modèle",
  "正在读取音色…": "Chargement des voix…",
  "正文": "Contenu",
  "没拉到音色也可以手填。": "Si aucune voix n'a été récupérée, vous pouvez la saisir à la main.",
  "没有插件。": "Aucun plugin.",
  "清空": "Vider",
  "清空不影响正在运行的引擎，之后的新日志会继续正常写入。": "Vider n'affecte pas le moteur en cours d'exécution ; les nouveaux journaux continuent d'être écrits normalement.",
  "索引库": "Index",
  "结果": "Résultats",
  "自定义": "Personnalisé",
  "自定义 TTS 接口": "Interface TTS personnalisée",
  "角色": "Rôles",
  "解压": "Extraire",
  "解压必须落在内部存储：Alpine 里有九百多个符号链接，/sdcard 是 FUSE，存不了符号链接，放上去全变坏链接。下载好的分卷放在手机存储的 DeepSeekHarness/buildenv，卸载 App 也不会丢；解压出来的在 App 私有目录，卸载才清 —— 所以重装之后不用重新下载，重新解压一次就行。": "L'extraction doit se faire sur le stockage interne : l'Alpine contient plus de neuf cents liens symboliques, et /sdcard est en FUSE, qui ne gère pas les liens symboliques — placés là, ils deviennent tous des liens cassés. Les volumes téléchargés sont dans DeepSeekHarness/buildenv sur le stockage du téléphone et survivent à la désinstallation de l'App ; les fichiers extraits sont dans le répertoire privé de l'App et ne sont effacés qu'à la désinstallation — après une réinstallation, inutile de retélécharger, il suffit de réextraire une fois.",
  "警告": "Avertissements",
  "试听": "Écouter",
  "试听文案": "Texte d'essai",
  "语音交互": "Interaction vocale",
  "调整": "Ajuster",
  "跟随最新": "Suivre le plus récent",
  "跨设备互联：电脑浏览器直连手机上的 DSH，支持跨设备剪贴板双向同步与大文件拖拽隔空投送。": "Liaison entre appareils : accédez au DSH du téléphone depuis un navigateur sur ordinateur, avec synchronisation bidirectionnelle du presse-papiers et envoi de gros fichiers par glisser-déposer.",
  "跨设备剪贴板": "Presse-papiers entre appareils",
  "运行时": "Runtime",
  "还原": "Restaurer",
  "这一页需要壳侧返回 state.buildEnv；当前壳还没有这份数据。": "Cette page nécessite que le shell renvoie state.buildEnv ; le shell actuel ne fournit pas encore cette donnée.",
  "这一页需要壳侧返回 state.perm；当前壳还没有这份数据。": "Cette page nécessite que le shell renvoie state.perm ; le shell actuel ne fournit pas encore cette donnée.",
  "这一页需要壳侧返回 state.plugins；当前壳还没有这份数据。": "Cette page nécessite que le shell renvoie state.plugins ; le shell actuel ne fournit pas encore cette donnée.",
  "选 .dshbackup，覆盖记忆库、会话与配置；还原前会先自动存一份当前状态": "Choisissez un .dshbackup ; écrase la base de mémoire, les sessions et la configuration ; un instantané de l'état actuel est créé automatiquement avant la restauration",
  "重新安装": "Réinstaller",
  "错误": "Erreurs",
  "需要壳侧返回 state.rescue；当前壳还没有这份数据。": "Le shell doit renvoyer state.rescue ; le shell actuel ne fournit pas encore cette donnée.",
  "音色名（可选）": "Nom de la voix (facultatif)",
  "预览引擎": "Moteur d'aperçu",
  "（空）": "(vide)",
  "这里列的是 profile 用户层可切换的插件；随包根层的工具插件由安装包托管，不在这一页。android-console（设置页宿主）也被排除，免得把自己关掉。": "Cette liste présente les plugins modifiables dans la couche utilisateur de profile ; les plugins d'outils de la couche racine fournis avec le paquet sont gérés par l'installation et ne figurent pas ici. android-console (l'hôte des pages de réglages) est aussi exclu, pour éviter qu'il ne se désactive lui-même.",
  "热词/连续唤醒、提示音/开麦、云端 TTS 音频播放均由壳侧接管；热词待命依赖系统语音识别。": "L'activation par mot-clé / l'activation continue, le signal sonore / l'ouverture du micro et la lecture audio TTS cloud sont gérés par le shell ; la veille par mot-clé dépend de la reconnaissance vocale du système."
};
    const de = {
  "引擎起不来、或者怀疑某个插件把配置写坏了，用它排除：先用最保守的配置把引擎拉起来，能起来就说明问题在配置层，不是内核坏了。": "Nutze das, wenn die Engine nicht startet oder ein Plugin die Konfiguration zerstört haben könnte: Starte die Engine mit der konservativsten Konfiguration. Läuft sie dann, liegt das Problem an der Konfiguration und nicht am Kernel.",
  "现在": "Jetzt",
  "当前是正常启动": "Aktuell: normaler Start",
  "引擎正跑在出厂配置上，你装的插件和改过的 patch 都没生效。": "Die Engine läuft mit der Werkseinstellung; deine installierten Plugins und geänderten Patches sind nicht aktiv.",
  "引擎跑在你自己的配置上。怀疑配置坏了的时候，从这里进一次安全模式。": "Die Engine läuft mit deiner eigenen Konfiguration. Wenn du vermutest, dass die Konfiguration kaputt ist, starte von hier aus einmal den sicheren Modus.",
  "它动了什么，没动什么": "Was es anfasst und was nicht",
  "动的只有用户层配置": "Geändert wird nur die Konfiguration der Benutzerebene",
  "用户层旁置只涉及 profile 里的 cordis.patch.yml 这一份：插件注册、自己加的技能、改过的 patch 都记在这里。旁置之后，引擎回到出厂配置。": "Das Beiseitelegen der Benutzerebene betrifft nur eine Datei: cordis.patch.yml im Profil. Plugin-Registrierungen, selbst hinzugefügte Skills und geänderte Patches stehen alle darin. Danach läuft die Engine wieder mit der Werkseinstellung.",
  "会话、账号、设置原封不动": "Sitzungen, Konten und Einstellungen bleiben unangetastet",
  "历史会话、模型凭据、设置项各自存在别的文件里，安全模式不碰。所以进去之后旧对话还在，只是插件和自定义通道暂时不出现。": "Chatverläufe, Modell-Zugangsdaten und Einstellungen liegen in anderen Dateien, die der sichere Modus nie anfasst. Alte Unterhaltungen bleiben also erhalten; nur Plugins und eigene Kanäle fehlen vorübergehend.",
  "旁置不等于删除：原文件会改名留一份带时间后缀的副本。退出安全模式时还回去；万一找不回来，用「备份与迁移」里的备份还原。": "Beiseitelegen bedeutet nicht Löschen: Die Datei wird in eine Kopie mit Zeitstempel umbenannt. Beim Verlassen des sicheren Modus kommt sie zurück. Falls das nicht klappt, stelle sie aus einer Sicherung über „Sicherung &amp; Migration“ wieder her.",
  "搜关键字，比如 AGENT-TURN-ERROR": "Suche nach Stichwort, z. B. AGENT-TURN-ERROR",
  "只看错误": "Nur Fehler",
  "滤框架日志": "Framework-Logs ausblenden",
  " 行": " Zeilen",
  "跟随": "Folgen",
  "读取中…": "Wird geladen…",
  "刷新": "Aktualisieren",
  "这个环境没有 fetch": "Diese Umgebung hat kein fetch",
  "没有匹配的日志": "Keine passenden Logzeilen",
  "共 {total} 行 · 命中 {matched} · 显示 {shown}": "{total} Zeilen gesamt · {matched} Treffer · {shown} angezeigt",
  " · 折叠框架日志 {n} 行": " · {n} Framework-Zeilen eingeklappt",
  " · 另有 {n} 条模型轮询失败": " · {n} weitere Modellabfragen fehlgeschlagen",
  "内嵌查看不可用：": "Eingebettete Ansicht nicht verfügbar: ",
  "（引擎重启后才会挂上这个接口；下面三个按钮始终可用）": " (Diese Schnittstelle ist erst nach einem Engine-Neustart verfügbar; die drei Schaltflächen unten funktionieren immer)",
  "上面是内嵌查看器：能搜、能按级别筛、能盯着最新几行。下面三个按钮走系统：在独立查看器里打开全文、走系统分享、清空重来。清空不影响正在运行的引擎。": "Die eingebettete Ansicht oben kann suchen, nach Stufe filtern und den neuesten Zeilen folgen. Die drei Schaltflächen unten laufen über das System: den vollständigen Text in einer separaten Ansicht öffnen, teilen oder leeren. Das Leeren beeinflusst die laufende Engine nicht.",
  "window.dshinput 缺失": "window.dshinput fehlt",
  "window.__DSH_INPUT_TOKEN 未注入": "window.__DSH_INPUT_TOKEN wurde nicht injiziert",
  "宿主没给 inputActions": "Der Host hat inputActions nicht geliefert",
  "会话未就绪 sessionId=undefined": "Sitzung nicht bereit: sessionId=undefined",
  "⚠ 分享桥未就绪：": "⚠ Freigabe-Brücke nicht bereit: ",
  "重新加载页面": "Seite neu laden",
  "收到分享": "Freigabe erhalten",
  " · 待处理 ": " · ausstehend ",
  " 条": " Einträge",
  "副本：": "Kopie: ",
  "正在接收…": "Wird empfangen…",
  "清理收件箱": "Posteingang leeren",
  "加入草稿": "Zum Entwurf hinzufügen",
  "忽略": "Ignorieren",
  "聊天已切换，分享仍保留在收件箱": "Chat gewechselt; die Freigabe bleibt im Posteingang",
  "（另有 ": " (",
  " 条待处理）": " weitere ausstehend)",
  "，副本已存到 ": ", Kopie gespeichert unter ",
  "收到分享：": "Freigabe erhalten: ",
  "读不到安装状态：": "Installationsstatus nicht lesbar: ",
  "启动下载失败：": "Download konnte nicht gestartet werden: ",
  "正在读取…": "Wird gelesen…",
  "已安装 v": "Installiert v",
  "（占用 ": " (belegt ",
  "正在下载 ": "Wird heruntergeladen ",
  "正在解压…": "Wird entpackt…",
  "安装失败：": "Installation fehlgeschlagen: ",
  "未知错误": "Unbekannter Fehler",
  "未安装": "Nicht installiert",
  "文档预览组件": "Dokumentvorschau-Komponente",
  "docx / xlsx / pptx 的预览需要一个 LibreOffice 引擎（下载约 48MB，装好后占约 150MB）。它不随安装包分发，用到再装；装好立即生效，不用重启。不装只影响这几种文档的预览，其它功能不受影响。": "Für die Vorschau von docx / xlsx / pptx wird eine LibreOffice-Engine benötigt (ca. 48 MB Download, ca. 150 MB nach der Installation). Die Engine wird nicht mit der App ausgeliefert und bei Bedarf installiert; danach wirkt sie sofort, ohne Neustart. Ohne sie entfällt nur die Vorschau dieser Formate, alles andere bleibt.",
  "正在启动…": "Wird gestartet…",
  "下载并安装（约 48MB）": "Herunterladen und installieren (~48 MB)",
  "我在。": "Ich bin da.",
  "别戳，痒。": "Hör auf zu pieksen, das kitzelt.",
  "慢慢来，不着急。": "Lass dir Zeit, keine Eile.",
  "写完这段就歇会儿。": "Mach nach diesem Abschnitt eine Pause.",
  "今天也一起加油。": "Lass uns auch heute unser Bestes geben.",
  "记得喝水。": "Denk daran, Wasser zu trinken.",
  "这个 bug 会怕你的。": "Dieser Bug hat Angst vor dir.",
  "摸鱼也是正经事。": "Faulenzen ist auch richtige Arbeit.",
  "嗯……让我想想。": "Hm … lass mich nachdenken.",
  "你忙，我就在旁边。": "Du arbeitest, ich bin direkt neben dir.",
  "我是阴阳鱼。按住我可以拖到别处。": "Ich bin der Yin-Yang-Fisch. Halte mich gedrückt, um mich woandershin zu ziehen.",
  "阴阳鱼：点一下互动，按住拖动": "Yin-Yang-Fisch: Tippe zum Interagieren, halte gedrückt zum Ziehen",
  "请求超时": "Zeitüberschreitung der Anfrage",
  "悬浮窗还没启动，先点「召回桌宠」。": "Das Overlay läuft noch nicht. Tippe zuerst auf „Desktop-Pet zurückholen“.",
  "连不上 App 本地桥，刷新页面再试。": "Keine Verbindung zur lokalen App-Brücke. Aktualisiere die Seite und versuch es noch einmal.",
  "动作没有成功，再点一次试试。": "Die Aktion war nicht erfolgreich. Tippe noch einmal.",
  "状态读取失败": "Status konnte nicht gelesen werden",
  "连不上 App 本地桥（127.0.0.1:3081）": "Keine Verbindung zur lokalen App-Brücke (127.0.0.1:3081)",
  "动作失败": "Aktion fehlgeschlagen",
  "已生效。": "Übernommen.",
  "桌宠已收起。": "Desktop-Pet ausgeblendet.",
  "桌宠已召回，正在当前界面显示。": "Desktop-Pet zurückgeholt; es wird jetzt auf diesem Bildschirm angezeigt.",
  "桌宠面板已打开。": "Desktop-Pet-Panel geöffnet.",
  "流体云已开启。": "Fluid Cloud aktiviert.",
  "流体云已关闭。": "Fluid Cloud deaktiviert.",
  "悬浮屏预览已开启。": "Vorschau des virtuellen Bildschirms aktiviert.",
  "悬浮屏预览已关闭。": "Vorschau des virtuellen Bildschirms deaktiviert.",
  "状态已刷新。": "Status aktualisiert.",
  "检测中…": "Wird geprüft…",
  "未连接": "Nicht verbunden",
  "未运行": "Läuft nicht",
  "在线": "Online",
  "已隐藏": "Ausgeblendet",
  "状态读不到：": "Status nicht lesbar: ",
  "改完立即生效。点「召回桌宠」会取消贴边半藏，直接把它叫到当前界面；状态每 5 秒自动刷新。": "Änderungen wirken sofort. „Desktop-Pet zurückholen“ hebt das Andocken am Rand auf und holt es direkt auf diesen Bildschirm; der Status wird alle 5 Sekunden automatisch aktualisiert.",
  "悬浮窗现在没开：打开「显示桌宠」或点「召回桌宠」即可。": "Das Overlay ist gerade aus: Schalte „Desktop-Pet anzeigen“ ein oder tippe auf „Desktop-Pet zurückholen“.",
  "阴阳鱼": "Yin-Yang-Fisch",
  "轻点 → 台词": "Tippen → Spruch",
  "点台词 → 面板": "Spruch antippen → Panel",
  "长按 → 说话": "Halten → sprechen",
  "桌宠设置": "Desktop-Pet-Einstellungen",
  "显示桌宠": "Desktop-Pet anzeigen",
  "在桌面和其他应用上显示整只阴阳鱼（蓝鲸=DeepSeek，黑鲸=Harness）。点一下互动，按住拖动；分离/合一/循环三种形态由悬浮窗面板切换；关掉即收起悬浮窗。": "Zeigt den ganzen Yin-Yang-Fisch über dem Startbildschirm und anderen Apps (blauer Wal = DeepSeek, schwarzer Wal = Harness). Tippe zum Interagieren, halte gedrückt zum Ziehen; die drei Formen getrennt, vereint und kreisend wechselst du im Overlay-Panel. Ausgeschaltet verschwindet das Overlay.",
  "流体云": "Fluid Cloud",
  "AI 回复时把一张卡片飘到桌宠旁边；通知栏按钮也能开关。": "Lässt bei jeder KI-Antwort eine Karte neben dem Desktop-Pet erscheinen; der Button in der Benachrichtigungsleiste schaltet es ebenfalls.",
  "悬浮屏预览": "Vorschau des virtuellen Bildschirms",
  "把虚拟屏画面实时缩到桌宠上看，适合盯自动化在做什么。": "Spiegelt den virtuellen Bildschirm in Echtzeit auf das Desktop-Pet – praktisch, um Automatisierung im Blick zu behalten.",
  "召回中…": "Wird zurückgeholt…",
  "召回桌宠": "Desktop-Pet zurückholen",
  "打开中…": "Wird geöffnet…",
  "打开桌宠面板": "Desktop-Pet-Panel öffnen",
  "刷新中…": "Wird aktualisiert…",
  "刷新状态": "Status aktualisieren",
  "sessions.selectModel 不可用": "sessions.selectModel ist nicht verfügbar",
  "切换失败": "Wechseln fehlgeschlagen",
  "文档预览": "Dokumentvorschau",
  "分享到货提示": "Hinweis auf eingegangene Freigabe",
  "桌宠": "Desktop-Pet",
  "最新一条": "Neueste",
  "最旧一条": "Älteste",
  "最多 2.5 秒空白": "Bis zu 2,5 s Stille",
  "需要在本应用内使用": "Muss in dieser App verwendet werden",
  "小鲸鱼,DeepSeek": "小鲸鱼,DeepSeek",
  "星蓝 · 官方女声": "Sternblau · offizielle Frauenstimme",
  "官方/自然/沉稳": "offiziell / natürlich / ruhig",
  "潮汐 · 官方男声": "Gezeiten · offizielle Männerstimme",
  "官方/低沉/叙事": "offiziell / tief / erzählend",
  "自定义模型": "Eigenes Modell",
  "填自己的 URL / Key / 模型名": "Trag deine eigene URL / deinen Key / deinen Modellnamen ein",
  "确认": "Bestätigen",
  "关闭": "Schließen",
  "取消": "Abbrechen",
  "确定": "OK",
  "前端 UI 与审美": "Frontend-UI und Ästhetik",
  "界面设计、交互细节、视觉打磨和前端实现": "Oberflächendesign, Interaktionsdetails, visuelle Feinpolitur und Frontend-Umsetzung",
 "需求拆解、方案取舍、写清验收标准": "Anforderungszerlegung, Abwägung von Optionen und klare Abnahmekriterien",
 "发行包审计": "Release-Paket-Audit",
 "发行包安全/权限/门禁/隐私独立审计，不给实现方背书": "Unabhängiges Audit der Sicherheit, Berechtigungen, Gates und des Datenschutzes des Release-Pakets; bestätigt die Implementierung nicht",
  "后端与复杂编码": "Backend und komplexe Programmierung",
  "服务端、数据链路、疑难排错和复杂仓库修改": "Serverseite, Datenpipelines, schwierige Fehlersuche und Änderungen in großen Repositories",
  "需求分析与拆解": "Anforderungsanalyse und Zerlegung",
  "临时把本会话切到 Kimi max 拆需求，拆完切回；日常需求分析用子代理跑": "Diese Sitzung vorübergehend auf Kimi max umschalten, um Anforderungen zu zerlegen, danach zurückwechseln; Routineanalysen laufen über einen Subagenten",
  "中文长文与翻译": "Langtexte auf Chinesisch und Übersetzung",
  "中文长文、翻译和文档改写；不做需求或生活常识终审": "Lange chinesische Texte, Übersetzung und Dokumentüberarbeitung; keine Endprüfung von Anforderungen oder Alltagswissen",
  "Go · Qwen 默认档": "Go · Qwen Standardstufe",
  "测试与第二遍查错": "Tests und zweite Fehlerprüfung",
  "测试用例、静态查错和代码复检；不派读图任务": "Testfälle, statische Prüfungen und Code-Nachkontrolle; keine Aufgaben zum Bildlesen",
  "日常工作": "Alltagsarbeit",
  "日常问答、常规脚本、文档和一般工具任务": "Alltagsfragen, Routineskripte, Dokumente und allgemeine Werkzeugaufgaben",
  "轻量与重复任务": "Leichte und repetitive Aufgaben",
  "取数、转格式、摘要、分类和批量重复任务": "Datenextraktion, Formatkonvertierung, Zusammenfassungen, Klassifizierung und wiederholte Stapelaufgaben",
  "尚未读取": "Noch nicht gelesen",
  "模型服务还在启动，稍后点“刷新状态”重试": "Der Modelldienst startet noch; tippe gleich auf „Status aktualisieren“ und versuch es erneut",
  "诊断失败 ": "Diagnose fehlgeschlagen ",
  "读不到模型服务：sessions=": "Modelldienst nicht lesbar: sessions=",
  "，模型目录=": ", Modellkatalog=",
  "当前会话": "Aktuelle Sitzung",
  "有多个会话在主视图，请先打开一个会话。": "Mehrere Sitzungen sind in der Hauptansicht offen; öffne zuerst eine Sitzung.",
  "目标会话已离开主视图，请重新打开后再切换。": "Die Ziel-Sitzung hat die Hauptansicht verlassen; öffne sie erneut und wechsle dann.",
  "DeepSeek 官方已暂停使用。": "DeepSeek offiziell ist derzeit pausiert.",
  "目标模型不在当前目录中，请刷新后再试。": "Das Zielmodell ist nicht im aktuellen Katalog; aktualisiere und versuch es erneut.",
  "该模型未提供此思考档位，请重新选择。": "Dieses Modell bietet diese Reasoning-Stufe nicht; wähle eine andere.",
  "当前已使用此配置。": "Diese Konfiguration ist bereits aktiv.",
  "模型切换未成功": "Modellwechsel nicht erfolgreich",
  "已切换为 ": "Gewechselt zu ",
  "，后续请求使用新配置。": "; weitere Anfragen verwenden die neue Konfiguration.",
  "模型分工": "Modellrollen",
  "按任务手动选模型。当前页面只操作正在打开的会话，切换时也会更新引擎默认模型。": "Wähle das Modell je nach Aufgabe. Diese Seite wirkt nur auf die geöffnete Sitzung; beim Wechsel wird auch das Standardmodell der Engine aktualisiert.",
  "当前使用": "Aktuell verwendet",
  " · 思考深度 ": " · Reasoning-Tiefe ",
  "模型默认": "Modellstandard",
  "先打开一个会话，再进入模型分工": "Öffne zuerst eine Sitzung und geh dann zu Modellrollen",
  "修改角色：": "Rolle bearbeiten: ",
  "厂商 (provider)": "Anbieter (Provider)",
  "模型 id": "Modell-ID",
  " · 档位 ": " · Stufe ",
  "思考深度": "Reasoning-Tiefe",
  "保存": "Speichern",
  "恢复默认": "Standard wiederherstellen",
  "按任务选择": "Nach Aufgabe wählen",
  "已暂停": "Pausiert",
  "使用中": "In Verwendung",
  "暂不使用": "Nicht verwenden",
  "目录中不可用": "Nicht im Katalog verfügbar",
  "已选定": "Ausgewählt",
  "选择此角色": "Diese Rolle wählen",
  "更换模型": "Modell wechseln",
  "本次配置": "Diese Konfiguration",
  "目标模型": "Zielmodell",
  "保持当前档位 / 模型默认": "Aktuelle Stufe / Modellstandard beibehalten",
  "此模型未声明思考档位，使用模型默认值。": "Dieses Modell deklariert keine Reasoning-Stufen; es gilt der Modellstandard.",
  "正在切换…": "Wird gewechselt…",
  "应用配置": "Konfiguration anwenden",
  "回到上一次配置": "Zur vorherigen Konfiguration zurück",
  "保持当前模型": "Aktuelles Modell beibehalten",
  "参考倍率来自既有角色配置，可能变化，也不是每条消息的实际价格。模型目录可用不代表账户有余额；此页不发起付费试聊。": "Die Referenzfaktoren stammen aus der bestehenden Rollenkonfiguration, können sich ändern und sind nicht der tatsächliche Preis jeder Nachricht. Ein verfügbares Modell im Katalog bedeutet nicht, dass das Konto Guthaben hat; diese Seite startet keine kostenpflichtigen Probeläufe.",
  "日常与重复任务中的 DeepSeek 走 dp 中继，不使用 DeepSeek 官方余额。切换模型会把当前对话上下文交给对应服务。": "DeepSeek für Alltags- und wiederholte Aufgaben läuft über das dp-Relay und nutzt kein offizielles DeepSeek-Guthaben. Beim Modellwechsel wird der aktuelle Gesprächskontext an den jeweiligen Dienst übergeben.",
  "应用模型配置": "Modellkonfiguration anwenden",
  "，思考深度 ": ", Reasoning-Tiefe ",
  "周日": "So",
  "周一": "Mo",
  "周二": "Di",
  "周三": "Mi",
  "周四": "Do",
  "周五": "Fr",
  "周六": "Sa",
  "年": "Jahr",
  "月": "Monat",
  "日 ": "Tag ",
  "（今天）": " (heute)",
  "（昨天）": " (gestern)",
  "读取失败（HTTP ": "Lesen fehlgeschlagen (HTTP ",
  "消费": "Ausgaben",
  "自动记账": "Automatisches Buchen",
  "全部账目": "Alle Buchungen",
  "正在读取全部账目…": "Alle Buchungen werden geladen…",
  "暂时无法读取账目，请重试。": "Buchungen können gerade nicht gelesen werden; versuch es erneut.",
  "自动记账 + 手工补录的全部流水，按天倒序。共 ": "Alle Buchungen aus automatischem Buchen und manueller Ergänzung, neuester Tag zuerst. Gesamt ",
  " 笔：支出 ¥": " Buchungen: Ausgaben ¥",
  "，收入 ¥": ", Einnahmen ¥",
  "读取失败：": "Lesen fehlgeschlagen: ",
  "这里还没有账目。": "Hier gibt es noch keine Buchungen.",
  "已加载合计 · 支出 ": "Bisher geladen · Ausgaben ",
  " 收入 ": " Einnahmen ",
  "加载中…": "Wird geladen…",
  "重试读取": "Erneut lesen",
  "加载更多（还有 ": "Mehr laden (noch ",
  " 笔）": " Buchungen)",
  "你好！我是 DeepSeek 智能语音分身，随时为您服务。": "Hallo! Ich bin der intelligente Sprachbegleiter von DeepSeek und jederzeit für dich da.",
  "这一页通过手机壳的桥（dshshell）执行解压 / 起引擎 / 授权等动作；桌面浏览器里没有这条通道。": "Diese Seite entpackt / startet die Engine / erteilt Berechtigungen über die Brücke der Handy-Shell (dshshell); in einem Desktop-Browser gibt es diesen Kanal nicht.",
  "进入模型分工": "Zu Modellrollen",
  "授予权限": "Berechtigung erteilen",
  "root / Shizuku 二选一即可（root 优先）。root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；设备没 root 时这一项显示": "root oder Shizuku reicht (root wird bevorzugt). root kannst nur du dieser App in einem Root-Manager (Magisk / KernelSU) erteilen; auf einem Gerät ohne root zeigt dieser Punkt",
  "管理": "Verwalten",
  "去授权": "Berechtigen",
  "AI 工作区（可选）": "KI-Arbeitsbereich (optional)",
  "未设置（AI 文件操作在内部目录）": "Nicht festgelegt (KI-Dateioperationen bleiben im internen Verzeichnis)",
  "选择": "Auswählen",
  "更改": "Ändern",
  "插件": "Plugins",
  "关掉的插件不加载：工具不进 AI 的工具表，也少占上下文。改动在重启引擎后生效。": "Deaktivierte Plugins werden nicht geladen: ihre Werkzeuge bleiben aus der KI-Werkzeugliste heraus und brauchen weniger Kontext. Änderungen wirken nach einem Neustart der Engine.",
  "重启引擎": "Engine neu starten",
  "插件的加载与关闭要重启引擎才生效。": "Laden und Deaktivieren von Plugins wirken erst nach einem Neustart der Engine.",
  "正在重启引擎…": "Engine wird neu gestartet…",
  "重启引擎生效": "Nach Engine-Neustart wirksam",
  "自建环境": "Selbstbau-Umgebung",
  "正在安装，请保持网络与前台。": "Installation läuft; lass Netzwerk an und die App im Vordergrund.",
  "取消安装": "Installation abbrechen",
  "重新安装自建环境": "Selbstbau-Umgebung neu installieren",
  "下载并安装自建环境": "Selbstbau-Umgebung herunterladen und installieren",
  "重新安装 / 修复自建环境？": "Selbstbau-Umgebung neu installieren / reparieren?",
  "开始下载并安装自建环境？": "Download und Installation der Selbstbau-Umgebung starten?",
  "（约 193MB，保持前台与网络）": " (ca. 193 MB, bitte im Vordergrund lassen und Netzwerk an)",
  "已开始下载安装…": "Download und Installation gestartet…",
  "用 ": "Mit ",
  " 重新安装 / 修复": " neu installieren / reparieren",
  "从 ": "Von ",
  " 下载安装": " herunterladen und installieren",
  "正在查询…": "Wird abgefragt…",
  "重新查询两个仓库": "Beide Repositories erneut abfragen",
  "查询两个仓库": "Beide Repositories abfragen",
  "（由 App 指定）": " (von der App festgelegt)",
  "当前：": "Aktuell: ",
  "从应用私有目录加载 · 切换会重启一次引擎": "Wird aus dem privaten App-Verzeichnis geladen · Wechsel startet die Engine einmal neu",
  "从 APK 的 payload/dshroot 加载 · 永远兜底": "Wird aus payload/dshroot im APK geladen · immer als Rückfall",
  "（使用中）": " (wird verwendet)",
  "切换到 ": "Wechseln zu ",
  "切换中，引擎会重启…": "Wird gewechselt, die Engine startet neu…",
  "切换": "Wechseln",
  "已删除": "Gelöscht",
  "删除": "Löschen",
  "已安装": "Installiert",
  "先校验 sha256，再解压到应用私有目录（约十几秒到一分钟），不会重启引擎。": "Prüfe zuerst sha256 und entpacke dann in das private App-Verzeichnis (etwa 10–60 Sekunden); die Engine wird nicht neu gestartet.",
  "安装中…": "Wird installiert…",
  "安装": "Installieren",
  "可安装": "Installierbar",
  "目录：": "Verzeichnis: ",
  "已回退，下次启动引擎生效": "Zurückgefallen; wirkt beim nächsten Start der Engine",
  "语音交互与 TTS 调音台": "Sprachinteraktion und TTS-Mixer",
  "全能语音中枢：支持端侧低功耗语音唤醒、多模型超自然 TTS 音色调优、一句话连贯问答与小鲸鱼悬浮球对讲。": "All-in-one-Sprachzentrale: geräteinterne Wake-Word-Erkennung mit geringem Stromverbrauch, natürliche TTS-Stimmanpassung mit mehreren Modellen, Fragen und Antworten in einem Satz sowie Walkie-Talkie über den 小鲸鱼悬浮球.",
  "⚡ 语音唤醒与识别 (Wake-up & STT)": "⚡ Wake-Word und Spracherkennung (Wake-up & STT)",
  "语音热词唤醒": "Hotword-Aktivierung",
  "🟢 待命监听中 · 喊出唤醒词自动开麦（支持一句话直达）": "🟢 Bereit und hört zu · Sag das Wake-Word, um das Mikrofon zu öffnen (Ein-Satz-Modus wird unterstützt)",
  "已关闭（更省电，仍可通过长按悬浮球或耳机按键随时唤醒）": "Aus (spart Strom; du kannst trotzdem jederzeit per langem Drücken des Floating-Balls oder einer Headset-Taste aufwecken)",
  "自定义唤醒词": "Eigenes Wake-Word",
  "当前唤醒词：": "Aktuelles Wake-Word: ",
  "（支持同音字与拼音智能容错）": " (Homophone und Pinyin werden tolerant erkannt)",
  "请输入自定义唤醒词（支持多个，逗号隔开）：": "Gib ein eigenes Wake-Word ein (mehrere möglich, durch Komma getrennt):",
  "修改": "Ändern",
  "唤醒交互模式": "Interaktionsmodus nach dem Wecken",
  "双步交互：喊唤醒词 ➔ 叮~ 冒泡提示 ➔ 等待您说指令": "Zweistufig: Wake-Word sagen ➔ Ding~ Hinweis ➔ auf deinen Befehl warten",
  "一句话直达：一口气说「小鲸鱼 帮我查天气」连贯执行（推荐）": "Ein Satz direkt: Sag in einem Zug „小鲸鱼, wie ist das Wetter?“ und es wird direkt ausgeführt (empfohlen)",
  "一句话直达": "Ein Satz direkt",
  "双步等待": "Zweistufig",
  "🔊 TTS 语音模型与音色调音台": "🔊 TTS-Sprachmodelle und Stimmen-Mixer",
  "自动朗读": "Automatisch vorlesen",
  "开启后助手每条回复自动朗读；关掉就完全安静": "Wenn an, wird jede Antwort des Assistenten automatisch vorgelesen; wenn aus, bleibt es ganz still",
  "开启": "An",
  "TTS 播报引擎": "TTS-Engine",
  "官方接口或你自己的模型，两条都真能出声": "Die offizielle Schnittstelle oder dein eigenes Modell – beide erzeugen wirklich Ton",
  "DeepSeek 官方": "DeepSeek offiziell",
  "官方音色（点击切换）": "Offizielle Stimmen (zum Wechseln tippen)",
  "已切换音色：": "Stimme gewechselt: ",
  "播报语速": "Sprechtempo",
  "当前倍速：": "Aktuelle Geschwindigkeit: ",
  "x（标准为 1.0x）": "x (Standard ist 1.0x)",
  "0.8x 舒缓": "0.8x ruhig",
  "1.0x 标准": "1.0x normal",
  "1.25x 快速": "1.25x schnell",
  "1.5x 极速": "1.5x sehr schnell",
  "⚙️ 云端 TTS / 中转站 API 配置": "⚙️ Cloud-TTS / Relay-API-Konfiguration",
  "支持 OpenAI、CosyVoice、豆包TTS、FishSpeech 等兼容接口": "Unterstützt OpenAI-kompatible Schnittstellen wie CosyVoice, Doubao TTS und FishSpeech",
  "API 地址，如 https://api.openai.com/v1/audio/speech": "API-Adresse, z. B. https://api.openai.com/v1/audio/speech",
  "API Key (sk-...)，留空默认使用系统环境变量": "API Key (sk-...); leer lassen nutzt die Systemumgebungsvariable",
  "模型名称，如 tts-1 / cosyvoice-v1 / doubao-tts": "Modellname, z. B. tts-1 / cosyvoice-v1 / doubao-tts",
  "音色名（可选，照你的模型文档填，如 alloy / zh_female_1）": "Stimmenname (optional; laut deiner Modelldokumentation ausfüllen, z. B. alloy / zh_female_1)",
  "拉到 ": "Geladen: ",
  " 个音色": " Stimmen",
  "没拉到音色，手填就行": "Keine Stimmen geladen – trag einfach eine ein",
  "🔄 拉取音色列表": "🔄 Stimmliste abrufen",
  "已选音色：": "Ausgewählte Stimme: ",
  "🎧 实时试听与对讲调音 (Live Audition)": "🎧 Live-Probehören und Abstimmung (Live Audition)",
  "🎵 试听文案与声音测试": "🎵 Beispieltext und Klangtest",
  "输入试听文案...": "Beispieltext eingeben...",
  "正在生成并播报语音…": "Audio wird erzeugt und abgespielt…",
  "正在播报…": "Wird gesprochen…",
  "🎵 试听当前音色": "🎵 Aktuelle Stimme probehören",
  "已播放提示音": "Signalton abgespielt",
  "🔔 提示音": "🔔 Signalton",
  "已开麦收音": "Mikrofon ist an",
  "🎤 实时开麦": "🎤 Mikrofon live öffnen",
  "💡 提示：按蓝牙耳机播放/暂停键，或长按桌宠小鲸鱼悬浮球，也可一键唤醒语音对讲。": "💡 Tipp: Drücke Play/Pause am Bluetooth-Headset oder halte den 小鲸鱼悬浮球 des Desktop-Pets gedrückt, um den Sprachmodus mit einem Griff zu wecken.",
  "智能生活助理": "Intelligenter Lebensassistent",
  "全自动无感感知：短信/通知验证码自动提取写入剪贴板、微信/支付宝/银行动账自动记账、快递取件码聚合与定时任务调度。": "Vollautomatische Erkennung: Bestätigungscodes aus SMS/Benachrichtigungen werden automatisch in die Zwischenablage übernommen, WeChat-/Alipay-/Bankbewegungen automatisch gebucht, Abholcodes für Pakete gesammelt und Aufgaben zeitgesteuert geplant.",
  "生活助理守护进程：运行中": "Lebensassistent-Dienst: läuft",
  "生活助理守护进程：未运行": "Lebensassistent-Dienst: läuft nicht",
  "正在实时监听系统通知流，自动提取验证码、记账与包裹": "Hört in Echtzeit den Systembenachrichtigungen zu und übernimmt Codes, Buchungen und Pakete automatisch",
  "启动后可在后台自动感知通知并写入剪贴板与记账数据库": "Nach dem Start erkennt er Benachrichtigungen im Hintergrund und schreibt sie in die Zwischenablage und die Buchungsdatenbank",
  "正在重启守护进程…": "Dienst wird neu gestartet…",
  "重启": "Neu starten",
  "已停止守护进程": "Dienst gestoppt",
  "停止": "Stoppen",
  "正在启动守护进程…": "Dienst wird gestartet…",
  "启动守护": "Dienst starten",
  "🌟 情境模式与每日简报": "🌟 Kontextmodi und tägliche Briefings",
  "正在生成晨间生活早报…": "Morgenbriefing wird erstellt…",
  "早报已生成并推送系统通知": "Morgenbriefing erstellt und als Systembenachrichtigung gesendet",
  "☀️ 晨间早报": "☀️ Morgenbriefing",
  "正在生成晚间收支复盘…": "Abendrückblick wird erstellt…",
  "复盘已生成并推送系统通知": "Rückblick erstellt und als Systembenachrichtigung gesendet",
  "🌙 晚间复盘": "🌙 Abendrückblick",
  "早晨汇总包裹与记账预算，夜间复盘今日开销流水与未取提醒": "Morgens Pakete und Buchungsbudget zusammenfassen, abends die heutigen Ausgaben und offenen Abholungen durchgehen",
  "📦 待取快递包裹 (": "📦 Pakete zur Abholung (",
  "件)": ")",
  "正在扫描历史通知…": "Vergangene Benachrichtigungen werden durchsucht…",
  "扫描通知": "Benachrichtigungen durchsuchen",
  "🎉 暂无待取包裹，所有快递都已取完！": "🎉 Keine Pakete offen – alles ist abgeholt!",
  "快递": "Paket",
  "快递驿站/柜": "Paketstation / Paketfach",
  "已标记取件完成": "Als abgeholt markiert",
  "已取": "Abgeholt",
  "💰 今日记账与消费流水": "💰 Heutige Buchungen und Ausgaben",
  "支出: ": "Ausgaben: ",
  "  收入: ": "  Einnahmen: ",
  "账户余额：": "Kontostand: ",
  "账户": "Konto",
  "本月净收入 ": "Netto-Einnahmen diesen Monat ",
  "本月净支出 ": "Netto-Ausgaben diesen Monat ",
  " · 支出 ¥": " · Ausgaben ¥",
  " / 收入 ¥": " / Einnahmen ¥",
  "今日暂无新记账记录。收到微信/支付宝/银行支付通知时将自动记账。": "Heute noch keine neuen Buchungen. Bei Zahlungsbenachrichtigungen von WeChat/Alipay/Banken wird automatisch gebucht.",
  "今日还有 ": "Heute außerdem: ",
  " 笔未显示（进「全部账目」看）": " weitere Buchungen ausgeblendet (in „Alle Buchungen“ ansehen)",
  "全部账目（共 ": "Alle Buchungen (gesamt ",
  " 笔）›": " Buchungen) ›",
  "📱 最近验证码": "📱 Letzte Codes",
  "收到自动复制进剪贴板": "Wird beim Empfang automatisch in die Zwischenablage kopiert",
  "暂无最近验证码记录。": "Noch keine Codes vorhanden.",
  "短信验证码": "SMS-Code",
  "验证码已复制": "Code kopiert",
  "复制": "Kopieren",
  "⏰ 定时任务 (": "⏰ Geplante Aufgaben (",
  "项)": ")",
  "生活助理任务读取失败: ": "Lebensassistent-Aufgaben konnten nicht gelesen werden: ",
  "暂无等待触发的任务。": "Keine ausstehenden Aufgaben.",
  "App 闹钟": "App-Wecker",
  "生活助理": "Lebensassistent",
  "每天": "Täglich",
  "每 ": "Alle ",
  " 分钟": " Minuten",
  "一次性": "Einmalig",
  "等待触发": "Ausstehend",
  " · 下次: ": " · nächstes Mal: ",
  "正在执行生活助理任务…": "Lebensassistent-Aufgabe wird ausgeführt…",
  "立即执行": "Jetzt ausführen",
  "取消请求已提交": "Abbruch angefragt",
  "删除定时任务": "Geplante Aufgabe löschen",
  "确定删除 App 闹钟任务「": "App-Wecker-Aufgabe „",
  "」？会从任务列表里移除。注意：已经注册进系统的闹钟在老版本 App 上撤不掉，可能仍触发最后一次。": "“ löschen? Die Aufgabe wird aus der Liste entfernt. Achtung: Ein bereits im System registrierter Wecker lässt sich in älteren App-Versionen nicht zurückziehen und kann ein letztes Mal auslösen.",
  "确定永久删除生活助理任务「": "Lebensassistent-Aufgabe „",
  "」？删除后不会再触发，也无法从界面恢复。": "“ endgültig löschen? Die Aufgabe wird nie wieder ausgelöst und kann in der Oberfläche nicht wiederhergestellt werden.",
  "已删除任务: ": "Aufgabe gelöscht: ",
  "最近执行记录 (": "Letzte Ausführungen (",
  "暂无 App 闹钟执行记录。": "Noch keine App-Wecker-Ausführungen.",
  "取消 = 暂停（阻止后续触发，已开始的会继续）；删除 = 从列表永久移除。App 闹钟任务的登记行会被清掉，但老版本 App 里已注册进系统的闹钟撤不掉，可能仍触发最后一次。": "Abbrechen = pausieren (blockiert künftige Auslösungen; bereits gestartete laufen weiter); Löschen = dauerhaft aus der Liste entfernen. Die Registrierungszeile der App-Wecker-Aufgabe wird gelöscht, aber ein in älteren App-Versionen bereits im System registrierter Wecker lässt sich nicht zurückziehen und kann noch ein letztes Mal auslösen.",
  "系统权限": "Systemberechtigungen",
 "本地知识库": "Lokale Wissensdatenbank",
 "局域网协同": "LAN-Zusammenarbeit",
 "本地知识库与全域检索": "Lokale Wissensdatenbank und globale Suche",
  "零 Token 开销端侧语义检索：全域扫描手机 Download / Documents 目录文档，支持随时快速剪藏笔记并实时构建倒排索引。": "Semantische Suche auf dem Gerät ohne Token-Kosten: durchsucht alle Dokumente unter Download / Documents auf dem Handy und unterstützt schnelle Notiz-Clips, die in Echtzeit einen invertierten Index aufbauen.",
  "🔍 本地全域秒级检索": "🔍 Lokale Sofortsuche über alles",
  "输入问题、代码关键词或文档标题...": "Frage, Codestichwort oder Dokumenttitel eingeben...",
  "检索中…": "Wird gesucht…",
  "搜索": "Suchen",
  "未找到相关匹配段落。": "Keine passenden Textstellen gefunden.",
  "📝 随手剪藏 (Quick Clip)": "📝 Schnell-Clip (Quick Clip)",
  "笔记/剪藏标题 (如: 关键配置备份)": "Notiz-/Clip-Titel (z. B. Sicherung der wichtigsten Einstellungen)",
  "粘贴网页摘录、代码片段或备忘事项...": "Webauszug, Codeausschnitt oder Notiz einfügen...",
  "剪藏成功并已自动建立索引！": "Clip gespeichert und automatisch indiziert!",
  "剪藏失败: ": "Clip fehlgeschlagen: ",
  "保存并索引": "Speichern und indizieren",
  "📚 已建索引库 (": "📚 Indizierte Bibliotheken (",
  " 个)": ")",
  "暂无已构建知识库。": "Noch keine Wissensdatenbank aufgebaut.",
  "文件: ": "Dateien: ",
  " 个 · 切片: ": " · Chunks: ",
  "局域网协同与隔空投送": "LAN-Zusammenarbeit und AirDrop",
  "局域网访问": "LAN-Zugriff",
  "已开启 · 引擎绑 ": "An · Engine gebunden an ",
  " · 同网段浏览器可直连": " · Browser im selben Subnetz können sich direkt verbinden",
  "已关闭 · 只有手机自己能打开。开启会重启引擎（几秒）": "Aus · nur das Handy selbst kann zugreifen. Einschalten startet die Engine neu (ein paar Sekunden)",
  "已开启，引擎重启中…": "Aktiviert, die Engine startet neu…",
  "已关闭局域网访问": "LAN-Zugriff deaktiviert",
  "操作失败": "Vorgang fehlgeschlagen",
  " · 带登录令牌，点开即用": " · mit Login-Token, öffnen und sofort nutzen",
  " · 无令牌，需手动带 token": " · kein Token, bitte manuell ergänzen",
  "令牌走明文 HTTP（同网段可嗅探），只在可信 Wi-Fi 下开启；不用时记得关掉。": "Der Token läuft über unverschlüsseltes HTTP (im selben Subnetz abhörbar); schalte das nur in vertrauenswürdigem WLAN ein und wieder aus, wenn du es nicht brauchst.",
  "🌐 局域网访问地址": "🌐 LAN-Adresse",
  "未连接局域网 Wi-Fi。请连接同一 Wi-Fi 后刷新。": "Nicht mit einem LAN-WLAN verbunden. Verbinde dich mit demselben WLAN und aktualisiere.",
  " · 电脑浏览器直接打开": " · im Desktop-Browser direkt öffnen",
  "📋 跨设备双向剪贴板": "📋 Geräteübergreifende Zwei-Wege-Zwischenablage",
  "输入文本推送至手机剪贴板...": "Text eingeben, um ihn in die Handy-Zwischenablage zu schicken...",
  "当前手机剪贴板: ": "Aktuelle Handy-Zwischenablage: ",
  "空": "leer",
  "已同步推送到手机剪贴板": "In die Handy-Zwischenablage übertragen",
  "推送到手机": "Ans Handy senden",
  "📦 隔空投送文件箱 (": "📦 AirDrop-Dateibox (",
  "暂无投送文件。电脑端可通过 /lan-mesh 接口快速投送文件至手机。": "Keine Dateien übertragen. Vom Computer aus kannst du Dateien über die Schnittstelle /lan-mesh schnell ans Handy senden.",
  "日志": "Logs",
  "「查看」直接看末尾 200 行；「分享」调用系统分享（QQ / 微信 / 邮件…都能选），正文里带完整日志路径与末尾 400 行。日志会随使用不断追加，太长不好读时可「清空日志」。": "„Anzeigen“ zeigt direkt die letzten 200 Zeilen; „Teilen“ öffnet das System-Teilen-Menü (QQ / WeChat / E-Mail …), der Text enthält den vollständigen Log-Pfad und die letzten 400 Zeilen. Das Log wächst mit der Nutzung; wird es zu unübersichtlich, nutze „Log leeren“.",
  "查看日志": "Log anzeigen",
  "分享": "Teilen",
  "清空日志": "Log leeren",
  "\\n\\n清空不影响正在运行的引擎，之后的新日志会继续正常写入。": "\\n\\nDas Leeren beeinflusst die laufende Engine nicht; neue Logzeilen werden weiter normal geschrieben.",
  "日志已清空": "Log geleert",
  "运行环境": "Laufzeitumgebung",
  "重新解压": "Neu entpacken",
  "会覆盖内部运行环境与内核树（会话 / 凭证 / 设置都在 dshhome，不受影响）。继续？": "Überschreibt die interne Laufzeitumgebung und den Kernel-Baum (Sitzungen / Zugangsdaten / Einstellungen liegen in dshhome und bleiben unberührt). Fortfahren?",
  "正在重新解压…": "Wird neu entpackt…",
  "解压中…": "Wird entpackt…",
  "解压文件": "Dateien entpacken",
  "当前会话会被中断一会儿，界面会自己连回来。": "Die aktuelle Sitzung wird kurz unterbrochen; die Oberfläche verbindet sich von selbst wieder.",
  "停止引擎": "Engine stoppen",
  "停止后这个设置页也会跟着断开，需要重新启动引擎。": "Nach dem Stoppen wird auch diese Einstellungsseite getrennt; starte die Engine dann neu.",
  "正在停止引擎…": "Engine wird gestoppt…",
  "启动中…": "Wird gestartet…",
  "启动引擎": "Engine starten",
  "运行中": "Läuft",
  "端口": "Port",
  "引擎与维护": "Engine und Wartung",
  "引擎状态每 2 秒自动刷新。端口、重新检测和内核版本在「安卓壳设置」里。": "Der Engine-Status wird alle 2 Sekunden automatisch aktualisiert. Port, erneute Prüfung und Kernel-Version findest du in den „Android-Shell-Einstellungen“.",
  "通知历史": "Benachrichtigungsverlauf",
  "查看最近 100 条 AI 通知的完整内容": "Vollständigen Inhalt der letzten 100 KI-Benachrichtigungen ansehen",
  "查看": "Anzeigen",
  "暂无通知": "Noch keine Benachrichtigungen",
  "读取通知历史失败：": "Benachrichtigungsverlauf konnte nicht gelesen werden: ",
  "（无标题）": "(ohne Titel)",
  "救援": "Rettung",
  "安全模式：已开启": "Sicherer Modus: an",
  "安全模式": "Sicherer Modus",
  "退出安全模式": "Sicheren Modus verlassen",
  "安全模式启动": "Im sicheren Modus starten",
  "会把旁置的用户层还回去，并重启引擎。": "Legt die beiseitegelegte Benutzerebene zurück und startet die Engine neu.",
  "会旁置 profile 的用户层，用出厂配置启动引擎（会话 / 凭证 / 设置都还在）。": "Legt die Benutzerebene des Profils beiseite und startet die Engine mit der Werkseinstellung (Sitzungen / Zugangsdaten / Einstellungen bleiben erhalten).",
  "正在退出安全模式…": "Sicherer Modus wird verlassen…",
  "正在进入安全模式…": "Sicherer Modus wird gestartet…",
  "导出全部数据": "Alle Daten exportieren",
  "把 dshhome（会话/凭证/设置）打包至 DSH_Backups": "dshhome (Sitzungen/Zugangsdaten/Einstellungen) nach DSH_Backups packen",
  "导出": "Exportieren",
  "从备份导入还原": "Aus Sicherung wiederherstellen",
  "选择之前导出的 zip 压缩包，还原 dshhome": "Wähle ein zuvor exportiertes Zip-Archiv, um dshhome wiederherzustellen",
  "选择文件": "Datei auswählen",
  "从时光机快照还原": "Aus Zeitmaschinen-Snapshot wiederherstellen",
  "选择时光机生成的 .dshbackup，还原全站资产（记忆 / 会话 / 配置）": "Wähle ein von der Zeitmaschine erzeugtes .dshbackup, um alle Daten wiederherzustellen (Gedächtnis / Sitzungen / Konfiguration)",
  "备份与恢复": "Sicherung und Wiederherstellung",
  "导出 / 导入 dshhome，或从时光机快照还原全站资产": "dshhome exportieren / importieren oder alle Daten aus einem Zeitmaschinen-Snapshot wiederherstellen",
  "导出的是 dshhome（会话 / 凭证 / 设置）。导入与快照还原会覆盖同名内容，动手前先导一份现在的。": "Exportiert wird dshhome (Sitzungen / Zugangsdaten / Einstellungen). Import und Snapshot-Wiederherstellung überschreiben gleichnamige Inhalte – exportiere vorher eine Kopie des aktuellen Stands.",
  "会用压缩包里的 dshhome 覆盖现在这份（会话 / 凭证 / 设置）。继续？": "Überschreibt das aktuelle dshhome (Sitzungen / Zugangsdaten / Einstellungen) mit dem aus dem Archiv. Fortfahren?",
  "会覆盖记忆库、会话与配置。继续？": "Überschreibt Gedächtnis-Datenbank, Sitzungen und Konfiguration. Fortfahren?",
  "正在还原…": "Wird wiederhergestellt…",
  "运行": "Laufzeit",
  "恢复": "Wiederherstellung",
  "内核与环境": "Kernel und Umgebung",
  "关于": "Über",
  "知识库": "Wissensdatenbank",
  "权限": "Berechtigungen",
  "语音": "Sprache",
  "局域网": "LAN",
  "生活": "Leben",
  "账本": "Kassenbuch",
  "设置": "Einstellungen",
  "查看当前模型 · 按任务切换 · 调整思考深度": "Aktuelles Modell ansehen · je nach Aufgabe wechseln · Reasoning-Tiefe anpassen",
  "进入": "Öffnen",
  "验证码 · 待取快递 · 自动记账 · 定时任务": "Codes · abzuholende Pakete · automatisches Buchen · geplante Aufgaben",
  "守护中": "Aktiv",
  "未启动": "Nicht gestartet",
  "秒级全文搜索 · 随手剪藏 · 0 Token 端侧 RAG": "Sofort-Volltextsuche · Schnell-Clips · geräteinternes RAG ohne Token",
  " 个库": " Bibliotheken",
  "已就绪": "Bereit",
  "跨设备剪贴板双向同步 · 电脑文件秒传投送": "Zwei-Wege-Zwischenablage-Sync über Geräte · Sofortübertragung von Computerdateien",
  " 个IP": " IPs",
  "语音唤醒 · 多模型 TTS 音色 · 实时对讲调音": "Sprachaktivierung · TTS-Stimmen mehrerer Modelle · Live-Abstimmung für Gegensprechen",
  "已开启": "An",
  "已配置": "Konfiguriert",
  "存储 · 通知 · 悬浮窗 · 电池 · root · Shizuku · 无障碍": "Speicher · Benachrichtigungen · Overlay · Akku · root · Shizuku · Bedienungshilfen",
  "关掉用不到的，省上下文": "Schalte ab, was du nicht brauchst – das spart Kontext",
  "在手机上自己编译 / 打包 / 签名（可选，约 193MB）": "Auf dem Handy selbst kompilieren / paketieren / signieren (optional, ca. 193 MB)",
  "时光机全站备份": "Zeitmaschinen-Gesamtsicherung",
  "一键打包记忆库、历史会话与配置": "Gedächtnis-Datenbank, Sitzungsverlauf und Konfiguration mit einem Tipp packen",
  "立即备份": "Jetzt sichern",
  "界面主题": "Design",
  "跟随系统": "System folgen",
  "浅色": "Hell",
  "深色": "Dunkel",
  "检查更新": "Nach Updates suchen",
  "安卓壳设置": "Android-Shell-Einstellungen",
  "引擎端口 · 版本与内核信息": "Engine-Port · Version und Kernel-Informationen",
  "当前版本 ": "Aktuelle Version ",
  "检查": "Prüfen",
  "QQ 交流群": "QQ-Gruppe",
  "群号 1050918023 · 装不上、想问两句都可以来": "Gruppe 1050918023 · komm vorbei, wenn die Installation klemmt oder du Fragen hast",
  "正在打开 QQ 群…": "QQ-Gruppe wird geöffnet…",
  "群号 1050918023，复制到 QQ 里搜索即可": "Gruppe 1050918023 – kopiere die Nummer und suche in QQ danach",
  "加入": "Beitreten",
  "开源主页与 Star 支持": "Open-Source-Seite und Star-Unterstützung",
  "欢迎前往 GitHub 给作者点一颗 ⭐ 支持！": "Gib dem Autor auf GitHub einen ⭐, um ihn zu unterstützen!",
  "正在打开 GitHub 开源主页…": "GitHub-Open-Source-Seite wird geöffnet…",
  "去 Star ⭐": "Zum Star ⭐",
  "覆盖安装后需要重新解压；平时只用到「启动引擎」。": "Nach einer Überinstallation musst du neu entpacken; im Alltag brauchst du nur „Engine starten“.",
  "需要在更新后的安卓 App 内使用": "Muss in der aktualisierten Android-App verwendet werden",
  "无效附件大小": "Ungültige Anhangsgröße",
  "分享附件总量超过 32MB": "Geteilte Anhänge überschreiten insgesamt 32 MB",
  "附件分块不完整": "Anhangsblöcke unvollständig",
  "附件长度不匹配": "Anhangslänge stimmt nicht überein",
  "草稿暂时不可编辑，请稍后重试": "Der Entwurf kann gerade nicht bearbeitet werden; versuch es später erneut",
  "草稿已改变，请重新选择加入草稿": "Der Entwurf hat sich geändert; wähle erneut „Zum Entwurf hinzufügen“",
  "听写已加入草稿": "Diktat zum Entwurf hinzugefügt",
  "草稿已改变，转写已保留，可手动加入": "Der Entwurf hat sich geändert; die Transkription bleibt erhalten und kann manuell hinzugefügt werden",
  "未识别到内容": "Nichts erkannt",
  "听写已取消": "Diktat abgebrochen",
  "自动挂载失败：": "Automatisches Einhängen fehlgeschlagen: ",
  "，可点「加入草稿」": "; du kannst auf „Zum Entwurf hinzufügen“ tippen",
  "App 没响应，等两秒再点一次。": "Die App reagiert nicht; warte zwei Sekunden und tippe noch einmal.",
  "root / Shizuku 二选一即可（root 优先）。root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；设备没 root 时这一项显示「本机无 root」。": "root oder Shizuku reicht (root wird bevorzugt). root kannst nur du dieser App in einem Root-Manager (Magisk / KernelSU) erteilen; auf einem Gerät ohne root zeigt dieser Punkt „kein root auf diesem Gerät“.",
  "内核就是引擎跑的那棵 node 包（bin.js + node_modules），随 APK 一起出厂，不经任何替换。": "Der Kernel ist das Node-Paket, das die Engine ausführt (bin.js + node_modules). Es wird mit der APK ausgeliefert und nie ersetzt.",
  "介绍": "Über diese App",
  "开源说明": "Open Source",
  "问题自查": "Probleme selbst prüfen",
  "插件开关": "Plugin-Schalter",
  "关掉的插件不加载，改完重启引擎生效": "Deaktivierte Plugins werden nicht geladen; Änderungen wirken nach einem Neustart der Engine",
  "这个 App 是什么、里面有什么、占多少空间": "Was diese App ist, was sie enthält und wie viel Platz sie braucht",
  "MIT 为主，虚拟屏那部分来自 Operit": "Überwiegend MIT; der Teil für den virtuellen Bildschirm stammt von Operit",
  "起不来、装不上、权限没反应，先看这里": "Startet nicht, lässt sich nicht installieren, Berechtigungen reagieren nicht – schau zuerst hier",
  "正在用浏览器打开…": "Wird im Browser geöffnet…",
  "把电脑上的 DeepSeek Harness 整个搬进安卓：引擎、会话、插件、技能、记忆都在本机跑，不依赖电脑，也不是网页套壳。": "Das DeepSeek Harness vom Computer komplett auf Android gebracht: Engine, Sitzungen, Plugins, Skills und Gedächtnis laufen alle auf diesem Handy. Kein Computer nötig, und keine als App verpackte Webseite.",
  "里面有什么": "Was drin ist",
  "和电脑版 DSH 的关系": "Beziehung zur Desktop-Version von DSH",
  "内核是同一套 @deepseek-ai/dsh，能力对齐；差别在壳 —— 手机上多了无障碍、通知、NFC、悬浮球、虚拟屏这些「系统级手脚」，也多了对应的权限要你给。": "Der Kernel ist dasselbe @deepseek-ai/dsh, die Fähigkeiten sind gleich. Der Unterschied liegt in der Shell: Auf dem Handy kommen Bedienungshilfen, Benachrichtigungen, NFC, der Floating-Ball und der virtuelle Bildschirm als systemnahe Funktionen hinzu – samt der dazugehörigen Berechtigungen, die du erteilen musst.",
  "体积与占用": "Größe und Speicherbedarf",
  "安装包约 117 MB；安装后应用数据约 0.6 GB（运行时 + 引擎 + 会话）；构建环境另外按需下载，约 193 MB、解压后约 340 MB。不需要 root，只有虚拟屏这类特权能力才要 root 或 Shizuku。": "Die APK ist ca. 117 MB groß; nach der Installation belegen die App-Daten ca. 0,6 GB (Laufzeit + Engine + Sitzungen). Die Build-Umgebung wird bei Bedarf separat geladen: ca. 193 MB, entpackt ca. 340 MB. root ist nicht nötig – nur privilegierte Funktionen wie der virtuelle Bildschirm brauchen root oder Shizuku.",
  "数据在哪": "Wo die Daten liegen",
  "全部在应用私有目录里，卸载即清空 —— 所以升级请覆盖安装，不要卸载重装。要挪机器或怕出事，用「恢复 → 备份与恢复」导出成单个文件。": "Alles liegt im privaten App-Verzeichnis und wird beim Deinstallieren gelöscht – aktualisiere deshalb per Überinstallation und deinstalliere dafür nicht zuerst. Wenn du das Gerät wechselst oder auf Nummer sicher gehen willst, exportiere alles über „Wiederherstellung → Sicherung und Wiederherstellung“ als einzelne Datei.",
  "本仓库整体是 MIT：你可以自由使用、修改、再发布，保留版权声明与许可原文即可。": "Das Repository als Ganzes steht unter MIT: Du darfst es frei nutzen, ändern und erneut veröffentlichen – behalte einfach den Urheberrechtshinweis und den Lizenztext bei.",
  "本仓库主体": "Der Hauptteil des Repositorys",
  "App 外壳、四个自研插件、随包技能、补丁面、构建脚本与文档 —— MIT License，Copyright (c) 2026 zhou-gu24。": "Die App-Shell, die vier selbst entwickelten Plugins, mitgelieferte Skills, die Patch-Fläche, Build-Skripte und Dokumentation – MIT License, Copyright (c) 2026 zhou-gu24.",
  "虚拟屏（vscreen）": "Virtueller Bildschirm (vscreen)",
  "这一块移植自 Operit 的 shower 模块，按 LGPL-3.0 分发。改它的文件要沿用 LGPL-3.0 并保留原始声明；仓库其余部分不受影响，不必跟着开源。本仓库本身就是它的完整对应源码，随时可以取下来自己编译。": "Dieser Teil wurde aus Operits shower-Modul portiert und steht unter LGPL-3.0. Wenn du diese Dateien änderst, müssen sie unter LGPL-3.0 bleiben und die ursprünglichen Hinweise erhalten bleiben; der Rest des Repositorys ist nicht betroffen und muss die Lizenz nicht übernehmen. Dieses Repository ist selbst der vollständige entsprechende Quellcode – du kannst ihn jederzeit herunterladen und selbst bauen.",
  "上游与依赖": "Upstream und Abhängigkeiten",
  "旧安卓壳与适配层": "Alte Android-Shell und Anpassungsschicht",
  "旧版安卓壳与适配层来自 woaiys3 的 deepseek-harness-android-app（MIT License，Copyright (c) 2026 woaiys3）这份早期 DSH 安卓移植：壳骨架（WebView + Service 结构、payload 打包、权限引导）与当时的安卓适配都出自那份代码，本项目早期也在其上做过补丁与增强；此后旧壳与旧适配层一直没再专门优化。": "Die alte Android-Shell und die Anpassungsschicht stammen aus dem frühen DSH-Android-Port deepseek-harness-android-app von woaiys3 (MIT License, Copyright (c) 2026 woaiys3): Das Shell-Grundgerüst (WebView + Service-Struktur, Payload-Paketierung, Berechtigungseinrichtung) und die damalige Android-Anpassung kommen aus diesem Code; dieses Projekt hat in seinen frühen Tagen ebenfalls Patches und Verbesserungen darauf aufgesetzt. Danach wurden die alte Shell und die alte Anpassungsschicht nicht mehr gezielt gepflegt.",
  "当前的壳与适配层（已重构）": "Aktuelle Shell und Anpassungsschicht (neu aufgebaut)",
  "现在的安卓壳（shell-v2）与适配层（统一的系统桥，图像、文件锁、PTY、ripgrep 与平台桥）已重构：壳核心、系统桥与平台桥都是新写的实现，不再沿用旧壳的 MainActivity；旧壳（v118）冻结只读、仅作历史参照，不参与当前版本的发货。旧骨架的 MIT 版权与许可声明保留在 LICENSE / THIRD_PARTY_NOTICES 和本节中。": "Die aktuelle Android-Shell (shell-v2) und die Anpassungsschicht (eine einheitliche Systembrücke für Grafiken, Dateisperren, PTY, ripgrep und Plattformbrücken) wurden neu aufgebaut: Shell-Kern, Systembrücke und Plattformbrücken sind neue Implementierungen und nutzen nicht mehr die MainActivity der alten Shell. Die alte Shell (v118) ist eingefroren und schreibgeschützt, dient nur als historische Referenz und wird mit der aktuellen Version nicht mehr ausgeliefert. Die MIT-Urheberrechts- und Lizenzhinweise des alten Grundgerüsts bleiben in LICENSE / THIRD_PARTY_NOTICES und in diesem Abschnitt erhalten.",
  "引擎内核是 @deepseek-ai/dsh，版权归 DeepSeek，本项目不对它主张任何权利；Shizuku 走 Apache-2.0；APK 内的 Node 运行时与 npm 依赖各归原许可。": "Der Engine-Kernel ist @deepseek-ai/dsh, das Urheberrecht liegt bei DeepSeek; dieses Projekt erhebt keine Ansprüche darauf. Shizuku steht unter Apache-2.0; die gebündelte Node-Laufzeit und die npm-Abhängigkeiten in der APK behalten ihre eigenen Lizenzen.",
  "随包技能": "Mitgelieferte Skills",
  "部分技能的交互与原型思路借鉴自 DSH 与开源社区的创作者，针对安卓端重写过，不是原样搬运。": "Einige Skills haben ihre Interaktionsgestaltung und Prototyp-Ideen von DSH und Open-Source-Autoren übernommen und wurden für Android neu geschrieben, statt sie eins zu eins zu übernehmen.",
  "看 LICENSE": "LICENSE lesen",
  "看第三方声明": "Drittanbieterhinweise lesen",
  "下面按「最常见、最容易自己解决」排序。真解决不了，把版本号、机型、Android 版本、复现步骤和日志带上，去群里或 Issue 说。": "Im Folgenden nach „am häufigsten, am einfachsten selbst zu lösen“ sortiert. Wenn es wirklich nicht weitergeht, bring Versionsnummer, Gerätemodell, Android-Version, Schritte zum Nachstellen und das Log mit in die Gruppe oder in ein Issue.",
  "引擎起不来 / 一直转圈": "Engine startet nicht / dreht sich endlos",
  "首次启动在解压运行时（几百 MB），视机型 1–3 分钟，先给它时间。反复失败看「恢复 → 安全模式」：它会旁置坏掉的配置、不动你的数据，通常能救回来。曾经装过插件把配置写坏的，基本都在这一步好。": "Beim ersten Start wird die Laufzeit entpackt (mehrere hundert MB), je nach Gerät dauert das 1–3 Minuten – gib ihr Zeit. Wenn es wiederholt scheitert, schau unter „Wiederherstellung → Sicherer Modus“: Er legt die kaputte Konfiguration beiseite, ohne deine Daten anzutasten, und holt das oft zurück. Wer Plugins installiert hatte, die die Konfiguration zerstört haben, wird hier meist fündig.",
  "装不上 / 覆盖安装失败": "Lässt sich nicht installieren / Überinstallation schlägt fehl",
  "报 UPDATE_INCOMPATIBLE 说明手机上已有签名不同的同名包（官方原版、别人的包、或你自己出的包），不是故障。⛔ 先别卸载：先「恢复 → 备份与恢复」导出全部数据，再决定。报 VERSION_DOWNGRADE 是要装的版本更低，换新版本或先备份再卸载。解析包错误一般是下载不完整，重下并核对 SHA-256。": "UPDATE_INCOMPATIBLE bedeutet, dass auf dem Handy bereits eine gleichnamige App mit anderer Signatur installiert ist (die offizielle Version, der Build von jemand anderem oder dein eigener) – das ist kein Fehler. ⛔ Deinstalliere noch nicht: Exportiere zuerst alle Daten über „Wiederherstellung → Sicherung und Wiederherstellung“ und entscheide dann. VERSION_DOWNGRADE bedeutet, dass die zu installierende Version älter ist; nimm eine neuere Version oder sichere zuerst und deinstalliere dann. Ein Paket-Parsingfehler heißt meist, dass der Download unvollständig war – lade erneut herunter und prüfe SHA-256.",
  "root / Shizuku 显示未授权": "root / Shizuku meldet nicht autorisiert",
  "root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；没 root 的设备这一项会写「本机无 root」。Shizuku 要在 Shizuku 应用里授权本应用，并且每次重启后重新启动 Shizuku 服务。两个都没有也能聊天，只是特权类功能不可用。": "root kannst nur du dieser App in einem Root-Manager (Magisk / KernelSU) erteilen; auf Geräten ohne root steht hier „kein root auf diesem Gerät“. Shizuku muss dieser App in der Shizuku-App autorisiert werden, und der Shizuku-Dienst muss nach jedem Neustart wieder gestartet werden. Chatten geht auch ohne beides – nur die privilegierten Funktionen sind dann nicht verfügbar.",
  "想自己出包": "Eigenes Paket bauen",
  "先装「自建环境」（主包不含，约 193MB 下载 / 解压后约 340MB）。装完你在对话里说一句「出个包」就行，编译、打包、签名、装机我全在这台手机上做完，不用你敲命令。": "Installiere zuerst die „Selbstbau-Umgebung“ (nicht im Hauptpaket; ca. 193 MB Download / ca. 340 MB entpackt). Danach sagst du im Chat einfach „Bau ein Paket“ – Kompilieren, Paketieren, Signieren und Installieren mache ich komplett auf diesem Handy, du musst keine Befehle tippen.",
  "看常见问题": "FAQ lesen",
  "看自建环境与出包": "Selbstbau-Umgebung und Paketbau ansehen",
  "版本与更新": "Version und Updates",
  "说明": "Über diese App",
  "反馈": "Feedback",
  "版本、开源说明、常见问题与反馈": "Version, Open-Source-Hinweise, FAQ und Feedback",
  "备份与迁移": "Sicherung und Migration",
  "一键打包全部（含记忆库与会话），或从备份整体还原": "Alles mit einem Tipp packen (Gedächtnis und Sitzungen inklusive) oder aus einer Sicherung komplett wiederherstellen",
  "一次打包全部：记忆库、所有会话、模型通道、账号凭据、技能与工具，存到 Download/DSH_Backups。还原前会自动先存一份当前状态。": "Einmal alles packen: Gedächtnis-Datenbank, alle Sitzungen, Modellkanäle, Konto-Zugangsdaten, Skills und Werkzeuge – gespeichert in Download/DSH_Backups. Vor jeder Wiederherstellung wird automatisch eine Sicherung des aktuellen Stands angelegt.",
  "备份与还原": "Sicherung und Wiederherstellung",
  "一键备份全部": "Alles mit einem Tipp sichern",
  "记忆库 + 历史会话 + 全部配置，打成一个 .dshbackup": "Gedächtnis-Datenbank + Sitzungsverlauf + gesamte Konfiguration, gepackt in eine .dshbackup-Datei",
  "一键还原": "Alles mit einem Tipp wiederherstellen",
  "选 .dshbackup，整体覆盖记忆库、会话与配置": "Wähle ein .dshbackup, um Gedächtnis-Datenbank, Sitzungen und Konfiguration komplett zu überschreiben",
  "会用备份里的记忆库、所有会话与配置覆盖现在这份。还原前会先自动存一份当前状态。继续？": "Überschreibt den aktuellen Stand mit der Gedächtnis-Datenbank, allen Sitzungen und der Konfiguration aus der Sicherung. Vorher wird automatisch der aktuelle Zustand gesichert. Fortfahren?",
  "导入旧备份": "Alte Sicherung importieren",
  "选择旧版导出的 zip 压缩包，还原 dshhome": "Wähle ein von der älteren Version exportiertes Zip-Archiv, um dshhome wiederherzustellen",
  "只有旧版导出的 zip 才走这里。旧格式不含记忆库，要连记忆一起备份，用上面的「一键备份全部」。": "Nur von älteren Versionen exportierte Zips gehören hierhin. Das alte Format enthält keine Gedächtnis-Datenbank; um das Gedächtnis mitzusichern, nutze oben „Alles mit einem Tipp sichern“.",
  "用出厂配置启动引擎：会话、凭证、设置都还在，只把 profile 的用户层旁置。怀疑是自己改坏了的时候，先在这儿进一次，能起来就说明问题在配置里。": "Startet die Engine mit der Werkseinstellung: Sitzungen, Zugangsdaten und Einstellungen bleiben erhalten, nur die Benutzerebene des Profils wird beiseitegelegt. Wenn du vermutest, dass du selbst etwas kaputt gemacht hast, probier es zuerst hier – startet sie, liegt das Problem in der Konfiguration.",
  "这套工具是给我用的，你不用自己敲命令。装上之后，你在对话里说一句「出个包」或者「重新打一版」，我就自己编译、打包、签名、装机 —— 全程在这台手机上，不碰电脑。": "Diese Werkzeuge sind für mich gedacht; du musst keine Befehle tippen. Sag nach der Installation im Chat einfach „Bau ein Paket“ oder „Baue eine neue Version“ – dann kompiliere, paketiere, signiere und installiere ich selbst, komplett auf diesem Handy, ohne Computer.",
  "装上的是什么": "Was installiert wird",
  "下载 193MB，解压 340MB": "193 MB Download, 340 MB entpackt",
  "三个分卷，整包 201,977,543 字节；解压出来 1999 个条目、339MB。不装也能用 App，只是不能在这台手机上出包。": "Drei Teilarchive, zusammen 201.977.543 Bytes; entpackt ergeben sich 1999 Einträge und 339 MB. Die App funktioniert auch ohne; du kannst auf diesem Handy dann nur keine Pakete bauen.",
  "这台机器上现在约 1.7GB": "Auf diesem Handy aktuell ca. 1,7 GB",
  "比解压出来的多出约 1.4GB，都是解压之后才用 apk add 补装的：chromium 240MB、tesseract 语言包 65MB、中日韩字体 92MB、gcc 和 python 各几十兆。出包本身只要 JDK 和那套工具链，补装的是别的活要用的。": "Das sind etwa 1,4 GB mehr als die entpackte Größe; nachträglich wurden per apk add installiert: chromium 240 MB, tesseract-Sprachdaten 65 MB, CJK-Schriften 92 MB, gcc und python je einige zehn Megabyte. Für den Paketbau selbst brauchst du nur das JDK und die Toolchain; die Zusatzpakete sind für andere Arbeiten.",
  "一个 Alpine 加一套安卓工具链": "Ein Alpine plus eine Android-Toolchain",
  "Alpine 里带 OpenJDK 17 负责编译；工具链是 android.jar 和 d8 负责打包、apksigner 负责签名。都是出包那几步要用的东西。": "Alpine bringt OpenJDK 17 zum Kompilieren mit; zur Toolchain gehören android.jar und d8 fürs Paketieren und apksigner fürs Signieren. All das brauchst du für die Paketbauschritte.",
  "⚠️ 解压必须落在内部存储：Alpine 里有九百多个符号链接，/sdcard 是 FUSE，存不了符号链接，放上去全变坏链接。下载好的分卷放在手机存储的 DeepSeekHarness/buildenv，卸载 App 也不会丢；解压出来的在 App 私有目录，卸载才清 —— 所以重装之后不用重新下载，重新解压一次就行。": "⚠️ Das Entpacken muss auf internem Speicher landen: Alpine enthält über neunhundert Symlinks, und /sdcard ist FUSE, das keine Symlinks speichern kann – dort werden alle Links kaputt. Die heruntergeladenen Teilarchive liegen im Handyspeicher unter DeepSeekHarness/buildenv und gehen beim Deinstallieren der App nicht verloren; das Entpackte liegt im privaten App-Verzeichnis und wird erst beim Deinstallieren gelöscht – nach einer Neuinstallation musst du also nicht erneut herunterladen, sondern nur einmal neu entpacken.",
  "出包时会碰到的三件事": "Drei Dinge, die dir beim Paketbauen begegnen",
  "装机那一下，这个对话会断": "Beim Installieren bricht diese Unterhaltung ab",
  "覆盖安装会杀掉正在运行的 App，引擎跟着重启。所以在对话里让我出包时，最后一步我会先跟你说一声，不会闷头装。": "Eine Überinstallation beendet die laufende App, und die Engine startet mit ihr neu. Wenn du mich im Chat ein Paket bauen lässt, sage ich dir deshalb vor dem letzten Schritt Bescheid, statt stillschweigend zu installieren.",
  "自己用的包和发给别人的包不是同一把钥匙": "Dein eigenes Paket und ein Paket für andere nutzen nicht denselben Schlüssel",
  "你今天装的这份用装机钥匙，自建出来的包签同一把就能原地覆盖；发给别人的发行包必须用发行钥匙，签错了他只能卸载重装，数据全没。": "Die heute installierte Version ist mit dem Installationsschlüssel signiert; ein selbst gebautes Paket mit demselben Schlüssel überschreibt sie direkt. Ein Paket, das du weitergibst, muss mit dem Veröffentlichungsschlüssel signiert sein – bei falscher Signatur kann die Person nur deinstallieren und neu installieren und verliert alle Daten.",
  "版本号得显式写": "Die Versionsnummer muss ausdrücklich gesetzt werden",
  "不写就沿用骨架的旧版本号，比已装的那份低时系统会直接拒装，看起来像包坏了。": "Lässt du sie weg, bleibt die alte Versionsnummer des Grundgerüsts; ist sie niedriger als die installierte, lehnt das System die Installation direkt ab – das sieht aus wie ein kaputtes Paket.",
  "自己出一次包": "Selbst ein Paket bauen",
  "一条命令就够": "Ein Befehl reicht",
  "在源码目录里跑这行：编译 App 侧 Java、套 overlay、打包、写版本、签名、自检，全是它。两个环境变量自己填，版本号编码要比手机上已装的大。": "Führe dies im Quellverzeichnis aus: Es kompiliert das App-seitige Java, spielt das Overlay ein, packt, schreibt die Version, signiert und prüft sich selbst. Die zwei Umgebungsvariablen trägst du selbst ein; der Versionscode muss höher sein als der installierte.",
  "拆开跑也行": "Du kannst die Schritte auch einzeln ausführen",
  "想看清每一步就拆成下面几行。注意这里没带启动页那两个 asset：改过启动页的话，还是用上面那条命令。": "Wenn du jeden Schritt sehen willst, teile es in die folgenden Zeilen auf. Achtung: Hier fehlen die beiden Splashscreen-Assets – wenn du den Startbildschirm geändert hast, nutze weiterhin den Einzeiler oben.",
  "复制出包命令": "Befehle zum Paketbauen kopieren",
  "出包命令已复制": "Befehle zum Paketbauen kopiert",
  "复制没成功，手动选中上面那几行吧": "Kopieren fehlgeschlagen – markiere die Zeilen oben bitte manuell",
  "GitHub · 欢迎 Star 支持": "GitHub · Stars willkommen",
  "MIT 与第三方许可": "MIT- und Drittanbieterlizenzen",
  "一个内置的 Node 运行时加引擎内核，一个装技能的 dshhome 层，四个自研插件（设置二级页、虚拟屏、通知、文件），还有三十多个随包技能。数据都在应用私有目录，不占主屏可见空间。": "Eine eingebaute Node-Laufzeit plus Engine-Kernel, eine dshhome-Ebene für Skills, vier selbst entwickelte Plugins (Einstellungs-Unterseiten, virtueller Bildschirm, Benachrichtigungen, Dateien) und über dreißig mitgelieferte Skills. Alle Daten liegen im privaten App-Verzeichnis und belegen keinen sichtbaren Platz auf dem Startbildschirm.",
  "先关掉这一页再进来试试；还不行就重启 App。": "Schließe diese Seite und öffne sie erneut; wenn es immer noch nicht geht, starte die App neu.",
  "全部在应用私有目录里，卸载即清空 —— 所以升级请覆盖安装，不要卸载重装。要挪机器或怕出事，用「备份与迁移」导出成单个文件。": "Alles liegt im privaten App-Verzeichnis und wird beim Deinstallieren gelöscht – aktualisiere deshalb per Überinstallation und deinstalliere dafür nicht zuerst. Wenn du das Gerät wechselst oder auf Nummer sicher gehen willst, exportiere alles über „Sicherung und Migration“ als einzelne Datei.",
  "它通过手机壳的桥（dshshell）读取状态与执行动作；桌面浏览器里没有这条通道。": "Es liest Status und führt Aktionen über die Brücke der Handy-Shell (dshshell) aus; in einem Desktop-Browser gibt es diesen Kanal nicht.",
  "常见问题自查": "Fehlerbehebung",
  "应用": "App",
  "开源主页": "Quellcode-Repository",
  "报 UPDATE_INCOMPATIBLE 说明手机上已有签名不同的同名包（官方原版、别人的包、或你自己出的包），不是故障。先别卸载：先「备份与迁移」导出全部数据，再决定。报 VERSION_DOWNGRADE 是要装的版本更低，换新版本或先备份再卸载。解析包错误一般是下载不完整，重下并核对 SHA-256。": "UPDATE_INCOMPATIBLE bedeutet, dass auf dem Handy bereits eine gleichnamige App mit anderer Signatur installiert ist (die offizielle Version, der Build von jemand anderem oder dein eigener) – das ist kein Fehler. Deinstalliere noch nicht: Exportiere zuerst alle Daten über „Sicherung und Migration“ und entscheide dann. VERSION_DOWNGRADE bedeutet, dass die zu installierende Version älter ist; nimm eine neuere Version oder sichere zuerst und deinstalliere dann. Ein Parsing-Fehler des Pakets heißt meist, dass der Download unvollständig war – lade erneut herunter und prüfe SHA-256.",
  "支持": "Unterstützung",
  "设置页出错了": "Diese Einstellungsseite ist fehlgeschlagen",
  "说明类型": "Dokumenttyp",
  "这一页只在安卓应用内可用": "Diese Seite ist nur in der Android-App verfügbar",
  "这个 App 是什么": "Was diese App ist",
  "这个项目": "Dieses Projekt",
  "首次启动在解压运行时（几百 MB），视机型 1–3 分钟，先给它时间。反复失败看「安全模式」：它会旁置坏掉的配置、不动你的数据，通常能救回来。曾经装过插件把配置写坏的，基本都在这一步好。": "Beim ersten Start wird die Laufzeit entpackt (mehrere hundert MB), je nach Gerät dauert das 1–3 Minuten – gib ihr Zeit. Wenn es wiederholt scheitert, schau unter „Sicherer Modus“: Er legt die kaputte Konfiguration beiseite, ohne deine Daten anzutasten, und holt das oft zurück. Wer Plugins installiert hatte, die die Konfiguration zerstört haben, wird hier meist fündig.",
  " · 正在安装，请保持网络与前台。": " · Wird installiert; lass die App im Vordergrund und Netzwerk aktiv.",
  " · 装好立即生效，不用重启": " · wirkt sofort nach der Installation, kein Neustart nötig",
  " 项": " Einträge",
  " 项 · 本机不支持 ": " Einträge · auf diesem Gerät nicht unterstützt ",
  "待处理 ": "Ausstehend ",
  "待处理 {pending} 项 · 本机不支持 {blocked} 项": "{pending} ausstehend · {blocked} auf diesem Gerät nicht unterstützt",
  "AI 工作区": "KI-Arbeitsbereich",
  "API Key": "API Key",
  "API 地址": "API-Adresse",
  "docx / xlsx / pptx 的页面预览": "Seitenvorschau für docx / xlsx / pptx",
  "一个 .dshbackup 文件，打包记忆库、所有会话、模型通道、账号凭据、技能与工具。": "Eine .dshbackup-Datei mit Gedächtnis-Datenbank, allen Sitzungen, Modellrouten, Konto-Zugangsdaten, Skills und Werkzeugen.",
  "一口气说「小鲸鱼，帮我查天气」，连贯执行。": "Sag in einem Zug „小鲸鱼, wie ist das Wetter?“ – wird direkt ausgeführt.",
  "上一次": "Zurück",
  "下载": "Herunterladen",
  "下载中 ": "Wird heruntergeladen ",
  "下载约 48MB，解压后约 150MB": "ca. 48 MB Download, ca. 150 MB nach dem Entpacken",
  "不可用": "Nicht verfügbar",
  "今日支出与未取提醒": "Heutige Ausgaben und offene Abholungen",
  "今日记账": "Heutige Buchungen",
  "从备份文件还原": "Aus Sicherungsdatei wiederherstellen",
  "从旧版 zip 导入还原": "Aus altem Zip importieren und wiederherstellen",
  "旧版 zip 导入（已停用）": "Import alter Zips (deaktiviert)",
  "已停用：旧版 zip 不再支持导入还原，请使用上面的 .dshbackup 全站备份。": "Deaktiviert: Der Import alter Zips wird nicht mehr unterstützt; nutze oben die .dshbackup-Gesamtsicherung.",
  "只支持 .dshbackup 全站备份还原；旧版 zip 格式已不再支持导入。还原前都会自动先存一份当前状态。": "Nur die Wiederherstellung aus .dshbackup-Gesamtsicherungen wird unterstützt; der Import des alten Zip-Formats ist nicht mehr möglich. Vor jeder Wiederherstellung wird automatisch der aktuelle Stand gesichert.",
  "已取消 · 新壳固定只监听 127.0.0.1（H05 局域网访问已取消）": "Gestrichen · die neue Shell hört nur auf 127.0.0.1 (LAN-Zugriff wurde in H05 gestrichen)",
  "局域网访问已在 H05 取消：引擎固定只监听 127.0.0.1；跨设备剪贴板与文件箱仍按 node 侧接口工作。": "Der LAN-Zugriff wurde in H05 gestrichen: Die Engine hört nur auf 127.0.0.1; geräteübergreifende Zwischenablage und Dateibox funktionieren weiter über die Node-seitigen APIs.",
  "令牌走明文 HTTP，同网段可嗅探，只在可信 Wi-Fi 下开启；不用时记得关掉。": "Der Token läuft über unverschlüsseltes HTTP und ist im selben Netz abhörbar; schalte ihn nur in vertrauenswürdigem WLAN ein und wieder aus, wenn du ihn nicht brauchst.",
  "体积": "Größe",
  "余额": "Guthaben",
  "保持当前": "Aktuelles beibehalten",
  "免令牌": "Ohne Token",
  "全站备份": "Gesamtsicherung",
  "全部": "Alle",
  "全部流水": "Alle Buchungen",
  "关掉的插件不加载：工具不进 AI 的工具表，也少占上下文。": "Deaktivierte Plugins werden nicht geladen: Ihre Werkzeuge fehlen in der KI-Werkzeugliste und brauchen weniger Kontext.",
  "剪藏": "Clips",
  "加装": "Erweiterungen",
  "包裹与今日预算": "Pakete und heutiges Budget",
  "占用": "Speicherbedarf",
  "占用本地空间约 ": "Belegt lokal etwa ",
  "去 Star": "Star geben",
  "只支持旧版导出的压缩包；不含记忆库，会覆盖 dshhome": "Nur von älteren Versionen exportierte Archive; sie enthalten keine Gedächtnis-Datenbank und überschreiben dshhome",
  "只旁置": "Nur beiseitelegen",
  "可出包": "Bereit zum Bauen",
  "唤醒": "Wecken",
  "唤醒后的交互": "Interaktion nach dem Wecken",
  "唤醒词": "Wake-Words",
  "喊唤醒词后会有提示，等你把指令说完。": "Nach dem Wake-Word kommt ein Hinweis, dann wartet es, bis du deinen Befehl zu Ende gesprochen hast.",
  "回复结束后自动播报": "Antworten automatisch vorlesen",
  "壳侧尚未提供安全模式状态": "Die Shell liefert den Status des sicheren Modus noch nicht",
  "壳侧尚未提供插件数据": "Die Shell liefert noch keine Plugin-Daten",
  "壳侧尚未提供权限数据": "Die Shell liefert noch keine Berechtigungsdaten",
  "壳侧尚未提供自建环境状态": "Die Shell liefert noch keinen Status der Selbstbau-Umgebung",
  "AI 回复时会在桌宠旁飘出一张小卡片，显示最新一段回复。": "Bei einer KI-Antwort schwebt eine kleine Karte neben dem Desktop-Pet und zeigt die neueste Antwort.",
  "在主屏上显示虚拟屏的预览小窗，可展开、缩放，点画面即可操作。": "Zeigt ein kleines Vorschaufenster des virtuellen Bildschirms auf dem Hauptbildschirm; du kannst es aufklappen, zoomen und das Bild antippen, um es zu bedienen.",
  "复制地址": "Adresse kopieren",
  "复制失败": "Kopieren fehlgeschlagen",
  "存到 Download/DSH_Backups": "Gespeichert unter Download/DSH_Backups",
  "它不随安装包分发，用到再装（下载约 48MB）。不装只影响这几种文档的预览，其它功能不受影响。": "Es wird nicht mit der APK ausgeliefert; installiere es bei Bedarf (ca. 48 MB Download). Ohne es entfällt nur die Vorschau dieser Dokumenttypen, alles andere funktioniert weiter.",
  "安装中": "Wird installiert",
  "安装失败": "Installation fehlgeschlagen",
  "完全不动": "Unverändert",
  "官方": "Offiziell",
  "官方音色": "Offizielle Stimmen",
  "定时任务": "Geplante Aufgaben",
  "实时开麦": "Mikrofon live",
  "局域网访问开关依赖壳的 /lan 路由与真实 LAN 绑定（H05）；新壳尚未迁移，这里先禁用。跨设备剪贴板与文件箱仍按 node 侧接口工作。": "Der LAN-Zugriffsschalter hängt von der /lan-Route der Shell und einer echten LAN-Bindung ab (H05); die neue Shell hat das noch nicht übernommen, daher ist der Schalter hier deaktiviert. Geräteübergreifende Zwischenablage und Dateibox funktionieren weiter über die Node-seitigen APIs.",
  "已启用": "aktiviert",
  "已复制地址": "Adresse kopiert",
  "带令牌": "Mit Token",
  "开关": "Schalter",
  "开麦": "Mikrofon an",
  "当前手机剪贴板": "Aktuelle Handy-Zwischenablage",
  "当前状态": "Aktueller Stand",
  "待取包裹": "Abzuholende Pakete",
  "待命监听中 · 喊出唤醒词自动开麦": "Bereit und hört zu · Sag das Wake-Word, um das Mikrofon zu öffnen",
  "待处理": "Ausstehend",
  "待授权": "Berechtigung ausstehend",
  "思考深度 ": "Reasoning-Tiefe ",
  "手机出包工具链": "Toolchain für Paketbau auf dem Handy",
  "拉取音色": "Stimmen abrufen",
  "按蓝牙耳机播放/暂停键，或长按桌宠小鲸鱼悬浮球，也可一键唤醒语音对讲。": "Drücke Play/Pause am Bluetooth-Headset oder halte den 小鲸鱼悬浮球 des Desktop-Pets gedrückt, um den Sprachmodus mit einem Griff zu wecken.",
  "推送文本": "Zu sendender Text",
  "提示音": "Signalton",
  "搜索插件": "Plugins durchsuchen",
  "搜索日志": "Log durchsuchen",
  "搜索本机文档": "Lokale Dokumente durchsuchen",
  "播放": "Abspielen",
  "支出": "Ausgaben",
  "支出 ¥{expense} · 收入 ¥{income}": "Ausgaben ¥{expense} · Einnahmen ¥{income}",
  "支持多个唤醒词，逗号隔开；同音字与拼音也会容错。": "Mehrere Wake-Words werden unterstützt, durch Kommas getrennt; Homophone und Pinyin werden ebenfalls tolerant erkannt.",
  "收入": "Einnahmen",
  "收入 ¥{income} · 共 {total} 笔 · 按天倒序": "Einnahmen ¥{income} · {total} Buchungen · neuester Tag zuerst",
  "改动在重启引擎后生效。关掉不加载，打开则等下次启动时加载。": "Änderungen wirken nach einem Neustart der Engine. Deaktivierte Plugins bleiben ungeladen; aktivierte werden beim nächsten Start geladen.",
  "文件箱": "Dateibox",
  "新建剪藏": "Neuer Clip",
  "日志级别": "Log-Stufe",
  "旧格式不含记忆库；要连记忆一起备份，用上面的「全站备份」。还原前都会自动先存一份当前状态。": "Das alte Format enthält keine Gedächtnis-Datenbank; um das Gedächtnis mitzusichern, nutze oben die „Gesamtsicherung“. Vor jeder Wiederherstellung wird automatisch der aktuelle Stand gesichert.",
  "还原前都会自动先存一份当前状态。": "Vor jeder Wiederherstellung wird automatisch ein Schnappschuss des aktuellen Zustands gespeichert.",
  "晚间复盘": "Abendrückblick",
  "晨间早报": "Morgenbriefing",
  "暂无待取包裹。": "Keine Pakete zur Abholung.",
  "最近验证码": "Letzte Codes",
  "有改动，重启引擎后生效": "Änderungen vorhanden; zum Übernehmen die Engine neu starten",
  "朗读": "Vorlesen",
  "本机不支持": "Auf diesem Gerät nicht unterstützt",
  "权限已就绪": "Berechtigungen bereit",
  "权限待处理": "Berechtigungen ausstehend",
  "查看全文": "Vollständiges Log anzeigen",
  "标题": "Titel",
  "模型名称": "Modellname",
  "正在读取音色…": "Stimmen werden geladen…",
  "正文": "Inhalt",
  "没拉到音色也可以手填。": "Du kannst eine Stimme auch von Hand eintragen, wenn keine geladen wurde.",
  "没有插件。": "Keine Plugins.",
  "清空": "Leeren",
  "清空不影响正在运行的引擎，之后的新日志会继续正常写入。": "Das Leeren beeinflusst die laufende Engine nicht; neue Logzeilen werden weiterhin normal geschrieben.",
  "索引库": "Indexbibliotheken",
  "结果": "Ergebnisse",
  "自定义": "Benutzerdefiniert",
  "自定义 TTS 接口": "Benutzerdefinierte TTS-Schnittstelle",
  "角色": "Rollen",
  "解压": "Entpacken",
  "解压必须落在内部存储：Alpine 里有九百多个符号链接，/sdcard 是 FUSE，存不了符号链接，放上去全变坏链接。下载好的分卷放在手机存储的 DeepSeekHarness/buildenv，卸载 App 也不会丢；解压出来的在 App 私有目录，卸载才清 —— 所以重装之后不用重新下载，重新解压一次就行。": "Das Entpacken muss auf internem Speicher landen: Alpine enthält über neunhundert Symlinks, und /sdcard ist FUSE, das keine Symlinks speichern kann – dort werden alle Links kaputt. Die heruntergeladenen Teilarchive liegen im Handy-Speicher unter DeepSeekHarness/buildenv und gehen beim Deinstallieren nicht verloren; das Entpackte liegt im privaten App-Verzeichnis und wird erst beim Deinstallieren gelöscht. Nach einer Neuinstallation musst du also nicht erneut herunterladen – einmal neu entpacken reicht.",
  "警告": "Warnungen",
  "试听": "Probehören",
  "试听文案": "Beispieltext",
  "语音交互": "Sprachinteraktion",
  "调整": "Anpassen",
  "跟随最新": "Neuesten folgen",
  "跨设备互联：电脑浏览器直连手机上的 DSH，支持跨设备剪贴板双向同步与大文件拖拽隔空投送。": "Geräteübergreifende Verbindung: Öffne DSH auf dem Handy im Desktop-Browser, mit Zwei-Wege-Zwischenablage-Sync und Drag-and-drop-Übertragung großer Dateien.",
  "跨设备剪贴板": "Geräteübergreifende Zwischenablage",
  "运行时": "Laufzeit",
  "还原": "Wiederherstellen",
  "这一页需要壳侧返回 state.buildEnv；当前壳还没有这份数据。": "Diese Seite braucht state.buildEnv von der Shell; die aktuelle Shell liefert diese Daten noch nicht.",
  "这一页需要壳侧返回 state.perm；当前壳还没有这份数据。": "Diese Seite braucht state.perm von der Shell; die aktuelle Shell liefert diese Daten noch nicht.",
  "这一页需要壳侧返回 state.plugins；当前壳还没有这份数据。": "Diese Seite braucht state.plugins von der Shell; die aktuelle Shell liefert diese Daten noch nicht.",
  "选 .dshbackup，覆盖记忆库、会话与配置；还原前会先自动存一份当前状态": "Wähle ein .dshbackup; überschreibt Gedächtnis-Datenbank, Sitzungen und Konfiguration; vorher wird automatisch der aktuelle Stand gesichert",
  "重新安装": "Neu installieren",
  "错误": "Fehler",
  "需要壳侧返回 state.rescue；当前壳还没有这份数据。": "Die Shell muss state.rescue liefern; die aktuelle Shell liefert diese Daten noch nicht.",
  "音色名（可选）": "Stimmenname (optional)",
  "预览引擎": "Vorschau-Engine",
  "（空）": "(leer)",
  "这里列的是 profile 用户层可切换的插件；随包根层的工具插件由安装包托管，不在这一页。android-console（设置页宿主）也被排除，免得把自己关掉。": "Hier stehen die im Benutzer-Layer des Profils umschaltbaren Plugins; die mitgelieferten Werkzeug-Plugins auf Root-Ebene werden vom Installationspaket verwaltet und erscheinen nicht auf dieser Seite. android-console (der Host der Einstellungsseiten) ist ebenfalls ausgenommen, damit es sich nicht selbst abschalten kann.",
  "热词/连续唤醒、提示音/开麦、云端 TTS 音频播放均由壳侧接管；热词待命依赖系统语音识别。": "Hotword-/Daueraktivierung, Signaltöne/Mikrofonaufnahme und Cloud-TTS-Audiowiedergabe werden von der Shell übernommen; der Hotword-Bereitschaftsmodus hängt von der Spracherkennung des Systems ab."
};
    const ru = {
  "引擎起不来、或者怀疑某个插件把配置写坏了，用它排除：先用最保守的配置把引擎拉起来，能起来就说明问题在配置层，不是内核坏了。": "Пригодится, если движок не запускается или есть подозрение, что плагин испортил конфигурацию: запустите движок с самой консервативной конфигурацией. Если он стартует, проблема в конфигурации, а не в ядре.",
  "现在": "Сейчас",
  "当前是正常启动": "Сейчас обычный запуск",
  "引擎正跑在出厂配置上，你装的插件和改过的 patch 都没生效。": "Движок работает на заводской конфигурации: установленные плагины и изменённые патчи не действуют.",
  "引擎跑在你自己的配置上。怀疑配置坏了的时候，从这里进一次安全模式。": "Движок работает на вашей конфигурации. Если подозреваете, что настройки сломаны, отсюда можно один раз войти в безопасный режим.",
  "它动了什么，没动什么": "Что меняется, а что остаётся",
  "动的只有用户层配置": "Меняется только пользовательский слой конфигурации",
  "用户层旁置只涉及 profile 里的 cordis.patch.yml 这一份：插件注册、自己加的技能、改过的 patch 都记在这里。旁置之后，引擎回到出厂配置。": "Откладывание пользовательского слоя касается только одного файла — cordis.patch.yml в профиле: регистрации плагинов, свои навыки и изменённые патчи хранятся именно там. После откладывания движок возвращается к заводской конфигурации.",
  "会话、账号、设置原封不动": "Сессии, аккаунты и настройки остаются как есть",
  "历史会话、模型凭据、设置项各自存在别的文件里，安全模式不碰。所以进去之后旧对话还在，只是插件和自定义通道暂时不出现。": "История сессий, учётные данные моделей и настройки лежат в отдельных файлах, которых безопасный режим не касается. Поэтому старые диалоги остаются, просто плагины и собственные каналы временно исчезают.",
  "旁置不等于删除：原文件会改名留一份带时间后缀的副本。退出安全模式时还回去；万一找不回来，用「备份与迁移」里的备份还原。": "Откладывание — не удаление: исходный файл переименовывается, а рядом остаётся копия с меткой времени. При выходе из безопасного режима он возвращается; если восстановить не получится, загрузите копию из «Резервное копирование &amp; перенос».",
  "搜关键字，比如 AGENT-TURN-ERROR": "Поиск по ключевому слову, например AGENT-TURN-ERROR",
  "只看错误": "Только ошибки",
  "滤框架日志": "Скрыть логи фреймворка",
  " 行": " строк",
  "跟随": "Следовать",
  "读取中…": "Загрузка…",
  "刷新": "Обновить",
  "这个环境没有 fetch": "В этом окружении нет fetch",
  "没有匹配的日志": "Нет подходящих строк лога",
  "共 {total} 行 · 命中 {matched} · 显示 {shown}": "Всего строк: {total} · совпадений: {matched} · показано: {shown}",
  " · 折叠框架日志 {n} 行": " · свёрнуто строк фреймворка: {n}",
  " · 另有 {n} 条模型轮询失败": " · ещё неудачных опросов моделей: {n}",
  "内嵌查看不可用：": "Встроенный просмотр недоступен: ",
  "（引擎重启后才会挂上这个接口；下面三个按钮始终可用）": " (интерфейс появится после перезапуска движка; три кнопки ниже работают всегда)",
  "上面是内嵌查看器：能搜、能按级别筛、能盯着最新几行。下面三个按钮走系统：在独立查看器里打开全文、走系统分享、清空重来。清空不影响正在运行的引擎。": "Сверху встроенный просмотрщик: поиск, фильтр по уровню и слежение за последними строками. Три кнопки ниже работают через систему: открыть весь текст в отдельном просмотрщике, поделиться или очистить. Очистка не влияет на работающий движок.",
  "window.dshinput 缺失": "window.dshinput отсутствует",
  "window.__DSH_INPUT_TOKEN 未注入": "window.__DSH_INPUT_TOKEN не внедрён",
  "宿主没给 inputActions": "Хост не передал inputActions",
  "会话未就绪 sessionId=undefined": "Сессия не готова: sessionId=undefined",
  "⚠ 分享桥未就绪：": "⚠ Мост «Поделиться» не готов: ",
  "重新加载页面": "Перезагрузить страницу",
  "收到分享": "Данные из «Поделиться» получены",
  " · 待处理 ": " · в ожидании ",
  " 条": " шт.",
  "副本：": "Копия: ",
  "正在接收…": "Получение…",
  "清理收件箱": "Очистить входящие",
  "加入草稿": "В черновик",
  "忽略": "Игнорировать",
  "聊天已切换，分享仍保留在收件箱": "Чат переключён, данные из «Поделиться» остаются во входящих",
  "（另有 ": " (ещё ",
  " 条待处理）": " в ожидании)",
  "，副本已存到 ": ", копия сохранена в ",
  "收到分享：": "Получены данные из «Поделиться»: ",
  "读不到安装状态：": "Не удалось прочитать состояние установки: ",
  "启动下载失败：": "Не удалось запустить загрузку: ",
  "正在读取…": "Чтение…",
  "已安装 v": "Установлено v",
  "（占用 ": " (занимает ",
  "正在下载 ": "Загрузка ",
  "正在解压…": "Распаковка…",
  "安装失败：": "Ошибка установки: ",
  "未知错误": "Неизвестная ошибка",
  "未安装": "Не установлено",
  "文档预览组件": "Компонент просмотра документов",
  "docx / xlsx / pptx 的预览需要一个 LibreOffice 引擎（下载约 48MB，装好后占约 150MB）。它不随安装包分发，用到再装；装好立即生效，不用重启。不装只影响这几种文档的预览，其它功能不受影响。": "Для просмотра docx / xlsx / pptx нужен движок LibreOffice (загрузка около 48 МБ, после установки — около 150 МБ). Он не входит в APK и устанавливается по необходимости; после установки работает сразу, без перезапуска. Без него недоступен только просмотр этих форматов, остальные функции работают.",
  "正在启动…": "Запуск…",
  "下载并安装（约 48MB）": "Скачать и установить (около 48 МБ)",
  "我在。": "Я здесь.",
  "别戳，痒。": "Не тыкай, щекотно.",
  "慢慢来，不着急。": "Не спеши, не торопись.",
  "写完这段就歇会儿。": "Допишешь этот фрагмент — отдохни.",
  "今天也一起加油。": "И сегодня вместе постараемся.",
  "记得喝水。": "Не забудь попить воды.",
  "这个 bug 会怕你的。": "Этот баг тебя боится.",
  "摸鱼也是正经事。": "Отдыхать — тоже дело.",
  "嗯……让我想想。": "Хм… дай подумать.",
  "你忙，我就在旁边。": "Ты работай, я рядом.",
  "我是阴阳鱼。按住我可以拖到别处。": "Я Инь-Ян Рыба. Зажми меня, чтобы перетащить в другое место.",
  "阴阳鱼：点一下互动，按住拖动": "Инь-Ян Рыба: коснитесь, чтобы поиграть, удерживайте, чтобы перетащить",
  "请求超时": "Время запроса истекло",
  "悬浮窗还没启动，先点「召回桌宠」。": "Плавающее окно ещё не запущено — сначала нажмите «Вернуть питомца».",
  "连不上 App 本地桥，刷新页面再试。": "Не удаётся подключиться к локальному мосту приложения. Обновите страницу и попробуйте снова.",
  "动作没有成功，再点一次试试。": "Действие не выполнено. Попробуйте нажать ещё раз.",
  "状态读取失败": "Не удалось прочитать состояние",
  "连不上 App 本地桥（127.0.0.1:3081）": "Не удаётся подключиться к локальному мосту приложения (127.0.0.1:3081)",
  "动作失败": "Действие не выполнено",
  "已生效。": "Применено.",
  "桌宠已收起。": "Питомец скрыт.",
  "桌宠已召回，正在当前界面显示。": "Питомец возвращён и показан на текущем экране.",
  "桌宠面板已打开。": "Панель питомца открыта.",
  "流体云已开启。": "Fluid Cloud включён.",
  "流体云已关闭。": "Fluid Cloud выключен.",
  "悬浮屏预览已开启。": "Предпросмотр виртуального экрана включён.",
  "悬浮屏预览已关闭。": "Предпросмотр виртуального экрана выключен.",
  "状态已刷新。": "Состояние обновлено.",
  "检测中…": "Проверка…",
  "未连接": "Не подключено",
  "未运行": "Не запущено",
  "在线": "В сети",
  "已隐藏": "Скрыто",
  "状态读不到：": "Не удалось прочитать состояние: ",
  "改完立即生效。点「召回桌宠」会取消贴边半藏，直接把它叫到当前界面；状态每 5 秒自动刷新。": "Изменения применяются сразу. «Вернуть питомца» отменяет полускрытое состояние у края и вызывает его на текущий экран; состояние обновляется каждые 5 секунд.",
  "悬浮窗现在没开：打开「显示桌宠」或点「召回桌宠」即可。": "Плавающее окно сейчас выключено: включите «Показать питомца» или нажмите «Вернуть питомца».",
  "阴阳鱼": "Инь-Ян Рыба",
  "轻点 → 台词": "Коснитесь → реплика",
  "点台词 → 面板": "Нажмите на реплику → панель",
  "长按 → 说话": "Удерживайте → говорить",
  "桌宠设置": "Настройки питомца",
  "显示桌宠": "Показать питомца",
  "在桌面和其他应用上显示整只阴阳鱼（蓝鲸=DeepSeek，黑鲸=Harness）。点一下互动，按住拖动；分离/合一/循环三种形态由悬浮窗面板切换；关掉即收起悬浮窗。": "Показывать всю Инь-Ян Рыбу на рабочем столе и поверх других приложений (синий кит — DeepSeek, чёрный кит — Harness). Коснитесь для взаимодействия, удерживайте для перетаскивания; формы «раздельно», «слияние» и «цикл» переключаются в панели плавающего окна. Отключение скрывает плавающее окно.",
  "流体云": "Fluid Cloud",
  "AI 回复时把一张卡片飘到桌宠旁边；通知栏按钮也能开关。": "При ответе ИИ рядом с питомцем появляется карточка; переключать можно и кнопкой в панели уведомлений.",
  "悬浮屏预览": "Предпросмотр виртуального экрана",
  "把虚拟屏画面实时缩到桌宠上看，适合盯自动化在做什么。": "Показывать изображение виртуального экрана прямо на питомце в реальном времени — удобно следить за автоматизацией.",
  "召回中…": "Возврат…",
  "召回桌宠": "Вернуть питомца",
  "打开中…": "Открытие…",
  "打开桌宠面板": "Открыть панель питомца",
  "刷新中…": "Обновление…",
  "刷新状态": "Обновить состояние",
  "sessions.selectModel 不可用": "sessions.selectModel недоступен",
  "切换失败": "Не удалось переключить",
  "文档预览": "Просмотр документов",
  "分享到货提示": "Уведомление о полученных данных",
  "桌宠": "Питомец",
  "最新一条": "Самая новая",
  "最旧一条": "Самая старая",
  "最多 2.5 秒空白": "Допустимая пауза до 2,5 с",
  "需要在本应用内使用": "Доступно только в этом приложении",
  "小鲸鱼,DeepSeek": "小鲸鱼,DeepSeek",
  "星蓝 · 官方女声": "Стелла · официальный женский голос",
  "官方/自然/沉稳": "официальный / естественный / спокойный",
  "潮汐 · 官方男声": "Прилив · официальный мужской голос",
  "官方/低沉/叙事": "официальный / низкий / повествовательный",
  "自定义模型": "Своя модель",
  "填自己的 URL / Key / 模型名": "Укажите свой URL / Key / название модели",
  "确认": "Подтвердить",
  "关闭": "Закрыть",
  "取消": "Отмена",
  "确定": "ОК",
  "前端 UI 与审美": "Фронтенд-UI и эстетика",
  "界面设计、交互细节、视觉打磨和前端实现": "Дизайн интерфейса, детали взаимодействия, визуальная доводка и фронтенд-реализация",
 "需求拆解、方案取舍、写清验收标准": "Декомпозиция требований, выбор вариантов и чёткие критерии приёмки",
 "发行包审计": "Аудит релизного пакета",
 "发行包安全/权限/门禁/隐私独立审计，不给实现方背书": "Независимый аудит безопасности, разрешений, гейтов и приватности релизного пакета; не подтверждает работу исполнителя",
  "后端与复杂编码": "Бэкенд и сложное программирование",
  "服务端、数据链路、疑难排错和复杂仓库修改": "Серверная часть, обработка данных, сложная отладка и правки в крупных репозиториях",
  "需求分析与拆解": "Анализ и декомпозиция требований",
  "临时把本会话切到 Kimi max 拆需求，拆完切回；日常需求分析用子代理跑": "Временно переключить эту сессию на Kimi max для разбора требований, затем вернуть обратно; повседневный анализ требований — через субагента",
  "中文长文与翻译": "Длинные тексты на китайском и перевод",
  "中文长文、翻译和文档改写；不做需求或生活常识终审": "Длинные тексты на китайском, перевод и переписывание документов; без финальной проверки требований и житейских вопросов",
  "Go · Qwen 默认档": "Go · уровень Qwen по умолчанию",
  "测试与第二遍查错": "Тестирование и повторная проверка ошибок",
  "测试用例、静态查错和代码复检；不派读图任务": "Тест-кейсы, статический анализ и повторная проверка кода; задачи на чтение изображений не выдавать",
  "日常工作": "Повседневная работа",
  "日常问答、常规脚本、文档和一般工具任务": "Повседневные вопросы, обычные скрипты, документы и стандартные задачи с инструментами",
  "轻量与重复任务": "Лёгкие и повторяющиеся задачи",
  "取数、转格式、摘要、分类和批量重复任务": "Извлечение данных, преобразование форматов, резюме, классификация и массовые однотипные задачи",
  "尚未读取": "Ещё не прочитано",
  "模型服务还在启动，稍后点“刷新状态”重试": "Сервис моделей ещё запускается; позже нажмите «Обновить состояние»",
  "诊断失败 ": "Диагностика не удалась ",
  "读不到模型服务：sessions=": "Не удаётся прочитать сервис моделей: sessions=",
  "，模型目录=": ", каталог моделей=",
  "当前会话": "Текущая сессия",
  "有多个会话在主视图，请先打开一个会话。": "В основном окне открыто несколько сессий; сначала откройте одну.",
  "目标会话已离开主视图，请重新打开后再切换。": "Целевая сессия закрыта в основном окне; откройте её снова и переключите.",
  "DeepSeek 官方已暂停使用。": "Официальный DeepSeek сейчас приостановлен.",
  "目标模型不在当前目录中，请刷新后再试。": "Целевой модели нет в текущем каталоге; обновите и попробуйте снова.",
  "该模型未提供此思考档位，请重新选择。": "У этой модели нет такого уровня рассуждений; выберите другой.",
  "当前已使用此配置。": "Эта конфигурация уже используется.",
  "模型切换未成功": "Переключение модели не удалось",
  "已切换为 ": "Переключено на ",
  "，后续请求使用新配置。": ", следующие запросы пойдут с новой конфигурацией.",
  "模型分工": "Роли моделей",
  "按任务手动选模型。当前页面只操作正在打开的会话，切换时也会更新引擎默认模型。": "Выбирайте модель под задачу. Эта страница работает только с открытой сессией; при переключении обновляется и модель движка по умолчанию.",
  "当前使用": "Сейчас используется",
  " · 思考深度 ": " · глубина рассуждений ",
  "模型默认": "по умолчанию у модели",
  "先打开一个会话，再进入模型分工": "Сначала откройте сессию, затем зайдите в «Роли моделей»",
  "修改角色：": "Роль: ",
  "厂商 (provider)": "Провайдер",
  "模型 id": "ID модели",
  " · 档位 ": " · уровень ",
  "思考深度": "Глубина рассуждений",
  "保存": "Сохранить",
  "恢复默认": "Сбросить по умолчанию",
  "按任务选择": "Выбор под задачу",
  "已暂停": "Приостановлено",
  "使用中": "Используется",
  "暂不使用": "Не используется",
  "目录中不可用": "Нет в каталоге",
  "已选定": "Выбрано",
  "选择此角色": "Взять эту роль",
  "更换模型": "Сменить модель",
  "本次配置": "Эта конфигурация",
  "目标模型": "Целевая модель",
  "保持当前档位 / 模型默认": "Оставить текущий уровень / по умолчанию у модели",
  "此模型未声明思考档位，使用模型默认值。": "Эта модель не заявляет уровни рассуждений; используется значение по умолчанию.",
  "正在切换…": "Переключение…",
  "应用配置": "Применить конфигурацию",
  "回到上一次配置": "Вернуться к прошлой конфигурации",
  "保持当前模型": "Оставить текущую модель",
  "参考倍率来自既有角色配置，可能变化，也不是每条消息的实际价格。模型目录可用不代表账户有余额；此页不发起付费试聊。": "Ориентировочные коэффициенты взяты из текущих ролей, могут меняться и не равны реальной цене сообщения. Доступность модели в каталоге не означает, что на счёте есть деньги; эта страница не запускает платных проб.",
  "日常与重复任务中的 DeepSeek 走 dp 中继，不使用 DeepSeek 官方余额。切换模型会把当前对话上下文交给对应服务。": "DeepSeek для повседневных и повторяющихся задач идёт через dp-ретранслятор и не расходует официальный баланс DeepSeek. При смене модели контекст текущего диалога передаётся соответствующему сервису.",
  "应用模型配置": "Применить конфигурацию моделей",
  "，思考深度 ": ", глубина рассуждений ",
  "周日": "Вс",
  "周一": "Пн",
  "周二": "Вт",
  "周三": "Ср",
  "周四": "Чт",
  "周五": "Пт",
  "周六": "Сб",
  "年": " г. ",
  "月": " мес. ",
  "日 ": " д. ",
  "（今天）": " (сегодня)",
  "（昨天）": " (вчера)",
  "读取失败（HTTP ": "Ошибка чтения (HTTP ",
  "消费": "Расходы",
  "自动记账": "Автоучёт",
  "全部账目": "Все записи",
  "正在读取全部账目…": "Загрузка всех записей…",
  "暂时无法读取账目，请重试。": "Сейчас не удаётся прочитать записи, попробуйте снова.",
  "自动记账 + 手工补录的全部流水，按天倒序。共 ": "Все операции автоучёта и ручных записей, новые дни первыми. Всего ",
  " 笔：支出 ¥": " зап.: расходы ¥",
  "，收入 ¥": ", доходы ¥",
  "读取失败：": "Ошибка чтения: ",
  "这里还没有账目。": "Здесь пока нет записей.",
  "已加载合计 · 支出 ": "Загружено · расходы ",
  " 收入 ": " доходы ",
  "加载中…": "Загрузка…",
  "重试读取": "Повторить",
  "加载更多（还有 ": "Загрузить ещё (осталось ",
  " 笔）": " зап.)",
  "你好！我是 DeepSeek 智能语音分身，随时为您服务。": "Здравствуйте! Я голосовой ассистент DeepSeek, всегда к вашим услугам.",
  "这一页通过手机壳的桥（dshshell）执行解压 / 起引擎 / 授权等动作；桌面浏览器里没有这条通道。": "Эта страница выполняет распаковку, запуск движка и выдачу разрешений через мост оболочки (dshshell); в настольном браузере такого канала нет.",
  "进入模型分工": "Открыть «Роли моделей»",
  "授予权限": "Выдать разрешение",
  "root / Shizuku 二选一即可（root 优先）。root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；设备没 root 时这一项显示": "Достаточно root или Shizuku (root в приоритете). root может выдать этому приложению только вы через root-менеджер (Magisk / KernelSU); на устройстве без root этот пункт показывает",
  "管理": "Управление",
  "去授权": "Разрешить",
  "AI 工作区（可选）": "Рабочая область ИИ (необязательно)",
  "未设置（AI 文件操作在内部目录）": "Не задана (файловые операции ИИ — во внутреннем каталоге)",
  "选择": "Выбрать",
  "更改": "Изменить",
  "插件": "Плагины",
  "关掉的插件不加载：工具不进 AI 的工具表，也少占上下文。改动在重启引擎后生效。": "Отключённые плагины не загружаются: их инструменты не попадают в список инструментов ИИ и не занимают контекст. Изменения вступят в силу после перезапуска движка.",
  "重启引擎": "Перезапустить движок",
  "插件的加载与关闭要重启引擎才生效。": "Включение и отключение плагинов вступают в силу после перезапуска движка.",
  "正在重启引擎…": "Перезапуск движка…",
  "重启引擎生效": "Нужен перезапуск движка",
  "自建环境": "Среда сборки",
  "正在安装，请保持网络与前台。": "Идёт установка; не выключайте сеть и держите приложение на переднем плане.",
  "取消安装": "Отменить установку",
  "重新安装自建环境": "Переустановить среду сборки",
  "下载并安装自建环境": "Скачать и установить среду сборки",
  "重新安装 / 修复自建环境？": "Переустановить / починить среду сборки?",
  "开始下载并安装自建环境？": "Начать загрузку и установку среды сборки?",
  "（约 193MB，保持前台与网络）": " (около 193 МБ; держите приложение на переднем плане, не выключайте сеть)",
  "已开始下载安装…": "Загрузка и установка начались…",
  "用 ": "Через ",
  " 重新安装 / 修复": " переустановить / починить",
  "从 ": "Скачать с ",
  " 下载安装": " и установить",
  "正在查询…": "Проверка…",
  "重新查询两个仓库": "Проверить оба репозитория снова",
  "查询两个仓库": "Проверить оба репозитория",
  "（由 App 指定）": " (задано приложением)",
  "当前：": "Текущий: ",
  "从应用私有目录加载 · 切换会重启一次引擎": "Загружается из приватного каталога приложения · переключение один раз перезапустит движок",
  "从 APK 的 payload/dshroot 加载 · 永远兜底": "Загружается из payload/dshroot в APK · всегда резервный вариант",
  "（使用中）": " (используется)",
  "切换到 ": "Переключить на ",
  "切换中，引擎会重启…": "Переключение; движок перезапустится…",
  "切换": "Переключить",
  "已删除": "Удалено",
  "删除": "Удалить",
  "已安装": "Установлено",
  "先校验 sha256，再解压到应用私有目录（约十几秒到一分钟），不会重启引擎。": "Сначала проверка sha256, затем распаковка в приватный каталог приложения (от десятка секунд до минуты), движок не перезапускается.",
  "安装中…": "Установка…",
  "安装": "Установить",
  "可安装": "Доступно для установки",
  "目录：": "Каталог: ",
  "已回退，下次启动引擎生效": "Откат выполнен, вступит в силу при следующем запуске движка",
  "语音交互与 TTS 调音台": "Голосовое взаимодействие и микшер TTS",
  "全能语音中枢：支持端侧低功耗语音唤醒、多模型超自然 TTS 音色调优、一句话连贯问答与小鲸鱼悬浮球对讲。": "Универсальный голосовой центр: энергоэффективная активация по слову на устройстве, естественная настройка голосов TTS разных моделей, ответы одной фразой и рация через плавающий шарик-кит.",
  "⚡ 语音唤醒与识别 (Wake-up & STT)": "⚡ Активация голосом и распознавание речи (Wake-up & STT)",
  "语音热词唤醒": "Активация по ключевому слову",
  "🟢 待命监听中 · 喊出唤醒词自动开麦（支持一句话直达）": "🟢 Ожидание · произнесите слово-активатор, и микрофон откроется (поддерживается режим одной фразы)",
  "已关闭（更省电，仍可通过长按悬浮球或耳机按键随时唤醒）": "Выключено (экономит заряд; всё равно можно активировать долгим нажатием на плавающий шарик или кнопкой гарнитуры)",
  "自定义唤醒词": "Своё слово-активатор",
  "当前唤醒词：": "Текущее слово-активатор: ",
  "（支持同音字与拼音智能容错）": " (омофоны и пиньинь распознаются с допусками)",
  "请输入自定义唤醒词（支持多个，逗号隔开）：": "Введите своё слово-активатор (можно несколько через запятую):",
  "修改": "Изменить",
  "唤醒交互模式": "Режим после активации",
  "双步交互：喊唤醒词 ➔ 叮~ 冒泡提示 ➔ 等待您说指令": "Два шага: слово-активатор ➔ динь ➔ ожидание команды",
  "一句话直达：一口气说「小鲸鱼 帮我查天气」连贯执行（推荐）": "Одной фразой: скажите «小鲸鱼, проверь погоду» — команда выполняется сразу (рекомендуется)",
  "一句话直达": "Одной фразой",
  "双步等待": "Два шага",
  "🔊 TTS 语音模型与音色调音台": "🔊 Модели TTS и настройка голосов",
  "自动朗读": "Авточтение",
  "开启后助手每条回复自动朗读；关掉就完全安静": "Включите — и каждая реплика ассистента будет озвучиваться; выключите — полная тишина",
  "开启": "Вкл.",
  "TTS 播报引擎": "Движок TTS",
  "官方接口或你自己的模型，两条都真能出声": "Официальный API или своя модель — оба варианта действительно озвучивают",
  "DeepSeek 官方": "Официальный DeepSeek",
  "官方音色（点击切换）": "Официальные голоса (нажмите, чтобы сменить)",
  "已切换音色：": "Голос переключён: ",
  "播报语速": "Скорость речи",
  "当前倍速：": "Текущая скорость: ",
  "x（标准为 1.0x）": "x (стандарт — 1.0x)",
  "0.8x 舒缓": "0.8x спокойно",
  "1.0x 标准": "1.0x стандарт",
  "1.25x 快速": "1.25x быстро",
  "1.5x 极速": "1.5x очень быстро",
  "⚙️ 云端 TTS / 中转站 API 配置": "⚙️ Настройка облачного TTS / API ретранслятора",
  "支持 OpenAI、CosyVoice、豆包TTS、FishSpeech 等兼容接口": "Поддерживаются совместимые API вроде OpenAI, CosyVoice, Doubao TTS, FishSpeech",
  "API 地址，如 https://api.openai.com/v1/audio/speech": "Адрес API, например https://api.openai.com/v1/audio/speech",
  "API Key (sk-...)，留空默认使用系统环境变量": "API Key (sk-...); пусто — используется системная переменная окружения",
  "模型名称，如 tts-1 / cosyvoice-v1 / doubao-tts": "Название модели, например tts-1 / cosyvoice-v1 / doubao-tts",
  "音色名（可选，照你的模型文档填，如 alloy / zh_female_1）": "Название голоса (необязательно; смотрите документацию модели, например alloy / zh_female_1)",
  "拉到 ": "Получено ",
  " 个音色": " голосов",
  "没拉到音色，手填就行": "Голоса не загрузились — впишите вручную",
  "🔄 拉取音色列表": "🔄 Загрузить список голосов",
  "已选音色：": "Выбранный голос: ",
  "🎧 实时试听与对讲调音 (Live Audition)": "🎧 Живое прослушивание и настройка рации (Live Audition)",
  "🎵 试听文案与声音测试": "🎵 Текст для прослушивания и тест звука",
  "输入试听文案...": "Введите текст для прослушивания...",
  "正在生成并播报语音…": "Генерация и воспроизведение…",
  "正在播报…": "Воспроизведение…",
  "🎵 试听当前音色": "🎵 Прослушать текущий голос",
  "已播放提示音": "Звук уведомления воспроизведён",
  "🔔 提示音": "🔔 Звук уведомления",
  "已开麦收音": "Микрофон включён",
  "🎤 实时开麦": "🎤 Включить микрофон",
  "💡 提示：按蓝牙耳机播放/暂停键，或长按桌宠小鲸鱼悬浮球，也可一键唤醒语音对讲。": "💡 Совет: нажмите кнопку воспроизведения/паузы на Bluetooth-гарнитуре или удерживайте плавающий шарик-кит, чтобы включить голосовую рацию.",
  "智能生活助理": "Умный помощник",
  "全自动无感感知：短信/通知验证码自动提取写入剪贴板、微信/支付宝/银行动账自动记账、快递取件码聚合与定时任务调度。": "Полностью автоматическое распознавание: коды из SMS и уведомлений копируются в буфер обмена, операции WeChat/Alipay/банков учитываются автоматически, коды получения посылок собираются, задачи планируются по расписанию.",
  "生活助理守护进程：运行中": "Демон помощника: работает",
  "生活助理守护进程：未运行": "Демон помощника: не работает",
  "正在实时监听系统通知流，自动提取验证码、记账与包裹": "Слушает системные уведомления в реальном времени: коды, траты и посылки",
  "启动后可在后台自动感知通知并写入剪贴板与记账数据库": "После запуска приложение само отслеживает уведомления в фоне и пишет их в буфер обмена и базу учёта",
  "正在重启守护进程…": "Перезапуск демона…",
  "重启": "Перезапустить",
  "已停止守护进程": "Демон остановлен",
  "停止": "Остановить",
  "正在启动守护进程…": "Запуск демона…",
  "启动守护": "Запустить демона",
  "🌟 情境模式与每日简报": "🌟 Контекстные режимы и ежедневные сводки",
  "正在生成晨间生活早报…": "Генерация утренней сводки…",
  "早报已生成并推送系统通知": "Утренняя сводка готова и показана в уведомлении",
  "☀️ 晨间早报": "☀️ Утренняя сводка",
  "正在生成晚间收支复盘…": "Генерация вечернего отчёта…",
  "复盘已生成并推送系统通知": "Отчёт готов и показан в уведомлении",
  "🌙 晚间复盘": "🌙 Вечерний отчёт",
  "早晨汇总包裹与记账预算，夜间复盘今日开销流水与未取提醒": "Утром — посылки и бюджет, вечером — траты за день и напоминания о неполученном",
  "📦 待取快递包裹 (": "📦 Посылки к получению (",
  "件)": ")",
  "正在扫描历史通知…": "Сканирование старых уведомлений…",
  "扫描通知": "Сканировать уведомления",
  "🎉 暂无待取包裹，所有快递都已取完！": "🎉 Посылок к получению нет, всё получено!",
  "快递": "Посылка",
  "快递驿站/柜": "Пункт выдачи / постамат",
  "已标记取件完成": "Отмечено как получено",
  "已取": "Получено",
  "💰 今日记账与消费流水": "💰 Учёт и траты за сегодня",
  "支出: ": "Расходы: ",
  "  收入: ": "  Доходы: ",
  "账户余额：": "Баланс счёта: ",
  "账户": "Счёт",
  "本月净收入 ": "Чистый доход за месяц ",
  "本月净支出 ": "Чистые расходы за месяц ",
  " · 支出 ¥": " · расходы ¥",
  " / 收入 ¥": " / доходы ¥",
  "今日暂无新记账记录。收到微信/支付宝/银行支付通知时将自动记账。": "Сегодня новых записей нет. Траты из уведомлений WeChat/Alipay/банков будут учтены автоматически.",
  "今日还有 ": "Сегодня ещё ",
  " 笔未显示（进「全部账目」看）": " зап. скрыто (откройте «Все записи»)",
  "全部账目（共 ": "Все записи (всего ",
  " 笔）›": " зап.) ›",
  "📱 最近验证码": "📱 Последние коды",
  "收到自动复制进剪贴板": "При получении копируется в буфер обмена",
  "暂无最近验证码记录。": "Записей о кодах пока нет.",
  "短信验证码": "Код из SMS",
  "验证码已复制": "Код скопирован",
  "复制": "Копировать",
  "⏰ 定时任务 (": "⏰ Задачи по расписанию (",
  "项)": ")",
  "生活助理任务读取失败: ": "Не удалось прочитать задачи помощника: ",
  "暂无等待触发的任务。": "Нет задач, ожидающих запуска.",
  "App 闹钟": "Будильник приложения",
  "生活助理": "Помощник",
  "每天": "Ежедневно",
  "每 ": "Интервал — ",
  " 分钟": " мин",
  "一次性": "Один раз",
  "等待触发": "Ожидание",
  " · 下次: ": " · след.: ",
  "正在执行生活助理任务…": "Выполнение задачи помощника…",
  "立即执行": "Запустить сейчас",
  "取消请求已提交": "Запрос на отмену отправлен",
  "删除定时任务": "Удалить задачу по расписанию",
  "确定删除 App 闹钟任务「": "Удалить задачу-будильник приложения «",
  "」？会从任务列表里移除。注意：已经注册进系统的闹钟在老版本 App 上撤不掉，可能仍触发最后一次。": "»? Она исчезнет из списка. Внимание: будильник, уже зарегистрированный в системе, старые версии приложения отменить не могут — он может сработать ещё раз.",
  "确定永久删除生活助理任务「": "Безвозвратно удалить задачу помощника «",
  "」？删除后不会再触发，也无法从界面恢复。": "»? После удаления она больше не сработает и не восстановится из интерфейса.",
  "已删除任务: ": "Задача удалена: ",
  "最近执行记录 (": "Последние запуски (",
  "暂无 App 闹钟执行记录。": "Запусков будильников приложения пока нет.",
  "取消 = 暂停（阻止后续触发，已开始的会继续）；删除 = 从列表永久移除。App 闹钟任务的登记行会被清掉，但老版本 App 里已注册进系统的闹钟撤不掉，可能仍触发最后一次。": "Отмена = пауза (будущие срабатывания блокируются, уже начатые продолжаются); удаление = полное удаление из списка. Строка регистрации задачи-будильника очищается, но будильник, уже зарегистрированный в системе старыми версиями приложения, отменить нельзя — он может сработать ещё раз.",
  "系统权限": "Системные разрешения",
 "本地知识库": "Локальная база знаний",
 "局域网协同": "Связь по локальной сети",
 "本地知识库与全域检索": "Локальная база знаний и глобальный поиск",
  "零 Token 开销端侧语义检索：全域扫描手机 Download / Documents 目录文档，支持随时快速剪藏笔记并实时构建倒排索引。": "Семантический поиск на устройстве без расхода токенов: сканирует документы в Download / Documents по всему телефону, умеет быстро сохранять заметки и в реальном времени строить инвертированный индекс.",
  "🔍 本地全域秒级检索": "🔍 Мгновенный поиск по устройству",
  "输入问题、代码关键词或文档标题...": "Введите вопрос, ключевое слово из кода или название документа...",
  "检索中…": "Поиск…",
  "搜索": "Найти",
  "未找到相关匹配段落。": "Подходящих фрагментов не найдено.",
  "📝 随手剪藏 (Quick Clip)": "📝 Быстрая вырезка (Quick Clip)",
  "笔记/剪藏标题 (如: 关键配置备份)": "Заголовок заметки / вырезки (например: резервная копия конфигурации)",
  "粘贴网页摘录、代码片段或备忘事项...": "Вставьте фрагмент веб-страницы, фрагмент кода или заметку...",
  "剪藏成功并已自动建立索引！": "Вырезка сохранена и проиндексирована!",
  "剪藏失败: ": "Не удалось сохранить вырезку: ",
  "保存并索引": "Сохранить и проиндексировать",
  "📚 已建索引库 (": "📚 Проиндексированные библиотеки (",
  " 个)": ")",
  "暂无已构建知识库。": "Базы знаний пока нет.",
  "文件: ": "Файлы: ",
  " 个 · 切片: ": " · фрагменты: ",
  "局域网协同与隔空投送": "Связь по локальной сети и передача файлов",
  "局域网访问": "Доступ по локальной сети",
  "已开启 · 引擎绑 ": "Включён · движок привязан к ",
  " · 同网段浏览器可直连": " · браузеры в той же подсети могут подключаться",
  "已关闭 · 只有手机自己能打开。开启会重启引擎（几秒）": "Выключен · доступен только с самого телефона. Включение перезапустит движок (несколько секунд)",
  "已开启，引擎重启中…": "Включён, движок перезапускается…",
  "已关闭局域网访问": "Доступ по локальной сети отключён",
  "操作失败": "Операция не удалась",
  " · 带登录令牌，点开即用": " · с токеном входа, открывается сразу",
  " · 无令牌，需手动带 token": " · без токена, нужно добавить token вручную",
  "令牌走明文 HTTP（同网段可嗅探），只在可信 Wi-Fi 下开启；不用时记得关掉。": "Токен передаётся по незашифрованному HTTP (его можно перехватить в той же сети), включайте только в доверенном Wi-Fi и выключайте, когда не нужно.",
  "🌐 局域网访问地址": "🌐 Адрес в локальной сети",
  "未连接局域网 Wi-Fi。请连接同一 Wi-Fi 后刷新。": "Нет подключения к Wi-Fi локальной сети. Подключитесь к той же сети и обновите.",
  " · 电脑浏览器直接打开": " · откройте в браузере на компьютере",
  "📋 跨设备双向剪贴板": "📋 Двусторонний буфер обмена",
  "输入文本推送至手机剪贴板...": "Введите текст для отправки в буфер обмена телефона...",
  "当前手机剪贴板: ": "Текущий буфер обмена телефона: ",
  "空": "пусто",
  "已同步推送到手机剪贴板": "Отправлено в буфер обмена телефона",
  "推送到手机": "Отправить на телефон",
  "📦 隔空投送文件箱 (": "📦 Приёмник файлов (",
  "暂无投送文件。电脑端可通过 /lan-mesh 接口快速投送文件至手机。": "Переданных файлов нет. С компьютера файлы можно отправить на телефон через /lan-mesh.",
  "日志": "Логи",
  "「查看」直接看末尾 200 行；「分享」调用系统分享（QQ / 微信 / 邮件…都能选），正文里带完整日志路径与末尾 400 行。日志会随使用不断追加，太长不好读时可「清空日志」。": "«Просмотр» показывает последние 200 строк; «Поделиться» открывает системное меню (QQ / WeChat / почта…), в тексте — полный путь к логу и последние 400 строк. Лог постоянно дописывается; если он стал слишком большим, нажмите «Очистить лог».",
  "查看日志": "Открыть лог",
  "分享": "Поделиться",
  "清空日志": "Очистить лог",
  "\\n\\n清空不影响正在运行的引擎，之后的新日志会继续正常写入。": "\\n\\nОчистка не влияет на работающий движок; новые записи будут добавляться как обычно.",
  "日志已清空": "Лог очищен",
  "运行环境": "Среда выполнения",
  "重新解压": "Распаковать заново",
  "会覆盖内部运行环境与内核树（会话 / 凭证 / 设置都在 dshhome，不受影响）。继续？": "Будет перезаписана внутренняя среда выполнения и дерево ядра (сессии, учётные данные и настройки лежат в dshhome и не пострадают). Продолжить?",
  "正在重新解压…": "Повторная распаковка…",
  "解压中…": "Распаковка…",
  "解压文件": "Распаковать файлы",
  "当前会话会被中断一会儿，界面会自己连回来。": "Текущая сессия ненадолго прервётся, интерфейс сам переподключится.",
  "停止引擎": "Остановить движок",
  "停止后这个设置页也会跟着断开，需要重新启动引擎。": "После остановки эта страница настроек тоже отключится — движок нужно будет запустить снова.",
  "正在停止引擎…": "Остановка движка…",
  "启动中…": "Запуск…",
  "启动引擎": "Запустить движок",
  "运行中": "Работает",
  "端口": "Порт",
  "引擎与维护": "Движок и обслуживание",
  "引擎状态每 2 秒自动刷新。端口、重新检测和内核版本在「安卓壳设置」里。": "Состояние движка обновляется каждые 2 секунды. Порт, повторная проверка и версия ядра — в «Настройках Android-оболочки».",
  "通知历史": "История уведомлений",
  "查看最近 100 条 AI 通知的完整内容": "Посмотреть полное содержимое последних 100 уведомлений ИИ",
  "查看": "Просмотр",
  "暂无通知": "Уведомлений пока нет",
  "读取通知历史失败：": "Не удалось прочитать историю уведомлений: ",
  "（无标题）": "(без заголовка)",
  "救援": "Спасение",
  "安全模式：已开启": "Безопасный режим: включён",
  "安全模式": "Безопасный режим",
  "退出安全模式": "Выйти из безопасного режима",
  "安全模式启动": "Запуск в безопасном режиме",
  "会把旁置的用户层还回去，并重启引擎。": "Отложенный пользовательский слой возвращается, движок перезапускается.",
  "会旁置 profile 的用户层，用出厂配置启动引擎（会话 / 凭证 / 设置都还在）。": "Пользовательский слой профиля откладывается, движок запускается с заводской конфигурацией (сессии, учётные данные и настройки остаются).",
  "正在退出安全模式…": "Выход из безопасного режима…",
  "正在进入安全模式…": "Вход в безопасный режим…",
  "导出全部数据": "Экспортировать все данные",
  "把 dshhome（会话/凭证/设置）打包至 DSH_Backups": "Упаковать dshhome (сессии/учётные данные/настройки) в DSH_Backups",
  "导出": "Экспорт",
  "从备份导入还原": "Восстановить из резервной копии",
  "选择之前导出的 zip 压缩包，还原 dshhome": "Выберите ранее экспортированный zip, чтобы восстановить dshhome",
  "选择文件": "Выбрать файл",
  "从时光机快照还原": "Восстановить из снимка машины времени",
  "选择时光机生成的 .dshbackup，还原全站资产（记忆 / 会话 / 配置）": "Выберите .dshbackup от машины времени, чтобы восстановить всё (память / сессии / настройки)",
  "备份与恢复": "Резервное копирование и восстановление",
  "导出 / 导入 dshhome，或从时光机快照还原全站资产": "Экспорт / импорт dshhome или восстановление всего из снимка машины времени",
  "导出的是 dshhome（会话 / 凭证 / 设置）。导入与快照还原会覆盖同名内容，动手前先导一份现在的。": "Экспортируется dshhome (сессии / учётные данные / настройки). Импорт и восстановление из снимка перезаписывают одноимённые данные — сначала экспортируйте текущие.",
  "会用压缩包里的 dshhome 覆盖现在这份（会话 / 凭证 / 设置）。继续？": "Текущий dshhome (сессии / учётные данные / настройки) будет перезаписан тем, что в архиве. Продолжить?",
  "会覆盖记忆库、会话与配置。继续？": "Будут перезаписаны хранилище памяти, сессии и конфигурация. Продолжить?",
  "正在还原…": "Восстановление…",
  "运行": "Среда выполнения",
  "恢复": "Восстановление",
  "内核与环境": "Ядро и окружение",
  "关于": "О приложении",
  "知识库": "База знаний",
  "权限": "Разрешения",
  "语音": "Голос",
  "局域网": "Локальная сеть",
  "生活": "Помощник",
  "账本": "Учёт",
  "设置": "Настройки",
  "查看当前模型 · 按任务切换 · 调整思考深度": "Текущая модель · переключение под задачу · глубина рассуждений",
  "进入": "Открыть",
  "验证码 · 待取快递 · 自动记账 · 定时任务": "Коды · посылки · автоучёт · задачи по расписанию",
  "守护中": "Работает",
  "未启动": "Не запущено",
  "秒级全文搜索 · 随手剪藏 · 0 Token 端侧 RAG": "Мгновенный полнотекстовый поиск · быстрые вырезки · RAG на устройстве без токенов",
  " 个库": " библ.",
  "已就绪": "Готово",
  "跨设备剪贴板双向同步 · 电脑文件秒传投送": "Двусторонняя синхронизация буфера обмена · мгновенная передача файлов с компьютера",
  " 个IP": " IP-адресов",
  "语音唤醒 · 多模型 TTS 音色 · 实时对讲调音": "Активация голосом · голоса TTS разных моделей · настройка рации в реальном времени",
  "已开启": "Включено",
  "已配置": "Настроено",
  "存储 · 通知 · 悬浮窗 · 电池 · root · Shizuku · 无障碍": "Память · уведомления · поверх других окон · батарея · root · Shizuku · спец. возможности",
  "关掉用不到的，省上下文": "Отключите лишнее — сэкономите контекст",
  "在手机上自己编译 / 打包 / 签名（可选，约 193MB）": "Сборка / упаковка / подпись прямо на телефоне (необязательно, около 193 МБ)",
  "时光机全站备份": "Полная резервная копия «Машины времени»",
  "一键打包记忆库、历史会话与配置": "Одним нажатием упаковать память, историю сессий и настройки",
  "立即备份": "Создать копию сейчас",
  "界面主题": "Тема интерфейса",
  "跟随系统": "Как в системе",
  "浅色": "Светлая",
  "深色": "Тёмная",
  "检查更新": "Проверить обновления",
  "安卓壳设置": "Настройки Android-оболочки",
  "引擎端口 · 版本与内核信息": "Порт движка · версия и данные ядра",
  "当前版本 ": "Текущая версия ",
  "检查": "Проверить",
  "QQ 交流群": "Группа QQ",
  "群号 1050918023 · 装不上、想问两句都可以来": "Номер группы 1050918023 · заходите, если не ставится или есть вопросы",
  "正在打开 QQ 群…": "Открываем группу QQ…",
  "群号 1050918023，复制到 QQ 里搜索即可": "Номер группы 1050918023 — скопируйте и найдите в QQ",
  "加入": "Вступить",
  "开源主页与 Star 支持": "Открытый репозиторий и поддержка звёздами",
  "欢迎前往 GitHub 给作者点一颗 ⭐ 支持！": "Поставьте автору ⭐ на GitHub в знак поддержки!",
  "正在打开 GitHub 开源主页…": "Открываем страницу проекта на GitHub…",
  "去 Star ⭐": "Поставить ⭐",
  "覆盖安装后需要重新解压；平时只用到「启动引擎」。": "После установки поверх нужно распаковать заново; в обычной работе достаточно «Запустить движок».",
  "需要在更新后的安卓 App 内使用": "Нужно обновлённое Android-приложение",
  "无效附件大小": "Недопустимый размер вложения",
  "分享附件总量超过 32MB": "Общий размер вложений для отправки превышает 32 МБ",
  "附件分块不完整": "Части вложения переданы не полностью",
  "附件长度不匹配": "Длина вложения не совпадает",
  "草稿暂时不可编辑，请稍后重试": "Черновик сейчас нельзя редактировать, попробуйте позже",
  "草稿已改变，请重新选择加入草稿": "Черновик изменился — снова нажмите «В черновик»",
  "听写已加入草稿": "Диктовка добавлена в черновик",
  "草稿已改变，转写已保留，可手动加入": "Черновик изменился; расшифровка сохранена, её можно добавить вручную",
  "未识别到内容": "Ничего не распознано",
  "听写已取消": "Диктовка отменена",
  "自动挂载失败：": "Не удалось добавить автоматически: ",
  "，可点「加入草稿」": "; нажмите «В черновик»",
  "App 没响应，等两秒再点一次。": "Приложение не отвечает — подождите пару секунд и нажмите ещё раз.",
  "root / Shizuku 二选一即可（root 优先）。root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；设备没 root 时这一项显示「本机无 root」。": "Достаточно root или Shizuku (root в приоритете). root может выдать этому приложению только вы через root-менеджер (Magisk / KernelSU); на устройстве без root этот пункт показывает «На устройстве нет root».",
  "内核就是引擎跑的那棵 node 包（bin.js + node_modules），随 APK 一起出厂，不经任何替换。": "Ядро — это тот самый node-пакет, который запускает движок (bin.js + node_modules). Оно поставляется вместе с APK и никак не подменяется.",
  "介绍": "О приложении",
  "开源说明": "Открытый исходный код",
  "问题自查": "Самодиагностика проблем",
  "插件开关": "Переключатели плагинов",
  "关掉的插件不加载，改完重启引擎生效": "Отключённые плагины не загружаются; после изменения перезапустите движок",
  "这个 App 是什么、里面有什么、占多少空间": "Что это за приложение, что внутри и сколько места занимает",
  "MIT 为主，虚拟屏那部分来自 Operit": "В основном MIT; часть с виртуальным экраном — из Operit",
  "起不来、装不上、权限没反应，先看这里": "Не запускается, не ставится, разрешения не работают — начните отсюда",
  "正在用浏览器打开…": "Открываем в браузере…",
  "把电脑上的 DeepSeek Harness 整个搬进安卓：引擎、会话、插件、技能、记忆都在本机跑，不依赖电脑，也不是网页套壳。": "DeepSeek Harness с компьютера целиком переехал на Android: движок, сессии, плагины, навыки и память работают прямо на телефоне. Компьютер не нужен, и это не веб-страница в обёртке приложения.",
  "里面有什么": "Что внутри",
  "和电脑版 DSH 的关系": "Связь с настольной версией DSH",
  "内核是同一套 @deepseek-ai/dsh，能力对齐；差别在壳 —— 手机上多了无障碍、通知、NFC、悬浮球、虚拟屏这些「系统级手脚」，也多了对应的权限要你给。": "Ядро — тот же @deepseek-ai/dsh, возможности совпадают. Разница в оболочке: на телефоне появляются «системные руки» — спец. возможности, уведомления, NFC, плавающий шарик, виртуальный экран, — и соответствующие разрешения, которые нужно выдать.",
  "体积与占用": "Размер и занимаемое место",
  "安装包约 117 MB；安装后应用数据约 0.6 GB（运行时 + 引擎 + 会话）；构建环境另外按需下载，约 193 MB、解压后约 340 MB。不需要 root，只有虚拟屏这类特权能力才要 root 或 Shizuku。": "APK — около 117 МБ; данные приложения после установки — около 0,6 ГБ (среда выполнения + движок + сессии); среда сборки скачивается отдельно по необходимости — около 193 МБ, после распаковки около 340 МБ. root не требуется: он нужен только для привилегированных функций вроде виртуального экрана.",
  "数据在哪": "Где хранятся данные",
  "全部在应用私有目录里，卸载即清空 —— 所以升级请覆盖安装，不要卸载重装。要挪机器或怕出事，用「恢复 → 备份与恢复」导出成单个文件。": "Всё в приватном каталоге приложения и удаляется при деинсталляции — поэтому обновляйтесь установкой поверх, а не через удаление. Для переноса на другой телефон или на всякий случай экспортируйте всё одним файлом в «Восстановление → Резервное копирование и восстановление».",
  "本仓库整体是 MIT：你可以自由使用、修改、再发布，保留版权声明与许可原文即可。": "Репозиторий целиком под MIT: используйте, изменяйте и распространяйте свободно — достаточно сохранить уведомление об авторских правах и текст лицензии.",
  "本仓库主体": "Основная часть репозитория",
  "App 外壳、四个自研插件、随包技能、补丁面、构建脚本与文档 —— MIT License，Copyright (c) 2026 zhou-gu24。": "Оболочка приложения, четыре собственных плагина, встроенные навыки, патчи, скрипты сборки и документация — MIT License, Copyright (c) 2026 zhou-gu24.",
  "虚拟屏（vscreen）": "Виртуальный экран (vscreen)",
  "这一块移植自 Operit 的 shower 模块，按 LGPL-3.0 分发。改它的文件要沿用 LGPL-3.0 并保留原始声明；仓库其余部分不受影响，不必跟着开源。本仓库本身就是它的完整对应源码，随时可以取下来自己编译。": "Эта часть портирована из модуля shower проекта Operit и распространяется по LGPL-3.0. Изменённые файлы должны остаться под LGPL-3.0 с исходными уведомлениями об авторских правах; на остальной репозиторий это не распространяется, его не нужно открывать. Этот репозиторий и есть полный соответствующий исходный код — его можно взять и собрать самостоятельно.",
  "上游与依赖": "Исходный проект и зависимости",
  "旧安卓壳与适配层": "Старая Android-оболочка и слой адаптации",
  "旧版安卓壳与适配层来自 woaiys3 的 deepseek-harness-android-app（MIT License，Copyright (c) 2026 woaiys3）这份早期 DSH 安卓移植：壳骨架（WebView + Service 结构、payload 打包、权限引导）与当时的安卓适配都出自那份代码，本项目早期也在其上做过补丁与增强；此后旧壳与旧适配层一直没再专门优化。": "Старая Android-оболочка и слой адаптации взяты из deepseek-harness-android-app от woaiys3 (MIT License, Copyright (c) 2026 woaiys3) — раннего порта DSH на Android: каркас оболочки (WebView + Service, упаковка payload, первичная настройка разрешений) и тогдашняя адаптация под Android вышли из того кода; этот проект поначалу тоже дописывал и улучшал их, а затем старую оболочку и слой адаптации перестали отдельно развивать.",
  "当前的壳与适配层（已重构）": "Текущая оболочка и слой адаптации (переписаны)",
  "现在的安卓壳（shell-v2）与适配层（统一的系统桥，图像、文件锁、PTY、ripgrep 与平台桥）已重构：壳核心、系统桥与平台桥都是新写的实现，不再沿用旧壳的 MainActivity；旧壳（v118）冻结只读、仅作历史参照，不参与当前版本的发货。旧骨架的 MIT 版权与许可声明保留在 LICENSE / THIRD_PARTY_NOTICES 和本节中。": "Текущие Android-оболочка (shell-v2) и слой адаптации (единый системный мост: изображения, блокировки файлов, PTY, ripgrep и платформенные мосты) переписаны: ядро оболочки, системный и платформенные мосты — новые реализации, MainActivity старой оболочки больше не используется. Старая оболочка (v118) заморожена только для чтения и служит историческим примером, в текущий выпуск не входит. Уведомления об авторских правах и лицензии MIT старого каркаса сохранены в LICENSE / THIRD_PARTY_NOTICES и в этом разделе.",
  "引擎内核是 @deepseek-ai/dsh，版权归 DeepSeek，本项目不对它主张任何权利；Shizuku 走 Apache-2.0；APK 内的 Node 运行时与 npm 依赖各归原许可。": "Ядро движка — @deepseek-ai/dsh, авторские права у DeepSeek, проект не заявляет на него никаких прав; Shizuku — Apache-2.0; Node-среда выполнения и npm-зависимости внутри APK — под своими лицензиями.",
  "随包技能": "Встроенные навыки",
  "部分技能的交互与原型思路借鉴自 DSH 与开源社区的创作者，针对安卓端重写过，不是原样搬运。": "Часть навыков заимствует идеи интерфейса и прототипов у DSH и авторов из открытого сообщества, но переписана под Android, а не скопирована как есть.",
  "看 LICENSE": "Открыть LICENSE",
  "看第三方声明": "Открыть THIRD_PARTY_NOTICES",
  "下面按「最常见、最容易自己解决」排序。真解决不了，把版本号、机型、Android 版本、复现步骤和日志带上，去群里或 Issue 说。": "Ниже — от самого частого и простого в решении. Если справиться не вышло, принесите в группу или Issue номер версии, модель телефона, версию Android, шаги воспроизведения и лог.",
  "引擎起不来 / 一直转圈": "Движок не запускается / бесконечно крутится",
  "首次启动在解压运行时（几百 MB），视机型 1–3 分钟，先给它时间。反复失败看「恢复 → 安全模式」：它会旁置坏掉的配置、不动你的数据，通常能救回来。曾经装过插件把配置写坏的，基本都在这一步好。": "Первый запуск распаковывает среду выполнения (несколько сотен МБ) и занимает 1–3 минуты в зависимости от модели телефона — дайте ему время. Если снова и снова не выходит, зайдите в «Восстановление → Безопасный режим»: он отложит сломанную конфигурацию, не трогая данные, и обычно спасает. Конфигурации, которые ломали плагины, почти всегда чинятся здесь.",
  "装不上 / 覆盖安装失败": "Не устанавливается / установка поверх не удалась",
  "报 UPDATE_INCOMPATIBLE 说明手机上已有签名不同的同名包（官方原版、别人的包、或你自己出的包），不是故障。⛔ 先别卸载：先「恢复 → 备份与恢复」导出全部数据，再决定。报 VERSION_DOWNGRADE 是要装的版本更低，换新版本或先备份再卸载。解析包错误一般是下载不完整，重下并核对 SHA-256。": "Ошибка UPDATE_INCOMPATIBLE означает, что на телефоне уже есть приложение с тем же именем, но другой подписью (официальная сборка, чужая сборка или ваша собственная) — это не поломка. ⛔ Не удаляйте пока: сначала экспортируйте все данные через «Восстановление → Резервное копирование и восстановление», потом решайте. VERSION_DOWNGRADE значит, что устанавливаемая версия ниже установленной: возьмите свежую сборку или сделайте копию и удалите приложение. Ошибка разбора пакета обычно означает недокачанную загрузку — скачайте заново и сверьте SHA-256.",
  "root / Shizuku 显示未授权": "root / Shizuku показывают «не разрешено»",
  "root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；没 root 的设备这一项会写「本机无 root」。Shizuku 要在 Shizuku 应用里授权本应用，并且每次重启后重新启动 Shizuku 服务。两个都没有也能聊天，只是特权类功能不可用。": "root может выдать этому приложению только вы через root-менеджер (Magisk / KernelSU); на устройстве без root этот пункт показывает «На устройстве нет root». Shizuku нужно разрешить приложению в самом Shizuku, а после каждой перезагрузки заново запускать сервис Shizuku. Можно общаться без обоих — недоступны только привилегированные функции.",
  "想自己出包": "Хотите собрать пакет сами",
  "先装「自建环境」（主包不含，约 193MB 下载 / 解压后约 340MB）。装完你在对话里说一句「出个包」就行，编译、打包、签名、装机我全在这台手机上做完，不用你敲命令。": "Сначала установите среду сборки (в основной пакет не входит; загрузка около 193 МБ, после распаковки около 340 МБ). Когда она готова, скажите в чате «собери пакет» — и я скомпилирую, упакую, подпишу и установлю всё на этом телефоне, команды вводить не придётся.",
  "看常见问题": "Открыть частые вопросы",
  "看自建环境与出包": "Открыть раздел о среде сборки и сборке пакетов",
  "版本与更新": "Версия и обновления",
  "说明": "О приложении",
  "反馈": "Обратная связь",
  "版本、开源说明、常见问题与反馈": "Версия, лицензии, частые вопросы и обратная связь",
  "备份与迁移": "Резервное копирование и перенос",
  "一键打包全部（含记忆库与会话），或从备份整体还原": "Собрать всё одним нажатием (включая память и сессии) или восстановить из копии целиком",
  "一次打包全部：记忆库、所有会话、模型通道、账号凭据、技能与工具，存到 Download/DSH_Backups。还原前会自动先存一份当前状态。": "Одним проходом упаковывается всё: хранилище памяти, все сессии, каналы моделей, учётные данные, навыки и инструменты — в Download/DSH_Backups. Перед восстановлением текущее состояние автоматически сохраняется.",
  "备份与还原": "Резервное копирование и восстановление",
  "一键备份全部": "Сделать полную копию",
  "记忆库 + 历史会话 + 全部配置，打成一个 .dshbackup": "Память, история сессий и все настройки — в одном .dshbackup",
  "一键还原": "Восстановить всё",
  "选 .dshbackup，整体覆盖记忆库、会话与配置": "Выберите .dshbackup, чтобы целиком перезаписать память, сессии и настройки",
  "会用备份里的记忆库、所有会话与配置覆盖现在这份。还原前会先自动存一份当前状态。继续？": "Память, все сессии и настройки будут перезаписаны данными из копии. Перед восстановлением текущее состояние сохраняется автоматически. Продолжить?",
  "导入旧备份": "Импортировать старую копию",
  "选择旧版导出的 zip 压缩包，还原 dshhome": "Выберите zip, экспортированный старой версией, чтобы восстановить dshhome",
  "只有旧版导出的 zip 才走这里。旧格式不含记忆库，要连记忆一起备份，用上面的「一键备份全部」。": "Сюда подходят только zip из старых версий. Старый формат не содержит памяти; чтобы забрать и её, используйте «Сделать полную копию» выше.",
  "用出厂配置启动引擎：会话、凭证、设置都还在，只把 profile 的用户层旁置。怀疑是自己改坏了的时候，先在这儿进一次，能起来就说明问题在配置里。": "Запуск движка с заводской конфигурацией: сессии, учётные данные и настройки остаются, откладывается только пользовательский слой профиля. Если подозреваете, что сами что-то сломали, начните с этого: если движок стартует, дело в конфигурации.",
  "这套工具是给我用的，你不用自己敲命令。装上之后，你在对话里说一句「出个包」或者「重新打一版」，我就自己编译、打包、签名、装机 —— 全程在这台手机上，不碰电脑。": "Эти инструменты нужны мне; вам не придётся вводить команды. После установки скажите в чате «собери пакет» или «пересобери» — и я сам скомпилирую, упакую, подпишу и установлю. Всё на этом телефоне, компьютер не нужен.",
  "装上的是什么": "Что именно устанавливается",
  "下载 193MB，解压 340MB": "Скачать 193 МБ, после распаковки — 340 МБ",
  "三个分卷，整包 201,977,543 字节；解压出来 1999 个条目、339MB。不装也能用 App，只是不能在这台手机上出包。": "Три тома, весь пакет — 201 977 543 байта; после распаковки — 1999 элементов и 339 МБ. Без неё приложением тоже можно пользоваться, просто не получится собирать пакеты на этом телефоне.",
  "这台机器上现在约 1.7GB": "Сейчас на этом телефоне около 1,7 ГБ",
  "比解压出来的多出约 1.4GB，都是解压之后才用 apk add 补装的：chromium 240MB、tesseract 语言包 65MB、中日韩字体 92MB、gcc 和 python 各几十兆。出包本身只要 JDK 和那套工具链，补装的是别的活要用的。": "Это примерно на 1,4 ГБ больше распакованного: доустанавливается через apk add уже после распаковки — chromium 240 МБ, языковые пакеты tesseract 65 МБ, шрифты для китайского, японского и корейского 92 МБ, gcc и python по несколько десятков МБ. Для самой сборки пакета нужны только JDK и тот набор инструментов; остальное — для других задач.",
  "一个 Alpine 加一套安卓工具链": "Alpine и набор Android-инструментов",
  "Alpine 里带 OpenJDK 17 负责编译；工具链是 android.jar 和 d8 负责打包、apksigner 负责签名。都是出包那几步要用的东西。": "В Alpine установлен OpenJDK 17 для компиляции; набор инструментов — android.jar и d8 для упаковки, apksigner для подписи. Всё это нужно для шагов сборки.",
  "⚠️ 解压必须落在内部存储：Alpine 里有九百多个符号链接，/sdcard 是 FUSE，存不了符号链接，放上去全变坏链接。下载好的分卷放在手机存储的 DeepSeekHarness/buildenv，卸载 App 也不会丢；解压出来的在 App 私有目录，卸载才清 —— 所以重装之后不用重新下载，重新解压一次就行。": "⚠️ Распаковывать нужно во внутреннее хранилище: в Alpine больше девятисот символических ссылок, а /sdcard — это FUSE, где символические ссылки не хранятся и превращаются в битые. Скачанные тома лежат в DeepSeekHarness/buildenv во внутренней памяти телефона и переживают удаление приложения; распакованное — в приватном каталоге приложения и очищается только при удалении. Поэтому после переустановки скачивать заново не нужно — достаточно ещё раз распаковать.",
  "出包时会碰到的三件事": "Три вещи, которые случатся при сборке",
  "装机那一下，这个对话会断": "Установка прервёт этот диалог",
  "覆盖安装会杀掉正在运行的 App，引擎跟着重启。所以在对话里让我出包时，最后一步我会先跟你说一声，不会闷头装。": "Установка поверх завершает работающее приложение, движок перезапускается вместе с ним. Поэтому, когда вы просите меня собрать пакет, перед последним шагом я вас предупрежу, а не установлю молча.",
  "自己用的包和发给别人的包不是同一把钥匙": "Для себя и для других — разные ключи подписи",
  "你今天装的这份用装机钥匙，自建出来的包签同一把就能原地覆盖；发给别人的发行包必须用发行钥匙，签错了他只能卸载重装，数据全没。": "Сегодняшняя установка подписана установочным ключом; собранный вами пакет с той же подписью встанет поверх неё. Пакет для другого человека должен быть подписан ключом выпуска: ошибётесь с ключом — ему придётся удалить и переустановить приложение, и все данные пропадут.",
  "版本号得显式写": "Номер версии нужно указывать явно",
  "不写就沿用骨架的旧版本号，比已装的那份低时系统会直接拒装，看起来像包坏了。": "Если не указать, останется старый номер от каркаса; когда он ниже установленного, система просто откажется устанавливать — выглядит как битый пакет.",
  "自己出一次包": "Собрать пакет самому",
  "一条命令就够": "Достаточно одной команды",
  "在源码目录里跑这行：编译 App 侧 Java、套 overlay、打包、写版本、签名、自检，全是它。两个环境变量自己填，版本号编码要比手机上已装的大。": "Запустите в каталоге исходников: команда компилирует Java-часть приложения, применяет overlay, упаковывает, прописывает версию, подписывает и проверяет. Две переменные окружения укажите сами; versionCode должен быть больше установленного на телефоне.",
  "拆开跑也行": "Можно запускать по шагам",
  "想看清每一步就拆成下面几行。注意这里没带启动页那两个 asset：改过启动页的话，还是用上面那条命令。": "Если хотите видеть каждый шаг, разбейте на строки ниже. Учтите: здесь не подключены два ресурса стартового экрана — если меняли стартовый экран, используйте команду выше.",
  "复制出包命令": "Скопировать команды сборки",
  "出包命令已复制": "Команды сборки скопированы",
  "复制没成功，手动选中上面那几行吧": "Скопировать не удалось — выделите строки выше вручную",
  "GitHub · 欢迎 Star 支持": "GitHub · звёзды приветствуются",
  "MIT 与第三方许可": "MIT и лицензии третьих сторон",
  "一个内置的 Node 运行时加引擎内核，一个装技能的 dshhome 层，四个自研插件（设置二级页、虚拟屏、通知、文件），还有三十多个随包技能。数据都在应用私有目录，不占主屏可见空间。": "Встроенная среда Node и ядро движка, слой dshhome для навыков, четыре собственных плагина (подразделы настроек, виртуальный экран, уведомления, файлы) и более тридцати встроенных навыков. Данные лежат в приватном каталоге приложения и не занимают место на главном экране.",
  "先关掉这一页再进来试试；还不行就重启 App。": "Закройте эту страницу и зайдите снова; если не поможет — перезапустите приложение.",
  "全部在应用私有目录里，卸载即清空 —— 所以升级请覆盖安装，不要卸载重装。要挪机器或怕出事，用「备份与迁移」导出成单个文件。": "Всё в приватном каталоге приложения и удаляется при деинсталляции — поэтому обновляйтесь установкой поверх, а не через удаление. Для переноса на другой телефон или на всякий случай экспортируйте всё одним файлом в «Резервное копирование и перенос».",
  "它通过手机壳的桥（dshshell）读取状态与执行动作；桌面浏览器里没有这条通道。": "Он читает состояние и выполняет действия через мост оболочки (dshshell); в настольном браузере такого канала нет.",
  "常见问题自查": "Частые проблемы и решения",
  "应用": "Приложение",
  "开源主页": "Репозиторий",
  "报 UPDATE_INCOMPATIBLE 说明手机上已有签名不同的同名包（官方原版、别人的包、或你自己出的包），不是故障。先别卸载：先「备份与迁移」导出全部数据，再决定。报 VERSION_DOWNGRADE 是要装的版本更低，换新版本或先备份再卸载。解析包错误一般是下载不完整，重下并核对 SHA-256。": "Ошибка UPDATE_INCOMPATIBLE означает, что на телефоне уже есть пакет с тем же именем, но другой подписью (официальная сборка, чужая сборка или ваша собственная) — это не поломка. Не удаляйте пока: сначала экспортируйте все данные через «Резервное копирование и перенос», потом решайте. VERSION_DOWNGRADE значит, что устанавливаемая версия ниже: возьмите свежую сборку или сделайте копию и удалите приложение. Ошибка разбора пакета обычно означает недокачанную загрузку — скачайте заново и сверьте SHA-256.",
  "支持": "Поддержка",
  "设置页出错了": "Ошибка на странице настроек",
  "说明类型": "Разделы справки",
  "这一页只在安卓应用内可用": "Эта страница доступна только в Android-приложении",
  "这个 App 是什么": "Что это за приложение",
  "这个项目": "Этот проект",
  "首次启动在解压运行时（几百 MB），视机型 1–3 分钟，先给它时间。反复失败看「安全模式」：它会旁置坏掉的配置、不动你的数据，通常能救回来。曾经装过插件把配置写坏的，基本都在这一步好。": "Первый запуск распаковывает среду выполнения (несколько сотен МБ) и занимает 1–3 минуты в зависимости от устройства — дайте время. Если снова и снова не выходит, загляните в «Безопасный режим»: он отложит сломанную конфигурацию, не трогая данные, и обычно спасает. Конфигурации, сломанные плагинами, почти всегда чинятся здесь.",
  " · 正在安装，请保持网络与前台。": " · Установка; не выключайте сеть и держите приложение на переднем плане.",
  " · 装好立即生效，不用重启": " · после установки работает сразу, перезапуск не нужен",
  " 项": " шт.",
  " 项 · 本机不支持 ": " шт. · не поддерживается на устройстве ",
  "待处理 ": "В ожидании ",
  "待处理 {pending} 项 · 本机不支持 {blocked} 项": "В ожидании {pending} шт. · не поддерживается на устройстве {blocked} шт.",
  "AI 工作区": "Рабочая область ИИ",
  "API Key": "API Key",
  "API 地址": "Адрес API",
  "docx / xlsx / pptx 的页面预览": "Просмотр страниц docx / xlsx / pptx",
  "一个 .dshbackup 文件，打包记忆库、所有会话、模型通道、账号凭据、技能与工具。": "Один файл .dshbackup: база памяти, все сессии, каналы моделей, учётные данные, навыки и инструменты.",
  "一口气说「小鲸鱼，帮我查天气」，连贯执行。": "Скажите одной фразой «小鲸鱼, какая погода» — и всё выполнится сразу.",
  "上一次": "Предыдущий",
  "下载": "Скачать",
  "下载中 ": "Загрузка ",
  "下载约 48MB，解压后约 150MB": "Загрузка около 48 МБ, после распаковки около 150 МБ",
  "不可用": "Недоступно",
  "今日支出与未取提醒": "Траты за сегодня и напоминания о неполученном",
  "今日记账": "Учёт за сегодня",
  "从备份文件还原": "Восстановить из файла резервной копии",
  "从旧版 zip 导入还原": "Восстановить из старого zip",
  "旧版 zip 导入（已停用）": "Импорт старого zip (отключён)",
  "已停用：旧版 zip 不再支持导入还原，请使用上面的 .dshbackup 全站备份。": "Отключено: импорт старого zip больше не поддерживается; используйте полную резервную копию .dshbackup выше.",
  "只支持 .dshbackup 全站备份还原；旧版 zip 格式已不再支持导入。还原前都会自动先存一份当前状态。": "Поддерживается только восстановление из полной копии .dshbackup; импорт старого zip больше не работает. Перед восстановлением текущее состояние сохраняется автоматически.",
  "已取消 · 新壳固定只监听 127.0.0.1（H05 局域网访问已取消）": "Отменено · новая оболочка слушает только 127.0.0.1 (доступ по локальной сети отменён в H05)",
  "局域网访问已在 H05 取消：引擎固定只监听 127.0.0.1；跨设备剪贴板与文件箱仍按 node 侧接口工作。": "Доступ по локальной сети отменён в H05: движок слушает только 127.0.0.1; буфер обмена между устройствами и приёмник файлов по-прежнему работают через node-API.",
  "令牌走明文 HTTP，同网段可嗅探，只在可信 Wi-Fi 下开启；不用时记得关掉。": "Токен передаётся по незашифрованному HTTP и может быть перехвачен в той же сети; включайте только в доверенном Wi-Fi и выключайте, когда не нужно.",
  "体积": "Размер",
  "余额": "Баланс",
  "保持当前": "Оставить текущий",
  "免令牌": "Без токена",
  "全站备份": "Полная резервная копия",
  "全部": "Все",
  "全部流水": "Все операции",
  "关掉的插件不加载：工具不进 AI 的工具表，也少占上下文。": "Отключённые плагины не загружаются: их инструменты не попадают в список инструментов ИИ и меньше занимают контекст.",
  "剪藏": "Вырезки",
  "加装": "Дополнения",
  "包裹与今日预算": "Посылки и бюджет на сегодня",
  "占用": "Занимает",
  "占用本地空间约 ": "Занимает около ",
  "去 Star": "Поставить ⭐",
  "只支持旧版导出的压缩包；不含记忆库，会覆盖 dshhome": "Только архивы старых версий; без хранилища памяти, перезаписывает dshhome",
  "只旁置": "Только откладывает",
  "可出包": "Готово к сборке",
  "唤醒": "Активация",
  "唤醒后的交互": "Взаимодействие после активации",
  "唤醒词": "Слова-активаторы",
  "喊唤醒词后会有提示，等你把指令说完。": "После слова-активатора прозвучит сигнал, и система дождётся вашей команды.",
  "回复结束后自动播报": "Автоматически читать ответы вслух",
  "壳侧尚未提供安全模式状态": "Оболочка ещё не передаёт состояние безопасного режима",
  "壳侧尚未提供插件数据": "Оболочка ещё не передаёт данные плагинов",
  "壳侧尚未提供权限数据": "Оболочка ещё не передаёт данные разрешений",
  "壳侧尚未提供自建环境状态": "Оболочка ещё не передаёт состояние среды сборки",
  "AI 回复时会在桌宠旁飘出一张小卡片，显示最新一段回复。": "При ответе ИИ рядом с питомцем появляется карточка с последним фрагментом ответа.",
  "在主屏上显示虚拟屏的预览小窗，可展开、缩放，点画面即可操作。": "Показывает на главном экране окошко предпросмотра виртуального экрана; его можно развернуть, масштабировать и нажимать прямо по картинке.",
  "复制地址": "Копировать адрес",
  "复制失败": "Не удалось скопировать",
  "存到 Download/DSH_Backups": "Сохраняется в Download/DSH_Backups",
  "它不随安装包分发，用到再装（下载约 48MB）。不装只影响这几种文档的预览，其它功能不受影响。": "В APK не входит, устанавливается по необходимости (около 48 МБ). Без него недоступен только просмотр этих форматов, остальные функции работают.",
  "安装中": "Установка",
  "安装失败": "Ошибка установки",
  "完全不动": "Ничего не трогается",
  "官方": "Официальный",
  "官方音色": "Официальные голоса",
  "定时任务": "Задачи по расписанию",
  "实时开麦": "Включить микрофон",
  "局域网访问开关依赖壳的 /lan 路由与真实 LAN 绑定（H05）；新壳尚未迁移，这里先禁用。跨设备剪贴板与文件箱仍按 node 侧接口工作。": "Переключатель доступа по локальной сети зависит от маршрута /lan и реальной привязки к LAN в оболочке (H05); новая оболочка их ещё не перенесла, поэтому он здесь отключён. Буфер обмена между устройствами и приёмник файлов по-прежнему работают через node-API.",
  "已启用": "включено",
  "已复制地址": "Адрес скопирован",
  "带令牌": "С токеном",
  "开关": "Переключатели",
  "开麦": "Микрофон",
  "当前手机剪贴板": "Буфер обмена телефона",
  "当前状态": "Текущее состояние",
  "待取包裹": "Посылки к получению",
  "待命监听中 · 喊出唤醒词自动开麦": "Ожидание · произнесите слово-активатор, и микрофон откроется",
  "待处理": "Ожидает",
  "待授权": "Нужно разрешение",
  "思考深度 ": "Глубина рассуждений ",
  "手机出包工具链": "Набор инструментов сборки на телефоне",
  "拉取音色": "Загрузить голоса",
  "按蓝牙耳机播放/暂停键，或长按桌宠小鲸鱼悬浮球，也可一键唤醒语音对讲。": "Нажмите кнопку воспроизведения/паузы на Bluetooth-гарнитуре или удерживайте плавающий шарик-кит, чтобы включить голосовую рацию.",
  "推送文本": "Текст для отправки",
  "提示音": "Звук уведомления",
  "搜索插件": "Поиск плагинов",
  "搜索日志": "Поиск по логу",
  "搜索本机文档": "Поиск по документам телефона",
  "播放": "Воспроизвести",
  "支出": "Расходы",
  "支出 ¥{expense} · 收入 ¥{income}": "Расходы ¥{expense} · доходы ¥{income}",
  "支持多个唤醒词，逗号隔开；同音字与拼音也会容错。": "Можно задать несколько слов-активаторов через запятую; омофоны и пиньинь тоже допускаются.",
  "收入": "Доходы",
  "收入 ¥{income} · 共 {total} 笔 · 按天倒序": "Доходы ¥{income} · всего {total} зап. · новые дни первыми",
  "改动在重启引擎后生效。关掉不加载，打开则等下次启动时加载。": "Изменения вступят в силу после перезапуска движка. Отключённые не загружаются, включённые загрузятся при следующем запуске.",
  "文件箱": "Приёмник файлов",
  "新建剪藏": "Новая вырезка",
  "日志级别": "Уровень логов",
  "旧格式不含记忆库；要连记忆一起备份，用上面的「全站备份」。还原前都会自动先存一份当前状态。": "Старый формат не содержит памяти; чтобы забрать и её, используйте «Полная резервная копия» выше. Перед восстановлением текущее состояние сохраняется автоматически.",
  "还原前都会自动先存一份当前状态。": "Перед восстановлением автоматически сохраняется снимок текущего состояния.",
  "晚间复盘": "Вечерний отчёт",
  "晨间早报": "Утренняя сводка",
  "暂无待取包裹。": "Посылок к получению пока нет.",
  "最近验证码": "Последние коды",
  "有改动，重启引擎后生效": "Есть изменения; перезапустите движок",
  "朗读": "Чтение вслух",
  "本机不支持": "Не поддерживается",
  "权限已就绪": "Разрешения готовы",
  "权限待处理": "Разрешения требуют внимания",
  "查看全文": "Открыть весь лог",
  "标题": "Заголовок",
  "模型名称": "Название модели",
  "正在读取音色…": "Загрузка голосов…",
  "正文": "Текст",
  "没拉到音色也可以手填。": "Если голоса не загрузились, можно вписать вручную.",
  "没有插件。": "Плагинов нет.",
  "清空": "Очистить",
  "清空不影响正在运行的引擎，之后的新日志会继续正常写入。": "Очистка не влияет на работающий движок; новые записи продолжают добавляться.",
  "索引库": "Базы индексов",
  "结果": "Результаты",
  "自定义": "Свой",
  "自定义 TTS 接口": "Свой TTS-API",
  "角色": "Роли",
  "解压": "Распаковать",
  "解压必须落在内部存储：Alpine 里有九百多个符号链接，/sdcard 是 FUSE，存不了符号链接，放上去全变坏链接。下载好的分卷放在手机存储的 DeepSeekHarness/buildenv，卸载 App 也不会丢；解压出来的在 App 私有目录，卸载才清 —— 所以重装之后不用重新下载，重新解压一次就行。": "Распаковывать нужно во внутреннее хранилище: в Alpine больше девятисот символических ссылок, а /sdcard — это FUSE, где символические ссылки не хранятся и становятся битыми. Скачанные тома лежат в DeepSeekHarness/buildenv во внутренней памяти телефона и переживают удаление приложения; распакованное — в приватном каталоге приложения и очищается при удалении. После переустановки скачивать заново не нужно — достаточно ещё раз распаковать.",
  "警告": "Предупреждения",
  "试听": "Прослушать",
  "试听文案": "Текст для прослушивания",
  "语音交互": "Голосовое взаимодействие",
  "调整": "Настроить",
  "跟随最新": "Следовать за новым",
  "跨设备互联：电脑浏览器直连手机上的 DSH，支持跨设备剪贴板双向同步与大文件拖拽隔空投送。": "Связь устройств: DSH на телефоне открывается из браузера на компьютере, буфер обмена синхронизируется в обе стороны, а большие файлы передаются перетаскиванием.",
  "跨设备剪贴板": "Буфер обмена между устройствами",
  "运行时": "Среда выполнения",
  "还原": "Восстановить",
  "这一页需要壳侧返回 state.buildEnv；当前壳还没有这份数据。": "Этой странице нужен state.buildEnv от оболочки; текущая оболочка таких данных не даёт.",
  "这一页需要壳侧返回 state.perm；当前壳还没有这份数据。": "Этой странице нужен state.perm от оболочки; текущая оболочка таких данных не даёт.",
  "这一页需要壳侧返回 state.plugins；当前壳还没有这份数据。": "Этой странице нужен state.plugins от оболочки; текущая оболочка таких данных не даёт.",
  "选 .dshbackup，覆盖记忆库、会话与配置；还原前会先自动存一份当前状态": "Выберите .dshbackup, чтобы перезаписать хранилище памяти, сессии и настройки; перед восстановлением текущее состояние сохраняется автоматически",
  "重新安装": "Переустановить",
  "错误": "Ошибки",
  "需要壳侧返回 state.rescue；当前壳还没有这份数据。": "Нужен state.rescue от оболочки; текущая оболочка таких данных не даёт.",
  "音色名（可选）": "Название голоса (необязательно)",
  "预览引擎": "Движок предпросмотра",
  "（空）": "(пусто)",
  "这里列的是 profile 用户层可切换的插件；随包根层的工具插件由安装包托管，不在这一页。android-console（设置页宿主）也被排除，免得把自己关掉。": "Здесь перечислены только плагины, переключаемые в пользовательском слое профиля; встроенные плагины корневого слоя управляются пакетом и в этот список не входят. android-console (хост страницы настроек) тоже исключён, чтобы не отключить самого себя.",
  "热词/连续唤醒、提示音/开麦、云端 TTS 音频播放均由壳侧接管；热词待命依赖系统语音识别。": "Активация по ключевому слову / непрерывная активация, звук уведомления / микрофон и воспроизведение облачного TTS-аудио полностью на стороне оболочки; ожидание слова-активатора зависит от системного распознавания речи."
};
    const pt = {
  "引擎起不来、或者怀疑某个插件把配置写坏了，用它排除：先用最保守的配置把引擎拉起来，能起来就说明问题在配置层，不是内核坏了。": "Use isto quando o motor não inicia ou quando suspeitar que algum plugin quebrou a configuração: inicie o motor com a configuração mais conservadora. Se ele iniciar, o problema está na camada de configuração, não no kernel.",
  "现在": "Agora",
  "当前是正常启动": "No momento: início normal",
  "引擎正跑在出厂配置上，你装的插件和改过的 patch 都没生效。": "O motor está rodando na configuração de fábrica; os plugins que você instalou e os patches que editou não estão ativos.",
  "引擎跑在你自己的配置上。怀疑配置坏了的时候，从这里进一次安全模式。": "O motor está rodando na sua própria configuração. Se suspeitar que ela quebrou, entre no modo de segurança por aqui.",
  "它动了什么，没动什么": "O que ele altera e o que mantém",
  "动的只有用户层配置": "Só a configuração da camada de usuário é alterada",
  "用户层旁置只涉及 profile 里的 cordis.patch.yml 这一份：插件注册、自己加的技能、改过的 patch 都记在这里。旁置之后，引擎回到出厂配置。": "Deixar a camada de usuário de lado afeta só um arquivo: cordis.patch.yml dentro do profile. Registros de plugins, habilidades que você adicionou e patches que editou ficam todos lá. Depois de colocada de lado, o motor volta à configuração de fábrica.",
  "会话、账号、设置原封不动": "Sessões, contas e configurações ficam intactas",
  "历史会话、模型凭据、设置项各自存在别的文件里，安全模式不碰。所以进去之后旧对话还在，只是插件和自定义通道暂时不出现。": "O histórico de conversas, as credenciais dos modelos e as configurações ficam em outros arquivos que o modo de segurança não toca. Por isso as conversas antigas continuam lá; só os plugins e canais personalizados ficam temporariamente ausentes.",
  "旁置不等于删除：原文件会改名留一份带时间后缀的副本。退出安全模式时还回去；万一找不回来，用「备份与迁移」里的备份还原。": "Deixar de lado não é apagar: o arquivo original é renomeado e fica uma cópia com sufixo de data e hora. Ao sair do modo de segurança, ele volta. Se não der para recuperar, restaure pelo backup em «Backup &amp; migração».",
  "搜关键字，比如 AGENT-TURN-ERROR": "Pesquise por palavra-chave, por exemplo AGENT-TURN-ERROR",
  "只看错误": "Só erros",
  "滤框架日志": "Ocultar logs do framework",
  " 行": " linhas",
  "跟随": "Acompanhar",
  "读取中…": "Carregando…",
  "刷新": "Atualizar",
  "这个环境没有 fetch": "Nenhum fetch neste ambiente",
  "没有匹配的日志": "Nenhuma linha de log correspondente",
  "共 {total} 行 · 命中 {matched} · 显示 {shown}": "{total} linhas no total · {matched} correspondentes · {shown} exibidas",
  " · 折叠框架日志 {n} 行": " · {n} linhas do framework recolhidas",
  " · 另有 {n} 条模型轮询失败": " · mais {n} consultas de modelos falharam",
  "内嵌查看不可用：": "Visualizador embutido indisponível: ",
  "（引擎重启后才会挂上这个接口；下面三个按钮始终可用）": " (o endpoint só aparece depois que o motor reinicia; os três botões abaixo sempre funcionam)",
  "上面是内嵌查看器：能搜、能按级别筛、能盯着最新几行。下面三个按钮走系统：在独立查看器里打开全文、走系统分享、清空重来。清空不影响正在运行的引擎。": "O visualizador embutido acima permite pesquisar, filtrar por nível e acompanhar as linhas mais recentes. Os três botões abaixo usam o sistema: abrir o texto completo num visualizador separado, compartilhar ou limpar. Limpar não afeta o motor em execução.",
  "window.dshinput 缺失": "window.dshinput está ausente",
  "window.__DSH_INPUT_TOKEN 未注入": "window.__DSH_INPUT_TOKEN não foi injetado",
  "宿主没给 inputActions": "O host não forneceu inputActions",
  "会话未就绪 sessionId=undefined": "Sessão não está pronta: sessionId=undefined",
  "⚠ 分享桥未就绪：": "⚠ Ponte de compartilhamento não está pronta: ",
  "重新加载页面": "Recarregar a página",
  "收到分享": "Compartilhamento recebido",
  " · 待处理 ": " · pendente ",
  " 条": " item(ns)",
  "副本：": "Cópia: ",
  "正在接收…": "Recebendo…",
  "清理收件箱": "Limpar caixa de entrada",
  "加入草稿": "Adicionar ao rascunho",
  "忽略": "Ignorar",
  "聊天已切换，分享仍保留在收件箱": "Chat alterado; o compartilhamento continua na caixa de entrada",
  "（另有 ": " (",
  " 条待处理）": " mais pendentes)",
  "，副本已存到 ": ", cópia salva em ",
  "收到分享：": "Compartilhamento recebido: ",
  "读不到安装状态：": "Não foi possível ler o estado da instalação: ",
  "启动下载失败：": "Falha ao iniciar o download: ",
  "正在读取…": "Carregando…",
  "已安装 v": "Instalado v",
  "（占用 ": " (usando ",
  "正在下载 ": "Baixando ",
  "正在解压…": "Extraindo…",
  "安装失败：": "Falha na instalação: ",
  "未知错误": "Erro desconhecido",
  "未安装": "Não instalado",
  "文档预览组件": "Componente de visualização de documentos",
  "docx / xlsx / pptx 的预览需要一个 LibreOffice 引擎（下载约 48MB，装好后占约 150MB）。它不随安装包分发，用到再装；装好立即生效，不用重启。不装只影响这几种文档的预览，其它功能不受影响。": "Visualizar docx / xlsx / pptx precisa de um motor LibreOffice (cerca de 48 MB para baixar, cerca de 150 MB instalado). Ele não vem junto com o aplicativo; instale quando precisar. Passa a valer na hora, sem reiniciar. Sem ele, só a visualização desses formatos fica de fora; o resto continua funcionando.",
  "正在启动…": "Iniciando…",
  "下载并安装（约 48MB）": "Baixar e instalar (cerca de 48 MB)",
  "我在。": "Estou aqui.",
  "别戳，痒。": "Não cutuca, faz cócega.",
  "慢慢来，不着急。": "Calma, sem pressa.",
  "写完这段就歇会儿。": "Termina esta parte e dá um descanso.",
  "今天也一起加油。": "Hoje também vamos com tudo.",
  "记得喝水。": "Lembra de beber água.",
  "这个 bug 会怕你的。": "Esse bug tem medo de você.",
  "摸鱼也是正经事。": "Ficar à toa também é trabalho sério.",
  "嗯……让我想想。": "Hmm… deixa eu pensar.",
  "你忙，我就在旁边。": "Você trabalha, eu fico aqui do lado.",
  "我是阴阳鱼。按住我可以拖到别处。": "Sou o Yin-Yang Fish. Segure para me arrastar para outro lugar.",
  "阴阳鱼：点一下互动，按住拖动": "Yin-Yang Fish: toque para interagir, segure para arrastar",
  "请求超时": "Tempo esgotado",
  "悬浮窗还没启动，先点「召回桌宠」。": "A janela flutuante ainda não iniciou. Toque em «Chamar mascote» primeiro.",
  "连不上 App 本地桥，刷新页面再试。": "Não foi possível conectar à ponte local do aplicativo. Recarregue a página e tente de novo.",
  "动作没有成功，再点一次试试。": "A ação não deu certo. Toque mais uma vez.",
  "状态读取失败": "Falha ao ler o status",
  "连不上 App 本地桥（127.0.0.1:3081）": "Não foi possível conectar à ponte local do aplicativo (127.0.0.1:3081)",
  "动作失败": "Falha na ação",
  "已生效。": "Aplicado.",
  "桌宠已收起。": "Mascote recolhido.",
  "桌宠已召回，正在当前界面显示。": "Mascote chamado; agora aparece nesta tela.",
  "桌宠面板已打开。": "Painel do mascote aberto.",
  "流体云已开启。": "Nuvem fluida ativada.",
  "流体云已关闭。": "Nuvem fluida desativada.",
  "悬浮屏预览已开启。": "Prévia da tela virtual ativada.",
  "悬浮屏预览已关闭。": "Prévia da tela virtual desativada.",
  "状态已刷新。": "Status atualizado.",
  "检测中…": "Verificando…",
  "未连接": "Desconectado",
  "未运行": "Não está rodando",
  "在线": "Online",
  "已隐藏": "Oculto",
  "状态读不到：": "Não foi possível ler o status: ",
  "改完立即生效。点「召回桌宠」会取消贴边半藏，直接把它叫到当前界面；状态每 5 秒自动刷新。": "As alterações valem na hora. «Chamar mascote» cancela o encaixe na borda e o traz direto para esta tela; o status é atualizado a cada 5 segundos.",
  "悬浮窗现在没开：打开「显示桌宠」或点「召回桌宠」即可。": "A janela flutuante está desligada agora: ative «Mostrar mascote» ou toque em «Chamar mascote».",
  "阴阳鱼": "Yin-Yang Fish",
  "轻点 → 台词": "Toque → fala",
  "点台词 → 面板": "Toque na fala → painel",
  "长按 → 说话": "Segure → fale",
  "桌宠设置": "Configurações do mascote",
  "显示桌宠": "Mostrar mascote",
  "在桌面和其他应用上显示整只阴阳鱼（蓝鲸=DeepSeek，黑鲸=Harness）。点一下互动，按住拖动；分离/合一/循环三种形态由悬浮窗面板切换；关掉即收起悬浮窗。": "Mostrar o Yin-Yang Fish inteiro sobre a tela inicial e outros aplicativos (baleia azul = DeepSeek, baleia preta = Harness). Toque para interagir, segure para arrastar; alterne entre as formas separada, unida e em loop pelo painel da janela flutuante; desligar recolhe a janela flutuante.",
  "流体云": "Nuvem fluida",
  "AI 回复时把一张卡片飘到桌宠旁边；通知栏按钮也能开关。": "Quando a IA responde, faz uma carta flutuar ao lado do mascote; o botão na barra de notificações também liga e desliga.",
  "悬浮屏预览": "Prévia da tela virtual",
  "把虚拟屏画面实时缩到桌宠上看，适合盯自动化在做什么。": "Espelha a tela virtual em tempo real no mascote, útil para acompanhar o que a automação está fazendo.",
  "召回中…": "Chamando…",
  "召回桌宠": "Chamar mascote",
  "打开中…": "Abrindo…",
  "打开桌宠面板": "Abrir painel do mascote",
  "刷新中…": "Atualizando…",
  "刷新状态": "Atualizar status",
  "sessions.selectModel 不可用": "sessions.selectModel indisponível",
  "切换失败": "Falha ao trocar",
  "文档预览": "Prévia de documentos",
  "分享到货提示": "Aviso de chegada de compartilhamento",
  "桌宠": "Mascote",
  "最新一条": "Mais recente",
  "最旧一条": "Mais antiga",
  "最多 2.5 秒空白": "Até 2,5 s de silêncio",
  "需要在本应用内使用": "Precisa ser usado dentro deste aplicativo",
  "小鲸鱼,DeepSeek": "小鲸鱼,DeepSeek",
  "星蓝 · 官方女声": "Star Blue · voz feminina oficial",
  "官方/自然/沉稳": "oficial / natural / calmo",
  "潮汐 · 官方男声": "Tide · voz masculina oficial",
  "官方/低沉/叙事": "oficial / grave / narrativo",
  "自定义模型": "Modelo personalizado",
  "填自己的 URL / Key / 模型名": "Preencha com sua própria URL / Key / nome do modelo",
  "确认": "Confirmar",
  "关闭": "Fechar",
  "取消": "Cancelar",
  "确定": "OK",
  "前端 UI 与审美": "UI e estética do frontend",
  "界面设计、交互细节、视觉打磨和前端实现": "Design de interface, detalhes de interação, acabamento visual e implementação de frontend",
 "需求拆解、方案取舍、写清验收标准": "Divisão de requisitos, escolha de alternativas e critérios de aceitação claros",
 "发行包审计": "Auditoria do pacote de lançamento",
 "发行包安全/权限/门禁/隐私独立审计，不给实现方背书": "Auditoria independente de segurança, permissões, gates e privacidade do pacote de lançamento; não endossa quem implementou",
  "后端与复杂编码": "Backend e codificação complexa",
  "服务端、数据链路、疑难排错和复杂仓库修改": "Servidor, pipelines de dados, depuração difícil e alterações em repositórios grandes",
  "需求分析与拆解": "Análise e divisão de requisitos",
  "临时把本会话切到 Kimi max 拆需求，拆完切回；日常需求分析用子代理跑": "Trocar temporariamente esta sessão para o Kimi max para dividir os requisitos e voltar depois; use um subagente para análise de requisitos do dia a dia",
  "中文长文与翻译": "Textos longos em chinês e tradução",
  "中文长文、翻译和文档改写；不做需求或生活常识终审": "Textos longos em chinês, tradução e reescrita de documentos; não faz revisão final de requisitos nem de senso comum",
  "Go · Qwen 默认档": "Go · nível padrão do Qwen",
  "测试与第二遍查错": "Testes e segunda revisão de erros",
  "测试用例、静态查错和代码复检；不派读图任务": "Casos de teste, verificação estática e revisão de código; não atribui tarefas de leitura de imagens",
  "日常工作": "Trabalho do dia a dia",
  "日常问答、常规脚本、文档和一般工具任务": "Perguntas do dia a dia, scripts comuns, documentos e tarefas gerais de ferramentas",
  "轻量与重复任务": "Tarefas leves e repetitivas",
  "取数、转格式、摘要、分类和批量重复任务": "Extração de dados, conversão de formato, resumos, classificação e tarefas repetitivas em lote",
  "尚未读取": "Ainda não lido",
  "模型服务还在启动，稍后点“刷新状态”重试": "O serviço de modelos ainda está iniciando; daqui a pouco toque em «Atualizar status» para tentar de novo",
  "诊断失败 ": "Falha no diagnóstico ",
  "读不到模型服务：sessions=": "Não foi possível ler o serviço de modelos: sessions=",
  "，模型目录=": ", catálogo de modelos=",
  "当前会话": "Sessão atual",
  "有多个会话在主视图，请先打开一个会话。": "Há várias sessões abertas na visualização principal; abra uma primeiro.",
  "目标会话已离开主视图，请重新打开后再切换。": "A sessão de destino saiu da visualização principal; reabra e troque de novo.",
  "DeepSeek 官方已暂停使用。": "O DeepSeek oficial está suspenso no momento.",
  "目标模型不在当前目录中，请刷新后再试。": "O modelo de destino não está no catálogo atual; atualize e tente de novo.",
  "该模型未提供此思考档位，请重新选择。": "Este modelo não oferece esse nível de raciocínio; escolha outro.",
  "当前已使用此配置。": "Esta configuração já está ativa.",
  "模型切换未成功": "A troca de modelo não funcionou",
  "已切换为 ": "Trocado para ",
  "，后续请求使用新配置。": "; as próximas solicitações usam a nova configuração.",
  "模型分工": "Papéis de modelo",
  "按任务手动选模型。当前页面只操作正在打开的会话，切换时也会更新引擎默认模型。": "Escolha um modelo por tarefa. Esta página só afeta a sessão aberta, e trocar também atualiza o modelo padrão do motor.",
  "当前使用": "Em uso",
  " · 思考深度 ": " · profundidade de raciocínio ",
  "模型默认": "padrão do modelo",
  "先打开一个会话，再进入模型分工": "Abra uma sessão primeiro e depois entre em Papéis de modelo",
  "修改角色：": "Editar papel: ",
  "厂商 (provider)": "Provedor (provider)",
  "模型 id": "ID do modelo",
  " · 档位 ": " · nível ",
  "思考深度": "Profundidade de raciocínio",
  "保存": "Salvar",
  "恢复默认": "Restaurar padrão",
  "按任务选择": "Escolher por tarefa",
  "已暂停": "Suspenso",
  "使用中": "Em uso",
  "暂不使用": "Não usar por enquanto",
  "目录中不可用": "Indisponível no catálogo",
  "已选定": "Selecionado",
  "选择此角色": "Usar este papel",
  "更换模型": "Trocar modelo",
  "本次配置": "Esta configuração",
  "目标模型": "Modelo de destino",
  "保持当前档位 / 模型默认": "Manter o nível atual / padrão do modelo",
  "此模型未声明思考档位，使用模型默认值。": "Este modelo não declara níveis de raciocínio; vale o padrão do modelo.",
  "正在切换…": "Trocando…",
  "应用配置": "Aplicar configuração",
  "回到上一次配置": "Voltar à configuração anterior",
  "保持当前模型": "Manter o modelo atual",
  "参考倍率来自既有角色配置，可能变化，也不是每条消息的实际价格。模型目录可用不代表账户有余额；此页不发起付费试聊。": "Os multiplicadores de referência vêm da configuração existente dos papéis, podem mudar e não são o preço real de cada mensagem. Um modelo disponível no catálogo não significa que a conta tem saldo; esta página não inicia testes pagos.",
  "日常与重复任务中的 DeepSeek 走 dp 中继，不使用 DeepSeek 官方余额。切换模型会把当前对话上下文交给对应服务。": "O DeepSeek em tarefas do dia a dia e repetitivas passa pelo relay dp e não usa o saldo oficial do DeepSeek. Trocar de modelo entrega o contexto da conversa atual ao serviço correspondente.",
  "应用模型配置": "Aplicar configuração de modelos",
  "，思考深度 ": ", profundidade de raciocínio ",
  "周日": "dom",
  "周一": "seg",
  "周二": "ter",
  "周三": "qua",
  "周四": "qui",
  "周五": "sex",
  "周六": "sáb",
  "年": "ano",
  "月": "mês",
  "日 ": "dia ",
  "（今天）": " (hoje)",
  "（昨天）": " (ontem)",
  "读取失败（HTTP ": "Falha na leitura (HTTP ",
  "消费": "Gastos",
  "自动记账": "Registro automático",
  "全部账目": "Todos os lançamentos",
  "正在读取全部账目…": "Carregando todos os lançamentos…",
  "暂时无法读取账目，请重试。": "Não foi possível ler os lançamentos agora; tente de novo.",
  "自动记账 + 手工补录的全部流水，按天倒序。共 ": "Todos os lançamentos do registro automático e dos lançados à mão, do dia mais recente para o mais antigo. Total ",
  " 笔：支出 ¥": " lançamentos: despesas ¥",
  "，收入 ¥": ", receitas ¥",
  "读取失败：": "Falha na leitura: ",
  "这里还没有账目。": "Ainda não há lançamentos aqui.",
  "已加载合计 · 支出 ": "Total carregado · despesas ",
  " 收入 ": " receitas ",
  "加载中…": "Carregando…",
  "重试读取": "Tentar ler de novo",
  "加载更多（还有 ": "Carregar mais (faltam ",
  " 笔）": " lançamentos)",
  "你好！我是 DeepSeek 智能语音分身，随时为您服务。": "Olá! Sou o assistente de voz inteligente do DeepSeek, à sua disposição.",
  "这一页通过手机壳的桥（dshshell）执行解压 / 起引擎 / 授权等动作；桌面浏览器里没有这条通道。": "Esta página executa extração / início do motor / concessão de permissões pela ponte do shell do aplicativo (dshshell); um navegador de desktop não tem esse canal.",
  "进入模型分工": "Entrar em Papéis de modelo",
  "授予权限": "Conceder permissão",
  "root / Shizuku 二选一即可（root 优先）。root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；设备没 root 时这一项显示": "Basta root ou Shizuku (root tem prioridade). O root só pode ser concedido a este aplicativo por você em um gerenciador de root (Magisk / KernelSU); em um dispositivo sem root, este item mostra",
  "管理": "Gerenciar",
  "去授权": "Autorizar",
  "AI 工作区（可选）": "Área de trabalho de IA (opcional)",
  "未设置（AI 文件操作在内部目录）": "Não definido (arquivos da IA ficam no diretório interno)",
  "选择": "Escolher",
  "更改": "Alterar",
  "插件": "Plugins",
  "关掉的插件不加载：工具不进 AI 的工具表，也少占上下文。改动在重启引擎后生效。": "Plugins desligados não são carregados: as ferramentas deles ficam fora da tabela de ferramentas da IA e ocupam menos contexto. As alterações valem depois de reiniciar o motor.",
  "重启引擎": "Reiniciar motor",
  "插件的加载与关闭要重启引擎才生效。": "Carregar e desligar plugins só vale depois de reiniciar o motor.",
  "正在重启引擎…": "Reiniciando o motor…",
  "重启引擎生效": "Reinicie o motor para aplicar",
  "自建环境": "Ambiente de compilação própria",
  "正在安装，请保持网络与前台。": "Instalando; mantenha a rede ligada e o aplicativo em primeiro plano.",
  "取消安装": "Cancelar instalação",
  "重新安装自建环境": "Reinstalar ambiente de compilação própria",
  "下载并安装自建环境": "Baixar e instalar ambiente de compilação própria",
  "重新安装 / 修复自建环境？": "Reinstalar / reparar o ambiente de compilação própria?",
  "开始下载并安装自建环境？": "Começar a baixar e instalar o ambiente de compilação própria?",
  "（约 193MB，保持前台与网络）": " (cerca de 193 MB; mantenha em primeiro plano e com rede)",
  "已开始下载安装…": "Download iniciado…",
  "用 ": "Use ",
  " 重新安装 / 修复": " para reinstalar / reparar",
  "从 ": "Baixar de ",
  " 下载安装": " e instalar",
  "正在查询…": "Verificando…",
  "重新查询两个仓库": "Verificar os dois repositórios de novo",
  "查询两个仓库": "Verificar os dois repositórios",
  "（由 App 指定）": " (definido pelo aplicativo)",
  "当前：": "Atual: ",
  "从应用私有目录加载 · 切换会重启一次引擎": "Carregado do diretório privado do aplicativo · trocar reinicia o motor uma vez",
  "从 APK 的 payload/dshroot 加载 · 永远兜底": "Carregado do payload/dshroot do APK · sempre o fallback",
  "（使用中）": " (em uso)",
  "切换到 ": "Trocar para ",
  "切换中，引擎会重启…": "Trocando; o motor vai reiniciar…",
  "切换": "Trocar",
  "已删除": "Excluído",
  "删除": "Excluir",
  "已安装": "Instalado",
  "先校验 sha256，再解压到应用私有目录（约十几秒到一分钟），不会重启引擎。": "Verifica o sha256 e depois extrai para o diretório privado do aplicativo (de dezenas de segundos a um minuto); o motor não reinicia.",
  "安装中…": "Instalando…",
  "安装": "Instalar",
  "可安装": "Instalável",
  "目录：": "Diretório: ",
  "已回退，下次启动引擎生效": "Revertido; vale na próxima inicialização do motor",
  "语音交互与 TTS 调音台": "Interação por voz e mesa de mixagem de TTS",
  "全能语音中枢：支持端侧低功耗语音唤醒、多模型超自然 TTS 音色调优、一句话连贯问答与小鲸鱼悬浮球对讲。": "Central de voz tudo em um: ativação por voz de baixo consumo no dispositivo, ajuste natural de timbre TTS com vários modelos, perguntas e respostas em uma frase e walkie-talkie com o 小鲸鱼悬浮球.",
  "⚡ 语音唤醒与识别 (Wake-up & STT)": "⚡ Ativação por voz e reconhecimento (Wake-up & STT)",
  "语音热词唤醒": "Palavra de ativação",
  "🟢 待命监听中 · 喊出唤醒词自动开麦（支持一句话直达）": "🟢 Em escuta · diga a palavra de ativação para abrir o microfone (aceita modo de uma frase)",
  "已关闭（更省电，仍可通过长按悬浮球或耳机按键随时唤醒）": "Desligado (economiza mais bateria; ainda dá para ativar segurando a bola flutuante ou o botão do fone)",
  "自定义唤醒词": "Palavra de ativação personalizada",
  "当前唤醒词：": "Palavra de ativação atual: ",
  "（支持同音字与拼音智能容错）": " (aceita homófonos e tolerância de pinyin)",
  "请输入自定义唤醒词（支持多个，逗号隔开）：": "Digite uma palavra de ativação personalizada (várias permitidas, separadas por vírgula):",
  "修改": "Alterar",
  "唤醒交互模式": "Modo de interação por ativação",
  "双步交互：喊唤醒词 ➔ 叮~ 冒泡提示 ➔ 等待您说指令": "Em duas etapas: diga a palavra de ativação ➔ ding ➔ espere seu comando",
  "一句话直达：一口气说「小鲸鱼 帮我查天气」连贯执行（推荐）": "Uma frase só: diga «小鲸鱼, veja o tempo» de uma vez e ele executa (recomendado)",
  "一句话直达": "Uma frase só",
  "双步等待": "Duas etapas",
  "🔊 TTS 语音模型与音色调音台": "🔊 Modelos de voz TTS e mesa de mixagem",
  "自动朗读": "Leitura automática",
  "开启后助手每条回复自动朗读；关掉就完全安静": "Lê em voz alta cada resposta do assistente; desligue para ficar totalmente em silêncio",
  "开启": "Ligado",
  "TTS 播报引擎": "Motor TTS",
  "官方接口或你自己的模型，两条都真能出声": "A API oficial ou seu próprio modelo; os dois realmente geram áudio",
  "DeepSeek 官方": "DeepSeek oficial",
  "官方音色（点击切换）": "Vozes oficiais (toque para trocar)",
  "已切换音色：": "Voz trocada: ",
  "播报语速": "Velocidade da fala",
  "当前倍速：": "Velocidade atual: ",
  "x（标准为 1.0x）": "x (1,0x é o padrão)",
  "0.8x 舒缓": "0,8x lenta",
  "1.0x 标准": "1,0x padrão",
  "1.25x 快速": "1,25x rápida",
  "1.5x 极速": "1,5x máxima",
  "⚙️ 云端 TTS / 中转站 API 配置": "⚙️ Configuração de TTS na nuvem / API de relay",
  "支持 OpenAI、CosyVoice、豆包TTS、FishSpeech 等兼容接口": "Aceita interfaces compatíveis como OpenAI, CosyVoice, Doubao TTS e FishSpeech.",
  "API 地址，如 https://api.openai.com/v1/audio/speech": "URL da API, ex.: https://api.openai.com/v1/audio/speech",
  "API Key (sk-...)，留空默认使用系统环境变量": "API Key (sk-...); deixe em branco para usar a variável de ambiente do sistema",
  "模型名称，如 tts-1 / cosyvoice-v1 / doubao-tts": "Nome do modelo, ex.: tts-1 / cosyvoice-v1 / doubao-tts",
  "音色名（可选，照你的模型文档填，如 alloy / zh_female_1）": "Nome da voz (opcional; siga a documentação do seu modelo, ex.: alloy / zh_female_1)",
  "拉到 ": "Encontrei ",
  " 个音色": " vozes",
  "没拉到音色，手填就行": "Nenhuma voz encontrada; digite uma manualmente",
  "🔄 拉取音色列表": "🔄 Buscar lista de vozes",
  "已选音色：": "Voz selecionada: ",
  "🎧 实时试听与对讲调音 (Live Audition)": "🎧 Teste ao vivo e ajuste de intercom",
  "🎵 试听文案与声音测试": "🎵 Texto de teste e som",
  "输入试听文案...": "Digite o texto de teste...",
  "正在生成并播报语音…": "Gerando e reproduzindo o áudio…",
  "正在播报…": "Falando…",
  "🎵 试听当前音色": "🎵 Ouvir a voz atual",
  "已播放提示音": "Som de aviso reproduzido",
  "🔔 提示音": "🔔 Som de aviso",
  "已开麦收音": "Microfone aberto",
  "🎤 实时开麦": "🎤 Abrir microfone",
  "💡 提示：按蓝牙耳机播放/暂停键，或长按桌宠小鲸鱼悬浮球，也可一键唤醒语音对讲。": "💡 Dica: pressione play/pause no fone Bluetooth ou segure o 小鲸鱼悬浮球 para ativar o intercom por voz.",
  "智能生活助理": "Assistente de vida inteligente",
  "全自动无感感知：短信/通知验证码自动提取写入剪贴板、微信/支付宝/银行动账自动记账、快递取件码聚合与定时任务调度。": "Percepção totalmente automática: extrai códigos de verificação de SMS/notificações para a área de transferência, registra transações de WeChat/Alipay/bancos, agrega códigos de retirada de encomendas e agenda tarefas.",
  "生活助理守护进程：运行中": "Daemon do assistente de vida: em execução",
  "生活助理守护进程：未运行": "Daemon do assistente de vida: parado",
  "正在实时监听系统通知流，自动提取验证码、记账与包裹": "Ouvindo o fluxo de notificações do sistema em tempo real, extraindo automaticamente códigos, transações e encomendas",
  "启动后可在后台自动感知通知并写入剪贴板与记账数据库": "Depois de iniciado, percebe notificações em segundo plano e grava na área de transferência e no banco de lançamentos",
  "正在重启守护进程…": "Reiniciando o daemon…",
  "重启": "Reiniciar",
  "已停止守护进程": "Daemon parado",
  "停止": "Parar",
  "正在启动守护进程…": "Iniciando o daemon…",
  "启动守护": "Iniciar daemon",
  "🌟 情境模式与每日简报": "🌟 Modos de contexto e resumo diário",
  "正在生成晨间生活早报…": "Gerando o resumo matinal…",
  "早报已生成并推送系统通知": "Resumo matinal gerado e enviado como notificação",
  "☀️ 晨间早报": "☀️ Resumo matinal",
  "正在生成晚间收支复盘…": "Gerando a revisão noturna de receitas e despesas…",
  "复盘已生成并推送系统通知": "Revisão gerada e enviada como notificação",
  "🌙 晚间复盘": "🌙 Revisão noturna",
  "早晨汇总包裹与记账预算，夜间复盘今日开销流水与未取提醒": "Pela manhã, resume encomendas e o orçamento do registro; à noite, revisa os gastos de hoje e o que ainda não foi retirado",
  "📦 待取快递包裹 (": "📦 Encomendas para retirar (",
  "件)": ")",
  "正在扫描历史通知…": "Escaneando notificações anteriores…",
  "扫描通知": "Escanear notificações",
  "🎉 暂无待取包裹，所有快递都已取完！": "🎉 Nenhuma encomenda aguardando; tudo já foi retirado!",
  "快递": "Encomenda",
  "快递驿站/柜": "Ponto / armário de encomendas",
  "已标记取件完成": "Marcado como retirado",
  "已取": "Retirado",
  "💰 今日记账与消费流水": "💰 Registro e gastos de hoje",
  "支出: ": "Despesas: ",
  "  收入: ": "  Receitas: ",
  "账户余额：": "Saldo da conta: ",
  "账户": "Conta",
  "本月净收入 ": "Receita líquida do mês ",
  "本月净支出 ": "Despesa líquida do mês ",
  " · 支出 ¥": " · despesas ¥",
  " / 收入 ¥": " / receitas ¥",
  "今日暂无新记账记录。收到微信/支付宝/银行支付通知时将自动记账。": "Ainda não há novos lançamentos hoje. As transações são registradas automaticamente quando chegam notificações de pagamento do WeChat/Alipay/banco.",
  "今日还有 ": "Também hoje: ",
  " 笔未显示（进「全部账目」看）": " lançamentos ocultos (abra «Todos os lançamentos»)",
  "全部账目（共 ": "Todos os lançamentos (",
  " 笔）›": ") ›",
  "📱 最近验证码": "📱 Códigos recentes",
  "收到自动复制进剪贴板": "Copiado automaticamente para a área de transferência ao receber",
  "暂无最近验证码记录。": "Nenhum código recente.",
  "短信验证码": "Código por SMS",
  "验证码已复制": "Código copiado",
  "复制": "Copiar",
  "⏰ 定时任务 (": "⏰ Tarefas agendadas (",
  "项)": ")",
  "生活助理任务读取失败: ": "Falha ao ler as tarefas do assistente de vida: ",
  "暂无等待触发的任务。": "Nenhuma tarefa aguardando disparo.",
  "App 闹钟": "Alarme do aplicativo",
  "生活助理": "Assistente de vida",
  "每天": "Todos os dias",
  "每 ": "A cada ",
  " 分钟": " min",
  "一次性": "Uma vez",
  "等待触发": "Aguardando disparo",
  " · 下次: ": " · próxima: ",
  "正在执行生活助理任务…": "Executando tarefa do assistente de vida…",
  "立即执行": "Executar agora",
  "取消请求已提交": "Pedido de cancelamento enviado",
  "删除定时任务": "Excluir tarefa agendada",
  "确定删除 App 闹钟任务「": "Excluir a tarefa de alarme do aplicativo «",
  "」？会从任务列表里移除。注意：已经注册进系统的闹钟在老版本 App 上撤不掉，可能仍触发最后一次。": "»? Ela será removida da lista. Observação: um alarme já registrado no sistema não pode ser revogado por versões antigas do aplicativo e ainda pode disparar uma última vez.",
  "确定永久删除生活助理任务「": "Excluir permanentemente a tarefa do assistente de vida «",
  "」？删除后不会再触发，也无法从界面恢复。": "»? Ela não dispara mais e não pode ser restaurada pela interface.",
  "已删除任务: ": "Tarefa excluída: ",
  "最近执行记录 (": "Execuções recentes (",
  "暂无 App 闹钟执行记录。": "Nenhuma execução de alarme do aplicativo ainda.",
  "取消 = 暂停（阻止后续触发，已开始的会继续）；删除 = 从列表永久移除。App 闹钟任务的登记行会被清掉，但老版本 App 里已注册进系统的闹钟撤不掉，可能仍触发最后一次。": "Cancelar = pausar (bloqueia disparos futuros; os que já começaram continuam); Excluir = remover permanentemente. A linha de registro da tarefa de alarme do aplicativo é apagada, mas um alarme já registrado no sistema por versões antigas do aplicativo não pode ser revogado e ainda pode disparar uma última vez.",
  "系统权限": "Permissões do sistema",
 "本地知识库": "Base de conhecimento local",
 "局域网协同": "Colaboração em rede local",
 "本地知识库与全域检索": "Base de conhecimento local e busca global",
  "零 Token 开销端侧语义检索：全域扫描手机 Download / Documents 目录文档，支持随时快速剪藏笔记并实时构建倒排索引。": "Busca semântica no dispositivo com zero tokens: varre documentos em Download / Documents e aceita clips rápidos que montam um índice invertido em tempo real.",
  "🔍 本地全域秒级检索": "🔍 Busca local instantânea",
  "输入问题、代码关键词或文档标题...": "Digite uma pergunta, palavra-chave de código ou título de documento...",
  "检索中…": "Pesquisando…",
  "搜索": "Pesquisar",
  "未找到相关匹配段落。": "Nenhum trecho correspondente encontrado.",
  "📝 随手剪藏 (Quick Clip)": "📝 Recorte rápido (Quick Clip)",
  "笔记/剪藏标题 (如: 关键配置备份)": "Título da nota / recorte (ex.: backup de configuração importante)",
  "粘贴网页摘录、代码片段或备忘事项...": "Cole um trecho da web, snippet de código ou lembrete...",
  "剪藏成功并已自动建立索引！": "Recortado e indexado automaticamente!",
  "剪藏失败: ": "Falha ao recortar: ",
  "保存并索引": "Salvar e indexar",
  "📚 已建索引库 (": "📚 Bibliotecas indexadas (",
  " 个)": ")",
  "暂无已构建知识库。": "Nenhuma base de conhecimento criada ainda.",
  "文件: ": "Arquivos: ",
  " 个 · 切片: ": " · trechos: ",
  "局域网协同与隔空投送": "Colaboração em rede local e envio sem fio",
  "局域网访问": "Acesso à rede local",
  "已开启 · 引擎绑 ": "Ligado · motor vinculado a ",
  " · 同网段浏览器可直连": " · navegadores na mesma sub-rede podem conectar",
  "已关闭 · 只有手机自己能打开。开启会重启引擎（几秒）": "Desligado · só o próprio telefone consegue abrir. Ligar reinicia o motor (alguns segundos)",
  "已开启，引擎重启中…": "Ligado; o motor está reiniciando…",
  "已关闭局域网访问": "Acesso à rede local desligado",
  "操作失败": "Falha na operação",
  " · 带登录令牌，点开即用": " · com token de login, abra e use",
  " · 无令牌，需手动带 token": " · sem token, adicione o token manualmente",
  "令牌走明文 HTTP（同网段可嗅探），只在可信 Wi-Fi 下开启；不用时记得关掉。": "O token vai em HTTP puro (pode ser interceptado na mesma sub-rede); ligue só em Wi-Fi confiável e desligue quando não estiver usando.",
  "🌐 局域网访问地址": "🌐 Endereço na rede local",
  "未连接局域网 Wi-Fi。请连接同一 Wi-Fi 后刷新。": "Não conectado a um Wi-Fi de rede local. Conecte-se ao mesmo Wi-Fi e atualize.",
  " · 电脑浏览器直接打开": " · abra direto no navegador do computador",
  "📋 跨设备双向剪贴板": "📋 Área de transferência bidirecional",
  "输入文本推送至手机剪贴板...": "Digite um texto para enviar para a área de transferência do telefone...",
  "当前手机剪贴板: ": "Área de transferência atual do telefone: ",
  "空": "vazia",
  "已同步推送到手机剪贴板": "Enviado para a área de transferência do telefone",
  "推送到手机": "Enviar para o telefone",
  "📦 隔空投送文件箱 (": "📦 Caixa de arquivos recebidos (",
  "暂无投送文件。电脑端可通过 /lan-mesh 接口快速投送文件至手机。": "Nenhum arquivo recebido. Pelo computador, dá para enviar arquivos ao telefone pelo endpoint /lan-mesh.",
  "日志": "Logs",
  "「查看」直接看末尾 200 行；「分享」调用系统分享（QQ / 微信 / 邮件…都能选），正文里带完整日志路径与末尾 400 行。日志会随使用不断追加，太长不好读时可「清空日志」。": "«Ver» mostra as últimas 200 linhas; «Compartilhar» abre o compartilhamento do sistema (QQ / WeChat / e-mail…), com o caminho completo do log e as últimas 400 linhas. O log cresce com o uso; quando ficar longo demais, use «Limpar log».",
  "查看日志": "Ver log",
  "分享": "Compartilhar",
  "清空日志": "Limpar log",
  "\\n\\n清空不影响正在运行的引擎，之后的新日志会继续正常写入。": "\\n\\nLimpar não afeta o motor em execução; as novas linhas de log continuam sendo gravadas normalmente.",
  "日志已清空": "Log limpo",
  "运行环境": "Ambiente de execução",
  "重新解压": "Extrair de novo",
  "会覆盖内部运行环境与内核树（会话 / 凭证 / 设置都在 dshhome，不受影响）。继续？": "Isso sobrescreve o ambiente de execução interno e a árvore do kernel (sessões, credenciais e configurações ficam em dshhome e não são afetadas). Continuar?",
  "正在重新解压…": "Extraindo de novo…",
  "解压中…": "Extraindo…",
  "解压文件": "Extrair arquivos",
  "当前会话会被中断一会儿，界面会自己连回来。": "A sessão atual é interrompida por um instante; a interface reconecta sozinha.",
  "停止引擎": "Parar motor",
  "停止后这个设置页也会跟着断开，需要重新启动引擎。": "Parar também desconecta esta página de configurações; será preciso iniciar o motor de novo.",
  "正在停止引擎…": "Parando o motor…",
  "启动中…": "Iniciando…",
  "启动引擎": "Iniciar motor",
  "运行中": "Em execução",
  "端口": "Porta",
  "引擎与维护": "Motor e manutenção",
  "引擎状态每 2 秒自动刷新。端口、重新检测和内核版本在「安卓壳设置」里。": "O status do motor é atualizado automaticamente a cada 2 segundos. Porta, nova verificação e versão do kernel ficam em «Configurações do shell Android».",
  "通知历史": "Histórico de notificações",
  "查看最近 100 条 AI 通知的完整内容": "Veja o conteúdo completo das últimas 100 notificações da IA",
  "查看": "Ver",
  "暂无通知": "Nenhuma notificação ainda",
  "读取通知历史失败：": "Falha ao ler o histórico de notificações: ",
  "（无标题）": "(sem título)",
  "救援": "Resgate",
  "安全模式：已开启": "Modo de segurança: ligado",
  "安全模式": "Modo de segurança",
  "退出安全模式": "Sair do modo de segurança",
  "安全模式启动": "Iniciar no modo de segurança",
  "会把旁置的用户层还回去，并重启引擎。": "Devolve a camada de usuário deixada de lado e reinicia o motor.",
  "会旁置 profile 的用户层，用出厂配置启动引擎（会话 / 凭证 / 设置都还在）。": "Deixa de lado a camada de usuário do profile e inicia o motor com a configuração de fábrica (sessões, credenciais e configurações continuam lá).",
  "正在退出安全模式…": "Saindo do modo de segurança…",
  "正在进入安全模式…": "Entrando no modo de segurança…",
  "导出全部数据": "Exportar todos os dados",
  "把 dshhome（会话/凭证/设置）打包至 DSH_Backups": "Empacota o dshhome (sessões/credenciais/configurações) em DSH_Backups",
  "导出": "Exportar",
  "从备份导入还原": "Restaurar a partir de backup",
  "选择之前导出的 zip 压缩包，还原 dshhome": "Escolha um zip exportado antes para restaurar o dshhome",
  "选择文件": "Escolher arquivo",
  "从时光机快照还原": "Restaurar a partir de instantâneo da máquina do tempo",
  "选择时光机生成的 .dshbackup，还原全站资产（记忆 / 会话 / 配置）": "Escolha um .dshbackup gerado pela máquina do tempo para restaurar todos os ativos (memória / sessões / configuração)",
  "备份与恢复": "Backup e restauração",
  "导出 / 导入 dshhome，或从时光机快照还原全站资产": "Exportar / importar dshhome ou restaurar tudo a partir de um instantâneo da máquina do tempo",
  "导出的是 dshhome（会话 / 凭证 / 设置）。导入与快照还原会覆盖同名内容，动手前先导一份现在的。": "O que se exporta é o dshhome (sessões / credenciais / configurações). A importação e a restauração de instantâneo sobrescrevem conteúdo de mesmo nome; exporte uma cópia atual antes.",
  "会用压缩包里的 dshhome 覆盖现在这份（会话 / 凭证 / 设置）。继续？": "Isso sobrescreve o dshhome atual (sessões / credenciais / configurações) com o do arquivo. Continuar?",
  "会覆盖记忆库、会话与配置。继续？": "Isso sobrescreve o banco de memória, as sessões e a configuração. Continuar?",
  "正在还原…": "Restaurando…",
  "运行": "Execução",
  "恢复": "Recuperação",
  "内核与环境": "Kernel e ambiente",
  "关于": "Sobre",
  "知识库": "Base de conhecimento",
  "权限": "Permissões",
  "语音": "Voz",
  "局域网": "LAN",
  "生活": "Vida",
  "账本": "Livro de contas",
  "设置": "Configurações",
  "查看当前模型 · 按任务切换 · 调整思考深度": "Veja o modelo atual · troque por tarefa · ajuste a profundidade de raciocínio",
  "进入": "Abrir",
  "验证码 · 待取快递 · 自动记账 · 定时任务": "Códigos · encomendas · registro automático · tarefas agendadas",
  "守护中": "Em execução",
  "未启动": "Não iniciado",
  "秒级全文搜索 · 随手剪藏 · 0 Token 端侧 RAG": "Busca em texto completo instantânea · recorte rápido · RAG no dispositivo sem tokens",
  " 个库": " bibliotecas",
  "已就绪": "Pronto",
  "跨设备剪贴板双向同步 · 电脑文件秒传投送": "Sincronização bidirecional da área de transferência · transferência instantânea de arquivos do computador",
  " 个IP": " IPs",
  "语音唤醒 · 多模型 TTS 音色 · 实时对讲调音": "Palavra de ativação · vozes TTS de vários modelos · ajuste ao vivo",
  "已开启": "Ligado",
  "已配置": "Configurado",
  "存储 · 通知 · 悬浮窗 · 电池 · root · Shizuku · 无障碍": "Armazenamento · notificações · janela flutuante · bateria · root · Shizuku · acessibilidade",
  "关掉用不到的，省上下文": "Desligue o que não usa para economizar contexto",
  "在手机上自己编译 / 打包 / 签名（可选，约 193MB）": "Compilar / empacotar / assinar no próprio telefone (opcional, cerca de 193 MB)",
  "时光机全站备份": "Backup completo da máquina do tempo",
  "一键打包记忆库、历史会话与配置": "Empacota o banco de memória, o histórico de sessões e a configuração com um toque",
  "立即备份": "Fazer backup agora",
  "界面主题": "Tema da interface",
  "跟随系统": "Seguir o sistema",
  "浅色": "Claro",
  "深色": "Escuro",
  "检查更新": "Procurar atualizações",
  "安卓壳设置": "Configurações do shell Android",
  "引擎端口 · 版本与内核信息": "Porta do motor · informações de versão e kernel",
  "当前版本 ": "Versão atual ",
  "检查": "Verificar",
  "QQ 交流群": "Grupo de QQ",
  "群号 1050918023 · 装不上、想问两句都可以来": "Grupo 1050918023 · venha se não conseguir instalar ou quiser tirar dúvidas",
  "正在打开 QQ 群…": "Abrindo o grupo de QQ…",
  "群号 1050918023，复制到 QQ 里搜索即可": "Grupo 1050918023; copie e pesquise no QQ",
  "加入": "Entrar",
  "开源主页与 Star 支持": "Página open-source e apoio com Star",
  "欢迎前往 GitHub 给作者点一颗 ⭐ 支持！": "Dê uma ⭐ no GitHub para apoiar o autor!",
  "正在打开 GitHub 开源主页…": "Abrindo a página do GitHub…",
  "去 Star ⭐": "Dar Star ⭐",
  "覆盖安装后需要重新解压；平时只用到「启动引擎」。": "Depois de instalar por cima, é preciso extrair de novo; no dia a dia basta «Iniciar motor».",
  "需要在更新后的安卓 App 内使用": "Precisa ser usado no aplicativo Android atualizado",
  "无效附件大小": "Tamanho de anexo inválido",
  "分享附件总量超过 32MB": "Os anexos compartilhados passam de 32 MB no total",
  "附件分块不完整": "Blocos do anexo incompletos",
  "附件长度不匹配": "Comprimento do anexo não confere",
  "草稿暂时不可编辑，请稍后重试": "O rascunho não pode ser editado agora; tente de novo daqui a pouco",
  "草稿已改变，请重新选择加入草稿": "O rascunho mudou; escolha «Adicionar ao rascunho» de novo",
  "听写已加入草稿": "Ditado adicionado ao rascunho",
  "草稿已改变，转写已保留，可手动加入": "O rascunho mudou; a transcrição foi mantida e pode ser adicionada manualmente",
  "未识别到内容": "Nada reconhecido",
  "听写已取消": "Ditado cancelado",
  "自动挂载失败：": "Falha ao montar automaticamente: ",
  "，可点「加入草稿」": "; toque em «Adicionar ao rascunho»",
  "App 没响应，等两秒再点一次。": "O aplicativo não respondeu; espere dois segundos e toque de novo.",
  "root / Shizuku 二选一即可（root 优先）。root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；设备没 root 时这一项显示「本机无 root」。": "Basta root ou Shizuku (root tem prioridade). O root só pode ser concedido a este aplicativo por você em um gerenciador de root (Magisk / KernelSU); em um dispositivo sem root, este item mostra «sem root neste dispositivo».",
  "内核就是引擎跑的那棵 node 包（bin.js + node_modules），随 APK 一起出厂，不经任何替换。": "O kernel é o pacote node que o motor executa (bin.js + node_modules). Ele vem junto com o APK e nunca é substituído.",
  "介绍": "Sobre o aplicativo",
  "开源说明": "Código aberto",
  "问题自查": "Solução de problemas",
  "插件开关": "Plugins",
  "关掉的插件不加载，改完重启引擎生效": "Plugins desligados não são carregados; reinicie o motor depois de alterar",
  "这个 App 是什么、里面有什么、占多少空间": "O que é este aplicativo, o que tem dentro, quanto ocupa",
  "MIT 为主，虚拟屏那部分来自 Operit": "Principalmente MIT; a parte da tela virtual vem do Operit",
  "起不来、装不上、权限没反应，先看这里": "Não inicia, não instala ou a permissão não reage? Veja aqui primeiro",
  "正在用浏览器打开…": "Abrindo no navegador…",
  "把电脑上的 DeepSeek Harness 整个搬进安卓：引擎、会话、插件、技能、记忆都在本机跑，不依赖电脑，也不是网页套壳。": "O DeepSeek Harness do computador, inteiro no Android: motor, sessões, plugins, habilidades e memória rodam no próprio telefone, sem depender do computador, e não é um site dentro de um aplicativo.",
  "里面有什么": "O que tem dentro",
  "和电脑版 DSH 的关系": "Relação com o DSH do computador",
  "内核是同一套 @deepseek-ai/dsh，能力对齐；差别在壳 —— 手机上多了无障碍、通知、NFC、悬浮球、虚拟屏这些「系统级手脚」，也多了对应的权限要你给。": "O kernel é o mesmo @deepseek-ai/dsh, então as capacidades acompanham. A diferença está na casca: no telefone há acessibilidade, notificações, NFC, bola flutuante e tela virtual — e as permissões correspondentes que você precisa conceder.",
  "体积与占用": "Tamanho e ocupação",
  "安装包约 117 MB；安装后应用数据约 0.6 GB（运行时 + 引擎 + 会话）；构建环境另外按需下载，约 193 MB、解压后约 340 MB。不需要 root，只有虚拟屏这类特权能力才要 root 或 Shizuku。": "O APK tem cerca de 117 MB; depois de instalado, os dados do aplicativo ocupam cerca de 0,6 GB (ambiente de execução + motor + sessões). O ambiente de compilação é baixado à parte, sob demanda: cerca de 193 MB, aproximadamente 340 MB depois de extraído. Não precisa de root — só recursos privilegiados, como a tela virtual, precisam de root ou Shizuku.",
  "数据在哪": "Onde ficam os dados",
  "全部在应用私有目录里，卸载即清空 —— 所以升级请覆盖安装，不要卸载重装。要挪机器或怕出事，用「恢复 → 备份与恢复」导出成单个文件。": "Tudo fica no diretório privado do aplicativo e é apagado ao desinstalar — por isso, para atualizar, instale por cima e não desinstale antes. Para trocar de telefone ou por segurança, exporte tudo como um único arquivo em «Recuperação → Backup e restauração».",
  "本仓库整体是 MIT：你可以自由使用、修改、再发布，保留版权声明与许可原文即可。": "O repositório como um todo é MIT: você pode usar, modificar e republicar livremente, só mantendo o aviso de copyright e o texto da licença.",
  "本仓库主体": "O repositório em si",
  "App 外壳、四个自研插件、随包技能、补丁面、构建脚本与文档 —— MIT License，Copyright (c) 2026 zhou-gu24。": "A casca do aplicativo, os quatro plugins próprios, as habilidades incluídas, a superfície de patch, os scripts de compilação e a documentação — MIT License, Copyright (c) 2026 zhou-gu24.",
  "虚拟屏（vscreen）": "Tela virtual (vscreen)",
  "这一块移植自 Operit 的 shower 模块，按 LGPL-3.0 分发。改它的文件要沿用 LGPL-3.0 并保留原始声明；仓库其余部分不受影响，不必跟着开源。本仓库本身就是它的完整对应源码，随时可以取下来自己编译。": "Essa parte foi portada do módulo shower do Operit e é distribuída sob LGPL-3.0. Se você modificar esses arquivos, eles devem continuar em LGPL-3.0 com os avisos originais preservados; o resto do repositório não é afetado e não precisa acompanhar. Este repositório é o próprio código-fonte correspondente completo — dá para baixar e compilar quando quiser.",
  "上游与依赖": "Upstream e dependências",
  "旧安卓壳与适配层": "Casca Android antiga e camada de adaptação",
  "旧版安卓壳与适配层来自 woaiys3 的 deepseek-harness-android-app（MIT License，Copyright (c) 2026 woaiys3）这份早期 DSH 安卓移植：壳骨架（WebView + Service 结构、payload 打包、权限引导）与当时的安卓适配都出自那份代码，本项目早期也在其上做过补丁与增强；此后旧壳与旧适配层一直没再专门优化。": "A casca Android antiga e a camada de adaptação vêm do deepseek-harness-android-app do woaiys3 (MIT License, Copyright (c) 2026 woaiys3), um port Android inicial do DSH: o esqueleto da casca (estrutura WebView + Service, empacotamento do payload, orientação de permissões) e a adaptação Android da época vieram desse código; este projeto também fez patches e melhorias em cima dele no início e, depois disso, a casca e a camada de adaptação antigas não receberam mais otimização específica.",
  "当前的壳与适配层（已重构）": "Casca e camada de adaptação atuais (refeitas)",
  "现在的安卓壳（shell-v2）与适配层（统一的系统桥，图像、文件锁、PTY、ripgrep 与平台桥）已重构：壳核心、系统桥与平台桥都是新写的实现，不再沿用旧壳的 MainActivity；旧壳（v118）冻结只读、仅作历史参照，不参与当前版本的发货。旧骨架的 MIT 版权与许可声明保留在 LICENSE / THIRD_PARTY_NOTICES 和本节中。": "A casca Android atual (shell-v2) e a camada de adaptação (ponte de sistema unificada para imagens, travas de arquivo, PTY, ripgrep e pontes de plataforma) foram refeitas: o núcleo da casca, a ponte de sistema e as pontes de plataforma são implementações novas e não usam mais o MainActivity da casca antiga; a casca antiga (v118) está congelada em modo somente leitura, apenas como referência histórica, e não faz parte da versão atual. Os avisos de copyright e licença MIT do esqueleto antigo permanecem em LICENSE / THIRD_PARTY_NOTICES e nesta seção.",
  "引擎内核是 @deepseek-ai/dsh，版权归 DeepSeek，本项目不对它主张任何权利；Shizuku 走 Apache-2.0；APK 内的 Node 运行时与 npm 依赖各归原许可。": "O kernel do motor é @deepseek-ai/dsh, com copyright da DeepSeek, e este projeto não reivindica direitos sobre ele; o Shizuku usa Apache-2.0; o runtime Node e as dependências npm dentro do APK seguem suas próprias licenças.",
  "随包技能": "Habilidades incluídas",
  "部分技能的交互与原型思路借鉴自 DSH 与开源社区的创作者，针对安卓端重写过，不是原样搬运。": "Algumas habilidades tiveram a interação e os protótipos inspirados no DSH e em criadores da comunidade open source, e foram reescritas para o Android em vez de copiadas como estão.",
  "看 LICENSE": "Ver a LICENSE",
  "看第三方声明": "Ver os avisos de terceiros",
  "下面按「最常见、最容易自己解决」排序。真解决不了，把版本号、机型、Android 版本、复现步骤和日志带上，去群里或 Issue 说。": "Abaixo, a ordem é da mais comum à mais fácil de resolver sozinho. Se realmente não der, leve a versão, o modelo do telefone, a versão do Android, os passos para reproduzir e o log para o grupo ou um Issue.",
  "引擎起不来 / 一直转圈": "O motor não inicia / fica girando para sempre",
  "首次启动在解压运行时（几百 MB），视机型 1–3 分钟，先给它时间。反复失败看「恢复 → 安全模式」：它会旁置坏掉的配置、不动你的数据，通常能救回来。曾经装过插件把配置写坏的，基本都在这一步好。": "A primeira inicialização extrai o ambiente de execução (algumas centenas de MB) e leva de 1 a 3 minutos, dependendo do telefone; dê tempo. Se falhar repetidas vezes, veja «Recuperação → Modo de segurança»: ele deixa a configuração quebrada de lado sem tocar nos seus dados e geralmente recupera. Configurações quebradas por plugins costumam se resolver aqui.",
  "装不上 / 覆盖安装失败": "Não instala / falha ao instalar por cima",
  "报 UPDATE_INCOMPATIBLE 说明手机上已有签名不同的同名包（官方原版、别人的包、或你自己出的包），不是故障。⛔ 先别卸载：先「恢复 → 备份与恢复」导出全部数据，再决定。报 VERSION_DOWNGRADE 是要装的版本更低，换新版本或先备份再卸载。解析包错误一般是下载不完整，重下并核对 SHA-256。": "UPDATE_INCOMPATIBLE significa que já há no telefone um app de mesmo nome com assinatura diferente (a oficial, a de outra pessoa ou uma sua) — não é defeito. ⛔ Não desinstale ainda: primeiro exporte todos os dados em «Recuperação → Backup e restauração» e depois decida. VERSION_DOWNGRADE é quando o pacote é mais antigo que o instalado; use uma versão mais nova ou faça backup e desinstale. Erro de análise do pacote geralmente indica download incompleto — baixe de novo e confira o SHA-256.",
  "root / Shizuku 显示未授权": "root / Shizuku aparece como não autorizado",
  "root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；没 root 的设备这一项会写「本机无 root」。Shizuku 要在 Shizuku 应用里授权本应用，并且每次重启后重新启动 Shizuku 服务。两个都没有也能聊天，只是特权类功能不可用。": "O root só pode ser concedido a este aplicativo por você em um gerenciador de root (Magisk / KernelSU); em aparelhos sem root, este item mostra «sem root neste dispositivo». O Shizuku precisa autorizar este aplicativo no app do Shizuku, e o serviço do Shizuku precisa ser iniciado de novo a cada reinicialização. Dá para conversar sem nenhum dos dois — só os recursos privilegiados ficam indisponíveis.",
  "想自己出包": "Gerar seu próprio pacote",
  "先装「自建环境」（主包不含，约 193MB 下载 / 解压后约 340MB）。装完你在对话里说一句「出个包」就行，编译、打包、签名、装机我全在这台手机上做完，不用你敲命令。": "Instale primeiro o «Ambiente de compilação própria» (não vem no pacote principal; cerca de 193 MB para baixar e cerca de 340 MB depois de extraído). Quando estiver pronto, basta dizer «gera um pacote» no chat e eu compilo, empacoto, assino e instalo tudo neste telefone — sem você digitar comandos.",
  "看常见问题": "Ver as perguntas frequentes",
  "看自建环境与出包": "Ver o guia de compilação própria",
  "版本与更新": "Versão e atualizações",
  "说明": "Sobre este aplicativo",
  "反馈": "Feedback",
  "版本、开源说明、常见问题与反馈": "Versão, código aberto, perguntas frequentes e feedback",
  "备份与迁移": "Backup e migração",
  "一键打包全部（含记忆库与会话），或从备份整体还原": "Empacota tudo de uma vez (incluindo banco de memória e sessões) ou restaura tudo a partir de um backup",
  "一次打包全部：记忆库、所有会话、模型通道、账号凭据、技能与工具，存到 Download/DSH_Backups。还原前会自动先存一份当前状态。": "Empacota tudo numa passada: banco de memória, todas as sessões, canais de modelos, credenciais de contas, habilidades e ferramentas, salvos em Download/DSH_Backups. Antes de restaurar, uma cópia do estado atual é salva automaticamente.",
  "备份与还原": "Backup e restauração",
  "一键备份全部": "Fazer backup de tudo",
  "记忆库 + 历史会话 + 全部配置，打成一个 .dshbackup": "Banco de memória + histórico de sessões + toda a configuração, num único .dshbackup",
  "一键还原": "Restaurar tudo",
  "选 .dshbackup，整体覆盖记忆库、会话与配置": "Escolha um .dshbackup para sobrescrever o banco de memória, as sessões e a configuração",
  "会用备份里的记忆库、所有会话与配置覆盖现在这份。还原前会先自动存一份当前状态。继续？": "Isso sobrescreve o banco de memória, as sessões e a configuração atuais pelos do backup. O estado atual é salvo antes. Continuar?",
  "导入旧备份": "Importar backup antigo",
  "选择旧版导出的 zip 压缩包，还原 dshhome": "Escolha um zip exportado por uma versão antiga e restaure o dshhome",
  "只有旧版导出的 zip 才走这里。旧格式不含记忆库，要连记忆一起备份，用上面的「一键备份全部」。": "Só zips exportados por versões antigas entram aqui. O formato antigo não inclui o banco de memória; para incluir a memória, use «Fazer backup de tudo» acima.",
  "用出厂配置启动引擎：会话、凭证、设置都还在，只把 profile 的用户层旁置。怀疑是自己改坏了的时候，先在这儿进一次，能起来就说明问题在配置里。": "Inicia o motor com a configuração de fábrica: sessões, credenciais e configurações continuam lá; só a camada de usuário do profile é deixada de lado. Se suspeitar que foi você que quebrou algo ao editar, tente isto primeiro.",
  "这套工具是给我用的，你不用自己敲命令。装上之后，你在对话里说一句「出个包」或者「重新打一版」，我就自己编译、打包、签名、装机 —— 全程在这台手机上，不碰电脑。": "Estas ferramentas são para eu usar; você não precisa digitar comandos. Depois de instalar, basta dizer «gera um pacote» ou «refaz uma versão» no chat e eu compilo, empacoto, assino e instalo sozinho — tudo neste telefone, sem tocar no computador.",
  "装上的是什么": "O que é instalado",
  "下载 193MB，解压 340MB": "193 MB para baixar, 340 MB extraído",
  "三个分卷，整包 201,977,543 字节；解压出来 1999 个条目、339MB。不装也能用 App，只是不能在这台手机上出包。": "Três volumes, 201.977.543 bytes no total; ao extrair, 1999 entradas e 339 MB. O aplicativo funciona sem isso; você só não consegue gerar pacotes neste telefone.",
  "这台机器上现在约 1.7GB": "Cerca de 1,7 GB neste telefone agora",
  "比解压出来的多出约 1.4GB，都是解压之后才用 apk add 补装的：chromium 240MB、tesseract 语言包 65MB、中日韩字体 92MB、gcc 和 python 各几十兆。出包本身只要 JDK 和那套工具链，补装的是别的活要用的。": "São cerca de 1,4 GB a mais que o tamanho extraído, instalados depois com apk add: chromium 240 MB, dados de idioma do tesseract 65 MB, fontes CJK 92 MB, gcc e python com algumas dezenas de MB cada. Gerar pacote em si só precisa do JDK e do conjunto de ferramentas; o resto serve para outras tarefas.",
  "一个 Alpine 加一套安卓工具链": "Um Alpine com um conjunto de ferramentas Android",
  "Alpine 里带 OpenJDK 17 负责编译；工具链是 android.jar 和 d8 负责打包、apksigner 负责签名。都是出包那几步要用的东西。": "O Alpine traz OpenJDK 17 para compilar; o conjunto de ferramentas traz android.jar e d8 para empacotar, e apksigner para assinar. Tudo isso é o que os passos de build precisam.",
  "⚠️ 解压必须落在内部存储：Alpine 里有九百多个符号链接，/sdcard 是 FUSE，存不了符号链接，放上去全变坏链接。下载好的分卷放在手机存储的 DeepSeekHarness/buildenv，卸载 App 也不会丢；解压出来的在 App 私有目录，卸载才清 —— 所以重装之后不用重新下载，重新解压一次就行。": "⚠️ A extração precisa ficar no armazenamento interno: o Alpine tem mais de novecentos links simbólicos, e /sdcard é FUSE, que não armazena links simbólicos — se colocar lá, todos viram links quebrados. Os volumes baixados ficam em DeepSeekHarness/buildenv no armazenamento do telefone e não se perdem ao desinstalar o aplicativo; os extraídos ficam no diretório privado do aplicativo e só são apagados na desinstalação — por isso, depois de reinstalar, não é preciso baixar de novo, basta extrair uma vez.",
  "出包时会碰到的三件事": "Três coisas que você vai encontrar ao gerar o pacote",
  "装机那一下，这个对话会断": "Instalar derruba esta conversa",
  "覆盖安装会杀掉正在运行的 App，引擎跟着重启。所以在对话里让我出包时，最后一步我会先跟你说一声，不会闷头装。": "Instalar por cima mata o aplicativo em execução, e o motor reinicia junto. Por isso, quando você me pedir para gerar um pacote no chat, eu aviso antes do último passo, em vez de instalar sem avisar.",
  "自己用的包和发给别人的包不是同一把钥匙": "O pacote que você usa e o que você entrega a outra pessoa não usam a mesma chave",
  "你今天装的这份用装机钥匙，自建出来的包签同一把就能原地覆盖；发给别人的发行包必须用发行钥匙，签错了他只能卸载重装，数据全没。": "A cópia que você instalou hoje foi assinada com a chave de instalação; um pacote de build próprio assinado com a mesma chave consegue sobrescrevê-la no lugar. Um pacote de release para outra pessoa precisa usar a chave de release — se assinar errado, ela só pode desinstalar e reinstalar, perdendo todos os dados.",
  "版本号得显式写": "O número de versão precisa ser escrito explicitamente",
  "不写就沿用骨架的旧版本号，比已装的那份低时系统会直接拒装，看起来像包坏了。": "Se não escrever, o número de versão antigo do esqueleto continua; quando é menor que o da versão instalada, o sistema recusa a instalação direto, e parece um pacote quebrado.",
  "自己出一次包": "Gerar um pacote você mesmo",
  "一条命令就够": "Um comando basta",
  "在源码目录里跑这行：编译 App 侧 Java、套 overlay、打包、写版本、签名、自检，全是它。两个环境变量自己填，版本号编码要比手机上已装的大。": "Rode esta linha no diretório do código-fonte: ela compila o Java do lado do aplicativo, aplica o overlay, empacota, escreve a versão, assina e faz a autoverificação. Preencha as duas variáveis de ambiente você mesmo; o código da versão precisa ser maior que o instalado no telefone.",
  "拆开跑也行": "Ou rodar passo a passo",
  "想看清每一步就拆成下面几行。注意这里没带启动页那两个 asset：改过启动页的话，还是用上面那条命令。": "Se quiser ver cada passo, divida nas linhas abaixo. Obs.: estas não incluem os dois assets da tela de abertura; se você mudou a tela de abertura, use o comando de cima.",
  "复制出包命令": "Copiar comandos de build",
  "出包命令已复制": "Comandos de build copiados",
  "复制没成功，手动选中上面那几行吧": "A cópia não funcionou; selecione as linhas acima manualmente",
  "GitHub · 欢迎 Star 支持": "GitHub · Star é bem-vindo",
  "MIT 与第三方许可": "Licença MIT e de terceiros",
  "一个内置的 Node 运行时加引擎内核，一个装技能的 dshhome 层，四个自研插件（设置二级页、虚拟屏、通知、文件），还有三十多个随包技能。数据都在应用私有目录，不占主屏可见空间。": "Um runtime Node embutido com o kernel do motor, uma camada dshhome que guarda as habilidades, quatro plugins próprios (páginas de configurações, tela virtual, notificações, arquivos) e mais de trinta habilidades incluídas. Os dados ficam no diretório privado do aplicativo e não ocupam espaço visível na tela inicial.",
  "先关掉这一页再进来试试；还不行就重启 App。": "Feche esta página e entre de novo; se ainda não funcionar, reinicie o aplicativo.",
  "全部在应用私有目录里，卸载即清空 —— 所以升级请覆盖安装，不要卸载重装。要挪机器或怕出事，用「备份与迁移」导出成单个文件。": "Tudo fica no diretório privado do aplicativo e é apagado ao desinstalar — por isso, para atualizar, instale por cima e não desinstale antes. Para trocar de telefone ou por segurança, exporte tudo como um único arquivo em «Backup e migração».",
  "它通过手机壳的桥（dshshell）读取状态与执行动作；桌面浏览器里没有这条通道。": "Ele lê o estado e executa ações pela ponte do shell do telefone (dshshell); um navegador de desktop não tem esse canal.",
  "常见问题自查": "Verificação de problemas comuns",
  "应用": "Aplicativo",
  "开源主页": "Repositório de origem",
  "报 UPDATE_INCOMPATIBLE 说明手机上已有签名不同的同名包（官方原版、别人的包、或你自己出的包），不是故障。先别卸载：先「备份与迁移」导出全部数据，再决定。报 VERSION_DOWNGRADE 是要装的版本更低，换新版本或先备份再卸载。解析包错误一般是下载不完整，重下并核对 SHA-256。": "UPDATE_INCOMPATIBLE significa que já há no telefone um pacote de mesmo nome com assinatura diferente (a oficial, a de outra pessoa ou uma sua) — não é falha. Não desinstale ainda: primeiro exporte todos os dados em «Backup e migração» e depois decida. VERSION_DOWNGRADE é quando a versão a instalar é mais antiga; instale uma mais nova ou faça backup e desinstale. Erro de análise do pacote geralmente indica download incompleto; baixe de novo e confira o SHA-256.",
  "支持": "Suporte",
  "设置页出错了": "Erro nesta página de configurações",
  "说明类型": "Tipo de documento",
  "这一页只在安卓应用内可用": "Esta página só está disponível dentro do aplicativo Android",
  "这个 App 是什么": "O que é este aplicativo",
  "这个项目": "Este projeto",
  "首次启动在解压运行时（几百 MB），视机型 1–3 分钟，先给它时间。反复失败看「安全模式」：它会旁置坏掉的配置、不动你的数据，通常能救回来。曾经装过插件把配置写坏的，基本都在这一步好。": "A primeira inicialização extrai o ambiente de execução (algumas centenas de MB) e leva de 1 a 3 minutos, dependendo do aparelho; dê tempo. Se falhar repetidas vezes, vá em «Modo de segurança»: ele deixa a configuração quebrada de lado sem tocar nos seus dados e geralmente recupera. Configurações quebradas por plugins costumam se resolver aqui.",
  " · 正在安装，请保持网络与前台。": " · Instalando; mantenha a rede ligada e o aplicativo em primeiro plano.",
  " · 装好立即生效，不用重启": " · passa a valer na hora, sem reiniciar",
  " 项": " itens",
  " 项 · 本机不支持 ": " itens · não suportado neste aparelho ",
  "待处理 ": "Pendente ",
  "待处理 {pending} 项 · 本机不支持 {blocked} 项": "{pending} pendentes · {blocked} não suportados neste aparelho",
  "AI 工作区": "Área de trabalho de IA",
  "API Key": "API Key",
  "API 地址": "URL da API",
  "docx / xlsx / pptx 的页面预览": "Prévia de página de docx / xlsx / pptx",
  "一个 .dshbackup 文件，打包记忆库、所有会话、模型通道、账号凭据、技能与工具。": "Um arquivo .dshbackup que empacota o banco de memória, todas as sessões, os canais de modelos, as credenciais de contas, as habilidades e as ferramentas.",
  "一口气说「小鲸鱼，帮我查天气」，连贯执行。": "Diga «小鲸鱼, veja o tempo» de uma vez e ele executa tudo.",
  "上一次": "Anterior",
  "下载": "Baixar",
  "下载中 ": "Baixando ",
  "下载约 48MB，解压后约 150MB": "Cerca de 48 MB para baixar, cerca de 150 MB depois de extraído",
  "不可用": "Indisponível",
  "今日支出与未取提醒": "Gastos de hoje e avisos do que não foi retirado",
  "今日记账": "Registro de hoje",
  "从备份文件还原": "Restaurar a partir de arquivo de backup",
  "从旧版 zip 导入还原": "Importar e restaurar de zip antigo",
  "旧版 zip 导入（已停用）": "Importação de zip antigo (desativada)",
  "已停用：旧版 zip 不再支持导入还原，请使用上面的 .dshbackup 全站备份。": "Desativado: a importação de zip antigo não é mais suportada; use o backup completo .dshbackup acima.",
  "只支持 .dshbackup 全站备份还原；旧版 zip 格式已不再支持导入。还原前都会自动先存一份当前状态。": "Só é suportada a restauração de backup completo .dshbackup; a importação do formato zip antigo não é mais suportada. Antes de restaurar, o estado atual é salvo automaticamente.",
  "已取消 · 新壳固定只监听 127.0.0.1（H05 局域网访问已取消）": "Cancelado · a casca nova escuta só em 127.0.0.1 (o acesso à rede local foi cancelado no H05)",
  "局域网访问已在 H05 取消：引擎固定只监听 127.0.0.1；跨设备剪贴板与文件箱仍按 node 侧接口工作。": "O acesso à rede local foi cancelado no H05: o motor escuta apenas 127.0.0.1; a área de transferência entre dispositivos e a caixa de arquivos continuam funcionando pelas APIs do lado node.",
  "令牌走明文 HTTP，同网段可嗅探，只在可信 Wi-Fi 下开启；不用时记得关掉。": "O token vai em HTTP puro e pode ser interceptado na mesma rede; ligue só em Wi-Fi confiável e desligue quando terminar.",
  "体积": "Tamanho",
  "余额": "Saldo",
  "保持当前": "Manter atual",
  "免令牌": "Sem token",
  "全站备份": "Backup completo",
  "全部": "Tudo",
  "全部流水": "Todos os lançamentos",
  "关掉的插件不加载：工具不进 AI 的工具表，也少占上下文。": "Plugins desligados não carregam: as ferramentas deles saem da lista de ferramentas da IA e ocupam menos contexto.",
  "剪藏": "Recortes",
  "加装": "Complementos",
  "包裹与今日预算": "Encomendas e orçamento de hoje",
  "占用": "Ocupação",
  "占用本地空间约 ": "Usa cerca de ",
  "去 Star": "Dar Star",
  "只支持旧版导出的压缩包；不含记忆库，会覆盖 dshhome": "Só pacotes exportados por versões antigas; não incluem banco de memória e sobrescrevem o dshhome",
  "只旁置": "Só deixa de lado",
  "可出包": "Pronto para gerar pacote",
  "唤醒": "Ativação",
  "唤醒后的交互": "Interação após ativar",
  "唤醒词": "Palavras de ativação",
  "喊唤醒词后会有提示，等你把指令说完。": "Depois da palavra de ativação ele dá um aviso e espera você terminar o comando.",
  "回复结束后自动播报": "Ler as respostas em voz alta automaticamente",
  "壳侧尚未提供安全模式状态": "A casca ainda não fornece o estado do modo de segurança",
  "壳侧尚未提供插件数据": "A casca ainda não fornece os dados de plugins",
  "壳侧尚未提供权限数据": "A casca ainda não fornece os dados de permissões",
  "壳侧尚未提供自建环境状态": "A casca ainda não fornece o estado do ambiente de compilação própria",
  "AI 回复时会在桌宠旁飘出一张小卡片，显示最新一段回复。": "Quando a IA responde, um cartão pequeno flutua ao lado do mascote mostrando a última resposta.",
  "在主屏上显示虚拟屏的预览小窗，可展开、缩放，点画面即可操作。": "Mostra uma pequena janela de prévia da tela virtual na tela inicial; dá para expandir, redimensionar e tocar na imagem para operar.",
  "复制地址": "Copiar endereço",
  "复制失败": "Falha ao copiar",
  "存到 Download/DSH_Backups": "Salvo em Download/DSH_Backups",
  "它不随安装包分发，用到再装（下载约 48MB）。不装只影响这几种文档的预览，其它功能不受影响。": "Ele não vem junto com o APK; instale quando precisar (cerca de 48 MB para baixar). Sem ele, só a prévia desses tipos de documento fica indisponível; o resto continua funcionando.",
  "安装中": "Instalando",
  "安装失败": "Falha na instalação",
  "完全不动": "Intacto",
  "官方": "Oficial",
  "官方音色": "Vozes oficiais",
  "定时任务": "Tarefas agendadas",
  "实时开麦": "Microfone ao vivo",
  "局域网访问开关依赖壳的 /lan 路由与真实 LAN 绑定（H05）；新壳尚未迁移，这里先禁用。跨设备剪贴板与文件箱仍按 node 侧接口工作。": "O interruptor de acesso à rede local depende da rota /lan da casca e de um vínculo LAN real (H05); a casca nova ainda não migrou isso, então ele fica desativado aqui. A área de transferência entre dispositivos e a caixa de arquivos continuam funcionando pelas APIs do lado node.",
  "已启用": "ativado",
  "已复制地址": "Endereço copiado",
  "带令牌": "Com token",
  "开关": "Interruptores",
  "开麦": "Microfone ligado",
  "当前手机剪贴板": "Área de transferência do telefone",
  "当前状态": "Estado atual",
  "待取包裹": "Encomendas para retirar",
  "待命监听中 · 喊出唤醒词自动开麦": "Em escuta · diga a palavra de ativação para abrir o microfone",
  "待处理": "Pendente",
  "待授权": "Aguardando permissão",
  "思考深度 ": "Raciocínio ",
  "手机出包工具链": "Conjunto de ferramentas de build no telefone",
  "拉取音色": "Buscar vozes",
  "按蓝牙耳机播放/暂停键，或长按桌宠小鲸鱼悬浮球，也可一键唤醒语音对讲。": "Pressione play/pause no fone Bluetooth ou segure o 小鲸鱼悬浮球 para ativar o intercom por voz.",
  "推送文本": "Texto para enviar",
  "提示音": "Som de aviso",
  "搜索插件": "Pesquisar plugins",
  "搜索日志": "Pesquisar log",
  "搜索本机文档": "Pesquisar documentos locais",
  "播放": "Reproduzir",
  "支出": "Despesas",
  "支出 ¥{expense} · 收入 ¥{income}": "Despesas ¥{expense} · receitas ¥{income}",
  "支持多个唤醒词，逗号隔开；同音字与拼音也会容错。": "Várias palavras de ativação são aceitas, separadas por vírgulas; homófonos e pinyin também são tolerados.",
  "收入": "Receitas",
  "收入 ¥{income} · 共 {total} 笔 · 按天倒序": "Receitas ¥{income} · {total} lançamentos · do mais recente para o mais antigo",
  "改动在重启引擎后生效。关掉不加载，打开则等下次启动时加载。": "As alterações valem depois de reiniciar o motor. Plugins desligados não carregam; os ligados só carregam na próxima inicialização.",
  "文件箱": "Caixa de arquivos",
  "新建剪藏": "Novo recorte",
  "日志级别": "Nível de log",
  "旧格式不含记忆库；要连记忆一起备份，用上面的「全站备份」。还原前都会自动先存一份当前状态。": "O formato antigo não inclui o banco de memória; para incluir a memória, use «Backup completo» acima. Antes de restaurar, o estado atual é salvo automaticamente.",
  "还原前都会自动先存一份当前状态。": "Antes de restaurar, uma cópia instantânea do estado atual é salva automaticamente.",
  "晚间复盘": "Revisão noturna",
  "晨间早报": "Resumo matinal",
  "暂无待取包裹。": "Nenhuma encomenda aguardando retirada.",
  "最近验证码": "Códigos recentes",
  "有改动，重启引擎后生效": "Há alterações; reinicie o motor para aplicar",
  "朗读": "Leitura em voz alta",
  "本机不支持": "Não suportado neste aparelho",
  "权限已就绪": "Permissões prontas",
  "权限待处理": "Permissões pendentes",
  "查看全文": "Ver log completo",
  "标题": "Título",
  "模型名称": "Nome do modelo",
  "正在读取音色…": "Carregando vozes…",
  "正文": "Conteúdo",
  "没拉到音色也可以手填。": "Também dá para digitar um nome de voz manualmente.",
  "没有插件。": "Nenhum plugin.",
  "清空": "Limpar",
  "清空不影响正在运行的引擎，之后的新日志会继续正常写入。": "Limpar não afeta o motor em execução; as novas linhas de log continuam sendo gravadas.",
  "索引库": "Índices",
  "结果": "Resultados",
  "自定义": "Personalizado",
  "自定义 TTS 接口": "Endpoint TTS personalizado",
  "角色": "Papéis",
  "解压": "Extrair",
  "解压必须落在内部存储：Alpine 里有九百多个符号链接，/sdcard 是 FUSE，存不了符号链接，放上去全变坏链接。下载好的分卷放在手机存储的 DeepSeekHarness/buildenv，卸载 App 也不会丢；解压出来的在 App 私有目录，卸载才清 —— 所以重装之后不用重新下载，重新解压一次就行。": "A extração deve ficar no armazenamento interno: o Alpine tem mais de novecentos links simbólicos e /sdcard é FUSE, que não armazena links simbólicos — lá todos viram links quebrados. Os volumes baixados ficam em DeepSeekHarness/buildenv no armazenamento do telefone e não se perdem ao desinstalar o aplicativo; os extraídos ficam no diretório privado do aplicativo e só são apagados na desinstalação — por isso, depois de reinstalar, não é preciso baixar de novo, basta extrair uma vez.",
  "警告": "Avisos",
  "试听": "Ouvir",
  "试听文案": "Texto de exemplo",
  "语音交互": "Interação por voz",
  "调整": "Ajustar",
  "跟随最新": "Acompanhar o mais recente",
  "跨设备互联：电脑浏览器直连手机上的 DSH，支持跨设备剪贴板双向同步与大文件拖拽隔空投送。": "Conexão entre dispositivos: abra o DSH do telefone pelo navegador do computador, com sincronização bidirecional da área de transferência e envio de arquivos grandes por arrastar e soltar.",
  "跨设备剪贴板": "Área de transferência entre dispositivos",
  "运行时": "Runtime",
  "还原": "Restaurar",
  "这一页需要壳侧返回 state.buildEnv；当前壳还没有这份数据。": "Esta página precisa que a casca retorne state.buildEnv; a casca atual ainda não fornece esses dados.",
  "这一页需要壳侧返回 state.perm；当前壳还没有这份数据。": "Esta página precisa que a casca retorne state.perm; a casca atual ainda não fornece esses dados.",
  "这一页需要壳侧返回 state.plugins；当前壳还没有这份数据。": "Esta página precisa que a casca retorne state.plugins; a casca atual ainda não fornece esses dados.",
  "选 .dshbackup，覆盖记忆库、会话与配置；还原前会先自动存一份当前状态": "Escolha um .dshbackup; sobrescreve o banco de memória, as sessões e a configuração; antes de restaurar, o estado atual é salvo automaticamente",
  "重新安装": "Reinstalar",
  "错误": "Erros",
  "需要壳侧返回 state.rescue；当前壳还没有这份数据。": "A casca precisa retornar state.rescue; a casca atual ainda não fornece esses dados.",
  "音色名（可选）": "Nome da voz (opcional)",
  "预览引擎": "Motor de visualização",
  "（空）": "(vazio)",
  "这里列的是 profile 用户层可切换的插件；随包根层的工具插件由安装包托管，不在这一页。android-console（设置页宿主）也被排除，免得把自己关掉。": "Aqui aparecem os plugins que podem ser ligados e desligados na camada de usuário do profile; os plugins de ferramentas da camada raiz que vêm no pacote são gerenciados pelo pacote de instalação e não estão nesta página. O android-console (que hospeda as páginas de configurações) também fica de fora, para não se desligar sozinho.",
  "热词/连续唤醒、提示音/开麦、云端 TTS 音频播放均由壳侧接管；热词待命依赖系统语音识别。": "Palavra de ativação / ativação contínua, sons de aviso / microfone e reprodução de áudio TTS da nuvem são todos controlados pela casca; a escuta da palavra de ativação depende do reconhecimento de fala do sistema."
};
    /* end extra locale dictionaries */
    let T = (key, params) => {
      const template = key;
      if (!params) return template;
      return template.replace(/\{(\w+)\}/g, (m, name) => (name in params ? String(params[name]) : m));
    };

    const { jsx, jsxs, Fragment } = require('react/jsx-runtime');
    const react = require('react');
    const primitives = require('@deepseek-ai/dsh-client-ui-primitives');
    const Button = primitives.Button;
    const Switch = primitives.Switch;
    const Modal = primitives.Modal;
    const Toast = primitives.Toast;
    const SegmentedControl = primitives.SegmentedControl;
    const fileSizeText = primitives.fileSizeText;

    // ---------------------------------------------------------------- 样式
    // 与 ui-settings-general 的行规格对齐：标准单行 Flex、标题+说明在左、控件紧凑在右
    const CSS_ID = 'dsh-android-console/console-v3.css';
    const CSS = [
      '.ctl-root{display:flex;flex-direction:column;width:100%;max-width:100%;box-sizing:border-box;overflow-x:hidden}',
      '.ctl-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding-bottom:4px}',
      '.ctl-brand{font-family:var(--dsw-font-family-brand,var(--dsw-font-family));font-size:11px;letter-spacing:.14em;color:var(--dsw-alias-label-tertiary);font-weight:600}',
      '.ctl-ver{font-size:11px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere;text-align:right}',
      '.ctl-group{font-size:12px;line-height:16px;font-weight:600;letter-spacing:.02em;color:var(--dsw-alias-label-tertiary);padding:24px 4px 8px}',
      '.ctl-root>.ctl-group:first-child{padding-top:6px}',
      // 一行一张卡，不是一个页面一张卡：十几行共享一张底，一定会糊成一整块色板。
      // 每张卡自己承担底色、边线和影子，三样齐了才浮得起来 —— 底色、顶沿 1px 高光、落在外面的影。
      '.ctl-row{display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:12px;min-height:56px;padding:14px 16px;margin-bottom:14px;border-radius:20px;background:var(--dsw-alias-settings-card-fill,var(--dsw-alias-bg-layer-2,rgba(255,255,255,.06)));border:1px solid rgba(255,255,255,.09);box-shadow:0 16px 40px rgba(0,0,0,.36),0 2px 6px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.13)}',
      '.ctl-row:last-child{margin-bottom:0}',
      'body:not([data-ds-dark-theme]) .ctl-row{background:rgba(255,255,255,.92);border-color:rgba(0,0,0,.06);box-shadow:0 16px 40px rgba(16,20,40,.10),0 1px 2px rgba(16,20,40,.06),inset 0 1px 0 #fff}',
      '.ctl-row.ctl-click{cursor:pointer}',
      '.ctl-row.ctl-click:hover{background:var(--dsw-alias-interactive-bg-hover)}',
      '.ctl-main{min-width:0;flex:1}',
      '.ctl-title{font-size:14px;font-weight:500;line-height:20px;color:var(--dsw-alias-label-primary);word-break:break-word}',
      '.ctl-desc{font-size:12px;line-height:16px;color:var(--dsw-alias-label-secondary);margin-top:2px;word-break:break-word}',
      '.ctl-desc.ctl-warn{color:var(--dsw-alias-state-error-primary)}',
      '.ctl-right{display:flex;align-items:center;justify-content:flex-end;gap:6px;flex:none;max-width:55%}',
      '.ctl-right>button{flex:none;white-space:nowrap}',
      '.ctl-btn-group{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
      '.ctl-state{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);white-space:nowrap}',
      '.ctl-state.ctl-ok{color:var(--dsw-alias-state-business-primary)}',
      '.ctl-state.ctl-bad{color:var(--dsw-alias-state-error-primary)}',
      '.ctl-sep{height:.5px;background:var(--dsw-alias-border-l2);margin:10px 16px}',
      '.ctl-back{display:flex;align-items:center;gap:6px;height:32px;margin:0 0 4px -6px;padding:0 8px 0 4px;border:none;border-radius:var(--dsw-radius-md);background:0 0;cursor:pointer;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:15px;font-weight:600}',
      '.ctl-back:hover{background:var(--dsw-alias-interactive-bg-hover)}',
      '.ctl-note{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);padding:12px 14px;margin:6px 0;border-left:2px solid var(--dsw-alias-border-l2);border-radius:0 10px 10px 0;background:var(--dsw-alias-bg-layer-1,rgba(255,255,255,.02));overflow-wrap:anywhere}',
      // 命令块要保住换行：直接塞进 div 里，换行会被折叠成空格，复制出去还是坏的。
      '.ctl-cmd{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:17px;color:var(--dsw-alias-label-secondary);padding:12px 14px;margin:6px 0;border:1px solid rgba(255,255,255,.08);border-radius:12px;background:rgba(0,0,0,.22);white-space:pre-wrap;overflow-wrap:anywhere}',
      'body:not([data-ds-dark-theme]) .ctl-cmd{background:rgba(0,0,0,.035);border-color:rgba(0,0,0,.07)}',
      '.ctl-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:14px 4px 0}',
      // 日志区：深一点的底把正文托起来，行用等宽、按级别上色，重复行靠右侧次数标出来。
      '.ctl-logview{margin:4px 0 14px}',
      '.ctl-logbar{display:flex;flex-direction:column;gap:8px;margin-bottom:10px}',
      '.ctl-logsearch{margin:0}',
      '.ctl-logmeta{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);margin:0 0 8px;padding:0 2px;overflow-wrap:anywhere}',
      '.ctl-logbody{max-height:min(58vh,540px);overflow:auto;overscroll-behavior:contain;border-radius:16px;border:1px solid rgba(255,255,255,.09);background:rgba(0,0,0,.22);padding:6px 0}',
      'body:not([data-ds-dark-theme]) .ctl-logbody{background:rgba(0,0,0,.035);border-color:rgba(0,0,0,.06)}',
      '.ctl-logline{display:flex;gap:10px;align-items:flex-start;padding:1px 12px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:16px}',
      '.ctl-logln{flex:none;min-width:38px;text-align:right;color:var(--dsw-alias-label-tertiary);opacity:.5;user-select:none}',
      '.ctl-logtxt{flex:1;min-width:0;white-space:pre-wrap;word-break:break-all;color:var(--dsw-alias-label-secondary)}',
      '.ctl-logcnt{flex:none;color:var(--dsw-alias-label-tertiary);font-weight:700;opacity:.7}',
      '.ctl-log-error .ctl-logtxt{color:var(--dsw-alias-state-error-primary)}',
      '.ctl-log-warn .ctl-logtxt{color:#e8a33d}',
      '.ctl-logempty{padding:18px 14px;font-size:12px;color:var(--dsw-alias-label-tertiary)}',
      '.ctl-empty{padding:16px;display:flex;flex-direction:column;gap:6px;border-radius:20px;background:var(--dsw-alias-settings-card-fill,var(--dsw-alias-bg-layer-2,rgba(255,255,255,.06)));border:1px solid rgba(255,255,255,.09);box-shadow:0 16px 40px rgba(0,0,0,.36),0 2px 6px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.13)}',
      'body:not([data-ds-dark-theme]) .ctl-empty{background:rgba(255,255,255,.92);border-color:rgba(0,0,0,.06);box-shadow:0 16px 40px rgba(16,20,40,.10),0 1px 2px rgba(16,20,40,.06),inset 0 1px 0 #fff}',
      '.ctl-empty>.ctl-title{color:var(--dsw-alias-state-error-primary)}',
      '.ctl-life-grid{display:flex;flex-direction:column;gap:12px;margin:12px 0}',
      '.ctl-life-card{display:flex;flex-direction:column;gap:8px;padding:14px 16px;border-radius:20px;background:var(--dsw-alias-settings-card-fill,var(--dsw-alias-bg-layer-2,rgba(255,255,255,.06)));border:1px solid rgba(255,255,255,.09);box-shadow:0 16px 40px rgba(0,0,0,.36),0 2px 6px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.13)}',
      'body:not([data-ds-dark-theme]) .ctl-life-card{background:rgba(255,255,255,.92);border-color:rgba(0,0,0,.06);box-shadow:0 16px 40px rgba(16,20,40,.10),0 1px 2px rgba(16,20,40,.06),inset 0 1px 0 #fff}',
      '.ctl-life-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px}',
      '.ctl-life-card-title{font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}',
      '.ctl-code-pill{font-family:monospace;font-size:15px;font-weight:700;letter-spacing:.05em;color:var(--dsw-alias-state-business-primary,#4D6BFE);background:rgba(77,107,254,0.12);padding:2px 8px;border-radius:6px}',
      '.ctl-amt-neg{font-size:13.5px;font-weight:600;color:var(--dsw-alias-state-error-primary,#f87171)}',
      '.ctl-amt-pos{font-size:13.5px;font-weight:600;color:var(--dsw-alias-state-business-primary,#34d399)}',
      '.ctl-tag{font-size:11px;padding:1px 6px;border-radius:4px;background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,0.08));color:var(--dsw-alias-label-secondary)}',
      '.ctl-item-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:.5px solid var(--dsw-alias-border-l2)}',
      '.ctl-item-row:last-child{border-bottom:none}',
      '.ctl-voice-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin:8px 0}',
      '.ctl-voice-card{display:flex;flex-direction:column;gap:4px;padding:12px 14px;border-radius:16px;background:var(--dsw-alias-settings-card-fill,var(--dsw-alias-bg-layer-2,rgba(255,255,255,.06)));border:1px solid rgba(255,255,255,.09);box-shadow:0 12px 30px rgba(0,0,0,.30),inset 0 1px 0 rgba(255,255,255,.10);cursor:pointer;transition:background .15s ease,border-color .15s ease}',
      'body:not([data-ds-dark-theme]) .ctl-voice-card{background:rgba(255,255,255,.92);border-color:rgba(0,0,0,.06);box-shadow:0 12px 30px rgba(16,20,40,.08),inset 0 1px 0 #fff}',
      '.ctl-voice-card:hover{background:var(--dsw-alias-interactive-bg-hover)}',
      '.ctl-voice-card.active{border-color:var(--dsw-alias-state-business-primary,#4D6BFE);background:rgba(77,107,254,0.12)}',
      '.ctl-voice-card-name{font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}',
      '.ctl-voice-card-tags{font-size:11px;color:var(--dsw-alias-label-tertiary)}',
      '.ctl-voice-input{width:100%;box-sizing:border-box;padding:8px 10px;border-radius:var(--dsw-radius-md,6px);border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,0.04));color:var(--dsw-alias-label-primary);font-size:13px;outline:none;transition:border-color .15s ease}',
      '.ctl-voice-input:focus{border-color:var(--dsw-alias-state-business-primary,#4D6BFE)}',
      '.ctl-voice-wave{display:flex;align-items:center;gap:3px;height:18px}',
      '.ctl-voice-bar{width:3px;height:12px;border-radius:2px;background:var(--dsw-alias-state-business-primary,#4D6BFE);animation:ctl-wave 1s ease-in-out infinite alternate}',
      '.ctl-voice-bar:nth-child(2){animation-delay:.2s;height:16px}',
      '.ctl-voice-bar:nth-child(3){animation-delay:.4s;height:10px}',
      '.ctl-voice-bar:nth-child(4){animation-delay:.1s;height:14px}',
      '@keyframes ctl-wave{0%{transform:scaleY(0.4)}100%{transform:scaleY(1)}}',
      '@media(max-width:640px){',
      '.VOzbGW_overlay{inset:0!important;width:100vw!important;height:100%!important;height:100dvh!important;max-height:100%!important;display:flex!important;align-items:stretch!important;justify-content:stretch!important;position:fixed!important;z-index:1000!important;background:var(--dsw-alias-bg-layer-1,#121214)!important}',
      '.VOzbGW_mask{display:none!important}',
      '.VOzbGW_panel{position:relative!important;width:100vw!important;max-width:100vw!important;height:100%!important;max-height:100%!important;border-radius:0!important;border:none!important;box-shadow:none!important;flex-direction:column!important;background:var(--dsw-alias-bg-layer-1,#121214)!important;overflow:hidden!important}',
      '.VOzbGW_nav{box-sizing:border-box!important;width:100%!important;flex-direction:row!important;align-items:center!important;gap:8px!important;height:auto!important;min-height:48px!important;padding:max(12px,env(safe-area-inset-top,12px)) 60px 10px 14px!important;background:var(--dsw-alias-bg-layer-2,#1c1c1f)!important;border-bottom:.5px solid var(--dsw-alias-border-l2)!important;overflow-x:auto!important;flex:none!important;scrollbar-width:none!important}',
      '.VOzbGW_nav::-webkit-scrollbar{display:none!important}',
      '.VOzbGW_navTitle{display:none!important}',
      '.VOzbGW_navList{flex-direction:row!important;align-items:center!important;gap:6px!important;flex:1!important;min-width:0!important;overflow-x:auto!important;scrollbar-width:none!important}',
      '.VOzbGW_navList::-webkit-scrollbar{display:none!important}',
      '.VOzbGW_navCell{flex:none!important;white-space:nowrap!important;height:32px!important;padding:0 14px!important;border-radius:16px!important;font-size:13.5px!important;font-weight:500!important;color:var(--dsw-alias-label-secondary)!important;background:transparent!important;transition:all .2s ease!important}',
      '.VOzbGW_navCell:hover{background:var(--dsw-alias-interactive-bg-hover)!important;color:var(--dsw-alias-label-primary)!important}',
      '.VOzbGW_navCell.VOzbGW_active{background:var(--dsw-alias-interactive-bg-active,#4D6BFE)!important;color:#FFFFFF!important;font-weight:600!important;box-shadow:0 2px 8px rgba(77,107,254,0.3)!important}',
      '.VOzbGW_content{flex:1!important;display:flex!important;flex-direction:column!important;min-height:0!important;overflow:hidden!important}',
      '.VOzbGW_header{position:absolute!important;top:max(12px,env(safe-area-inset-top,12px))!important;right:12px!important;width:34px!important;height:34px!important;padding:0!important;margin:0!important;z-index:100!important;display:flex!important;align-items:center!important;justify-content:center!important;background:transparent!important;border:none!important}',
      '.VOzbGW_actions{display:none!important}',
      '.VOzbGW_close{width:34px!important;height:34px!important;border-radius:50%!important;background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,0.08))!important;color:var(--dsw-alias-label-primary)!important;display:flex!important;align-items:center!important;justify-content:center!important;cursor:pointer!important;border:none!important;font-size:16px!important;flex:none!important;transition:transform .15s ease!important}',
      '.VOzbGW_close:active{transform:scale(0.9)!important}',
      '.VOzbGW_options{flex:1!important;overflow-y:auto!important;overflow-x:hidden!important;max-width:100vw!important;box-sizing:border-box!important;padding:16px 16px max(40px,env(safe-area-inset-bottom,40px))!important;-webkit-overflow-scrolling:touch!important}',
      // ── 主页：hero + Bento + 单色目录（13 个原一级分区的入口收在一页里） ──
      '.ctl-hero{display:flex;align-items:center;gap:14px;padding:16px 16px 16px 14px;margin-bottom:14px;border-radius:22px;background:linear-gradient(135deg,rgba(77,107,254,.20) 0%,rgba(56,189,248,.06) 46%,rgba(36,45,63,.70) 100%);border:1px solid rgba(150,180,255,.20);box-shadow:0 18px 44px rgba(0,0,0,.36),0 2px 6px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.14);position:relative;overflow:hidden}',
      'body:not([data-ds-dark-theme]) .ctl-hero{background:linear-gradient(135deg,rgba(77,107,254,.10) 0%,rgba(56,189,248,.04) 46%,rgba(255,255,255,.92) 100%);border-color:rgba(77,107,254,.16);box-shadow:0 16px 40px rgba(16,20,40,.10),inset 0 1px 0 #fff}',
      '.ctl-hero::after{content:"";position:absolute;right:-34%;top:-70%;width:72%;height:200%;background:radial-gradient(closest-side,rgba(77,107,254,.16),transparent 72%);pointer-events:none}',
      '.ctl-hero-ring{width:46px;height:46px;flex:none}',
      '.ctl-hero-main{flex:1;min-width:0;position:relative;z-index:1}',
      '.ctl-hero-title{display:flex;align-items:center;gap:7px;font-size:15px;font-weight:600;line-height:22px;color:var(--dsw-alias-label-primary)}',
      '.ctl-hero-dot{width:7px;height:7px;border-radius:50%;flex:none;background:var(--dsw-alias-state-business-primary,#34d399);box-shadow:0 0 8px rgba(52,211,153,.75)}',
      '.ctl-hero-dot.off{background:var(--dsw-alias-label-tertiary);box-shadow:none}',
      '.ctl-hero-meta{margin-top:3px;font-size:11.5px;line-height:16px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}',
      '.ctl-hero-act{flex:none;position:relative;z-index:1}',
      '.ctl-bento{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:4px}',
      '.ctl-tile{appearance:none;text-align:left;font-family:inherit;display:flex;flex-direction:column;gap:7px;padding:13px 13px 12px;border-radius:20px;border:1px solid rgba(255,255,255,.09);background:var(--dsw-alias-settings-card-fill,var(--dsw-alias-bg-layer-2,rgba(255,255,255,.06)));box-shadow:0 14px 34px rgba(0,0,0,.30),0 2px 6px rgba(0,0,0,.18),inset 0 1px 0 rgba(255,255,255,.10);cursor:pointer;-webkit-tap-highlight-color:transparent;transition:transform .16s ease,border-color .16s ease}',
      'body:not([data-ds-dark-theme]) .ctl-tile{background:rgba(255,255,255,.92);border-color:rgba(0,0,0,.06);box-shadow:0 14px 34px rgba(16,20,40,.09),0 1px 2px rgba(16,20,40,.05),inset 0 1px 0 #fff}',
      '.ctl-tile:active{transform:scale(.97)}',
      '.ctl-tile-top{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}',
      '.ctl-tile-ico{width:30px;height:30px;flex:none;display:flex;align-items:center;justify-content:center;border-radius:10px;background:rgba(150,172,210,.13);color:var(--dsw-alias-label-secondary)}',
      '.ctl-tile-badge{font-size:10.5px;line-height:16px;padding:1px 7px;border-radius:999px;background:rgba(150,172,210,.10);color:var(--dsw-alias-label-tertiary);white-space:nowrap;font-variant-numeric:tabular-nums}',
      '.ctl-tile-title{font-size:13.5px;font-weight:600;line-height:18px;color:var(--dsw-alias-label-primary)}',
      '.ctl-tile-desc{font-size:11px;line-height:15px;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.ctl-sec{padding:22px 4px 8px;font-size:11px;font-weight:600;letter-spacing:.07em;color:var(--dsw-alias-label-tertiary);text-transform:uppercase}',
      '.ctl-sec:first-of-type{padding-top:10px}',
      '.ctl-dir{border-radius:20px;overflow:hidden;border:1px solid rgba(255,255,255,.09);background:var(--dsw-alias-settings-card-fill,var(--dsw-alias-bg-layer-2,rgba(255,255,255,.06)));box-shadow:0 16px 40px rgba(0,0,0,.32),0 2px 6px rgba(0,0,0,.20),inset 0 1px 0 rgba(255,255,255,.12);margin-bottom:14px}',
      'body:not([data-ds-dark-theme]) .ctl-dir{background:rgba(255,255,255,.92);border-color:rgba(0,0,0,.06);box-shadow:0 16px 40px rgba(16,20,40,.09),0 1px 2px rgba(16,20,40,.05),inset 0 1px 0 #fff}',
      '.ctl-dir-row{box-sizing:border-box;width:100%;display:flex;align-items:center;gap:12px;min-height:54px;padding:11px 14px;border:none;background:transparent;text-align:left;font-family:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}',
      '.ctl-dir-row+.ctl-dir-row{box-shadow:inset 0 1px 0 rgba(255,255,255,.055)}',
      '.ctl-dir-row:active{background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.05))}',
      '.ctl-dir-ico{width:28px;height:28px;flex:none;display:flex;align-items:center;justify-content:center;border-radius:9px;background:rgba(150,172,210,.10);color:var(--dsw-alias-label-secondary)}',
      '.ctl-dir-main{flex:1;min-width:0}',
      '.ctl-dir-title{font-size:13.5px;line-height:18px;font-weight:500;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.ctl-dir-desc{margin-top:1px;font-size:11px;line-height:15px;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.ctl-dir-val{flex:none;max-width:38%;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}',
      '.ctl-dir-val.ok{color:var(--dsw-alias-state-business-primary,#34d399)}',
      '.ctl-dir-chev{flex:none;opacity:.45;color:var(--dsw-alias-label-tertiary)}',
      '}',
,
      ".ctl-v2{--bg:var(--dsw-alias-bg-layer-1);--bg-high:var(--dsw-alias-bg-layer-2);--panel:var(--dsw-alias-settings-card-fill,var(--dsw-alias-bg-layer-2));--panel-2:var(--dsw-alias-bg-layer-2);--panel-3:var(--dsw-alias-bg-layer-2);--ink:var(--dsw-alias-label-primary);--sub:var(--dsw-alias-label-secondary);--muted:var(--dsw-alias-label-tertiary);--key:var(--dsw-alias-state-business-primary,#4d6bfe);--blue:var(--dsw-alias-state-business-primary,#4d6bfe);--on:var(--dsw-alias-label-primary-foreground,#fff);--accent:var(--dsw-alias-state-business-primary,#4d6bfe);--line:var(--dsw-alias-border-l2);--hair:var(--dsw-alias-border-l2);--active:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.06));--chip:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.06));--glow:transparent;--good:var(--dsw-alias-state-business-primary,#34d399);--bad:var(--dsw-alias-state-error-primary,#ff6b6b);--warn:#e8a33d;--warn-bg:rgba(232,163,61,.12);--face:inherit;--mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-family:var(--face);font-size:14px;line-height:1.5;color:var(--ink)}.ctl-v2 *{box-sizing:border-box}.ctl-v2 button,.ctl-v2 input,.ctl-v2 select,.ctl-v2 textarea{font-family:inherit}.ctl-v2 button{color:inherit;background:none;border:0;padding:0;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;text-align:left;font-size:inherit}.ctl-v2 button:disabled{cursor:default;opacity:.45}.ctl-v2 button:focus-visible,.ctl-v2 input:focus-visible,.ctl-v2 select:focus-visible,.ctl-v2 textarea:focus-visible,.ctl-v2 summary:focus-visible{outline:2px solid var(--key);outline-offset:2px}.ctl-v2 [hidden]{display:none!important}.ctl-v2 .ctl-back{display:inline-flex;align-items:center;gap:6px;height:32px;margin:0 0 8px -6px;padding:0 8px 0 4px;border:none;border-radius:10px;background:transparent;color:var(--key);font-size:12.5px;font-weight:600}.ctl-v2 .log-view{background:var(--panel-2);border-color:var(--hair)}.ctl-v2 .log-line{color:var(--sub)}.ctl-v2 .log-line .t{color:var(--muted)}.ctl-v2 .log-line.lv-error{color:var(--bad)}.ctl-v2 .log-line.lv-warn{color:var(--warn)}.ctl-v2 .log-line.lv-ok{color:var(--good)}.ctl-v2 .icon{display:block;width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.ctl-v2 .ico{display:flex;align-items:center;justify-content:center;width:30px;height:30px;flex:none;border-radius:9px;background:var(--chip);color:var(--key)}.ctl-v2 .ico .icon{width:17px;height:17px}.ctl-v2 .ico.lg{width:42px;height:42px;border-radius:13px}.ctl-v2 .ico.lg .icon{width:22px;height:22px}.ctl-v2 .chev{width:16px;height:16px;color:var(--muted);flex:none}.ctl-v2 .eyebrow{display:block;font-size:10.5px;line-height:1.5;font-weight:600;letter-spacing:.05em;color:var(--muted)}.ctl-v2 .hint{font-size:11.5px;line-height:1.6;color:var(--muted);margin:12px 2px 0;overflow-wrap:anywhere}.ctl-v2 .lede{font-size:12.5px;line-height:1.6;color:var(--muted);margin:0 2px 14px;overflow-wrap:anywhere}.ctl-v2 .sec{display:flex;align-items:flex-end;justify-content:space-between;gap:10px;margin:22px 2px 8px;font-size:12px;font-weight:600;line-height:1.4;color:var(--muted);letter-spacing:.02em}.ctl-v2 .sec small{font-weight:400;font-size:11px}.ctl-v2 .sec .count{font-weight:400;font-size:11px;color:var(--muted)}.ctl-v2 .linkbtn{color:var(--key);font-size:12px;font-weight:500;white-space:nowrap}.ctl-v2 .card{border:1px solid var(--hair);border-radius:16px;background:var(--panel);overflow:hidden}.ctl-v2 .card.pad{padding:14px}.ctl-v2 .card.flat{background:var(--panel-2)}.ctl-v2 .row{display:flex;align-items:center;gap:11px;width:100%;padding:11px 12px;min-height:52px;color:var(--ink)}.ctl-v2 button.row{text-align:left}.ctl-v2 .row:active{background:var(--active)}.ctl-v2 .row+.row{border-top:1px solid var(--hair)}.ctl-v2 .row-copy{display:block;flex:1;min-width:0}.ctl-v2 .row-title{display:block;font-size:13.5px;font-weight:550;line-height:1.4;color:var(--ink);overflow-wrap:anywhere}.ctl-v2 .row-desc{display:block;font-size:11.5px;line-height:1.45;color:var(--muted);margin-top:2px;overflow-wrap:anywhere}.ctl-v2 .row-val{flex:none;font-size:11.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ctl-v2 .row-right{display:flex;align-items:center;gap:8px;flex:none}.ctl-v2 .pill{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;background:var(--chip);color:var(--sub);font-size:11px;line-height:1.5;white-space:nowrap}.ctl-v2 .pill.ok{color:var(--good)}.ctl-v2 .pill.warn{color:var(--warn)}.ctl-v2 .btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:38px;padding:0 13px;border:1px solid var(--line);border-radius:11px;background:var(--panel-2);color:var(--ink);font-size:12.5px;font-weight:550;line-height:1.3;white-space:nowrap;text-align:center}.ctl-v2 .btn:active{opacity:.8}.ctl-v2 .btn.primary{background:var(--blue);border-color:transparent;color:var(--on)}.ctl-v2 .btn.ghost{background:transparent;border-color:transparent;color:var(--key);padding:0 8px}.ctl-v2 .btn.sm{min-height:32px;padding:0 10px;border-radius:9px;font-size:12px}.ctl-v2 .btn.block{width:100%}.ctl-v2 .btn.danger{color:var(--bad)}.ctl-v2 .switch{appearance:none;-webkit-appearance:none;position:relative;flex:none;width:42px;height:25px;margin:0;border:1px solid var(--hair);border-radius:999px;background:var(--line);cursor:pointer;transition:background .14s}.ctl-v2 .switch::after{content:\"\";position:absolute;top:2px;left:2px;width:19px;height:19px;border-radius:50%;background:var(--sub);transition:transform .14s}.ctl-v2 .switch:checked{background:var(--blue);border-color:transparent}.ctl-v2 .switch:checked::after{transform:translateX(17px);background:var(--on)}.ctl-v2 .seg{display:flex;gap:4px;padding:3px;border:1px solid var(--hair);border-radius:12px;background:var(--panel-2)}.ctl-v2 .seg button{flex:1;height:32px;border-radius:8px;font-size:12px;font-weight:550;text-align:center;color:var(--muted);white-space:nowrap}.ctl-v2 .seg button[aria-selected=true]{background:var(--blue);color:var(--on)}.ctl-v2 .input{display:block;width:100%;height:38px;padding:0 11px;border:1px solid var(--line);border-radius:10px;background:var(--panel-2);color:var(--ink);font-size:12.5px;line-height:1.4;outline:none}.ctl-v2 .input::placeholder{color:var(--muted);opacity:.72}.ctl-v2 textarea.input{height:auto;padding:10px 11px;line-height:1.55;resize:vertical}.ctl-v2 .input:focus{border-color:var(--key)}.ctl-v2 .field{display:block;margin-top:10px}.ctl-v2 .field>span{display:block;font-size:11px;color:var(--muted);margin-bottom:4px}.ctl-v2 .dot{display:inline-block;width:7px;height:7px;border-radius:50%;flex:none;background:var(--muted)}.ctl-v2 .dot.ok{background:var(--good)}.ctl-v2 .dot.warn{background:var(--warn)}.ctl-v2 .dot.off{background:var(--muted);opacity:.5}.ctl-v2 .muted{color:var(--muted)}.ctl-v2 .center{text-align:center}.ctl-v2 .more{margin-top:14px}.ctl-v2 details.more>summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 13px;border:1px solid var(--hair);border-radius:13px;background:var(--panel);font-size:12.5px;font-weight:550;color:var(--ink)}.ctl-v2 details.more>summary::-webkit-details-marker{display:none}.ctl-v2 details.more>summary::after{content:\"展开\";font-size:11px;font-weight:400;color:var(--muted)}.ctl-v2 details.more[open]>summary::after{content:\"收起\"}.ctl-v2 details.more .more-body{padding:10px 4px 0}.ctl-v2 .details-card{border:1px solid var(--hair);border-radius:16px;background:var(--panel);overflow:hidden}.ctl-v2 .details-card>summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:13px 14px;font-size:12.5px;font-weight:550;color:var(--ink)}.ctl-v2 .details-card>summary::-webkit-details-marker{display:none}.ctl-v2 .details-card>summary::after{content:\"+\";font-size:16px;line-height:1;color:var(--muted);font-weight:400}.ctl-v2 .details-card[open]>summary::after{content:\"–\"}.ctl-v2 .details-card>.dbody{padding:0 14px 13px;font-size:11.5px;line-height:1.65;color:var(--muted)}.ctl-v2 .details-card>.dbody p{margin:0 0 8px}.ctl-v2 .details-card>.dbody p:last-child{margin-bottom:0}.ctl-v2 .cmd{margin:0 0 8px;padding:10px 11px;border:1px solid var(--hair);border-radius:10px;background:var(--panel-2);color:var(--sub);font-family:var(--mono);font-size:10.5px;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere}.ctl-v2 .route-hero{padding:14px;border:1px solid var(--line);border-radius:18px;background:linear-gradient(145deg,var(--panel-2),var(--panel))}.ctl-v2 .route-top{display:flex;align-items:center;justify-content:space-between;gap:10px}.ctl-v2 .route-name{margin-top:7px;font-size:22px;font-weight:650;line-height:1.25;letter-spacing:-.015em;color:var(--ink);overflow-wrap:anywhere}.ctl-v2 .route-model{margin-top:3px;font-family:var(--mono);font-size:11px;line-height:1.5;color:var(--muted);overflow-wrap:anywhere}.ctl-v2 .route-meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:10px;font-size:11.5px;color:var(--sub)}.ctl-v2 .role-list{padding:4px}.ctl-v2 .role-row{position:relative;display:flex;gap:10px;align-items:flex-start;padding:10px 8px 10px 12px;border-radius:12px}.ctl-v2 .role-row:active{background:var(--active)}.ctl-v2 .role-row[aria-selected=true]{background:var(--active)}.ctl-v2 .role-row[aria-selected=true]::before{content:\"\";position:absolute;left:0;top:12px;bottom:12px;width:3px;border-radius:3px;background:var(--blue)}.ctl-v2 .role-main{display:block;flex:1;min-width:0}.ctl-v2 .role-name{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:13.5px;font-weight:600;line-height:1.4;color:var(--ink)}.ctl-v2 .role-route{margin-top:2px;font-family:var(--mono);font-size:11px;line-height:1.5;color:var(--muted);overflow-wrap:anywhere}.ctl-v2 .role-use{margin-top:2px;font-size:11.5px;line-height:1.45;color:var(--muted);overflow-wrap:anywhere}.ctl-v2 .role-side{display:flex;flex-direction:column;align-items:flex-end;gap:5px;flex:none}.ctl-v2 .role-cost{font-size:10.5px;line-height:1.4;color:var(--muted);white-space:nowrap}.ctl-v2 .model-foot{position:sticky;bottom:6px;z-index:3;display:flex;align-items:center;gap:10px;margin-top:14px;padding:11px 12px;border:1px solid var(--line);border-radius:15px;background:var(--panel);box-shadow:0 8px 26px rgba(0,0,0,.18)}.ctl-v2 .model-foot-main{flex:1;min-width:0}.ctl-v2 .model-target{margin-top:2px;font-size:12.5px;font-weight:550;line-height:1.45;color:var(--ink);overflow-wrap:anywhere}.ctl-v2 .model-foot-act{display:flex;align-items:center;gap:4px;flex:none}.ctl-v2 .sheet{position:absolute;inset:0;z-index:20;display:flex;flex-direction:column;justify-content:flex-end}.ctl-v2 .sheet-back{position:absolute;inset:0;background:rgba(8,16,26,.5)}.ctl-v2 .sheet-panel{position:relative;margin:0 8px 8px;padding:8px 16px calc(16px + env(safe-area-inset-bottom,0px));border:1px solid var(--line);border-radius:20px;background:var(--panel);box-shadow:0 -10px 40px rgba(0,0,0,.25)}.ctl-v2 .grabber{width:36px;height:4px;margin:2px auto 12px;border-radius:99px;background:var(--line)}.ctl-v2 .sheet-panel h2{margin:0 0 4px;font-size:15px;font-weight:650;color:var(--ink)}.ctl-v2 .sheet-actions{display:flex;align-items:center;gap:8px;margin-top:14px}.ctl-v2 .sheet-actions .spacer{flex:1}.ctl-v2 .perm-hero{display:flex;flex-direction:column;gap:12px;padding:16px;border:1px solid var(--line);border-radius:18px;background:linear-gradient(145deg,var(--panel-2),var(--panel))}.ctl-v2 .perm-top{display:flex;align-items:center;gap:14px}.ctl-v2 .perm-count{display:flex;align-items:baseline;gap:3px;color:var(--ink);font-variant-numeric:tabular-nums;white-space:nowrap}.ctl-v2 .perm-count b{font-size:34px;font-weight:650;line-height:1}.ctl-v2 .perm-count span{font-size:13px;color:var(--muted)}.ctl-v2 .perm-label{font-size:13.5px;font-weight:600;color:var(--ink)}.ctl-v2 .perm-sub{margin-top:2px;font-size:11.5px;color:var(--muted)}.ctl-v2 .meter{height:6px;border-radius:99px;background:var(--hair);overflow:hidden}.ctl-v2 .meter i{display:block;height:100%;border-radius:99px;background:var(--blue)}.ctl-v2 .perm-legend{display:flex;gap:14px;font-size:11px;color:var(--muted)}.ctl-v2 .state{font-size:11px;white-space:nowrap;color:var(--muted)}.ctl-v2 .state.ok{color:var(--good)}.ctl-v2 .state.warn{color:var(--warn)}.ctl-v2 .perm-other .row{padding-top:10px;padding-bottom:10px}.ctl-v2 .plug-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:14px}.ctl-v2 .plug-sum{flex:none;font-size:11.5px;color:var(--muted);white-space:nowrap}.ctl-v2 .plug-sum b{font-size:24px;font-weight:650;line-height:1;color:var(--ink);font-variant-numeric:tabular-nums;margin-right:3px}.ctl-v2 .plug-search{position:relative;flex:1;max-width:190px;min-width:0}.ctl-v2 .plug-search .icon{position:absolute;left:10px;top:50%;width:15px;height:15px;transform:translateY(-50%);color:var(--muted)}.ctl-v2 .plug-search .input{height:36px;padding-left:30px;font-size:12px}.ctl-v2 .plug-pending{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:12px;padding:10px 12px;border:1px solid var(--line);border-radius:13px;background:var(--panel-2);font-size:12px;color:var(--sub)}.ctl-v2 .v-tabs{margin:14px 0 14px}.ctl-v2 .vpanel[hidden]{display:none!important}.ctl-v2 .voice-cards{display:flex;gap:8px}.ctl-v2 .voice-card{flex:1;display:flex;flex-direction:column;align-items:flex-start;gap:3px;min-width:0;padding:12px;border:1px solid var(--line);border-radius:14px;background:var(--panel-2)}.ctl-v2 .voice-card[aria-pressed=true]{border-color:var(--blue);background:var(--active)}.ctl-v2 .v-name{font-size:14px;font-weight:600;color:var(--ink)}.ctl-v2 .v-tag{font-size:11px;color:var(--muted);line-height:1.45}.ctl-v2 .wakewords{display:flex;gap:6px;flex-wrap:wrap}.ctl-v2 .wakeword{padding:4px 10px;border-radius:999px;background:var(--chip);font-size:12px;line-height:1.5;color:var(--sub)}.ctl-v2 .v-seg-pad{padding:3px 0 0}.ctl-v2 .slider-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;font-size:12px;color:var(--sub);margin-bottom:8px}.ctl-v2 .slider-head output{font-family:var(--mono);font-size:12px;color:var(--ink)}.ctl-v2 input[type=range]{display:block;width:100%;margin:0;accent-color:var(--blue)}.ctl-v2 .slider-ticks{display:flex;justify-content:space-between;margin-top:2px;font-size:10.5px;color:var(--muted)}.ctl-v2 .v-actions{display:flex;justify-content:flex-end;margin-top:12px}.ctl-v2 .daemon{display:flex;flex-direction:column;gap:7px}.ctl-v2 .daemon-top{display:flex;align-items:center;gap:9px}.ctl-v2 .daemon-dot{width:8px;height:8px;border-radius:50%;background:var(--good);box-shadow:0 0 0 3px rgba(166,236,211,.12);flex:none}.ctl-v2 .daemon-title{flex:1;min-width:0;font-size:13.5px;font-weight:600;line-height:1.4;color:var(--ink)}.ctl-v2 .daemon-actions{display:flex;gap:2px;flex:none}.ctl-v2 .scene-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}.ctl-v2 .scene{display:flex;align-items:flex-start;gap:9px;min-width:0;padding:11px;border:1px solid var(--hair);border-radius:13px;background:var(--panel)}.ctl-v2 .scene .icon{width:17px;height:17px;margin-top:1px;color:var(--key)}.ctl-v2 .scene b{display:block;font-size:12.5px;font-weight:600;line-height:1.4;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ctl-v2 .scene span{display:block;margin-top:1px;font-size:10.5px;line-height:1.4;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ctl-v2 .money-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding-bottom:10px;border-bottom:1px solid var(--hair)}.ctl-v2 .money-grid div{display:flex;flex-direction:column;gap:2px;min-width:0}.ctl-v2 .money-grid span{font-size:10.5px;line-height:1.4;color:var(--muted)}.ctl-v2 .money-grid b{font-size:15px;font-weight:600;line-height:1.35;color:var(--ink);font-variant-numeric:tabular-nums;white-space:nowrap}.ctl-v2 .neg{color:var(--bad)!important}.ctl-v2 .pos{color:var(--good)!important}.ctl-v2 .tx{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 0}.ctl-v2 .tx+.tx{border-top:1px solid var(--hair)}.ctl-v2 .tx-main{min-width:0}.ctl-v2 .tx-main b{display:block;font-size:12.5px;font-weight:550;line-height:1.4;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ctl-v2 .tx-main span{display:block;margin-top:1px;font-size:10.5px;line-height:1.4;color:var(--muted)}.ctl-v2 .amt{flex:none;font-size:12.5px;font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--ink)}.ctl-v2 .parcel{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 12px}.ctl-v2 .parcel+.parcel{border-top:1px solid var(--hair)}.ctl-v2 .parcel-main{min-width:0}.ctl-v2 .parcel-main b{display:block;font-size:12.5px;font-weight:550;line-height:1.45;color:var(--ink)}.ctl-v2 .parcel-main span{display:block;margin-top:2px;font-size:10.5px;line-height:1.4;color:var(--muted)}.ctl-v2 .code-pill{display:inline-block;padding:3px 9px;border-radius:8px;background:var(--chip);color:var(--ink);font-family:var(--mono);font-size:14px;letter-spacing:.08em;line-height:1.4}.ctl-v2 .task{display:flex;align-items:flex-start;gap:10px;padding:11px 12px}.ctl-v2 .task+.task{border-top:1px solid var(--hair)}.ctl-v2 .task-main{flex:1;min-width:0}.ctl-v2 .task-main b{display:block;font-size:12.5px;font-weight:550;line-height:1.4;color:var(--ink)}.ctl-v2 .task-main span{display:block;margin-top:2px;font-size:10.5px;line-height:1.45;color:var(--muted);overflow-wrap:anywhere}.ctl-v2 .task-act{display:flex;align-items:center;gap:0;flex:none}.ctl-v2 .mini-layout .card + .card{margin-top:8px}.ctl-v2 .search-big{position:relative;margin-top:14px}.ctl-v2 .search-big>.icon{position:absolute;left:14px;top:50%;width:18px;height:18px;transform:translateY(-50%);color:var(--muted)}.ctl-v2 .search-big .input{height:48px;padding-left:40px;padding-right:64px;border-radius:14px;font-size:13.5px}.ctl-v2 .search-big .search-go{position:absolute;right:6px;top:6px;height:36px;min-height:36px;padding:0 12px}.ctl-v2 .result{padding:12px 13px}.ctl-v2 .result+.result{border-top:1px solid var(--hair)}.ctl-v2 .result h3{margin:0;font-size:13.5px;font-weight:600;line-height:1.45;color:var(--ink)}.ctl-v2 .result p{margin:5px 0 0;font-size:12px;line-height:1.55;color:var(--sub);overflow-wrap:anywhere}.ctl-v2 .result .meta{margin-top:6px;font-family:var(--mono);font-size:10.5px;line-height:1.5;color:var(--muted);overflow-wrap:anywhere}.ctl-v2 .match{padding:0 2px;border-radius:3px;background:rgba(173,207,255,.18);color:var(--ink)}.ctl-v2 .clip-fold{margin-top:8px}.ctl-v2 .kb-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 12px}.ctl-v2 .kb-row+.kb-row{border-top:1px solid var(--hair)}.ctl-v2 .kb-row b{display:block;font-size:12.5px;font-weight:550;line-height:1.4;color:var(--ink)}.ctl-v2 .kb-row span{display:block;margin-top:2px;font-size:10.5px;color:var(--muted)}.ctl-v2 .lan-head{display:flex;align-items:center;gap:11px;padding:13px 12px}.ctl-v2 .lan-urls{display:flex;flex-direction:column;gap:8px;padding:0 12px 12px}.ctl-v2 .url-row{display:flex;align-items:center;gap:8px;padding:7px 8px 7px 10px;border:1px solid var(--hair);border-radius:10px;background:var(--panel-2)}.ctl-v2 .url-label{flex:none;font-size:10.5px;color:var(--muted);white-space:nowrap}.ctl-v2 .url-row code{flex:1;min-width:0;font-family:var(--mono);font-size:10.5px;line-height:1.5;color:var(--sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ctl-v2 .warnline{display:flex;gap:7px;padding:10px 12px;border-top:1px solid var(--hair);font-size:11px;line-height:1.55;color:var(--muted)}.ctl-v2 .warnline .icon{width:14px;height:14px;margin-top:1px;color:var(--warn)}.ctl-v2 .clipnow{padding:0 0 11px;border-bottom:1px solid var(--hair);margin-bottom:11px}.ctl-v2 .clipnow-text{margin-top:4px;font-size:12.5px;line-height:1.5;color:var(--ink);overflow-wrap:anywhere}.ctl-v2 .file-row{display:flex;align-items:center;gap:10px;padding:11px 12px}.ctl-v2 .file-row+.file-row{border-top:1px solid var(--hair)}.ctl-v2 .file-row b{display:block;font-size:12.5px;font-weight:550;line-height:1.4;color:var(--ink)}.ctl-v2 .file-row span{display:block;margin-top:2px;font-size:10.5px;color:var(--muted)}.ctl-v2 .backup-hero{display:flex;flex-direction:column;align-items:flex-start;gap:8px;padding:18px 16px;border:1px solid var(--line);border-radius:18px;background:linear-gradient(150deg,var(--panel-2),var(--panel))}.ctl-v2 .backup-hero h2{margin:2px 0 0;font-size:19px;font-weight:650;line-height:1.3;letter-spacing:-.01em;color:var(--ink)}.ctl-v2 .backup-hero p{margin:0;font-size:12px;line-height:1.55;color:var(--muted)}.ctl-v2 .backup-hero .btn{margin-top:6px}.ctl-v2 .backup-hero .hint{margin-top:0}.ctl-v2 .log-tools{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:14px 0 8px}.ctl-v2 .log-tools .seg{flex:1;max-width:200px}.ctl-v2 .log-view{height:336px;padding:10px 12px;overflow:auto;border:1px solid rgba(215,234,255,.12);border-radius:14px;background:#1b2b3d}.ctl-v2 .log-line{display:block;font-family:var(--mono);font-size:10.5px;line-height:1.6;color:#c9daef;white-space:pre-wrap;overflow-wrap:anywhere}.ctl-v2 .log-line .t{color:#7f9bb8;margin-right:8px}.ctl-v2 .log-line.lv-error{color:#ffb3b3}.ctl-v2 .log-line.lv-warn{color:#ffd39a}.ctl-v2 .log-line.lv-ok{color:#a6ecd3}.ctl-v2 .log-view[data-filter=error] .log-line:not(.lv-error){display:none}.ctl-v2 .log-view[data-filter=warn] .log-line:not(.lv-warn):not(.lv-error){display:none}.ctl-v2 .log-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:12px}.ctl-v2 .log-actions .btn{width:100%;padding:0 6px}.ctl-v2 .rescue-hero{display:flex;flex-direction:column;gap:12px;padding:16px;border:1px solid var(--line);border-radius:18px;background:linear-gradient(150deg,var(--panel-2),var(--panel))}.ctl-v2 .rescue-top{display:flex;align-items:center;gap:12px}.ctl-v2 .rescue-top .ico{width:42px;height:42px;border-radius:13px;background:var(--warn-bg);color:var(--warn)}.ctl-v2 .rescue-status{margin-top:2px;font-size:18px;font-weight:650;line-height:1.3;color:var(--ink)}.ctl-v2 .rescue-desc{margin-top:2px;font-size:11.5px;line-height:1.5;color:var(--muted)}.ctl-v2 .impact-grid{display:grid;grid-template-columns:1fr;gap:8px}.ctl-v2 .impact{padding:13px;border:1px solid var(--hair);border-radius:14px;background:var(--panel)}.ctl-v2 .impact.on{border-color:rgba(255,211,154,.34)}.ctl-v2 .impact .k{display:block;font-size:10.5px;font-weight:600;letter-spacing:.04em;color:var(--muted)}.ctl-v2 .impact b{display:block;margin-top:3px;font-size:13.5px;font-weight:600;line-height:1.4;color:var(--ink)}.ctl-v2 .impact p{margin:4px 0 0;font-size:11.5px;line-height:1.55;color:var(--muted)}.ctl-v2 .inline-link{display:inline;padding:0;color:var(--key);font-size:11.5px;font-weight:500}.ctl-v2 .be-hero{display:flex;flex-direction:column;gap:10px;padding:16px;border:1px solid var(--line);border-radius:18px;background:linear-gradient(150deg,var(--panel-2),var(--panel))}.ctl-v2 .be-top{display:flex;align-items:center;gap:12px}.ctl-v2 .be-state{margin-top:2px;font-size:17px;font-weight:650;line-height:1.3;color:var(--ink)}.ctl-v2 .be-pill{margin-left:auto}.ctl-v2 .be-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding:10px 0;border-top:1px solid var(--hair);border-bottom:1px solid var(--hair)}.ctl-v2 .be-metrics div{display:flex;flex-direction:column;gap:2px;min-width:0}.ctl-v2 .be-metrics span{font-size:10.5px;color:var(--muted)}.ctl-v2 .be-metrics b{font-size:13px;font-weight:600;line-height:1.4;color:var(--ink);font-variant-numeric:tabular-nums;white-space:nowrap}.ctl-v2 .be-actions{display:flex;gap:8px;flex-wrap:wrap}.ctl-v2 .spec{display:flex;gap:12px;padding:12px 0}.ctl-v2 .spec+.spec{border-top:1px solid var(--hair)}.ctl-v2 .spec-k{flex:none;width:44px;padding-top:2px;font-size:11px;line-height:1.4;color:var(--muted)}.ctl-v2 .spec-main{min-width:0}.ctl-v2 .spec b{display:block;font-size:12.5px;font-weight:600;line-height:1.45;color:var(--ink)}.ctl-v2 .spec p{margin:3px 0 0;font-size:11.5px;line-height:1.55;color:var(--muted)}.ctl-v2 .about-hero{padding:16px 2px 0}.ctl-v2 .about-kicker{display:block;font-size:10.5px;font-weight:600;letter-spacing:.14em;color:var(--muted)}.ctl-v2 .about-name{margin:6px 0 0;font-size:26px;font-weight:700;line-height:1.15;letter-spacing:-.02em;color:var(--ink)}.ctl-v2 .about-ver{margin-top:6px;font-size:13px;line-height:1.5;color:var(--sub);font-variant-numeric:tabular-nums}.ctl-v2 .about-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px}.ctl-v2 .about-inline{display:flex;gap:2px;flex-wrap:wrap;padding:0 8px 9px 8px;border-top:1px solid var(--hair)}.ctl-v2 .office-head{display:flex;align-items:center;gap:12px}.ctl-v2 .office-name{margin-top:2px;font-size:15px;font-weight:650;line-height:1.35;color:var(--ink)}.ctl-v2 .office-meta{margin-top:12px;padding-top:10px;border-top:1px solid var(--hair);font-size:11.5px;line-height:1.5;color:var(--muted)}.ctl-v2 .pet-hero{display:flex;align-items:center;gap:14px;padding:16px;border:1px solid var(--line);border-radius:18px;background:linear-gradient(150deg,var(--panel-2),var(--panel))}.ctl-v2 .pet-art{display:flex;align-items:center;justify-content:center;flex:none;width:104px;height:78px;border-radius:16px;background:radial-gradient(closest-side,rgba(173,207,255,.16),transparent);color:var(--key)}.ctl-v2 .pet-art svg{display:block;width:100%;height:auto}.ctl-v2 .pet-name{margin-top:2px;font-size:18px;font-weight:650;line-height:1.3;color:var(--ink)}.ctl-v2 .pet-copy{min-width:0}.ctl-v2 .pet-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.ctl-v2 .removed-hero{display:flex;align-items:flex-start;gap:12px;padding:16px;border:1px solid var(--line);border-radius:18px;background:linear-gradient(150deg,var(--panel-2),var(--panel))}.ctl-v2 .removed-hero h2{margin:0 0 6px;font-size:16px;font-weight:650;line-height:1.35;color:var(--ink)}.ctl-v2 .removed-hero p{margin:0;font-size:12px;line-height:1.55;color:var(--muted)}.ctl-v2 .ledger-total{display:flex;align-items:baseline;gap:8px;margin-top:4px}.ctl-v2 .ledger-total b{font-size:28px;font-weight:650;line-height:1.2;color:var(--ink);font-variant-numeric:tabular-nums}.ctl-v2 .ledger-total span{font-size:11px;color:var(--muted)}.ctl-v2 .day-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px 8px;border-bottom:1px solid var(--hair);font-size:11.5px;font-weight:600;color:var(--sub)}.ctl-v2 .dtabs{margin:14px 0}.ctl-v2 .doc-title{margin:2px 2px 8px;font-size:19px;font-weight:650;line-height:1.3;letter-spacing:-.01em;color:var(--ink)}.ctl-v2 .doc-body{font-size:12.5px;line-height:1.75;color:var(--sub)}.ctl-v2 .doc-body p{margin:0 0 10px}.ctl-v2 .doc-body h3{margin:16px 0 6px;font-size:13px;font-weight:600;line-height:1.5;color:var(--ink)}.ctl-v2 .doc-body ul{margin:0 0 10px;padding-left:18px}.ctl-v2 .doc-body li{margin:0 0 5px}\n"
,
      ".ctl-v2 .card>.details-card{border:0;border-radius:0}.ctl-v2 .card>.details-card+.details-card{border-top:1px solid var(--hair)}.ctl-v2 .plug-search>svg{position:absolute;left:10px;top:50%;width:15px;height:15px;transform:translateY(-50%);color:var(--muted)}.ctl-v2 .search-big>svg{position:absolute;left:14px;top:50%;width:18px;height:18px;transform:translateY(-50%);color:var(--muted)}.ctl-v2 .details-card>.dbody .btn{margin-top:8px}.ctl-v2 .pet-art img{max-width:100%;max-height:100%;object-fit:contain}"
,
      ".ctl-v2 .log-view{background:var(--panel-2);border-color:var(--hair)}.ctl-v2 .log-line{color:var(--sub)}.ctl-v2 .log-line .t{color:var(--muted)}.ctl-v2 .log-line.lv-error{color:var(--bad)}.ctl-v2 .log-line.lv-warn{color:var(--warn)}.ctl-v2 .log-line.lv-ok{color:var(--good)}.ctl-v2 .switch:disabled{opacity:.45;cursor:default}",
      ".ds-ah-notif-list{display:flex;flex-direction:column;gap:6px;max-height:58vh;overflow-y:auto;padding:0 2px 2px 0;overscroll-behavior:contain}",
      ".ds-ah-notif-item{flex:none;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28));border-radius:12px;background:var(--dsw-alias-bg-layer-1,transparent);overflow:hidden}",
      ".ds-ah-notif-head{display:block;box-sizing:border-box;width:100%;margin:0;padding:10px 12px;border:0;border-radius:0;background:transparent;color:var(--dsw-alias-label-primary,currentColor);font:inherit;font-size:12.5px;line-height:1.45;text-align:left;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".ds-ah-notif-head[aria-expanded=true]{white-space:normal;overflow-wrap:anywhere}",
      ".ds-ah-notif-head:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:-2px}",
      ".ds-ah-notif-body{padding:0 12px 12px;border-top:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28))}",
      ".ds-ah-notif-title{margin-top:10px;font-size:13px;font-weight:600;line-height:1.45;color:var(--dsw-alias-label-primary,currentColor);overflow-wrap:anywhere;-webkit-user-select:text;user-select:text}",
      ".ds-ah-notif-text{margin-top:6px;max-height:36vh;overflow:auto;font-size:12.5px;line-height:1.6;color:var(--dsw-alias-label-secondary,currentColor);white-space:pre-wrap;overflow-wrap:anywhere;-webkit-user-select:text;user-select:text}",
      ".ds-ah-notif-empty{padding:22px 4px;text-align:center;font-size:12.5px;line-height:1.6;color:var(--dsw-alias-label-tertiary,currentColor)}",
      ".ds-ah-notif-page-list{max-height:none;overflow:visible}",
      ".ds-ah-notif-error{padding:12px;border:1px solid var(--dsw-alias-state-error-primary,#ff6b6b);border-radius:12px;font-size:12.5px;line-height:1.55;color:var(--dsw-alias-state-error-primary,#ff6b6b);overflow-wrap:anywhere}"
    ].join('');

    function ensureCss() {
      try {
        if (document.querySelector('style[data-plugin-css="' + CSS_ID + '"]') !== null) return;
        const tag = document.createElement('style');
        tag.dataset.plugin = 'dsh-android-console';
        tag.dataset.pluginCss = CSS_ID;
        tag.textContent = CSS;
        document.head.appendChild(tag);
      } catch (e) { /* 样式失败不该拖垮整页 */ }
    }

    // ------------------------------------------------------------ 原生桥
    /** 拿到壳的桥（只有安卓 WebView 里有）。 */
    function shell() {
      try {
        const s = window.dshshell;
        if (s && typeof s.ctlState === 'function' && typeof s.ctlAct === 'function') return s;
      } catch (e) { /* 桥不存在 */ }
      return null;
    }

    function readState() {
      const s = shell();
      if (!s) return null;
      try {
        const raw = s.ctlState();
        return raw ? JSON.parse(raw) : null;
      } catch (e) { return null; }
    }

    function callAction(id, arg) {
      const s = shell();
      if (!s) return { ok: false, msg: T("需要在本应用内使用") };
      try {
        const raw = s.ctlAct(String(id), arg === undefined || arg === null ? '' : String(arg));
        return raw ? JSON.parse(raw) : { ok: true };
      } catch (e) {
        return { ok: false, msg: String(e && e.message ? e.message : e) };
      }
    }

    /** 安全打开外部链接（桥 / window.open / 模拟点击三重保险） */
    function openUrl(url) {
      try {
        const s = shell();
        if (s && typeof s.ctlAct === 'function') s.ctlAct('open.url', url);
      } catch (e) { /* ignore */ }
      try {
        window.open(url, '_blank');
      } catch (e) { /* ignore */ }
      try {
        const a = document.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } catch (e) { /* ignore */ }
    }

    /** 壳状态轮询：2s 一次，够用又不吵。 */
    function useConsoleState() {
      const [state, setState] = react.useState(() => readState());
      react.useEffect(() => {
        let alive = true;
        const tick = () => {
          const next = readState();
          if (alive && next) setState(next);
        };
        tick();
        const timer = setInterval(tick, 2000);
        const onFocus = () => tick();
        window.addEventListener('focus', onFocus);
        return () => {
          alive = false;
          clearInterval(timer);
          window.removeEventListener('focus', onFocus);
        };
      }, []);
      return state;
    }

    /** 独立轮询生活助理状态（同时支持 HTTP API 与原生桥） */
    function useLifeState(fallbackLife) {
      const [life, setLife] = react.useState(fallbackLife || null);
      react.useEffect(() => {
        let alive = true;
        const fetchLife = async () => {
          try {
            const res = await fetch('/life/api/status');
            if (res.ok) {
              const data = await res.json();
              if (alive && data && data.ok) {
                setLife(data);
                return;
              }
            }
          } catch (_) {}
          if (alive && fallbackLife) setLife(fallbackLife);
        };
        fetchLife();
        const timer = setInterval(fetchLife, 2500);
        return () => { alive = false; clearInterval(timer); };
      }, [fallbackLife]);
      return life || fallbackLife || {};
    }

    /** 独立轮询语音中枢与 TTS 调音台状态（支持配置保存与实时试听） */
    function useVoiceHubState(fallbackVoice) {
      const [voiceHub, setVoiceHub] = react.useState({
        config: {
          hotword_enabled: '1',
          wake_words: '小鲸鱼,DeepSeek',
          wake_mode: 'single_breath',
          stt_engine: 'system',
          tts_engine: 'deepseek',
          tts_voice: 'stella',
          tts_speed: '1.0',
          custom_api_url: '',
          custom_api_key: '',
          custom_model_name: 'tts-1',
        },
        presets: [
          { id: 'stella', name: T("星蓝 · 官方女声"), engine: 'deepseek', gender: 'female', tags: T("官方/自然/沉稳") },
          { id: 'tide', name: T("潮汐 · 官方男声"), engine: 'deepseek', gender: 'male', tags: T("官方/低沉/叙事") },
          { id: 'custom', name: T("自定义模型"), engine: 'custom', gender: 'auto', tags: T("填自己的 URL / Key / 模型名") },
        ],
      });

      react.useEffect(() => {
        let alive = true;
        const fetchVoice = async () => {
          try {
            const res = await fetch('/voice-hub/api/config');
            if (res.ok) {
              const data = await res.json();
              if (alive && data && data.ok) {
                setVoiceHub({
                  config: data.config || {},
                  presets: data.presets || [],
                  bridgeStatus: data.bridgeStatus || {},
                });
                return;
              }
            }
          } catch (_) {}
        };
        fetchVoice();
        const timer = setInterval(fetchVoice, 3000);
        return () => { alive = false; clearInterval(timer); };
      }, []);

      const saveConfig = (patch) => {
        setVoiceHub((prev) => ({ ...prev, config: { ...prev.config, ...patch } }));
        try {
          fetch('/voice-hub/api/config/save', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(patch),
          }).catch(function() {});
        } catch (_) {}
      };

      const testSpeak = async (text, opts) => {
        try {
          const res = await fetch('/voice-hub/api/test/speak', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ text: text, ...opts }),
          });
          return await res.json();
        } catch (e) {
          return { ok: false, error: e.message };
        }
      };

      return { voiceHub: voiceHub || {}, saveConfig: saveConfig, testSpeak: testSpeak };
    }

    /** 独立轮询本地 RAG 知识库状态 */
    function useRagState() {
      const [rag, setRag] = react.useState({ kbs: [], searchResults: [], isSearching: false, lastQuery: '' });
      const fetchList = async () => {
        try {
          const res = await fetch('/rag/api/list');
          if (res.ok) {
            const data = await res.json();
            if (data && data.ok) {
              setRag((prev) => Object.assign({}, prev, { kbs: data.kbs || [] }));
            }
          }
        } catch (_) {}
      };

      react.useEffect(() => {
        fetchList();
      }, []);

      const search = async (query, kb) => {
        setRag((prev) => Object.assign({}, prev, { isSearching: true, lastQuery: query }));
        try {
          const res = await fetch('/rag/api/search', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ query: query, kb: kb || '', limit: 5 }),
          });
          const data = await res.json();
          setRag((prev) => Object.assign({}, prev, { isSearching: false, searchResults: (data && data.results) || [] }));
          return data;
        } catch (e) {
          setRag((prev) => Object.assign({}, prev, { isSearching: false, searchResults: [] }));
          return { ok: false, error: e.message };
        }
      };

      const clip = async (payload) => {
        try {
          const res = await fetch('/rag/api/clip', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const data = await res.json();
          fetchList();
          return data;
        } catch (e) {
          return { ok: false, error: e.message };
        }
      };

      return { rag: rag, search: search, clip: clip, refresh: fetchList };
    }

    /** 独立轮询局域网协同状态 */
    function useLanMeshState() {
      const [lan, setLan] = react.useState({ ips: [], clipboard: '', files: [] });
      const [access, setAccessState] = react.useState({ enabled: false, cancelled: true, host: '', urls: [] });
      const fetchAccess = async () => {
        try {
          const res = await fetch('/lan-mesh/api/access');
          if (res.ok) {
            const d = await res.json();
            if (d && d.ok) setAccessState({ enabled: !!d.enabled, cancelled: d.cancelled === true, host: d.host || '', urls: d.urls || [] });
          }
        } catch (_) {}
      };
      const fetchLan = async () => {
        try {
          const res = await fetch('/lan-mesh/api/status');
          if (res.ok) {
            const data = await res.json();
            if (data && data.ok) {
              setLan({ ips: data.ips || [], clipboard: data.clipboard || '', files: data.files || [] });
            }
          }
        } catch (_) {}
      };

      react.useEffect(() => {
        fetchLan();
        fetchAccess();
        const timer = setInterval(() => { fetchLan(); fetchAccess(); }, 3500);
        return () => clearInterval(timer);
      }, []);

      const setClipboard = async (text) => {
        try {
          const res = await fetch('/lan-mesh/api/clipboard', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ text: text }),
          });
          const data = await res.json();
          fetchLan();
          return data;
        } catch (e) {
          return { ok: false, error: e.message };
        }
      };

      const setAccess = async (enabled) => {
        try {
          const res = await fetch('/lan-mesh/api/access', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ enabled: !!enabled }),
          });
          const data = await res.json();
          setTimeout(fetchAccess, 1200);
          setTimeout(fetchAccess, 6000);
          return data;
        } catch (e) {
          return { ok: false, error: e.message };
        }
      };

      return { lan: lan, access: access, setAccess: setAccess, setClipboard: setClipboard, refresh: fetchLan };
    }

    function executeAction(id, arg) {
      const sid = String(id);
      // 语音与生活这两个域由 node 侧的 /voice-hub、/life 路由自己转发（act 支持
      // daemon.* / pkg.pick / code.copy / scan / scene.* / task.* / test.* / hotword.*）。
      // 壳只负责系统能力，不该再对这些动作回 unknown action，否则页面会闪一条假错误。
      if (sid.startsWith('life.') || sid.startsWith('voice.')) {
        if (typeof fetch === 'function') {
          try {
            fetch(sid.startsWith('life.') ? '/life/api/act' : '/voice-hub/api/act', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ id: sid, arg: arg === undefined || arg === null ? '' : arg }),
            }).catch(function() {});
          } catch (_) {}
        }
        return { ok: true };
      }
      return callAction(id, arg);
    }

    // -------------------------------------------------------------- 小组件
    function SegmentGrid(props) {
      const value = props.value;
      const options = props.options || [];
      const onChange = props.onChange || function() {};
      const cols = props.columns || 2;
      return jsx('div', {
        style: {
          display: 'grid',
          gridTemplateColumns: 'repeat(' + cols + ', 1fr)',
          gap: '6px',
          width: '100%',
          boxSizing: 'border-box',
          margin: '6px 0',
        },
        children: options.map(function(opt) {
          const active = opt.value === value;
          return jsx('button', {
            key: opt.value,
            type: 'button',
            style: {
              padding: '8px 4px',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: active ? '600' : '400',
              color: active ? '#FFFFFF' : 'var(--dsw-alias-label-primary)',
              background: active ? 'var(--dsw-alias-state-business-primary, #4D6BFE)' : 'var(--dsw-alias-bg-layer-2, rgba(255,255,255,0.05))',
              border: active ? '1px solid var(--dsw-alias-state-business-primary, #4D6BFE)' : '1px solid var(--dsw-alias-border-l2)',
              cursor: 'pointer',
              textAlign: 'center',
              transition: 'all 0.15s ease',
              outline: 'none',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            },
            onClick: function() { onChange(opt.value); },
            children: opt.label,
          });
        }),
      });
    }

    function Row(props) {
      const { title, desc, right, onClick, last, descWarn } = props;
      return jsxs('div', {
        className: 'ctl-row' + (onClick ? ' ctl-click' : '') + (last ? ' ctl-last' : ''),
        onClick: onClick,
        children: [
          jsxs('div', { className: 'ctl-main', children: [
            jsx('div', { className: 'ctl-title', children: title }),
            desc ? jsx('div', { className: 'ctl-desc' + (descWarn ? ' ctl-warn' : ''), children: desc }) : null,
          ] }),
          right ? jsx('div', { className: 'ctl-right', children: right }) : null,
        ],
      });
    }

    function Back(props) {
      // 页内返回要能被壳层的返回键契约认出来：契约按 aria-label/title 找「回上一页」的控件，
      // 而这个按钮原本只有可见文字，页名是「去哪儿」不是「做什么」，单独用会被误判。
      return jsxs('button', {
        type: 'button',
        className: 'ctl-back',
        'aria-label': '返回 ' + props.title,
        title: '返回 ' + props.title,
        onClick: props.onBack,
        children: [
          jsx(primitives.IconChevronLeftOutlineRegular, { size: 16 }),
          jsx('span', { children: props.title }),
        ],
      });
    }

    function Note(props) {
      return jsx('div', { className: 'ctl-note', children: props.children });
    }

    /** 原样显示多行命令。不能用 Note：那边是叙述文字，换行会被折叠。 */
    function Cmd(props) {
      return jsx('div', { className: 'ctl-cmd', children: props.children });
    }

    /**
     * 复制文本。三层降级：
     *   ① navigator.clipboard —— WebView 里 http://127.0.0.1 算安全上下文，正常就能用；
     *   ② 隐藏 textarea + execCommand —— 老内核 / 权限被拒时兜底；
     *   ③ 局域网桥 /lan-mesh/api/clipboard —— 前三层全废时至少把文本落到缓存文件里。
     * 不走原生桥：那需要改 Java 重打包，为一个按钮不值当。
     */
    function copyText(text) {
      const value = String(text == null ? '' : text);
      const legacy = () => {
        try {
          const ta = document.createElement('textarea');
          ta.value = value;
          ta.setAttribute('readonly', 'readonly');
          ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;border:0;padding:0';
          document.body.appendChild(ta);
          ta.select();
          ta.setSelectionRange(0, value.length);
          const ok = document.execCommand('copy');
          document.body.removeChild(ta);
          return !!ok;
        } catch (_) { return false; }
      };
      const bridge = () => fetch('/lan-mesh/api/clipboard', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: value }),
      }).then((r) => r.json().then((d) => !!(d && d.ok))).catch(() => false);
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          return navigator.clipboard.writeText(value)
            .then(() => true)
            .catch(() => (legacy() ? true : bridge()));
        }
      } catch (_) { /* 落到下面 */ }
      return Promise.resolve(legacy() ? true : bridge());
    }

    /**
     * 出包命令：只写相对路径（从源码目录出发）。
     * 不写绝对路径是硬要求 —— 随包里出现别处才有的路径字面量，装到别人手机上就是错的。
     * 版本名和编码都留成占位符：照抄当前值的人一旦忘了改，装的时候要么提示
     * 「已是最新」要么被系统当降级拒掉，看起来像包做坏了。
     */
    const BUILD_ONE_LINER = [
      'sh selfbuild/scripts/javac-app.sh',
      'DSH_INSTALL_VERSION=<读 selfbuild/VERSION 第一行> DSH_INSTALL_CODE=<比手机上已装的大> \\',
      '  sh selfbuild/scripts/make-install-apk.sh',
    ].join('\n');

    const BUILD_STEPS = [
      'sh selfbuild/scripts/javac-app.sh                            # Java → classes.dex',
      'sh selfbuild/selfbuild.sh payload && sh selfbuild/selfbuild.sh patch',
      'sh selfbuild/selfbuild.sh pack --dex selfbuild/work/appbuild/out/classes.dex',
      'sh selfbuild/selfbuild.sh mark                               # 写内核标记，触发全量解压',
      'sh selfbuild/selfbuild.sh version <版本名> <编码>              # 版本名照抄 VERSION 第一行，编码要比已装的大',
      'sh selfbuild/selfbuild.sh sign',
      'sh selfbuild/selfbuild.sh verify',
    ].join('\n');

    /**
     * 二次确认：**必须用弹层**（Modal 会 portal 到 body，永不随页面滚动跑出视野）。
     *
     * 血的教训：第一版把确认条与提示写成页面 JSX 末尾的一行，
     * 于是点「重启」时它在屏幕外 —— 用户以为"按钮没绑功能"，划到最底才看到。
     * 凡是"点了要有反馈"的东西，都不能放在滚动容器的末尾。
     */
    function Confirm(props) {
      const pending = props.pending;
      return jsx(Modal, {
        open: true,
        onClose: props.onCancel,
        title: pending.title || T("确认"),
        closeLabel: T("关闭"),
        description: pending.text,
        footer: jsxs(Fragment, { children: [
          jsx(Button, { variant: 'outline', onClick: props.onCancel, children: T("取消") }),
          jsx(Button, { variant: 'primary', onClick: props.onOk, children: pending.okLabel || T("确定") }),
        ] }),
      });
    }

    /** 动作反馈：同样 portal 到 body 的 toast，4 秒后自己消失。 */
    function Flash(props) {
      return jsx(Toast, { text: props.text, onDone: props.onDone });
    }

    // 设置二级页（t103）新外壳用的小组件：只负责结构，视觉全在 .ctl-v2 的 CSS 里。
    const PV_ICONS = {
      info: primitives.IconInfoOutlineRegular,
      refresh: primitives.IconRefreshOutlineRegular,
      search: primitives.IconSearchOutlineRegular,
      sliders: primitives.IconSlidersTwoOutlineRegular,
      shield: primitives.IconShieldOutlineRegular,
      plug: primitives.IconPluginPinwheelOutlineRegular,
      mic: primitives.IconMicrophoneOutlineRegular,
      cal: primitives.IconAlarmClockOutlineRegular,
      db: primitives.IconDatabaseOutlineRegular,
      wifi: primitives.IconWifiOutlineRegular,
      terminal: primitives.IconTerminalOutlineRegular,
      alert: primitives.IconWarningOutlineRegular,
      doc: primitives.IconDeliverDocRegular,
      check: primitives.IconCheckOutlineRegular,
      copy: primitives.IconCopyOutlineRegular,
      volume: primitives.IconSpeakerOutlineRegular,
      plus: primitives.IconPlusOutlineRegular,
      download: primitives.IconDownloadOutlineRegular,
      upload: primitives.IconUploadOutlineRegular,
      folder: primitives.IconFolderOpenOutlineRegular,
      clock: primitives.IconClockOutlineRegular,
      trash: primitives.IconTrashOutlineRegular,
      close: primitives.IconCloseOutlineRegular,
      link: primitives.IconLinkOutlineRegular,
      eye: primitives.IconEyeOutlineRegular,
      globe: primitives.IconGlobeOutlineRegular,
      play: primitives.IconPlayOutlineRegular,
      stop: primitives.IconStopFillRegular,
      edit: primitives.IconEditOutlineRegular,
      save: primitives.IconSaveOutlineRegular,
      settings: primitives.IconSettingsOutlineRegular,
      chevDown: primitives.IconChevronDownOutlineRegular,
      chevUp: primitives.IconChevronUpOutlineRegular,
      sun: primitives.IconLightOutlineRegular,
      moon: primitives.IconDarkOutlineRegular,
    };
    const PV_INLINE = {
      star: 'm12 3 2.6 5.3 5.9.9-4.3 4.1 1 5.7-5.2-2.7-5.2 2.7 1-5.7L3.5 9.2l5.9-.9L12 3Z',
      chat: 'M4 5h16v11H9l-5 4V5Z',
      box: 'm4 8 8-4 8 4v8l-8 4-8-4V8ZM4 8l8 4 8-4M12 12v8',
      ext: 'M14 5h5v5M19 5l-8 8M9 7H5v12h12v-4',
      pet: 'M4 12c3-4 8-5 12-2l4-3-1 5 1 5-4-3c-4 3-9 2-12-2Z',
      tool: 'M14 6l4 4-9 9H5v-4l9-9ZM13 7l4 4',
    };
    function PIc(props) {
      const size = props.size || 17;
      if (PV_INLINE[props.name]) {
        return jsx('svg', {
          className: 'icon',
          viewBox: '0 0 24 24',
          width: size,
          height: size,
          'aria-hidden': 'true',
          children: jsx('path', { d: PV_INLINE[props.name] }),
        });
      }
      const Comp = PV_ICONS[props.name] || primitives.IconInfoOutlineRegular;
      return jsx(Comp, { size: size });
    }
    function PRow(props) {
      const clickable = typeof props.onClick === 'function';
      const tag = clickable ? 'button' : 'div';
      const attrs = { className: 'row' + (props.className ? ' ' + props.className : '') };
      if (clickable) { attrs.type = 'button'; attrs.onClick = props.onClick; }
      if (props.ariaLabel) attrs['aria-label'] = props.ariaLabel;
      const children = [];
      if (props.icon) children.push(jsx('span', { className: 'ico' + (props.iconLg ? ' lg' : ''), children: jsx(PIc, { name: props.icon, size: props.iconLg ? 22 : 17 }) }, 'ico'));
      children.push(jsxs('span', { className: 'row-copy', children: [
        jsx('span', { className: 'row-title', children: props.title }),
        props.desc ? jsx('span', { className: 'row-desc', children: props.desc }) : null,
      ] }, 'copy'));
      if (props.right || props.val || props.chev) {
        children.push(jsx('span', { className: 'row-right', children: [
          props.right || null,
          props.val ? jsx('span', { className: 'row-val', children: props.val }) : null,
          props.chev ? jsx('span', { className: 'chev', children: jsx(primitives.IconChevronRightOutlineRegular, { size: 16 }) }) : null,
        ] }, 'right'));
      }
      attrs.children = children;
      return jsxs(tag, attrs);
    }
    function PSec(props) {
      return jsxs('div', { className: 'sec', children: [
        jsx('span', { children: props.children }),
        props.count !== undefined ? jsx('span', { className: 'count', children: props.count }) : (props.right || null),
      ] });
    }

    // ---------------------------------------------------------------- 页面
    /**
     * 兜底边界：这一页是我们自己写的，出异常时**不能让整个设置弹窗跟着崩**。
     * 出错就渲染一段可读的说明，不让整个设置弹窗跟着崩。
     */
    // 取 React.Component：错误边界必须是类组件。前端把 react 作为共享模块给插件，
    // 具名导出（useState…）实测可用；这里仍做一层兜底 —— 万一拿不到 Component，
    // 就**不装边界**、直接渲染（宁可少一层保险，也不能在 factory 阶段抛异常把整包拖垮）。
    const ReactComponent = react.Component || (react.default && react.default.Component) || null;
    let Boundary = null;
    if (ReactComponent !== null) {
      Boundary = class Boundary extends ReactComponent {
        constructor(props) {
          super(props);
          this.state = { error: null };
        }
        static getDerivedStateFromError(error) {
          return { error: error };
        }
        componentDidCatch(error) {
          try { console.error('[dsh-android-console]', error); } catch (e) { /* ignore */ }
        }
        render() {
          if (this.state.error) {
            const msg = this.state.error && this.state.error.message ? this.state.error.message : String(this.state.error);
            return jsx('div', { className: 'ctl-v2', children: jsxs('div', { className: 'card pad', children: [
              jsx('div', { className: 'row-title', children: T("设置页出错了") }),
              jsx('div', { className: 'row-desc', children: msg }),
              jsx('p', { className: 'hint', children: T("先关掉这一页再进来试试；还不行就重启 App。") }),
            ] }) });
          }
          return this.props.children;
        }
      };
    }

    // Model routing uses the same live directory as the composer model selector.
    const MODEL_ROLES = [
      { id: 'frontend', label: T("前端 UI 与审美"), provider: 'opencode-go', model: 'kimi-k3.1-pro', effort: 'high', use: T("界面设计、交互细节、视觉打磨和前端实现"), cost: 'Go · Kimi high' },
      { id: 'backend', label: T("后端与复杂编码"), provider: 'opencode-go', model: 'deepseek-v4.1-flash', effort: 'max', use: T("服务端、数据链路、疑难排错和复杂仓库修改"), cost: 'Go · DeepSeek max' },
      { id: 'plan', label: T("需求分析与拆解"), provider: 'opencode-go', model: 'kimi-k3.1-pro', effort: 'max', use: T("临时把本会话切到 Kimi max 拆需求，拆完切回；日常需求分析用子代理跑"), cost: 'Go · Kimi max' },
      { id: 'docs', label: T("中文长文与翻译"), provider: 'opencode-go', model: 'qwen3.8-max', use: T("中文长文、翻译和文档改写；不做需求或生活常识终审"), cost: T("Go · Qwen 默认档") },
      { id: 'test', label: T("测试与第二遍查错"), provider: 'opencode-go', model: 'glm-5.3', effort: 'high', use: T("测试用例、静态查错和代码复检；不派读图任务"), cost: 'Go · GLM high' },
      { id: 'ds', label: T("日常工作"), provider: 'opencode-go', model: 'deepseek-v4.1-flash', effort: 'high', use: T("日常问答、常规脚本、文档和一般工具任务"), cost: 'Go · DeepSeek high' },
      { id: 'cheap', label: T("轻量与重复任务"), provider: 'opencode-go', model: 'deepseek-v4.1-flash', effort: 'low', use: T("取数、转格式、摘要、分类和批量重复任务"), cost: 'Go · DeepSeek low' },
    ];
    // 角色表改成可编辑。默认值仍是 MODEL_ROLES，改动存 localStorage，刷新仍在。
    // 2026-10-25：模型清单走官方 RPC remote.session.modelCatalog()（设置页的模型项也是读它）。
    let PROVIDER_CTX = null;
    const readAnyService = name => {
      try { if (PROVIDER_CTX && typeof PROVIDER_CTX.get === 'function') { const v = PROVIDER_CTX.get(name); if (v) return v; } } catch (_e) {}
      try { return PROVIDER_CTX ? PROVIDER_CTX[name] || null : null; } catch (_e2) { return null; }
    };
    let CATALOG_LOADER = null;
    const MODEL_CATALOG_SNAPSHOT = {"opencode-go":[{"id":"beam-free","name":"Beam Free","efforts":["low","medium","high","xhigh","max"]},{"id":"claude-haiku-5-5","name":"Claude Haiku 5.5","efforts":["xhigh","max"]},{"id":"deepseek-v4-pro","name":"DeepSeek V4 Pro (New)","efforts":["high","max"]},{"id":"deepseek-v4.1-flash","name":"DeepSeek V4.1 Flash","efforts":["low","high","max"]},{"id":"gemini-4-argon","name":"Gemini 4 Argon","efforts":["low","medium","high"]},{"id":"glm-5.1","name":"GLM-5.1","efforts":[]},{"id":"glm-5.2","name":"GLM-5.2","efforts":["high","max"]},{"id":"glm-5.3","name":"GLM-5.3","efforts":["low","high","max"]},{"id":"glm-5.3-flash","name":"GLM-5.3-Flash","efforts":["low","high","max"]},{"id":"gpt-5.6-luna","name":"GPT-5.6 Luna","efforts":["low","medium","high","xhigh","max"]},{"id":"gpt-6-luna","name":"GPT-6 Luna","efforts":["off","low","medium","high","xhigh","max"]},{"id":"grok-4.6","name":"Grok 4.6","efforts":["low","medium","high","xhigh"]},{"id":"grok-4.7","name":"Grok 4.7","efforts":["low","medium","high","xhigh"]},{"id":"hy3","name":"Hy3","efforts":["off","low","high"]},{"id":"hy4-preview","name":"Hy4 preview","efforts":["off","high"]},{"id":"iceman-contributor-free","name":"Iceman Contributor Free","efforts":[]},{"id":"kimi-k2.6","name":"Kimi K2.6","efforts":[]},{"id":"kimi-k2.7-code","name":"Kimi K2.7 Code","efforts":[]},{"id":"kimi-k3","name":"Kimi K3","efforts":["max"]},{"id":"kimi-k3.1-pro","name":"Kimi K3.1 Pro","efforts":["low","high","max"]},{"id":"longcat-2.0","name":"LongCat-2.0","efforts":[]},{"id":"mimo-v2.5","name":"MiMo V2.5","efforts":[]},{"id":"mimo-v2.5-pro","name":"MiMo V2.5 Pro","efforts":[]},{"id":"mimo-v2.6-flash","name":"MiMo-V2.6-Flash","efforts":[]},{"id":"mimo-v2.6-pro","name":"MiMo-V2.6-Pro","efforts":[]},{"id":"minimax-m2.5","name":"MiniMax-M2.5","efforts":[]},{"id":"minimax-m2.7","name":"MiniMax-M2.7","efforts":[]},{"id":"minimax-m3","name":"MiniMax-M3","efforts":[]},{"id":"minimax-m3.1-flash","name":"MiniMax M3.1 Flash","efforts":["low","medium","high","xhigh","max"]},{"id":"muse-spark-1.2-contributor","name":"Muse Spark 1.2 Contributor","efforts":["minimal","low","medium","high","xhigh"]},{"id":"muse-spark-1.3-contributor","name":"Muse Spark 1.3 Contributor","efforts":["minimal","low","medium","high","xhigh"]},{"id":"omen-alpha","name":"omen-alpha","efforts":[]},{"id":"qwen3.6-plus","name":"Qwen3.6 Plus","efforts":[]},{"id":"qwen3.7-max","name":"Qwen3.7 Max","efforts":[]},{"id":"qwen3.7-plus","name":"Qwen3.7 Plus","efforts":[]},{"id":"qwen3.8-flash","name":"Qwen3.8 Flash","efforts":[]},{"id":"qwen3.8-max","name":"Qwen3.8 Max","efforts":[]},{"id":"step-5-preview","name":"Step 5 Preview","efforts":["low","medium","high"]}]};
    const loadModelCatalog = () => (typeof CATALOG_LOADER === 'function' ? Promise.resolve().then(() => CATALOG_LOADER()).catch(() => null) : Promise.resolve(null));
    const ROLE_STORE_KEY = 'dsh-console:model-roles:v1';
    // 2026-10-25：角色表落盘到引擎侧（$DSH_HOME/model-roles.json），AI 派活读同一份。
    // 远端拿不到就退回 localStorage / 默认表，离线时页面照常用。
    let REMOTE_ROLES = null;
    const ROLES_ENDPOINT = '/android-console-roles';
    const readRemoteRoles = () => {
      try {
        if (typeof fetch !== 'function') return Promise.resolve(null);
        return fetch(ROLES_ENDPOINT, { credentials: 'same-origin' })
          .then(res => (res.ok ? res.json() : null))
          .then(json => (json && Array.isArray(json.roles) && json.roles.length ? json.roles : null))
          .catch(() => null);
      } catch (_e) { return Promise.resolve(null); }
    };
    const writeRemoteRoles = roles => {
      try {
        if (typeof fetch !== 'function' || !Array.isArray(roles) || !roles.length) return;
        fetch(ROLES_ENDPOINT, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ roles }),
        }).catch(() => {});
      } catch (_e) {}
    };

    const ROLE_EFFORTS = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
    const readRoleOverrides = () => {
      try {
        const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(ROLE_STORE_KEY) : null;
        const parsed = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch (_e) { return {}; }
    };
    const writeRoleOverrides = overrides => {
      try { if (typeof localStorage !== 'undefined') localStorage.setItem(ROLE_STORE_KEY, JSON.stringify(overrides)); } catch (_e) {}
    };
    const effectiveRoles = () => {
      const overrides = readRoleOverrides();
      return (REMOTE_ROLES || MODEL_ROLES).map(role => {
        const o = overrides[role.id];
        if (!o || !o.provider || !o.model) return role;
        return Object.assign({}, role, { provider: o.provider, model: o.model, effort: o.effort === undefined ? role.effort : o.effort });
      });
    };

    const routeName = value => value ? value.provider + '/' + value.model : T("尚未读取");
    const routeMatch = (a, b) => !!a && !!b && a.provider === b.provider && a.model === b.model;
    const routeModel = (groups, value) => groups.find(g => g.id === value?.provider)?.models.find(m => m.id === value?.model);

    class ModelRouteController {
      constructor(services) {
        this.services = services;
        this.listeners = new Set();
        this.state = { sessionId: null, title: '', directory: null, previous: null, busy: false, error: '', message: '' };
        this.generation = 0;
        this.stopDirectory = () => {};
        this.stopSessions = () => {};
        this.previous = new Map();
      }
      emit(patch) { this.state = { ...this.state, ...patch }; for (const fn of this.listeners) fn(); }
      subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
      start() {
        if (!this.services?.sessions || !this.services?.modelDirectories) {
          this.retry = (this.retry || 0) + 1;
          if (this.retry <= 10) {
            try {
              var _s = null, _d = null;
              try { _s = this.services && this.services.sessions; } catch (_e1) {}
              try { _d = this.services && this.services.modelDirectories; } catch (_e2) {}
              var _win = typeof window !== 'undefined' ? window : null;
              this.emit({ error: T("模型服务还在启动，稍后点“刷新状态”重试") });
            } catch (_e3) {
              this.emit({ error: T("诊断失败 ") + String(_e3 && _e3.message || _e3) });
            }
            clearTimeout(this.retryTimer);
            this.retryTimer = setTimeout(() => this.start(), 400);
            return;
          }
          this.retry = 0;
          this.emit({ error: T("读不到模型服务：sessions=") + (!!(this.services && this.services.sessions)) + T("，模型目录=") + (!!(this.services && this.services.modelDirectories)) });
          return;
        }
        this.retry = 0;
        clearTimeout(this.retryTimer);
        this.state = { ...this.state, sessionId: null };
        this.stopSessions = this.services.sessions.list.subscribe(() => this.bind());
        this.bind();
      }
      bind() {
        const rows = Object.values(this.services.sessions.list.getSnapshot().byId);
        const main = rows.filter(r => (r.retainedBy?.mainView ?? this.services.sessions.retainInfo(r.id).getSnapshot().retainedBy.mainView ?? 0) > 0 && this.services.sessions.subagentAddress(r.id) === undefined);
        const row = main.length === 1 ? main[0] : null;
        if (row && row.id === this.state.sessionId) { if (row) this.emit({ title: row.title || T("当前会话") }); return; }
        ++this.generation;
        this.stopDirectory();
        this.directory = null;
        if (!row) {
          this.emit({ sessionId: null, directory: null, previous: null, busy: false, title: '', error: main.length > 1 ? T("有多个会话在主视图，请先打开一个会话。") : '' });
          return;
        }
        try {
          this.directory = this.services.modelDirectories.directoryFor(row.id);
          const directory = this.directory, generation = this.generation;
          const sync = () => { if (generation === this.generation) this.emit({ directory: directory.store.getSnapshot() }); };
          this.stopDirectory = this.directory.store.subscribe(sync);
          let previous = this.previous.get(row.id) || null;
          try { previous = previous || JSON.parse(window.localStorage.getItem('dsh.model-route.previous.' + row.id) || 'null'); } catch (_) {}
          this.emit({ sessionId: row.id, title: row.title || T("当前会话"), directory: this.directory.store.getSnapshot(), previous, busy: false, error: '', message: '' });
          this.refresh();
        } catch (e) { this.emit({ sessionId: row.id, directory: null, previous: null, busy: false, error: String(e.message || e) }); }
      }
      async refresh() {
        const directory = this.directory, generation = this.generation;
        if (!directory) return;
        try { await directory.load(); if (generation === this.generation) this.emit({ directory: directory.store.getSnapshot(), error: '' }); }
        catch (e) { if (generation === this.generation) this.emit({ error: String(e.message || e) }); }
      }
      async select(target) {
        if (this.state.busy || !this.directory) return;
        const row = this.services.sessions.list.getSnapshot().byId[this.state.sessionId];
        if (!row || (this.services.sessions.retainInfo(row.id).getSnapshot().retainedBy.mainView ?? 0) === 0) {
          this.emit({ error: T("目标会话已离开主视图，请重新打开后再切换。") }); return;
        }
        const directory = this.directory, before = directory.store.getSnapshot().current;
        const model = routeModel(directory.store.getSnapshot().groups, target);
        if (target.provider === 'deepseek-official') { this.emit({ error: T("DeepSeek 官方已暂停使用。") }); return; }
        if (!model) { this.emit({ error: T("目标模型不在当前目录中，请刷新后再试。") }); return; }
        if (target.reasoningEffort !== undefined && !model.reasoning?.efforts.some(e => e.id === target.reasoningEffort)) {
          this.emit({ error: T("该模型未提供此思考档位，请重新选择。") }); return;
        }
        if (routeMatch(before, target) && before.reasoningEffort === target.reasoningEffort) {
          this.emit({ error: '', message: T("当前已使用此配置。") }); return;
        }
        const generation = this.generation, sessionId = this.state.sessionId;
        this.emit({ busy: true, error: '', message: '' });
        try {
          const result = await directory.select(target);
          if (!result?.ok) throw new Error(result?.error?.message || T("模型切换未成功"));
          if (before) {
            this.previous.set(sessionId, before);
            try { window.localStorage.setItem('dsh.model-route.previous.' + sessionId, JSON.stringify(before)); } catch (_) {}
          }
          if (generation !== this.generation) return;
          this.emit({ directory: directory.store.getSnapshot(), previous: before, message: T("已切换为 ") + routeName(target) + T("，后续请求使用新配置。") });
        } catch (e) { if (generation === this.generation) this.emit({ error: String(e.message || e) }); }
        finally { if (generation === this.generation) this.emit({ busy: false }); }
      }
      dispose() { ++this.generation; this.stopSessions(); this.stopDirectory(); this.listeners.clear(); }
    }

    function ModelRoutingPage({ services, onBack }) {
      const [controller] = react.useState(() => new ModelRouteController(services));
      const [state, setState] = react.useState(controller.state);
      const [chosen, setChosen] = react.useState(null);
      const [effort, setEffort] = react.useState('');
      const [pending, setPending] = react.useState(null);
      const [roles, setRoles] = react.useState(() => effectiveRoles());
      const [editing, setEditing] = react.useState(null);
      const [catalog, setCatalog] = react.useState(null);
      react.useEffect(() => {
        let alive = true;
        loadModelCatalog().then(value => { if (alive) setCatalog(value); });
        readRemoteRoles().then(value => { if (alive && value) { REMOTE_ROLES = value; setRoles(effectiveRoles()); } });
        return () => { alive = false; };
      }, []);
      react.useEffect(() => {
        const stop = controller.subscribe(() => setState(controller.state));
        controller.start();
        return () => { stop(); controller.dispose(); };
      }, [controller]);
      const currentKey = state.sessionId + ':' + routeName(state.directory?.current) + ':' + (state.directory?.current?.reasoningEffort || '');
      react.useEffect(() => { setChosen(null); setPending(null); setEffort(''); }, [currentKey]);
      const directory = state.directory || {}, current = directory.current;
      const groups = directory.groups || [];
      const target = chosen || current;
      const model = routeModel(groups, target);
      const levels = model?.reasoning?.efforts || [];
      const currentRole = roles.find(r => routeMatch(r, current));
      const liveGroups = catalog && Array.isArray(catalog.groups) ? catalog.groups : [];
      const liveGroup = editing ? liveGroups.find(g => g.id === editing.provider) : undefined;
      const liveModels = liveGroup && Array.isArray(liveGroup.models)
        ? liveGroup.models.map(m => ({ id: m.id, name: m.id, efforts: m.reasoning && Array.isArray(m.reasoning.efforts) ? m.reasoning.efforts.map(x => x.id) : [] }))
        : [];
      const snapshotModels = editing && typeof MODEL_CATALOG_SNAPSHOT !== 'undefined' && MODEL_CATALOG_SNAPSHOT[editing.provider] ? MODEL_CATALOG_SNAPSHOT[editing.provider] : [];
      const modelOptions = liveModels.length ? liveModels : snapshotModels;
      const providerOptions = Array.from(new Set(['opencode-go', 'deepseek-official'].concat(typeof MODEL_CATALOG_SNAPSHOT !== 'undefined' ? Object.keys(MODEL_CATALOG_SNAPSHOT) : []).concat(editing && editing.provider ? [editing.provider] : [])));
      const editingMeta = editing ? modelOptions.find(m => m.id === editing.model) : undefined;
      const effortChoices = editingMeta && Array.isArray(editingMeta.efforts) && editingMeta.efforts.length ? editingMeta.efforts.map(x => ({ id: x, name: x })) : ROLE_EFFORTS.map(x => ({ id: x, name: x }));
      const unavailable = !state.sessionId || directory.status === 'loading' || directory.status === 'error' || directory.status === 'selecting' || state.busy;
      const targetEffort = effort || (routeMatch(target, current) ? current?.reasoningEffort : undefined) || model?.reasoning?.defaultEffort;
      const request = target ? { provider: target.provider, model: target.model, ...(targetEffort ? { reasoningEffort: targetEffort } : {}) } : null;
      const pick = value => { setChosen(value); setEffort(''); setPending(null); };
      const confirm = value => setPending({ sessionId: state.sessionId, target: value });
      const targetRole = roles.find((r) => routeMatch(r, target));
      return jsxs('div', { className: 'ctl-v2', children: [
        onBack ? jsx(Back, { title: T("模型分工"), onBack }) : null,
        jsxs('div', { className: 'route-hero', children: [
          jsxs('div', { className: 'route-top', children: [
            jsx('span', { className: 'eyebrow', children: T("当前会话") }),
            jsx('button', { type: 'button', className: 'btn ghost sm', disabled: state.busy, onClick: () => controller.refresh(), children: T("刷新") }),
          ] }),
          jsx('div', { className: 'route-name', children: routeName(current) }),
          jsx('div', { className: 'route-model', children: String((current && current.provider) || '') + ' / ' + String((current && current.model) || '') + ' · ' + T("思考深度 ") + (current && current.reasoningEffort || routeModel(groups, current)?.reasoning?.defaultEffort || T("模型默认")) }),
          jsxs('div', { className: 'route-meta', children: [
            jsx('span', { className: 'pill', children: currentRole && T(currentRole.label) || T("自定义模型") }),
            state.title ? jsx('span', { children: state.title }) : null,
          ] }),
        ] }),
        jsx('p', { className: 'lede', style: { marginTop: '14px' }, children: T("按任务手动选模型。当前页面只操作正在打开的会话，切换时也会更新引擎默认模型。") }),
        (state.error || directory.error) ? jsx('p', { className: 'hint', role: 'alert', children: state.error || String(directory.error?.message || directory.error) }) : null,
        state.message ? jsx('p', { className: 'hint', role: 'status', children: state.message }) : null,
        editing ? jsxs('div', { className: 'card pad', style: { marginBottom: '12px' }, children: [
          jsx('span', { className: 'eyebrow', children: T("修改角色：") + ((roles.find((r) => r.id === editing.id) || {}).label || editing.id) }),
          jsxs('label', { className: 'field', children: [
            jsx('span', { children: T("厂商 (provider)") }),
            jsx('select', {
              className: 'input', value: editing.provider,
              onChange: (e) => {
                const nextList = (typeof MODEL_CATALOG_SNAPSHOT !== 'undefined' && MODEL_CATALOG_SNAPSHOT[e.target.value]) || [];
                const nextLive = liveGroups.find((g) => g.id === e.target.value);
                const firstModel = nextLive && nextLive.models && nextLive.models[0] ? nextLive.models[0].id : (nextList[0] ? nextList[0].id : '');
                setEditing(Object.assign({}, editing, { provider: e.target.value, model: firstModel, effort: '' }));
              },
              children: providerOptions.map((prov) => jsx('option', { value: prov, children: prov }, prov)),
            }),
          ] }),
          jsxs('label', { className: 'field', children: [
            jsx('span', { children: T("模型 id") }),
            modelOptions.length ? jsx('select', {
              className: 'input', value: editing.model,
              onChange: (e) => setEditing(Object.assign({}, editing, { model: e.target.value, effort: '' })),
              children: modelOptions.map((m) => jsx('option', { value: m.id, children: m.id === editing.model && m.efforts && m.efforts.length ? m.id + T(" · 档位 ") + m.efforts.join('/') : m.id }, m.id)),
            }) : jsx('input', {
              className: 'input', value: editing.model, placeholder: 'kimi-k3.1-pro',
              onChange: (e) => setEditing(Object.assign({}, editing, { model: e.target.value })),
            }),
          ] }),
          jsxs('label', { className: 'field', children: [
            jsx('span', { children: T("思考深度") }),
            jsx('select', {
              className: 'input', value: editing.effort,
              onChange: (e) => setEditing(Object.assign({}, editing, { effort: e.target.value })),
              children: [jsx('option', { value: '', children: T("模型默认") })].concat(effortChoices.map((x) => jsx('option', { value: x.id, children: x.name }, x.id))),
            }),
          ] }),
          jsxs('div', { className: 'about-actions', children: [
            jsx('button', {
              type: 'button', className: 'btn primary sm',
              onClick: () => { const overrides = readRoleOverrides(); overrides[editing.id] = { provider: String(editing.provider || '').trim(), model: String(editing.model || '').trim(), effort: editing.effort || undefined }; writeRoleOverrides(overrides); setRoles(effectiveRoles()); setEditing(null); writeRemoteRoles(effectiveRoles()); try { controller.refresh(); } catch (_e6) {} },
              children: T("保存"),
            }),
            jsx('button', {
              type: 'button', className: 'btn sm',
              onClick: () => { const overrides = readRoleOverrides(); delete overrides[editing.id]; writeRoleOverrides(overrides); setRoles(effectiveRoles()); setEditing(null); writeRemoteRoles(effectiveRoles()); try { controller.refresh(); } catch (_e7) {} },
              children: T("恢复默认"),
            }),
            jsx('button', { type: 'button', className: 'btn ghost sm', onClick: () => setEditing(null), children: T("取消") }),
          ] }),
        ] }) : null,
        jsx(PSec, { children: T("按任务选择"), count: roles.length }),
        jsx('div', { className: 'card role-list', role: 'listbox', 'aria-label': T("角色"), children: roles.map((role) => {
          const available = !!routeModel(groups, role);
          const selected = routeMatch(role, target);
          const isCurrent = routeMatch(role, current);
          const canPick = available && !role.paused && !unavailable;
          return jsxs('div', {
            className: 'role-row', role: 'option', 'aria-selected': selected ? 'true' : 'false',
            'aria-disabled': canPick ? undefined : 'true', tabIndex: canPick ? 0 : -1,
            onClick: () => { if (canPick) pick({ provider: role.provider, model: role.model }); },
            onKeyDown: (e) => { if (canPick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick({ provider: role.provider, model: role.model }); } },
            children: [
              jsxs('span', { className: 'role-main', children: [
                jsx('span', { className: 'role-name', children: T(role.label) }),
                jsx('span', { className: 'role-route', children: routeName(role) + (role.effort ? ' · ' + role.effort : '') }),
                jsx('span', { className: 'role-use', children: T(role.use) }),
              ] }),
              jsxs('span', { className: 'role-side', children: [
                isCurrent ? jsx('span', { className: 'pill', children: T("使用中") }) : null,
                jsx('span', { className: 'role-cost', children: role.paused ? T("已暂停") : available ? T(role.cost) : T("目录中不可用") }),
                jsx('button', {
                  type: 'button', className: 'btn ghost sm',
                  onClick: (e) => { e.stopPropagation(); setEditing({ id: role.id, provider: role.provider, model: role.model, effort: role.effort || '' }); },
                  children: T("调整"),
                }),
              ] }),
            ],
          }, role.id);
        }) }),
        jsxs('div', { className: 'card pad', style: { marginTop: '14px' }, children: [
          jsx('span', { className: 'eyebrow', children: T("本次配置") }),
          jsx('div', { className: 'model-target', children: (targetRole && T(targetRole.label) || T("自定义模型")) + ' · ' + routeName(target) }),
          levels.length ? jsxs('label', { className: 'field', children: [
            jsx('span', { children: T("思考深度") }),
            jsx('select', {
              className: 'input', value: effort, disabled: unavailable,
              onChange: (e) => setEffort(e.target.value),
              children: [jsx('option', { value: '', children: routeMatch(target, current) ? T("保持当前档位 / 模型默认") : T("模型默认") })].concat(levels.map((level) => jsx('option', { value: level.id, children: level.name + ' (' + level.id + ')' }, level.id))),
            }),
          ] }) : jsx('p', { className: 'hint', children: T("此模型未声明思考档位，使用模型默认值。") }),
        ] }),
        jsxs('div', { className: 'model-foot', children: [
          jsxs('div', { className: 'model-foot-main', children: [
            jsx('span', { className: 'eyebrow', children: T("本次配置") }),
            jsx('div', { className: 'model-target', children: (targetRole && T(targetRole.label) || T("自定义模型")) + ' · ' + routeName(target) + (targetEffort ? ' · ' + targetEffort : '') }),
          ] }),
          jsxs('div', { className: 'model-foot-act', style: { flexWrap: 'wrap', justifyContent: 'flex-end' }, children: [
            chosen ? jsx('button', { type: 'button', className: 'btn ghost sm', onClick: () => pick(null), children: T("保持当前") }) : null,
            jsx('button', {
              type: 'button', className: 'btn ghost sm',
              disabled: unavailable || !state.previous || state.previous.provider === 'deepseek-official' || !routeModel(groups, state.previous),
              onClick: () => confirm(state.previous),
              children: T("上一次"),
            }),
            jsx('button', {
              type: 'button', className: 'btn primary sm',
              disabled: unavailable || !model || target?.provider === 'deepseek-official',
              onClick: () => confirm(request),
              children: state.busy ? T("正在切换…") : T("应用配置"),
            }),
          ] }),
        ] }),
        jsxs('details', { className: 'more', children: [
          jsx('summary', { children: T("说明") }),
          jsxs('div', { className: 'more-body hint', children: [
            jsx('div', { children: T("参考倍率来自既有角色配置，可能变化，也不是每条消息的实际价格。模型目录可用不代表账户有余额；此页不发起付费试聊。") }),
            jsx('div', { style: { marginTop: '6px' }, children: T("日常与重复任务中的 DeepSeek 走 dp 中继，不使用 DeepSeek 官方余额。切换模型会把当前对话上下文交给对应服务。") }),
          ] }),
        ] }),
        pending ? jsx(Confirm, { pending: { title: T("应用模型配置"), text: state.title + '：' + routeName(current) + ' → ' + routeName(pending.target) + T("，思考深度 ") + (pending.target.reasoningEffort || T("模型默认")) }, onCancel: () => setPending(null), onOk: () => {
          const operation = pending; setPending(null);
          if (operation.sessionId === controller.state.sessionId) controller.select(operation.target);
        } }) : null,
      ] });
    }

    const WEEK_CN = [T("周日"), T("周一"), T("周二"), T("周三"), T("周四"), T("周五"), T("周六")];

    /** 10月15日 周四（今天）—— 全部账目页的日期分组标题。 */
    function fmtDay(ts) {
      const d = new Date(ts);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const that = new Date(d.getTime());
      that.setHours(0, 0, 0, 0);
      const diff = Math.round((today.getTime() - that.getTime()) / 86400000);
      return (d.getFullYear() !== today.getFullYear() ? d.getFullYear() + T("年") : '') + (d.getMonth() + 1) + T("月") + d.getDate() + T("日 ") + WEEK_CN[d.getDay()] + (diff === 0 ? T("（今天）") : diff === 1 ? T("（昨天）") : '');
    }

    /**
     * 全部账目页：按天分组、每页 60 笔、可「加载更多」。
     * 入口在「💰 今日记账与消费流水」卡片底部 —— 那张卡片只列**今天**，
     * 更早的账都在这里翻。
     */
    function LedgerPage({ onBack }) {
      const PAGE = 60;
      const [rows, setRows] = react.useState([]);
      const [meta, setMeta] = react.useState({ total: 0, expense: 0, income: 0 });
      const [err, setErr] = react.useState('');
      const [loading, setLoading] = react.useState(true);
      const active = react.useRef(false);
      const request = react.useRef(null);

      const load = react.useCallback(async (offset) => {
        // Ref 同步加锁：按钮禁用要等重渲染，挡不住同一帧的连续点击。
        if (request.current || !active.current) return;
        const controller = new AbortController();
        request.current = controller;
        setLoading(true);
        setErr('');
        try {
          const res = await fetch('/life/api/tx?limit=' + PAGE + '&offset=' + offset, { signal: controller.signal });
          const data = await res.json();
          if (!res.ok || !data || !data.ok || !Array.isArray(data.txs)) {
            throw new Error((data && data.error) || T("读取失败（HTTP ") + res.status + '）');
          }
          if (controller.signal.aborted || !active.current) return;
          setRows((prev) => (offset > 0 ? prev.concat(data.txs) : data.txs));
          setMeta({ total: data.total || 0, expense: data.expense || 0, income: data.income || 0 });
        } catch (e) {
          if (!controller.signal.aborted && active.current) setErr(String((e && e.message) || e));
        } finally {
          if (request.current === controller) {
            request.current = null;
            if (active.current) setLoading(false);
          }
        }
      }, []);

      react.useEffect(() => {
        active.current = true;
        load(0);
        return () => {
          active.current = false;
          if (request.current) request.current.abort();
          request.current = null;
        };
      }, [load]);

      const groups = [];
      const index = {};
      for (const tx of rows) {
        const key = fmtDay(tx.created_at);
        if (!(key in index)) {
          index[key] = groups.length;
          groups.push({ key, at: tx.created_at, txs: [], expense: 0, income: 0 });
        }
        const g = groups[index[key]];
        g.txs.push(tx);
        if (tx.type === 'income') g.income += Number(tx.amount || 0);
        else g.expense += Number(tx.amount || 0);
      }

      const rowOf = (tx) => jsxs('div', { key: tx.id, className: 'tx', children: [
        jsxs('span', { className: 'tx-main', children: [
          jsx('b', { children: tx.merchant || T("消费") }),
          jsx('span', { children: (tx.account || T("自动记账")) + (tx.category ? ' · ' + tx.category : '') + ' · ' + new Date(tx.created_at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }) }),
        ] }),
        jsx('span', { className: 'amt ' + (tx.type === 'income' ? 'pos' : 'neg'), children: (tx.type === 'income' ? '+ ¥' : '- ¥') + Number(tx.amount || 0).toFixed(2) }),
      ] });

      return jsxs('div', { className: 'ctl-v2', children: [
        onBack ? jsx(Back, { title: T("全部账目"), onBack }) : null,
        jsxs('div', { className: 'card pad', children: [
          jsx('span', { className: 'eyebrow', children: T("全部流水") }),
          jsxs('div', { className: 'ledger-total', children: [
            jsx('b', { children: '¥ ' + Number(meta.expense).toFixed(2) }),
            jsx('span', { children: T("支出") }),
          ] }),
          jsx('div', { className: 'row-desc', style: { marginTop: '2px' }, children: T("收入 ¥{income} · 共 {total} 笔 · 按天倒序", { income: Number(meta.income).toFixed(2), total: meta.total }) }),
        ] }),
        (loading && rows.length === 0) ? jsx('p', { className: 'hint', children: T("正在读取全部账目…") }) : null,
        (err && rows.length === 0) ? jsxs('p', { className: 'hint', role: 'alert', children: [T("暂时无法读取账目，请重试。"), ' ', err] }) : null,
        (!loading && !err && rows.length === 0) ? jsx('p', { className: 'hint', children: T("这里还没有账目。") }) : null,
        groups.map((g) => jsxs(Fragment, { children: [
          jsx(PSec, { children: fmtDay(g.at), count: T("支出 ¥{expense} · 收入 ¥{income}", { expense: g.expense.toFixed(2), income: g.income.toFixed(2) }) }),
          jsx('div', { className: 'card', children: g.txs.map(rowOf) }),
        ] }, g.key)),
        err ? jsx('p', { className: 'hint', role: 'alert', children: T("读取失败：") + err }) : null,
        err || rows.length < meta.total
          ? jsx('div', { className: 'center', style: { marginTop: '14px' }, children: jsx('button', {
              type: 'button', className: 'btn', disabled: loading,
              onClick: () => load(rows.length),
              children: loading ? T("加载中…") : err ? T("重试读取") : T("加载更多（还有 ") + (meta.total - rows.length) + T(" 笔）"),
            }) })
          : null,
      ] });
    }

    // ---------------------------------------------------------------- 日志查看器
    // 引擎日志里九成是框架流水（工具注册广播、MCP 会话、模型列表轮询），真报错埋在里面。
    // 所以这一块的重点不是「显示更多」，是「先减量再加亮」：服务端滤掉流水，前端把连续
    // 重复的行折成一条。多行 JSON 的报错每行都长得一样，不折叠就是满屏一模一样的行。
    function LogPanel() {
      const [lines, setLines] = react.useState([]);
      const [meta, setMeta] = react.useState(null);
      const [err, setErr] = react.useState('');
      const [busy, setBusy] = react.useState(false);
      const [q, setQ] = react.useState('');
      const [level, setLevel] = react.useState('all');
      const [hideNoise, setHideNoise] = react.useState(true);
      const [count, setCount] = react.useState(300);
      const [follow, setFollow] = react.useState(true);

      const load = react.useCallback(() => {
        if (typeof fetch !== 'function') {
          setErr(T("这个环境没有 fetch"));
          return;
        }
        setBusy(true);
        const qs = '?n=' + count
          + '&noise=' + (hideNoise ? '1' : '0')
          + '&errors=' + (level === 'error' ? '1' : '0')
          + '&q=' + encodeURIComponent(q);
        fetch('/console-log/api/tail' + qs, { cache: 'no-store' })
          .then((r) => {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
          })
          .then((d) => {
            setMeta(d);
            setLines(Array.isArray(d.lines) ? d.lines : []);
            setErr('');
          })
          .catch((e) => setErr(String((e && e.message) || e)))
          .then(() => setBusy(false));
      }, [count, hideNoise, level, q]);

      react.useEffect(() => { load(); }, [load]);
      react.useEffect(() => {
        if (!follow) return undefined;
        const timer = setInterval(load, 4000);
        return () => clearInterval(timer);
      }, [follow, load]);

      // 连续重复的行合成一条并标次数。判重看「去掉数字后的前缀」——
      // 时间戳、会话 id 这些都不同，但那是同一条日志。
      const rows = [];
      for (let i = 0; i < lines.length; i += 1) {
        const cur = lines[i];
        const key = String(cur.t).replace(/\d+/g, '#').slice(0, 140);
        const last = rows[rows.length - 1];
        if (last && last.key === key) {
          last.count += 1;
          last.i = cur.i;
          continue;
        }
        rows.push({ key, i: cur.i, t: cur.t, l: cur.l, count: 1 });
      }
      const viewRows = level === 'warn' ? rows.filter((r) => r.l === 'warn' || r.l === 'error')
        : level === 'error' ? rows.filter((r) => r.l === 'error') : rows;

      const stat = meta
        ? T("共 {total} 行 · 命中 {matched} · 显示 {shown}", { total: meta.total, matched: meta.matched, shown: meta.shown })
          + (meta.hiddenNoise ? T(" · 折叠框架日志 {n} 行", { n: meta.hiddenNoise }) : '')
          + (meta.pollFailures ? T(" · 另有 {n} 条模型轮询失败", { n: meta.pollFailures }) : '')
        : '';

      const levelButton = (value, label) => jsx('button', {
        type: 'button', role: 'tab', 'aria-selected': level === value ? 'true' : 'false',
        onClick: () => setLevel(value), children: label,
      }, value);

      return jsxs('div', { className: 'log-panel', children: [
        jsxs('div', { className: 'log-tools', children: [
          jsx('span', { className: 'seg', role: 'tablist', 'aria-label': T("日志级别"), children: [
            levelButton('all', T("全部")), levelButton('warn', T("警告")), levelButton('error', T("错误")),
          ] }),
          jsx('button', {
            type: 'button', className: 'btn ghost sm', 'aria-pressed': follow ? 'true' : 'false',
            onClick: () => setFollow((v) => !v), children: T("跟随最新"),
          }),
        ] }),
        jsx('input', {
          className: 'input', value: q, placeholder: T("搜关键字，比如 AGENT-TURN-ERROR"),
          'aria-label': T("搜索日志"), onChange: (e) => setQ(e.target.value),
        }),
        jsxs('div', { className: 'about-actions', children: [
          jsx('button', { type: 'button', className: 'btn sm', 'aria-pressed': hideNoise ? 'true' : 'false', onClick: () => setHideNoise((v) => !v), children: T("滤框架日志") }),
          jsx('button', { type: 'button', className: 'btn sm', onClick: () => setCount((c) => (c >= 3000 ? 300 : c === 300 ? 1000 : 3000)), children: count + T(" 行") }),
          jsx('button', { type: 'button', className: 'btn sm', onClick: load, children: busy ? T("读取中…") : T("刷新") }),
        ] }),
        stat ? jsx('p', { className: 'hint', children: stat }) : null,
        err ? jsx('p', { className: 'hint', role: 'alert', children: T("内嵌查看不可用：") + err + T("（引擎重启后才会挂上这个接口；下面三个按钮始终可用）") }) : null,
        jsx('div', { className: 'log-view', children: viewRows.length === 0
          ? jsx('span', { className: 'log-line', children: busy ? T("读取中…") : T("没有匹配的日志") })
          : viewRows.map((r) => jsx('span', {
              className: 'log-line' + (r.l === 'error' ? ' lv-error' : r.l === 'warn' ? ' lv-warn' : ''),
              children: [
                jsx('span', { className: 't', children: '#' + r.i }),
                ' ',
                r.t,
                r.count > 1 ? ' ×' + r.count : '',
              ],
            }, r.key + ':' + r.i)) }),
      ] });
    }

    function notifWhen(ms) {
      const d = new Date(Number(ms));
      if (!isFinite(d.getTime())) return '';
      const p = (n) => (n < 10 ? '0' : '') + n;
      return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    }

    function ConsoleSection(ownerProps) {
      ensureCss();
      // 同一个组件被拆成多个一级分区用：靠 initialPage 决定进来落在哪一页。
      const [page, setPage] = react.useState((ownerProps && ownerProps.initialPage) || 'models');
      const [pending, setPending] = react.useState(null);
      const [flash, setFlash] = react.useState('');
      const [notifHistory, setNotifHistory] = react.useState(null);
      // 介绍 / 开源 / 自查共用一页，靠这个选内容。三份都是「读一遍就走」的长文本，
      // 各开一个 page 只会让下面的页分支继续膨胀，而它们共用的返回与骨架完全一样。
      const [docKind, setDocKind] = react.useState('intro');
      const openDoc = react.useCallback((kind) => { setDocKind(kind); setPage('doc'); }, []);
      // 放在渲染期而不是模块顶层：T 要等 apply(ctx) 里 bind 之后才是真翻译，
      // 模块顶层取到的还是恒等函数，英文界面下标题会漏中文。
      const DOC_TITLE = { intro: T("介绍"), license: T("开源说明"), help: T("问题自查") };
      const rawState = useConsoleState();
      const lifeData = useLifeState(rawState && rawState.life);
      const voiceHubHook = useVoiceHubState(rawState && rawState.voice);
      const voiceHub = voiceHubHook.voiceHub || {};
      const saveVoiceConfig = voiceHubHook.saveConfig;
      const testSpeak = voiceHubHook.testSpeak;
      const ragHook = useRagState();
      const lanHook = useLanMeshState();
      const [ragQuery, setRagQuery] = react.useState('');
      const [plugQuery, setPlugQuery] = react.useState('');
      const [plugTouched, setPlugTouched] = react.useState(false);
      const [clipTitle, setClipTitle] = react.useState('');
      const [clipText, setClipText] = react.useState('');
      const [lanInput, setLanInput] = react.useState('');
      const [testText, setTestText] = react.useState(T("你好！我是 DeepSeek 智能语音分身，随时为您服务。"));
      const [voiceTab, setVoiceTab] = react.useState('wake');
      const [isAuditioning, setIsAuditioning] = react.useState(false);
      const [fetchedVoices, setFetchedVoices] = react.useState([]);
      const state = rawState ? Object.assign({}, rawState, { life: lifeData }) : null;
      const flashTimer = react.useRef(null);

      const say = react.useCallback((text) => {
        setFlash(text || '');
        if (flashTimer.current) clearTimeout(flashTimer.current);
        if (text) flashTimer.current = setTimeout(() => setFlash(''), 4000);
      }, []);
      react.useEffect(() => () => { if (flashTimer.current) clearTimeout(flashTimer.current); }, []);

      /** 发一个动作；需要二次确认的走 ask()。 */
      const run = react.useCallback((id, arg, done) => {
        const res = executeAction(id, arg);
        if (res && res.ok === false && res.msg) say(res.msg);
        else if (done) say(done);
        return res;
      }, [say]);

      const ask = react.useCallback((title, text, id, arg, done) => {
        setPending({ title: title, text: text, run: () => run(id, arg, done) });
      }, [run]);

      const openNotifHistory = () => {
        const s = typeof window !== 'undefined' ? window.dshshell : null;
        if (!s || typeof s.ctlAct !== 'function') {
          setNotifHistory({ items: [], error: T("需要在本应用内使用"), openId: '' });
          return;
        }
        try {
          const raw = s.ctlAct('notification.history', '');
          const j = raw && typeof raw === 'object' ? raw : JSON.parse(String(raw));
          if (!j || j.ok === false) {
            setNotifHistory({ items: [], error: String((j && (j.error || j.msg)) || T("动作失败")), openId: '' });
            return;
          }
          const items = Array.isArray(j.items) ? j.items.slice(0, 100) : [];
          setNotifHistory({ items: items, error: '', openId: '' });
        } catch (e) {
          setNotifHistory({ items: [], error: T("读取通知历史失败：") + String(e && e.message ? e.message : e), openId: '' });
        }
      };

      react.useEffect(() => {
        if (page === 'notif') openNotifHistory();
      }, [page]);

      if (page === 'models') return jsx(ModelRoutingPage, { services: ownerProps.modelServices, onBack: null });

      if (page === 'ledger') return jsx(LedgerPage, { onBack: () => setPage('life') });

      if (!state) {
        return jsx('div', { className: 'ctl-v2', children: jsxs('div', { className: 'card pad', children: [
          jsx('div', { className: 'row-title', children: T("这一页只在安卓应用内可用") }),
          jsx('p', { className: 'hint', children: T("它通过手机壳的桥（dshshell）读取状态与执行动作；桌面浏览器里没有这条通道。") }),
          jsx('div', { className: 'about-actions', children: jsx('button', {
            type: 'button', className: 'btn sm', onClick: () => setPage('models'), children: T("进入模型分工"),
          }) }),
        ] }) });
      }

      const confirmBar = pending
        ? jsx(Confirm, {
            pending: pending,
            onOk: () => { const act = pending.run; setPending(null); act(); },
            onCancel: () => setPending(null),
          })
        : null;
      const flashBar = flash ? jsx(Flash, { text: flash, onDone: () => setFlash('') }) : null;

      // ---------------- 引擎页
      if (page === 'engine') {
        const en = state.engine || {};
        const running = !!en.running;
        const busy = !!en.busy;
        const status = running ? T("运行中") : (busy ? T("启动中…") : T("未运行"));
        const port = state.enginePort !== undefined && state.enginePort !== null ? String(state.enginePort) : '';
        const meta = [port ? T("端口") + ' ' + port : '', state.version ? 'v' + state.version : ''].filter(Boolean).join(' · ');
        return jsxs('div', { className: 'ctl-v2', children: [
          jsxs('div', { className: 'be-hero', children: [
            jsxs('div', { className: 'be-top', children: [
              jsx('span', { className: 'ico lg', children: jsx(PIc, { name: 'sliders', size: 22 }) }),
              jsxs('div', { className: 'row-copy', children: [
                jsx('span', { className: 'eyebrow', children: 'DEEPSEEK HARNESS · ENGINE' }),
                jsx('div', { className: 'be-state', children: status }),
                jsx('div', { className: 'row-desc', children: meta }),
              ] }),
            ] }),
            jsxs('div', { className: 'be-actions', children: [
              running
                ? jsx('button', {
                    type: 'button', className: 'btn primary', disabled: busy,
                    onClick: () => ask(T("重启引擎"), T("当前会话会被中断一会儿，界面会自己连回来。"), 'engine.restart', '', T("正在重启引擎…")),
                    children: T("重启引擎"),
                  })
                : jsx('button', {
                    type: 'button', className: 'btn primary', disabled: busy,
                    onClick: () => run('engine.start', ''),
                    children: busy ? T("启动中…") : T("启动引擎"),
                  }),
              jsx('button', {
                type: 'button', className: 'btn',
                onClick: () => run('settings.open', ''),
                children: T("安卓壳设置"),
              }),
            ] }),
          ] }),
          jsx('p', { className: 'hint', style: { marginTop: '12px' }, children: T("引擎状态每 2 秒自动刷新。端口、重新检测和内核版本在「安卓壳设置」里。") }),
          confirmBar,
          flashBar,
        ] });
      }

      // ---------------- 权限页
      if (page === 'perm') {
        const perm = state.perm;
        const rows = (perm && perm.rows) || [];
        const pending = rows.filter((r) => !r.ok && !r.disabled);
        const ready = rows.filter((r) => r.ok);
        const blocked = rows.filter((r) => r.disabled);
        const total = rows.length;
        const pct = total ? Math.round(ready.length * 100 / total) : 0;
        const iconFor = (r) => {
          const t = String((r && r.id) || '') + ' ' + String((r && r.title) || '');
          if (/file|文件|storage/i.test(t)) return 'folder';
          if (/notif|通知/i.test(t)) return 'info';
          if (/overlay|悬浮/i.test(t)) return 'box';
          if (/battery|电池/i.test(t)) return 'cal';
          if (/root/i.test(t)) return 'terminal';
          if (/shizuku|shizuku/i.test(t)) return 'shield';
          if (/a11y|access|无障碍/i.test(t)) return 'eye';
          if (/install|安装/i.test(t)) return 'upload';
          return 'shield';
        };
        const permRow = (r) => jsx(PRow, {
          icon: iconFor(r),
          title: r.title,
          desc: r.desc,
          right: jsxs(Fragment, { children: [
            jsx('span', { className: 'state' + (r.ok ? ' ok' : (r.disabled ? '' : ' warn')), children: r.state }),
            jsx('button', {
              type: 'button', className: 'btn' + (r.ok ? ' ghost sm' : ' sm'), disabled: !!r.disabled,
              onClick: () => run('perm.action', r.id),
              children: r.ok ? T("管理") : T("去授权"),
            }),
          ] }),
        }, r.id);
        return jsxs('div', { className: 'ctl-v2', children: [
          jsxs('div', { className: 'perm-hero', children: [
            jsxs('div', { className: 'perm-top', children: [
              jsxs('div', { className: 'perm-count', children: [jsx('b', { children: String(ready.length) }), jsx('span', { children: '/ ' + total })] }),
              jsxs('div', { children: [
                jsx('div', { className: 'perm-label', children: total && ready.length === total ? T("权限已就绪") : T("权限待处理") }),
                jsx('div', { className: 'perm-sub', children: T("待处理 ") + pending.length + T(" 项 · 本机不支持 ") + blocked.length + T(" 项") }),
              ] }),
            ] }),
            jsx('div', { className: 'meter', 'aria-hidden': 'true', children: jsx('i', { style: { width: pct + '%' } }) }),
            jsxs('div', { className: 'perm-legend', children: [
              jsxs('span', { children: [jsx('i', { className: 'dot ok' }), T("已就绪")] }),
              jsxs('span', { children: [jsx('i', { className: 'dot warn' }), T("待授权")] }),
              jsxs('span', { children: [jsx('i', { className: 'dot off' }), T("不可用")] }),
            ] }),
          ] }),
          !perm || !Array.isArray(perm.rows)
            ? jsxs('div', { className: 'card pad', children: [
              jsx('div', { className: 'row-title', children: T("壳侧尚未提供权限数据") }),
              jsx('p', { className: 'hint', children: T("这一页需要壳侧返回 state.perm；当前壳还没有这份数据。") }),
            ] })
            : null,
          pending.length ? jsxs(Fragment, { children: [
            jsxs(PSec, { children: T("待处理"), count: pending.length }),
            jsx('div', { className: 'card', children: pending.map(permRow) }),
          ] }) : null,
          ready.length ? jsxs(Fragment, { children: [
            jsxs(PSec, { children: T("已就绪"), count: ready.length }),
            jsx('div', { className: 'card', children: ready.map(permRow) }),
          ] }) : null,
          blocked.length ? jsxs(Fragment, { children: [
            jsxs(PSec, { children: T("本机不支持"), count: blocked.length }),
            jsx('div', { className: 'card', children: blocked.map(permRow) }),
          ] }) : null,
          state.workspace ? jsxs(Fragment, { children: [
            jsx(PSec, { children: T("AI 工作区") }),
            jsx('div', { className: 'card', children: jsx(PRow, {
              icon: 'folder',
              title: T("AI 工作区（可选）"),
              desc: state.workspace.unset ? T("未设置（AI 文件操作在内部目录）") : state.workspace.path,
              right: jsx('button', {
                type: 'button', className: 'btn sm',
                onClick: () => run('workspace.change', ''),
                children: state.workspace.unset ? T("选择") : T("更改"),
              }),
            }) }),
          ] }) : null,
          jsx('p', { className: 'hint', children: T("root / Shizuku 二选一即可（root 优先）。root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；设备没 root 时这一项显示「本机无 root」。") }),
          confirmBar,
          flashBar,
        ] });
      }

      // ---------------- 插件页
      if (page === 'plug') {
        const plug = state.plugins;
        const rows = (plug && plug.rows) || [];
        const onCount = rows.filter((r) => r.on).length;
        const query = plugQuery.trim().toLowerCase();
        const shown = query ? rows.filter((r) => (String(r.title || '') + ' ' + String(r.desc || '') + ' ' + String(r.id || '')).toLowerCase().indexOf(query) >= 0) : rows;
        return jsxs('div', { className: 'ctl-v2', children: [
          jsxs('div', { className: 'plug-head', children: [
            jsxs('div', { className: 'plug-sum', children: [jsx('b', { children: String(onCount) }), jsx('span', { children: ' / ' + rows.length + ' ' + T("已启用") })] }),
            jsxs('span', { className: 'plug-search', children: [
              jsx(PIc, { name: 'search', size: 15 }),
              jsx('input', { className: 'input', type: 'search', value: plugQuery, onChange: (e) => setPlugQuery(e.target.value), placeholder: T("搜索插件"), 'aria-label': T("搜索插件") }),
            ] }),
          ] }),
          jsx('p', { className: 'lede', style: { marginTop: '12px' }, children: T("关掉的插件不加载：工具不进 AI 的工具表，也少占上下文。") }),
          !plug || !Array.isArray(plug.rows)
            ? jsxs('div', { className: 'card pad', children: [
              jsx('div', { className: 'row-title', children: T("壳侧尚未提供插件数据") }),
              jsx('p', { className: 'hint', children: T("这一页需要壳侧返回 state.plugins；当前壳还没有这份数据。") }),
            ] })
            : jsxs('div', { className: 'card', children: shown.map((r) => jsx(PRow, {
              title: r.title,
              desc: r.desc,
              right: jsx('input', {
                type: 'checkbox', className: 'switch', checked: !!r.on, 'aria-label': r.title,
                onChange: (e) => {
                  const res = run('plugin.toggle', r.id + ':' + (e.target.checked ? '1' : '0'));
                  if (res && res.ok !== false) setPlugTouched(true);
                },
              }),
            }, r.id)) }),
          !rows.length && plug && Array.isArray(plug.rows) ? jsx('p', { className: 'hint', children: T("没有插件。") }) : null,
          plugTouched ? jsxs('div', { className: 'plug-pending', children: [
            jsx('span', { children: T("有改动，重启引擎后生效") }),
            jsx('button', {
              type: 'button', className: 'btn primary sm',
              onClick: () => ask(T("重启引擎"), T("插件的加载与关闭要重启引擎才生效。"), 'engine.restart', '', T("正在重启引擎…")),
              children: T("重启引擎"),
            }),
          ] }) : null,
          jsx('p', { className: 'hint', children: T("这里列的是 profile 用户层可切换的插件；随包根层的工具插件由安装包托管，不在这一页。android-console（设置页宿主）也被排除，免得把自己关掉。") }),
          jsx('p', { className: 'hint', children: T("改动在重启引擎后生效。关掉不加载，打开则等下次启动时加载。") }),
          confirmBar,
          flashBar,
        ] });
      }

      // ---------------- 自建环境页
      // 这页的读者是「刚装完 App 的人」，不是准备自己敲命令的人：工具链是给 AI 用的，
      // 所以先回答「装完能让我干什么」，再回答「装的是什么」「装坏了/用起来有什么磕碰」。
      if (page === 'buildenv') {
        const be = state.buildEnv;
        if (!be || typeof be !== 'object') {
          return jsx('div', { className: 'ctl-v2', children: jsxs('div', { className: 'card pad', children: [
            jsx('div', { className: 'row-title', children: T("壳侧尚未提供自建环境状态") }),
            jsx('p', { className: 'hint', children: T("这一页需要壳侧返回 state.buildEnv；当前壳还没有这份数据。") }),
          ] }) });
        }
        const beSources = be.sources || [];
        const beInstalled = !!be.installed;
        const beInstalling = !!be.installing;
        return jsxs('div', { className: 'ctl-v2', children: [
          jsxs('div', { className: 'be-hero', children: [
            jsxs('div', { className: 'be-top', children: [
              jsx('span', { className: 'ico lg', children: jsx(PIc, { name: 'tool', size: 22 }) }),
              jsxs('span', { className: 'row-copy', children: [
                jsx('span', { className: 'eyebrow', children: T("手机出包工具链") }),
                jsx('span', { className: 'be-state', children: be.summary || (beInstalling ? T("安装中…") : (beInstalled ? T("已就绪") : T("未安装"))) }),
              ] }),
              jsx('span', { className: 'pill be-pill' + (beInstalled ? ' ok' : ''), children: beInstalling ? T("安装中") : (beInstalled ? T("可出包") : T("未安装")) }),
            ] }),
            jsx('p', { className: 'row-desc', style: { margin: 0 }, children: T("这套工具是给我用的，你不用自己敲命令。装上之后，你在对话里说一句「出个包」或者「重新打一版」，我就自己编译、打包、签名、装机 —— 全程在这台手机上，不碰电脑。") }),
            jsxs('div', { className: 'be-metrics', children: [
              jsxs('div', { children: [jsx('span', { children: T("下载") }), jsx('b', { children: '193 MB' })] }),
              jsxs('div', { children: [jsx('span', { children: T("解压") }), jsx('b', { children: '340 MB' })] }),
              jsxs('div', { children: [jsx('span', { children: T("占用") }), jsx('b', { children: '~1.7 GB' })] }),
            ] }),
            jsxs('div', { className: 'be-actions', children: beInstalling
              ? jsx('button', { type: 'button', className: 'btn', onClick: () => run('buildenv.cancel', ''), children: T("取消安装") })
              : jsxs(Fragment, { children: [
                  ...beSources.map((src, i) => jsx('button', {
                    type: 'button', className: i === 0 ? 'btn primary' : 'btn',
                    onClick: () => ask(beInstalled ? T("重新安装自建环境") : T("下载并安装自建环境"), String(src.label) + '：' + (beInstalled ? T("重新安装 / 修复自建环境？") : T("开始下载并安装自建环境？")) + T("（约 193MB，保持前台与网络）"), 'buildenv.install', String(i), T("已开始下载安装…")),
                    children: beInstalled ? T("用 ") + src.label + T(" 重新安装 / 修复") : T("从 ") + src.label + T(" 下载安装"),
                  }, 'src' + i)),
                  jsx('button', {
                    type: 'button', className: beSources.length ? 'btn' : 'btn primary', disabled: !!be.resolving,
                    onClick: () => run('buildenv.resolve', ''),
                    children: be.resolving ? T("正在查询…") : (beSources.length ? T("重新查询两个仓库") : T("查询两个仓库")),
                  }),
                ] }) }),
            be.stage && beInstalling ? jsx('p', { className: 'hint', children: be.stage + T(" · 正在安装，请保持网络与前台。") }) : null,
            be.err ? jsx('p', { className: 'hint', role: 'alert', children: be.err }) : null,
            be.statusText ? jsx('p', { className: 'hint', children: be.statusText }) : null,
          ] }),
          jsx(PSec, { children: T("装上的是什么") }),
          jsx('div', { className: 'card pad', children: [
            jsxs('div', { className: 'spec', style: { paddingTop: 0 }, children: [
              jsx('span', { className: 'spec-k', children: T("运行时") }),
              jsxs('span', { className: 'spec-main', children: [
                jsx('b', { children: 'Alpine + OpenJDK 17' }),
                jsx('p', { children: T("Alpine 里带 OpenJDK 17 负责编译；工具链是 android.jar 和 d8 负责打包、apksigner 负责签名。都是出包那几步要用的东西。") }),
              ] }),
            ] }),
            jsxs('div', { className: 'spec', children: [
              jsx('span', { className: 'spec-k', children: T("体积") }),
              jsxs('span', { className: 'spec-main', children: [
                jsx('b', { children: T("下载 193MB，解压 340MB") }),
                jsx('p', { children: T("三个分卷，整包 201,977,543 字节；解压出来 1999 个条目、339MB。不装也能用 App，只是不能在这台手机上出包。") }),
              ] }),
            ] }),
            jsxs('div', { className: 'spec', style: { paddingBottom: 0 }, children: [
              jsx('span', { className: 'spec-k', children: T("加装") }),
              jsxs('span', { className: 'spec-main', children: [
                jsx('b', { children: T("这台机器上现在约 1.7GB") }),
                jsx('p', { children: T("比解压出来的多出约 1.4GB，都是解压之后才用 apk add 补装的：chromium 240MB、tesseract 语言包 65MB、中日韩字体 92MB、gcc 和 python 各几十兆。出包本身只要 JDK 和那套工具链，补装的是别的活要用的。") }),
              ] }),
            ] }),
          ] }),
          jsx(PSec, { children: T("出包时会碰到的三件事") }),
          jsx('div', { className: 'card', children: [
            jsx('details', { className: 'details-card', children: [
              jsx('summary', { children: T("装机那一下，这个对话会断") }),
              jsx('div', { className: 'dbody', children: jsx('p', { children: T("覆盖安装会杀掉正在运行的 App，引擎跟着重启。所以在对话里让我出包时，最后一步我会先跟你说一声，不会闷头装。") }) }),
            ] }),
            jsx('details', { className: 'details-card', children: [
              jsx('summary', { children: T("自己用的包和发给别人的包不是同一把钥匙") }),
              jsx('div', { className: 'dbody', children: jsx('p', { children: T("你今天装的这份用装机钥匙，自建出来的包签同一把就能原地覆盖；发给别人的发行包必须用发行钥匙，签错了他只能卸载重装，数据全没。") }) }),
            ] }),
            jsx('details', { className: 'details-card', children: [
              jsx('summary', { children: T("版本号得显式写") }),
              jsx('div', { className: 'dbody', children: jsx('p', { children: T("不写就沿用骨架的旧版本号，比已装的那份低时系统会直接拒装，看起来像包坏了。") }) }),
            ] }),
          ] }),
          jsx('details', { className: 'details-card', style: { marginTop: '8px' }, children: [
            jsx('summary', { children: T("自己出一次包") }),
            jsxs('div', { className: 'dbody', children: [
              jsx('p', { children: T("一条命令就够") + '：' + T("在源码目录里跑这行：编译 App 侧 Java、套 overlay、打包、写版本、签名、自检，全是它。两个环境变量自己填，版本号编码要比手机上已装的大。") }),
              jsx('pre', { className: 'cmd', children: BUILD_ONE_LINER }),
              jsx('p', { children: T("拆开跑也行") + '：' + T("想看清每一步就拆成下面几行。注意这里没带启动页那两个 asset：改过启动页的话，还是用上面那条命令。") }),
              jsx('pre', { className: 'cmd', children: BUILD_STEPS }),
              jsx('button', {
                type: 'button', className: 'btn sm',
                onClick: () => { copyText(BUILD_ONE_LINER + '\n\n' + BUILD_STEPS).then((ok) => say(ok ? T("出包命令已复制") : T("复制没成功，手动选中上面那几行吧"))); },
                children: T("复制出包命令"),
              }),
            ] }),
          ] }),
          jsx('p', { className: 'hint', children: T("解压必须落在内部存储：Alpine 里有九百多个符号链接，/sdcard 是 FUSE，存不了符号链接，放上去全变坏链接。下载好的分卷放在手机存储的 DeepSeekHarness/buildenv，卸载 App 也不会丢；解压出来的在 App 私有目录，卸载才清 —— 所以重装之后不用重新下载，重新解压一次就行。") }),
          confirmBar,
          flashBar,
        ] });
      }

      // ---------------- 语音设置与 TTS 调音台页
      if (page === 'voice') {
        const vo = state.voice || {};
        const vCfg = voiceHub.config || {};
        const presets = voiceHub.presets || [];
        const isHotword = typeof vo.hotwordEnabled === 'boolean' ? vo.hotwordEnabled : vCfg.hotword_enabled === '1';
        const currentWords = vCfg.wake_words || vo.wakeWords || "小鲸鱼,DeepSeek";
        const wakeWords = String(currentWords).split(/[,，]/).map((w) => w.trim()).filter(Boolean);
        const currentVoice = vCfg.tts_voice || 'stella';
        const currentSpeed = vCfg.tts_speed || '1.0';
        const currentEngine = vCfg.tts_engine || 'deepseek';
        const voiceTabs = [['wake', T("唤醒")], ['tts', T("朗读")], ['listen', T("试听")]];
        const fetchVoices = async () => {
          const r = await fetch('/voice-hub/api/voices').then((x) => x.json()).catch(() => ({ ok: false }));
          if (r && r.ok && Array.isArray(r.voices)) {
            setFetchedVoices(r.voices);
            say(T("拉到 ") + r.voices.length + T(" 个音色"));
          } else {
            setFetchedVoices([]);
            say((r && r.error) || T("没拉到音色，手填就行"));
          }
        };
        return jsxs('div', { className: 'ctl-v2', children: [
          jsx('div', { className: 'seg v-tabs', role: 'tablist', 'aria-label': T("语音交互"), children: voiceTabs.map((tab) => jsx('button', {
            key: tab[0], type: 'button', role: 'tab', 'aria-selected': voiceTab === tab[0] ? 'true' : 'false',
            onClick: () => setVoiceTab(tab[0]), children: tab[1],
          })) }),
          jsx('div', { className: 'vpanel', hidden: voiceTab !== 'wake', children: jsxs(Fragment, { children: [
            jsx('div', { className: 'card', children: jsx(PRow, {
              icon: 'mic', title: T("语音热词唤醒"),
              desc: isHotword ? T("待命监听中 · 喊出唤醒词自动开麦") : T("已关闭（更省电，仍可通过长按悬浮球或耳机按键随时唤醒）"),
              right: jsx('input', {
                type: 'checkbox', className: 'switch', checked: !!isHotword, 'aria-label': T("语音热词唤醒"),
                onChange: (e) => { saveVoiceConfig({ hotword_enabled: e.target.checked ? '1' : '0' }); run('voice.hotword.toggle', e.target.checked ? '1' : '0'); },
              }),
            }) }),
            jsx(VoiceChatSettingsCard, {}),
            jsxs(PSec, { children: T("唤醒词"), right: jsx('button', {
              type: 'button', className: 'linkbtn',
              onClick: () => {
                const input = window.prompt(T("请输入自定义唤醒词（支持多个，逗号隔开）："), currentWords);
                if (input !== null && input.trim() !== '') {
                  saveVoiceConfig({ wake_words: input.trim() });
                  run('voice.wakewords.set', input.trim());
                }
              },
              children: T("修改"),
            }) }),
            jsxs('div', { className: 'card pad', children: [
              jsx('div', { className: 'wakewords', children: wakeWords.map((w) => jsx('span', { className: 'wakeword', children: w }, w)) }),
              jsx('p', { className: 'hint', style: { marginTop: '8px' }, children: T("支持多个唤醒词，逗号隔开；同音字与拼音也会容错。") }),
            ] }),
            jsx(PSec, { children: T("唤醒后的交互") }),
            jsxs('div', { className: 'card pad', children: [
              jsx('div', { className: 'seg', children: [
                jsx('button', { type: 'button', 'aria-selected': (vCfg.wake_mode || 'single_breath') === 'single_breath' ? 'true' : 'false', onClick: () => saveVoiceConfig({ wake_mode: 'single_breath' }), children: T("一句话直达") }),
                jsx('button', { type: 'button', 'aria-selected': vCfg.wake_mode === 'two_step' ? 'true' : 'false', onClick: () => saveVoiceConfig({ wake_mode: 'two_step' }), children: T("双步等待") }),
              ] }),
              jsx('p', { className: 'row-desc', style: { marginTop: '10px' }, children: vCfg.wake_mode === 'two_step' ? T("喊唤醒词后会有提示，等你把指令说完。") : T("一口气说「小鲸鱼，帮我查天气」，连贯执行。") }),
            ] }),
          ] }) }),
          jsx('div', { className: 'vpanel', hidden: voiceTab !== 'tts', children: jsxs(Fragment, { children: [
            jsxs('div', { className: 'card', children: [
              jsx(PRow, {
                title: T("自动朗读"), desc: T("回复结束后自动播报"),
                right: jsx('input', {
                  type: 'checkbox', className: 'switch', checked: vCfg.auto_read === '1', 'aria-label': T("自动朗读"),
                  onChange: (e) => saveVoiceConfig({ auto_read: e.target.checked ? '1' : '0' }),
                }),
              }),
              jsx(PRow, {
                title: T("TTS 播报引擎"), desc: T("官方接口或你自己的模型，两条都真能出声"),
                right: jsx('span', { className: 'seg', style: { minWidth: '140px' }, children: [
                  jsx('button', { type: 'button', 'aria-selected': currentEngine === 'deepseek' ? 'true' : 'false', onClick: () => saveVoiceConfig({ tts_engine: 'deepseek' }), children: T("官方") }),
                  jsx('button', { type: 'button', 'aria-selected': currentEngine === 'custom' ? 'true' : 'false', onClick: () => saveVoiceConfig({ tts_engine: 'custom' }), children: T("自定义") }),
                ] }),
              }),
            ] }),
            currentEngine === 'deepseek' ? jsxs(Fragment, { children: [
              jsx(PSec, { children: T("官方音色") }),
              presets.filter((p) => p.engine === 'deepseek').length
                ? jsx('div', { className: 'voice-cards', children: presets.filter((p) => p.engine === 'deepseek').map((p) => {
                    const active = currentVoice === p.id;
                    return jsxs('button', {
                      type: 'button', className: 'voice-card', 'aria-pressed': active ? 'true' : 'false',
                      onClick: () => { saveVoiceConfig({ tts_voice: p.id, tts_engine: p.engine }); say(T("已切换音色：") + p.name); },
                      children: [jsx('span', { className: 'v-name', children: p.name }), jsx('span', { className: 'v-tag', children: p.tags })],
                    }, p.id);
                  }) })
                : jsx('p', { className: 'hint', children: T("正在读取音色…") }),
            ] }) : null,
            jsxs('div', { className: 'card pad', style: { marginTop: '10px' }, children: [
              jsxs('div', { className: 'slider-head', children: [jsx('span', { children: T("播报语速") }), jsx('output', { children: String(Number(currentSpeed) || 1) + '×' })] }),
              jsx('input', {
                type: 'range', min: '0.6', max: '1.6', step: '0.05', 'aria-label': T("播报语速"),
                value: Number(currentSpeed) || 1,
                onChange: (e) => saveVoiceConfig({ tts_speed: e.target.value }),
              }),
            ] }),
            currentEngine === 'custom' ? jsxs('div', { className: 'card pad', style: { marginTop: '10px' }, children: [
              jsx('span', { className: 'eyebrow', children: T("自定义 TTS 接口") }),
              jsxs('label', { className: 'field', children: [
                jsx('span', { children: T("API 地址") }),
                jsx('input', { className: 'input', placeholder: T("API 地址，如 https://api.openai.com/v1/audio/speech"), value: vCfg.custom_api_url || '', onChange: (e) => saveVoiceConfig({ custom_api_url: e.target.value }) }),
              ] }),
              jsxs('label', { className: 'field', children: [
                jsx('span', { children: T("API Key") }),
                jsx('input', { className: 'input', type: 'password', placeholder: T("API Key (sk-...)，留空默认使用系统环境变量"), value: vCfg.custom_api_key || '', onChange: (e) => saveVoiceConfig({ custom_api_key: e.target.value }) }),
              ] }),
              jsxs('label', { className: 'field', children: [
                jsx('span', { children: T("模型名称") }),
                jsx('input', { className: 'input', placeholder: T("模型名称，如 tts-1 / cosyvoice-v1 / doubao-tts"), value: vCfg.custom_model_name || 'tts-1', onChange: (e) => saveVoiceConfig({ custom_model_name: e.target.value }) }),
              ] }),
              jsxs('label', { className: 'field', children: [
                jsx('span', { children: T("音色名（可选）") }),
                jsx('input', { className: 'input', placeholder: T("音色名（可选，照你的模型文档填，如 alloy / zh_female_1）"), value: vCfg.custom_voice || '', onChange: (e) => saveVoiceConfig({ custom_voice: e.target.value }) }),
              ] }),
              jsxs('div', { className: 'about-actions', style: { justifyContent: 'space-between', alignItems: 'center' }, children: [
                jsx('span', { className: 'hint', style: { margin: 0 }, children: T("没拉到音色也可以手填。") }),
                jsx('button', { type: 'button', className: 'btn sm', onClick: fetchVoices, children: T("拉取音色") }),
              ] }),
              fetchedVoices.length ? jsx('div', { className: 'voice-cards', style: { marginTop: '10px', flexWrap: 'wrap' }, children: fetchedVoices.map((v) => {
                const active = (vCfg.custom_voice || '') === v.id;
                return jsxs('button', {
                  type: 'button', className: 'voice-card', 'aria-pressed': active ? 'true' : 'false',
                  onClick: () => { saveVoiceConfig({ custom_voice: v.id }); say(T("已选音色：") + v.name); },
                  children: [jsx('span', { className: 'v-name', children: v.name }), jsx('span', { className: 'v-tag', children: v.id })],
                }, v.id);
              }) }) : null,
            ] }) : null,
          ] }) }),
          jsx('div', { className: 'vpanel', hidden: voiceTab !== 'listen', children: jsxs(Fragment, { children: [
            jsxs('div', { className: 'card pad', children: [
              jsx('span', { className: 'eyebrow', children: T("试听文案") }),
              jsx('textarea', {
                className: 'input', rows: 4, style: { marginTop: '6px' },
                value: testText, placeholder: T("输入试听文案..."),
                onChange: (e) => setTestText(e.target.value),
              }),
              jsx('div', { className: 'v-actions', children: jsx('button', {
                type: 'button', className: 'btn primary', disabled: isAuditioning,
                onClick: async () => {
                  setIsAuditioning(true);
                  say(T("正在生成并播报语音…"));
                  await testSpeak(testText || T("你好！我是 DeepSeek 智能语音分身，随时为您服务。"), { voice: currentVoice, engine: currentEngine, speed: currentSpeed });
                  setTimeout(() => setIsAuditioning(false), 2500);
                },
                children: isAuditioning ? T("正在播报…") : T("试听"),
              }) }),
            ] }),
            jsx('div', { className: 'card', children: [
              jsx(PRow, { icon: 'volume', title: T("提示音"), right: jsx('button', { type: 'button', className: 'btn ghost sm', onClick: () => run('voice.test.tone', '', T("已播放提示音")), children: T("播放") }) }),
              jsx(PRow, { icon: 'mic', title: T("实时开麦"), right: jsx('button', { type: 'button', className: 'btn ghost sm', onClick: () => run('voice.test.listen', '', T("已开麦收音")), children: T("开麦") }) }),
            ] }),
            jsx('p', { className: 'hint', children: T("按蓝牙耳机播放/暂停键，或长按桌宠小鲸鱼悬浮球，也可一键唤醒语音对讲。") }),
            jsx('p', { className: 'hint', children: T("热词/连续唤醒、提示音/开麦、云端 TTS 音频播放均由壳侧接管；热词待命依赖系统语音识别。") }),
          ] }) }),
          confirmBar,
          flashBar,
        ] });
      }

      // ---------------- 生活助理页
      if (page === 'life') {
        const lf = state.life || {};
        const pkgs = lf.packages || [];
        const codes = lf.codes || [];
        const txs = lf.transactions || [];
        const schedules = state.schedules || {};
        const tasks = schedules.items || (lf.tasks || []).map((t) => Object.assign({ source: 'life' }, t));
        const history = schedules.history || [];
        const isRunning = !!lf.daemonRunning;
        const balances = lf.balances || [];
        const balanceTotal = balances.reduce((sum, b) => sum + Number(b.amount || 0), 0);
        const noPackageText = T("暂无待取包裹。");
        return jsxs('div', { className: 'ctl-v2', children: [
          jsxs('div', { className: 'card pad daemon', children: [
            jsxs('div', { className: 'daemon-top', children: [
              jsx('span', { className: 'daemon-dot', style: isRunning ? undefined : { background: 'var(--muted)', boxShadow: 'none' } }),
              jsx('span', { className: 'daemon-title', children: isRunning ? T("生活助理守护进程：运行中") : T("生活助理守护进程：未运行") }),
              jsx('span', { className: 'daemon-actions', children: isRunning ? [
                jsx('button', { key: 'res', type: 'button', className: 'btn ghost sm', onClick: () => run('life.daemon.restart', '', T("正在重启守护进程…")), children: T("重启") }),
                jsx('button', { key: 'stp', type: 'button', className: 'btn ghost sm', onClick: () => run('life.daemon.stop', '', T("已停止守护进程")), children: T("停止") }),
              ] : [
                jsx('button', { key: 'sta', type: 'button', className: 'btn primary sm', onClick: () => run('life.daemon.start', '', T("正在启动守护进程…")), children: T("启动守护") }),
              ] }),
            ] }),
            jsx('p', { className: 'row-desc', style: { margin: 0 }, children: isRunning ? T("正在实时监听系统通知流，自动提取验证码、记账与包裹") : T("启动后可在后台自动感知通知并写入剪贴板与记账数据库") }),
          ] }),
          jsxs('div', { className: 'scene-grid', children: [
            jsxs('button', {
              type: 'button', className: 'scene',
              onClick: async () => {
                const res = await run('life.scene.morning', '', T("正在生成晨间生活早报…"));
                if (res && res.result && res.result.content) say(T("早报已生成并推送系统通知"));
              },
              children: [
                jsx(PIc, { name: 'sun', size: 17 }),
                jsxs('span', { children: [jsx('b', { children: T("晨间早报") }), jsx('span', { children: T("包裹与今日预算") })] }),
              ],
            }),
            jsxs('button', {
              type: 'button', className: 'scene',
              onClick: async () => {
                const res = await run('life.scene.night', '', T("正在生成晚间收支复盘…"));
                if (res && res.result && res.result.content) say(T("复盘已生成并推送系统通知"));
              },
              children: [
                jsx(PIc, { name: 'moon', size: 17 }),
                jsxs('span', { children: [jsx('b', { children: T("晚间复盘") }), jsx('span', { children: T("今日支出与未取提醒") })] }),
              ],
            }),
          ] }),
          jsx('p', { className: 'hint', children: (lf.morningBrief && lf.morningBrief.summary) || T("早晨汇总包裹与记账预算，夜间复盘今日开销流水与未取提醒") }),
          jsx(PSec, { children: T("待取包裹"), right: jsx('button', { type: 'button', className: 'linkbtn', onClick: () => run('life.scan', '', T("正在扫描历史通知…")), children: T("扫描通知") }) }),
          pkgs.length === 0
            ? jsx('p', { className: 'hint', children: noPackageText })
            : jsx('div', { className: 'card', children: pkgs.map((p) => jsxs('div', { className: 'parcel', children: [
                jsxs('span', { className: 'parcel-main', children: [
                  jsx('b', { children: p.pickup_code }),
                  jsx('span', { children: (p.carrier || T("快递")) + ' · ' + (p.station || T("快递驿站/柜")) + ' · ' + (p.created_at ? new Date(p.created_at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }) : '') }),
                ] }),
                jsx('button', { type: 'button', className: 'btn sm', onClick: () => run('life.pkg.pick', String(p.id), T("已标记取件完成")), children: T("已取") }),
              ] }, p.id)) }),
          jsx(PSec, { children: T("今日记账"), right: jsx('button', { type: 'button', className: 'linkbtn', onClick: () => setPage('ledger'), children: T("全部账目（共 ") + (lf.txTotal || 0) + T(" 笔）›") }) }),
          jsxs('div', { className: 'card pad', children: [
            jsxs('div', { className: 'money-grid', children: [
              jsxs('div', { children: [jsx('span', { children: T("支出") }), jsx('b', { children: '¥ ' + Number(lf.todayExpense || 0).toFixed(2) })] }),
              jsxs('div', { children: [jsx('span', { children: T("收入") }), jsx('b', { className: 'pos', children: '¥ ' + Number(lf.todayIncome || 0).toFixed(2) })] }),
              jsxs('div', { children: [jsx('span', { children: T("余额") }), jsx('b', { children: balances.length ? '¥ ' + balanceTotal.toFixed(2) : '—' })] }),
            ] }),
            (balances.length ? jsx('div', { className: 'row-desc', style: { margin: '8px 0 4px' }, children: T("账户余额：") + balances.map((b) => (b.account || T("账户")) + ' ¥' + Number(b.amount || 0).toFixed(2)).join('｜') + (balances[0] && balances[0].at ? '（' + new Date(balances[0].at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) + '）' : '') }) : null),
            (typeof lf.monthIncome === 'number' && typeof lf.monthExpense === 'number') ? jsxs('div', { className: 'row-desc', style: { margin: '0 0 6px' }, children: [
              jsx('span', { children: (lf.monthIncome - lf.monthExpense) > 0 ? T("本月净收入 ") : T("本月净支出 ") }),
              jsx('span', { className: (lf.monthIncome - lf.monthExpense) >= 0 ? 'pos' : 'neg', children: '¥' + Math.abs(lf.monthIncome - lf.monthExpense).toFixed(2) }),
              jsx('span', { children: T(" · 支出 ¥") + lf.monthExpense.toFixed(2) + T(" / 收入 ¥") + lf.monthIncome.toFixed(2) + (lf.monthTxCount ? '（' + lf.monthTxCount + T(" 笔）") : '') }),
            ] }) : null,
            txs.length === 0
              ? jsx('p', { className: 'hint', children: T("今日暂无新记账记录。收到微信/支付宝/银行支付通知时将自动记账。") })
              : txs.map((tx) => jsxs('div', { key: tx.id, className: 'tx', children: [
                  jsxs('span', { className: 'tx-main', children: [
                    jsx('b', { children: tx.merchant || T("消费") }),
                    jsx('span', { children: (tx.account || T("自动记账")) + (tx.category ? ' · ' + tx.category : '') + ' · ' + (tx.created_at ? new Date(tx.created_at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }) : '') }),
                  ] }),
                  jsx('span', { className: 'amt ' + (tx.type === 'income' ? 'pos' : 'neg'), children: (tx.type === 'income' ? '+ ¥' : '- ¥') + Number(tx.amount || 0).toFixed(2) }),
                ] })),
            (lf.txToday > txs.length) ? jsx('p', { className: 'hint', style: { marginTop: '8px' }, children: T("今日还有 ") + (lf.txToday - txs.length) + T(" 笔未显示（进「全部账目」看）") }) : null,
          ] }),
          jsxs(PSec, { children: T("最近验证码"), right: jsx('span', { className: 'count', children: T("收到自动复制进剪贴板") }) }),
          codes.length === 0
            ? jsx('p', { className: 'hint', children: T("暂无最近验证码记录。") })
            : jsx('div', { className: 'card', children: codes.map((c) => jsxs('div', { className: 'row', children: [
                jsx('span', { className: 'code-pill', children: c.code }),
                jsx('span', { className: 'row-copy', children: jsx('span', { className: 'row-desc', style: { margin: 0 }, children: (c.source || T("短信验证码")) + ' · ' + (c.created_at ? new Date(c.created_at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }) : '') }) }),
                jsx('button', { type: 'button', className: 'btn sm', onClick: () => run('life.code.copy', c.code, T("验证码已复制")), children: T("复制") }),
              ] }, c.id)) }),
          jsx(PSec, { children: T("定时任务"), count: tasks.length }),
          schedules.lifeError ? jsx('p', { className: 'hint', role: 'alert', children: T("生活助理任务读取失败: ") + schedules.lifeError }) : null,
          tasks.length === 0
            ? jsx('p', { className: 'hint', children: T("暂无等待触发的任务。") })
            : jsx('div', { className: 'card', children: tasks.map((t) => jsxs('div', { className: 'task', children: [
                jsxs('span', { className: 'task-main', children: [
                  jsx('b', { children: t.name }),
                  jsx('span', { children: (t.source === 'app' ? T("App 闹钟") : T("生活助理")) + ' · ' +
                    (t.cron_expr || (t.repeat === 'daily' ? T("每天") : t.repeat === 'interval' ? T("每 ") + t.intervalMin + T(" 分钟") : T("一次性"))) +
                    ' · ' + (t.enabled ? (t.last_status || T("等待触发")) : T("已暂停")) +
                    (t.next_run_at ? T(" · 下次: ") + new Date(t.next_run_at).toLocaleString('zh-CN') : '') }),
                ] }),
                jsxs('span', { className: 'task-act', style: { flexWrap: 'wrap', justifyContent: 'flex-end' }, children: [
                  t.source === 'life' ? jsx('button', { type: 'button', className: 'btn ghost sm', onClick: () => run('life.task.run', String(t.id), T("正在执行生活助理任务…")), children: T("立即执行") }) : null,
                  jsx('button', { type: 'button', className: 'btn ghost sm', disabled: !t.enabled, onClick: () => run('schedule.cancel', JSON.stringify({ source: t.source, id: t.id }), T("取消请求已提交")), children: T("取消") }),
                  jsx('button', {
                    type: 'button', className: 'btn ghost sm',
                    onClick: () => ask(T("删除定时任务"), t.source === 'app'
                      ? T("确定删除 App 闹钟任务「") + t.name + T("」？会从任务列表里移除。注意：已经注册进系统的闹钟在老版本 App 上撤不掉，可能仍触发最后一次。")
                      : T("确定永久删除生活助理任务「") + t.name + T("」？删除后不会再触发，也无法从界面恢复。"),
                      'life.task.delete', JSON.stringify({ source: t.source, id: String(t.id) }), T("已删除任务: ") + t.name),
                    children: T("删除"),
                  }),
                ] }),
              ] }, t.source + ':' + t.id)) }),
          jsxs('details', { className: 'more', children: [
            jsx('summary', { children: T("最近执行记录 (") + history.length + ')' }),
            jsx('div', { className: 'more-body', children: jsx('pre', { className: 'cmd', children: history.length ? history.join('\n') : T("暂无 App 闹钟执行记录。") }) }),
          ] }),
          jsx('p', { className: 'hint', children: T("取消 = 暂停（阻止后续触发，已开始的会继续）；删除 = 从列表永久移除。App 闹钟任务的登记行会被清掉，但老版本 App 里已注册进系统的闹钟撤不掉，可能仍触发最后一次。") }),
          confirmBar,
          flashBar,
        ] });
      }

      // ---------------- 本地知识库与检索页 (RAG)
      if (page === 'rag') {
        const kbs = ragHook.rag.kbs || [];
        const searchRes = ragHook.rag.searchResults || [];
        const isSearching = !!ragHook.rag.isSearching;
        const runSearch = () => { if (ragQuery.trim()) ragHook.search(ragQuery.trim()); };
        return jsxs('div', { className: 'ctl-v2', children: [
          jsxs('div', { className: 'search-big', children: [
            jsx(PIc, { name: 'search', size: 18 }),
            jsx('input', {
              className: 'input', type: 'search',
              placeholder: T("输入问题、代码关键词或文档标题..."),
              'aria-label': T("搜索本机文档"),
              value: ragQuery,
              onChange: (e) => setRagQuery(e.target.value),
              onKeyDown: (e) => { if (e.key === 'Enter') runSearch(); },
            }),
            jsx('button', {
              type: 'button', className: 'btn primary sm search-go',
              disabled: isSearching || !ragQuery,
              onClick: runSearch,
              children: isSearching ? T("检索中…") : T("搜索"),
            }),
          ] }),
          jsx('p', { className: 'hint', children: T("零 Token 开销端侧语义检索：全域扫描手机 Download / Documents 目录文档，支持随时快速剪藏笔记并实时构建倒排索引。") }),
          searchRes.length ? jsxs(Fragment, { children: [
            jsxs(PSec, { children: T("结果"), count: searchRes.length }),
            jsx('div', { className: 'card', children: searchRes.map((r, idx) => jsxs('article', { className: 'result', children: [
              jsx('h3', { children: r.file }),
              jsx('p', { children: r.snippet || r.content.slice(0, 150) }),
              jsx('div', { className: 'meta', children: 'L' + r.startLine + '-' + r.endLine }),
            ] }, idx)) }),
          ] }) : (ragHook.rag.lastQuery ? jsx('p', { className: 'hint', children: T("未找到相关匹配段落。") }) : null),
          jsx(PSec, { children: T("剪藏") }),
          jsx('details', { className: 'more', children: [
            jsx('summary', { children: T("新建剪藏") }),
            jsxs('div', { className: 'more-body', children: [
              jsxs('label', { className: 'field', children: [
                jsx('span', { children: T("标题") }),
                jsx('input', { className: 'input', type: 'text', placeholder: T("笔记/剪藏标题 (如: 关键配置备份)"), value: clipTitle, onChange: (e) => setClipTitle(e.target.value) }),
              ] }),
              jsxs('label', { className: 'field', children: [
                jsx('span', { children: T("正文") }),
                jsx('textarea', { className: 'input', rows: 4, placeholder: T("粘贴网页摘录、代码片段或备忘事项..."), value: clipText, onChange: (e) => setClipText(e.target.value) }),
              ] }),
              jsx('div', { className: 'about-actions', children: jsx('button', {
                type: 'button', className: 'btn primary sm', disabled: !clipText,
                onClick: async () => {
                  const res = await ragHook.clip({ title: clipTitle, text: clipText });
                  if (res && res.ok) {
                    say(T("剪藏成功并已自动建立索引！"));
                    setClipTitle('');
                    setClipText('');
                  } else {
                    say(T("剪藏失败: ") + (res && res.error));
                  }
                },
                children: T("保存并索引"),
              }) }),
            ] }),
          ] }),
          jsxs(PSec, { children: T("索引库"), right: jsx('button', { type: 'button', className: 'linkbtn', onClick: () => { if (ragHook.refresh) ragHook.refresh(); }, children: T("刷新") }) }),
          kbs.length === 0
            ? jsx('p', { className: 'hint', children: T("暂无已构建知识库。") })
            : jsx('div', { className: 'card', children: kbs.map((k) => jsxs('div', { className: 'kb-row', children: [
                jsx('span', { children: [
                  jsx('b', { children: k.name }),
                  jsx('span', { children: T("文件: ") + k.filesCount + T(" 个 · 切片: ") + k.chunksCount + ' · ' + (k.rootPath || '') }),
                ] }),
              ] }, k.name)) }),
          confirmBar,
          flashBar,
        ] });
      }

      // ---------------- 局域网协同与文件投送 (LAN Mesh)
      if (page === 'lan') {
        const lan = lanHook.lan || {};
        const access = lanHook.access || {};
        const ips = lan.ips || [];
        const files = lan.files || [];
        const lanCancelled = access.cancelled === true;
        const urlRows = access.enabled && access.urls && access.urls.length ? access.urls : [];
        const pushClip = async () => {
          await lanHook.setClipboard(lanInput);
          say(T("已同步推送到手机剪贴板"));
          setLanInput('');
        };
        return jsxs('div', { className: 'ctl-v2', children: [
          jsx(PSec, { children: T("跨设备剪贴板") }),
          jsxs('div', { className: 'card pad', children: [
            jsxs('div', { className: 'clipnow', children: [
              jsx('span', { className: 'eyebrow', children: T("当前手机剪贴板") }),
              jsx('div', { className: 'clipnow-text', children: lan.clipboard ? (lan.clipboard.length > 120 ? lan.clipboard.slice(0, 120) + '…' : lan.clipboard) : T("（空）") }),
            ] }),
            jsx('textarea', {
              className: 'input', rows: 3,
              placeholder: T("输入文本推送至手机剪贴板..."),
              'aria-label': T("推送文本"),
              value: lanInput,
              onChange: (e) => setLanInput(e.target.value),
            }),
            jsx('div', { className: 'v-actions', children: jsx('button', {
              type: 'button', className: 'btn primary', disabled: !lanInput,
              onClick: pushClip,
              children: T("推送到手机"),
            }) }),
          ] }),
          jsxs(PSec, { children: T("文件箱"), count: files.length }),
          files.length === 0
            ? jsx('p', { className: 'hint', children: T("暂无投送文件。电脑端可通过 /lan-mesh 接口快速投送文件至手机。") })
            : jsx('div', { className: 'card', children: files.map((f) => jsxs('div', { className: 'file-row', children: [
                jsx('span', { className: 'ico', children: jsx(PIc, { name: 'doc', size: 17 }) }),
                jsxs('span', { className: 'row-copy', children: [
                  jsx('span', { className: 'row-title', children: f.name }),
                  jsx('span', { className: 'row-desc', children: fileSizeText(f.size) + ' · ' + f.path }),
                ] }),
              ] }, f.name)) }),
          confirmBar,
          flashBar,
        ] });
      }

      if (page === 'rescue') {
        const rescue = state.rescue;
        const known = !!(rescue && typeof rescue === 'object');
        const safe = !!(known && rescue.safeMode);
        const statusText = known ? (safe ? T("安全模式：已开启") : T("当前是正常启动")) : T("壳侧尚未提供安全模式状态");
        const statusDesc = known ? (rescue.desc || (safe
          ? T("引擎正跑在出厂配置上，你装的插件和改过的 patch 都没生效。")
          : T("引擎跑在你自己的配置上。怀疑配置坏了的时候，从这里进一次安全模式。"))) : T("需要壳侧返回 state.rescue；当前壳还没有这份数据。");
        const actionText = safe ? T("退出安全模式") : T("安全模式启动");
        return jsxs('div', { className: 'ctl-v2', children: [
          jsxs('div', { className: 'rescue-hero', children: [
            jsxs('div', { className: 'rescue-top', children: [
              jsx('span', { className: 'ico', children: jsx(PIc, { name: 'shield', size: 22 }) }),
              jsxs('span', { className: 'row-copy', children: [
                jsx('span', { className: 'eyebrow', children: T("当前状态") }),
                jsx('span', { className: 'rescue-status', children: statusText }),
                jsx('span', { className: 'rescue-desc', children: statusDesc }),
              ] }),
            ] }),
            jsx('button', {
              type: 'button', className: 'btn primary block', disabled: !known,
              onClick: () => ask(safe ? T("退出安全模式") : T("安全模式启动"), safe ? T("会把旁置的用户层还回去，并重启引擎。") : T("会旁置 profile 的用户层，用出厂配置启动引擎（会话 / 凭证 / 设置都还在）。"), 'rescue.toggle', '', safe ? T("正在退出安全模式…") : T("正在进入安全模式…")),
              children: actionText,
            }),
          ] }),
          jsx('p', { className: 'lede', style: { marginTop: '14px' }, children: T("引擎起不来、或者怀疑某个插件把配置写坏了，用它排除：先用最保守的配置把引擎拉起来，能起来就说明问题在配置层，不是内核坏了。") }),
          jsx(PSec, { children: T("它动了什么，没动什么") }),
          jsxs('div', { className: 'impact-grid', children: [
            jsxs('div', { className: 'impact on', children: [
              jsx('span', { className: 'k', children: T("只旁置") }),
              jsx('b', { children: T("动的只有用户层配置") }),
              jsx('p', { children: T("用户层旁置只涉及 profile 里的 cordis.patch.yml 这一份：插件注册、自己加的技能、改过的 patch 都记在这里。旁置之后，引擎回到出厂配置。") }),
            ] }),
            jsxs('div', { className: 'impact', children: [
              jsx('span', { className: 'k', children: T("完全不动") }),
              jsx('b', { children: T("会话、账号、设置原封不动") }),
              jsx('p', { children: T("历史会话、模型凭据、设置项各自存在别的文件里，安全模式不碰。所以进去之后旧对话还在，只是插件和自定义通道暂时不出现。") }),
            ] }),
          ] }),
          jsx('p', { className: 'hint', children: T("旁置不等于删除：原文件会改名留一份带时间后缀的副本。退出安全模式时还回去；万一找不回来，用「备份与迁移」里的备份还原。") }),
          confirmBar,
          flashBar,
        ] });
      }

      if (page === 'log') {
        return jsxs('div', { className: 'ctl-v2', children: [
          jsx(LogPanel, {}),
          jsx('div', { className: 'log-actions', children: [
            jsx('button', { type: 'button', className: 'btn', onClick: () => run('log.view', ''), children: T("查看全文") }),
            jsx('button', { type: 'button', className: 'btn', onClick: () => run('log.share', ''), children: T("分享") }),
            jsx('button', {
              type: 'button', className: 'btn danger',
              onClick: () => ask(T("清空日志"), T("清空不影响正在运行的引擎，之后的新日志会继续正常写入。"), 'log.clear', '', T("日志已清空")),
              children: T("清空"),
            }),
          ] }),
          jsx('p', { className: 'hint', children: T("清空不影响正在运行的引擎，之后的新日志会继续正常写入。") }),
          confirmBar,
          flashBar,
        ] });
      }

      if (page === 'notif') {
        const nf = notifHistory;
        const items = nf && Array.isArray(nf.items) ? nf.items : [];
        let notifBody;
        if (!nf) {
          notifBody = jsx('div', { className: 'ds-ah-notif-empty', children: T("读取中…") });
        } else if (nf.error) {
          notifBody = jsx('div', { className: 'ds-ah-notif-error', children: nf.error });
        } else if (!items.length) {
          notifBody = jsx('div', { className: 'ds-ah-notif-empty', children: T("暂无通知") });
        } else {
          notifBody = jsx('div', { className: 'ds-ah-notif-list ds-ah-notif-page-list', children: items.map((it, i) => {
            const key = (it && it.id !== undefined && it.id !== null ? String(it.id) : 'i') + ':' + i;
            const expanded = nf.openId === key;
            const title = String((it && it.title) || '');
            const line = [notifWhen(it && it.time), title].filter(Boolean).join(' · ');
            return jsxs('div', { className: 'ds-ah-notif-item', children: [
              jsx('button', {
                type: 'button', className: 'ds-ah-notif-head',
                'aria-expanded': expanded ? 'true' : 'false',
                onClick: () => setNotifHistory((prev) => prev ? Object.assign({}, prev, { openId: prev.openId === key ? '' : key }) : prev),
                children: line || T("（无标题）"),
              }),
              expanded ? jsxs('div', { className: 'ds-ah-notif-body', children: [
                title ? jsx('div', { className: 'ds-ah-notif-title', children: title }) : null,
                jsx('div', { className: 'ds-ah-notif-text', children: String((it && it.text) || '') }),
              ] }) : null,
            ] }, key);
          }) });
        }
        return jsxs('div', { className: 'ctl-v2', children: [
          jsxs('div', { className: 'plug-head', style: { marginTop: '0' }, children: [
            jsx('div', { className: 'doc-title', style: { margin: '0' }, children: T("通知历史") }),
            jsx('button', { type: 'button', className: 'btn sm', onClick: openNotifHistory, children: T("刷新") }),
          ] }),
          jsx('p', { className: 'lede', children: T("查看最近 100 条 AI 通知的完整内容") }),
          notifBody,
          confirmBar,
          flashBar,
        ] });
      }

      // ---------------- 备份与迁移页
      // 备份、时光机、导入导出合并成一件事：上面两个按钮覆盖全部资产（记忆库 + 会话 + 配置 +
      // 凭据 + 技能）；旧 zip 导入已从界面移除（壳侧固定拒绝）。
      // 导出是只读动作，直接跑；导入与还原会覆盖同名内容，先过一道确认框。
      if (page === 'backup') {
        return jsxs('div', { className: 'ctl-v2', children: [
          jsxs('div', { className: 'backup-hero', children: [
            jsx('span', { className: 'ico lg', children: jsx(PIc, { name: 'upload', size: 22 }) }),
            jsx('h2', { children: T("全站备份") }),
            jsx('p', { children: T("一个 .dshbackup 文件，打包记忆库、所有会话、模型通道、账号凭据、技能与工具。") }),
            jsx('button', {
              type: 'button', className: 'btn primary block',
              onClick: () => run('snapshot', ''),
              children: T("立即备份"),
            }),
            jsx('p', { className: 'hint center', style: { width: '100%' }, children: T("存到 Download/DSH_Backups") }),
          ] }),
          jsx(PSec, { children: T("还原") }),
          jsx('div', { className: 'card', children: [
            jsx(PRow, {
              icon: 'download', title: T("从备份文件还原"), desc: T("选 .dshbackup，覆盖记忆库、会话与配置；还原前会先自动存一份当前状态"),
              right: jsx('button', {
                type: 'button', className: 'btn sm',
                onClick: () => ask(T("从备份文件还原"), T("会用备份里的记忆库、所有会话与配置覆盖现在这份。还原前会先自动存一份当前状态。继续？"), 'backup.snapshotImport', '', T("正在还原…")),
                children: T("选择文件"),
              }),
            }),
          ] }),
          jsx('p', { className: 'hint', children: T("还原前都会自动先存一份当前状态。") }),
          confirmBar,
          flashBar,
        ] });
      }

      // ---------------- 介绍 / 开源说明 / 问题自查
      // 三份内容共用这一页：返回键、骨架、样式完全一样，只有正文和底部的跳转不同。
      // 正文写在这里而不是外链，是因为「装不上」时多半没网也没浏览器；
      // 外链只留一份可选的完整版，点开才需要联网。
      // 「关于」是二级页：版本 / 说明 / 反馈三组都收在这里，主页只留一行入口。
      // 六条平铺在主页上等于把二级页拍平，主页也会被撑长。
      if (page === 'about') {
        const openQqGroup = () => {
          const s = shell();
          if (s) {
            s.ctlAct('open.url', 'mqqapi://card/show_pslcard?src_type=internal&version=1&uin=1050918023&card_type=group&source=qrcode');
            say(T("正在打开 QQ 群…"));
          } else {
            say(T("群号 1050918023，复制到 QQ 里搜索即可"));
          }
        };
        return jsxs('div', { className: 'ctl-v2', children: [
          jsxs('div', { className: 'about-hero', children: [
            jsx('span', { className: 'about-kicker', children: 'DEEPSEEK HARNESS · ANDROID' }),
            jsx('h2', { className: 'about-name', children: 'DeepSeek Harness' }),
            jsx('div', { className: 'about-ver', children: state.version || '' }),
            jsx('div', { className: 'about-actions', children: jsx('button', {
              type: 'button', className: 'btn',
              onClick: () => run('update.check', ''),
              children: T("检查更新"),
            }) }),
          ] }),
          jsx(PSec, { children: T("这个项目") }),
          jsx('div', { className: 'card', children: [
            jsx(PRow, { icon: 'info', title: T("介绍"), desc: T("这个 App 是什么、里面有什么、占多少空间"), chev: true, onClick: () => openDoc('intro') }),
            jsx(PRow, { icon: 'doc', title: T("开源说明"), desc: T("MIT 与第三方许可"), chev: true, onClick: () => openDoc('license') }),
            jsx(PRow, { icon: 'alert', title: T("问题自查"), desc: T("起不来、装不上、权限没反应，先看这里"), chev: true, onClick: () => openDoc('help') }),
          ] }),
          jsx(PSec, { children: T("应用") }),
          jsx('div', { className: 'card', children: [
            jsx(PRow, { icon: 'sliders', title: T("安卓壳设置"), desc: T("引擎端口 · 版本与内核信息"), chev: true, onClick: () => run('settings.open', '') }),
          ] }),
          jsx(PSec, { children: T("支持") }),
          jsx('div', { className: 'card', children: [
            jsx(PRow, { icon: 'chat', title: T("QQ 交流群"), desc: T("群号 1050918023 · 装不上、想问两句都可以来"), val: T("加入"), onClick: openQqGroup }),
            jsx(PRow, { icon: 'star', title: T("开源主页"), desc: T("GitHub · 欢迎 Star 支持"), val: T("去 Star"), onClick: () => {
              openUrl('https://github.com/guzhou079-arch/deepseek-harness-android');
              say(T("正在打开 GitHub 开源主页…"));
            } }),
          ] }),
          confirmBar,
          flashBar,
        ] });
      }

      if (page === 'doc') {
        const LINK = (label, url) => jsx('button', {
          type: 'button', className: 'btn sm',
          onClick: () => { openUrl(url); say(T("正在用浏览器打开…")); },
          children: label,
        });
        const DOC_TABS = [['intro', T("介绍")], ['license', T("开源说明")], ['help', T("问题自查")]];
        let body;
        if (docKind === 'license') {
          body = jsxs('div', { className: 'doc-body', role: 'tabpanel', children: [
            jsx('h2', { className: 'doc-title', children: T("开源说明") }),
            jsx('p', { children: T("本仓库整体是 MIT：你可以自由使用、修改、再发布，保留版权声明与许可原文即可。") }),
            jsx('h3', { children: T("本仓库主体") }),
            jsx('p', { children: T("App 外壳、四个自研插件、随包技能、补丁面、构建脚本与文档 —— MIT License，Copyright (c) 2026 zhou-gu24。") }),
            jsx('h3', { children: T("旧安卓壳与适配层") }),
            jsx('p', { children: T("旧版安卓壳与适配层来自 woaiys3 的 deepseek-harness-android-app（MIT License，Copyright (c) 2026 woaiys3）这份早期 DSH 安卓移植：壳骨架（WebView + Service 结构、payload 打包、权限引导）与当时的安卓适配都出自那份代码，本项目早期也在其上做过补丁与增强；此后旧壳与旧适配层一直没再专门优化。") }),
            jsx('h3', { children: T("当前的壳与适配层（已重构）") }),
            jsx('p', { children: T("现在的安卓壳（shell-v2）与适配层（统一的系统桥，图像、文件锁、PTY、ripgrep 与平台桥）已重构：壳核心、系统桥与平台桥都是新写的实现，不再沿用旧壳的 MainActivity；旧壳（v118）冻结只读、仅作历史参照，不参与当前版本的发货。旧骨架的 MIT 版权与许可声明保留在 LICENSE / THIRD_PARTY_NOTICES 和本节中。") }),
            jsx('h3', { children: T("虚拟屏（vscreen）") }),
            jsx('p', { children: T("这一块移植自 Operit 的 shower 模块，按 LGPL-3.0 分发。改它的文件要沿用 LGPL-3.0 并保留原始声明；仓库其余部分不受影响，不必跟着开源。本仓库本身就是它的完整对应源码，随时可以取下来自己编译。") }),
            jsx('h3', { children: T("上游与依赖") }),
            jsx('p', { children: T("引擎内核是 @deepseek-ai/dsh，版权归 DeepSeek，本项目不对它主张任何权利；Shizuku 走 Apache-2.0；APK 内的 Node 运行时与 npm 依赖各归原许可。") }),
            jsx('h3', { children: T("随包技能") }),
            jsx('p', { children: T("部分技能的交互与原型思路借鉴自 DSH 与开源社区的创作者，针对安卓端重写过，不是原样搬运。") }),
            jsx('div', { className: 'about-actions', children: [
              LINK(T("看 LICENSE"), 'https://github.com/guzhou079-arch/deepseek-harness-android/blob/main/LICENSE'),
              LINK(T("看第三方声明"), 'https://github.com/guzhou079-arch/deepseek-harness-android/blob/main/THIRD_PARTY_NOTICES.md'),
            ] }),
          ] });
        } else if (docKind === 'help') {
          body = jsxs('div', { className: 'doc-body', role: 'tabpanel', children: [
            jsx('h2', { className: 'doc-title', children: T("常见问题自查") }),
            jsx('p', { children: T("下面按「最常见、最容易自己解决」排序。真解决不了，把版本号、机型、Android 版本、复现步骤和日志带上，去群里或 Issue 说。") }),
            jsx('h3', { children: T("引擎起不来 / 一直转圈") }),
            jsx('p', { children: T("首次启动在解压运行时（几百 MB），视机型 1–3 分钟，先给它时间。反复失败看「安全模式」：它会旁置坏掉的配置、不动你的数据，通常能救回来。曾经装过插件把配置写坏的，基本都在这一步好。") }),
            jsx('h3', { children: T("装不上 / 覆盖安装失败") }),
            jsx('p', { children: T("报 UPDATE_INCOMPATIBLE 说明手机上已有签名不同的同名包（官方原版、别人的包、或你自己出的包），不是故障。先别卸载：先「备份与迁移」导出全部数据，再决定。报 VERSION_DOWNGRADE 是要装的版本更低，换新版本或先备份再卸载。解析包错误一般是下载不完整，重下并核对 SHA-256。") }),
            jsx('h3', { children: T("root / Shizuku 显示未授权") }),
            jsx('p', { children: T("root 只能由你在 root 管理器（Magisk / KernelSU）里授予本应用；没 root 的设备这一项会写「本机无 root」。Shizuku 要在 Shizuku 应用里授权本应用，并且每次重启后重新启动 Shizuku 服务。两个都没有也能聊天，只是特权类功能不可用。") }),
            jsx('h3', { children: T("想自己出包") }),
            jsx('p', { children: T("先装「自建环境」（主包不含，约 193MB 下载 / 解压后约 340MB）。装完你在对话里说一句「出个包」就行，编译、打包、签名、装机我全在这台手机上做完，不用你敲命令。") }),
            jsx('div', { className: 'about-actions', children: [
              LINK(T("看常见问题"), 'https://github.com/guzhou079-arch/deepseek-harness-android/blob/main/docs/%E5%B8%B8%E8%A7%81%E9%97%AE%E9%A2%98.md'),
              LINK(T("看自建环境与出包"), 'https://github.com/guzhou079-arch/deepseek-harness-android/blob/main/docs/%E8%87%AA%E5%BB%BA%E7%8E%AF%E5%A2%83%E4%B8%8E%E5%87%BA%E5%8C%85.md'),
            ] }),
          ] });
        } else {
          body = jsxs('div', { className: 'doc-body', role: 'tabpanel', children: [
            jsx('h2', { className: 'doc-title', children: T("这个 App 是什么") }),
            jsx('p', { children: T("把电脑上的 DeepSeek Harness 整个搬进安卓：引擎、会话、插件、技能、记忆都在本机跑，不依赖电脑，也不是网页套壳。") }),
            jsx('h3', { children: T("里面有什么") }),
            jsx('p', { children: T("一个内置的 Node 运行时加引擎内核，一个装技能的 dshhome 层，四个自研插件（设置二级页、虚拟屏、通知、文件），还有三十多个随包技能。数据都在应用私有目录，不占主屏可见空间。") }),
            jsx('h3', { children: T("和电脑版 DSH 的关系") }),
            jsx('p', { children: T("内核是同一套 @deepseek-ai/dsh，能力对齐；差别在壳 —— 手机上多了无障碍、通知、NFC、悬浮球、虚拟屏这些「系统级手脚」，也多了对应的权限要你给。") }),
            jsx('h3', { children: T("体积与占用") }),
            jsx('p', { children: T("安装包约 117 MB；安装后应用数据约 0.6 GB（运行时 + 引擎 + 会话）；构建环境另外按需下载，约 193 MB、解压后约 340 MB。不需要 root，只有虚拟屏这类特权能力才要 root 或 Shizuku。") }),
            jsx('h3', { children: T("数据在哪") }),
            jsx('p', { children: T("全部在应用私有目录里，卸载即清空 —— 所以升级请覆盖安装，不要卸载重装。要挪机器或怕出事，用「备份与迁移」导出成单个文件。") }),
          ] });
        }
        return jsxs('div', { className: 'ctl-v2', children: [
          jsx(Back, { title: T("关于"), onBack: () => setPage('about') }),
          jsx('div', { className: 'seg dtabs', role: 'tablist', 'aria-label': T("说明类型"), children: DOC_TABS.map((item) => jsx('button', {
            key: item[0], type: 'button', role: 'tab', 'aria-selected': docKind === item[0] ? 'true' : 'false',
            onClick: () => setDocKind(item[0]), children: item[1],
          })) }),
          body,
          confirmBar,
          flashBar,
        ] });
      }

      return null;
    }

    // The composer owns draft revisions and attachments; no DOM mutation or submit action is used.
    function nativeInput() { return typeof window.__DSH_INPUT_TOKEN === 'string' ? window.dshinput || null : null; }
    function nativeJson(method, ...args) {
      const bridge = nativeInput();
      if (!bridge || typeof bridge[method] !== 'function') throw new Error(T("需要在更新后的安卓 App 内使用"));
      const result = JSON.parse(bridge[method](window.__DSH_INPUT_TOKEN, ...args));
      if (!result.ok) throw new Error(result.error || T("操作失败"));
      return result;
    }
    async function sharedFiles(batch, call = nativeJson) {
      const output = []; let total = 0;
      for (const item of batch.files || []) {
        if (!Number.isSafeInteger(item.bytes) || item.bytes < 0 || item.bytes > 16 * 1024 * 1024) throw new Error(T("无效附件大小"));
        total += item.bytes;
        if (total > 32 * 1024 * 1024) throw new Error(T("分享附件总量超过 32MB"));
        const parts = []; let offset = 0;
        do {
          const part = call('shareChunk', batch.id, item.index, offset);
          const bytes = atob(part.data); const chunk = new Uint8Array(bytes.length);
          if (bytes.length > 65536 || offset + bytes.length > item.bytes || (!part.eof && !bytes.length)) throw new Error(T("附件分块不完整"));
          for (let i = 0; i < bytes.length; i++) chunk[i] = bytes.charCodeAt(i);
          parts.push(chunk); offset += chunk.length;
          if (part.eof) { if (offset !== item.bytes) throw new Error(T("附件长度不匹配")); break; }
          await new Promise(resolve => setTimeout(resolve, 0));
        } while (offset < item.bytes);
        output.push(new File(parts, item.name, { type: item.mime }));
      }
      return output;
    }
    function insertTranscript(inputActions, text, span) {
      return !!text && inputActions.insertText(text, span);
    }
    async function putShareInDraft(batch, sessionId, inputActions, conversation, call = nativeJson, current = () => true) {
      const files = await sharedFiles(batch, call);
      if (!current()) throw new Error(T("聊天已切换，分享仍保留在收件箱"));
      const drafts = files.length ? conversation.createDrafts(sessionId, files) : [];
      if (drafts.length && !inputActions.addAttachments(drafts.map(file => file.id))) {
        conversation.releaseDraftAttachments(drafts); throw new Error(T("草稿暂时不可编辑，请稍后重试"));
      }
      // Attachment insertion changes draftRev, so capture the text span after adding them.
      if (batch.text && !insertTranscript(inputActions, batch.text, inputActions.captureInsertion())) {
        if (drafts.length) { inputActions.pruneAttachments(drafts.map(file => file.id)); conversation.releaseDraftAttachments(drafts); }
        throw new Error(T("草稿已改变，请重新选择加入草稿"));
      }
      return true;
    }
    /**
     * 分享进来就自动挂到输入栏（像从相册分享照片那样），不再要求先点「加入草稿」。
     * 只有全部挂上才回执收件箱；失败由调用方退回手动卡片，内容仍留在收件箱里。
     */
    async function autoPutShareInDraft(batch, sessionId, inputActions, conversation, call = nativeJson, current = () => true) {
      await putShareInDraft(batch, sessionId, inputActions, conversation, call, current);
      if (!current()) throw new Error(T("聊天已切换，分享仍保留在收件箱"));
      call('shareAck', batch.id);
      return true;
    }
    function AndroidDraftInput({ sessionId, inputActions, draftConversation }) {
      const [voice, setVoice] = react.useState(null);
      const [share, setShare] = react.useState(null);
      const [transcript, setTranscript] = react.useState('');
      const [message, setMessage] = react.useState('');
      const [importing, setImporting] = react.useState(false);
      const [autoFailed, setAutoFailed] = react.useState('');
      const active = react.useRef(null), alive = react.useRef(true), epoch = react.useRef(0), received = react.useRef(new Set());
      const autoTried = react.useRef(''), autoBusy = react.useRef(false), sessionRef = react.useRef(sessionId);
      react.useEffect(() => {
        alive.current = true;
        const poll = () => {
          if (!nativeInput()) return;
          try { setShare(nativeJson('shareState')); } catch (e) { /* 分享桥异常不挤占输入栏下方那行 */ }
          const current = active.current;
          if (!current) return;
          try {
            const result = nativeJson('voiceState');
            if (result.id !== current.id) return;
            setVoice(result);
            if (['final', 'empty', 'error', 'cancelled'].includes(result.state)) {
              active.current = null;
              if (result.state === 'final') {
                if (insertTranscript(inputActions, result.text, current.span)) { setTranscript(''); setMessage(T("听写已加入草稿")); }
                else { setTranscript(result.text); setMessage(T("草稿已改变，转写已保留，可手动加入")); }
              } else setMessage(result.error || (result.state === 'empty' ? T("未识别到内容") : T("听写已取消")));
            }
          } catch (e) { setMessage(e.message); active.current = null; }
        };
        poll(); const timer = setInterval(poll, 400);
        return () => {
          alive.current = false; epoch.current++; clearInterval(timer);
          if (active.current) try { nativeJson('voiceAct', 'cancel', active.current.id); } catch {}
          active.current = null;
        };
      }, [sessionId, inputActions]);
      sessionRef.current = sessionId;
      // 分享自动挂载：收件箱里一出现就贴上输入栏，不要求用户再点一次「加入草稿」。
      // 成功即回执；失败（草稿不可编辑 / 文件读不出）才退回下方的手动卡片。
      react.useEffect(() => {
        const pending = share?.batch;
        if (!pending || !nativeInput() || !sessionId) return;
        if (autoTried.current === pending.id || autoBusy.current) return;
        autoTried.current = pending.id; autoBusy.current = true;
        const target = sessionId;
        const current = () => alive.current && sessionRef.current === target;
        (async () => {
          try {
            await autoPutShareInDraft(pending, target, inputActions, draftConversation, nativeJson, current);
            if (current()) { try { setShare(nativeJson('shareState')); } catch (_) {} }
          } catch (e) {
            if (alive.current) {
              setAutoFailed(pending.id);
              setMessage(T("自动挂载失败：") + ((e && e.message) || e) + T("，可点「加入草稿」"));
              try { setShare(nativeJson('shareState')); } catch (_) {}
            }
          } finally { autoBusy.current = false; }
        })();
      }, [share, sessionId, inputActions, draftConversation]);
      if (!nativeInput() || !inputActions || !sessionId) {
        const why = !nativeInput()
          ? (typeof window.__DSH_INPUT_TOKEN === "string" ? T("window.dshinput 缺失") : T("window.__DSH_INPUT_TOKEN 未注入"))
          : (!inputActions ? T("宿主没给 inputActions") : T("会话未就绪 sessionId=undefined"));
        return jsxs("div", { className: "ctl-input-native", style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "6px 8px", margin: "0 0 6px", fontSize: 12, lineHeight: 1.4, border: "1px solid #f5a524", borderRadius: 8 }, children: [
          jsx("span", { children: T("⚠ 分享桥未就绪：") + why }),
          jsx(Button, { size: "sm", variant: "secondary", onClick: () => { try { location.reload(); } catch (e) {} }, children: T("重新加载页面") })
        ] });
      }
      const busy = active.current !== null;
      const batch = share?.batch;
      const callVoice = action => {
        try {
          if (action === 'start') {
            const id = 'voice-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
            active.current = { id, span: inputActions.captureInsertion() };
            setMessage(''); setTranscript(''); setVoice({ state: 'starting' }); nativeJson('voiceAct', action, id);
          } else if (active.current) nativeJson('voiceAct', action, active.current.id);
        } catch (e) { setMessage(e.message); active.current = null; }
      };
      const receive = async () => {
        const targetEpoch = epoch.current; const current = () => alive.current && epoch.current === targetEpoch;
        setImporting(true); setMessage('');
        try {
          if (!received.current.has(batch.id)) {
            await putShareInDraft(batch, sessionId, inputActions, draftConversation, nativeJson, current);
            received.current.add(batch.id);
          }
          if (!current()) return;
          nativeJson('shareAck', batch.id);
          if (current()) { try { setShare(nativeJson('shareState')); } catch (_) {} }
        } catch (e) { if (alive.current) setMessage(e.message); }
        finally { if (alive.current) setImporting(false); }
      };
      const discard = () => {
        try { nativeJson('shareAck', batch.id); setShare(nativeJson('shareState')); }
        catch (e) { setMessage(e.message); }
      };
      // 2026-10-19：dock 跟内核的用量/耗时小字共用一个 flex 行。
      // 这里以前恒渲染一个 width:100% 的块，把小字挤成「7…」「50…」；没内容时干脆不占位。
      if (!(batch && autoFailed === batch.id)) {
        return message ? jsx('span', { role: 'status', style: { fontSize: 12, opacity: 0.8 }, children: message }) : null;
      }
      return jsxs('div', { className: 'ctl-input-native', style: { display: 'flex', flexDirection: 'column', gap: 6, flex: '1 1 auto', minWidth: 0, fontSize: 12 }, children: [
        message ? jsx('span', { role: 'status', children: message }) : null,

        batch && autoFailed === batch.id ? jsxs('div', { style: { padding: 8, border: '1px solid var(--border, #8885)', borderRadius: 8 }, children: [
          jsx('strong', { children: T("收到分享") + (share.count > 1 ? T(" · 待处理 ") + share.count + T(" 条") : '') }),
          jsx('div', { style: { whiteSpace: 'pre-wrap', maxHeight: 100, overflow: 'auto' }, children: batch.text?.slice(0, 600) || '' }),
          jsx('div', { children: (batch.files || []).map(file => file.name + (Number.isSafeInteger(file.bytes) ? '（' + fileSizeText(file.bytes) + '）' : '')).join('、') }),
          batch.archive ? jsx('div', { style: { opacity: .7 }, children: T("副本：") + batch.archive }) : null,
          (batch.errors || []).length ? jsx('div', { children: batch.errors.join('；') }) : null,
          jsxs('div', { style: { display: 'flex', gap: 8, marginTop: 6 }, children: [
            jsx(Button, { size: 'sm', disabled: importing || busy, onClick: receive, children: importing ? T("正在接收…") : received.current.has(batch.id) ? T("清理收件箱") : T("加入草稿") }),
            jsx(Button, { size: 'sm', variant: 'ghost', disabled: importing, onClick: discard, children: T("忽略") }),
          ] }),
        ] }) : null,
      ] });
    }

    // 分享挂进输入栏的那一步：聊天框卡片和 overlay 自动挂载共用，按批次去重，
    // 避免两边同时看到同一批内容时插两次。
    let shareMounting = '';
    async function mountShareOnce(batch, sessionId, inputActions, conversation, current = () => true) {
      if (!batch || !batch.id || !sessionId || !inputActions || !conversation) return false;
      if (shareMounting === batch.id) return false;
      shareMounting = batch.id;
      try {
        await putShareInDraft(batch, sessionId, inputActions, conversation, nativeJson, current);
        if (!current()) throw new Error(T("聊天已切换，分享仍保留在收件箱"));
        nativeJson('shareAck', batch.id);
        return true;
      } finally {
        if (shareMounting === batch.id) shareMounting = '';
      }
    }

    // 新会话（hero 形态）不渲染 conversation.composer.dock，分享就没地方挂；
    // input.overlay 只要会话存在就渲染，所以这里补一个纯逻辑挂载点：不出任何 UI，
    // 也不往输入栏下方那行写字。挂载失败时内容留在收件箱，聊天框卡片仍可手动处理。
    function ShareAutoMount({ sessionId, inputActions, draftConversation }) {
      react.useEffect(() => {
        if (!nativeInput() || !sessionId || !inputActions || !draftConversation) return;
        let alive = true, last = '', tries = 0;
        const poll = async () => {
          let state;
          try { state = nativeJson('shareState'); } catch (e) { return; }
          if (!alive || !state || !state.batch || state.batch.id === last) return;
          const batch = state.batch; last = batch.id;
          try { await mountShareOnce(batch, sessionId, inputActions, draftConversation, () => alive); }
          catch (e) { if (alive && ++tries < 3) last = ''; }
        };
        poll(); const timer = setInterval(poll, 600);
        return () => { alive = false; clearInterval(timer); };
      }, [sessionId, inputActions, draftConversation]);
      return null;
    }

    /** 到货横幅的文案（纯函数，方便隔离测试）：说清"是什么 / 多大 / 副本在哪"。 */
    function shareNoticeText(share) {
      const batch = share?.latest;
      if (!batch) return '';
      const files = (batch.files || []).map(file => file.name + (Number.isSafeInteger(file.bytes) ? '（' + fileSizeText(file.bytes) + '）' : ''));
      const head = batch.text ? batch.text.trim().slice(0, 60) : files.join('、');
      const rest = share.count > 1 ? T("（另有 ") + (share.count - 1) + T(" 条待处理）") : '';
      const where = batch.archive ? T("，副本已存到 ") + batch.archive : '';
      return T("收到分享：") + head + where + rest;
    }

    // 分享到货提示：分享卡片只挂在聊天输入框里（conversation.composer.dock），用户若停在
    // 设置页就**完全看不到**，内容会烂在 cache 里（比如分享的 pptx 与 PDF
    // 就这样躺了 20 分钟）。这里挂到帧级浮层 shell.overlay —— 任何页面都在，
    // 用 primitives 的 Toast（顶部横幅，自带淡出），文案里说清副本落在哪个目录。
    // 只报"最新一条"（latest）；聊天框里的卡片仍按顺序处理"最旧一条"，两边各取一头。
    function ShareNotice() {
      // 初值就同步取一次：挂载即可见，不留"最多 2.5 秒空白"；也方便隔离测试注入假桥。
      const [share, setShare] = react.useState(() => {
        try { return nativeInput() ? nativeJson('shareState') : null; } catch (e) { return null; }
      });
      const [shown, setShown] = react.useState('');
      const [hidden, setHidden] = react.useState('');
      react.useEffect(() => {
        if (!nativeInput()) return;
        let alive = true;
        const poll = () => { if (!alive || !nativeInput()) return; try { setShare(nativeJson('shareState')); } catch (e) { /* 桌面浏览器没有这条桥 */ } };
        poll(); const timer = setInterval(poll, 2500);
        return () => { alive = false; clearInterval(timer); };
      }, []);
      const batch = share?.latest;
      if (!batch || batch.id === shown || batch.id === hidden) return null;
      return jsx(Toast, {
        tone: 'success', holdMs: 9000, text: shareNoticeText(share),
        actions: [{ label: T("忽略"), onClick: () => {
          try { nativeJson('shareAck', batch.id); setHidden(batch.id); setShare(nativeJson('shareState')); } catch (e) {}
        } }],
        onDone: () => setShown(batch.id),
      });
    }


    // ── 语音对话（V1）：本地转写 + 系统 TTS，复用输入栏麦克风，不占对话栏 ────
    // 本机没有可用的语音识别服务，朗读也不走云端 TTS，所以两条都走本机：
    // 浏览器录音 → /voice-hub 本地识别 → 填入当前会话发送 → 监听新回复 → 系统 TTS。
    // 入口复用输入栏现有的听写麦克风（document 捕获阶段拦截），设置页只负责开关；
    // 对话栏和输入栏各挂一个渲染 null 的会话绑定组件。
    let VOICE_CHAT_CTX = null;
    const VOICE_HUB_BASE = '/voice-hub';
    const VOICE_CHAT_PREF_KEY = 'dsh-voice-chat.enabled.v1';
    const VOICE_SENTENCE_RE = /[。！？!?；;\n]/u;

    Object.assign(en, {
      "会话还未就绪，请稍后再试": "The session is not ready yet; try again shortly",
      "准备中…": "Preparing…",
      "准备中": "Preparing",
      "准备继续聆听…": "Ready to listen again…",
      "发送中…": "Sending…",
      "发送失败，文字已留在输入框": "Send failed; the text remains in the input box",
      "在听…点麦结束·长按退出": "Listening… tap to finish · long-press to exit",
      "在听": "Listening",
      "已发送，等待回复…": "Sent; waiting for a reply…",
      "已取消": "Canceled",
      "已开启；在对话页点输入栏麦克风开始语音对话；长按麦克风退出": "On; tap the composer microphone in a conversation to start voice chat; long-press it to exit",
      "已打断，请说话": "Interrupted; speak now",
      "等回复…点麦取消": "Waiting… tap the mic to cancel",
      "当前环境不支持录音": "Recording is not supported in this environment",
      "待命": "Standby",
      "录音太短，请再说一次": "Recording too short; try again",
      "朗读中…": "Speaking…",
      "朗读中": "Speaking",
      "朗读中，点麦打断": "Speaking… tap the mic to interrupt",
      "朗读失败：": "Playback failed: ",
      "本轮回复失败：": "Reply failed: ",
      "正在下载语音模型 ": "Downloading the voice model ",
      "正在准备本地语音模型…": "Preparing the local voice model…",
      "正在准备语音…": "Preparing voice…",
      "正在发送…": "Sending…",
      "正在打开麦克风…": "Opening the microphone…",
      "没听清，请点麦克风再说一次": "Did not catch that; tap the mic and try again",
      "没有听到说话": "No speech detected",
      "点麦克风继续": "Tap the mic to continue",
      "点麦克风说话": "Tap the mic to talk",
      "点麦克风重试": "Tap the mic to retry",
      "等待": "Waiting",
      "等待回复…": "Waiting for a reply…",
      "系统朗读不可用": "System speech playback unavailable",
      "识别": "Recognizing",
      "识别中…": "Transcribing…",
      "识别中…点麦取消": "Transcribing… tap the mic to cancel",
      "识别中": "Transcribing",
      "识别失败": "Transcription failed",
      "识别成功，正在发送…": "Recognized; sending…",
      "语音对话": "Voice chat",
      "语音对话已开启，点输入栏麦克风说话；长按麦克风退出": "Voice chat is on; tap the composer microphone to talk; long-press it to exit",
      "开启后，输入栏的麦克风会用来对话：说完自动提交，回复朗读，朗读中点麦克风可打断；长按麦克风退出": "When on, the composer microphone drives voice chat: speech is submitted automatically, replies are read aloud, tapping the mic while speaking interrupts, and long-pressing it exits",
      "发送中…点麦取消": "Sending… tap the mic to cancel",
      "语音模型下载失败": "Voice model download failed",
      "语音模型准备超时": "Voice model preparation timed out",
      "说话": "Talk",
      "需要麦克风权限：请在系统设置里为本应用开启麦克风": "Microphone permission required: enable it for this App in system settings",
      "麦克风不可用：": "Microphone unavailable: ",
    });

    /* 语音对话的键在字典生成后才并入 en；同步并入 ru，否则俄语界面会回落到中文。 */
    Object.assign(ru, {
    "会话还未就绪，请稍后再试": "Сессия ещё не готова, попробуйте чуть позже",
    "准备中…": "Подготовка…",
    "准备中": "Подготовка",
    "准备继续聆听…": "Готов слушать дальше…",
    "发送中…": "Отправка…",
    "发送失败，文字已留在输入框": "Не удалось отправить; текст остался в поле ввода",
    "在听…点麦结束·长按退出": "Слушаю… нажмите на микрофон, чтобы закончить · удерживайте, чтобы выйти",
    "在听": "Слушаю",
    "已发送，等待回复…": "Отправлено, ждём ответа…",
    "已取消": "Отменено",
    "已开启；在对话页点输入栏麦克风开始语音对话；长按麦克风退出": "Включено; нажмите на микрофон в поле ввода в чате, чтобы начать голосовой диалог; удерживайте микрофон, чтобы выйти",
    "已打断，请说话": "Прервано, говорите",
    "等回复…点麦取消": "Ждём ответа… нажмите на микрофон, чтобы отменить",
    "当前环境不支持录音": "В этой среде запись звука не поддерживается",
    "待命": "Ожидание",
    "录音太短，请再说一次": "Запись слишком короткая, скажите ещё раз",
    "朗读中…": "Чтение…",
    "朗读中": "Чтение",
    "朗读中，点麦打断": "Чтение, нажмите на микрофон, чтобы прервать",
    "朗读失败：": "Ошибка озвучивания: ",
    "本轮回复失败：": "Ошибка ответа: ",
    "正在下载语音模型 ": "Загрузка голосовой модели ",
    "正在准备本地语音模型…": "Подготовка локальной голосовой модели…",
    "正在准备语音…": "Подготовка голоса…",
    "正在发送…": "Отправка…",
    "正在打开麦克风…": "Включение микрофона…",
    "没听清，请点麦克风再说一次": "Не расслышал, нажмите на микрофон и повторите",
    "没有听到说话": "Речь не обнаружена",
    "点麦克风继续": "Нажмите на микрофон, чтобы продолжить",
    "点麦克风说话": "Нажмите на микрофон, чтобы говорить",
    "点麦克风重试": "Нажмите на микрофон, чтобы повторить",
    "等待": "Ожидание",
    "等待回复…": "Ожидание ответа…",
    "系统朗读不可用": "Системное озвучивание недоступно",
    "识别": "Распознавание",
    "识别中…": "Распознавание…",
    "识别中…点麦取消": "Распознавание… нажмите на микрофон, чтобы отменить",
    "识别中": "Распознавание",
    "识别失败": "Ошибка распознавания",
    "识别成功，正在发送…": "Распознано, отправка…",
    "语音对话": "Голосовой диалог",
    "语音对话已开启，点输入栏麦克风说话；长按麦克风退出": "Голосовой диалог включён: нажмите на микрофон в поле ввода, чтобы говорить; удерживайте микрофон, чтобы выйти",
    "开启后，输入栏的麦克风会用来对话：说完自动提交，回复朗读，朗读中点麦克风可打断；长按麦克风退出": "Когда включено, микрофон в поле ввода используется для голосового диалога: речь отправляется автоматически, ответ озвучивается, нажатие на микрофон во время озвучивания прерывает его; удерживайте микрофон, чтобы выйти",
    "发送中…点麦取消": "Отправка… нажмите на микрофон, чтобы отменить",
    "语音模型下载失败": "Не удалось загрузить голосовую модель",
    "语音模型准备超时": "Подготовка голосовой модели не уложилась во время",
    "说话": "Говорите",
    "需要麦克风权限：请在系统设置里为本应用开启麦克风": "Нужно разрешение на микрофон: включите микрофон для этого приложения в системных настройках",
    "麦克风不可用：": "Микрофон недоступен: "
  });

    function voiceSleep(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
    function voiceFetchJson(path, options) {
      const init = Object.assign({ credentials: 'same-origin', cache: 'no-store' }, options || {});
      return fetch(VOICE_HUB_BASE + path, init).then(async function (res) {
        const text = await res.text();
        let data = null;
        try { data = text ? JSON.parse(text) : null; } catch (_) { data = null; }
        if (!res.ok) throw new Error((data && data.error) || ('HTTP ' + res.status));
        return data || {};
      });
    }
    function voiceCleanText(text) {
      let s = String(text || '');
      s = s.replace(/```[\s\S]*?```/g, ' ');
      s = s.replace(/`([^`]+)`/g, '$1');
      s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
      s = s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
      s = s.replace(/https?:\/\/\S+/g, ' 链接 ');
      s = s.replace(/^\s{0,3}#{1,6}\s+/gm, '');
      s = s.replace(/^\s*[-*+]\s+/gm, '');
      s = s.replace(/^\s*\d+[.)]\s+/gm, '');
      s = s.replace(/^\s*>\s?/gm, '');
      s = s.replace(/^\s*\|.*\|\s*$/gm, ' ');
      s = s.replace(/^\s*[-:| ]{3,}\s*$/gm, ' ');
      s = s.replace(/[*_~#]/g, '');
      s = s.replace(/\s+/g, ' ').trim();
      if (!s || /^[\p{P}\p{S}\s]+$/u.test(s)) return '';
      return s;
    }
    function voiceRms(data) {
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
      return Math.sqrt(sum / Math.max(1, data.length));
    }
    function voiceDownsample(chunks, rate) {
      let total = 0;
      for (const chunk of chunks) total += chunk.length;
      const merged = new Float32Array(total);
      let offset = 0;
      for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.length; }
      if (rate === 16000) return merged;
      const ratio = rate / 16000;
      const outLen = Math.floor(merged.length / ratio);
      const out = new Float32Array(outLen);
      for (let i = 0; i < outLen; i++) {
        const pos = i * ratio;
        const a = Math.floor(pos);
        const t = pos - a;
        const b = Math.min(a + 1, merged.length - 1);
        out[i] = merged[a] * (1 - t) + merged[b] * t;
      }
      return out;
    }
    function voiceEncodeWav(samples) {
      const buffer = new ArrayBuffer(44 + samples.length * 2);
      const view = new DataView(buffer);
      const writeStr = (offset, text) => { for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i)); };
      writeStr(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); writeStr(8, 'WAVE');
      writeStr(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
      view.setUint16(22, 1, true); view.setUint32(24, 16000, true); view.setUint32(28, 32000, true);
      view.setUint16(32, 2, true); view.setUint16(34, 16, true);
      writeStr(36, 'data'); view.setUint32(40, samples.length * 2, true);
      for (let i = 0; i < samples.length; i++) {
        const s = Math.max(-1, Math.min(1, samples[i]));
        view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      }
      return new Uint8Array(buffer);
    }
    function voiceBytesToBase64(bytes) {
      let binary = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
      }
      return btoa(binary);
    }
    function voiceTextOfMessage(content) {
      if (!Array.isArray(content)) return '';
      let out = '';
      for (const block of content) {
        if (block && block.type === 'text' && typeof block.text === 'string') out += block.text;
      }
      return out;
    }
    function voiceChatPrefLoad() {
      try { return window.localStorage.getItem(VOICE_CHAT_PREF_KEY) === '1'; } catch (e) { return false; }
    }
    function voiceChatPrefSave(enabled) {
      try { window.localStorage.setItem(VOICE_CHAT_PREF_KEY, enabled ? '1' : '0'); } catch (e) {}
    }

    // 模块级状态供设置页开关、会话绑定组件和输入栏麦克风共用；录音与朗读资源
    // 都归这个状态机管，组件卸载或关闭开关时统一回收。
    const voiceChat = (function () {
      const listeners = new Set();
      const initialEnabled = voiceChatPrefLoad();
      let state = {
        enabled: initialEnabled,
        phase: initialEnabled ? 'idle' : 'off',
        message: '',
        error: '',
        sessionId: '',
        sessionReady: false,
      };
      let epoch = 0;
      let sessionId = '';
      let inputActions = null;
      let bindTokens = new Set();
      let binding = null;
      let eventUnsub = null;
      let revision = -1;
      let rec = null;
      let sharedCtx = null;
      let ttsGen = 0;
      let speakChain = Promise.resolve();
      let ttsPending = 0;
      let ttsSent = 0;
      let ttsError = '';
      let ttsSeenSpeaking = false;
      let ttsLastSpeakingAt = 0;
      let lastEnqueueAt = 0;
      let pollTimer = null;
      let turnDone = true;
      let turnError = '';
      let delivered = false;
      let lineBuf = '';
      let inFence = false;
      let sawLive = false;
      let attemptId;
      let lastTurn;
      let blockIndex;
      let settled = false;
      let ignoredTurns = new Set();
      let modelReady = false;
      let triggerWatch = null;
      // 取消只在当前这一轮生效：roundSeq 让在途识别/提交失效，
      // suppressReplies 让等待阶段被取消的旧 turn 事件继续被丢弃。
      let roundSeq = 0;
      let suppressReplies = false;

      function triggerAnchors() {
        try {
          if (typeof document === 'undefined' || !document || typeof document.querySelectorAll !== 'function') return [];
          const list = document.querySelectorAll('[class*="_triggerAnchor"]');
          return list ? Array.from(list) : [];
        } catch (e) { return []; }
      }
      function syncTrigger() {
        const active = state.enabled && state.sessionReady;
        const label = active ? voiceChatTriggerLabel(state) : '';
        for (const anchor of triggerAnchors()) {
          try {
            if (!active) {
              anchor.removeAttribute('data-dsh-voice-chat');
              anchor.removeAttribute('data-dsh-voice-chat-label');
            } else {
              anchor.setAttribute('data-dsh-voice-chat', state.phase);
              if (label) anchor.setAttribute('data-dsh-voice-chat-label', label);
              else anchor.removeAttribute('data-dsh-voice-chat-label');
            }
          } catch (e) {}
        }
      }
      function watchTrigger() {
        if (state.enabled) {
          if (!triggerWatch) {
            triggerWatch = setInterval(syncTrigger, 800);
            if (triggerWatch && typeof triggerWatch.unref === 'function') triggerWatch.unref();
          }
        } else if (triggerWatch) {
          clearInterval(triggerWatch);
          triggerWatch = null;
        }
        syncTrigger();
      }

      function getState() { return state; }
      function subscribe(fn) { listeners.add(fn); return function () { listeners.delete(fn); }; }
      function setState(patch) {
        state = Object.assign({}, state, patch);
        for (const fn of Array.from(listeners)) { try { fn(state); } catch (_) {} }
        watchTrigger();
      }
      function report(nextPhase, message, error) {
        if (nextPhase !== 'off' && !state.enabled) return;
        setState({ phase: nextPhase, message: message || '', error: error || '' });
      }

      function stopTts() {
        ttsGen++;
        if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
        ttsPending = 0;
        ttsSent = 0;
        ttsSeenSpeaking = false;
        ttsLastSpeakingAt = 0;
        lastEnqueueAt = 0;
        ttsError = '';
        fetch(VOICE_HUB_BASE + '/api/tts/stop', { method: 'POST', credentials: 'same-origin' }).catch(function () {});
      }

      function detachEvents() {
        if (eventUnsub) { try { eventUnsub(); } catch (_) {} eventUnsub = null; }
        binding = null;
      }

      function attachEvents() {
        detachEvents();
        let b = null;
        try { b = VOICE_CHAT_CTX && VOICE_CHAT_CTX.sessions ? VOICE_CHAT_CTX.sessions.binding(sessionId) : null; } catch (_) { b = null; }
        if (!b || !b.eventSource) return false;
        binding = b;
        const events = b.eventSource;
        revision = events.getSnapshot().revision;
        const myEpoch = epoch;
        eventUnsub = events.subscribe(function () {
          if (!state.enabled || myEpoch !== epoch) return;
          const snap = events.getSnapshot();
          if (snap.revision === revision) return;
          const missed = snap.revision !== revision + 1;
          revision = snap.revision;
          const change = snap.change;
          if (missed || change.kind === 'replace') { resetReplyText(); return; }
          if (change.kind === 'prepend') return;
          if (change.kind === 'append') {
            for (const entry of change.entries || []) handleEntry(entry);
          } else if (change.kind === 'settle-assistant') {
            handleSettle(change);
          }
        });
        return true;
      }

      function resetReplyText() {
        lineBuf = '';
        inFence = false;
        sawLive = false;
        attemptId = undefined;
        blockIndex = undefined;
        settled = false;
      }

      function resetReplyState() {
        resetReplyText();
        lastTurn = undefined;
        turnDone = false;
        turnError = '';
        delivered = false;
        ttsPending = 0;
        ttsSent = 0;
        ttsError = '';
        ttsSeenSpeaking = false;
        ttsLastSpeakingAt = 0;
        lastEnqueueAt = 0;
        if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      }

      function queueSpeech(raw) {
        if (!state.enabled) return;
        const text = voiceCleanText(raw);
        if (!text) return;
        const g = ttsGen;
        ttsSent += 1;
        ttsPending += 1;
        ttsSeenSpeaking = false;
        ttsLastSpeakingAt = 0;
        lastEnqueueAt = Date.now();
        delivered = true;
        speakChain = speakChain.then(async function () {
          try {
            if (!state.enabled || g !== ttsGen) return;
            const res = await voiceFetchJson('/api/tts/speak', {
              method: 'POST', headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ text: text, queue: true }),
            });
            if (!res || !res.ok) throw new Error((res && res.error) || T('系统朗读不可用'));
          } catch (e) {
            if (g === ttsGen) ttsError = (e && e.message) || String(e);
          } finally {
            if (g === ttsGen) {
              ttsPending = Math.max(0, ttsPending - 1);
              lastEnqueueAt = Date.now();
            }
          }
        });
        if (!pollTimer) startPolling();
        if (state.phase !== 'speaking') report('speaking', T('朗读中…'));
      }

      function flushLine(force) {
        if (inFence) { lineBuf = ''; return; }
        let text = lineBuf;
        if (!force) {
          const chars = Array.from(text);
          let start = 0;
          for (let i = 0; i < chars.length; i++) {
            if (VOICE_SENTENCE_RE.test(chars[i]) || i - start + 1 >= 80) {
              queueSpeech(chars.slice(start, i + 1).join(''));
              start = i + 1;
            }
          }
          lineBuf = chars.slice(start).join('');
          return;
        }
        lineBuf = '';
        if (text) queueSpeech(text);
      }

      function feedText(delta) {
        if (!delta) return;
        for (const ch of delta) {
          if (ch === '\n') {
            const line = lineBuf; lineBuf = '';
            const t = line.trim();
            if (/^(```|~~~)/.test(t)) { inFence = !inFence; continue; }
            if (inFence) continue;
            if (t) queueSpeech(t);
            continue;
          }
          lineBuf += ch;
          if (!inFence && VOICE_SENTENCE_RE.test(ch)) {
            const trimmed = lineBuf.trimStart();
            // 代码围栏和表格行等整行再处理，避免把半行符号念出来。
            if (!/^(`|~|\|)/.test(trimmed)) {
              const text = lineBuf;
              lineBuf = '';
              queueSpeech(text);
            }
          }
        }
      }

      function handleEntry(entry) {
        const ev = entry && entry.event;
        if (!ev) return;
        if (entry.type === 'event') {
          const eventTurn = ev.data && ev.data.turn;
          if (suppressReplies) {
            if (eventTurn !== undefined) ignoredTurns.add(eventTurn);
            return;
          }
          if (eventTurn !== undefined && ignoredTurns.has(eventTurn)) return;
          if (ev.type === 'turn/start') {
            const turn = ev.data && ev.data.turn;
            if (turn !== undefined && turn !== lastTurn) {
              flushLine(true);
              resetReplyText();
              lastTurn = turn;
              turnDone = false; turnError = '';
              settled = false; sawLive = false;
            }
          } else if (ev.type === 'turn/end') {
            const turn = ev.data && ev.data.turn;
            const reason = ev.data && ev.data.reason;
            if (turn !== undefined && ignoredTurns.has(turn)) return;
            if (turn !== undefined) lastTurn = turn;
            turnDone = true;
            if (reason && reason.kind !== 'completed') {
              turnError = (reason.error && (reason.error.message || reason.error.code)) || (reason.kind || '');
            }
            flushLine(true);
            settled = true;
          }
          return;
        }
        if (entry.type !== 'transient' || ev.type !== 'assistant/live-chunk') return;
        const data = ev.data || {};
        const turn = data.turn;
        if (suppressReplies) {
          if (turn !== undefined) ignoredTurns.add(turn);
          return;
        }
        if (ignoredTurns.has(turn)) return;
        if (lastTurn !== undefined && lastTurn !== turn) {
          flushLine(true);
          resetReplyText();
          lastTurn = turn;
          turnDone = false; settled = false;
        }
        if (lastTurn === undefined) { lastTurn = turn; turnDone = false; }
        const aid = data.attemptId;
        if (attemptId !== undefined && attemptId !== aid) {
          flushLine(true);
          resetReplyText();
          lastTurn = turn; turnDone = false;
        }
        attemptId = aid;
        const chunk = data.chunk;
        if (!chunk || chunk.type !== 'text-delta' || typeof chunk.text !== 'string') return;
        sawLive = true;
        if (blockIndex !== undefined && blockIndex !== chunk.index) flushLine(true);
        blockIndex = chunk.index;
        feedText(chunk.text);
      }

      function handleSettle(change) {
        const final = change.entry && change.entry.event;
        if (!final || final.type !== 'assistant/message') return;
        const data = final.data || {};
        const turn = data.turn;
        if (suppressReplies) {
          if (turn !== undefined) ignoredTurns.add(turn);
          return;
        }
        if (turn !== undefined && ignoredTurns.has(turn)) return;
        if (attemptId !== undefined && change.attemptId !== attemptId && sawLive) return;
        if (!sawLive) {
          const text = voiceTextOfMessage(data.message && data.message.content);
          if (text) feedText(text);
        }
        flushLine(true);
        settled = true;
        attemptId = undefined;
        blockIndex = undefined;
      }

      function startPolling() {
        if (pollTimer) return;
        pollTimer = setInterval(async function () {
          if (!state.enabled) return;
          const myEpoch = epoch;
          const myTtsGen = ttsGen;
          let speaking = false;
          try {
            const st = await voiceFetchJson('/api/tts/status');
            speaking = !!(st && st.isSpeaking);
          } catch (_) { /* 状态查询失败不打断朗读 */ }
          if (!state.enabled || myEpoch !== epoch || myTtsGen !== ttsGen) return;
          const now = Date.now();
          if (speaking) { ttsSeenSpeaking = true; ttsLastSpeakingAt = now; }
          let running = false;
          try { running = !!(binding && binding.session && binding.session.getSnapshot().running); } catch (_) {}
          if (!(turnDone || (!running && settled))) return;
          if (ttsPending > 0) return;
          if (sawLive && !settled && !turnDone) return;
          if (ttsSent > 0) {
            if (ttsSeenSpeaking) {
              if (speaking) return;
              if (now - ttsLastSpeakingAt < 700) return;
            } else if (now - lastEnqueueAt < 3000) return;
          } else if (now - lastEnqueueAt < 400) return;
          finishSpeech();
        }, 350);
      }

      function finishSpeech() {
        if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
        ttsPending = 0; ttsSent = 0; ttsSeenSpeaking = false; ttsLastSpeakingAt = 0; lastEnqueueAt = 0;
        if (!state.enabled) return;
        if (ttsError) {
          const err = ttsError; ttsError = '';
          report('idle', T('点麦克风继续'), T('朗读失败：') + err);
          return;
        }
        if (turnError && !delivered) {
          report('idle', T('点麦克风继续'), T('本轮回复失败：') + turnError);
          return;
        }
        report('idle', T('准备继续聆听…'));
        const myEpoch = epoch;
        setTimeout(function () {
          if (!state.enabled || myEpoch !== epoch) return;
          if (state.phase !== 'idle') return;
          beginVoiceListening();
        }, 350);
      }

      async function ensureModel() {
        if (modelReady) return true;
        let st = await voiceFetchJson('/api/stt/status');
        if (st && st.phase === 'ready') { modelReady = true; return true; }
        report('preparing', T('正在准备本地语音模型…'));
        await voiceFetchJson('/api/stt/prepare', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
        for (let i = 0; i < 1800; i++) {
          await voiceSleep(800);
          if (!state.enabled) return false;
          st = await voiceFetchJson('/api/stt/status');
          if (st && st.phase === 'ready') { modelReady = true; return true; }
          if (st && st.phase === 'failed') throw new Error(st.error || T('语音模型下载失败'));
          const total = Number(st.totalBytes) || 0;
          const done = Number(st.completedBytes) || 0;
          const pct = total ? Math.floor(done / total * 100) : 0;
          const mb = (n) => (n / 1048576).toFixed(1);
          report('preparing', T('正在下载语音模型 ') + mb(done) + '/' + mb(total) + ' MB (' + pct + '%)');
        }
        throw new Error(T('语音模型准备超时'));
      }

      function destroyRecording(r) {
        if (!r) return;
        try { r.node.onaudioprocess = null; } catch (_) {}
        try { r.source.disconnect(); } catch (_) {}
        try { r.node.disconnect(); } catch (_) {}
        try { r.sink.disconnect(); } catch (_) {}
        try { r.stream.getTracks().forEach(function (track) { track.stop(); }); } catch (_) {}
      }

      function stopRecording(transcribe, reason) {
        const r = rec;
        if (!r || r.stopped) return;
        r.stopped = true;
        rec = null;
        destroyRecording(r);
        if (!state.enabled) return;
        if (!transcribe) {
          report('idle', reason || T('点麦克风说话'));
          return;
        }
        const samples = voiceDownsample(r.chunks, r.rate);
        if (samples.length < 4800) {
          report('idle', T('录音太短，请再说一次'));
          return;
        }
        const wav = voiceEncodeWav(samples);
        report('transcribing', T('识别中…'));
        const myEpoch = epoch;
        const myRound = roundSeq;
        (async function () {
          try {
            const res = await voiceFetchJson('/api/stt/transcribe', {
              method: 'POST', headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ audioBase64: voiceBytesToBase64(wav) }),
            });
            if (!state.enabled || myEpoch !== epoch || myRound !== roundSeq) return;
            if (!res || !res.ok) {
              if (res && res.code === 'model_not_ready') modelReady = false;
              throw new Error((res && res.error) || T('识别失败'));
            }
            const text = String(res.text || '').trim();
            if (!text) { report('idle', T('没听清，请点麦克风再说一次')); return; }
            report('sending', T('识别成功，正在发送…'));
            sendText(text);
          } catch (e) {
            if (!state.enabled || myEpoch !== epoch || myRound !== roundSeq) return;
            report('idle', T('识别失败'), (e && e.message) || String(e));
          }
        })();
      }

      async function startListening() {
        if (!state.enabled || rec) return;
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          report('idle', '', T('当前环境不支持录音'));
          return;
        }
        const myEpoch = epoch;
        report('listening', T('正在打开麦克风…'));
        try {
          if (!sharedCtx) {
            // 优先让浏览器直接以 16 kHz 采集并做抗混叠重采样，避免 48k→16k 线性插值混叠伤识别；
            // 个别 WebView 不接受指定采样率时退回默认采样率，由现有降采样兜底。
            try { sharedCtx = new AudioContextClass({ sampleRate: 16000 }); }
            catch (_) { sharedCtx = new AudioContextClass(); }
          }
          if (sharedCtx.state === 'suspended') { try { await sharedCtx.resume(); } catch (_) {} }
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
          if (!state.enabled || myEpoch !== epoch) { stream.getTracks().forEach(function (track) { track.stop(); }); return; }
          const source = sharedCtx.createMediaStreamSource(stream);
          const node = sharedCtx.createScriptProcessor
            ? sharedCtx.createScriptProcessor(4096, 1, 1)
            : sharedCtx.createJavaScriptNode(4096, 1, 1);
          const sink = sharedCtx.createGain();
          sink.gain.value = 0;
          source.connect(node);
          node.connect(sink);
          sink.connect(sharedCtx.destination);
          const now = Date.now();
          const r = {
            stream, source, node, sink, chunks: [], rate: sharedCtx.sampleRate || 48000,
            startedAt: now, stopped: false,
            vad: { noiseFloor: 0, speechStarted: false, silenceMs: 0, blockMs: 4096 / (sharedCtx.sampleRate || 48000) * 1000 },
          };
          rec = r;
          node.onaudioprocess = function (event) {
            if (r.stopped || !state.enabled || myEpoch !== epoch) return;
            const data = event.inputBuffer.getChannelData(0);
            r.chunks.push(new Float32Array(data));
            const rms = voiceRms(data);
            const at = Date.now();
            const v = r.vad;
            if (rms < 0.015) v.noiseFloor = v.noiseFloor === 0 ? rms : Math.min(v.noiseFloor, rms);
            const threshold = Math.max(0.018, v.noiseFloor * 3);
            if (rms > threshold) {
              v.speechStarted = true;
              v.lastSpeechAt = at;
              v.silenceMs = 0;
            } else if (v.speechStarted) {
              v.silenceMs += v.blockMs;
              if (v.silenceMs >= 900) { stopRecording(true); return; }
            }
            if (!v.speechStarted && at - r.startedAt > 15000) {
              stopRecording(false, T('没有听到说话'));
              return;
            }
            if (at - r.startedAt > 30000) stopRecording(true);
          };
          report('listening', T('在听…点麦结束·长按退出'));
        } catch (e) {
          if (!state.enabled || myEpoch !== epoch) return;
          const msg = (e && e.message) || String(e);
          const denied = /denied|permission|NotAllowed/i.test(msg);
          report('idle', '', denied ? T('需要麦克风权限：请在系统设置里为本应用开启麦克风') : T('麦克风不可用：') + msg);
        }
      }

      async function beginVoiceListening() {
        if (!state.enabled || rec) return;
        if (!state.sessionReady || !inputActions) { report('idle', '', T('会话还未就绪，请稍后再试')); return; }
        if (!binding && !attachEvents()) { report('idle', '', T('会话还未就绪，请稍后再试')); return; }
        try {
          const ok = await ensureModel();
          if (!ok || !state.enabled) return;
          await startListening();
        } catch (e) {
          if (!state.enabled) return;
          report('idle', T('点麦克风重试'), (e && e.message) || String(e));
        }
      }

      function sendText(text) {
        if (!state.enabled || !inputActions) return;
        resetReplyState();
        if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
        ttsGen++;
        if (!binding) attachEvents();
        const myEpoch = epoch;
        const myRound = roundSeq;
        try {
          inputActions.setDraft(text);
          setTimeout(function () {
            if (!state.enabled || myEpoch !== epoch || myRound !== roundSeq) return;
            try {
              suppressReplies = false;
              inputActions.submit();
              report('waiting', T('已发送，等待回复…'));
              startPolling();
              if (!binding) setTimeout(function () { if (state.enabled && myEpoch === epoch && myRound === roundSeq && !binding) attachEvents(); }, 200);
            } catch (e) {
              report('idle', T('发送失败，文字已留在输入框'), (e && e.message) || String(e));
            }
          }, 80);
        } catch (e) {
          report('idle', T('发送失败，文字已留在输入框'), (e && e.message) || String(e));
        }
      }

      function bargeIn() {
        if (!state.enabled) return;
        if (lastTurn !== undefined) ignoredTurns.add(lastTurn);
        stopTts();
        resetReplyText();
        turnDone = true;
        settled = true;
        report('idle', T('已打断，请说话'));
        startListening();
      }

      function cancelCurrentRound() {
        roundSeq++;
        if (state.phase === 'waiting') {
          suppressReplies = true;
          if (lastTurn !== undefined) ignoredTurns.add(lastTurn);
          stopTts();
          resetReplyState();
          turnDone = true;
          settled = true;
        }
        report('idle', T('已取消'));
      }

      function handleMic() {
        if (!state.enabled) return;
        if (!state.sessionReady || !inputActions) { report('idle', '', T('会话还未就绪，请稍后再试')); return; }
        if (state.phase === 'listening') { stopRecording(true); return; }
        if (state.phase === 'speaking') { bargeIn(); return; }
        if (state.phase === 'idle') { beginVoiceListening(); return; }
        if (state.phase === 'transcribing' || state.phase === 'sending' || state.phase === 'waiting') { cancelCurrentRound(); return; }
      }

      function stopActive() {
        epoch++;
        roundSeq++;
        suppressReplies = false;
        if (rec) { rec.stopped = true; destroyRecording(rec); rec = null; }
        stopTts();
        detachEvents();
        resetReplyState();
        if (sharedCtx) { try { sharedCtx.close(); } catch (_) {} sharedCtx = null; }
      }

      function setEnabled(next) {
        next = !!next;
        if (next === state.enabled) return;
        if (!next) {
          voiceChatPrefSave(false);
          stopActive();
          setState({ enabled: false, phase: 'off', message: '', error: '' });
          return;
        }
        voiceChatPrefSave(true);
        epoch++;
        ignoredTurns = new Set();
        resetReplyState();
        ttsGen++;
        setState({ enabled: true, phase: 'idle', message: '', error: '' });
        if (sessionId && inputActions && !binding) attachEvents();
      }

      function bindSession(nextSessionId, actions, token) {
        if (!nextSessionId || !actions) return;
        const bindToken = token || 'default';
        if (sessionId !== nextSessionId) bindTokens = new Set();
        bindTokens.add(bindToken);
        if (sessionId === nextSessionId) {
          inputActions = actions;
          if (!state.sessionReady) setState({ sessionId: sessionId, sessionReady: true });
          return;
        }
        if (sessionId) { stopActive(); resetReplyState(); }
        sessionId = nextSessionId;
        inputActions = actions;
        ignoredTurns = new Set();
        if (state.enabled) {
          epoch++;
          resetReplyState();
          attachEvents();
          setState({ sessionId: sessionId, sessionReady: true, phase: 'idle', message: '', error: '' });
        } else {
          setState({ sessionId: sessionId, sessionReady: true });
        }
      }

      function unbindSession(id, token) {
        if (!id || id !== sessionId) return;
        const bindToken = token || 'default';
        if (token) bindTokens.delete(bindToken);
        else bindTokens.clear();
        // 同一会话可能同时挂在 dock 与 input.overlay 两个 null 桥上，
        // 只卸掉其中一个时不能把会话上下文和资源一起清掉。
        if (bindTokens.size > 0) return;
        stopActive();
        resetReplyState();
        sessionId = '';
        inputActions = null;
        setState({ sessionId: '', sessionReady: false, phase: state.enabled ? 'idle' : 'off', message: '', error: '' });
      }

      function suspend() {
        if (!state.enabled) return;
        stopActive();
        resetReplyState();
        setState({ phase: 'idle', message: '', error: '' });
      }

      function resume() {
        if (!state.enabled || !sessionId || !inputActions) return;
        if (!binding) attachEvents();
      }

      return {
        getState: getState,
        subscribe: subscribe,
        setEnabled: setEnabled,
        bindSession: bindSession,
        unbindSession: unbindSession,
        mic: handleMic,
        canIntercept: function () { return state.enabled && state.sessionReady; },
        suspend: suspend,
        resume: resume,
      };
    })();

    // 输入栏麦克风是内核听写插件的按钮（span[class*="_triggerAnchor"] 里的 button）。
    // 在 document 捕获阶段命中它并拦掉，避免内核的听写 onClick 一起启动；
    // 只看结构不认文案，多语言下也能命中。
    function voiceChatTriggerButton(target) {
      if (!target || typeof target.closest !== 'function') return null;
      let button = null;
      try { button = target.closest('button'); } catch (e) { button = null; }
      if (!button) return null;
      let anchor = null;
      try { anchor = button.closest('[class*="_triggerAnchor"]'); } catch (e) { anchor = null; }
      if (!anchor) return null;
      if (button.disabled) return null;
      return button;
    }
    const VOICE_CHAT_LONG_PRESS_MS = 600;
    let voiceChatLongPressTimer = null;
    let voiceChatLongPressButton = null;
    let voiceChatSwallowedButton = null;
    let voiceChatSwallowTimer = null;

    function clearVoiceChatSwallow() {
      voiceChatSwallowedButton = null;
      if (voiceChatSwallowTimer) { clearTimeout(voiceChatSwallowTimer); voiceChatSwallowTimer = null; }
    }
    function cancelVoiceChatLongPress() {
      if (voiceChatLongPressTimer) { clearTimeout(voiceChatLongPressTimer); voiceChatLongPressTimer = null; }
      voiceChatLongPressButton = null;
    }
    function voiceChatPointerDown(event) {
      const button = voiceChatTriggerButton(event && event.target);
      if (!button) return;
      // 新的一次按下代表上一段手势已经结束，清掉还没被 click 消费的吞点击标记。
      clearVoiceChatSwallow();
      if (!voiceChat.canIntercept()) return;
      if (event && typeof event.button === 'number' && event.button !== 0) return;
      cancelVoiceChatLongPress();
      voiceChatLongPressButton = button;
      voiceChatLongPressTimer = setTimeout(function () {
        voiceChatLongPressTimer = null;
        if (voiceChatLongPressButton !== button) return;
        voiceChatLongPressButton = null;
        if (!voiceChat.canIntercept()) return;
        // 手指抬起后浏览器仍会补发一次 click；先标记它，避免退出语音对话后又被官方听写接走。
        voiceChatSwallowedButton = button;
        voiceChatSwallowTimer = setTimeout(clearVoiceChatSwallow, 1500);
        voiceChat.setEnabled(false);
      }, VOICE_CHAT_LONG_PRESS_MS);
    }
    function voiceChatPointerEnd(event) {
      if (event && event.type === 'pointerleave' && voiceChatLongPressButton) {
        const target = event.target;
        const related = event.relatedTarget;
        try {
          if (related && target && typeof target.closest === 'function' && target.closest('button') === voiceChatLongPressButton) {
            const stillInside = related === voiceChatLongPressButton || (typeof voiceChatLongPressButton.contains === 'function' && voiceChatLongPressButton.contains(related));
            if (stillInside) return;
          }
        } catch (_) {}
      }
      cancelVoiceChatLongPress();
    }
    function voiceChatInterceptClick(event) {
      const button = voiceChatTriggerButton(event && event.target);
      if (voiceChatSwallowedButton && button === voiceChatSwallowedButton) {
        clearVoiceChatSwallow();
        if (event && event.preventDefault) event.preventDefault();
        if (event && event.stopPropagation) event.stopPropagation();
        if (event && event.stopImmediatePropagation) event.stopImmediatePropagation();
        return true;
      }
      if (!voiceChat.canIntercept()) return false;
      if (!button) return false;
      if (event && event.preventDefault) event.preventDefault();
      if (event && event.stopPropagation) event.stopPropagation();
      if (event && event.stopImmediatePropagation) event.stopImmediatePropagation();
      voiceChat.mic();
      return true;
    }

    if (typeof document !== 'undefined' && document && typeof document.addEventListener === 'function') {
      document.addEventListener('pointerdown', voiceChatPointerDown, true);
      document.addEventListener('pointerup', voiceChatPointerEnd, true);
      document.addEventListener('pointercancel', voiceChatPointerEnd, true);
      document.addEventListener('pointerleave', voiceChatPointerEnd, true);
      document.addEventListener('click', voiceChatInterceptClick, true);
      document.addEventListener('visibilitychange', function () {
        try {
          if (document.hidden) voiceChat.suspend();
          else voiceChat.resume();
        } catch (e) {}
      });
    }

    function voiceChatShortStatus(vs) {
      if (!vs || !vs.enabled) return '';
      if (vs.error) return (vs.message ? vs.message + '：' : '') + vs.error;
      switch (vs.phase) {
        case 'idle': return T('待命');
        case 'preparing': return vs.message || T('准备中');
        case 'listening': return T('在听');
        case 'transcribing': return T('识别中');
        case 'sending': return T('识别');
        case 'waiting': return T('等待');
        case 'speaking': return T('朗读');
        default: return '';
      }
    }
    function voiceChatDetail(vs) {
      if (!vs || !vs.enabled) return '';
      if (vs.error) return (vs.message ? vs.message + '：' : '') + vs.error;
      if (vs.message) return vs.message;
      return voiceChatShortStatus(vs);
    }
    function voiceChatTriggerLabel(vs) {
      if (!vs || !vs.enabled) return '';
      if (vs.error) return (vs.message ? vs.message + '：' : '') + vs.error;
      switch (vs.phase) {
        case 'preparing': return vs.message || T('准备中…');
        case 'listening': return T('在听…点麦结束·长按退出');
        case 'transcribing': return T('识别中…点麦取消');
        case 'sending': return T('发送中…点麦取消');
        case 'waiting': return T('等回复…点麦取消');
        case 'speaking': return T('朗读中，点麦打断');
        case 'idle': return vs.message || '';
        default: return '';
      }
    }

    function useVoiceChatState() {
      const [value, setValue] = react.useState(function () { return voiceChat.getState(); });
      react.useEffect(function () {
        const listener = function (next) { setValue(next); };
        const off = voiceChat.subscribe(listener);
        setValue(voiceChat.getState());
        return function () { off(); };
      }, []);
      return value;
    }

    let voiceChatBridgeSeq = 0;
    function VoiceChatSessionBridge(props) {
      const sessionId = props && props.sessionId;
      const inputActions = props && props.inputActions;
      const tokenRef = react.useRef('');
      if (!tokenRef.current) tokenRef.current = 'voice-chat-bridge-' + (++voiceChatBridgeSeq);
      react.useEffect(function () {
        if (!sessionId || !inputActions) return undefined;
        voiceChat.bindSession(sessionId, inputActions, tokenRef.current);
        return function () { voiceChat.unbindSession(sessionId, tokenRef.current); };
      }, [sessionId, inputActions]);
      // 对话栏/输入栏只借这个组件拿当前会话的 sessionId / inputActions，绝不渲染可见元素。
      return null;
    }

    function VoiceChatSettingsCard() {
      const vs = useVoiceChatState();
      const on = !!vs.enabled;
      const detail = voiceChatDetail(vs);
      let desc;
      if (!on) desc = T('开启后，输入栏的麦克风会用来对话：说完自动提交，回复朗读，朗读中点麦克风可打断；长按麦克风退出');
      else if (!vs.sessionReady) desc = T('已开启；在对话页点输入栏麦克风开始语音对话；长按麦克风退出');
      else desc = T('语音对话已开启，点输入栏麦克风说话；长按麦克风退出') + (detail ? ' · ' + detail : '');
      return jsx('div', { className: 'card', children: jsx(PRow, {
        icon: 'mic', title: T('语音对话'), desc: desc,
        right: jsx('input', {
          type: 'checkbox', className: 'switch', checked: on, 'aria-label': T('语音对话'),
          onChange: function (e) { voiceChat.setEnabled(!!(e && e.target && e.target.checked)); },
        }),
      }) });
    }

    const VOICE_CHAT_CSS_ID = 'dsh-android-console/voice-chat-v1.css';
    const VOICE_CHAT_CSS = [
      // 听写按钮是内核插件的结构（span[class*="_triggerAnchor"] 包着按钮），
      // 只通过属性挂状态和徽标，不往它的 DOM 里插节点，也不占输入框布局。
      '[class*="_triggerAnchor"]{position:relative}',
      '[class*="_triggerAnchor"][data-dsh-voice-chat="idle"] button{box-shadow:0 0 0 2px rgba(77,107,254,.34)}',
      '[class*="_triggerAnchor"][data-dsh-voice-chat="listening"] button{background:var(--dsw-alias-state-business-primary,#4d6bfe);color:#fff;box-shadow:0 0 0 3px rgba(77,107,254,.28);animation:dshVoicePulse 1.4s ease-in-out infinite}',
      '[class*="_triggerAnchor"][data-dsh-voice-chat="speaking"] button{background:var(--dsw-alias-state-error-primary,#ff6b6b);color:#fff;box-shadow:0 0 0 3px rgba(255,107,107,.28);animation:dshVoicePulse 1.4s ease-in-out infinite}',
      '[class*="_triggerAnchor"][data-dsh-voice-chat="preparing"] button,[class*="_triggerAnchor"][data-dsh-voice-chat="transcribing"] button,[class*="_triggerAnchor"][data-dsh-voice-chat="sending"] button,[class*="_triggerAnchor"][data-dsh-voice-chat="waiting"] button{opacity:.62}',
      // ::after 的收缩宽度受锚点（约 28px 宽）剩余空间限制，left:50% 会把中文一行挤成一个字；
      // 用 max-content 按内容占宽、right:0 贴右缘向左展开，并用 max-width 兜底换行。
      '[class*="_triggerAnchor"][data-dsh-voice-chat-label]::after{content:attr(data-dsh-voice-chat-label);position:absolute;right:0;bottom:calc(100% + 10px);width:max-content;max-width:min(72vw,280px);padding:4px 10px;border-radius:12px;background:rgba(17,20,28,.88);color:#fff;font-size:11px;line-height:16px;text-align:left;white-space:normal;overflow-wrap:anywhere;pointer-events:none;z-index:60;box-shadow:0 4px 12px rgba(0,0,0,.28)}',
      '@keyframes dshVoicePulse{0%,100%{box-shadow:0 0 0 0 rgba(77,107,254,.36)}50%{box-shadow:0 0 0 8px rgba(77,107,254,0)}}',
      '@media (prefers-reduced-motion:reduce){[class*="_triggerAnchor"][data-dsh-voice-chat="listening"] button,[class*="_triggerAnchor"][data-dsh-voice-chat="speaking"] button{animation:none}}',
    ].join('');
    function ensureVoiceChatCss() {
      try {
        if (document.querySelector('style[data-plugin-css="' + VOICE_CHAT_CSS_ID + '"]') !== null) return;
        const tag = document.createElement('style');
        tag.dataset.plugin = 'dsh-android-console';
        tag.dataset.pluginCss = VOICE_CHAT_CSS_ID;
        tag.textContent = VOICE_CHAT_CSS;
        document.head.appendChild(tag);
      } catch (e) { /* 样式失败不该拖垮整页 */ }
    }

    const inject = ['slots', 'sessions', 'locale'];

    /**
     * 「文档预览」设置页 —— 按需安装 LibreOffice 引擎。
     *
     * 引擎（解压后 ~150MB）不随安装包分发：没有它 docx/xlsx/pptx 预览会失败，
     * 但其它功能完全不受影响。宿主侧插件 dsh-office-kit 提供两条路由，
     * 这里只负责显示状态和触发下载；装好即生效（office-to-pdf 失败时会重建 converter）。
     */
    function OfficeKitSection() {
      const [state, setState] = react.useState(null);
      const [note, setNote] = react.useState('');
      const [starting, setStarting] = react.useState(false);
      const [reload, setReload] = react.useState(0);
      react.useEffect(() => {
        let alive = true;
        const load = () => {
          fetch('/dsh-office-kit/status', { credentials: 'same-origin', cache: 'no-store' })
            .then((response) => response.json())
            .then((data) => { if (alive) setState(data); })
            .catch((error) => { if (alive) setNote(T("读不到安装状态：") + (error && error.message || error)); });
        };
        load();
        const timer = setInterval(load, 1200);
        return () => { alive = false; clearInterval(timer); };
      }, [reload]);
      const start = () => {
        setStarting(true); setNote('');
        fetch('/dsh-office-kit/install', { method: 'POST', credentials: 'same-origin' })
          .then((response) => response.json())
          .then((data) => { setState(data); setReload((n) => n + 1); })
          .catch((error) => setNote(T("启动下载失败：") + (error && error.message || error)));
        setTimeout(() => setStarting(false), 800);
      };
      const fmt = (bytes) => {
        const value = Number(bytes) || 0;
        if (value >= 1024 * 1024 * 1024) return (value / 1024 / 1024 / 1024).toFixed(2) + ' GB';
        if (value >= 1024 * 1024) return (value / 1024 / 1024).toFixed(0) + ' MB';
        if (value >= 1024) return (value / 1024).toFixed(0) + ' KB';
        return value + ' B';
      };
      const phase = state && state.phase || 'idle';
      const busy = phase === 'downloading' || phase === 'extracting';
      const pct = state && state.total > 0 ? Math.min(99, Math.floor(state.received * 100 / state.total)) : 0;
      let line, tone;
      if (!state) { line = T("正在读取…"); tone = 'var(--dsw-alias-label-secondary, #888)'; }
      else if (state.installed) { line = T("已安装 v") + state.version + T("（占用 ") + fmt(state.bytesOnDisk) + '）'; tone = '#2e7d32'; }
      else if (phase === 'downloading') { line = T("正在下载 ") + (state.total > 0 ? pct + '%（' + fmt(state.received) + ' / ' + fmt(state.total) + '）' : fmt(state.received)); tone = 'var(--dsw-alias-label-secondary, #888)'; }
      else if (phase === 'extracting') { line = T("正在解压…"); tone = 'var(--dsw-alias-label-secondary, #888)'; }
      else if (phase === 'error') { line = T("安装失败：") + (state.error || T("未知错误")); tone = '#c62828'; }
      else { line = T("未安装"); tone = 'var(--dsw-alias-label-secondary, #888)'; }
      const installed = !!(state && state.installed);
      const pill = !state ? T("正在读取…") : installed ? (T("已安装 v") + state.version) : phase === 'downloading' ? (T("下载中 ") + pct + '%') : phase === 'extracting' ? T("正在解压…") : phase === 'error' ? T("安装失败") : T("未安装");
      const meta = !state ? '' : installed ? (T("占用本地空间约 ") + fmt(state.bytesOnDisk) + T(" · 装好立即生效，不用重启")) : phase === 'downloading' ? (state.total > 0 ? fmt(state.received) + ' / ' + fmt(state.total) : fmt(state.received)) : phase === 'extracting' ? T("正在解压…") : phase === 'error' ? (state.error || T("未知错误")) : T("下载约 48MB，解压后约 150MB");
      return jsx('div', { className: 'ctl-v2', children: jsxs('div', { className: 'card pad', children: [
        jsxs('div', { className: 'office-head', children: [
          jsx('span', { className: 'ico lg', children: jsx(PIc, { name: 'doc', size: 22 }) }),
          jsxs('span', { className: 'row-copy', children: [
            jsx('span', { className: 'eyebrow', children: T("预览引擎") }),
            jsx('span', { className: 'office-name', children: 'LibreOffice WASM' }),
            jsx('span', { className: 'row-desc', children: T("docx / xlsx / pptx 的页面预览") }),
          ] }),
          jsx('span', { className: 'pill' + (installed ? ' ok' : ''), children: pill }),
        ] }),
        meta ? jsx('div', { className: 'office-meta', children: meta }) : null,
        jsx('div', { className: 'about-actions', children: (!busy && (installed || !state || phase === 'error' || phase === 'idle')) ? jsx('button', {
          type: 'button', className: 'btn sm', disabled: starting,
          onClick: start,
          children: starting ? T("正在启动…") : installed ? T("重新安装") : T("下载并安装（约 48MB）"),
        }) : null }),
        note ? jsx('p', { className: 'hint', role: 'alert', children: note }) : null,
        jsx('p', { className: 'hint', children: T("它不随安装包分发，用到再装（下载约 48MB）。不装只影响这几种文档的预览，其它功能不受影响。") }),
      ] }) });
    }

    // ---------------------------------------------------------------- 大肥鱼桌宠
    // 参考 dsh-pet 的做法（fixed + pointer-events:none 的壳 + 只有宠物本体接收触摸 +
    // touch-action:none + 拖拽/点按分开判定），但**不搬它的素材与实现**：
    // 这里是一只自绘的圆胖 3D 大肥鱼（渐变高光 + 软阴影 + 厨师帽），几 KB，没有 webm/Electron/宿主轮询。
    // 只挂在 shell.overlay 与 settings.section 两个官方槽上，不碰会话与输入框。
    const PET_STORE_KEY = 'dsh-whale-pet.prefs.v1';
    const PET_GREET_KEY = 'dsh-whale-pet.greeted.v1';
    const PET_SIZES = { small: 88, medium: 112, large: 140 };
    const PET_LINES = [
      T("我在。"),
      T("别戳，痒。"),
      T("慢慢来，不着急。"),
      T("写完这段就歇会儿。"),
      T("今天也一起加油。"),
      T("记得喝水。"),
      T("这个 bug 会怕你的。"),
      T("摸鱼也是正经事。"),
      T("嗯……让我想想。"),
      T("你忙，我就在旁边。"),
    ];
    const PET_CSS_ID = 'dsh-android-console/whale-pet-v2.css';
    const PET_CSS = [
      '.dsh-whale-root{position:fixed;left:0;top:0;z-index:45;pointer-events:none;user-select:none;-webkit-user-select:none;will-change:transform}',
      '.dsh-whale-root.is-snapping{transition:transform .22s cubic-bezier(.2,.8,.2,1)}',
      '.dsh-whale-hit{position:relative;display:block;width:100%;height:100%;pointer-events:auto;touch-action:none;cursor:grab;outline:none;-webkit-tap-highlight-color:transparent}',
      '.dsh-whale-hit:active,.dsh-whale-root.is-dragging .dsh-whale-hit{cursor:grabbing}',
      '.dsh-whale-art{position:relative;display:block;width:100%;height:100%;transform-origin:50% 100%}',
      '.dsh-whale-art svg{display:block;width:100%;height:100%;overflow:visible;transform-origin:50% 100%;filter:drop-shadow(0 8px 12px rgba(20,35,100,.22))}',
      '.dsh-whale-art svg{animation:dshWhaleFloat 4.2s ease-in-out infinite}',
      '.dsh-whale-root.is-dragging .dsh-whale-art svg{animation:none}',
      '.dsh-whale-art.is-poking{animation:dshWhalePoke .55s cubic-bezier(.2,1.6,.4,1)}',
      '.dsh-whale-art .whale-tail{transform-box:fill-box;transform-origin:100% 50%;animation:dshWhaleTail 3.4s ease-in-out infinite}',
      '.dsh-whale-art .whale-gloss{animation:dshWhaleGloss 5.2s ease-in-out infinite}',
      '.dsh-whale-art .whale-hat{transform-box:fill-box;transform-origin:50% 100%;animation:dshWhaleHat 5.2s ease-in-out infinite}',
      '.dsh-whale-bubble{position:absolute;bottom:calc(100% - 2px);max-width:min(190px,calc(100vw - 28px));box-sizing:border-box;padding:8px 11px;border-radius:12px;background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#1b1b1f);border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.12));box-shadow:0 8px 24px rgba(15,23,42,.18);font-size:12.5px;line-height:1.45;white-space:normal;pointer-events:none;z-index:2;animation:dshWhaleBubbleIn .16s ease-out}',
      '.dsh-whale-bubble:after{content:"";position:absolute;top:100%;width:0;height:0;border:5px solid transparent;border-top-color:var(--dsw-alias-bg-layer-1,#fff);filter:drop-shadow(0 1px 0 var(--dsw-alias-border-l2,rgba(0,0,0,.12)))}',
      '.dsh-whale-root[data-side="right"] .dsh-whale-bubble{right:2px}',
      '.dsh-whale-root[data-side="right"] .dsh-whale-bubble:after{right:18px}',
      '.dsh-whale-root[data-side="left"] .dsh-whale-bubble{left:2px}',
      '.dsh-whale-root[data-side="left"] .dsh-whale-bubble:after{left:18px}',
      '.dsh-whale-root.is-flipped .dsh-whale-bubble{bottom:auto;top:calc(100% - 2px)}',
      '.dsh-whale-root.is-flipped .dsh-whale-bubble:after{top:auto;bottom:100%;border-top-color:transparent;border-bottom-color:var(--dsw-alias-bg-layer-1,#fff);filter:drop-shadow(0 -1px 0 var(--dsw-alias-border-l2,rgba(0,0,0,.12)))}',
      '.dsh-whale-hit:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#4f6ef7);outline-offset:3px;border-radius:12px}',
      '.dsh-whale-hearts{position:absolute;left:58%;top:12%;width:0;height:0;pointer-events:none;z-index:3}',
      '.dsh-whale-heart{position:absolute;left:0;top:0;color:#ff7d9c;font-size:11px;line-height:1;text-shadow:0 1px 2px rgba(0,0,0,.12);animation:dshWhaleHeart .9s ease-out forwards}',
      '.dsh-whale-heart.h1{animation-delay:.06s}',
      '.dsh-whale-heart.h2{animation-delay:.12s}',
      '@keyframes dshWhaleFloat{0%,100%{transform:translateY(0) scale(1,1)}50%{transform:translateY(-3px) scale(1.012,.988)}}',
      '@keyframes dshWhaleTail{0%,100%{transform:rotate(-3deg)}50%{transform:rotate(7deg)}}',
      '@keyframes dshWhaleGloss{0%,100%{opacity:.31}50%{opacity:.42}}',
      '@keyframes dshWhaleHat{0%,100%{transform:rotate(-1.1deg)}50%{transform:rotate(1.1deg)}}',
      '@keyframes dshWhalePoke{0%{transform:scale(1)}35%{transform:scale(1.08,.92)}65%{transform:scale(.97,1.04)}100%{transform:scale(1)}}',
      '@keyframes dshWhaleBubbleIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}',
      '@keyframes dshWhaleHeart{0%{opacity:1;transform:translate(0,0) scale(.8)}100%{opacity:0;transform:translate(var(--hx,10px),-26px) scale(1.15)}}',
      '@media (prefers-reduced-motion:reduce){.dsh-whale-art svg,.dsh-whale-art .whale-tail,.dsh-whale-art .whale-hat,.dsh-whale-art .whale-gloss,.dsh-whale-heart{animation:none!important}}',
      ".ctl-pet-hero{display:flex;align-items:center;gap:12px;margin:0;padding:12px 0 10px;border-bottom:.5px solid var(--dsw-alias-border-l2)}",
      ".ctl-pet-avatar{flex:none;width:54px;height:54px;display:flex;align-items:center;justify-content:center;border-radius:14px;background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.04));border:.5px solid var(--dsw-alias-border-l2)}",
      ".ctl-pet-avatar img{width:50px;height:50px;object-fit:contain}",
      ".ctl-pet-main{min-width:0;flex:1;display:flex;flex-direction:column;gap:3px}",
      ".ctl-pet-name-row{display:flex;align-items:center;gap:7px;flex-wrap:wrap}",
      ".ctl-pet-name{font-size:16px;line-height:22px;font-weight:600;color:var(--dsw-alias-label-primary)}",
      ".ctl-pet-tag{font-size:10px;line-height:15px;padding:0 6px;border-radius:4px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.08))}",
      ".ctl-pet-status{display:inline-flex;align-items:center;gap:4px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}",
      ".ctl-pet-status:before{content:'';width:6px;height:6px;border-radius:50%;background:currentColor}",
      ".ctl-pet-status.ctl-pet-ok{color:var(--dsw-alias-state-business-primary,#16a34a)}",
      ".ctl-pet-status.ctl-pet-bad{color:var(--dsw-alias-state-error-primary,#dc2626)}",
      ".ctl-pet-desc{font-size:12px;line-height:17px;color:var(--dsw-alias-label-secondary)}",
      ".ctl-pet-tips{display:flex;flex-wrap:wrap;gap:6px;margin-top:1px;color:var(--dsw-alias-label-tertiary)}",
      ".ctl-pet-tip{font-size:11px;line-height:16px}",
      ".ctl-pet-tip+.ctl-pet-tip:before{content:'·';margin-right:6px;color:var(--dsw-alias-label-tertiary)}",
      ".ctl-pet-actions{display:flex;flex-wrap:wrap;gap:8px}",
      ".ctl-pet-feedback{margin:10px 0 2px;padding:9px 11px;border-radius:8px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,0.06))}",
      ".ctl-pet-feedback-bad{color:var(--dsw-alias-state-error-primary,#e5484d);background:rgba(229,72,77,.1)}",
      ".ctl-pet-actions button{transition:transform .12s ease,filter .12s ease}",
      ".ctl-pet-actions button:active:not(:disabled){transform:scale(.93);filter:brightness(.9)}",
      ".ctl-pet-actions button:disabled{opacity:.65;cursor:default}",
      "@media (max-width:420px){.ctl-pet-avatar{width:48px;height:48px}.ctl-pet-avatar img{width:44px;height:44px}.ctl-pet-hero{gap:10px}}",
      "@media (prefers-reduced-motion:reduce){.ctl-pet-avatar img{animation:none}}"
    ].join('');

    function ensurePetCss() {
      try {
        if (document.querySelector('style[data-plugin-css="' + PET_CSS_ID + '"]') !== null) return;
        const tag = document.createElement('style');
        tag.dataset.plugin = 'dsh-android-console';
        tag.dataset.pluginCss = PET_CSS_ID;
        tag.textContent = PET_CSS;
        document.head.appendChild(tag);
      } catch (e) { /* 样式失败不该拖垮整页 */ }
    }

const PET_SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 250 250\" preserveAspectRatio=\"xMidYMid meet\" aria-hidden=\"true\" focusable=\"false\"><image x=\"0\" y=\"0\" width=\"250\" height=\"250\" href=\"data:image/png;base64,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QdRGKdp0vauE14sMpDDeDkrcEs1mM/rLts3mlgP9XWGPffoVLEa2MW1WmUMRu2TcVhGWlaALmhXF+KTS22aMNQi+VfLMFG1jlX51kpBcoeDc1pWojINJHt4wOepe+3ioCw6HwiX78X4Uj5sLdShOC4CeO9MnV94naHaZkgRs1WUS9hjKXcNk+rpNr7PHQRC4w54eZSq56TMBgXD3iJDfFL3Spnz2qadycOdAz+0vY7/66VdYz4t4UGlw8tfkpLlpIC+YjBWUoay41kXvtytVJpAXksJStAjMNvlvh75aXf9uiXharFKcxzXxgmvpDKU8YvsBxdE+Z4wuusVV+SCUzvTrSfIhU8qXBrgc0FduEHIloqBaCrsBl3veLgH6QE7Hc6Dn9ldD9xWWu8CKvdusVQ9RosWsoIfFiRKaLGIsIIgTIxAYMtNgBFNhBEhuXYWKYyB5wZKRZNIUSgWRUhYtDxT1S7O3I10Vkk+vymKdiL0NKtyakOu9a6pdPakI0DL/9HOg5/aDuSiwo03AV7/zLSgtP6K4+RXN1PVDMq8Zzy233HLLLbfccsstt9xyyy233HLLLbfccsstt9xyyy233HLLLbfccsstt9xyyy233HLLLbfccsstt9xyyy233HLLLbfccsstt9xyyy233HLLLbfccsstt9xyyy233HLLLbfccsstt9xyyy233HLLLbfccsstt9xyyy233HLLLbfccsstt9xyyy233HLLLbfccsvtr8b+D94AOF/xIjIlAAAAAElFTkSuQmCC\"/></svg>";

    // 设置页头像直接复用 PET_SVG 里那张立绘，不再往 JS 里塞第二份 base64。
    const PET_ART_URI = (() => {
      try {
        const m = PET_SVG.match(/data:image\/png;base64,[A-Za-z0-9+/=]+/);
        return m ? m[0] : '';
      } catch (e) { return ''; }
    })();

    function petDefaults() { return { enabled: true, size: 'medium', x: null, y: null }; }
    function petLoad() {
      try {
        const raw = window.localStorage.getItem(PET_STORE_KEY);
        if (!raw) return petDefaults();
        const obj = JSON.parse(raw);
        if (!obj || typeof obj !== 'object') return petDefaults();
        return {
          enabled: obj.enabled !== false,
          size: Object.prototype.hasOwnProperty.call(PET_SIZES, obj.size) ? obj.size : 'medium',
          x: Number.isFinite(obj.x) ? obj.x : null,
          y: Number.isFinite(obj.y) ? obj.y : null,
        };
      } catch (e) { return petDefaults(); }
    }
    let petPrefs = petLoad();
    const petWatchers = new Set();
    function petSave(next) {
      petPrefs = next;
      try { window.localStorage.setItem(PET_STORE_KEY, JSON.stringify(next)); } catch (e) {}
      petWatchers.forEach((fn) => { try { fn(next); } catch (e) {} });
    }
    function petSet(patch) { petSave(Object.assign({}, petPrefs, patch)); }
    function usePetPrefs() {
      const [value, setValue] = react.useState(petPrefs);
      react.useEffect(() => {
        const fn = (next) => setValue(next);
        petWatchers.add(fn);
        setValue(petPrefs);
        return () => { petWatchers.delete(fn); };
      }, []);
      return value;
    }

    /** 把宠物框限制在视口内；视口比宠物还小时贴左上角，绝不让它跑到屏幕外。 */
    function petClamp(x, y, w, h, vw, vh) {
      const maxX = Math.max(4, vw - w - 4);
      const maxY = Math.max(4, vh - h - 4);
      return { x: Math.min(Math.max(4, x), maxX), y: Math.min(Math.max(4, y), maxY) };
    }
    /** 松手后吸附到最近的一侧（只吸左右，不吸上下），像贴边的小挂件。 */
    function petSnapX(x, w, vw) {
      const right = Math.max(8, vw - w - 8);
      return (x + w / 2) < vw / 2 ? 8 : right;
    }
    /** 随机一句台词，避免连续两次一样。 */
    function petLine(last) {
      const pool = PET_LINES.filter((line) => line !== last);
      return pool[Math.floor(Math.random() * pool.length)] || PET_LINES[0];
    }

    let PetBoundary = null;
    if (ReactComponent !== null) {
      PetBoundary = class PetBoundary extends ReactComponent {
        constructor(props) { super(props); this.state = { error: null }; }
        static getDerivedStateFromError(error) { return { error: error }; }
        componentDidCatch(error) { try { console.warn('[dsh-whale-pet]', error); } catch (e) {} }
        render() { return this.state.error ? null : this.props.children; }
      };
    }

    function WhalePet() {
      const prefs = usePetPrefs();
      const size = PET_SIZES[prefs.size] || PET_SIZES.medium;
      const height = size;
      const [pos, setPos] = react.useState(null);
      const posRef = react.useRef(null);
      const [dragging, setDragging] = react.useState(false);
      const [snapping, setSnapping] = react.useState(false);
      const [poking, setPoking] = react.useState(0);
      const [bubble, setBubble] = react.useState(null);
      const dragRef = react.useRef(null);
      const aliveRef = react.useRef(true);
      const bubbleTimer = react.useRef(null);
      const snapTimer = react.useRef(null);
      const lastLine = react.useRef('');

      react.useEffect(() => () => {
        aliveRef.current = false;
        clearTimeout(bubbleTimer.current);
        clearTimeout(snapTimer.current);
      }, []);

      // 初始位置：优先用户拖过的位置；没有就落在右下角、输入框上方。
      react.useEffect(() => {
        if (!prefs.enabled) return;
        const vw = window.innerWidth || 360;
        const vh = window.innerHeight || 720;
        const saved = (Number.isFinite(prefs.x) && Number.isFinite(prefs.y))
          ? { x: prefs.x, y: prefs.y }
          : { x: vw - size - 16, y: vh - height - 120 };
        const next = petClamp(saved.x, saved.y, size, height, vw, vh);
        posRef.current = next;
        setPos(next);
      }, [prefs.enabled, prefs.size, prefs.x, prefs.y, size, height]);

      // 转屏 / 键盘弹出时别把宠物留在屏幕外。
      react.useEffect(() => {
        if (!prefs.enabled) return;
        const onResize = () => {
          setPos((current) => {
            if (!current) return current;
            const next = petClamp(current.x, current.y, size, height, window.innerWidth || 360, window.innerHeight || 720);
            posRef.current = next;
            return next;
          });
        };
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
      }, [prefs.enabled, size, height]);

      // 第一次出现时打个招呼（只打一次），让用户知道可以拖。
      react.useEffect(() => {
        if (!prefs.enabled) return;
        let greeted = false;
        try { greeted = window.localStorage.getItem(PET_GREET_KEY) === '1'; } catch (e) {}
        if (greeted) return;
        const timer = setTimeout(() => {
          if (!aliveRef.current) return;
          setBubble({ text: T("我是阴阳鱼。按住我可以拖到别处。"), key: Date.now() });
          try { window.localStorage.setItem(PET_GREET_KEY, '1'); } catch (e) {}
          clearTimeout(bubbleTimer.current);
          bubbleTimer.current = setTimeout(() => { if (aliveRef.current) setBubble(null); }, 4200);
        }, 900);
        return () => clearTimeout(timer);
      }, [prefs.enabled]);

      if (!prefs.enabled) return null;

      const say = (text, ms) => {
        setBubble({ text: text, key: Date.now() });
        clearTimeout(bubbleTimer.current);
        bubbleTimer.current = setTimeout(() => { if (aliveRef.current) setBubble(null); }, ms || 2800);
      };

      const poke = () => {
        const text = petLine(lastLine.current);
        lastLine.current = text;
        setPoking((n) => n + 1);
        say(text, 2800);
      };

      const onPointerDown = (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (!posRef.current) return;
        event.preventDefault();
        event.stopPropagation();
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch (e) {}
        dragRef.current = {
          id: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          x: posRef.current.x,
          y: posRef.current.y,
          moved: false,
        };
        setDragging(true);
      };

      const onPointerMove = (event) => {
        const drag = dragRef.current;
        if (!drag || drag.id !== event.pointerId) return;
        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true;
        if (!drag.moved) return;
        event.preventDefault();
        event.stopPropagation();
        const next = petClamp(drag.x + dx, drag.y + dy, size, height, window.innerWidth || 360, window.innerHeight || 720);
        posRef.current = next;
        setPos(next);
      };

      const finishDrag = (event, allowPoke) => {
        const drag = dragRef.current;
        if (!drag || drag.id !== event.pointerId) return;
        dragRef.current = null;
        setDragging(false);
        try { event.currentTarget.releasePointerCapture(event.pointerId); } catch (e) {}
        if (allowPoke && !drag.moved) { poke(); return; }
        if (!drag.moved) return;
        const current = posRef.current || { x: drag.x, y: drag.y };
        const snapped = petClamp(
          petSnapX(current.x, size, window.innerWidth || 360),
          current.y,
          size, height,
          window.innerWidth || 360,
          window.innerHeight || 720,
        );
        posRef.current = snapped;
        setPos(snapped);
        setSnapping(true);
        petSet({ x: snapped.x, y: snapped.y });
        clearTimeout(snapTimer.current);
        snapTimer.current = setTimeout(() => { if (aliveRef.current) setSnapping(false); }, 260);
      };

      const side = pos && (pos.x + size / 2) > (window.innerWidth || 360) / 2 ? 'right' : 'left';
      const flip = !!(pos && pos.y < 96);
      const style = pos ? {
        width: size,
        height: height,
        transform: 'translate3d(' + Math.round(pos.x) + 'px,' + Math.round(pos.y) + 'px,0)',
      } : { width: size, height: height, visibility: 'hidden' };

      return jsxs('div', {
        className: 'dsh-whale-root' + (dragging ? ' is-dragging' : '') + (snapping ? ' is-snapping' : '') + (flip ? ' is-flipped' : ''),
        style: style,
        'data-side': side,
        children: [
          bubble ? jsx('div', { className: 'dsh-whale-bubble', role: 'status', children: bubble.text }) : null,
          jsxs('div', {
            className: 'dsh-whale-hit',
            role: 'button',
            tabIndex: 0,
            'aria-label': T("阴阳鱼：点一下互动，按住拖动"),
            onPointerDown: onPointerDown,
            onPointerMove: onPointerMove,
            onPointerUp: (event) => finishDrag(event, true),
            onPointerCancel: (event) => finishDrag(event, false),
            onKeyDown: (event) => {
              if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); poke(); }
            },
            children: [
              jsx('div', {
                className: 'dsh-whale-art' + (poking > 0 ? ' is-poking' : ''),
                key: poking,
                dangerouslySetInnerHTML: { __html: PET_SVG },
              }),
              poking > 0 ? jsx('div', {
                className: 'dsh-whale-hearts',
                key: 'h' + poking,
                'aria-hidden': 'true',
                children: [0, 1, 2].map((i) => jsx('span', {
                  className: 'dsh-whale-heart h' + i,
                  style: { '--hx': (i === 0 ? '-12px' : i === 1 ? '6px' : '18px') },
                  children: '♥',
                }, i)),
              }) : null,
            ],
          }),
        ],
      });
    }

    // ---------------------------------------------------------- 安卓桌宠（悬浮窗）
    // 2026-10-20：桌宠统一成**安卓悬浮窗那只**，网页里的大肥鱼不再出现。
    // 设置页在壳内走受信文档的 dshshell 桥（/overlay 仍是要 token 的路由）；只有桌面浏览器预览才退回本地桥 127.0.0.1:3081。
    const OVERLAY_BRIDGE = 'http://127.0.0.1:3081/overlay';

    function overlayCall(query, timeoutMs) {
      const s = typeof window !== 'undefined' ? window.dshshell : null;
      if (s && typeof s.ctlAct === 'function') {
        return new Promise((resolve, reject) => {
          try {
            const raw = s.ctlAct('overlay', query);
            resolve(raw && typeof raw === 'object' ? raw : JSON.parse(String(raw)));
          } catch (e) {
            reject(e);
          }
        });
      }
      // 2026-10-20：桌宠动作以前没有超时。原生桥偶尔会被系统重启/服务正在拉起，
      // fetch 一直挂着 → 按钮永远停在「召回中…」且整页按钮 disabled，看着就是点了没反应。
      // 这里 6 秒收口，失败也能把 busy 清掉并给用户一句话。
      return new Promise((resolve, reject) => {
        let settled = false;
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          if (ctrl) { try { ctrl.abort(); } catch (e) {} }
          reject(new Error(T("请求超时")));
        }, timeoutMs || 6000);
        const finish = (fn, value) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          fn(value);
        };
        let request;
        try {
          request = fetch(OVERLAY_BRIDGE + '?' + query, {
            cache: 'no-store',
            signal: ctrl ? ctrl.signal : undefined,
          });
        } catch (e) {
          finish(reject, e);
          return;
        }
        request.then((r) => r.json()).then((j) => finish(resolve, j)).catch((e) => finish(reject, e));
      });
    }

    function petActionError(e) {
      const raw = String(e && e.message ? e.message : e || '');
      if (/请求超时|timeout|abort/i.test(raw)) return T("App 没响应，等两秒再点一次。");
      if (/overlay not running/i.test(raw)) return T("悬浮窗还没启动，先点「召回桌宠」。");
      if (/Failed to fetch|NetworkError|Load failed|fetch/i.test(raw)) return T("连不上 App 本地桥，刷新页面再试。");
      return raw || T("动作没有成功，再点一次试试。");
    }

    function WhalePetSection() {
      // 2026-10-20：桌宠页以前只 ensurePetCss()，没有 ensureCss()。
      // ctl-row / ctl-title / ctl-desc / ctl-group / ctl-note 这套行样式在
      // 设置页的 CSS 里，不开设置页就不会注入 → 桌宠页退化成裸 div 堆叠。
      ensureCss();
      const [st, setSt] = react.useState(null);
      const [err, setErr] = react.useState('');
      const [busy, setBusy] = react.useState('');
      const [feedback, setFeedback] = react.useState(null);
      const [toast, setToast] = react.useState(null);
      const reload = () => {
        overlayCall('action=status')
          .then((j) => {
            if (!j || j.ok === false) throw new Error((j && j.error) || T("状态读取失败"));
            setSt(j);
            setErr('');
          })
          .catch((e) => {
            setErr(String(e && e.message ? e.message : T("连不上 App 本地桥（127.0.0.1:3081）")));
          });
      };
      react.useEffect(() => {
        reload();
        const timer = setInterval(reload, 5000);
        return () => { clearInterval(timer); };
      }, []);
      const notify = (text, bad) => {
        // 底部那行 note 在按钮下面，点完看不到（lesson-web-feedback-...）。
        // 动作反馈必须立刻出现在眼前：顶部 Toast + 按钮上方的短条，两处都放。
        const item = { id: Date.now() + Math.random(), text, bad: !!bad };
        setFeedback(item);
        setToast(item);
      };
      const run = (tag, query) => {
        setBusy(tag);
        setFeedback(null);
        setErr('');
        const call = () => overlayCall(query);
        const request = tag === 'panel'
          ? call().then((j) => {
              // 服务刚被拉起时 instance 还没挂上，panel 会立刻回 overlay not running。
              // 先召回、等服务起来，再开一次面板；用户只点一下按钮。
              if (j && j.ok === false && /overlay not running/i.test(String(j.error || ''))) {
                return overlayCall('action=show')
                  .then(() => new Promise((resolve) => setTimeout(resolve, 1000)))
                  .then(call);
              }
              return j;
            })
          : call();
        request
          .then((j) => {
            if (!j || j.ok === false) throw new Error((j && j.error) || T("动作失败"));
            const hide = query.indexOf('action=hide') >= 0;
            if (tag === 'refresh') setSt(j);
            setSt((prev) => {
              if (!prev) return prev;
              if (tag === 'show') return { ...prev, running: !hide, visible: !hide };
              if (tag === 'fluid') return { ...prev, fluid: !!j.on };
              if (tag === 'vscreen') return { ...prev, vscreen: !!j.on };
              return prev;
            });
            let msg = T("已生效。");
            if (tag === 'show') msg = hide ? T("桌宠已收起。") : T("桌宠已召回，正在当前界面显示。");
            else if (tag === 'panel') msg = T("桌宠面板已打开。");
            else if (tag === 'fluid') msg = j.on ? T("流体云已开启。") : T("流体云已关闭。");
            else if (tag === 'vscreen') msg = j.on ? T("悬浮屏预览已开启。") : T("悬浮屏预览已关闭。");
            else if (tag === 'refresh') msg = T("状态已刷新。");
            notify(msg, false);
            // 原生服务 start 是异步的：立刻查可能还是 running=false，700ms 后再对一次。
            setTimeout(reload, 700);
          })
          .catch((e) => {
            const msg = petActionError(e);
            notify(msg, true);
          })
          .then(() => { setBusy(''); reload(); });
      };
      const running = !!(st && st.running);
      const visible = !!(st && st.visible);
      const fluid = !!(st && st.fluid);
      const vscreen = !!(st && st.vscreen);
      let stateText = T("检测中…");
      let stateCls = '';
      if (err && !st) { stateText = T("未连接"); stateCls = ' ctl-pet-bad'; }
      else if (st) {
        if (!running) { stateText = T("未运行"); stateCls = ' ctl-pet-bad'; }
        else if (visible) { stateText = T("在线"); stateCls = ' ctl-pet-ok'; }
        else { stateText = T("已隐藏"); }
      }
      const note = err ? (T("状态读不到：") + err)
        : (running
          ? T("改完立即生效。点「召回桌宠」会取消贴边半藏，直接把它叫到当前界面；状态每 5 秒自动刷新。")
          : T("悬浮窗现在没开：打开「显示桌宠」或点「召回桌宠」即可。"));
      return jsxs('div', { className: 'ctl-v2', children: [
        toast ? jsx(Toast, {
          key: toast.id,
          text: toast.text,
          tone: toast.bad ? undefined : 'success',
          holdMs: toast.bad ? 4200 : 2400,
          onDone: () => setToast((t) => (t && t.id === toast.id ? null : t)),
        }) : null,
        jsxs('div', { className: 'pet-hero', children: [
          jsx('span', { className: 'pet-art', children: PET_ART_URI ? jsx('img', { src: PET_ART_URI, alt: T("阴阳鱼"), style: { maxWidth: '100%', maxHeight: '100%' } }) : jsx(PIc, { name: 'pet', size: 42 }) }),
          jsxs('span', { className: 'pet-copy', children: [
            jsx('span', { className: 'eyebrow', children: T("桌宠") }),
            jsxs('span', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }, children: [
              jsx('span', { className: 'pet-name', children: T("阴阳鱼") }),
              jsx('span', { className: 'pill' + (running && visible ? ' ok' : ''), children: stateText }),
            ] }),
            jsx('span', { className: 'row-desc', style: { marginTop: '4px' }, children: T("轻点 → 台词") + ' · ' + T("点台词 → 面板") + ' · ' + T("长按 → 说话") }),
          ] }),
        ] }),
        jsx(PSec, { children: T("开关") }),
        jsx('div', { className: 'card', children: [
          jsx(PRow, {
            icon: 'pet', title: T("显示桌宠"),
            desc: T("在桌面和其他应用上显示整只阴阳鱼（蓝鲸=DeepSeek，黑鲸=Harness）。点一下互动，按住拖动；分离/合一/循环三种形态由悬浮窗面板切换；关掉即收起悬浮窗。"),
            right: jsx('input', {
              type: 'checkbox', className: 'switch', checked: running, 'aria-label': T("显示桌宠"),
              onChange: (e) => run('show', e.target.checked ? 'action=show' : 'action=hide'),
            }),
          }),
          jsx(PRow, {
            icon: 'chat', title: T("流体云"),
            desc: T("AI 回复时会在桌宠旁飘出一张小卡片，显示最新一段回复。"),
            right: jsx('input', {
              type: 'checkbox', className: 'switch', checked: fluid, 'aria-label': T("流体云"),
              onChange: (e) => run('fluid', 'action=fluid&on=' + (e.target.checked ? 1 : 0)),
            }),
          }),
          jsx(PRow, {
            icon: 'box', title: T("悬浮屏预览"),
            desc: T("在主屏上显示虚拟屏的预览小窗，可展开、缩放，点画面即可操作。"),
            right: jsx('input', {
              type: 'checkbox', className: 'switch', checked: vscreen, 'aria-label': T("悬浮屏预览"),
              onChange: (e) => run('vscreen', 'action=vscreen&on=' + (e.target.checked ? 1 : 0)),
            }),
          }),
        ] }),
        feedback ? jsx('p', { className: 'hint', role: 'status', style: { color: feedback.bad ? 'var(--bad)' : undefined }, children: feedback.text }) : null,
        jsxs('div', { className: 'pet-actions', children: [
          jsx('button', { type: 'button', className: 'btn primary', disabled: busy !== '', onClick: () => run('show', 'action=show'), children: busy === 'show' ? T("召回中…") : T("召回桌宠") }),
          jsx('button', { type: 'button', className: 'btn', disabled: busy !== '', onClick: () => run('panel', 'action=panel&show=1'), children: busy === 'panel' ? T("打开中…") : T("打开桌宠面板") }),
          jsx('button', { type: 'button', className: 'btn', disabled: busy !== '', onClick: () => run('refresh', 'action=status'), children: busy === 'refresh' ? T("刷新中…") : T("刷新状态") }),
        ] }),
        jsx('p', { className: 'hint', children: note }),
      ] });
    }

    function apply(ctx) {
      T = ctx.locale.bind(NS);
      VOICE_CHAT_CTX = ctx;
      // 当前语言是中文时，查找链是「zh → en」；只登记 en 的话，中文界面里这一片会整块落到英文。
      // zh 的词条就是中文原文本身，照 en 的键生成同形词典；en 里没有的键仍由查找链落到 key。
      ctx.effect(() => ctx.locale.register(NS, { en: en, zh: Object.fromEntries(Object.keys(en).map((key) => [key, key])), ja: ja, es: es, fr: fr, de: de, ru: ru, pt: pt }), 'android-console: en');
      ensurePetCss();
      ensureVoiceChatCss();
      // 2026-10-19 修两个坑（实测导致整块 dock 完全不渲染）：
      // ① 列表槽位注册必须给 id，给 key 会抛 'list slot "..." requires options.id'；
      // ② 回调**不能返回** ctx.inject 的返回值，内核按 effect 校验并抛 'Invalid effect''，
      //    整个 apply 被回滚 —— 表现为卡片、听写、设置页全都不出现，却没有任何报错。
      ctx.slots.inject('conversation.composer.dock', () => {
        ctx.inject(['conversation'], scope => { scope.slots.register({
          name: 'conversation.composer.dock', id: 'android-draft-input', order: 20,
          inject: () => ({ draftConversation: scope.conversation }),
        }, AndroidDraftInput); });
      });
      // 语音对话的会话绑定：只借 dock 拿当前会话上下文，组件本身始终返回 null，
      // 不在输入框下方增加任何可见节点或占位。
      ctx.slots.inject('conversation.composer.dock', () => {
        ctx.inject(['conversation'], scope => { scope.slots.register({
          name: 'conversation.composer.dock', id: 'android-voice-chat-bind', order: 31,
        }, VoiceChatSessionBridge); });
      });
      // 分享自动挂载：新会话还没发第一句时（hero 形态）dock 不渲染，
      // 这里挂在只要会话存在就渲染的 input.overlay 上，保证分享能直接落到输入栏。
      // 用 try 包住：老内核没有这个槽时最多少了这条路径，不能让整个插件回滚。
      try {
        ctx.slots.inject('conversation.input.overlay', () => {
          ctx.inject(['conversation'], scope => { scope.slots.register({
            name: 'conversation.input.overlay', id: 'android-share-automount', order: 10,
            inject: () => ({ draftConversation: scope.conversation }),
          }, ShareAutoMount); });
        });
      } catch (e) { /* 槽不存在就退回 dock 原有的自动挂载 */ }
      // hero 新会话不渲染 composer.dock，但 input.overlay 只要会话存在就渲染；
      // 这里补挂同一个 null 绑定。两个挂载点同会话时用 token 引用计数，卸掉一个不会清掉会话。
      try {
        ctx.slots.inject('conversation.input.overlay', () => {
          ctx.inject(['conversation'], scope => { scope.slots.register({
            name: 'conversation.input.overlay', id: 'android-voice-chat-bind', order: 11,
          }, VoiceChatSessionBridge); });
        });
      } catch (e) { /* 老内核没有这个槽时退回 dock 单挂载 */ }
      // 设置页那层壳：把 modelServices（服务「用时再取」）拼进 props 再交给 ConsoleSection。
      // 拆出去的分区也复用这同一个壳 —— 模型分工页要 7 档角色路由，别在两处各拼一遍。
      function ConsoleSectionGuarded(props) {
        // 2026-10-25：服务必须“用时再取”。直接读 ctx.modelDirectories 在服务未注册时会抛异常，
        // 被 catch 成 null → 整页显示“模型服务尚未就绪”、所有档位“目录中不可用”。
        try { if (!PROVIDER_CTX && typeof ctx !== 'undefined') PROVIDER_CTX = ctx; } catch (_e8) {}
        var readSvc = function (name) {
          try { if (typeof ctx.get === 'function') { var v = ctx.get(name); if (v) return v; } } catch (_e) {}
          try { return ctx[name] || null; } catch (_e2) { return null; }
        };
        // 模型清单必须用 ctx.inject 声明依赖后再取；服务缺失时回调不执行，不会抛错。
        try {
          if (typeof CATALOG_LOADER !== 'function' && ctx && typeof ctx.inject === 'function') {
            CATALOG_LOADER = function () {
              return new Promise(function (resolve) {
                try {
                  ctx.inject(['remote:session'], function (scope) {
                    try {
                      Promise.resolve(scope.remote.session.modelCatalog()).then(function (r) {
                        resolve(r && r.ok && r.value ? r.value : null);
                      }).catch(function () { resolve(null); });
                    } catch (_e10) { resolve(null); }
                  });
                } catch (_e11) { resolve(null); }
              });
            };
          }
        } catch (_e9) {}
        // 2026-10-25 兜底：官方 modelDirectories 服务在本机一直没注册（ui-model-selection 没跑起来），
        // 但切换模型真正走的是 sessions.selectModel，所以这里用本插件自己的 7 档角色表拼一个目录。
        var makeFallbackDirectory = function (sessionId) {
          var roles = typeof effectiveRoles === 'function' ? effectiveRoles() : [];
          var byProvider = new Map();
          roles.forEach(function (r) {
            if (!r || !r.provider || !r.model) return;
            if (!byProvider.has(r.provider)) byProvider.set(r.provider, new Map());
            var m = byProvider.get(r.provider);
            if (!m.has(r.model)) m.set(r.model, { id: r.model, reasoning: { defaultEffort: r.effort } });
          });
          var groups = [];
          byProvider.forEach(function (m, provider) { groups.push({ id: provider, models: Array.from(m.values()) }); });
          var listeners = new Set();
          var snapshot = { current: null, routable: true, groups: groups, failures: [], status: 'ready', pending: null, error: null };
          var snapshotGroups = function () {
            if (typeof MODEL_CATALOG_SNAPSHOT === 'undefined' || !MODEL_CATALOG_SNAPSHOT) return [];
            return Object.keys(MODEL_CATALOG_SNAPSHOT).map(function (pid) {
              return { id: pid, models: (MODEL_CATALOG_SNAPSHOT[pid] || []).map(function (m) { return { id: m.id, reasoning: { defaultEffort: (m.efforts && m.efforts[0]) || undefined } }; }) };
            });
          };
          Promise.resolve(typeof loadModelCatalog === 'function' ? loadModelCatalog() : null).then(function (real) {
            if (real && Array.isArray(real.groups) && real.groups.length) { update({ groups: real.groups }); return; }
            var snap = snapshotGroups();
            if (snap.length) update({ groups: snap });
          }).catch(function () {});
          var update = function (patch) { snapshot = Object.assign({}, snapshot, patch); listeners.forEach(function (fn) { try { fn(); } catch (_e) {} }); };
          var store = { getSnapshot: function () { return snapshot; }, subscribe: function (fn) { listeners.add(fn); return function () { listeners.delete(fn); }; } };
          try {
            var s2 = readSvc('sessions');
            var binding = s2 && typeof s2.binding === 'function' ? s2.binding(sessionId) : null;
            var proj = binding && binding.session && binding.session.projections && typeof binding.session.projections.faceOf === 'function' ? binding.session.projections.faceOf('modelSelection') : null;
            var readCurrent = function () {
              try {
                var snap = proj && typeof proj.getSnapshot === 'function' ? proj.getSnapshot() : null;
                var cand = snap && (snap.current || snap.selection || snap);
                if (cand && cand.provider && cand.model) return { provider: cand.provider, model: cand.model, reasoningEffort: cand.reasoningEffort };
              } catch (_e5) {}
              return null;
            };
            var seeded = readCurrent();
            if (seeded) update({ current: seeded });
            if (proj && typeof proj.subscribe === 'function') proj.subscribe(function () { var next = readCurrent(); if (next) update({ current: next }); });
          } catch (_e4) {}
          return {
            store: store,
            load: function () { return Promise.resolve(snapshot); },
            select: function (target) {
              update({ status: 'selecting', pending: target, error: null });
              var sessions = readSvc('sessions');
              if (!sessions || typeof sessions.selectModel !== 'function') { update({ status: 'error', error: T("sessions.selectModel 不可用") }); return Promise.resolve({ ok: false, error: { code: 'no-sessions', message: T("sessions.selectModel 不可用") } }); }
              var request = Object.assign({ sessionId: sessionId, provider: target.provider, model: target.model }, target.reasoningEffort === undefined ? {} : { reasoningEffort: target.reasoningEffort });
              return Promise.resolve(sessions.selectModel(request)).then(function (result) {
                if (!result || result.ok) { update({ status: 'ready', pending: null, current: { provider: target.provider, model: target.model, reasoningEffort: target.reasoningEffort } }); return { ok: true, value: undefined }; }
                update({ status: 'error', pending: null, error: result.error ? (String(result.error.code) + ': ' + String(result.error.message)) : T("切换失败") });
                return result;
              });
            },
          };
        };
        var fallbackDirectories = {
          directoryFor: function (sessionId) { return makeFallbackDirectory(sessionId); },
        };
        props = { ...props, modelServices: {
          get sessions() { return readSvc('sessions'); },
          get modelDirectories() { return readSvc('modelDirectories') || fallbackDirectories; },
        } };
        return Boundary === null
          ? jsx(ConsoleSection, props)
          : jsx(Boundary, { children: jsx(ConsoleSection, props) });
      }

      // 每个分区各自是设置列表里的一级入口，点进去直接落在对应页；不再有总览中转页。
      // 入口数量本身就是导航 —— 合并成一页会让设置列表凭空短一截，用户找不到东西。
      var SECTION_ENTRIES = [
        ['android-engine', 'engine', '引擎与维护', 130],
        ['android-models', 'models', '模型分工', 131],
        ['android-perm', 'perm', '系统权限', 132],
        ['android-plugin-switch', 'plug', '插件开关', 133],
        ['android-voice', 'voice', '语音交互', 134],
        ['android-life', 'life', '智能生活助理', 135],
        ['android-rag', 'rag', '本地知识库', 136],
        ['android-lan', 'lan', '局域网协同', 137],
        ['android-backup', 'backup', '备份与迁移', 138],
        ['android-log', 'log', '日志', 139],
        ['android-notif-history', 'notif', '通知历史', 139.5],
        ['android-rescue', 'rescue', '安全模式', 140],
        ['android-buildenv', 'buildenv', '自建环境', 141],
        ['android-about', 'about', '关于', 142],
      ];
      SECTION_ENTRIES.forEach(function (entry) {
        ctx.slots.inject('settings.section', function () {
          return ctx.slots.register({
            name: 'settings.section',
            id: entry[0],
            order: entry[3],
            label: function () { return T(entry[2]); },
            inject: function () { return { initialPage: entry[1], standalone: true }; },
          }, ConsoleSectionGuarded);
        });
      });

      // v1.39.5：文档预览组件按需安装（LibreOffice WASM 不随安装包分发）
      ctx.slots.inject('settings.section', () => ctx.slots.register({
        name: 'settings.section',
        id: 'android-office-kit',
        order: 50,
        label: () => T("文档预览"),
        inject: () => ({}),
      }, function OfficeKitSectionGuarded() {
        return Boundary === null
          ? jsx(OfficeKitSection, {})
          : jsx(Boundary, { children: jsx(OfficeKitSection, {}) });
      }));
      // 帧级浮层：分享到货提示（不依赖会话，任何页面都能看到）
      ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay',
        id: 'android-share-notice',
        order: 30,
        label: () => T("分享到货提示"),
      }, ShareNotice));
      // 小鲸鱼桌宠：设置页开关 + 帧级浮层。两个槽都走官方注册，不碰会话与输入框。
      ctx.slots.inject('settings.section', () => ctx.slots.register({
        name: 'settings.section',
        id: 'android-whale-pet-settings',
        order: 90,
        label: () => T("桌宠"),
        inject: () => ({}),
      }, function WhalePetSectionGuarded() {
        return PetBoundary === null
          ? jsx(WhalePetSection, {})
          : jsx(PetBoundary, { children: jsx(WhalePetSection, {}) });
      }));
      // 12 个功能分区各自注册成设置入口（order 131–142），点进去直接落在对应页；
      // 旧的引擎与维护总览（order 130）已经删除。
      // 2026-10-20：网页里的大肥鱼**不再挂载** —— 桌宠统一成安卓悬浮窗那只。
      // WhalePet/WhalePetSection 的旧代码与导出仍保留（隔离测试还引用 petClamp/petLine），
      // 只是不再注册 shell.overlay，页面上不会再多出一只鱼。
    }

    exports.sharedFiles = sharedFiles;
    exports.insertTranscript = insertTranscript;
    exports.putShareInDraft = putShareInDraft;
    exports.autoPutShareInDraft = autoPutShareInDraft;
    exports.ShareNotice = ShareNotice;
    exports.shareNoticeText = shareNoticeText;
    exports.ModelRouteController = ModelRouteController;
    exports.ModelRoutingPage = ModelRoutingPage;
    // 离线冒烟要按 initialPage 直接渲染某一页（备份与恢复这类只有主页行没有独立注册的页）
    exports.ConsoleSection = ConsoleSection;
    // 导出「全部账目」页与日期格式化：离线用假 react 渲染一遍做冒烟测试（见 test-ledger-render.cjs）。
    exports.LedgerPage = LedgerPage;
    exports.fmtDay = fmtDay;
    exports.MODEL_ROLES = MODEL_ROLES;
    exports.petClamp = petClamp;
    exports.petSnapX = petSnapX;
    exports.petLine = petLine;
    exports.WhalePet = WhalePet;
    exports.WhalePetSection = WhalePetSection;
    exports.VoiceChatSessionBridge = VoiceChatSessionBridge;
    exports.VoiceChatSettingsCard = VoiceChatSettingsCard;
    exports.voiceChat = voiceChat;
    exports.voiceChatInterceptClick = voiceChatInterceptClick;
    exports.voiceChatTriggerButton = voiceChatTriggerButton;
    exports.voiceChatTriggerLabel = voiceChatTriggerLabel;
    exports.voiceCleanText = voiceCleanText;
    exports.voiceEncodeWav = voiceEncodeWav;
    exports.voiceDownsample = voiceDownsample;
    exports.voiceChatShortStatus = voiceChatShortStatus;
    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  },
});

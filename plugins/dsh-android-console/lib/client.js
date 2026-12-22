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
            jsx('span', { className: 'pill', children: currentRole && currentRole.label || T("自定义模型") }),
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
                jsx('span', { className: 'role-name', children: role.label }),
                jsx('span', { className: 'role-route', children: routeName(role) + (role.effort ? ' · ' + role.effort : '') }),
                jsx('span', { className: 'role-use', children: role.use }),
              ] }),
              jsxs('span', { className: 'role-side', children: [
                isCurrent ? jsx('span', { className: 'pill', children: T("使用中") }) : null,
                jsx('span', { className: 'role-cost', children: role.paused ? T("已暂停") : available ? role.cost : T("目录中不可用") }),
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
          jsx('div', { className: 'model-target', children: (targetRole && targetRole.label || T("自定义模型")) + ' · ' + routeName(target) }),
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
            jsx('div', { className: 'model-target', children: (targetRole && targetRole.label || T("自定义模型")) + ' · ' + routeName(target) + (targetEffort ? ' · ' + targetEffort : '') }),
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
      ctx.effect(() => ctx.locale.register(NS, { en: en, zh: Object.fromEntries(Object.keys(en).map((key) => [key, key])) }), 'android-console: en');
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
                  ctx.inject(['remote.session'], function (scope) {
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

window.__ModuleLoader__.load({
  id: "dsh-smart-search",
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
    const jsxRuntime = require("react/jsx-runtime");
    const ui = require("@deepseek-ai/dsh-client-ui-primitives");
    const { createSnapshotStore } = require("@deepseek-ai/dsh-client-store");

    const NS = "settings.smartSearch";
    const HOST_NS = "smart-search";
    const inject = ["slots", "locale", "remote", "remote.credentials", "configForms"];
    const zh = {
      title: "智能搜索", description: "按 DeepSeek 官方、免费搜索、第三方搜索的顺序自动尝试。",
      flowTitle: "自动搜索顺序", sequentialBadge: "顺序执行", flowOfficial: "DeepSeek 官方", flowFree: "免费搜索", flowThirdParty: "第三方搜索", flowOptional: "可选",
      orderHint: "这些后端不是并行搜索，而是按顺序逐个尝试。DeepSeek 官方可用时优先消耗其搜索额度；失败后才尝试免费搜索，再尝试 Tavily 和自定义列表中已启用的项目。只有明确点名后端时才强制搜索，强制失败不会换源。",
      officialSection: "DeepSeek 官方", deepseekProvider: "官方后端 ID", deepseekProviderHint: "默认 deepseek-official；如使用独立 Search API，可填 deepseek-search-api。",
      freeSection: "免费搜索引擎", freeEnabled: "启用免费搜索", freeEnabledHint: "依次尝试无需密钥的 Bing RSS 和 DuckDuckGo HTML。公共端点仅尽力而为，可能限流、验证或改变格式。",
      thirdPartySection: "第三方搜索", thirdPartyHint: "Tavily 与多条自定义配置并行保存、独立开关；自动搜索仍按列表顺序逐条尝试，关闭不会删除配置。",
      tavilyEnabled: "启用 Tavily", tavilyEnabledHint: "第三方第 1 项；前两类搜索失败后才调用。", tavilyBaseURL: "Tavily API 基础地址", tavilyBaseURLHint: "默认 https://api.tavily.com，程序追加 /search。", tavilyApiKey: "TAVILY_API_KEY", tavilyApiKeyHint: "写入凭据库，不写入 YAML。留空保存会保留原密钥。",
      customSection: "自定义搜索", customHint: "保存一条后还能继续添加；每条有自己的名称、接口、模型、密钥和开关。", addCustom: "添加自定义", emptyCustom: "还没有自定义搜索配置。", customName: "配置名称", customNameHint: "用于在列表中区分这条配置。", customBaseURL: "API 基础地址", customBaseURLHint: "例如 https://api.example.com/v1，程序追加 /chat/completions。", kimiBaseURLHint: "默认 https://api.moonshot.cn/v1，程序追加 /tools/search。", customModel: "搜索模型", customModelHint: "填模型 ID；$current 表示跟随当前聊天模型名称。", customApiKey: "API 密钥", customApiKeyHint: "写入凭据库，不写入 YAML。留空保存会保留原密钥。", customToolType: "工具类型", customToolName: "搜索工具名", customToolHint: "按该服务的文档填写，例如 builtin_function + $web_search。", expand: "展开", collapse: "收起", remove: "删除",
      configured: "已配置密钥。", unconfigured: "尚未配置密钥。", overridden: "已覆盖", reset: "恢复默认", readOnly: "当前设置为只读。", unavailable: "智能搜索插件当前未加载。", save: "保存", saving: "保存中…", saveFailed: "设置未被接受，草稿已保留；请检查字段后重试。", invalidNumber: "请输入有效数字，或留空恢复默认。"
    };
    const en = {
      title: "Smart Search", description: "Try DeepSeek official, free search, then enabled third-party providers in order.",
      flowTitle: "Automatic search order", sequentialBadge: "Sequential", flowOfficial: "DeepSeek official", flowFree: "Free search", flowThirdParty: "Third-party", flowOptional: "Optional",
      orderHint: "Providers run sequentially, never in parallel. DeepSeek official is preferred whenever available, followed by free search, Tavily, and enabled entries in the custom list. Explicit provider forcing never falls back.",
      officialSection: "DeepSeek official", deepseekProvider: "Official provider ID", deepseekProviderHint: "Default: deepseek-official. Use deepseek-search-api for the standalone Search API.",
      freeSection: "Free search engines", freeEnabled: "Enable free search", freeEnabledHint: "Tries no-key Bing RSS, then DuckDuckGo HTML. Public endpoints are best-effort and may be rate-limited or challenged.",
      thirdPartySection: "Third-party search", thirdPartyHint: "Tavily and multiple custom configurations coexist with independent switches. Automatic search still follows list order; disabling never deletes a configuration.",
      tavilyEnabled: "Enable Tavily", tavilyEnabledHint: "First third-party fallback, after official and free search fail.", tavilyBaseURL: "Tavily API base URL", tavilyBaseURLHint: "Default: https://api.tavily.com. The provider appends /search.", tavilyApiKey: "TAVILY_API_KEY", tavilyApiKeyHint: "Stored in the credentials service, not YAML. Leave blank to keep the saved key.",
      customSection: "Custom search", customHint: "Save one and add another. Every entry keeps its own name, endpoint, model, credential, and switch.", addCustom: "Add custom", emptyCustom: "No custom search configurations yet.", customName: "Configuration name", customNameHint: "Used to distinguish this entry in the list.", customBaseURL: "API base URL", customBaseURLHint: "For example https://api.example.com/v1. The provider appends /chat/completions.", kimiBaseURLHint: "Default: https://api.moonshot.cn/v1. The provider appends /tools/search.", customModel: "Search model", customModelHint: "Enter a model ID. $current follows the active chat model name.", customApiKey: "API key", customApiKeyHint: "Stored in the credentials service, not YAML. Leave blank to keep the saved key.", customToolType: "Tool type", customToolName: "Search tool name", customToolHint: "Follow this service's documentation, for example builtin_function + $web_search.", expand: "Expand", collapse: "Collapse", remove: "Remove",
      configured: "A key is configured.", unconfigured: "No key is configured.", overridden: "Overridden", reset: "Reset to default", readOnly: "This deployment stores settings read-only.", unavailable: "Smart Search is not loaded.", save: "Save", saving: "Saving…", saveFailed: "The deployment did not accept these values; drafts were preserved.", invalidNumber: "Enter a valid number or leave blank for the default."
    };

    const labels = (t) => ({ unavailable: t("unavailable"), readOnly: t("readOnly"), saveFailed: t("saveFailed"), save: t("save"), saving: t("saving") });
    const booleanField = (field) => ({ field, format: (value) => value === true ? "true" : "false", parse: (text) => text === "true" || text === "false" ? { kind: "set", value: text === "true" } : undefined });
    const legacyFields = ["kimiEnabled", "modelEnabled", "kimiBaseURL", "kimiApiKeyEnv", "modelBaseURL", "modelApiKeyEnv", "model", "modelToolType", "modelToolName"];
    const baseFields = ["deepseekProvider", "freeEnabled", "tavilyEnabled", "tavilyBaseURL", "tavilyApiKeyEnv", "customProviders"];
    const secretField = (id) => `customApiKey_${id}`;

    class SmartSearchController {
      constructor(scope, ctx) {
        this.scope = scope;
        this.ctx = ctx;
        this.credentials = { tavily: { ref: "", configured: false, writable: true } };
        this.customCredentials = {};
        this.expanded = new Set();
        this.form = new ui.SettingsFormModel(scope, [
          ui.settingsTextField("deepseekProvider"), booleanField("freeEnabled"), booleanField("tavilyEnabled"),
          ui.settingsTextField("tavilyBaseURL"), ui.settingsTextField("tavilyApiKeyEnv"), ui.settingsTextField("customProviders"),
          booleanField("kimiEnabled"), booleanField("modelEnabled"),
          ...legacyFields.filter((field) => !["kimiEnabled", "modelEnabled"].includes(field)).map(ui.settingsTextField)
        ], [{ field: "tavilyApiKey", write: (text) => this.writeKey("tavily", text) }]);
        this.syncCustomSecretSpecs();
        this.store = createSnapshotStore(this.projection());
        this.unsubscribe = this.form.bind(() => this.form.shell()).subscribe(() => {
          this.syncCustomSecretSpecs();
          this.store.set(this.projection());
          this.refreshRefs();
        });
        this.scopeSubscription = scope.subscribe(() => this.readCredentials());
        this.readCredentials();
      }

      customEntries() {
        const raw = this.form.field("customProviders").text.trim();
        if (raw) {
          try {
            const value = JSON.parse(raw);
            return Array.isArray(value) ? value.map((entry) => entry.kind === "kimi" && entry.name === "Kimi" ? { ...entry, name: "自定义搜索" } : entry) : [];
          } catch { return []; }
        }
        const value = (field) => this.form.field(field).text;
        const entries = [];
        if (value("kimiEnabled") === "true" || value("kimiBaseURL") !== "https://api.moonshot.cn/v1" || value("kimiApiKeyEnv") !== "MOONSHOT_API_KEY") {
          entries.push({ id: "kimi", name: "自定义搜索", kind: "kimi", enabled: value("kimiEnabled") === "true", baseURL: value("kimiBaseURL"), apiKeyEnv: value("kimiApiKeyEnv") });
        }
        if (value("modelEnabled") === "true" || value("modelBaseURL").trim() || value("modelApiKeyEnv") !== "MODEL_SEARCH_API_KEY" || value("model") !== "$current") {
          entries.push({ id: "model", name: "自定义搜索", kind: "model", enabled: value("modelEnabled") === "true", baseURL: value("modelBaseURL"), apiKeyEnv: value("modelApiKeyEnv"), model: value("model"), toolType: value("modelToolType"), toolName: value("modelToolName") });
        }
        return entries;
      }

      syncCustomSecretSpecs() {
        const ids = new Set(this.customEntries().map((entry) => entry.id));
        for (const id of ids) this.form.secretSpecs.set(secretField(id), { field: secretField(id), write: (text) => this.writeCustomKey(id, text) });
        for (const field of [...this.form.secretSpecs.keys()]) if (field.startsWith("customApiKey_") && !ids.has(field.slice("customApiKey_".length))) {
          this.form.secretSpecs.delete(field);
          this.form.staged.delete(field);
        }
      }

      projection() {
        const fields = [...baseFields, ...legacyFields, "tavilyApiKey"];
        const custom = this.customEntries();
        return {
          ...this.form.shell(), ...Object.fromEntries(fields.map((field) => [field, this.form.field(field)])),
          tavilyCredential: this.credentials.tavily, custom,
          customCredentials: { ...this.customCredentials }, customExpanded: [...this.expanded],
          ...Object.fromEntries(custom.map((entry) => [secretField(entry.id), this.form.field(secretField(entry.id))]))
        };
      }

      ref(kind) { return this.form.field(`${kind}ApiKeyEnv`).text || "TAVILY_API_KEY"; }
      refreshRefs() {
        if (this.ref("tavily") !== this.credentials.tavily.ref) this.readCredential("tavily");
        const ids = new Set();
        for (const entry of this.customEntries()) {
          ids.add(entry.id);
          if (this.customCredentials[entry.id]?.ref !== entry.apiKeyEnv) this.readCustomCredential(entry.id);
        }
        for (const id of Object.keys(this.customCredentials)) if (!ids.has(id)) delete this.customCredentials[id];
      }
      async readCredential(kind) {
        const ref = this.ref(kind);
        this.credentials[kind] = { ref, configured: false, writable: true };
        this.store?.set(this.projection());
        const response = await this.ctx.remote.credentials.describe([ref]);
        if (!response.ok || ref !== this.ref(kind)) return;
        const value = response.value[ref];
        this.credentials[kind] = { ref, configured: value?.configured ?? false, writable: value?.writable ?? true };
        this.store.set(this.projection());
      }
      async readCustomCredential(id) {
        const entry = this.customEntries().find((item) => item.id === id);
        if (!entry) return;
        const ref = entry.apiKeyEnv;
        this.customCredentials[id] = { ref, configured: false, writable: true };
        this.store?.set(this.projection());
        const response = await this.ctx.remote.credentials.describe([ref]);
        const current = this.customEntries().find((item) => item.id === id);
        if (!response.ok || !current || current.apiKeyEnv !== ref) return;
        const value = response.value[ref];
        this.customCredentials[id] = { ref, configured: value?.configured ?? false, writable: value?.writable ?? true };
        this.store.set(this.projection());
      }
      readCredentials() { this.readCredential("tavily"); this.refreshRefs(); }
      refreshCredential(ref) {
        if (this.credentials.tavily.ref === ref) this.readCredential("tavily");
        for (const entry of this.customEntries()) if (entry.apiKeyEnv === ref) this.readCustomCredential(entry.id);
      }
      async writeKey(kind, value) { await this.ctx.remote.credentials.set(this.ref(kind), value); await this.readCredential(kind); return this.credentials[kind].configured; }
      async writeCustomKey(id, value) {
        const entry = this.customEntries().find((item) => item.id === id);
        if (!entry) return false;
        await this.ctx.remote.credentials.set(entry.apiKeyEnv, value);
        await this.readCustomCredential(id);
        return this.customCredentials[id]?.configured ?? false;
      }
      writeCustom(next) { this.form.actions().edit("customProviders", JSON.stringify(next)); }
      addCustom() {
        const id = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
        const entry = { id, name: `自定义搜索 ${this.customEntries().length + 1}`, kind: "model", enabled: true, baseURL: "", apiKeyEnv: `CUSTOM_SEARCH_API_KEY_${id.toUpperCase()}`, model: "$current", toolType: "builtin_function", toolName: "$web_search" };
        this.expanded.add(id);
        this.writeCustom([...this.customEntries(), entry]);
      }
      editCustom(id, field, value) {
        const next = this.customEntries().map((entry) => entry.id === id ? { ...entry, [field]: field === "enabled" ? value === true || value === "true" : value } : entry);
        this.writeCustom(next);
      }
      removeCustom(id) { this.expanded.delete(id); delete this.customCredentials[id]; this.writeCustom(this.customEntries().filter((entry) => entry.id !== id)); }
      toggleCustom(id) { if (!this.expanded.delete(id)) this.expanded.add(id); this.store.set(this.projection()); }
      inject() {
        return {
          hooks: { smartSearchCard: this.store }, edit: (field, text) => this.form.actions().edit(field, text), resetField: (field) => this.form.actions().resetField(field),
          save: () => this.form.save(), discard: () => this.form.actions().discard(), addCustom: (kind) => this.addCustom(kind), editCustom: (id, field, value) => this.editCustom(id, field, value), removeCustom: (id) => this.removeCustom(id), toggleCustom: (id) => this.toggleCustom(id)
        };
      }
      dispose() { this.unsubscribe(); this.scopeSubscription(); this.form.dispose(); }
    }

    function SmartSearchCard(props) {
      const { t } = props;
      const state = props.useSmartSearchCard((snapshot) => snapshot);
      if (props.view === "summary") return t("description");
      const disabled = !state.writable || state.saving;
      const valueField = (field, label, hint) => jsxRuntime.jsx(ui.SettingsValueField, { id: `smart-search-${field}`, label: t(label), hint: t(hint), overriddenLabel: t("overridden"), resetLabel: t("reset"), invalidLabel: t("invalidNumber"), disabled, ...state[field], onEdit: (text) => props.edit(field, text), onReset: () => props.resetField(field) });
      const customValue = (entry, field, label, hint) => jsxRuntime.jsx(ui.SettingsValueField, { id: `smart-search-${entry.id}-${field}`, label: t(label), hint: t(hint), disabled, text: String(entry[field] ?? ""), onEdit: (text) => props.editCustom(entry.id, field, text) });
      const toggle = (field, label, hint) => jsxRuntime.jsxs("div", { className: "dsh-smart-search-toggle", children: [jsxRuntime.jsxs("label", { children: [jsxRuntime.jsx("span", { children: t(label) }), jsxRuntime.jsx(ui.Switch, { checked: state[field].text === "true", label: t(label), disabled, onChange: (checked) => props.edit(field, String(checked)) })] }), jsxRuntime.jsx("p", { children: t(hint) })] });
      const secret = (kind) => {
        const credential = state[`${kind}Credential`];
        return jsxRuntime.jsx(ui.SettingsSecretField, { id: `smart-search-${kind}ApiKey`, label: t(`${kind}ApiKey`), hint: t(`${kind}ApiKeyHint`), disabled: disabled || !credential.writable, text: state[`${kind}ApiKey`].text, configured: credential.configured, stateLabel: credential.configured ? t("configured") : t("unconfigured"), onEdit: (text) => props.edit(`${kind}ApiKey`, text) });
      };
      const customSecret = (entry) => {
        const credential = state.customCredentials[entry.id] ?? { configured: false, writable: true };
        return jsxRuntime.jsx(ui.SettingsSecretField, { id: `smart-search-${entry.id}-apiKey`, label: t("customApiKey"), hint: `${t("customApiKeyHint")} ${entry.apiKeyEnv}`, disabled: disabled || !credential.writable, text: state[secretField(entry.id)]?.text ?? "", configured: credential.configured, stateLabel: credential.configured ? t("configured") : t("unconfigured"), onEdit: (text) => props.edit(secretField(entry.id), text) });
      };
      const section = (number, title, children, enabled = true) => jsxRuntime.jsxs("section", { className: `dsh-smart-search-section${enabled ? "" : " is-muted"}`, children: [jsxRuntime.jsxs("div", { className: "dsh-smart-search-section-head", children: [jsxRuntime.jsx("span", { className: "dsh-smart-search-section-number", children: number }), jsxRuntime.jsx("h3", { children: t(title) })] }), jsxRuntime.jsx("div", { className: "dsh-smart-search-section-body", children })] });
      const flowItem = (label, optional = false) => jsxRuntime.jsxs("span", { className: "dsh-smart-search-flow-item", children: [jsxRuntime.jsx("span", { children: label }), optional && jsxRuntime.jsx("small", { children: t("flowOptional") })] });
      const flowArrow = () => jsxRuntime.jsx("span", { className: "dsh-smart-search-flow-arrow", children: "→" });
      const customCard = (entry) => {
        const open = state.customExpanded.includes(entry.id);
        return jsxRuntime.jsxs("div", { className: "dsh-smart-search-custom", children: [
          jsxRuntime.jsxs("div", { className: "dsh-smart-search-custom-head", children: [
            jsxRuntime.jsx("strong", { children: entry.name || entry.id }),
            jsxRuntime.jsx(ui.Switch, { checked: entry.enabled === true, label: entry.name || entry.id, disabled, onChange: (checked) => props.editCustom(entry.id, "enabled", checked) })
          ] }),
          jsxRuntime.jsxs("div", { className: "dsh-smart-search-item-actions", children: [
            jsxRuntime.jsx(ui.Button, { variant: "ghost", size: "sm", icon: jsxRuntime.jsx(open ? ui.IconChevronUpOutlineRegular : ui.IconChevronDownOutlineRegular, { size: 14 }), onClick: () => props.toggleCustom(entry.id), children: t(open ? "collapse" : "expand") }),
            jsxRuntime.jsx(ui.Button, { variant: "ghost", size: "sm", className: "dsh-smart-search-remove", disabled, icon: jsxRuntime.jsx(ui.IconTrashOutlineRegular, { size: 14 }), onClick: () => props.removeCustom(entry.id), children: t("remove") })
          ] }),
          open && jsxRuntime.jsxs("div", { className: "dsh-smart-search-advanced", children: [
            customValue(entry, "name", "customName", "customNameHint"), customValue(entry, "baseURL", "customBaseURL", entry.kind === "kimi" ? "kimiBaseURLHint" : "customBaseURLHint"),
            entry.kind === "model" && customValue(entry, "model", "customModel", "customModelHint"), customSecret(entry),
            entry.kind === "model" && customValue(entry, "toolType", "customToolType", "customToolHint"), entry.kind === "model" && customValue(entry, "toolName", "customToolName", "customToolHint")
          ] })
        ] }, entry.id);
      };
      const tavilyFields = [valueField("tavilyBaseURL", "tavilyBaseURL", "tavilyBaseURLHint"), secret("tavily")];
      return jsxRuntime.jsxs(ui.SettingsForm, {
        labels: labels(t), state, onSave: props.save, onDiscard: props.discard,
        children: [
          jsxRuntime.jsxs("div", { className: "dsh-smart-search-hero", children: [jsxRuntime.jsxs("div", { className: "dsh-smart-search-hero-head", children: [jsxRuntime.jsx("h3", { children: t("flowTitle") }), jsxRuntime.jsx("span", { className: "dsh-smart-search-badge", children: t("sequentialBadge") })] }), jsxRuntime.jsxs("div", { className: "dsh-smart-search-flow", children: [flowItem(t("flowOfficial")), flowArrow(), flowItem(t("flowFree")), flowArrow(), flowItem(t("flowThirdParty"), true)] }), jsxRuntime.jsx("p", { className: "dsh-smart-search-hint", children: t("orderHint") })] }),
          section("01", "officialSection", [valueField("deepseekProvider", "deepseekProvider", "deepseekProviderHint")]),
          section("02", "freeSection", [toggle("freeEnabled", "freeEnabled", "freeEnabledHint")], state.freeEnabled.text === "true"),
          section("03", "thirdPartySection", [
            jsxRuntime.jsx("p", { className: "dsh-smart-search-hint", children: t("thirdPartyHint") }),
            jsxRuntime.jsxs("div", { className: "dsh-smart-search-provider", children: [toggle("tavilyEnabled", "tavilyEnabled", "tavilyEnabledHint"), state.tavilyEnabled.text === "true" && jsxRuntime.jsx("div", { className: "dsh-smart-search-advanced", children: tavilyFields })] }),
            jsxRuntime.jsxs("div", { className: "dsh-smart-search-custom-list", children: [
              jsxRuntime.jsxs("div", { className: "dsh-smart-search-custom-title", children: [jsxRuntime.jsx("h4", { children: t("customSection") }), jsxRuntime.jsx("p", { children: t("customHint") })] }),
              state.custom.length === 0 && jsxRuntime.jsx("p", { className: "dsh-smart-search-hint", children: t("emptyCustom") }),
              ...state.custom.map(customCard),
              jsxRuntime.jsx("div", { className: "dsh-smart-search-actions", children: jsxRuntime.jsx(ui.Button, { variant: "outline", icon: jsxRuntime.jsx(ui.IconPlusOutlineRegular, { size: 14 }), disabled, onClick: () => props.addCustom(), children: t("addCustom") }) })
            ] })
          ], state.tavilyEnabled.text === "true" || state.custom.some((entry) => entry.enabled))
        ]
      });
    }

    function apply(ctx) {
      const t = ctx.locale.bind(NS);
      const css = `
        .dsh-smart-search-hero,.dsh-smart-search-section{box-sizing:border-box;border:1px solid var(--dsw-alias-settings-card-stroke);border-radius:16px;background:var(--dsw-alias-settings-card-fill);overflow:hidden}.dsh-smart-search-hero{display:grid;gap:16px;padding:18px;margin-bottom:16px}.dsh-smart-search-hero-head,.dsh-smart-search-section-head{display:flex;align-items:center;gap:10px}.dsh-smart-search-hero-head{justify-content:space-between}.dsh-smart-search-hero h3,.dsh-smart-search-section h3{color:var(--dsw-alias-label-primary);font-size:14px;font-weight:600;line-height:1.4;margin:0}.dsh-smart-search-badge{flex:none;border:1px solid var(--dsw-alias-link);border-radius:999px;color:var(--dsw-alias-link);font-size:11px;line-height:1;padding:5px 8px}.dsh-smart-search-flow{display:flex;align-items:center;flex-wrap:wrap;gap:8px}.dsh-smart-search-flow-item{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--dsw-alias-border-l3);border-radius:10px;color:var(--dsw-alias-label-primary);font-size:12px;font-weight:500;line-height:1.2;padding:8px 10px}.dsh-smart-search-flow-item small{color:var(--dsw-alias-label-tertiary);font-size:10px;font-weight:400}.dsh-smart-search-flow-arrow{color:var(--dsw-alias-label-tertiary);font-size:13px}.dsh-smart-search-hint,.dsh-smart-search-toggle p,.dsh-smart-search-custom-title p{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.65;margin:0}.dsh-smart-search-section{margin-top:12px}.dsh-smart-search-section-head{padding:14px 16px;border-bottom:1px solid var(--dsw-alias-border-l3)}.dsh-smart-search-section-number{display:grid;place-items:center;width:26px;height:26px;flex:none;border:1px solid var(--dsw-alias-border-l3);border-radius:8px;color:var(--dsw-alias-link);font-size:11px;font-weight:600}.dsh-smart-search-section-body,.dsh-smart-search-advanced{display:grid;gap:18px}.dsh-smart-search-section-body{padding:16px}.dsh-smart-search-toggle{display:grid;gap:7px}.dsh-smart-search-toggle label{color:var(--dsw-alias-label-primary);display:flex;align-items:center;justify-content:space-between;gap:16px;font-size:14px;font-weight:500}.dsh-smart-search-provider{display:grid;gap:14px;border-bottom:1px solid var(--dsw-alias-border-l3);padding-bottom:16px}.dsh-smart-search-advanced{display:grid;gap:18px;border-radius:12px;background:var(--dsw-alias-background-primary);padding:14px}.dsh-smart-search-custom-list{display:grid;gap:12px}.dsh-smart-search-custom-title h4{margin:0 0 5px;color:var(--dsw-alias-label-primary);font-size:14px}.dsh-smart-search-custom{border:1px solid var(--dsw-alias-border-l3);border-radius:12px;padding:12px;display:grid;gap:12px}.dsh-smart-search-custom-head{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:32px}.dsh-smart-search-custom-head strong{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);font-size:14px;font-weight:500}.dsh-smart-search-custom-head>span:last-child{flex:none}.dsh-smart-search-item-actions{display:flex;align-items:center;justify-content:space-between;gap:12px;border-top:1px solid var(--dsw-alias-border-l3);padding-top:8px}.dsh-smart-search-remove{color:var(--dsw-alias-label-secondary)!important}.dsh-smart-search-actions{display:flex;justify-content:flex-start;padding-top:4px}.dsh-smart-search-section.is-muted .dsh-smart-search-section-number{opacity:.55}@media(max-width:520px){.dsh-smart-search-hero{padding:15px;gap:14px}.dsh-smart-search-section-body{padding:14px}.dsh-smart-search-section-head{padding:12px 14px}.dsh-smart-search-flow{gap:6px}.dsh-smart-search-flow-item{font-size:11px;padding:7px 8px}.dsh-smart-search-custom-head{align-items:flex-start}}
      `;
      if (typeof document !== "undefined" && !document.querySelector("style[data-dsh-smart-search]")) { const style = document.createElement("style"); style.dataset.dshSmartSearch = "true"; style.textContent = css; document.head.appendChild(style); }
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), "smart-search: dictionaries");
      const card = new SmartSearchController(ctx.configForms.get(HOST_NS), ctx);
      ctx.effect(() => () => card.dispose(), "smart-search: form");
      ctx.effect(() => ctx.remote.$on("credentials/reference-updated", (ref) => card.refreshCredential(ref)), "smart-search: credential invalidations");
      ctx.effect(() => ctx.configForms.whileServed([HOST_NS], () => ctx.slots.inject("settings.section", () => ctx.slots.register({ name: "settings.section", id: "smart-search", order: 21, label: () => t("title"), locale: NS, inject: () => card.inject() }, SmartSearchCard))), "smart-search: settings card");
    }

    exports.NS = NS;
    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
  }
});

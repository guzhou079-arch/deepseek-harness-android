const DEFAULT_TIMEOUT_MS = 20_000;
const MAX_RESPONSE_BYTES = 2_000_000;
const DUCKDUCKGO_ENDPOINT = "https://html.duckduckgo.com/html/";
const BING_ENDPOINT = "https://cn.bing.com/search";

export class SearchProviderError extends Error {
  constructor(message, options = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "SearchProviderError";
    this.provider = options.provider;
    this.status = options.status;
    this.retryable = options.retryable ?? true;
  }
}

export function abortedError(cause) {
  const error = new SearchProviderError("Web search was cancelled", {
    cause,
    retryable: false,
  });
  error.code = "WEB_ABORTED";
  return error;
}

export function isAbortError(error, signal) {
  return signal?.aborted === true || error?.code === "WEB_ABORTED" || error?.name === "AbortError";
}

function validateQuery(request) {
  const query = typeof request?.query === "string" ? request.query.trim() : "";
  if (!query) {
    throw new SearchProviderError("Search query must not be empty", { retryable: false });
  }
  return query;
}

function resultLimit(request) {
  const value = Number(request?.maxResults ?? 8);
  return Number.isFinite(value) ? Math.max(1, Math.min(20, Math.floor(value))) : 8;
}

function parseBaseURL(value, provider) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new SearchProviderError(`${provider}: invalid API base URL`, { provider, retryable: false });
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.hash) {
    throw new SearchProviderError(`${provider}: API base URL must be HTTP(S), without credentials or a fragment`, {
      provider,
      retryable: false,
    });
  }
  return url.toString().replace(/\/+$/u, "");
}

function endpoint(baseURL, path, provider) {
  return `${parseBaseURL(baseURL, provider)}${path}`;
}

function operationSignal(external, timeoutMs) {
  const controller = new AbortController();
  const onAbort = () => controller.abort(external.reason);
  if (external?.aborted) onAbort();
  else external?.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(new Error("Search provider timeout")), timeoutMs);
  timer.unref?.();
  return {
    signal: controller.signal,
    dispose() {
      clearTimeout(timer);
      external?.removeEventListener("abort", onAbort);
    },
  };
}

async function responseText(response, provider) {
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > MAX_RESPONSE_BYTES) {
    throw new SearchProviderError(`${provider}: response is too large`, { provider });
  }
  if (!response.body?.getReader) {
    const text = await response.text();
    if (text.length > MAX_RESPONSE_BYTES) {
      throw new SearchProviderError(`${provider}: response is too large`, { provider });
    }
    return text;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_RESPONSE_BYTES) {
      await reader.cancel();
      throw new SearchProviderError(`${provider}: response is too large`, { provider });
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

function redactSecrets(value, secrets = []) {
  let text = String(value);
  for (const secret of secrets) {
    if (typeof secret === "string" && secret.length >= 4) text = text.split(secret).join("[redacted]");
  }
  return text
    .replace(/\bBearer\s+[a-z0-9._-]+/giu, "Bearer [redacted]")
    .replace(/\bsk[-_][a-z0-9._-]+/giu, "[redacted]")
    .replace(/((?:api[_-]?key|access[_-]?token|authorization)\s*[:=]\s*["']?)[^\s,"'}]+/giu, "$1[redacted]");
}

async function errorMessage(response, provider, secrets = []) {
  let detail = "";
  try {
    const text = await responseText(response, provider);
    const payload = JSON.parse(text);
    const candidate = payload?.error?.message ?? payload?.message;
    if (typeof candidate === "string") detail = redactSecrets(candidate, secrets).slice(0, 300);
  } catch {
    // Do not reflect arbitrary upstream HTML into logs or model context.
  }
  return `HTTP ${response.status}${detail ? `: ${detail}` : ""}`;
}

async function fetchText(options) {
  const {
    provider,
    url,
    init,
    signal,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    secrets = [],
    fetchImpl = globalThis.fetch,
  } = options;
  if (typeof fetchImpl !== "function") throw new SearchProviderError(`${provider}: fetch is unavailable`, { provider });
  const operation = operationSignal(signal, timeoutMs);
  try {
    let response;
    try {
      response = await fetchImpl(url, {
        ...init,
        redirect: "error",
        signal: operation.signal,
      });
    } catch (cause) {
      if (signal?.aborted) throw abortedError(cause);
      if (operation.signal.aborted) {
        throw new SearchProviderError(`${provider}: request timed out after ${timeoutMs}ms`, { provider, cause });
      }
      throw new SearchProviderError(`${provider}: request failed: ${cause?.message ?? String(cause)}`, {
        provider,
        cause,
      });
    }
    if (!response.ok) {
      throw new SearchProviderError(`${provider}: ${await errorMessage(response, provider, secrets)}`, {
        provider,
        status: response.status,
      });
    }
    return await responseText(response, provider);
  } finally {
    operation.dispose();
  }
}

async function requestJson(options) {
  const text = await fetchText({
    ...options,
    init: {
      ...options.init,
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        ...options.init?.headers,
      },
    },
  });
  try {
    return JSON.parse(text);
  } catch (cause) {
    throw new SearchProviderError(`${options.provider}: invalid JSON response`, {
      provider: options.provider,
      cause,
    });
  }
}

function normalizeSource(source) {
  if (!source || typeof source.url !== "string") return undefined;
  let url;
  try {
    url = new URL(source.url);
  } catch {
    return undefined;
  }
  if (!["http:", "https:"].includes(url.protocol)) return undefined;
  return {
    url: url.toString(),
    ...(typeof source.title === "string" && source.title ? { title: source.title.slice(0, 500) } : {}),
    ...(typeof source.snippet === "string" && source.snippet ? { snippet: source.snippet.slice(0, 4_000) } : {}),
    ...(typeof source.publishedAt === "string" && source.publishedAt ? { publishedAt: source.publishedAt } : {}),
  };
}

export class TavilySearchProvider {
  id = "tavily-search";

  constructor(resolveOptions) {
    this.resolveOptions = resolveOptions;
  }

  available() {
    const options = this.resolveOptions();
    if (options.enabled === false || typeof options.resolveApiKey !== "function") return false;
    try {
      parseBaseURL(options.baseURL, this.id);
      return true;
    } catch {
      return false;
    }
  }

  async search(request, signal) {
    const query = validateQuery(request);
    const options = this.resolveOptions();
    const apiKey = await options.resolveApiKey();
    if (!apiKey) throw new SearchProviderError("tavily-search: TAVILY_API_KEY is not configured", { provider: this.id });
    const payload = await requestJson({
      provider: this.id,
      url: endpoint(options.baseURL, "/search", this.id),
      init: {
        headers: { authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          query,
          max_results: resultLimit(request),
          search_depth: "basic",
          include_answer: false,
          include_raw_content: false,
        }),
      },
      signal,
      timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      fetchImpl: options.fetchImpl,
      secrets: [apiKey],
    });
    if (!Array.isArray(payload?.results)) {
      throw new SearchProviderError("tavily-search: response is missing results", { provider: this.id });
    }
    return {
      sources: payload.results.map((item) => normalizeSource({
        url: item?.url,
        title: item?.title,
        snippet: item?.content,
        publishedAt: item?.published_date,
      })).filter(Boolean).slice(0, resultLimit(request)),
    };
  }
}

export class KimiSearchProvider {
  id = "kimi-search";

  constructor(resolveOptions, id = "kimi-search") {
    this.resolveOptions = resolveOptions;
    this.id = id;
  }

  available() {
    const options = this.resolveOptions();
    if (options.enabled === false || typeof options.resolveApiKey !== "function") return false;
    try {
      parseBaseURL(options.baseURL, this.id);
      return true;
    } catch {
      return false;
    }
  }

  async search(request, signal) {
    const query = validateQuery(request);
    const options = this.resolveOptions();
    const apiKey = await options.resolveApiKey();
    if (!apiKey) throw new SearchProviderError(`${this.id}: its API key is not configured`, { provider: this.id });
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const payload = await requestJson({
      provider: this.id,
      url: endpoint(options.baseURL, "/tools/search", this.id),
      init: {
        headers: { authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          text_query: query,
          limit: resultLimit(request),
          timeout_seconds: Math.max(1, Math.min(60, Math.ceil(timeoutMs / 1000))),
          include_content: false,
        }),
      },
      signal,
      timeoutMs: timeoutMs + 2_000,
      fetchImpl: options.fetchImpl,
      secrets: [apiKey],
    });
    if (!Array.isArray(payload?.search_results)) {
      throw new SearchProviderError(`${this.id}: response is missing search_results`, { provider: this.id });
    }
    return {
      sources: payload.search_results.map((item) => normalizeSource({
        url: item?.url,
        title: item?.title,
        snippet: item?.snippet,
        publishedAt: item?.date,
      })).filter(Boolean).slice(0, resultLimit(request)),
    };
  }
}

export function decodeEntities(value) {
  const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/giu, (match, entity) => {
    if (entity[0] === "#") {
      const radix = entity[1]?.toLowerCase() === "x" ? 16 : 10;
      const digits = entity.slice(radix === 16 ? 2 : 1);
      const point = Number.parseInt(digits, radix);
      return Number.isSafeInteger(point) && point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : match;
    }
    return named[entity.toLowerCase()] ?? match;
  });
}

function plainText(value) {
  return decodeEntities(value.replace(/<[^>]*>/gu, " ").replace(/\s+/gu, " ").trim());
}

function attributes(tag) {
  const result = {};
  for (const match of tag.matchAll(/([:\w-]+)\s*=\s*(["'])(.*?)\2/gsu)) {
    result[match[1].toLowerCase()] = decodeEntities(match[3]);
  }
  return result;
}

function duckDuckGoURL(href) {
  let url;
  try {
    url = new URL(href, "https://duckduckgo.com");
  } catch {
    return undefined;
  }
  const target = url.searchParams.get("uddg");
  if (target) {
    try {
      url = new URL(target);
    } catch {
      return undefined;
    }
  }
  return ["http:", "https:"].includes(url.protocol) ? url.toString() : undefined;
}

export function parseDuckDuckGo(html, maxResults = 8) {
  const sources = [];
  const seen = new Set();
  for (const match of html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/giu)) {
    const attrs = attributes(match[0].split(">", 1)[0]);
    if (!/(?:^|\s)result__a(?:\s|$)/u.test(attrs.class ?? "")) continue;
    const url = duckDuckGoURL(attrs.href ?? "");
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const following = html.slice((match.index ?? 0) + match[0].length, (match.index ?? 0) + match[0].length + 5_000);
    const snippetMatch = /<[^>]+class=["'][^"']*\bresult__snippet\b[^"']*["'][^>]*>([\s\S]*?)<\//iu.exec(following);
    sources.push(normalizeSource({
      url,
      title: plainText(match[0].replace(/^<a\b[^>]*>/iu, "").replace(/<\/a>$/iu, "")),
      snippet: snippetMatch ? plainText(snippetMatch[1]) : "",
    }));
    if (sources.length >= maxResults) break;
  }
  return sources.filter(Boolean);
}

function rssField(item, name) {
  const match = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, "iu").exec(item);
  if (!match) return "";
  return plainText(match[1].trim().replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/u, "$1"));
}

export function parseBingRSS(xml, maxResults = 8) {
  const sources = [];
  const seen = new Set();
  for (const match of xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/giu)) {
    const source = normalizeSource({
      title: rssField(match[1], "title"),
      url: rssField(match[1], "link"),
      snippet: rssField(match[1], "description"),
      publishedAt: rssField(match[1], "pubDate"),
    });
    if (!source || seen.has(source.url)) continue;
    seen.add(source.url);
    sources.push(source);
    if (sources.length >= maxResults) break;
  }
  return sources;
}

export class BingSearchProvider {
  id = "bing-search";

  constructor(resolveOptions = () => ({})) {
    this.resolveOptions = resolveOptions;
  }

  available() {
    return this.resolveOptions().enabled !== false;
  }

  async search(request, signal) {
    const query = validateQuery(request);
    const options = this.resolveOptions();
    const url = new URL(BING_ENDPOINT);
    url.searchParams.set("q", query);
    url.searchParams.set("format", "rss");
    url.searchParams.set("count", String(resultLimit(request)));
    const xml = await fetchText({
      provider: this.id,
      url: url.toString(),
      init: {
        headers: {
          accept: "application/rss+xml, application/xml, text/xml",
          "user-agent": "DeepSeekHarness-SmartSearch/1.0",
        },
      },
      signal,
      timeoutMs: options.timeoutMs ?? 15_000,
      fetchImpl: options.fetchImpl,
    });
    const sources = parseBingRSS(xml, resultLimit(request));
    if (!sources.length) throw new SearchProviderError("bing-search: no parsable RSS results", { provider: this.id });
    return { sources };
  }
}

export class DuckDuckGoSearchProvider {
  id = "duckduckgo-search";

  constructor(resolveOptions = () => ({})) {
    this.resolveOptions = resolveOptions;
  }

  available() {
    return this.resolveOptions().enabled !== false;
  }

  async search(request, signal) {
    const query = validateQuery(request);
    const options = this.resolveOptions();
    const url = new URL(DUCKDUCKGO_ENDPOINT);
    url.searchParams.set("q", query);
    const html = await fetchText({
      provider: this.id,
      url: url.toString(),
      init: {
        headers: {
          accept: "text/html",
          "user-agent": "DeepSeekHarness-SmartSearch/1.0",
        },
      },
      signal,
      timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      fetchImpl: options.fetchImpl,
    });
    const sources = parseDuckDuckGo(html, resultLimit(request));
    if (!sources.length) {
      throw new SearchProviderError("duckduckgo-search: no parsable results (the free endpoint may have challenged or changed its markup)", {
        provider: this.id,
      });
    }
    return { sources };
  }
}

function extractURLs(content, maxResults) {
  const sources = [];
  const seen = new Set();
  for (const match of content.matchAll(/https?:\/\/[^\s<>()[\]{}"']+/giu)) {
    const url = normalizeSource({ url: match[0].replace(/[.,;:!?，。；：！？]+$/u, "") });
    if (!url || seen.has(url.url)) continue;
    seen.add(url.url);
    sources.push(url);
    if (sources.length >= maxResults) break;
  }
  return sources;
}

export class ModelSearchProvider {
  id = "model-search";

  constructor(resolveOptions, id = "model-search") {
    this.resolveOptions = resolveOptions;
    this.id = id;
  }

  available() {
    const options = this.resolveOptions();
    if (options.enabled === false || !options.model || typeof options.resolveApiKey !== "function") return false;
    try {
      parseBaseURL(options.baseURL, this.id);
      return true;
    } catch {
      return false;
    }
  }

  async search(request, signal) {
    const query = validateQuery(request);
    const options = this.resolveOptions();
    const apiKey = await options.resolveApiKey();
    if (!apiKey) throw new SearchProviderError(`${this.id}: its API key is not configured`, { provider: this.id });
    const model = await options.resolveModel();
    if (!model) throw new SearchProviderError(`${this.id}: no model is configured or available from the current route`, { provider: this.id });
    const messages = [{ role: "user", content: `Search the web and answer with sources: ${query}` }];
    const tools = [{ type: options.toolType || "builtin_function", function: { name: options.toolName || "$web_search" } }];
    let finalContent = "";
    for (let round = 0; round < 3; round += 1) {
      const payload = await requestJson({
        provider: this.id,
        url: endpoint(options.baseURL, "/chat/completions", this.id),
        init: {
          headers: { authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ model, messages, tools, stream: false }),
        },
        signal,
        timeoutMs: options.timeoutMs ?? 60_000,
        fetchImpl: options.fetchImpl,
        secrets: [apiKey],
      });
      const message = payload?.choices?.[0]?.message;
      if (!message || typeof message !== "object") {
        throw new SearchProviderError(`${this.id}: response is missing choices[0].message`, { provider: this.id });
      }
      const calls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
      if (!calls.length) {
        if (typeof message.content !== "string" || !message.content.trim()) {
          throw new SearchProviderError(`${this.id}: response contains neither search tool calls nor text`, { provider: this.id });
        }
        finalContent = message.content;
        break;
      }
      messages.push(message);
      for (const call of calls) {
        if (typeof call?.id !== "string" || typeof call?.function?.name !== "string") {
          throw new SearchProviderError(`${this.id}: malformed tool call`, { provider: this.id });
        }
        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: typeof call.function.arguments === "string" ? call.function.arguments : JSON.stringify(call.function.arguments ?? {}),
        });
      }
      if (round === 2) throw new SearchProviderError(`${this.id}: tool-call round limit exceeded`, { provider: this.id });
    }
    return {
      content: finalContent,
      sources: extractURLs(finalContent, resultLimit(request)),
    };
  }
}

function publicError(error) {
  const message = error instanceof Error ? error.message : String(error);
  return redactSecrets(message).slice(0, 500);
}

export class AutoSearchProvider {
  id = "auto-search";

  constructor(providers, resolveOrder) {
    this.providers = providers;
    this.resolveOrder = resolveOrder;
  }

  available() {
    return true;
  }

  resolve(id) {
    if (!id || id === this.id) throw new SearchProviderError("A concrete search provider must be named", { retryable: false });
    const provider = this.providers.get(id);
    if (!provider) throw new SearchProviderError(`Search provider is not registered: ${id}`, { provider: id, retryable: false });
    return provider;
  }

  async searchForced(id, request, signal) {
    const provider = this.resolve(id);
    if (!provider.available()) {
      throw new SearchProviderError(`${id}: provider is not configured or is disabled`, { provider: id, retryable: false });
    }
    const result = await provider.search(request, signal);
    return { ...result, provider: id };
  }

  async search(request, signal) {
    const query = validateQuery(request);
    const normalized = { ...request, query };
    if (typeof request?.provider === "string" && request.provider) {
      return this.searchForced(request.provider, normalized, signal);
    }
    const failures = [];
    const attempted = [];
    for (const id of this.resolveOrder()) {
      if (signal?.aborted) throw abortedError();
      if (id === this.id || attempted.includes(id)) continue;
      const provider = this.providers.get(id);
      if (!provider) continue;
      let available = false;
      try {
        available = provider.available();
      } catch (error) {
        failures.push(`${id}: ${publicError(error)}`);
      }
      if (!available) continue;
      attempted.push(id);
      try {
        const result = await provider.search(normalized, signal);
        const marker = `[Search provider: ${id}]`;
        return {
          ...result,
          provider: id,
          content: result.content ? `${marker}\n${result.content}` : marker,
        };
      } catch (error) {
        if (isAbortError(error, signal)) throw error;
        if (error?.retryable === false) throw error;
        failures.push(`${id}: ${publicError(error)}`);
      }
    }
    throw new SearchProviderError(`Automatic web search failed. ${failures.length ? failures.join(" | ") : "No provider is configured."}`, {
      provider: this.id,
    });
  }
}

export function mergeQueryResults(results, maxResults = 8) {
  const sources = [];
  const seen = new Set();
  const content = [];
  let provider;
  for (const result of results) {
    provider ??= result.provider;
    if (result.content) content.push(result.content);
    for (const source of result.sources ?? []) {
      if (!source?.url || seen.has(source.url)) continue;
      seen.add(source.url);
      sources.push(source);
    }
  }
  return {
    ...(content.length ? { content: content.join("\n\n") } : {}),
    sources: sources.slice(0, maxResults),
    truncated: sources.length > maxResults,
    ...(provider ? { provider } : {}),
  };
}

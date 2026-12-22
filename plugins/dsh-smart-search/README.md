# dsh-smart-search

Adds `auto-search` to DSH's normal `web_search` path. **Providers do not run in parallel.** DeepSeek official has priority whenever available, so automatic search can consume DeepSeek quota even when free and third-party search are enabled. There are three categories:

1. DeepSeek official (`deepseek-official` by default);
2. free search: best-effort Bing RSS, then DuckDuckGo HTML;
3. third-party search: Tavily followed by a configurable list of custom providers.

The custom list supports any number of named entries. Each entry has its own switch, API address, model/tool settings where applicable, and credential reference. Save one and add another; disabling an entry never deletes it. Enabled entries are tried sequentially from top to bottom. The UI has one “Add custom” action and no provider-specific preset entry. Legacy Kimi REST configurations remain supported for compatibility.

Tavily uses `POST /search`; Kimi entries use `POST /v1/tools/search`; model entries use `/chat/completions` with the configured tool protocol. Legacy standalone Kimi/model settings migrate into the custom list while retaining their provider IDs and credential references.

Tavily and custom-entry keys are saved independently through the credentials service and are not stored in the list JSON or YAML. Each newly added entry receives a distinct credential reference.

Use `web_search_with` only when the user explicitly requires a concrete provider ID. Forced calls do not fall back. `model: $current` follows the active chat model name, but the custom endpoint and credential still must be configured.

## Search pipeline (`web_research`)

With `pipelineEnabled: true` the plugin also registers `web_research`, which runs the whole search pipeline in one tool call:

1. **Plan** the question into 1–`pipelineMaxQueries` queries (simple questions stay at one query; comparisons and multi-part questions add clause, side, keyword and recency variants).
2. **Search** queries in parallel with `pipelineMaxConcurrency` bound, per-query timeout, cancellation forwarding, and partial degradation when some queries fail.
3. **Dedupe** by normalized URL (tracking parameters, fragments, `www.`, trailing slashes) and by reprint similarity (title + snippet), keeping the stronger representative and listing mirrors.
4. **Rank** by relevance, source authority and freshness (freshness weight rises for time-sensitive questions), with a per-domain cap in the top slots.
5. **Fetch selectively**: snippets are preferred; pages are fetched only when the top result's snippet is thin or irrelevant, or when `depth: "deep"` / verification wording asks for cross-checking. `pipelineMaxFetch` bounds the fetches.
6. **Extract** the main text (dropping navigation/scripts/forms) and pick the query-relevant sentences, bounded by character budgets so full pages never flood the context.
7. **Aggregate evidence** with stable ids, URL, title, publish date, excerpt and score breakdown; the rendered pack carries an untrusted-content notice and a cite-only-these-URLs instruction.

Successful results (whole pipeline and plain auto-search queries) are cached in memory with a TTL (`pipelineCacheTtlMs`) and LRU cap (`pipelineCacheMaxEntries`). Forced `web_search_with` calls never read or write the cache.

Configuration fields (all optional, defaults shown in `cordis.patch.yml`): `pipelineEnabled`, `pipelineMaxQueries`, `pipelineMaxConcurrency`, `pipelineMaxSources`, `pipelineMaxFetch`, `pipelineQueryTimeoutMs`, `pipelineFetchTimeoutMs`, `pipelineCacheTtlMs`, `pipelineCacheMaxEntries`.

## Rollback

Set `pipelineEnabled: false` to remove `web_research` and its prompt section while keeping the search providers unchanged. Restore the previous `dsh-smart-search` package, or disable the plugin and restore `web.searchProvider` to its previous value (normally `deepseek-official`). No chat model routes or credentials are modified by rollback. Caches are in memory and disappear on reload.

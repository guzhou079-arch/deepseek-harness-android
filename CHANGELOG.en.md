# DeepSeek Harness changelog

> Chinese original (authoritative and most up to date): [CHANGELOG.md](CHANGELOG.md).
> This English page mirrors it; if the two ever disagree, the Chinese one wins.

> Current release: `2.1` (v2.1 official; internal build 2.1.67 / versionCode 436). Every release installs **straight over
> the previous one** — same signing key, in-place upgrade, no uninstall (uninstalling wipes all
> app-private data).

---

## v2.1 official (internal 2.1.67 / 436) — Android shell rebuilt, settings, whale pet, voice and smarter search

**This is an official release**

The biggest changes since 2.0: a rebuilt Android shell and compatibility layer, a rebuilt Settings page, the Yin-Yang Fish desktop pet, voice chat, and a new web-search pipeline.

**Android shell and compatibility layer rebuilt**

This release replaces the whole Android shell and compatibility layer with a new set of parts — not an old base with a new coat. It is not a button you press, but three things you should feel day to day: **more stable, more secure, less stutter**.

- **More stable**: the engine has a watchdog — repeated startup failures back off and trip a fuse; when needed it rolls back to the last working version or enters safe mode. A stuck start falls to the rescue page instead of a white screen; critical failures leave a diagnostic record that can be investigated.
- **More secure**: the local bridge and page layer are tightened; local interfaces require a token, and file, voice and media paths go through a shared whitelist boundary. Share and notification entry points use guarded channels too.
- **Lighter and faster**: the cold-start path was rebuilt to cut repeated parsing and loading; long chats and the floating overlay no longer read an entire session into memory at once; streaming Markdown parsing is cached, so long replies and code blocks scroll more smoothly.
- **Capabilities live in the new shell**: notifications use a custom self-drawn card with notification history; the native Yin-Yang Fish pet (blue DeepSeek, black Harness; Split / Merged / Loop); voice uses on-device recognition (SenseVoice) followed by system TTS; first install has a five-step permission guide.

**Settings: 12 sections**

The old single overview is gone. Settings now lists 12 sections directly: Model roles, System permissions, Plugin switches, Voice, Life assistant, Local knowledge base, Backup & migrate, Logs, Notification history, Safe mode, Build environment, and About. Engine & maintenance, Document preview and Desktop pet remain separate entries. Every page was rebuilt for phones: fewer emoji headings, folded explanations, and one primary action at the bottom.

**Yin-Yang Fish desktop pet**

The floating bubble is now a pair of whales: blue for DeepSeek, black for Harness. It loops by default; tap it to greet and open the panel, press and drag to move it. The panel switches between Split / Merged / Loop. Animation stops when the screen is off or the pet is hidden; if the artwork fails to load it falls back to the old bubble. Settings → Desktop pet uses the new artwork and wording.

**Voice chat**

Turn it on under Settings → Voice → Wake (“Voice chat” card). A microphone appears beside the input bar:

- Tap once to start listening, tap again to send.
- Recognition runs on-device (SenseVoice); the text goes straight into the current chat.
- Replies are read aloud sentence by sentence with the system TTS, then listening resumes.
- Tap during playback to interrupt and talk; tap during recognition, sending or waiting to cancel that round; long-press the microphone to leave voice chat.
- It does not take space in the composer; off by default; microphone permission is required.

**First-install guide**

After a fresh install or clearing data, the first launch shows five steps: Basic setup → Automation permissions → Background permissions → Optional permissions → Self-check. The middle three can be skipped; the first screen has “Just chat for now”. Each step re-reads the live permission state; a failure shows a reason and a fix entry; progress resumes after quitting. Covered installs do not show it automatically; reopen the read-only version from About → Android shell settings.

**Notifications: history and a custom card**

- Settings has a new Notification history page: the latest notifications sent by the app (up to 100), tap for the full text, clear all.
- Tapping a notification no longer opens the system's grey AlertDialog. It opens a card matching the interface: title, scrollable body (up to half the screen), selectable text, and a full-width Close button, in dark or light.

**Web search: plan first, answer with sources**

The new search pipeline (`web_research`) is on: it splits a question into multiple queries, searches in parallel, removes duplicates, ranks by relevance, authority and freshness, fetches full pages only when needed, then hands the evidence to the model. Complex questions use the multi-step path; simple ones a single `web_search`. Results keep source links and publication time. The cache is in memory (5 minutes, 64 entries by default).

**Startup and engine**

- Three cold-start optimisations (entry-config cache, plugin-loading traversal, config read/write cache) cut repeated parsing and loading. Results vary with the device and background load; we do not promise a fixed number of milliseconds.
- The bundled engine is now DeepSeek Harness 0.3.0-rc.2: sessions, tools, models and the front-end plugin framework move to the 0.3.0 line.

**Other**

- GIF attachments with transparency are no longer treated as opaque; the transparent area is preserved.
- The system Back button is layered: it closes the sidebar first; in Settings, a section page returns to the list, then closes Settings instead of leaving the app.
- Text or files shared from another app appear in the in-tray (attachments over 32 MB are rejected); tapping a notification returns to the app or the matching chat. Shared temporary files are cleaned up after 7 days.
- LAN collaboration has been retired; the old zip import is disabled; backup/migrate uses the current `.dshbackup` format.


**Install / upgrade**

Starting from 2.0, this release installs over the previous one with the same signing key; chats, settings and plugins stay. No uninstall is needed (uninstalling wipes all app-private data). The first launch after upgrading takes a little time to unpack the new build — let the progress bar finish. A backup before upgrading is recommended: Settings → Backup & migrate → Back up now. Requires Android 8.0+.

---

## v2.0 official — no wallpaper in the package

**This was an official release**

The package no longer ships the dark-blue starfield background or the custom-background slot; the interface draws its own gradient. Two visible changes: the package is a bit smaller, and a missing image can no longer expose a white patch. Everything else looks the same.

The log viewer in Settings is new too. Most engine logs are routine chatter — session management, tool registration broadcasts, model-list polling — and one session can produce tens of thousands of lines, burying the few real errors. Routine lines are now filtered out by default; you can search by word or show only error-looking lines.

One long-standing bug is fixed: the “Open / Folder / Share” buttons often did nothing, because they talk to the app over a route that requires a local token the web page cannot see. The engine now relays it, and when the token is unavailable it says so instead of failing silently.

---

## v1.49.6 official — English text in the Chinese UI

**This was an official release**

Some places in the console were half Chinese, half English: desktop-pet settings, sliders, the memory panel, user profile and more, even with Chinese selected. Only the English dictionary had been registered; lookup order is “current language → English fallback”, so Chinese found nothing and fell through to English. Those plugins now include Chinese entries; when the language is unavailable at load time they show the original text instead of defaulting to English. A gate now refuses a package whose plugin dictionaries lack Chinese.

Install robustness: on some devices the app's own directory loses its owner (after switching root managers, restoring a whole tree from backup, or cloning to a new phone). A plugin link becomes unreadable and the engine cannot start, while the UI only says “startup failed”. Startup now checks first, moves unreadable links aside as evidence (not deletes), names the remaining unreadable ones and tells you how to fix them. It reports but does not silently rebuild, since rebuilding would overwrite your plugin configuration.

The wallpaper image is gone from the release package: the built-in dark-blue starfield and the custom-background slot are both removed; the front end supplies its own gradient. The package is smaller and cannot expose a white patch. The splash screen was also replaced: the old 1080×1920 stage layout left too much blank space on narrow phones; the new one is a translucent glass card with a white whale, an occasional diagonal glint, and a progress bar.

---

## v1.49.5 official — three plugins failed to load

**This was an official release**

After the previous version was installed, several places disappeared: “Console” in Settings, the quota slider for models, and the memory panel in the sidebar. A line at the top said `Failed to load plugins / 3 entries did not activate`.

It was not the phone and not a bad install. Those three plugins had their translations declared after the first use: `const`/`function` ordering put the translator after its first call. Front-end plugins execute synchronously at load time, so the plugin deactivated on the spot. Syntax checks, signing and static checks all looked fine; only a real run exposed it. The declarations are moved to the front in four files (the console exists twice in the package). As a gate, the build now really loads every built-in front-end plugin the way a browser would, and refuses to ship if one fails. Version 1.49.4 was skipped because it was an internal build and was not released.

---

## v1.49.3 official — edit a batch of files, roll the whole batch back

**This was an official release**

New: **multi-file transaction editing**. Previously files were edited one at a time; halfway through fifty files there was no way to undo the whole batch, and a bad location was hard to trace. Now a batch is committed at once: every location resolves and every check passes before anything is written; any single failure writes nothing; an error during writing restores from backup; and one command rolls the whole batch back. Locations use symbol names and context rather than line numbers, so inserted or deleted lines do not shift them. Multiple edits to the same file are sorted by range and overlapping ranges are rejected. Renames also check for remaining references to the old name. Hundreds of files fit in one batch on the phone.

Also:
- **Custom API endpoints work again**: packaging had deleted `openai-completions.js` while a lazy loader still imported it; any OpenAI-compatible custom endpoint crashed. The file is shipped again and the build checks that it is present.
- **Wallpaper back to default**: the previous build shipped a custom wallpaper; this one uses the default gradient.
- **Tool gate off by default**: a new-session switch that only exposed `bash` and unlocked tools on demand was on by default and made people think the tools were gone. It is off.
- **Install**: previous 1.49.2 (code 308), this 1.49.3 (code 310); same-signature in-place upgrade keeps chat history, plugins and settings. In-app update looks at the version name, so a same-name rebuild is not offered.

---

## v1.49.2 official — if startup gets stuck, it can recover

When the progress bar stopped halfway, the page used to stop with it and even the recovery entry was out of reach. It now falls back to the rescue page automatically.

The rescue page has a new “Re-unpack kernel” button: when program files are incomplete and startup keeps failing, it re-extracts the program from the package and starts again. If even the rescue page cannot be reached, long-press the launcher icon and choose “Start in safe mode”. These operations do not delete chats or memory; they only rebuild the program files.

When the engine is actually up but the web layer will not open, the rescue page offers “Open in system browser”: it hands the token-bearing local address (`127.0.0.1`) to the browser. The address contains the local access token; it is only meaningful on the phone — do not screenshot or share it.

The startup log no longer gains `could not open the default browser because spawn xdg-open ENOENT`: Android has no xdg-open, and the engine called it on every start and failed. That call is now disabled. Old lines already in the log stay; they do not affect use.

---

## Internal builds v1.49–v1.49.4 (not publicly released)

- **v1.49.4 (305)**: returning from the background no longer counts as “load failed”. The 90-second watchdog now pauses while the app is in the background and gives a fresh 90 seconds on return; a real stall first tries a quiet page reload before showing the rescue page.
- **v1.49.3 (301, 304)**: the keyboard Enter key works in chat while the model is replying (newline when idle; queue/interrupt when busy); one corrupt session no longer breaks the workspace module and greys out the whole picker; recycle-bin directories are no longer treated as projects; workspace startup degrades instead of vanishing.
- **v1.49.2 (300)**: unpacking skips an individual bad file instead of stopping; partial files are removed before reporting; errors state the file index, remaining internal storage, package size and package self-check; less than 200 MB free is reported before unpacking; diagnostics include free space and self-check.
- **v1.49 test build**: fixes the 82% unpack stall after upgrade (write to a temp file then rename); detects a runtime kernel generation that does not match the UI and falls back to the bundled one; time-machine restore from `.dshbackup` (takes a snapshot of current state first); “Back up now” works end to end and uses the bundled backup script; the terminal falls back to `sh` when `bash` is absent; plugin load failures show the real error; a slow first launch no longer counts as a failed entry; incomplete extraction is reported immediately.

---

## v1.48 — build environment installs again, a crew skill, clearer ledger wording

**The build environment installs**

Downloading the three-part build environment from Settings used to stall at unpacking. It now installs, and once it is in you can compile and package on the phone. If you were stuck there, just hit install again — no need to delete the old directory first.

**A crew skill**

New skill `dsh-crew`. Seven roles — writing, research, backend, frontend, verification, audit, build & ops — each with one card saying what it does, what it does not, what it delivers and how "done" is judged. Work is pulled, not pushed: `crew pool` lists what can be picked up, `crew pull <role>` claims one and prints the full brief, `crew shift` prints a round's starting list, one task per person. The roster and the task board live in the app data directory and survive closing the session.

**The ledger no longer mixes cards**

Reconciliation now compares within the same card, so another card's transactions no longer land in this card's difference — and the tool no longer "corrects" a good entry against a wrong difference. On the panel, "this month's balance" is now "this month's net spend / net income": it was always the month's net flow, not the balance on the account, and the old name read like a balance.

**More patience on first launch**

After an upgrade or a fresh install, the first launch now waits up to 90 seconds for the page. It used to give up after 45 and say the page never loaded — easy to misread on a slower machine or right after unpacking.

**Other**

- Avatar and English display name show up again.
- The QQ group entry is under Settings → Console, group 1050918023.

---

## v1.47 — sixteen divination disciplines, a plugins & skills settings page, hot kernel switching

**Divination skill `dsh-zhanbu`: sixteen disciplines**

- Liuyao, meihua, qimen, liuren, taiyi, bazi, star observation, ziwei (with major/minor limits), jinkou, huangji jingshi, xiao liuren, Zhuge shenshu, five-grid name analysis, xuankong feng shui plus bazhai, jinsuo yuguan and yinzhai orientation.
- Everything is computed on the phone: no network, no API calls, works with no signal. Each discipline documents how to use it, which source book it follows, and what it cannot do.

**New "Plugins & skills" settings page**

- Skill list with real switches: off means it is dropped from the session context, and the choice survives a restart.
- Self-built plugin list, one tap to open its panel.

**Search now uses the official standalone Search API**

- No longer routed through the model context, so it is cheaper in tokens and answers faster.
- Fallback chain `deepseek → tavily → bing`, the next provider takes over when one fails. Once it falls back, the query goes to that provider instead.

**Hot kernel switching**

- Ships with `0.2.1-rc.5`. Drop a kernel package in, one tap in settings and one restart to switch.
- The package is verified before it is accepted; anything off is refused and the built-in tree is used instead. To go back deliberately, delete `files/kernels/active.json` and restart once.

**Steadier installs**

- Kernel packages and build-env manifests are contained, so a malformed one cannot write outside its directory.

**Panels and screen reading**

- The sidebar "Who am I" panel now shows an empty state instead of a blank page on a fresh install.
- The accessibility service can now read inside third-party apps. You have to enable it yourself in system settings; whatever UI text it reads enters the current conversation just like a screenshot, so keep it off on chat, banking and payment screens. Turn it off whenever you want.

**Sharper ledger**

- The same transaction arriving through two channels is recorded once, with no double charge.

**Virtual screen and screenless control**

- The preview window can be turned off; when collapsed it docks to the left or right edge.
- New `dsh-apx` skill: **requires a rooted phone with the grant**. Without root it simply says it cannot work. With root it operates the target app in the background — no preview window, no touching your main screen; database writes touch someone else's data, so back up first.

---

## v1.46 — delete sessions, roll back a conversation, progressive tool loading

**Sessions**

- Delete a session: **long-press** the row in the sidebar (right-click on desktop) → confirm → gone.
- Roll back a conversation: **long-press one of your own messages** → confirm → fork back to just before it. This goes through the official fork path, so model context and UI both return to that point.
- Both confirm dialogs are drawn in-page (the App WebView has no `window.confirm`); after deleting, the row is only visually dimmed and left for React to remove — no white screen.

**Tool gate — progressive tool declarations (on by default)**

- Instead of pushing every tool declaration into context at the start of a turn, the model first sees only `tool_load` and requests what it needs, effective on the next request. This saves the tool-table tokens paid on every turn.
- `bash` stays resident and is never gated.
- To restore the old behaviour: put `{"enabled": false}` in `$DSH_HOME/tool-gate.json`; takes effect in a new session, no need to remove the plugin.

**Memory system ships with the app**

- A memory panel in the sidebar (`/memory`): hot memories, lessons, user profile and search in one page.
- Neuron hub: every user message first triggers a related-memory lookup; only hits are injected for that turn.
- On first run the memory tools are laid down under `/sdcard/DeepSeekHarness/tools` and the database is created if missing; existing files are never overwritten. Data lives in `/sdcard/DeepSeekHarness/memory` and survives uninstalling the app.

**New panels and skills**

- User profile (nickname / how to address you / tone), Another Me (a second identity fully isolated from the memory DB), food recommendation cards.
- New skills: `dsh-video` (photos/clips → finished mp4), `dsh-flashgou` (Taobao Flash Sale ordering, payment still done by you), `doc-tidy` scripts.

**Kernel upgraded to `0.2.1-rc.5`**

- Includes the attachment-layer EINVAL fix: a failed attachment is no longer misread as a network error and retried silently.

## v1.45 — workspace picker, layered back button

- The workspace directory picker can see real internal storage, and browses from the filesystem root once root is granted; fixes the default-argument fallback to `os.homedir()` and `opendir("/")` failing with `EACCES`.
- Layered back button: collapses the sidebar first when open; self-heals the plugin error page; "exit" now sends the app to the background without restarting the engine or losing sessions; in-page back only calls `goBack` when the previous entry is a local URL.
- Wide windows (>700px) no longer guess the sidebar state from button text.
- Build chain: the forced-overlay list now includes the real build input `selfbuild/build-overlay/dshroot`, and both `lib/...` and `dshroot/...` overlay layouts are normalised.

## v1.44 — the whale is back on the splash

- The fallback splash shows the official DSH whale again, drawn from the same vector path the launcher icon uses (`ic_whale_black`): white on dark backgrounds, ink-black on light ones.
- Fixes the black square: `ic_launcher` carries its own white plate, and `setTint` recoloured plate and whale alike into one solid block — which is why the whale never appeared.
- The whale breathes very slightly with the halo; the progress ring and dot still draw on top. The app icon and the WebView boot film are unchanged.

## v1.43 — in-chat multi-model answers and root authorization fixes

**Multi-model answers in the current chat**

- The multi-model picker now lives in the chat header. Select 2–6 models and keep using the current composer; models answer sequentially in one reply.
- Fixes the actual send path, getter-only RPC wrapping, and repeated configuration prefixes.
- Fixes the real `toolHistory` shape silently falling back to ordinary chat.
- Fixes empty answers and leaked tool protocol caused by participants inheriting the main agent's task: participants now receive only the current user message plus a dedicated system prompt.
- Fixes engine-injected time/instruction messages being mistaken for the user's text, which left participants answering a bare timestamp.
- All 31 unit/integration tests pass; real paid multi-model requests still need acceptance testing.

**Root authorization**

- A detected `su` that has not been authorized is no longer misreported as “no root on this device”; the authorization button stays enabled.
- Tapping the button starts a fresh authorization request, and the permission page refreshes after the probe finishes.
- Devices without a detected `su` keep the button disabled instead of offering an ineffective authorization entry.
- Actual authorization on ReSukiSU still requires on-device verification.

**Native fallback splash**

- Removes the whale mark inside the progress ring while keeping the glow, ring, DSH text and status message. The app icon is unchanged.

---

## v1.42.4 — safer restores and end-to-end release verification

- Full-site snapshot restores now verify every file hash, entry path, duplicate path and exact extracted size. Writes require an explicit `--yes`.
- A `BeforeRestore_<timestamp>` safety snapshot is created before restoration, with a rollback path if the operation fails.
- Legacy dshhome restores no longer hide extraction errors behind a truncated pipeline.
- Packaging records each independent asset's source, APK path and SHA-256, then checks the final signed APK byte for byte.
- Privacy checks reject purge artifacts and require an empty distribution dependency list.
- Failed install preflight checks now stop the flow; rollback candidates can be strictly compared with a known-good APK.
- Releases are created as drafts, and the APK size and SHA-256 are verified before publication.

## v1.39.5 — install the document-preview engine in one tap

- **The missing piece for document preview**: previewing docx / xlsx / pptx needs a LibreOffice
  engine (~48 MB download, ~150 MB on disk). It was never shipped inside the APK, so opening those
  documents simply failed with no visible reason. You can now install it from Settings.
- **How**: Settings → “文档预览” → “下载并安装”. It downloads, unpacks and verifies itself, and
  **works immediately — no engine restart**; the next document you open previews fine.
- **If you skip it**: only those three document types are affected; chat, models, the console and
  everything else keep working.
- The engine lives in app data and **survives in-place upgrades**, so you download it only once.
- Also: the changelog now includes the missing 1.39.4 and 1.39.5 entries.

## v1.39.4 — console tolerates a missing service, tap an APK in chat to install

- **The Console page tolerates a missing service.** On a clean 1.39.3 install the console works.
  It only broke when a plugin that takes over model selection (such as the reasoning-effort slider
  used on the maintainer's device) left the service it reads unavailable: the old code either hid
  the tab or, in internal builds that were never published, rendered a blank page. It now shows a
  "service not ready" message instead, and the tab sits after "Agent presets".
- **APKs in chat install directly.** Tapping an APK file card used to be handed to the system file
  viewer, which answered "cannot preview". It now opens the installer.
- **Leave safe mode from the launcher.** While in safe mode, long-pressing the app icon offers
  "Exit safe mode".

## v1.39.3 — new splash screen and a slider-based model picker

- **Splash screen**: cold starts show a loading animation instead of a black screen.
- **Model picker as a slider**: reasoning effort is now a drag control.

## v1.39.2 — no more blank page after the engine is restarted

- **A watchdog respawn no longer leaves a blank page.** The old code navigated the WebView the
  instant it respawned the engine, before the port was listening: the page hit
  `ERR_CONNECTION_REFUSED` and nothing ever navigated again, so it stayed stuck until you
  swiped the app away. It now waits until the engine actually answers before navigating
  (up to 40 s). Measured on device: `kill -9` the engine → the page comes back on its own
  12 s later with the session history intact.
- **LAN mode can read the engine token again.** In LAN mode the engine prints
  `http://0.0.0.0:3080/?token=…`; the old parser hard-coded a `127.0.0.1` prefix and matched
  nothing, so the switch flipped on while the link list stayed empty. Parsing is now
  host-agnostic and normalises to loopback; the token itself is unchanged.
- **In-place upgrades now refresh the runtime binaries.** Only *missing* files used to be
  extracted, so same-named files (node, the `.so` set) were never updated — a new package
  paired with an old runtime showed up as `CANNOT LINK EXECUTABLE … libz.so.1 not found` or
  `ERR_MODULE_NOT_FOUND`, with logs that never hinted the package had not been swapped in.
  Extraction is now keyed to an install stamp (`versionCode@lastUpdateTime`).
- The previous instance's token is cleared when the engine exits, so LAN links no longer
  carry a dead token (which opened a page of 401s).

## v1.39 — kernel 0.2.1-rc.2

- Bundled kernel updated to `@deepseek-ai/dsh 0.2.1-rc.2` (the upstream build that adds the
  new model label UI and the new model API surface).
- The wallpaper picker's style hook follows the upstream rename, so custom wallpapers stay applied.

## v1.37 — take a photo straight from the attachment picker + notification taps go to the session

- **Take a photo from the attachment picker**: the "Add image" dialog now has a **Take photo** entry, and
  the shot is attached right away — no detour through the gallery first.
  - images only; the existing "choose from gallery / files" path is unchanged;
  - if the camera will not open, no picture comes back, or storage permission is missing, you get a clear
    message and can fall back to the gallery.
- **Notification taps go straight to the session**: tapping a task-completion alert now lands you in the
  session itself, instead of showing a summary card first and needing a second tap to get through.
  - notifications with long bodies — release notes, post-boot self-check — keep their card.
- **Fix: on some phones task-completion alerts had no banner and made no sound**:
  - older versions had created the channel at default importance, and Android never lets an app raise a
    channel's importance afterwards — so switching it to high in code simply had no effect;
  - this release checks once on the first launch after the upgrade and, if it finds the old
    low-importance channel, deletes and recreates it at high importance; it does this only once, so it
    will not override the importance you pick yourself in system settings later.
- **This is the first release you can get through the in-app one-tap upgrade**: if you are on v1.36, just
  upgrade inside the app; for v1.35 and older, keep installing from the browser / mirrors as before.

> Upgrading works as before: install straight over the previous version — same signing key, **no uninstall**
> (uninstalling wipes all app-private data).

---

## v1.36 — one-tap in-app upgrade + eight tools back in the list

- **One-tap upgrade inside the app**: once a new version is detected you can download and install it right in
  the app, with no detour through a browser.
  - **Multi-source download with fallback**: the official direct link and the China-friendly mirrors are all
    candidates; whichever responds first is used, a stalled one is dropped for the next;
    if a downloaded package fails verification, the next source is tried automatically;
  - **HTTP Range resume**, so a flaky connection does not mean starting over;
  - **SHA-256 verification** after the download; the system installer is invoked only once it passes;
  - this release itself installs the old way (older versions download it from a browser); after that, later
    versions can be upgraded from inside the app.
- **Fix: eight tools were not loaded from older packages** (the most important item in this release):
  - because a plugin declared its parameters in a non-compliant way, the `dsh-tool-shizuku` plugin failed to
    load as a whole, so eight tools — privileged execution, notifications, clipboard, scheduled tasks,
    voice input and text-to-speech among them — never appeared in the tool list;
  - fixed here: all eight are available again (whether they actually run still depends on the matching system
    permissions and service state).
- **Notifications**:
  - task-completion alerts get their banner and vibration back instead of quietly sitting in the shade;
  - quieter post-restart self-check notifications (they only speak up when there is enough to report);
  - fixed the occasional "empty message" notification;
  - notification taps: the session-creation request was missing its auth header (the engine used to reject it).
- **New "notification history" in the console**: read the full text of the most recent 100 notifications.
- **Expense tracking**: more phrasings such as "already paid" are recognised, so Alipay/WeChat transactions are
  missed less often.
- **Stability and hardening**: verification of backup archives, safer file read/write boundaries, a local-request
  fence for the virtual display, and one unified channel for engine calls; plus fixes for several API-call errors
  and a leaked connection resource.

> Upgrade as before: same-signature install over the top, **no uninstall** (uninstalling wipes all app data).

---

## v1.35 — life-scene hub + on-device knowledge base and LAN collaboration + deep-work and office skill matrix

- **Proactive life scene engine**:
  - **Morning briefing and evening review**: in the morning it gathers the parcels to collect (pickup code +
    pickup point), the budget and active tasks; in the evening it reviews today's spending by category and
    hard-reminds you about parcels not collected yet;
  - **Ambient life awareness**: verification codes extracted and copied in milliseconds, WeChat/Alipay/bank
    transactions recorded automatically, parcel pickup codes recognised automatically.
- **On-device personal knowledge base with instant full-text search (Local RAG)**:
  - zero-token on-device semantic search, a pure native inverted index with N-gram tokenisation;
  - **Quick Clip** files notes away and indexes them incrementally in real time;
  - a dedicated "local knowledge base and full-text search" page in the console.
- **LAN mesh across devices, with over-the-air file drop**:
  - open the phone's DSH console from a computer's browser;
  - two-way clipboard sync between devices within a second;
  - send large files from the computer to the phone, with MD5 verification.
- **Deep-work and audit-trace engine**:
  - `dsh-code-craft`: five-dimension industrial code review, production-grade refactor diffs, unit tests and mocks;
  - `dsh-data-craft`: zero-dependency fast data cleaning and pivoting, native good-looking charts, deep
    root-cause analysis of business anomalies;
  - `dsh-deep-research`: 10+ dimension trade-off matrices and big-tech-grade RFC/ADR architecture proposals;
  - `dsh-scrum-master`: WBS task breakdown, Mermaid agile Gantt charts and critical-path analysis;
  - every deep task emits a structured workflow plus a local audit card (`/sdcard/Download/DSH_WorkLogs/`).
- **Four high-end office skills**:
  - `dsh-doc-publisher`: Word/DOCX business and government document publishing (zero-dependency export of a
    standard .docx with headings, multi-level numbering and auto-fitting tables);
  - `dsh-excel-copilot`: Excel multi-sheet alignment and formula automation (heterogeneous header merging,
    SUM/AVG formulas injected into .xlsx);
  - `dsh-meeting-copilot`: meeting-transcript noise reduction and action-item extraction (three-layer structured
    minutes plus a group announcement for WeCom/Feishu);
  - `dsh-mail-craft`: workplace-tone official letters and mail advice (three registers: upward reporting, formal
    official letter, cross-team coordination).

> Upgrade as before: same-signature install over the top, **no uninstall** (uninstalling wipes all app data).

---

## v1.34 — reasoning-effort switching and mobile interaction polish

- **Model and thinking-level picker fixed on mobile**:
  - fixed a `blur` event conflict when touching the screen while the software keyboard collapses, which made the
    model picker "flash closed / feel unresponsive";
  - declared `reasoningEfforts` for third-party reasoning models (Gemini-3.7, the Claude Thinking series and
    others), so reasoning depth (`low / high / max`) can be picked right from the popup above the input box.
- **Settings console layout: responsive and slimmer**:
  - rebuilt the mobile responsive layout (media queries), fixing title wrapping and squeezed buttons on narrow screens;
  - removed duplicated configuration entries; the UI is cleaner and tighter.
- **System environment and stability**:
  - a more complete native safe mode and failure-recovery fallback.

---

## v1.33 — native console merged into the web settings page + official productivity skills bundled + terminal and interaction polish

- **Console rebuilt as a native settings page (`android-console`)**:
  - the standalone Android console became a "Console" panel inside DSH's web settings, styled to match "General settings";
  - it manages data extraction, engine state (start/restart/stop), rescue mode (safe mode / config import and
    export), system permissions, plugin switches, the build environment and time-machine backups in one place;
  - the native console is now a minimal rescue screen (it steps in only when files have not been extracted yet or
    the engine is misbehaving).
- **Full set of official and practical skills bundled (built-in skills)**:
  - eleven bundled skills, ready out of the box:
    - `dsh-diagram`: modern, good-looking architecture diagrams for codebases and business logic (Mermaid / inline SVG);
    - `dsh-slides`: automated design and generation of modern decks (PPTX);
    - `dsh-storyboard`: short-video storyboards and motion-effect scripts;
    - `dsh-memory-sync`: cross-session long-term memory hub with distillation and retrieval;
    - `dsh-doc-tidy`: zero-dependency, no-click batch processing and statistics for Office documents (xlsx/docx/pptx);
    - `dsh-backup`: time-machine full-site one-tap backup, snapshot management and cross-device migration;
    - `dsh-doc-search`: second-level lightweight indexing and smart search over local code and docs (Local RAG);
    - `dsh-mobile`: Android accessibility and app-automation plumbing;
    - `dsh-review`: independent cross-vendor multi-model review;
    - `dsh-tier`: model effort tiering and dynamic task routing;
    - `dsh-web-crawler`: scraping public web pages and structured data.
- **System environment and terminal compatibility fixes**:
  - fixed a terminal startup failure caused by a missing `SHELL` environment variable on Android, with a reliable
    system-shell fallback;
  - better console interaction feedback: confirmations and hints now use global overlays (modal/toast) so they are
    not lost at the end of a long scrolling page.

> Upgrade as before: same-signature install over the top, **no uninstall** (uninstalling wipes all app data).

## v1.32 — time-machine full-site backup + local code/doc RAG engine

- **Time-machine full-site backup (`.dshbackup`)**:
  - a one-tap "time-machine full-site backup" card on the console home page;
  - pure Node.js built-in modules, zero dependencies, packaging in seconds — sessions, memory database,
    configuration and skill assets archived in a moment;
  - the `dsh-backup` skill is bundled: snapshot creation, verification, listing and cross-device restore.
- **Smart search/Q&A over local code and technical docs (Local RAG)**:
  - a lightweight multi-dimensional retrieval and chunking engine tuned for phone-class resources;
  - the `dsh-doc-search` skill is bundled: second-level project indexing, cross-file keyword search and
    structured context extraction.
- **Startup and console visuals**:
  - the startup orbital progress ring got finer animation and support for both themes;
  - invasive hooks into the floating window and the clipboard were removed completely, keeping system interaction
    clean and smooth.

> Upgrade as before: same-signature install over the top, **no uninstall** (uninstalling wipes all app data).

## v1.31 — engine core upgraded to 0.2.0-rc.2, plus polish

- **Engine core upgraded to 0.2.0-rc.2**: follows the upstream core and fills in Android platform compatibility.
- **Startup transition rebuilt**: the crude countdown and progress bar are gone, replaced by the official dark,
  minimal look with a soft breathing animation that hands over seamlessly to the web UI.
- **Memory panel fixes and improvements**:
  - fixed mount-prefix path matching, restoring the memory list and its statistics;
  - added safe-area padding for the mobile status bar and tuned the spacing of titles and icons;
  - strengthened the SQLite concurrent-write timeout for stabler multi-module concurrent access.
- **Image input completed**: the multimodal input type declaration was filled in, so multimodal models are no
  longer mistaken for text-only models and images are no longer stripped from attachments.
- **Low-level compatibility fixes**:
  - fixed session-write failures (`EACCES`) caused by hard links in the private directory on some devices;
  - pure-JS image decoding and format reporting aligned;
  - bundled ripgrep and the dynamic-library load path completed.

> Upgrade as before: same-signature install over the top, **no uninstall** (uninstalling wipes all app data).

## v1.30 — desktop pet + fluid notification card + cross-vendor review skill

**New: desktop pet (the floating ball grows up)**
- The ball is no longer just a launcher: **tap it and it "speaks"** (a speech bubble), and tapping the bubble
  opens the chat panel; the bubble closes when you tap elsewhere or when nothing happens for three seconds, and
  it follows the ball when you drag it.
- Bubbles take turns showing: a line, account balance, usage today, last-turn cost, peak/off-peak windows and
  budget hints.
  - "usage today" and "last-turn cost" are **estimated from the balance difference**, and the text always carries
    a "≈";
  - peak/off-peak follows the official rule (weekdays 09:00–12:00 and 14:00–18:00 are peak; everything else,
    weekends included, is off-peak), with holidays counted as peak for now.
- The ball's look/size/lines and the bubble and card styles are all driven by a single file,
  `payload/pet/pet.json`; change it and restart.
  ⚠️ **The character artwork is not distributed with the package** (the original has licensing limits) → a
  built-in whale icon is used by default; to use your own image, drop a square PNG at `payload/pet/whale-shota.png`.

**New: fluid-cloud style reply card**
- While the AI is writing, a **capsule** slides out under the status bar (avatar + the first dozen characters);
  tap the capsule to **expand it into the full card**, the body growing paragraph by paragraph, and it retracts on
  its own a moment after the reply finishes.
- The card can be **scrolled by hand**; auto-scroll only follows when you are already at the bottom (it never
  fights your finger); very long replies are capped in height and scroll inside the card.
- Two switches: "fluid cloud: on/off" in the chat panel and "turn fluid cloud on/off" in the notification shade.
- The card only shows **new content** (the same text does not float by twice), and expanding it does not get in
  the way of using the UI.

**New: three bundled skills** (installed with the app, nothing to configure)
- `dsh-review`: **cross-vendor multi-model review** — have two or more models from different vendors each review
  the same artefact independently, then merge "agreement / disagreement"; ships with a channel health-check
  script, a collaboration template, and cost and privacy red lines.
- `dsh-mobile`: the general method for getting things done on this phone (screen reading / tapping / gestures /
  notifications / scheduling / virtual display).
- `doc-tidy`: zero-dependency reading and tidying of xlsx / docx / pptx.

**Fixes (a long list, all about the floating ball)**
- **The ball comes back after an app restart**: your last on/off intent is remembered; people who never turned it
  on are still never nagged by a popup.
- Fixed "can't hit the ball", "it does not appear when it should" and "the panel will not close after typing".
- The ball can half-hide against the **left / right / top** edges, with **68%** of it showing at rest — easier to grab.
- A "toggle panel" action in the notification shade; panel button meanings sorted out: **"collapse" only closes the
  reply area, "hide" is what half-hides the ball**.
- Two side effects of the self-check probe are gone: the ball flickering when you tap the input box, and the
  fluid-cloud switch "only working once".

---

## v1.35 — in-app changelog (this file)

**New**
- The app now ships a **changelog**: this document travels with the installed package (a reinstall or a kernel
  re-extraction will not lose it).
- Three ways to read it:
  1. open `http://127.0.0.1:3080/CHANGELOG.md` in the UI (credentials are still required);
  2. read it over the API: `GET http://127.0.0.1:3081/changelog` (returns the version plus the full text, for
     tools/AI to read);
  3. after every update the app **posts one notification** (titled like "app updated to v1.34", with that
     release's first bullet as the body) — once per version; a first install stays silent.

**Notes**
- The version number is the build number of our own packages (`v1.xx`), kept separate from the APK's
  `versionCode` (fixed at 51) — the latter stays put so that packages **upgrade in place** (uninstalling wipes data).

---

## v1.34 — compiling native extensions on the device

**New**
- The Android-side C/C++ toolchain is complete (clang 21 + ndk-sysroot + libc++ + lld + binutils + make), all
  extracted into the app's own directory with no external environment required.
- So **any missing native Python module can be compiled on the spot**: `kiwisolver` was built from source and
  `matplotlib` became usable with it (it can plot and save PNGs).
- Three new Python entry points, `dsh-cc` / `dsh-cxx` / `dsh-pip`, so packages with C extensions no longer need an
  external toolchain.

**Fixes**
- The Python interpreter used to need an environment variable to start (otherwise `CANNOT LINK`); RUNPATH is now
  set, so any tool can call it directly.

**Known limitations**
- `pandas` cannot be installed for now: it builds with meson, and the ninja available here cannot spawn build
  subprocesses (Termux's ninja spawn shim conflicts with Android's security policy). Downgrading does not help
  either (older versions do not compile on Python 3.14).

---

## v1.32 / v1.33 — LAN access (switchable), a native Python ecosystem, editable app resources

**New: LAN access (off by default)**
- You can now open this app's UI from a computer's browser on a **trusted LAN**.
- The default is still **localhost only**; to enable: `POST http://127.0.0.1:3081/lan` with the body
  `{"enabled":true,"token":"<local_token>"}` — the engine restarts automatically to apply it; send `false` to turn
  it off.
- Status: `GET http://127.0.0.1:3081/lan` (returns the usable address).
- ⚠ The token travels over plain HTTP and can be sniffed on the same network segment — enable it only on a trusted
  network, and turn it off when you are done.

**New: native Python ecosystem (no longer limited)**
- Python extensions are now **native to the device** (no emulation layer, no system-call restrictions): numpy,
  Pillow, lxml, scipy, cryptography, matplotlib, python-docx, python-pptx, openpyxl, XlsxWriter, requests, bs4,
  PyYAML, tabulate…
- In other words: **Word / Excel / PPT generation, PDF and spreadsheet handling, image processing, plotting and
  scientific computing** all work directly.
- It also brings 40-odd native small tools (`aapt` / `aapt2` / `cwebp` / `dwebp` / `avifenc` / `brotli` …).

**New: the app's own manifest and resources can be modified**
- Android resource compilation (native aapt2) and APK unpack/repack (apktool) are now available.
- Why it matters: previously only code could be changed; now **adding permissions, adding components, changing the
  icon or splash screen and editing resource strings** are all possible, and the whole loop has been verified
  (unpack → edit manifest → repack → sign → verify → read the content back).

---

## v1.31 — security surface closed, assets shipped with the package, automatic backups, package health check

**Security**
- The last unauthenticated route (`/dsh-update-check/status`) is closed. All 14 probeable local routes now
  **require authentication** (401 without credentials).

**Improvements**
- Front-end assets such as the background image are now **distributed with the installed package**: a reinstall or
  a kernel re-extraction no longer loses them, and nothing has to be restored by hand.
- **Automatic backups**: the boot self-check (throttled to once every 20 hours) packs session records, keys and
  configuration into `/sdcard/DeepSeekHarness/backups/`, keeping the last 5; restore with
  `backup-dshhome.sh --restore <archive>`.
- **Offline package health check** (`verify-apk-payload.js`): inspect a package for "complete structure, complete
  patches" without installing it — rollback packages included.

---

## v1.30 — plugin route authentication (redone the safe way)

- `/plugins/<id>/client.js` and `/plugins/events` used to be **completely unauthenticated**; both now require
  credentials (401 without them).
- Note: the first attempt failed back in v1.28 (it changed the dependencies of a plugin the engine needs, and the
  engine would not start). v1.30 uses an approach that **leaves plugin dependencies alone and fetches the auth
  service lazily at runtime**, and it was validated in an isolated instance before being installed.
- To prevent a repeat, a **hard gate before installing** was added: start the engine in an isolated instance and
  verify the routes one by one; no pass, no install.

---

## v1.24 – v1.29 — stability and recovery

**New**
- **Boot self-check**: about 90 seconds after the engine starts it checks the core, the plugins, patch integrity,
  each bridge and the password gate, the disk and the permissions, and only notifies you on failure; it waits for
  the system to settle first so that "still restarting" is not mistaken for a fault.
- **Static-asset gate**: non-entry static assets (personal background images included) could previously be read
  without credentials; now they cannot.

**Recovery**
- The failed changes from v1.28 were fully reverted and recovered in v1.29; the lessons became rules (see the end
  of this file).

---

## v1.21 – v1.23 — the app can update and sense itself

**New**
- **Self-build / self-install**: the app is now a complete build environment (Alpine + OpenJDK 17 + Android
  build/sign tools), and with the same key as the installed package it can **upgrade itself in place** (no
  uninstall, no data loss).
- **Numeric checks**: new procedures such as "save a rollback package before installing", "verify every patch after
  producing a build" and "validate in an isolated instance before installing".
- **Notification reading**: the app can now read phone notifications (title / body / package / time), which needs
  the accessibility service; on the AI side this is exposed as `android_notifications` /
  `android_notifications_wait` and friends.

---

## Known limitations (an honest list)

| Item | Detail |
|---|---|
| `pandas` | see v1.34: the local ninja cannot spawn build subprocesses, so it will not install (downgrading does not help either) |
| LAN access | has to be enabled by hand, and the token is plain HTTP — use it only on a trusted network |
| External command-line tools | ffmpeg / tesseract / poppler and others run inside the proot emulation layer, a little slower than native |
| Engine core version | follows the official releases; the upgrade procedure is documented but has **not been rehearsed for real** |
| Rollback package | signature and structure are verified, but a live "install it, then install back" drill **has not been done yet** |

---

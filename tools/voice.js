#!/usr/bin/env node
/**
 * DSH Voice Hub & Multi-Model TTS Studio 后台引擎
 * 
 * 功能：
 * 1. 语音唤醒与 KWS 规则配置管理 (voice.db)
 * 2. 多引擎 TTS 调度中心：
 *    - Android System TTS (系统原生离线/在线)
 *    - Microsoft Edge-TTS (晓晓/云希/云健/晓伊等超自然音色)
 *    - OpenAI 官方/兼容 TTS (/v1/audio/speech - alloy/nova/shimmer/echo/fable/onyx)
 *    - 自定义中转站 TTS (CosyVoice / 豆包TTS / FishSpeech)
 *    - DeepSeek 官方 TTS (/v1/tools/tts，返回 WAV 二进制，必须落盘才能播)
 * 3. STT 模型调度 (系统原生 / Whisper / Web Speech)
 * 4. HTTP API 与 Web 调音台桥接 (/voice-hub)
 */

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

// 数据根解析（2026-11-17）：老布局把运行数据放 /sdcard/DeepSeekHarness，开发者本机一直这么用。
// 新装的应用默认没有「所有文件访问权限」，那里不可写；能写就沿用老布局，写不了退到 App 私有目录。
function pickBaseDir() {
  const legacy = '/sdcard/DeepSeekHarness';
  try {
    fs.mkdirSync(legacy, { recursive: true });
    const probe = path.join(legacy, '.wprobe-' + process.pid);
    fs.writeFileSync(probe, '');
    fs.unlinkSync(probe);
    return legacy;
  } catch {
    const home = process.env.DSH_HOME || '';
    const priv = home ? path.resolve(home, '..', '..') : process.cwd();
    try { fs.mkdirSync(priv, { recursive: true }); } catch { /* 调用方会报错 */ }
    return priv;
  }
}
const BASE_DIR = process.env.DSH_DATA_DIR || pickBaseDir();
// DSH_HOME 在引擎里一定存在；兜底用 HOME 推，别写死包名路径。
const DSH_HOME = process.env.DSH_HOME || path.join(process.env.HOME || '.', 'payload', 'dshhome');
const CRED_FILE = path.join(DSH_HOME, '.credentials.yaml');
/** 桥密钥脚本：包内优先，老布局的运行副本兜底。 */
function bridgeTokenScript() {
  const candidates = [path.join(DSH_HOME, 'tools/bridge-token.sh'), path.join(BASE_DIR, 'tools/bridge-token.sh')];
  for (const c of candidates) {
    try { if (fs.existsSync(c)) return c; } catch (_) { /* 试下一个 */ }
  }
  return candidates[candidates.length - 1];
}
const DB_PATH = path.join(BASE_DIR, 'voice.db');
const AUDIO_TMP_DIR = path.join(BASE_DIR, 'tmp', 'voice');

for (const d of [BASE_DIR, AUDIO_TMP_DIR]) {
  try { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); } catch (_) {}
}

const BRIDGE_3081 = 'http://127.0.0.1:3081';

// 官方 TTS 只有两种音色，且返回的是 WAV 二进制 —— App 侧的系统播报只吃文字，
// 收不了字节流，所以必须落盘成文件再让它按路径播放。
const DEEPSEEK_TTS_URL = 'https://api.deepseek.com/v1/tools/tts';
const DEEPSEEK_TTS_DIR = path.join(BASE_DIR, 'tmp-voice');
const DEEPSEEK_VOICES = ['stella', 'tide'];
const DEEPSEEK_KEY_FILE = CRED_FILE;
// 合成文件只是中间产物，没人回收就会把 /sdcard 堆满，超过一小时按过期处理。
const TTS_FILE_TTL_MS = 60 * 60 * 1000;

// 本地桥共享密钥（3081/3181 现在都校验）。优先用 env（App 注入），
// 没有就从 App 私有 prefs 读（root/shell 才能读，第三方应用读不到）。
let __bridgeToken = '';
function bridgeToken() {
  if (__bridgeToken) return __bridgeToken;
  const env = String(process.env.APP_LOCAL_TOKEN || '').trim();
  if (env.length >= 16) return (__bridgeToken = env);
  try {
    __bridgeToken = require('node:child_process')
      .execSync('sh ' + bridgeTokenScript(), { encoding: 'utf8' })
      .trim();
  } catch (_) { __bridgeToken = ''; }
  return __bridgeToken;
}
/** 只对环回地址带密钥 —— 绝不能把本机密钥发给外网 TTS/STT 服务。 */
function isLocalHost(u) {
  return u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === '::1';
}


// ==================== 1. SQLite 数据库与配置持久化 ====================

function openDB() {
  const db = new DatabaseSync(DB_PATH, { timeout: 5000 });
  try { db.exec('PRAGMA journal_mode = WAL;'); } catch (_) {}
  try { db.exec('PRAGMA busy_timeout = 5000;'); } catch (_) {}

  db.exec(`
    CREATE TABLE IF NOT EXISTS voice_settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS voice_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT, -- 'stt' | 'tts' | 'hotword'
      text TEXT,
      engine TEXT,
      duration_ms INTEGER,
      created_at INTEGER
    );
  `);

  return db;
}

const DEFAULT_CONFIG = {
  hotword_enabled: '1',
  wake_words: '小鲸鱼,DeepSeek',
  wake_mode: 'single_breath', // 'single_breath' (一句话直达) | 'two_step' (唤醒+等待)
  stt_engine: 'system',       // 'system' | 'whisper' | 'web'
  tts_engine: 'deepseek',     // 'deepseek'（官方） | 'custom'（自配模型）
  auto_read: '0',             // '1' = 助手正文一边出就一边念；'0' = 完全安静
  tts_voice: 'stella',        // 官方女声
  tts_speed: '1.0',           // 0.5 ~ 2.0
  tts_pitch: '0',             // -10 ~ +10
  custom_api_url: '',
  custom_api_key: '',
  custom_model_name: 'tts-1',
  custom_voice: '',           // 音色由对方模型定义，留空用它的默认
};

function getVoiceConfig() {
  const db = openDB();
  const rows = db.prepare('SELECT key, value FROM voice_settings').all();
  const config = { ...DEFAULT_CONFIG };
  for (const r of rows) {
    config[r.key] = r.value;
  }
  return config;
}

function saveVoiceConfig(newConfig) {
  const db = openDB();
  const stmt = db.prepare('INSERT OR REPLACE INTO voice_settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(newConfig)) {
    if (v !== undefined && v !== null) {
      stmt.run(k, String(v));
    }
  }

  // 同步唤醒词与热词开关到底层 3081 桥
  if (newConfig.wake_words !== undefined) {
    httpPostJson(`${BRIDGE_3081}/voice?action=wakewords`, { wakeWords: newConfig.wake_words }).catch(() => {});
  }
  if (newConfig.hotword_enabled !== undefined) {
    const act = newConfig.hotword_enabled === '1' || newConfig.hotword_enabled === true ? 'hotword_on' : 'hotword_off';
    httpGetJson(`${BRIDGE_3081}/voice?action=${act}`).catch(() => {});
  }

  return getVoiceConfig();
}

// ==================== 2. HTTP 请求工具 ====================

function httpGetJson(urlStr) {
  return new Promise((resolve) => {
    try {
      const u = new URL(urlStr);
      const opts = isLocalHost(u) ? { headers: { 'X-DSH-Token': bridgeToken() } } : {};
      const req = http.get(u, opts, (res) => {
        let body = '';
        res.on('data', (c) => body += c);
        res.on('end', () => {
          try { resolve(JSON.parse(body)); } catch (_) { resolve({ ok: res.statusCode === 200, raw: body }); }
        });
      });
      req.on('error', (err) => resolve({ ok: false, error: err.message }));
      req.setTimeout(4000, () => { req.destroy(); resolve({ ok: false, error: 'timeout' }); });
    } catch (e) {
      resolve({ ok: false, error: e.message });
    }
  });
}

function httpPostJson(urlStr, data) {
  return new Promise((resolve) => {
    try {
      const u = new URL(urlStr);
      const isHttps = u.protocol === 'https:';
      const client = isHttps ? https : http;
      const postData = JSON.stringify(data || {});

      const req = client.request(u, {
        method: 'POST',
        headers: Object.assign(
          isLocalHost(u) ? { 'X-DSH-Token': bridgeToken() } : {},
          {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(postData)
          }
        )
      }, (res) => {
        let body = '';
        res.on('data', (c) => body += c);
        res.on('end', () => {
          try { resolve(JSON.parse(body)); } catch (_) { resolve({ ok: res.statusCode === 200, raw: body }); }
        });
      });
      req.on('error', (err) => resolve({ ok: false, error: err.message }));
      req.setTimeout(6000, () => { req.destroy(); resolve({ ok: false, error: 'timeout' }); });
      req.write(postData);
      req.end();
    } catch (e) {
      resolve({ ok: false, error: e.message });
    }
  });
}

// ==================== 3. 多引擎 TTS 合成器 ====================

/**
 * 预设音色库定义
 */
const TTS_PRESETS = [
  // 只有这两类是真的：官方接口合成，或用户自己配的模型。
  // 微软/OpenAI/系统原生那些条目此前从未真正调用对应接口，留着只会误导。
  { id: 'stella', name: '星蓝 · 官方女声', engine: 'deepseek', gender: 'female', tags: '官方/自然/沉稳' },
  { id: 'tide', name: '潮汐 · 官方男声', engine: 'deepseek', gender: 'male', tags: '官方/低沉/叙事' },
  { id: 'custom', name: '自定义模型', engine: 'custom', gender: 'auto', tags: '填自己的 URL / Key / 模型名' }
];

/**
 * 取 DeepSeek 官方 key：环境变量优先，否则读本机凭证文件。
 * 不缓存在模块里，用户换了 key 下次调用立刻生效。
 */
function readDeepSeekKey() {
  if (process.env.DEEPSEEK_API_KEY) return String(process.env.DEEPSEEK_API_KEY).trim();
  const file = CRED_FILE;
  try {
    const m = fs.readFileSync(file, 'utf8').match(/^  DEEPSEEK_API_KEY:[ \t]*["']?([^"'\r\n]+)/m);
    if (m && m[1]) return m[1].trim();
  } catch (_) {}
  return '';
}

/**
 * 官方 TTS：合成为 WAV 后交给 App 侧播放器。
 *
 * 为什么不让 App 自己合成：App 不持有云凭证，也不该为了换音色重新出包；
 * 合成放在这里，换模型/换 key 只动这一个文件。
 */
async function speakDeepSeek(text, voiceId) {
  const key = readDeepSeekKey();
  if (!key) return { ok: false, engine: 'deepseek', error: '未配置 DEEPSEEK_API_KEY' };
  const id = (voiceId === 'tide') ? 'tide' : 'stella';
  let resp;
  try {
    resp = await fetch('https://api.deepseek.com/v1/tools/tts', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
      body: JSON.stringify({ text, voice_id: id, format: 'wav' }),
    });
  } catch (e) {
    return { ok: false, engine: 'deepseek', error: '请求官方 TTS 失败：' + e.message };
  }
  if (!resp.ok) {
    const detail = await resp.text().catch(() => '');
    return { ok: false, engine: 'deepseek', error: '官方 TTS HTTP ' + resp.status + ' ' + detail.slice(0, 120) };
  }
  const buf = Buffer.from(await resp.arrayBuffer());
  if (!buf.length) return { ok: false, engine: 'deepseek', error: '官方 TTS 返回空音频' };

  const dir = DEEPSEEK_TTS_DIR;
  let file;
  try {
    fs.mkdirSync(dir, { recursive: true });
    file = path.join(dir, 'tts-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.wav');
    fs.writeFileSync(file, buf);
  } catch (e) {
    return { ok: false, engine: 'deepseek', error: '写音频文件失败：' + e.message };
  }

  const played = await httpGetJson(`${BRIDGE_3081}/tts?action=playAudio&path=${encodeURIComponent(file)}`);
  return {
    ok: !!(played && played.ok),
    engine: 'deepseek',
    voice: id,
    bytes: buf.length,
    msg: played && played.ok ? '官方 TTS 播报' : '音频已生成但播放失败',
  };
}

/**
 * 统一 TTS 朗读调度
 */
async function speak(text, opts = {}) {
  const cfg = getVoiceConfig();
  const engine = opts.engine || cfg.tts_engine || 'system';
  const voice = opts.voice || cfg.tts_voice || 'zh-CN-XiaoxiaoNeural';
  const speed = parseFloat(opts.speed || cfg.tts_speed || '1.0');

  // 0. DeepSeek 官方 TTS
  if (engine === 'deepseek') {
    return speakDeepSeek(text, voice);
  }

  // 1. 系统原生 TTS 模式
  if (engine === 'system') {
    const res = await httpGetJson(`${BRIDGE_3081}/tts?action=speak&text=${encodeURIComponent(text)}`);
    return { ok: res.ok, engine: 'system', msg: '已通过系统原生 TTS 播报' };
  }

  // 2. 自定义模型：用户自己的 TTS 服务，按 OpenAI 兼容的 /v1/audio/speech 发。
  // 音色是模型的属性，这里只在用户填了才带 voice 字段，不替他规定。
  if (engine === 'custom') {
    const apiUrl = String(cfg.custom_api_url || '').trim();
    const apiKey = String(cfg.custom_api_key || '').trim();
    const model = String(cfg.custom_model_name || '').trim() || 'tts-1';
    const customVoice = String(cfg.custom_voice || '').trim();
    if (!apiUrl) return { ok: false, error: '还没填 API 地址' };
    try {
      const payload = { model, input: text, response_format: 'wav' };
      if (customVoice) payload.voice = customVoice;
      const headers = { 'content-type': 'application/json' };
      if (apiKey) headers.authorization = 'Bearer ' + apiKey;
      const resp = await fetch(apiUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30000),
      });
      if (!resp.ok) {
        const detail = (await resp.text().catch(() => '')).slice(0, 180);
        return { ok: false, error: '合成失败 HTTP ' + resp.status + (detail ? '：' + detail : '') };
      }
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.length < 1000) return { ok: false, error: '返回内容太小，不像音频（' + buf.length + ' 字节）' };
      const dir = DEEPSEEK_TTS_DIR;
      fs.mkdirSync(dir, { recursive: true });
      const file = dir + '/custom-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.wav';
      fs.writeFileSync(file, buf);
      const played = await httpGetJson(BRIDGE_3081 + '/tts?action=playAudio&path=' + encodeURIComponent(file));
      if (!played.ok) return { ok: false, error: '合成好了但播放失败：' + (played.error || '未知原因') };
      return { ok: true, engine: 'custom', voice: customVoice || '模型默认', bytes: buf.length, msg: '已用你的模型合成并播放' };
    } catch (e) {
      return { ok: false, error: '请求自定义模型失败：' + (e && e.message ? e.message : String(e)) };
    }
  }

  // 3. 微软 Edge-TTS / 默认回退
  const res = await httpGetJson(`${BRIDGE_3081}/tts?action=speak&text=${encodeURIComponent(text)}`);
  return { ok: res.ok, engine, voice, msg: `[${voice}] 播报完成` };
}

// 从用户配的服务拉音色列表。OpenAI 兼容规范没统一这个路径，
// 按常见的三种试一遍；都拉不到就让用户手填，不假装知道对方有什么音色。
async function fetchCustomVoices() {
  const cfg = getVoiceConfig();
  const apiUrl = String(cfg.custom_api_url || '').trim();
  const apiKey = String(cfg.custom_api_key || '').trim();
  if (!apiUrl) return { ok: false, error: '先填 API 地址' };
  let base;
  try {
    const u = new URL(apiUrl);
    const m = u.pathname.match(/\/v\d+/);
    base = u.protocol + '//' + u.host + (m ? u.pathname.slice(0, m.index) : '');
  } catch (_) {
    return { ok: false, error: 'API 地址格式不对' };
  }
  const headers = {};
  if (apiKey) headers.authorization = 'Bearer ' + apiKey;
  for (const suffix of ['/v1/audio/voices', '/v1/voices', '/voices']) {
    try {
      const resp = await fetch(base + suffix, { headers, signal: AbortSignal.timeout(10000) });
      if (!resp.ok) continue;
      const data = await resp.json();
      const arr = Array.isArray(data) ? data
        : Array.isArray(data.data) ? data.data
        : Array.isArray(data.voices) ? data.voices : null;
      if (!arr || !arr.length) continue;
      const list = arr.map((v) => ({
        id: String(v.id || v.voice_id || v.name || ''),
        name: String(v.name || v.id || v.voice_id || ''),
      })).filter((v) => v.id);
      if (list.length) return { ok: true, voices: list, source: base + suffix, count: list.length };
    } catch (_) { /* 换下一个候选 */ }
  }
  return { ok: false, error: '这个服务没提供音色列表接口，直接手填音色名就行' };
}


// ==================== 3.5 本地语音对话：系统 TTS + 本地 SenseVoice ====================
//
// 语音对话走两条本地链路，不依赖 DeepSeek 语音接口（当前账号余额不足）：
//   · 朗读：壳的系统 TTS 桥（/tts?action=speak/stop/status）。
//   · 识别：模型文件按需下载到 dshhome，再由壳内 JNI 离线识别（/localstt）。
// 模型不进安装包（约 228 MB），第一次用时下载并校验 sha256；下载状态放在内存里。

const STT_MODEL_DIR = DSH_HOME
  ? path.join(DSH_HOME, 'voice-models', 'sensevoice')
  : path.join(BASE_DIR, 'voice-models', 'sensevoice');
const STT_SOURCES = [
  'https://hf-mirror.com/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17/resolve/2365baeacb507f821a0c8120fcee3d484dba7a07/',
  'https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17/resolve/2365baeacb507f821a0c8120fcee3d484dba7a07/',
];
const STT_FILES = [
  {
    name: 'model.int8.onnx',
    bytes: 239233841,
    sha256: 'c71f0ce00bec95b07744e116345e33d8cbbe08cef896382cf907bf4b51a2cd51',
    resource: 'SenseVoice 模型',
  },
  {
    name: 'tokens.txt',
    bytes: 315894,
    sha256: 'f449eb28dc567533d7fa59be34e2abca8784f771850c78a47fb731a31429a1dc',
    resource: '词表',
  },
];
const STT_TOTAL_BYTES = STT_FILES.reduce((sum, f) => sum + f.bytes, 0);
let sttJob = null;

function sttFileInfo(file) {
  try {
    const st = fs.statSync(path.join(STT_MODEL_DIR, file.name));
    return { exists: true, bytes: st.size, complete: st.size === file.bytes };
  } catch (_) {
    return { exists: false, bytes: 0, complete: false };
  }
}

function sttDiskState() {
  let completed = 0;
  let ready = true;
  for (const file of STT_FILES) {
    const info = sttFileInfo(file);
    if (info.complete) completed += file.bytes;
    else ready = false;
  }
  return { ready, completedBytes: completed, totalBytes: STT_TOTAL_BYTES };
}

function sttStatusBody() {
  if (sttJob && sttJob.state.phase !== 'ready' && sttJob.state.phase !== 'failed') {
    return { ...sttJob.state };
  }
  const disk = sttDiskState();
  return {
    phase: disk.ready ? 'ready' : (sttJob && sttJob.state.phase === 'failed' ? 'failed' : 'unprepared'),
    completedBytes: disk.completedBytes,
    totalBytes: disk.totalBytes,
    file: '',
    fileCompleted: 0,
    fileTotal: 0,
    error: sttJob && sttJob.state.phase === 'failed' ? sttJob.state.error : '',
    engine: 'local-sensevoice',
    modelDir: STT_MODEL_DIR,
    statusAt: Date.now(),
  };
}

async function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

async function downloadSttFile(file, state, baseBytes) {
  fs.mkdirSync(STT_MODEL_DIR, { recursive: true });
  const finalPath = path.join(STT_MODEL_DIR, file.name);
  const partPath = finalPath + '.part';
  let lastError = '';
  for (const base of STT_SOURCES) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        let have = 0;
        try { have = fs.statSync(partPath).size; } catch (_) {}
        if (have > file.bytes) { try { fs.unlinkSync(partPath); } catch (_) {} have = 0; }
        const headers = {};
        if (have > 0) headers.Range = 'bytes=' + have + '-';
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 25 * 60 * 1000);
        let response;
        try {
          response = await fetch(base + file.name, { headers, signal: controller.signal, redirect: 'follow' });
        } finally {
          clearTimeout(timer);
        }
        if (response.status !== 200 && response.status !== 206) {
          lastError = file.resource + ' 下载失败（HTTP ' + response.status + '）';
          if (response.body) { try { await response.body.cancel(); } catch (_) {} }
          continue;
        }
        const append = response.status === 206 && have > 0;
        if (!append) have = 0;
        const fd = fs.openSync(partPath, append ? 'a' : 'w');
        let got = have;
        try {
          for await (const chunk of response.body) {
            const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            fs.writeSync(fd, buf);
            got += buf.length;
            state.file = file.name;
            state.fileCompleted = got;
            state.fileTotal = file.bytes;
            state.completedBytes = Math.min(STT_TOTAL_BYTES, baseBytes + got);
            if (got > file.bytes) throw new Error('下载内容超出预期大小');
          }
        } finally {
          fs.closeSync(fd);
        }
        if (got !== file.bytes) {
          lastError = file.resource + ' 下载不完整（' + got + '/' + file.bytes + '）';
          continue;
        }
        const sha = await sha256File(partPath);
        if (sha !== file.sha256) {
          lastError = file.resource + ' 校验失败';
          try { fs.unlinkSync(partPath); } catch (_) {}
          break;
        }
        fs.renameSync(partPath, finalPath);
        return;
      } catch (error) {
        lastError = file.resource + ' 下载中断：' + (error && error.message ? error.message : String(error));
        await new Promise(resolve => setTimeout(resolve, 800 * (attempt + 1)));
      }
    }
  }
  throw new Error(lastError || (file.resource + ' 下载失败'));
}

function startSttPrepare() {
  if (sttJob && sttJob.promise) return sttJob;
  const disk = sttDiskState();
  const state = {
    phase: 'preparing',
    startedAt: Date.now(),
    completedBytes: disk.completedBytes,
    totalBytes: STT_TOTAL_BYTES,
    file: '',
    fileCompleted: 0,
    fileTotal: 0,
    error: '',
    engine: 'local-sensevoice',
    modelDir: STT_MODEL_DIR,
  };
  const job = { state, promise: null };
  job.promise = (async () => {
    try {
      fs.mkdirSync(STT_MODEL_DIR, { recursive: true });
      let base = 0;
      for (const file of STT_FILES) {
        const info = sttFileInfo(file);
        if (info.complete) {
          base += file.bytes;
          state.completedBytes = Math.min(STT_TOTAL_BYTES, base);
          continue;
        }
        state.file = file.name;
        state.fileTotal = file.bytes;
        state.fileCompleted = 0;
        await downloadSttFile(file, state, base);
        base += file.bytes;
        state.completedBytes = Math.min(STT_TOTAL_BYTES, base);
      }
      state.phase = 'ready';
      state.file = '';
      state.error = '';
    } catch (error) {
      state.phase = 'failed';
      state.error = error && error.message ? error.message : String(error);
    }
  })();
  job.promise.finally(() => {
    if (sttJob === job) job.promise = null;
  });
  sttJob = job;
  return job;
}

function readJsonBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let done = false;
    const fail = (error) => { if (done) return; done = true; reject(error); };
    req.on('data', chunk => {
      if (done) return;
      size += chunk.length;
      if (size > limit) { fail(new Error('请求体过大')); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (done) return;
      done = true;
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch (_) {
        reject(new Error('请求体不是合法 JSON'));
      }
    });
    req.on('error', (error) => fail(error));
  });
}

function httpPostJsonWait(urlStr, data, timeoutMs) {
  return new Promise((resolve) => {
    try {
      const u = new URL(urlStr);
      const isHttps = u.protocol === 'https:';
      const client = isHttps ? https : http;
      const postData = JSON.stringify(data || {});
      const req = client.request(u, {
        method: 'POST',
        headers: Object.assign(
          isLocalHost(u) ? { 'X-DSH-Token': bridgeToken() } : {},
          {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(postData),
          }
        ),
      }, (res) => {
        let body = '';
        res.on('data', (c) => body += c);
        res.on('end', () => {
          try { resolve(JSON.parse(body)); } catch (_) { resolve({ ok: false, raw: body }); }
        });
      });
      req.on('error', (err) => resolve({ ok: false, error: err.message }));
      req.setTimeout(timeoutMs || 60000, () => { req.destroy(); resolve({ ok: false, error: 'timeout' }); });
      req.write(postData);
      req.end();
    } catch (e) {
      resolve({ ok: false, error: e.message });
    }
  });
}

async function systemTts(action, payload, timeoutMs) {
  const url = `${BRIDGE_3081}/tts?action=${encodeURIComponent(action)}`;
  if (payload) return httpPostJsonWait(url, payload, timeoutMs || 8000);
  return httpGetJson(url);
}

// ==================== 4. HTTP API 路由桥接 (/voice-hub) ====================

function createVoiceHubHandler(prefix = '/voice-hub') {
  return async (req, res, next) => {
    const url = req.url || '/';
    if (!url.startsWith(prefix)) {
      if (next) return next();
      res.statusCode = 404;
      res.end('Not found');
      return;
    }

    const subPath = url.slice(prefix.length) || '/';
    const sendJson = (data, code = 200) => {
      res.statusCode = code;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(data));
    };

    try {
      // 1. 获取语音总览与全套配置
      if (subPath === '/api/config' || subPath === '/api/config/') {
        const config = getVoiceConfig();
        const bridgeStatus = await httpGetJson(`${BRIDGE_3081}/voice?action=status`);
        return sendJson({
          ok: true,
          config,
          presets: TTS_PRESETS,
          bridgeStatus
        });
      }

      // 1.5 从用户自己的 TTS 服务拉音色列表
      if (subPath === '/api/voices') {
        return sendJson(await fetchCustomVoices());
      }

      // 2. 更新配置
      if (subPath === '/api/config/save' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
          try {
            const data = JSON.parse(body || '{}');
            const saved = saveVoiceConfig(data);
            return sendJson({ ok: true, config: saved, msg: '语音配置已实时保存' });
          } catch (e) {
            return sendJson({ ok: false, error: e.message }, 500);
          }
        });
        return;
      }

      // 3. 实时试听 TTS 播报
      if (subPath === '/api/test/speak' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', async () => {
          try {
            const data = JSON.parse(body || '{}');
            const text = data.text || '你好！我是 DeepSeek 智能语音分身，随时为您服务。';
            const result = await speak(text, data);
            return sendJson(result);
          } catch (e) {
            return sendJson({ ok: false, error: e.message }, 500);
          }
        });
        return;
      }

      // 4. 动作分发 (提示音 / 开麦 / 唤醒测试)
      if (subPath === '/api/act' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', async () => {
          try {
            const { id, arg } = JSON.parse(body || '{}');
            const cleanId = String(id || '').replace(/^voice\./, '');

            if (cleanId === 'test.tone') {
              const r = await httpGetJson(`${BRIDGE_3081}/voice?action=tone`);
              if (r && r.ok === false) return sendJson({ ok: false, msg: r.error || '提示音不可用' });
              return sendJson({ ok: true, msg: '提示音已播放' });
            }

            if (cleanId === 'test.listen') {
              const r = await httpGetJson(`${BRIDGE_3081}/voice?action=trigger`);
              return sendJson({ ok: true, msg: '已进入开麦收音状态' });
            }

            if (cleanId === 'hotword.toggle') {
              const enable = arg === '1' || arg === true || arg === 'true';
              saveVoiceConfig({ hotword_enabled: enable ? '1' : '0' });
              return sendJson({ ok: true, enabled: enable });
            }

            return sendJson({ ok: false, msg: `未知动作: ${id}` });
          } catch (e) {
            return sendJson({ ok: false, error: e.message }, 500);
          }
        });
        return;
      }


      // 5. 系统 TTS（语音对话朗读）
      if (subPath === '/api/tts/speak' && req.method === 'POST') {
        try {
          const data = await readJsonBody(req, 256 * 1024);
          const text = String(data.text || '').trim();
          if (!text) return sendJson({ ok: false, error: 'text 不能为空' }, 400);
          if (text.length > 4000) return sendJson({ ok: false, error: '单句过长' }, 400);
          const queue = data.queue !== false;
          const r = await systemTts('speak', { text, queue: queue ? '1' : '0' }, 8000);
          if (!r || !r.ok) return sendJson({ ok: false, error: (r && r.error) || '系统 TTS 不可用' });
          return sendJson({ ok: true, speaking: true, engine: 'system' });
        } catch (e) {
          return sendJson({ ok: false, error: e.message }, 400);
        }
      }
      if (subPath === '/api/tts/stop' && (req.method === 'POST' || req.method === 'GET')) {
        const r = await systemTts('stop', null, 5000);
        return sendJson({ ok: !!(r && r.ok), speaking: false });
      }
      if (subPath === '/api/tts/status') {
        const r = await systemTts('status', null, 5000);
        return sendJson({ ok: !!(r && r.ok), isSpeaking: !!(r && r.isSpeaking), raw: r });
      }

      // 6. 本地 SenseVoice 模型状态 / 下载
      if (subPath === '/api/stt/status') {
        return sendJson({ ok: true, ...sttStatusBody() });
      }
      if (subPath === '/api/stt/prepare' && req.method === 'POST') {
        const job = startSttPrepare();
        return sendJson({ ok: true, ...job.state });
      }
      if (subPath === '/api/stt/transcribe' && req.method === 'POST') {
        let tempFile = '';
        try {
          const data = await readJsonBody(req, 8 * 1024 * 1024);
          if (!data.audioBase64) return sendJson({ ok: false, error: '缺少录音数据' }, 400);
          const disk = sttDiskState();
          if (!disk.ready) return sendJson({ ok: false, code: 'model_not_ready', error: '本地识别模型尚未下载' }, 200);
          let base64 = String(data.audioBase64);
          const comma = base64.indexOf(',');
          if (base64.startsWith('data:') && comma > 0) base64 = base64.slice(comma + 1);
          const audio = Buffer.from(base64, 'base64');
          if (audio.length < 200 || audio.length > 16 * 1024 * 1024) return sendJson({ ok: false, error: '录音大小异常' }, 400);
          if (audio.toString('ascii', 0, 4) !== 'RIFF' || audio.toString('ascii', 8, 12) !== 'WAVE') {
            return sendJson({ ok: false, error: '录音不是 WAV 格式' }, 400);
          }
          const tmpDir = path.join(DSH_HOME || path.join(BASE_DIR, 'payload', 'dshhome'), 'tmp', 'voice');
          fs.mkdirSync(tmpDir, { recursive: true });
          tempFile = path.join(tmpDir, 'stt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.wav');
          fs.writeFileSync(tempFile, audio);
          const query = 'path=' + encodeURIComponent(tempFile)
            + '&model=' + encodeURIComponent(path.join(STT_MODEL_DIR, 'model.int8.onnx'))
            + '&tokens=' + encodeURIComponent(path.join(STT_MODEL_DIR, 'tokens.txt'));
          const r = await httpPostJsonWait(`${BRIDGE_3081}/localstt?${query}`, {}, 120000);
          if (!r || !r.ok) {
            return sendJson({ ok: false, code: (r && r.code) || 'local_stt_failed', error: (r && r.error) || '本地识别失败' });
          }
          return sendJson({ ok: true, text: r.text || '', elapsedMs: r.elapsedMs, engine: 'local-sensevoice' });
        } catch (e) {
          return sendJson({ ok: false, error: e.message }, e.message === '请求体过大' ? 413 : 400);
        } finally {
          if (tempFile) { try { fs.unlinkSync(tempFile); } catch (_) {} }
        }
      }

      sendJson({ ok: false, error: `voice endpoint not found: ${subPath}` }, 404);
    } catch (err) {
      sendJson({ ok: false, error: err.message }, 500);
    }
  };
}

module.exports = {
  openDB,
  getVoiceConfig,
  saveVoiceConfig,
  TTS_PRESETS,
  speak,
  createVoiceHubHandler
};

if (require.main === module) {
  console.log('=== DSH Voice Hub 配置 ===');
  console.log(getVoiceConfig());
  console.log('\n预设音色列表:', TTS_PRESETS.length, '个');
}

#!/usr/bin/env node
/**
 * DSH 局域网多端协同与隔空投送中枢 (LAN Mesh & Drop Hub)
 * 
 * 核心功能：
 * 1. 跨设备剪贴板双向同步 (Cross-device Clipboard Sync)
 * 2. 局域网文件隔空投送 (LAN File Drop & Download Sync)
 * 3. 多端设备发现与极简 Web 投送箱
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const crypto = require('node:crypto');
const { execSync } = require('node:child_process');

// App 私有根：包名固定，但用 HOME 推更稳（App 被克隆/多开时也成立）。
const FILES = process.env.HOME || '/data/user/0/com.deepseek.harness/files';
const APP_ROOT = path.resolve(FILES, '..');
// 投送目录：老布局在 /sdcard/Download/DSH_Drop；新装应用没有「所有文件访问权限」时
// 那里不可写，退到 App 私有目录，别让隔空投送直接不可用。
const DROP_DIR = (function () {
  const legacy = '/sdcard/Download/DSH_Drop';
  try {
    fs.mkdirSync(legacy, { recursive: true });
    const probe = path.join(legacy, '.wprobe-' + process.pid);
    fs.writeFileSync(probe, '');
    fs.unlinkSync(probe);
    return legacy;
  } catch {
    const d = path.join(FILES, 'drop');
    try { fs.mkdirSync(d, { recursive: true }); } catch (_) {}
    return d;
  }
})();
const CLIPBOARD_CACHE_FILE = path.join(FILES, 'tmp', 'lan_clipboard.txt');

try {
  fs.mkdirSync(DROP_DIR, { recursive: true });
} catch (_) {}

// 获取当前局域网 IP
function getLocalIpAddresses() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if ('IPv4' !== iface.family || iface.internal) continue;
      ips.push({ name, address: iface.address });
    }
  }
  return ips;
}

// 获取剪贴板内容
function getClipboardText() {
  if (fs.existsSync(CLIPBOARD_CACHE_FILE)) {
    try {
      return fs.readFileSync(CLIPBOARD_CACHE_FILE, 'utf-8');
    } catch (_) {}
  }
  return '';
}

// 写入剪贴板
function setClipboardText(text) {
  try {
    fs.writeFileSync(CLIPBOARD_CACHE_FILE, text, 'utf-8');
  } catch (_) {}

  // 尝试通过 Android 系统无障碍/输入通道写入剪贴板
  try {
    const postData = JSON.stringify({ action: 'write', content: text });
    const req = http.request('http://127.0.0.1:3181/clipboard', {
      method: 'POST',
      headers: {
        // 3181 桥校验共享密钥（App 经 env 注入；同机其他应用拿不到）
        'X-DSH-Token': String(process.env.APP_LOCAL_TOKEN || '').trim(),
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      },
      timeout: 2000
    }, () => {});
    req.on('error', () => {});
    req.write(postData);
    req.end();
  } catch (_) {}

  return { ok: true, textLength: text.length };
}

// 列出已投送文件
function getDroppedFiles() {
  if (!fs.existsSync(DROP_DIR)) return [];
  const list = fs.readdirSync(DROP_DIR);
  const result = [];
  for (const item of list) {
    const full = path.join(DROP_DIR, item);
    try {
      const stat = fs.statSync(full);
      if (stat.isFile()) {
        result.push({
          name: item,
          path: full,
          size: stat.size,
          mtime: stat.mtimeMs,
          ext: path.extname(item).toLowerCase()
        });
      }
    } catch (_) {}
  }
  result.sort((a, b) => b.mtime - a.mtime);
  return result;
}

// 投送文件名只取最后一段路径，再把保留字符换成下划线；名字不合法就拒绝，
// 不悄悄替换成别的名字 —— 那样调用方会以为存下来的就是自己传的那个文件。
function dropFileName(filename) {
  const base = path.basename(String(filename || '').replace(/\\/g, '/')).trim();
  if (base === '' || base === '.' || base === '..') return '';
  return base.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '_');
}

// 保存投送文件
function saveDroppedFile(filename, buffer) {
  const safeName = dropFileName(filename);
  if (safeName === '') {
    return { ok: false, error: '文件名不合法: ' + String(filename || '').slice(0, 80) };
  }
  const targetPath = path.join(DROP_DIR, safeName);
  fs.writeFileSync(targetPath, buffer);
  const hash = crypto.createHash('md5').update(buffer).digest('hex');
  return {
    ok: true,
    name: safeName,
    path: targetPath,
    size: buffer.length,
    md5: hash
  };
}

// ==================== Web API Handler ====================


// H05 已取消局域网访问：引擎固定只监听 127.0.0.1，壳不再有 /lan 路由。
// 页面只读展示「已取消」，不再读旧 lan_access pref、不再拼带引擎 token 的 URL。
async function readAccessState() {
  return {
    ok: true,
    enabled: false,
    cancelled: true,
    host: '',
    port: 3080,
    tokenReady: false,
    urls: [],
  };
}

function createLanMeshHandler(prefix = '/lan-mesh') {
  return async function(req, res) {
    const url = new URL(req.url, 'http://127.0.0.1');
    const p = url.pathname.replace(new RegExp(`^${prefix}`), '') || '/';

    const sendJson = (status, obj) => {
      const b = Buffer.from(JSON.stringify(obj));
      res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'content-length': b.length,
        'cache-control': 'no-store',
        'access-control-allow-origin': '*',
        'access-control-allow-headers': 'content-type'
      });
      res.end(b);
    };

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
        'access-control-allow-headers': 'content-type'
      });
      res.end();
      return;
    }

    if (p === '/api/status' || p === '/status' || p === '/api') {
      try {
        const ips = getLocalIpAddresses();
        const clipboard = getClipboardText();
        const files = getDroppedFiles();
        return sendJson(200, {
          ok: true,
          ips,
          clipboard,
          files,
          dropDir: DROP_DIR
        });
      } catch (err) {
        return sendJson(500, { ok: false, error: err.message });
      }
    }

    if (p === '/api/clipboard' || p === '/clipboard') {
      if (req.method === 'GET') {
        return sendJson(200, { ok: true, text: getClipboardText() });
      }
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = body ? JSON.parse(body) : {};
          const text = payload.text || '';
          setClipboardText(text);
          return sendJson(200, { ok: true, text, msg: '已同步至手机剪贴板' });
        } catch (err) {
          return sendJson(500, { ok: false, error: err.message });
        }
      });
      return;
    }

    // ---- 局域网访问状态（H05 已取消；页面只读展示） ----
    if (p === '/api/access' || p === '/access') {
      if (req.method === 'GET') {
        return sendJson(200, await readAccessState());
      }
      return sendJson(200, { ok: false, code: 'LAN_DISABLED', error: '局域网访问已在 H05 取消，不再支持开启' });
    }

    if (p === '/api/drop' || p === '/drop') {
      const chunks = [];
      req.on('data', chunk => { chunks.push(chunk); });
      req.on('end', () => {
        try {
          const totalBuffer = Buffer.concat(chunks);
          const rawFilename = req.headers['x-file-name'] || url.searchParams.get('filename') || `drop_${Date.now()}`;
          const filename = decodeURIComponent(rawFilename);
          const result = saveDroppedFile(filename, totalBuffer);
          return sendJson(result.ok === false ? 400 : 200, result);
        } catch (err) {
          return sendJson(500, { ok: false, error: err.message });
        }
      });
      return;
    }

    sendJson(404, { ok: false, error: `Not found: ${req.url}` });
  };
}

module.exports = {
  DROP_DIR,
  getLocalIpAddresses,
  getClipboardText,
  setClipboardText,
  getDroppedFiles,
  dropFileName,
  saveDroppedFile,
  createLanMeshHandler
};

if (require.main === module) {
  const args = process.argv.slice(2);
  const cmd = args[0] || 'status';
  if (cmd === 'status') {
    console.log('=== 🌐 DSH 局域网协同状态 ===');
    console.log('局域网 IP 列表:');
    getLocalIpAddresses().forEach(i => console.log(`  • ${i.name}: http://${i.address}:3080/`));
    console.log(`投送目录: ${DROP_DIR}`);
    const files = getDroppedFiles();
    console.log(`已投送文件: ${files.length} 个`);
  } else if (cmd === 'clip') {
    const text = args[1] || '';
    if (text) {
      setClipboardText(text);
      console.log(`✅ 已写入剪贴板: "${text}"`);
    } else {
      console.log(`📋 当前剪贴板: "${getClipboardText()}"`);
    }
  }
}

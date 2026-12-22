#!/usr/bin/env node
/**
 * DSH 本地知识库与端侧全域检索中枢 (Local RAG & Knowledge Vault)
 * 
 * 核心能力：
 * 1. 零外部依赖：纯 Node.js 内置模块，针对手机端 CPU 与闪存深度调优；
 * 2. 代码/文档极速分块与倒排词频索引 (BM25 + Ngram 混合分词)；
 * 3. 智能随手剪藏 (Quick Clip)：网页摘录、笔记随时归档建库；
 * 4. 全域手机文档扫描 (Global Scan)：自动索引 Download / Documents 目录；
 * 5. Web API 端点与 JSON 结构化输出支持。
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';

const KB_DIR = '/sdcard/Download/DSH_Knowledge';
const CLIPS_DIR = path.join(KB_DIR, 'clips');

try {
  fs.mkdirSync(KB_DIR, { recursive: true });
  fs.mkdirSync(CLIPS_DIR, { recursive: true });
} catch (_) {}

// 支持索引的文件后缀
const TEXT_EXTS = new Set([
  '.md', '.markdown', '.txt', '.json', '.yaml', '.yml', '.xml', '.html', '.css',
  '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.java', '.kt', '.py', '.c', '.cpp',
  '.h', '.hpp', '.go', '.rs', '.sh', '.bash', '.properties', '.gradle', '.toml', '.sql'
]);

const IGNORE_DIRS = new Set([
  'node_modules', '.git', '.svn', '.gradle', 'build', 'dist', 'out', 'cache', '.cache',
  'd8', 'classes', 'tmp', '.idea', '.vscode'
]);

// 递归扫描文件
export function scanFiles(dir, base = '', maxFiles = 2000) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  
  function walk(curDir, curBase) {
    if (files.length >= maxFiles) return;
    try {
      const list = fs.readdirSync(curDir);
      for (const item of list) {
        if (IGNORE_DIRS.has(item) || item.startsWith('.')) continue;
        const full = path.join(curDir, item);
        const rel = curBase ? `${curBase}/${item}` : item;
        try {
          const stat = fs.statSync(full);
          if (stat.isDirectory()) {
            walk(full, rel);
          } else if (stat.isFile()) {
            const ext = path.extname(item).toLowerCase();
            if (TEXT_EXTS.has(ext) && stat.size > 0 && stat.size < 1.5 * 1024 * 1024) {
              files.push({ fullPath: full, relPath: rel, size: stat.size, mtime: stat.mtimeMs });
            }
          }
        } catch (_) {}
      }
    } catch (_) {}
  }

  walk(dir, base);
  return files;
}

// 文本分块切分
export function chunkText(content, relPath, chunkSize = 45, overlap = 10) {
  const lines = content.split('\n');
  const chunks = [];
  let i = 0;
  while (i < lines.length) {
    const end = Math.min(lines.length, i + chunkSize);
    const chunkLines = lines.slice(i, end);
    const text = chunkLines.join('\n').trim();
    if (text.length > 20) {
      chunks.push({
        file: relPath,
        startLine: i + 1,
        endLine: end,
        content: text,
      });
    }
    if (end >= lines.length) break;
    i += (chunkSize - overlap);
  }
  return chunks;
}

// 中英文混合分词
export function tokenize(text) {
  if (!text) return [];
  const clean = text.toLowerCase().replace(/[^\w\u4e00-\u9fa5]+/g, ' ');
  const tokens = [];
  const words = clean.split(' ');
  for (const w of words) {
    if (!w || w.length < 1) continue;
    tokens.push(w);
    if (/[\u4e00-\u9fa5]/.test(w)) {
      for (let i = 0; i < w.length - 1; i++) {
        tokens.push(w.substring(i, i + 2));
      }
    }
  }
  return Array.from(new Set(tokens));
}

// 构建/更新知识库索引
export function buildIndex(targetDir, kbName = '') {
  const resolvedDir = path.resolve(targetDir);
  if (!fs.existsSync(resolvedDir)) {
    throw new Error(`目标目录不存在: ${resolvedDir}`);
  }

  const name = kbName || path.basename(resolvedDir) || 'default';
  const files = scanFiles(resolvedDir);
  const allChunks = [];
  let totalChars = 0;

  for (const f of files) {
    try {
      const content = fs.readFileSync(f.fullPath, 'utf-8');
      totalChars += content.length;
      const chunks = chunkText(content, f.relPath);
      for (const c of chunks) {
        c.absPath = f.fullPath;
        allChunks.push(c);
      }
    } catch (_) {}
  }

  const indexData = {
    name,
    rootPath: resolvedDir,
    createdAt: new Date().toISOString(),
    filesCount: files.length,
    chunksCount: allChunks.length,
    totalChars,
    chunks: allChunks
  };

  const outFile = path.join(KB_DIR, `${name}.json`);
  fs.writeFileSync(outFile, JSON.stringify(indexData));

  return {
    ok: true,
    name,
    outFile,
    filesCount: files.length,
    chunksCount: allChunks.length,
    totalChars
  };
}

// 快速剪藏文本并入库
export function addClip({ title, tags = '', text }) {
  if (!text || text.trim().length === 0) {
    throw new Error('剪藏内容不能为空');
  }

  const now = new Date();
  const safeTitle = (title || '随手剪藏').replace(/[\\/:*?"<>|]/g, '_').trim();
  const filename = `${now.getFullYear()}${(now.getMonth()+1).toString().padStart(2, '0')}${now.getDate().toString().padStart(2, '0')}_${Date.now().toString().slice(-4)}_${safeTitle}.md`;
  const filePath = path.join(CLIPS_DIR, filename);

  const metaHeader = `---
title: "${safeTitle}"
tags: [${tags.split(/[,，\s]+/).filter(Boolean).map(t => `"${t}"`).join(', ')}]
date: ${now.toISOString()}
---

`;

  const fullDoc = metaHeader + text;
  fs.writeFileSync(filePath, fullDoc, 'utf-8');

  // 自动增量索引进 clips 知识库
  buildIndex(CLIPS_DIR, 'clips');

  return {
    ok: true,
    title: safeTitle,
    filePath,
    filename
  };
}

// 列出所有知识库
export function getKnowledgeBases() {
  if (!fs.existsSync(KB_DIR)) return [];
  const files = fs.readdirSync(KB_DIR).filter(f => f.endsWith('.json'));
  const list = [];
  for (const file of files) {
    try {
      const p = path.join(KB_DIR, file);
      const data = JSON.parse(fs.readFileSync(p, 'utf-8'));
      list.push({
        name: data.name,
        rootPath: data.rootPath,
        filesCount: data.filesCount,
        chunksCount: data.chunksCount,
        totalChars: data.totalChars,
        createdAt: data.createdAt
      });
    } catch (_) {}
  }
  return list;
}

// 知识库名只认「一个文件名」这个形状。kb 来自请求体，可能是任意字符串，
// 所以一律先 basename 收成单段、再拒绝两样东西：路径分隔符与控制字符（另显式拒 . 和 ..）。
// 不做「找不到就退回原值」这种兜底 —— 退回原值等于把任意可读文件送进 readFileSync + JSON.parse。
//
// 值域别收成 ASCII：库名来自目录 basename，`我的文档`、`2024 财报` 都是正经库名，
// 只留 [A-Za-z0-9._-] 会把正常使用的路一起堵掉 —— 那是换个坑，不是更安全。
const KB_NAME_RE = /^(?!\.{1,2}$)[^\/\\\x00-\x1f]{1,64}$/u;

/** kb 名字不合法（对外 400）。 */
export class KbNameError extends Error {
  constructor(name) {
    super(`知识库名不合法: ${JSON.stringify(String(name).slice(0, 80))}`);
    this.name = 'KbNameError';
    this.status = 400;
  }
}

/** kb 不存在（对外 404）。 */
export class KbNotFoundError extends Error {
  constructor(name) {
    super(`未找到知识库: ${JSON.stringify(String(name).slice(0, 80))}`);
    this.name = 'KbNotFoundError';
    this.status = 404;
  }
}

/** 把外部给的 kb 解析成 KB_DIR 下的绝对路径；不合法直接抛，不兜底。 */
export function kbFileOf(name) {
  const base = path.basename(String(name));
  if (!KB_NAME_RE.test(base) || base === '.' || base === '..') throw new KbNameError(name);
  return path.join(KB_DIR, base.endsWith('.json') ? base : `${base}.json`);
}

// 加载知识库数据
export function loadKb(name) {
  const named = name !== undefined && name !== null && String(name).trim() !== '';
  let target = '';
  if (named) {
    target = kbFileOf(name);
    if (!fs.existsSync(target)) throw new KbNotFoundError(name);
  } else {
    const files = fs.readdirSync(KB_DIR).filter(f => f.endsWith('.json'));
    if (files.length > 0) {
      files.sort((a, b) => {
        return fs.statSync(path.join(KB_DIR, b)).mtimeMs - fs.statSync(path.join(KB_DIR, a)).mtimeMs;
      });
      target = path.join(KB_DIR, files[0]);
    }
    if (!target || !fs.existsSync(target)) {
      // 只有没点名时才允许自动索引 Download 兜底；点名的库找不到就是 404，不拿别的库顶上
      if (fs.existsSync('/sdcard/Download')) {
        buildIndex('/sdcard/Download', 'download');
        target = path.join(KB_DIR, 'download.json');
      }
    }
    if (!target || !fs.existsSync(target)) throw new KbNotFoundError('');
  }

  return JSON.parse(fs.readFileSync(target, 'utf-8'));
}

// 核心多维检索
export function searchKnowledge(query, kbName = '', limit = 5) {
  const kb = loadKb(kbName);
  const qTokens = tokenize(query);

  if (qTokens.length === 0) return [];

  const scored = [];

  for (const chunk of kb.chunks) {
    const chunkTokens = tokenize(chunk.content + ' ' + chunk.file);
    const tokenSet = new Set(chunkTokens);
    let score = 0;

    for (const qt of qTokens) {
      if (tokenSet.has(qt)) {
        score += 2.0;
      } else if (chunk.content.toLowerCase().includes(qt)) {
        score += 1.0;
      }
      if (chunk.file.toLowerCase().includes(qt)) {
        score += 3.0;
      }
    }

    if (score > 0) {
      // 提取高亮 snippet
      const lines = chunk.content.split('\n');
      const hitLines = lines.filter(l => qTokens.some(t => l.toLowerCase().includes(t)));
      const snippet = hitLines.length > 0 ? hitLines.slice(0, 3).join('\n') : lines.slice(0, 3).join('\n');
      scored.push({
        file: chunk.file,
        startLine: chunk.startLine,
        endLine: chunk.endLine,
        content: chunk.content,
        snippet,
        score
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

// ==================== Web API Handler ====================

export function createRagHandler(prefix = '/rag') {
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

    if (p === '/api/list' || p === '/list' || p === '/api') {
      try {
        const kbs = getKnowledgeBases();
        return sendJson(200, { ok: true, kbs, kbDir: KB_DIR });
      } catch (err) {
        return sendJson(500, { ok: false, error: err.message });
      }
    }

    if (p === '/api/search' || p === '/search') {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = body ? JSON.parse(body) : {};
          const query = payload.query || url.searchParams.get('q') || '';
          const kb = payload.kb || url.searchParams.get('kb') || '';
          const limit = payload.limit || 5;
          const results = searchKnowledge(query, kb, limit);
          return sendJson(200, { ok: true, query, results });
        } catch (err) {
          // kb 名字不合法 / 库不存在由错误自己带状态码；其余仍算 500
          return sendJson(err && err.status ? err.status : 500, { ok: false, error: err.message });
        }
      });
      return;
    }

    if (p === '/api/clip' || p === '/clip') {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = body ? JSON.parse(body) : {};
          const result = addClip(payload);
          return sendJson(200, result);
        } catch (err) {
          return sendJson(500, { ok: false, error: err.message });
        }
      });
      return;
    }

    sendJson(404, { ok: false, error: `Not found: ${req.url}` });
  };
}

// ==================== CLI 入口 ====================

if (process.argv[1] && process.argv[1].endsWith('rag.mjs')) {
  const args = process.argv.slice(2);
  const cmd = args[0] || 'help';

  switch (cmd) {
    case 'index': {
      const targetDir = args[1];
      if (!targetDir) {
        console.error('用法: node rag.mjs index <目录路径> [--name 知识库名]');
        process.exit(1);
      }
      const nameIdx = args.indexOf('--name');
      const name = nameIdx !== -1 ? args[nameIdx + 1] : '';
      const res = buildIndex(targetDir, name);
      console.log(`✅ 索引构建成功: [${res.name}] (包含 ${res.filesCount} 个文件, ${res.chunksCount} 个切片)`);
      break;
    }
    case 'clip': {
      const titleIdx = args.indexOf('--title');
      const title = titleIdx !== -1 ? args[titleIdx + 1] : '随手剪藏';
      const tagsIdx = args.indexOf('--tags');
      const tags = tagsIdx !== -1 ? args[tagsIdx + 1] : '';
      const textIdx = args.indexOf('--text');
      const text = textIdx !== -1 ? args[textIdx + 1] : args[1];
      if (!text) {
        console.error('用法: node rag.mjs clip --title "标题" --tags "标签" --text "剪藏内容"');
        process.exit(1);
      }
      const res = addClip({ title, tags, text });
      console.log(`✅ 剪藏成功: [${res.title}] 落地文件: ${res.filePath}`);
      break;
    }
    case 'list':
    case 'ls': {
      const kbs = getKnowledgeBases();
      console.log(`📋 本地知识库 (${kbs.length} 个):`);
      kbs.forEach(k => {
        console.log(`  • [${k.name}] 文件: ${k.filesCount} 个 | 切片: ${k.chunksCount} | 路径: ${k.rootPath}`);
      });
      break;
    }
    case 'search': {
      const query = args[1];
      if (!query) {
        console.error('用法: node rag.mjs search "<查询词>" [--kb 知识库名]');
        process.exit(1);
      }
      const kbIdx = args.indexOf('--kb');
      const kbName = kbIdx !== -1 ? args[kbIdx + 1] : '';
      const results = searchKnowledge(query, kbName, 5);
      console.log(`🔍 检索: "${query}" (命中 ${results.length} 条)\n`);
      results.forEach((r, idx) => {
        console.log(`--- [${idx + 1}] 📄 ${r.file} (Line ${r.startLine}-${r.endLine}) [得分: ${r.score}] ---`);
        console.log(r.content);
        console.log('\n');
      });
      break;
    }
    default:
      console.log(`DSH 本地知识库与端侧检索中枢 (Local RAG)
用法:
  node rag.mjs index <目录> [--name 库名]   构建知识库
  node rag.mjs clip --title ".." --text ".." 随手剪藏笔记
  node rag.mjs search "<词>" [--kb 库名]    检索相关段落
  node rag.mjs list                        列出所有知识库
`);
      break;
  }
}

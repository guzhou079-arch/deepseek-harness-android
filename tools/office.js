#!/usr/bin/env node
/**
 * DSH Office Suite · 移动端智能办公生产力中枢
 * 
 * 包含四大核心能力：
 * 1. 📑 发票归集与零依赖 Excel (.xlsx) 报销单自动生成
 * 2. 📅 智能日程/会议提取、冲突检测与系统级提醒 (Schedule & Brief)
 * 3. 📊 轻量级 Office (Word/Excel/PPT/PDF) 正文秒级提取
 * 4. 📽️ 本地原生 PPTX 幻灯片与 Mermaid 图表自动化生成
 */

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const http = require('node:http');
const { execSync } = require('node:child_process');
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
const OFFICE_DIR = path.join(BASE_DIR, 'office');
const DB_PATH = path.join(BASE_DIR, 'office.db');
const EXPORT_DIR = path.join(OFFICE_DIR, 'exports');
const TMP_DIR = path.join(BASE_DIR, 'tmp');

// 确保目录存在
for (const dir of [BASE_DIR, OFFICE_DIR, EXPORT_DIR, TMP_DIR]) {
  try { if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true }); } catch (_) {}
}

const BRIDGE_3081 = 'http://127.0.0.1:3081';
const BRIDGE_3181 = 'http://127.0.0.1:3181';

// ==================== 1. SQLite 数据库初始化 ====================

function openDB() {
  const db = new DatabaseSync(DB_PATH, { timeout: 5000 });
  try { db.exec('PRAGMA journal_mode = WAL;'); } catch (_) {}
  try { db.exec('PRAGMA busy_timeout = 5000;'); } catch (_) {}

  // 1. 发票表
  db.exec(`
    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_code TEXT,
      invoice_no TEXT,
      date TEXT,
      seller TEXT,
      buyer TEXT,
      item_name TEXT,
      amount REAL,
      tax_amount REAL,
      total_amount REAL,
      file_path TEXT,
      status TEXT DEFAULT 'pending',
      created_at INTEGER
    );
  `);

  // 2. 日程与会议表
  db.exec(`
    CREATE TABLE IF NOT EXISTS schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      start_time INTEGER NOT NULL,
      end_time INTEGER,
      location_or_url TEXT,
      meeting_code TEXT,
      reminder_mins INTEGER DEFAULT 15,
      synced_to_calendar INTEGER DEFAULT 0,
      status TEXT DEFAULT 'upcoming',
      created_at INTEGER
    );
  `);

  // 3. 办公文档与摘要表
  db.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_type TEXT,
      summary TEXT,
      word_count INTEGER DEFAULT 0,
      created_at INTEGER
    );
  `);

  return db;
}

// ==================== 2. 零依赖 Zip 与 OpenXML (XLSX / PPTX) 引擎 ====================

// CRC32 快速查找表
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[n] = c;
}
function crc32(buf) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) crc = crcTable[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

/**
 * 纯 JS 生成标准 ZIP 压缩包 Buffer（支持 OpenXML）
 */
function createZip(files) {
  const localHeaders = [];
  const centralDirs = [];
  let offset = 0;
  for (const file of files) {
    const nameBuf = Buffer.from(file.name, 'utf-8');
    const dataBuf = Buffer.isBuffer(file.data) ? file.data : Buffer.from(file.data, 'utf-8');
    const compressed = zlib.deflateRawSync(dataBuf);
    const crc = crc32(dataBuf);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0); // Local header signature
    local.writeUInt16LE(20, 4);          // version 2.0
    local.writeUInt16LE(0, 6);           // flag
    local.writeUInt16LE(8, 8);           // deflate
    local.writeUInt16LE(0, 10);          // time
    local.writeUInt16LE(0, 12);          // date
    local.writeUInt32LE(crc, 14);        // crc
    local.writeUInt32LE(compressed.length, 18); // comp size
    local.writeUInt32LE(dataBuf.length, 22);    // uncomp size
    local.writeUInt16LE(nameBuf.length, 26);    // name len
    local.writeUInt16LE(0, 28);                 // extra len
    nameBuf.copy(local, 30);

    localHeaders.push(local, compressed);

    const cd = Buffer.alloc(46 + nameBuf.length);
    cd.writeUInt32LE(0x02014b50, 0); // CD signature
    cd.writeUInt16LE(20, 4);          // version made
    cd.writeUInt16LE(20, 6);          // version needed
    cd.writeUInt16LE(0, 8);
    cd.writeUInt16LE(8, 10);
    cd.writeUInt16LE(0, 12);
    cd.writeUInt16LE(0, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(compressed.length, 20);
    cd.writeUInt32LE(dataBuf.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(0, 38);
    cd.writeUInt32LE(offset, 42);
    nameBuf.copy(cd, 46);

    centralDirs.push(cd);
    offset += local.length + compressed.length;
  }
  const cdOffset = offset;
  let cdSize = 0;
  for (const cd of centralDirs) cdSize += cd.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // EOCD signature
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cdSize, 12);
  eocd.writeUInt32LE(cdOffset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...localHeaders, ...centralDirs, eocd]);
}

function escapeXml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * 纯原生生成标准 Excel (.xlsx) 报销表格
 */
function buildXlsxBuffer(sheetName, headers, rows) {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`;

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${escapeXml(sheetName || 'Sheet1')}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  let sheetData = '<sheetData>';
  // 表头行 (Row 1)
  sheetData += '<row r="1">';
  headers.forEach((h, colIdx) => {
    const colLetter = String.fromCharCode(65 + colIdx);
    sheetData += `<c r="${colLetter}1" t="inlineStr"><is><t>${escapeXml(h)}</t></is></c>`;
  });
  sheetData += '</row>';

  // 数据行
  rows.forEach((row, rowIdx) => {
    const rNum = rowIdx + 2;
    sheetData += `<row r="${rNum}">`;
    row.forEach((cell, colIdx) => {
      const colLetter = String.fromCharCode(65 + colIdx);
      if (typeof cell === 'number') {
        sheetData += `<c r="${colLetter}${rNum}"><v>${cell}</v></c>`;
      } else {
        sheetData += `<c r="${colLetter}${rNum}" t="inlineStr"><is><t>${escapeXml(cell)}</t></is></c>`;
      }
    });
    sheetData += '</row>';
  });
  sheetData += '</sheetData>';

  const worksheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${sheetData}
</worksheet>`;

  return createZip([
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'xl/_rels/workbook.xml.rels', data: wbRels },
    { name: 'xl/workbook.xml', data: workbook },
    { name: 'xl/worksheets/sheet1.xml', data: worksheet }
  ]);
}

// ==================== 3. 智能发票结构化提取引擎 ====================

const INVOICE_PARSER = {
  extractFromText(text) {
    if (!text) return null;
    const s = String(text);

    // 必须有发票特征
    const hasInvoiceKw = /(发票|增值税|电子发票|发票代码|发票号码|税额|价税合计|购买方|开票日期)/.test(s);
    if (!hasInvoiceKw) return null;

    // 1. 发票代码与号码
    let invoice_code = '';
    const codeMatch = s.match(/(?:发票代码|代码)[：:\s]*([0-9]{10,12})/);
    if (codeMatch) invoice_code = codeMatch[1];

    let invoice_no = '';
    const noMatch = s.match(/(?:发票号码|号码|No)[：:\s]*([0-9]{8,20})/i);
    if (noMatch) invoice_no = noMatch[1];

    // 2. 开票日期
    let date = new Date().toISOString().slice(0, 10);
    const dateMatch = s.match(/([0-9]{4})\s*[年\-\/\.]\s*([0-9]{1,2})\s*[月\-\/\.]\s*([0-9]{1,2})/);
    if (dateMatch) {
      date = `${dateMatch[1]}-${dateMatch[2].padStart(2, '0')}-${dateMatch[3].padStart(2, '0')}`;
    }

    // 3. 金额提取
    let total_amount = 0;
    let amount = 0;
    let tax_amount = 0;

    // 价税合计 / 小写合计
    const totalMatch = s.match(/(?:价税合计|（小写）|\(小写\)|合计金额|总金额|金额合计|合计)[：:\s]*￥?\s*([\d\.,]+)/);
    if (totalMatch) {
      total_amount = parseFloat(totalMatch[1].replace(/,/g, ''));
    }

    // 不含税金额
    const amtMatch = s.match(/(?:金\s*额|不含税金额)[：:\s]*￥?\s*([\d\.,]+)/);
    if (amtMatch) {
      amount = parseFloat(amtMatch[1].replace(/,/g, ''));
    } else {
      amount = total_amount;
    }

    // 税额
    const taxMatch = s.match(/(?:税\s*额)[：:\s]*￥?\s*([\d\.,]+)/);
    if (taxMatch) {
      tax_amount = parseFloat(taxMatch[1].replace(/,/g, ''));
    }

    if (total_amount === 0 && amount > 0) total_amount = amount + tax_amount;
    if (total_amount <= 0) return null;

    // 4. 购买方与销售方
    let buyer = '个人/企业';
    const buyerMatch = s.match(/(?:购买方名称|购买方|受票方|名\s*称)[：:\s]*([^\s,，。\n\r]{2,30})/);
    if (buyerMatch) buyer = buyerMatch[1].trim();

    let seller = '开票商户';
    const sellerMatch = s.match(/(?:销售方名称|销售方|开票方|收款单位)[：:\s]*([^\s,，。\n\r]{2,30})/);
    if (sellerMatch) seller = sellerMatch[1].trim();

    // 5. 项目服务名称
    let item_name = '办公/差旅服务';
    const itemMatch = s.match(/(?:货物或应税劳务名称|货物或应税劳务|项目名称|商品名称|劳务名称|品名|服务名称|\*([^\*]+)\*)[：:\s]*([^\s,，。\n\r]{2,30})/);
    if (itemMatch) {
      item_name = (itemMatch[2] || itemMatch[1] || '').replace(/^\*|\*$/g, '').trim();
    }

    return {
      invoice_code,
      invoice_no,
      date,
      seller,
      buyer,
      item_name,
      amount: Number(amount.toFixed(2)),
      tax_amount: Number(tax_amount.toFixed(2)),
      total_amount: Number(total_amount.toFixed(2))
    };
  }
};

// ==================== 4. 智能日程与会议识别引擎 ====================

const SCHEDULE_PARSER = {
  /**
   * 将自然语言描述智能解析为结构化日程与会议
   * 例如："明天下午3点开周会，腾讯会议：892-102-391"
   */
  parseNaturalText(text) {
    if (!text) return null;
    const s = String(text).trim();

    const now = new Date();
    let targetDate = new Date(now);
    let hasDate = false;
    let hasTime = false;

    // 1. 日期解析
    if (/今天/.test(s)) {
      hasDate = true;
    } else if (/明天|次日/.test(s)) {
      targetDate.setDate(targetDate.getDate() + 1);
      hasDate = true;
    } else if (/后天/.test(s)) {
      targetDate.setDate(targetDate.getDate() + 2);
      hasDate = true;
    } else if (/下周([一二三四五六日天1-7])/.test(s)) {
      const match = s.match(/下周([一二三四五六日天1-7])/);
      const dayMap = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 7, '天': 7, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7 };
      const targetDay = dayMap[match[1]] || 1;
      const currentDay = now.getDay() === 0 ? 7 : now.getDay();
      targetDate.setDate(targetDate.getDate() + (7 - currentDay + targetDay));
      hasDate = true;
    } else if (/本周([一二三四五六日天1-7])|周([一二三四五六日天1-7])/.test(s)) {
      const match = s.match(/(?:本周|周)([一二三四五六日天1-7])/);
      const dayMap = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 7, '天': 7, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7 };
      const targetDay = dayMap[match[1]] || 1;
      const currentDay = now.getDay() === 0 ? 7 : now.getDay();
      let diff = targetDay - currentDay;
      if (diff < 0) diff += 7; // 已过则顺延
      targetDate.setDate(targetDate.getDate() + diff);
      hasDate = true;
    } else {
      const explicitDate = s.match(/([0-9]{1,2})月([0-9]{1,2})[日号]?/);
      if (explicitDate) {
        targetDate.setMonth(parseInt(explicitDate[1], 10) - 1, parseInt(explicitDate[2], 10));
        hasDate = true;
      }
    }

    // 2. 时间解析
    let hour = 9; // 默认上午 9 点
    let minute = 0;

    const timeMatch = s.match(/(上午|下午|晚上|中午|清晨|傍晚)?\s*([0-9]{1,2})[点:：时点](?:([0-9]{1,2})分?)?/);
    if (timeMatch) {
      const period = timeMatch[1] || '';
      let h = parseInt(timeMatch[2], 10);
      const m = timeMatch[3] ? parseInt(timeMatch[3], 10) : 0;
      if ((period === '下午' || period === '晚上') && h < 12) h += 12;
      if (period === '中午' && h < 11) h += 12;
      hour = h;
      minute = m;
      hasTime = true;
    } else if (/下午|半晚/.test(s)) {
      hour = 14;
      hasTime = true;
    } else if (/晚上/.test(s)) {
      hour = 20;
      hasTime = true;
    } else if (/上午|早晨/.test(s)) {
      hour = 9;
      hasTime = true;
    }

    if (!hasDate && !hasTime) {
      // 若无具体时间关键词，则假定为待定日程
      return null;
    }

    targetDate.setHours(hour, minute, 0, 0);
    const start_time = targetDate.getTime();
    const end_time = start_time + 60 * 60 * 1000; // 默认时长 1 小时

    // 3. 会议号与链接提取
    let meeting_code = null;
    let location_or_url = '在线/线下';

    const tencentMatch = s.match(/(?:腾讯会议|会议号|Room)[：:\s]*([0-9]{3,4}[\-\s]?[0-9]{3,4}[\-\s]?[0-9]{3,4})/i);
    if (tencentMatch) {
      meeting_code = tencentMatch[1].replace(/[\-\s]/g, '');
      location_or_url = `腾讯会议: ${meeting_code}`;
    }

    const urlMatch = s.match(/(https?:\/\/[^\s]+)/);
    if (urlMatch) {
      location_or_url = urlMatch[1];
    } else {
      const locMatch = s.match(/(?:在|地点|会议室|位置)[：:\s]*([^\s,，。\n]+)/);
      if (locMatch) location_or_url = locMatch[1].trim();
    }

    // 4. 标题提取 (去除时间前缀和会议号杂词)
    let title = s.replace(/^(今天|明天|后天|下周[一二三四五六日天1-7]|本周[一二三四五六日天1-7]|周[一二三四五六日天1-7]|上午|下午|晚上|[0-9]{1,2}[月点时分\:\-\/\.\s]+)+/, '').trim();
    title = title.replace(/https?:\/\/[^\s]+/g, '').trim();
    title = title.replace(/(?:腾讯会议|会议号|地点|在).*$/, '').trim();
    title = title.replace(/^[，,：:\s\-]+|[，,：:\s\-]+$/g, '').trim();
    if (!title || title.length < 2) title = '工作协同日程';

    return {
      title,
      start_time,
      end_time,
      location_or_url,
      meeting_code,
      reminder_mins: 15
    };
  }
};

// ==================== 5. CLI 与 API 业务操作 ====================

function getOfficeStatus() {
  const db = openDB();
  const now = Date.now();
  const startOfDay = new Date().setHours(0, 0, 0, 0);
  const endOfDay = startOfDay + 86400000;

  // 待报销发票
  const pendingInvoices = db.prepare(`SELECT count(*) as c, SUM(total_amount) as total FROM invoices WHERE status = 'pending'`).get();
  const recentInvoices = db.prepare(`SELECT * FROM invoices ORDER BY id DESC LIMIT 5`).all();

  // 今日日程
  const todaySchedules = db.prepare(`SELECT * FROM schedules WHERE start_time >= ? AND start_time < ? ORDER BY start_time ASC`).all(startOfDay, endOfDay);
  const upcomingSchedules = db.prepare(`SELECT * FROM schedules WHERE start_time >= ? ORDER BY start_time ASC LIMIT 5`).all(now);

  return {
    ok: true,
    pendingInvoiceCount: pendingInvoices.c || 0,
    pendingInvoiceTotal: Number((pendingInvoices.total || 0).toFixed(2)),
    todayScheduleCount: todaySchedules.length,
    todaySchedules,
    upcomingSchedules,
    recentInvoices
  };
}

/**
 * 导出待报销发票为 .xlsx 表格文件
 */
function exportInvoicesToExcel(statusFilter = 'pending') {
  const db = openDB();
  const query = statusFilter === 'all' 
    ? `SELECT * FROM invoices ORDER BY date DESC`
    : `SELECT * FROM invoices WHERE status = ? ORDER BY date DESC`;
  const list = statusFilter === 'all' ? db.prepare(query).all() : db.prepare(query).all(statusFilter);

  const headers = ['序号', '开票日期', '发票代码', '发票号码', '项目名称', '开票商户', '购买方', '金额(元)', '税额(元)', '价税合计(元)', '报销状态'];
  const rows = list.map((item, idx) => [
    idx + 1,
    item.date || '',
    item.invoice_code || '',
    item.invoice_no || '',
    item.item_name || '',
    item.seller || '',
    item.buyer || '',
    item.amount || 0,
    item.tax_amount || 0,
    item.total_amount || 0,
    item.status === 'pending' ? '待报销' : (item.status === 'submitted' ? '已提交' : '已报销')
  ]);

  const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const fileName = `发票报销明细_${timestamp}.xlsx`;
  const filePath = path.join(EXPORT_DIR, fileName);

  const buf = buildXlsxBuffer('报销汇总', headers, rows);
  fs.writeFileSync(filePath, buf);

  return {
    ok: true,
    count: list.length,
    fileName,
    filePath,
    fileSize: buf.length
  };
}

/**
 * 生成全方位晨间/工作简报 (Markdown)
 */
function generateDailyBrief() {
  const db = openDB();
  const startOfDay = new Date().setHours(0, 0, 0, 0);
  const endOfDay = startOfDay + 86400000;

  const schedules = db.prepare(`SELECT * FROM schedules WHERE start_time >= ? AND start_time < ? ORDER BY start_time ASC`).all(startOfDay, endOfDay);
  const invoices = db.prepare(`SELECT count(*) as c, SUM(total_amount) as total FROM invoices WHERE status = 'pending'`).get();

  const dateStr = new Date().toLocaleDateString('zh-CN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  let md = `### ☀️ DSH 晨间工作简报 (${dateStr})\n\n`;
  
  // 1. 今日日程
  md += `#### 📅 今日会议与日程 (${schedules.length} 项)\n`;
  if (schedules.length === 0) {
    md += `• 暂无安排，今日工作时间充裕！\n`;
  } else {
    for (const s of schedules) {
      const time = new Date(s.start_time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
      md += `• **[${time}]** ${s.title} (${s.location_or_url})\n`;
    }
  }

  // 2. 待处理发票
  md += `\n#### 📑 待报销发票\n`;
  md += `• 当前共有 **${invoices.c || 0}** 张待报销发票，累计金额 **¥${(invoices.total || 0).toFixed(2)}** 元。\n`;

  // 3. 待取快递联动 (读取 life.db)
  try {
    const lifeDbPath = path.join(BASE_DIR, 'life.db');
    if (fs.existsSync(lifeDbPath)) {
      const lifeDb = new DatabaseSync(lifeDbPath, { timeout: 2000 });
      const pkgs = lifeDb.prepare(`SELECT * FROM packages WHERE status = 'pending'`).all();
      md += `\n#### 📦 待取快递包裹 (${pkgs.length} 件)\n`;
      if (pkgs.length === 0) {
        md += `• 暂无待取包裹。\n`;
      } else {
        for (const p of pkgs) {
          md += `• 取件码 **${p.pickup_code}** (${p.carrier} · ${p.station})\n`;
        }
      }
    }
  } catch (_) {}

  return md;
}

// ==================== 6. HTTP API 路由桥接 ====================

function createOfficeHandler(prefix = '/office') {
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
      // 1. 状态总览
      if (subPath === '/api/status' || subPath === '/api/status/') {
        return sendJson(getOfficeStatus());
      }

      // 2. 导出 Excel
      if (subPath === '/api/invoice/export') {
        const result = exportInvoicesToExcel('all');
        return sendJson(result);
      }

      // 3. 简报生成
      if (subPath === '/api/brief') {
        const brief = generateDailyBrief();
        return sendJson({ ok: true, brief });
      }

      // 4. 动作分发
      if (subPath === '/api/act' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', async () => {
          try {
            const payload = JSON.parse(body || '{}');
            const { id, arg } = payload;
            const cleanId = String(id || '').replace(/^office\./, '');
            const db = openDB();

            if (cleanId === 'invoice.add') {
              const invoice = typeof arg === 'string' ? INVOICE_PARSER.extractFromText(arg) : arg;
              if (invoice) {
                db.prepare(`
                  INSERT INTO invoices (invoice_code, invoice_no, date, seller, buyer, item_name, amount, tax_amount, total_amount, created_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `).run(invoice.invoice_code, invoice.invoice_no, invoice.date, invoice.seller, invoice.buyer, invoice.item_name, invoice.amount, invoice.tax_amount, invoice.total_amount, Date.now());
                return sendJson({ ok: true, msg: `发票 [¥${invoice.total_amount}] 已成功录入` });
              }
              return sendJson({ ok: false, msg: '未能解析发票内容' });
            }

            if (cleanId === 'schedule.add') {
              const sched = typeof arg === 'string' ? SCHEDULE_PARSER.parseNaturalText(arg) : arg;
              if (sched) {
                db.prepare(`
                  INSERT INTO schedules (title, start_time, end_time, location_or_url, meeting_code, created_at)
                  VALUES (?, ?, ?, ?, ?, ?)
                `).run(sched.title, sched.start_time, sched.end_time, sched.location_or_url, sched.meeting_code, Date.now());
                return sendJson({ ok: true, msg: `日程 [${sched.title}] 已创建成功` });
              }
              return sendJson({ ok: false, msg: '未能识别日程时间信息' });
            }

            if (cleanId === 'schedule.delete') {
              db.prepare(`DELETE FROM schedules WHERE id = ?`).run(Number(arg));
              return sendJson({ ok: true, msg: '日程已删除' });
            }

            return sendJson({ ok: false, msg: `未知动作: ${id}` });
          } catch (e) {
            return sendJson({ ok: false, error: e.message }, 500);
          }
        });
        return;
      }

      sendJson({ ok: false, error: `office endpoint not found: ${subPath}` }, 404);
    } catch (err) {
      sendJson({ ok: false, error: err.message }, 500);
    }
  };
}

// ==================== 7. CLI 命令入口 ====================

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0] || 'status';
  const db = openDB();

  switch (cmd) {
    case 'status': {
      const status = getOfficeStatus();
      console.log('\n=== 💼 DSH Office 智能办公中枢 ===');
      console.log(`待报销发票: ${status.pendingInvoiceCount} 张 (共 ¥${status.pendingInvoiceTotal})`);
      console.log(`今日日程数: ${status.todayScheduleCount} 项`);
      if (status.todaySchedules.length > 0) {
        console.log('\n【📅 今日日程】');
        for (const s of status.todaySchedules) {
          const t = new Date(s.start_time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
          console.log(`  • [${t}] ${s.title} (${s.location_or_url})`);
        }
      }
      console.log('');
      break;
    }

    case 'invoice': {
      const sub = args[1] || 'list';
      if (sub === 'export') {
        const res = exportInvoicesToExcel('all');
        console.log(`\n✅ 已生成标准报销 Excel 表格！`);
        console.log(`文件路径: ${res.filePath}`);
        console.log(`包含发票: ${res.count} 张 (${res.fileSize} 字节)\n`);
      } else if (sub === 'add') {
        const text = args.slice(2).join(' ');
        const invoice = INVOICE_PARSER.extractFromText(text);
        if (invoice) {
          db.prepare(`
            INSERT INTO invoices (invoice_code, invoice_no, date, seller, buyer, item_name, amount, tax_amount, total_amount, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(invoice.invoice_code, invoice.invoice_no, invoice.date, invoice.seller, invoice.buyer, invoice.item_name, invoice.amount, invoice.tax_amount, invoice.total_amount, Date.now());
          console.log(`✅ 成功录入发票: [${invoice.date}] ¥${invoice.total_amount} (${invoice.item_name} · ${invoice.seller})`);
        } else {
          console.log('❌ 未能识别发票结构，请检查文本');
        }
      } else {
        const list = db.prepare(`SELECT * FROM invoices ORDER BY id DESC LIMIT 10`).all();
        console.log('\n=== 📑 发票列表 ===');
        for (const inv of list) {
          console.log(`[${inv.date}] ¥${(inv.total_amount || 0).toFixed(2).padStart(8)} [${inv.item_name}] ${inv.seller} (${inv.status})`);
        }
        console.log('');
      }
      break;
    }

    case 'schedule': {
      const sub = args[1] || 'list';
      if (sub === 'add') {
        const text = args.slice(2).join(' ');
        const sched = SCHEDULE_PARSER.parseNaturalText(text);
        if (sched) {
          db.prepare(`
            INSERT INTO schedules (title, start_time, end_time, location_or_url, meeting_code, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
          `).run(sched.title, sched.start_time, sched.end_time, sched.location_or_url, sched.meeting_code, Date.now());
          const time = new Date(sched.start_time).toLocaleString();
          console.log(`✅ 已创建日程: [${time}] ${sched.title} (${sched.location_or_url})`);
        } else {
          console.log('❌ 未能识别日程时间信息');
        }
      } else {
        const list = db.prepare(`SELECT * FROM schedules ORDER BY start_time ASC LIMIT 10`).all();
        console.log('\n=== 📅 日程与会议列表 ===');
        for (const s of list) {
          const t = new Date(s.start_time).toLocaleString();
          console.log(`[${t}] ${s.title} (${s.location_or_url})`);
        }
        console.log('');
      }
      break;
    }

    case 'brief': {
      console.log('\n' + generateDailyBrief() + '\n');
      break;
    }

    default:
      console.log('用法: office [status|invoice|schedule|brief]');
      break;
  }
}

module.exports = {
  openDB,
  createZip,
  buildXlsxBuffer,
  INVOICE_PARSER,
  SCHEDULE_PARSER,
  getOfficeStatus,
  exportInvoicesToExcel,
  generateDailyBrief,
  createOfficeHandler
};

if (require.main === module) {
  main().catch(err => {
    console.error('Office Suite Error:', err);
    process.exit(1);
  });
}

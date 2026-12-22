#!/usr/bin/env node
/**
 * DSH 深度工作流与留痕中枢工具 (Work Flow & Audit Trace Engine)
 * 
 * 核心功能：
 * 1. 结构化工作留痕卡片生成 (Audit Trace Card)
 * 2. 零依赖极速数据分析与清洗 (Data Clean & Pivot)
 * 3. 敏捷项目排期与工时计算 (WBS & Critical Path)
 * 4. 架构决策记录 (ADR / RFC) 结构化生成
 */

import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './lib/paths.cjs';

// 留痕产物属于运行数据，跟着数据根走；不再写死某个外部目录。
const WORK_DIR = process.env.DSH_WORKTRACE_DIR || path.join(DATA_DIR, 'worklogs');
try {
  fs.mkdirSync(WORK_DIR, { recursive: true });
} catch (_) {}

/**
 * 生成工作留痕卡片与审计记录
 */
export function createTraceRecord({ skill, title, phase, inputs, decisions, outputs, author = 'DSH-Agent' }) {
  const now = new Date();
  const timestamp = now.toISOString();
  const dateStr = `${now.getFullYear()}-${(now.getMonth()+1).toString().padStart(2,'0')}-${now.getDate().toString().padStart(2,'0')}`;
  const id = `trace_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  
  const record = {
    id,
    skill: skill || 'general-work',
    title: title || '未命名工作任务',
    phase: phase || 'Completed',
    author,
    timestamp,
    inputs: inputs || {},
    decisions: decisions || [],
    outputs: outputs || {}
  };

  const filename = `${dateStr}_${id}_${(title || 'task').replace(/[^\w\u4e00-\u9fa5]+/g, '_')}.json`;
  const filePath = path.join(WORK_DIR, filename);
  fs.writeFileSync(filePath, JSON.stringify(record, null, 2), 'utf-8');

  return {
    ok: true,
    id,
    filePath,
    record
  };
}

/**
 * 极速轻量数据清洗与统计计算 (CSV / JSON 数组)
 */
export function analyzeDataset(dataList, { groupKey, valueKey, metrics = ['count', 'sum', 'avg', 'max', 'min'] } = {}) {
  if (!Array.isArray(dataList) || dataList.length === 0) {
    return { count: 0, summary: '空数据集' };
  }

  const totalCount = dataList.length;
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  const values = [];
  const groupMap = {};

  for (const item of dataList) {
    const rawVal = valueKey ? item[valueKey] : item;
    const num = Number(rawVal);
    if (!isNaN(num)) {
      sum += num;
      if (num < min) min = num;
      if (num > max) max = num;
      values.push(num);
    }

    if (groupKey && item[groupKey] !== undefined) {
      const g = String(item[groupKey]);
      if (!groupMap[g]) groupMap[g] = { count: 0, sum: 0 };
      groupMap[g].count++;
      if (!isNaN(num)) groupMap[g].sum += num;
    }
  }

  values.sort((a, b) => a - b);
  const avg = values.length > 0 ? sum / values.length : 0;
  const median = values.length > 0 ? values[Math.floor(values.length / 2)] : 0;
  const p95 = values.length > 0 ? values[Math.floor(values.length * 0.95)] : 0;

  // 格式化分组统计
  const groups = Object.keys(groupMap).map(k => ({
    group: k,
    count: groupMap[k].count,
    sum: Number(groupMap[k].sum.toFixed(2)),
    avg: Number((groupMap[k].sum / groupMap[k].count).toFixed(2))
  })).sort((a, b) => b.sum - a.sum);

  return {
    totalCount,
    validNumberCount: values.length,
    sum: Number(sum.toFixed(2)),
    avg: Number(avg.toFixed(2)),
    median,
    p95,
    min: min === Infinity ? 0 : min,
    max: max === -Infinity ? 0 : max,
    groups
  };
}

/**
 * 解析简单 CSV 文本为对象数组
 */
export function parseCSV(csvText) {
  if (!csvText || typeof csvText !== 'string') return [];
  const lines = csvText.trim().split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map(h => h.trim().replace(/^["']|["']$/g, ''));
  const list = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map(c => c.trim().replace(/^["']|["']$/g, ''));
    const obj = {};
    headers.forEach((h, idx) => {
      const val = cols[idx] !== undefined ? cols[idx] : '';
      obj[h] = isNaN(Number(val)) || val === '' ? val : Number(val);
    });
    list.push(obj);
  }

  return list;
}

if (process.argv[1] && process.argv[1].endsWith('work-trace.mjs')) {
  console.log('DSH Work Flow & Trace Engine v1.0 就绪');
}

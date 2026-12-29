#!/usr/bin/env node
'use strict';
/**
 * dsh-client-ui-primitives-render-cache.js —— 流式 Markdown 解析管线复用补丁
 *
 * 为什么需要：
 *   dsh-client-ui-primitives 的 `fromMarkdown()` 每次调用都会重新
 *   `compiler(options)` + `parse(options)`：重建 mdast 配置、重走
 *   combineExtensions/configure，单次固定成本在手机上足以让流式回复每一帧都多花
 *   几毫秒（桌面 Node 实测空文本也从 ~0.1ms 抬到 ~1.2–1.7ms）。流式尾巴每帧都会
 *   调 `parseGfm()`，这笔固定成本被按帧重复支付。
 *
 *   这里做三件事（都只在 minified 的 `lib/client.js` 上做锚点式文本替换，可逆）：
 *   1. fromMarkdown 按 options 对象身份缓存 parser（syntax）与 compile（mdast）函数；
 *      每次使用前重置 parser 上所有可变状态（defined / lazy / gfmFootnotes）。
 *   2. compiler 返回的 compile 包装成调用前清空共享 data 的版本，避免引用/表格/
 *      数学等跨调用状态串味。
 *   3. parseGfm 把 gfm+cjk 扩展与 mdast 扩展对象提成常量，options 对象不再每调
 *      重建，WeakMap 缓存才真正命中；parseGfmWithMath 仍每次新建（math 扩展依赖源文）。
 *
 *   为什么缓存 parser/compile 是安全的：解析是同步的；parser 的可变字段只有
 *   defined / lazy / gfmFootnotes，compile 的可变字段只有 data，均在每次调用前清空；
 *   constructs/config 只读。测试以「去掉这三处改动后」的原实现做 A/B：对语料所有前缀
 *   的 mdast 与流式渲染结构逐项相等，并含跨文档状态泄漏用例。
 *
 * 用法：
 *   node dsh-client-ui-primitives-render-cache.js [--check|--apply|--revert] [--file <client.js>] [--tree <node_modules>]
 *   默认目标：本仓库 overlay 里的 dsh-client-ui-primitives/lib/client.js。
 *   退出码：0 成功 / 1 检查失败或锚点不符 / 2 用法/读取错误。
 *
 * 也可以 require 后做内存变换（测试用）：
 *   applyToSource(src) / revertToSource(src) / describe()
 */
const fs = require('node:fs');
const path = require('node:path');

const PACKAGE = '@deepseek-ai/dsh-client-ui-primitives';
const REL = path.join(PACKAGE, 'lib', 'client.js');
const OVERLAY = path.resolve(
  __dirname,
  '..',
  'build-overlay',
  'dshroot',
  'lib',
  'node_modules',
  '@deepseek-ai',
  'dsh',
  'node_modules',
  '@deepseek-ai',
  'dsh-client-ui-primitives',
  'lib',
  'client.js',
);

const FROM_MARKDOWN =
  'function fromMarkdown(value,encoding,options){if(encoding&&typeof encoding===`object`){options=encoding;encoding=void 0}return compiler(options)(postprocess(parse(options).document().write(preprocess()(value,encoding,true))))}';
const FROM_MARKDOWN_CACHED =
  'const fromMarkdownParserCache=new WeakMap,fromMarkdownCompilerCache=new WeakMap;function fromMarkdown(value,encoding,options){if(encoding&&typeof encoding===`object`){options=encoding;encoding=void 0}let parser=options===void 0?void 0:fromMarkdownParserCache.get(options);if(parser===void 0){parser=parse(options);if(options!==void 0)fromMarkdownParserCache.set(options,parser)}parser.defined=[];parser.lazy={};parser.gfmFootnotes=[];let compile=options===void 0?void 0:fromMarkdownCompilerCache.get(options);if(compile===void 0){compile=compiler(options);if(options!==void 0)fromMarkdownCompilerCache.set(options,compile)}return compile(postprocess(parser.document().write(preprocess()(value,encoding,true))))}';

// configure() is a bundler-renamed local (configure$1 in 0.4.0): anchor on the
// stable tail of the factory instead of the minified helper name.
const COMPILE_RETURN =
  'const data={};return compile;';
// 0.4 的 compiler 已在锚点前调用 configure$1(config, mdastExtensions)。
// 0.3 补丁误插的 configure(...) 是 micromark 的另一个函数，0.4 会直接渲染报错；
// 不能为了兼容旧补丁形态继续保留它。
const LEGACY_COMPILE_RETURN_FRESH =
  'configure(config,(options||{}).mdastExtensions||[]);const data={};return events=>{for(const key in data)delete data[key];return compile(events)};';
const COMPILE_RETURN_FRESH =
  'const data={};return events=>{for(const key in data)delete data[key];return compile(events)};';

const PARSE_GFM =
  'function parseGfm(text){return recoverLocalImages(fromMarkdown(text,{extensions:[gfm(gfmOptions),cjkFriendlyStrong()],mdastExtensions:[gfmFromMarkdown(),windowsPathDestinations()]}),text)}';
const PARSE_GFM_CACHED =
  'const gfmCachedOptions={extensions:[gfm(gfmOptions),cjkFriendlyStrong()],mdastExtensions:[gfmFromMarkdown(),windowsPathDestinations()]};function parseGfm(text){return recoverLocalImages(fromMarkdown(text,gfmCachedOptions),text)}';

const TRANSFORMS = [
  { id: 'fromMarkdown-cache', from: FROM_MARKDOWN, to: FROM_MARKDOWN_CACHED },
  { id: 'compile-fresh-data', from: COMPILE_RETURN, to: COMPILE_RETURN_FRESH },
  { id: 'parseGfm-hoist-options', from: PARSE_GFM, to: PARSE_GFM_CACHED },
];

function describe() {
  return { package: PACKAGE, rel: REL, overlay: OVERLAY, transforms: TRANSFORMS.map((t) => t.id) };
}

/** Apply every transform that is not already present. Throws if an anchor is missing or duplicated. */
function applyToSource(source) {
  let out = source;
  if (count(out, LEGACY_COMPILE_RETURN_FRESH) === 1) {
    out = out.replace(LEGACY_COMPILE_RETURN_FRESH, COMPILE_RETURN);
  }
  for (const t of TRANSFORMS) {
    const already = count(out, t.to);
    if (already > 1) throw new Error(`锚点重复（已改形态出现 ${already} 次）：${t.id}`);
    if (already === 1) continue;
    const hits = count(out, t.from);
    if (hits !== 1) throw new Error(`锚点不符（原形态出现 ${hits} 次）：${t.id}`);
    out = out.replace(t.from, t.to);
  }
  return out;
}

/** Undo every transform that is present. Throws if an anchor is missing or duplicated. */
function revertToSource(source) {
  let out = source;
  if (count(out, LEGACY_COMPILE_RETURN_FRESH) === 1) {
    out = out.replace(LEGACY_COMPILE_RETURN_FRESH, COMPILE_RETURN_FRESH);
  }
  for (const t of TRANSFORMS) {
    const already = count(out, t.from);
    if (already > 1) throw new Error(`锚点重复（原形态出现 ${already} 次）：${t.id}`);
    if (already === 1) continue;
    const hits = count(out, t.to);
    if (hits !== 1) throw new Error(`补丁形态不符（出现 ${hits} 次）：${t.id}`);
    out = out.replace(t.to, t.from);
  }
  return out;
}

function count(haystack, needle) {
  let n = 0;
  let i = 0;
  for (;;) {
    const j = haystack.indexOf(needle, i);
    if (j < 0) return n;
    n += 1;
    i = j + needle.length;
  }
}

function isPatched(source) {
  return TRANSFORMS.every((t) => count(source, t.to) === 1 && count(source, t.from) === 0);
}

function resolveTarget(opt) {
  if (opt.file) return path.resolve(opt.file);
  if (opt.tree) {
    const root = path.resolve(opt.tree);
    const nested = path.join(root, '@deepseek-ai', 'dsh', 'node_modules', REL);
    const direct = path.join(root, REL);
    for (const p of [direct, nested]) if (fs.existsSync(p)) return p;
    throw new Error(`在 ${root} 下找不到 ${packable(REL)}`);
  }
  return OVERLAY;
}

function packable(p) {
  return p.split(path.sep).join('/');
}

function main(argv) {
  const opt = { mode: 'check', file: '', tree: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--check' || a === '--apply' || a === '--revert') opt.mode = a.slice(2);
    else if (a === '--file') opt.file = argv[++i] || '';
    else if (a === '--tree') opt.tree = argv[++i] || '';
    else if (a === '--help' || a === '-h') {
      console.log('用法: node dsh-client-ui-primitives-render-cache.js [--check|--apply|--revert] [--file <client.js>] [--tree <node_modules>]');
      return 0;
    } else {
      console.error(`未知参数: ${a}`);
      return 2;
    }
  }
  let target;
  try {
    target = resolveTarget(opt);
  } catch (error) {
    console.error(`✗ ${error.message}`);
    return 2;
  }
  if (!fs.existsSync(target)) {
    console.error(`✗ 找不到目标文件：${target}`);
    return 2;
  }
  const source = fs.readFileSync(target, 'utf8');
  try {
    if (opt.mode === 'check') {
      if (!isPatched(source)) {
        console.error(`✗ 未打补丁或混合形态：${target}`);
        return 1;
      }
      console.log(`✓ 补丁已就位：${target}`);
      return 0;
    }
    if (opt.mode === 'apply') {
      const next = applyToSource(source);
      if (next !== source) fs.writeFileSync(target, next);
      console.log(`✓ 已应用（${next === source ? '原本已应用，未改动' : '写入'}）：${target}`);
      return 0;
    }
    const next = revertToSource(source);
    if (next !== source) fs.writeFileSync(target, next);
    console.log(`✓ 已还原（${next === source ? '原本就是原版，未改动' : '写入'}）：${target}`);
    return 0;
  } catch (error) {
    console.error(`✗ ${error.message}`);
    return 1;
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = {
  PACKAGE,
  REL,
  OVERLAY,
  TRANSFORMS,
  applyToSource,
  revertToSource,
  isPatched,
  describe,
};

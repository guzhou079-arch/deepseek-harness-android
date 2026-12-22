#!/usr/bin/env node
'use strict';
/**
 * make-payload-manifest.js —— 给旧格式 payload.zip 生成带 payload-manifest.json 的新包。
 *
 * 用法：
 *   node make-payload-manifest.js --in <payload.zip> --out <payload-with-manifest.zip>
 *        [--provenance <json>] [--created-at <ISO8601>]
 *   node make-payload-manifest.js --inspect <payload.zip>
 *
 * 生成：
 *   - 第一个非目录条目固定为 payload-manifest.json（schema=1，files 不含自身）；
 *   - managedPrefixes / executables 来自 selfbuild/lib/payload-manifest-policy.js；
 *   - generation = gen-<sha256(清单策略+内核 revision/version+排序文件表)[:24]>，同输入可复现；
 *   - createdAt 默认由 dshroot/REVISION 推导，也可用 --created-at 覆盖；
 *   - 输出 payload 内其余条目的压缩字节原样搬运；entry 顺序除 manifest 外不变。
 * 输入已经是带清单格式时：校验形状后原样复制到 --out（不重复包一层）。
 */
const fs = require('fs');
const path = require('path');
const {
  MANIFEST_NAME, inspectPayload, generatePayloadManifest
} = require('../lib/payload-manifest.js');

function arg(argv, name) {
  const i = argv.indexOf('--' + name);
  return i < 0 ? undefined : argv[i + 1];
}
function usage(code) {
  console.log(`用法:
  node make-payload-manifest.js --in <payload.zip> --out <payload-with-manifest.zip> [--provenance <json>] [--created-at <ISO8601>]
  node make-payload-manifest.js --inspect <payload.zip>

说明:
  --inspect  只读中央目录 + 小清单，打印 firstNonDir/hasManifest/manifest 摘要
  --created-at  覆盖 createdAt（默认从 dshroot/REVISION 推导）
`);
  process.exit(code);
}

async function main(argv) {
  if (argv.includes('--help') || argv.includes('-h')) usage(0);
  const inspect = arg(argv, 'inspect');
  if (inspect) {
    if (!fs.existsSync(inspect)) { console.error('✗ 输入不存在：' + inspect); return 2; }
    console.log(JSON.stringify(inspectPayload(inspect), null, 2));
    return 0;
  }
  const input = arg(argv, 'in');
  const output = arg(argv, 'out');
  const provenance = arg(argv, 'provenance');
  const createdAt = arg(argv, 'created-at');
  if (!input || !output) { console.error('✗ 需要 --in 与 --out'); usage(2); }
  if (!fs.existsSync(input)) { console.error('✗ 输入不存在：' + input); return 2; }
  if (path.resolve(input) === path.resolve(output)) { console.error('✗ --out 不能与 --in 相同'); return 2; }
  if (createdAt && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/.test(createdAt)) {
    console.error('✗ --created-at 需为 ISO8601（带时区）：' + createdAt); return 2;
  }
  const res = await generatePayloadManifest(input, output, { createdAt });
  const doc = {
    schema: 1,
    kind: 'payload-manifest-provenance',
    generatedAt: new Date().toISOString(),
    sourceKind: res.sourceKind,
    input: {
      path: path.resolve(input), size: fs.statSync(input).size
    },
    output: res.output,
    manifest: res.manifest,
    conversion: res.sourceKind === 'generated'
      ? '旧 format payload + 清单（manifest 为第一个非目录条目）；其余条目压缩字节原样保留'
      : '输入已是带清单格式，形状校验后原样复制'
  };
  if (provenance) {
    fs.mkdirSync(path.dirname(path.resolve(provenance)), { recursive: true });
    fs.writeFileSync(provenance, JSON.stringify(doc, null, 2) + '\n');
  }
  const m = res.manifest;
  console.log(`✓ payload 清单就绪：${path.resolve(output)}（${fs.statSync(output).size} B，${res.sourceKind}）`);
  console.log(`  首条=${m.firstEntry}；generation=${m.generation}；文件数=${m.fileCount}；${m.totalFileBytes} B`);
  console.log(`  manifest sha256=${m.sha256}（${m.size} B）；kernelVersion=${m.kernelVersion}`);
  return 0;
}

if (require.main === module) {
  main(process.argv.slice(2)).then((rc) => process.exit(rc || 0)).catch((e) => {
    console.error('✗ ' + (e && e.message ? e.message : e)); process.exit(2);
  });
}
module.exports = { main };

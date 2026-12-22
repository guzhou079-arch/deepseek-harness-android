/**
 * 0.3.0「带图会话请求图缩放死循环」回归（Node 侧，驱动 sharp 适配包 + 设备桥真 Android 引擎）。
 *
 * 复现的循环逻辑照 dsh-attachment-local 的 requestImage 分支（原文件 index.js「for (;;)」段）：
 *   - 目标：长边 ≤ target.width/height、输出 ≤ target.maxImageBytes；
 *   - 质量阶梯 EMAGE_ENCODING_QUALITIES=[85,75,60]：取第一个 ≤ imageTargetBytes 的候选，否则取最小；
 *   - 仍超就按字节比例算下一个长边再缩；若「下一轮像素数没有变小」→ 抛 no-progress 错误
 *     （旧替身对 JPEG resize 透传、尺寸不变时就会走到这里；更早的版本会无限循环把主线程钉死）。
 * 这里断言：新适配包下每一轮尺寸都真的变小、循环很快收敛、第一轮就 ≤786432B。
 *
 * 跑法：先起 BridgeE2EMain，带 APP_BRIDGE_PORT / APP_LOCAL_TOKEN；
 *   <node> tests/image-loop-regression.mjs <fixture.jpg>
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const sharp = require('../adapters/sharp/lib/index.cjs');

let checks = 0;
let failures = 0;
function check(name, ok, extra) {
  checks++;
  if (ok) console.log('ok   ' + name + (extra ? ' (' + extra + ')' : ''));
  else {
    failures++;
    console.log('FAIL ' + name + (extra ? ' (' + extra + ')' : ''));
  }
}

function longEdgeDimensions(source, edge) {
  const scale = Math.min(1, edge / Math.max(source.width, source.height));
  return {
    width: Math.max(1, Math.round(source.width * scale)),
    height: Math.max(1, Math.round(source.height * scale)),
  };
}

const LADDER = [85, 75, 60];

async function runLoop(bytes, source, target) {
  // 长边上限按源图朝向取（与内核 requestImage 的 source.width>=source.height ? target.width : target.height 一致）
  const longEdgeLimit = source.width >= source.height ? target.width : target.height;
  let dimensions = longEdgeDimensions(source, longEdgeLimit);
  const history = [];
  for (let iteration = 1; iteration <= 8; iteration += 1) {
    const previous = dimensions;
    let candidate = null;
    let smallest = null;
    for (const quality of LADDER) {
      const result = await sharp(bytes)
        .rotate()
        .toColourspace('srgb')
        .resize({ width: dimensions.width, height: dimensions.height, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality })
        .toBuffer({ resolveWithObject: true });
      const entry = { quality, bytes: result.data.length, width: result.info.width, height: result.info.height };
      if (candidate === null && entry.bytes <= target.imageTargetBytes) candidate = entry;
      if (smallest === null || entry.bytes < smallest.bytes) smallest = entry;
      if (candidate !== null) break;
    }
    const chosen = candidate || smallest;
    history.push({ iteration, dims: dimensions, ...chosen });
    if (chosen.bytes <= target.maxImageBytes) {
      return { converged: true, iterations: iteration, output: chosen, history };
    }
    const longEdge = Math.max(chosen.width, chosen.height);
    if (longEdge <= 1) throw new Error('Image still exceeds the request limit at 1x1 pixels');
    const divisor = Math.max(1.1, Math.sqrt(chosen.bytes / target.maxImageBytes));
    const nextEdge = Math.max(1, Math.min(longEdge - 1, Math.floor(longEdge / divisor)));
    const next = longEdgeDimensions(source, nextEdge);
    // 内核的 no-progress 防线：下一轮像素数没变小就立刻失败，不能无限循环
    if (next.width * next.height >= previous.width * previous.height) {
      throw new Error(`no progress at ${chosen.width}x${chosen.height}: image decoder cannot shrink this format`);
    }
    dimensions = next;
  }
  throw new Error('request image loop did not converge in 8 iterations');
}

async function main() {
  const fixture = process.argv[2];
  if (!fixture) throw new Error('usage: image-loop-regression.mjs <fixture.jpg>');
  const bytes = readFileSync(fixture);
  const meta = await sharp(bytes).metadata();
  console.log('source ' + meta.width + 'x' + meta.height + ' ' + bytes.length + 'B format=' + meta.format);

  // 验收口径：请求图 ≤895x2000 且 ≤786432B
  const target = { width: 895, height: 2000, maxImageBytes: 786432, imageTargetBytes: 786432 };
  const first = await runLoop(bytes, meta, target);
  check('acceptance loop converges', first.converged);
  check('acceptance converges in 1 iteration', first.iterations === 1, 'iterations=' + first.iterations);
  check('acceptance output <= 895x2000', first.output.width <= 895 && first.output.height <= 2000, first.output.width + 'x' + first.output.height);
  check('acceptance output <= 786432 bytes', first.output.bytes <= 786432, first.output.bytes + ' bytes');
  console.log('acceptance history: ' + JSON.stringify(first.history));

  // 更紧的预算：必须走「缩尺寸后再编」的路径，且每轮尺寸都变小（旧替身卡死的那个不变量）
  const tight = { width: 895, height: 2000, maxImageBytes: 100000, imageTargetBytes: 100000 };
  const second = await runLoop(bytes, meta, tight);
  check('tight-budget loop converges (needed shrinking)', second.converged);
  check('tight-budget takes >=2 iterations', second.iterations >= 2, 'iterations=' + second.iterations);
  check('tight-budget output <= 100000 bytes', second.output.bytes <= 100000, second.output.bytes + ' bytes');
  let strictlyShrinking = true;
  for (let i = 1; i < second.history.length; i += 1) {
    const prev = second.history[i - 1].dims;
    const cur = second.history[i].dims;
    if (cur.width * cur.height >= prev.width * prev.height) strictlyShrinking = false;
  }
  check('every iteration strictly shrinks pixels (no-progress guard never triggered)', strictlyShrinking);
  console.log('tight history: ' + JSON.stringify(second.history));

  console.log(failures === 0
    ? 'ImageLoopRegression ALL PASS (' + checks + ' checks)'
    : 'ImageLoopRegression FAILED (' + failures + ' of ' + checks + ')');
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error('ImageLoopRegression crashed:', error);
  process.exit(2);
});

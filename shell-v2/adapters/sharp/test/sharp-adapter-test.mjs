/**
 * sharp 兼容包对真实设备桥（/media + AndroidMediaEngine）的端到端测试。
 * 跑法：先起 BridgeE2EMain（见 tests/run-device-e2e.sh），带
 *   APP_BRIDGE_PORT / APP_LOCAL_TOKEN，然后：
 *   <node> adapters/sharp/test/sharp-adapter-test.mjs <fixture.jpg> <alpha.png> <corrupt.png>
 * 验收口径（1240x2772 JPEG）：≤895x2000 且 ≤786432B、第二次命中缓存。
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { Buffer } from 'node:buffer';

const require = createRequire(import.meta.url);
const sharp = require('../lib/index.cjs');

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

function rawTransform(body, headers) {
  return new Promise((resolve, reject) => {
    const port = Number(process.env.APP_BRIDGE_PORT || 0);
    const token = process.env.APP_LOCAL_TOKEN || '';
    const h = Object.assign({
      'X-DSH-Token': token,
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(body.length),
    }, headers);
    const started = Date.now();
    const req = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/media/transform', agent: false, headers: h }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks), ms: Date.now() - started }));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function rawInfo(body) {
  return new Promise((resolve, reject) => {
    const port = Number(process.env.APP_BRIDGE_PORT || 0);
    const token = process.env.APP_LOCAL_TOKEN || '';
    const req = http.request({
      host: '127.0.0.1', port, method: 'POST', path: '/media/info', agent: false,
      headers: { 'X-DSH-Token': token, 'Content-Type': 'application/octet-stream', 'Content-Length': String(body.length) },
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function main() {
  const jpegPath = process.argv[2];
  const alphaPath = process.argv[3];
  const corruptPath = process.argv[4];
  if (!jpegPath) throw new Error('usage: sharp-adapter-test.mjs <fixture.jpg> [alpha.png] [corrupt.png]');
  const jpeg = readFileSync(jpegPath);
  console.log('fixture bytes=' + jpeg.length);

  // 1) metadata：文件固有尺寸 + 格式 + alpha/depth/space
  const meta = await sharp(jpeg).metadata();
  check('metadata format jpeg', meta.format === 'jpeg');
  check('metadata width 1240', meta.width === 1240, String(meta.width));
  check('metadata height 2772', meta.height === 2772, String(meta.height));
  check('metadata hasAlpha false', meta.hasAlpha === false);
  check('metadata depth uchar / space srgb', meta.depth === 'uchar' && meta.space === 'srgb');
  check('metadata pages 1', meta.pages === 1);

  // 2) 验收：真实缩放 + 预算 + 格式 + 魔数
  const t0 = Date.now();
  const first = await sharp(jpeg)
    .rotate()
    .toColourspace('srgb')
    .resize({ width: 895, height: 2000, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 90 })
    .toBuffer({ resolveWithObject: true });
  const coldMs = Date.now() - t0;
  console.log('transform output: ' + first.info.width + 'x' + first.info.height + ' ' + first.data.length + 'B');
  check('resize width <= 895', first.info.width <= 895, String(first.info.width));
  check('resize height <= 2000', first.info.height <= 2000, String(first.info.height));
  check('output <= 786432 bytes', first.data.length <= 786432, first.data.length + ' bytes');
  check('output smaller than input', first.data.length < jpeg.length, first.data.length + ' < ' + jpeg.length);
  check('output mediaType image/jpeg', first.info.mediaType === 'image/jpeg');
  check('output magic is JPEG (SOI)', first.data[0] === 0xff && first.data[1] === 0xd8);
  check('output is not original bytes', !first.data.equals(jpeg));

  // 3) 缓存：同参数应命中，且冷/热耗时都打印出来
  const t1 = Date.now();
  const second = await sharp(jpeg)
    .rotate()
    .toColourspace('srgb')
    .resize({ width: 895, height: 2000, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 90 })
    .toBuffer({ resolveWithObject: true });
  const hitMs = Date.now() - t1;
  check('second call returns same bytes', second.data.equals(first.data));
  const direct = await rawTransform(jpeg, {
    'X-DSH-Media-Op': 'resize',
    'X-DSH-Media-Target-Format': 'jpeg',
    'X-DSH-Media-Quality': '90',
    'X-DSH-Media-Width': '895',
    'X-DSH-Media-Height': '2000',
  });
  check('same params hit media-cache (X-DSH-Media-Cache: hit)', direct.headers['x-dsh-media-cache'] === 'hit', String(direct.headers['x-dsh-media-cache']));
  check('direct cache hit returns identical bytes', direct.body.equals(first.data));
  console.log('timing: cold=' + coldMs + 'ms cacheHit(adapter)=' + hitMs + 'ms cacheHit(http)=' + direct.ms + 'ms');

  // 4) 损坏 PNG：metadata 只看头，raw().toBuffer() 必须走完整解码并报 DECODE_FAILED
  if (corruptPath) {
    const corrupt = readFileSync(corruptPath);
    let rawError = null;
    try {
      await sharp(corrupt).raw().toBuffer();
    } catch (error) {
      rawError = error;
    }
    check('corrupt PNG raw().toBuffer() rejects DECODE_FAILED', rawError !== null && rawError.code === 'DECODE_FAILED', rawError ? String(rawError.code) : 'no error');
  }

  // 5) 透明 PNG：metadata.hasAlpha true；编码成 WebP 后 still alpha
  if (alphaPath) {
    const alpha = readFileSync(alphaPath);
    const am = await sharp(alpha).metadata();
    check('alpha PNG metadata hasAlpha true', am.hasAlpha === true && am.format === 'png', JSON.stringify({ f: am.format, a: am.hasAlpha }));
    const webp = await sharp(alpha).resize({ width: 32, height: 32, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
    check('alpha PNG -> webp mediaType', webp.info.mediaType === 'image/webp', webp.info.mediaType);
    const after = await rawInfo(webp.data);
    const afterJson = JSON.parse(after.body.toString('utf8'));
    check('webp output still hasAlpha', afterJson.ok === true && afterJson.hasAlpha === true, JSON.stringify(afterJson));
  }

  console.log(failures === 0
    ? 'SharpAdapterTest ALL PASS (' + checks + ' checks)'
    : 'SharpAdapterTest FAILED (' + failures + ' of ' + checks + ')');
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error('SharpAdapterTest crashed:', error);
  process.exit(2);
});

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [dir, output] = process.argv.slice(2);
assert(dir && output, 'node pack-orca.mjs <extracted assets directory> <new orca.png>');
const rig = JSON.parse(readFileSync(join(dir, 'assets.json'), 'utf8'));
const atlas = Buffer.alloc(512 * 640 * 4);
const ff = (args, input) => execFileSync('ffmpeg', [
  '-v', 'error', '-threads', '1', '-filter_threads', '1', ...args, '-frames:v', '1', '-threads', '1', '-f', 'image2pipe', 'pipe:1'
], {input, maxBuffer: 2 * 1024 * 1024});

function put(name, x, y, side) {
  const png = readFileSync(join(dir, name + '.png'));
  const size = side === 256 ? 1254 : 512;
  assert.equal(png.readUInt32BE(16), size);
  assert.equal(png.readUInt32BE(20), size);
  // Filtering straight alpha leaks the transparent matte into fine edges.
  const pixels = ff(['-i', 'pipe:0', '-vf',
    `format=gbrap,premultiply=inplace=1,scale=${side}:${side}:flags=area,unpremultiply=inplace=1,format=rgba`,
    '-c:v', 'rawvideo'], png);
  assert.equal(pixels.length, side * side * 4);
  let visible = 0;
  for (let a = 3; a < pixels.length; a += 4) {
    if (pixels[a] < 3) pixels.writeUInt32LE(0, a - 3);
    else if (pixels[a] >= 128) visible++;
  }
  assert(visible > 0, name);
  for (let r = 0; r < side; r++) {
    pixels.copy(atlas, ((y + r) * 512 + x) * 4, r * side * 4, (r + 1) * side * 4);
  }
}

put('merged', 0, 0, 256);
put('water-ring', 256, 0, 256);
let i = 0;
for (const color of ['blue', 'black']) {
  for (const key of ['fin-right', 'tail', 'body', 'fin-left', 'eye-open', 'eye-closed']) {
    const name = `${color}/${key}`;
    assert.equal(rig.characters[color].parts[key].file, name + '.png');
    put(name, i % 4 * 128, 256 + Math.floor(i / 4) * 128, 128);
    i++;
  }
}
const png = ff(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '512x640', '-i', 'pipe:0', '-c:v', 'png', '-pred', 'mixed'], atlas);
assert.equal(png.readUInt32BE(16), 512);
assert.equal(png.readUInt32BE(20), 640);
writeFileSync(output, png, {flag: 'wx'});
console.log(`14 sprites, ${png.length} bytes, ${atlas.length} decoded RGBA bytes`);

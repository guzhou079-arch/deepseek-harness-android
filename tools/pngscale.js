// 纯 Node 的 PNG 缩放器（零依赖，用 zlib 自带 inflate/deflate）。
// 用法: node pngscale.js <输入.png> <输出.png> [缩放因子，默认2]
// 目的：虚拟屏截图 1008x1792 直接看图很贵，缩一半/四分之一后 token 大幅下降。
const fs = require('node:fs');
const zlib = require('node:zlib');

// ---- CRC32 ----
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('不是 PNG');
  let off = 8;
  let ihdr = null;
  const idat = [];
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      ihdr = {
        width: data.readUInt32BE(0), height: data.readUInt32BE(4),
        bitDepth: data[8], colorType: data[9], compression: data[10],
        filter: data[11], interlace: data[12],
      };
    } else if (type === 'IDAT') idat.push(Buffer.from(data));
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (!ihdr) throw new Error('没有 IHDR');
  if (ihdr.bitDepth !== 8) throw new Error('只支持 8bit：' + ihdr.bitDepth);
  if (ihdr.interlace !== 0) throw new Error('不支持隔行扫描');
  const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[ihdr.colorType];
  if (!ch) throw new Error('不支持的 colorType：' + ihdr.colorType);
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const { width: w, height: h } = ihdr;
  const stride = w * ch;
  const out = Buffer.alloc(h * stride);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const ft = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
    const cur = out.subarray(y * stride, (y + 1) * stride);
    line.copy(cur);
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? cur[i - ch] : 0;
      const b = prev[i];
      const c = i >= ch ? prev[i - ch] : 0;
      switch (ft) {
        case 0: break;
        case 1: cur[i] = (cur[i] + a) & 0xff; break;
        case 2: cur[i] = (cur[i] + b) & 0xff; break;
        case 3: cur[i] = (cur[i] + ((a + b) >> 1)) & 0xff; break;
        case 4: {
          const p = a + b - c;
          const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
          const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
          cur[i] = (cur[i] + pr) & 0xff; break;
        }
        default: throw new Error('未知 filter ' + ft);
      }
    }
    prev = cur;
  }
  return { width: w, height: h, channels: ch, data: out };
}

function encodePng({ width, height, channels, data }) {
  // 统一转成 RGBA
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0, p = 0, q = 0; i < width * height; i++, p += channels, q += 4) {
    if (channels === 4) { rgba[q] = data[p]; rgba[q + 1] = data[p + 1]; rgba[q + 2] = data[p + 2]; rgba[q + 3] = data[p + 3]; }
    else if (channels === 3) { rgba[q] = data[p]; rgba[q + 1] = data[p + 1]; rgba[q + 2] = data[p + 2]; rgba[q + 3] = 255; }
    else if (channels === 2) { rgba[q] = rgba[q + 1] = rgba[q + 2] = data[p]; rgba[q + 3] = data[p + 1]; }
    else { rgba[q] = rgba[q + 1] = rgba[q + 2] = data[p]; rgba[q + 3] = 255; }
  }
  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function downscale(img, factor) {
  const w = Math.max(1, Math.floor(img.width / factor));
  const h = Math.max(1, Math.floor(img.height / factor));
  const ch = img.channels;
  const out = Buffer.alloc(w * h * ch);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < ch; c++) {
        let sum = 0, n = 0;
        for (let dy = 0; dy < factor; dy++) {
          const sy = y * factor + dy;
          if (sy >= img.height) break;
          for (let dx = 0; dx < factor; dx++) {
            const sx = x * factor + dx;
            if (sx >= img.width) break;
            sum += img.data[(sy * img.width + sx) * ch + c];
            n++;
          }
        }
        out[(y * w + x) * ch + c] = Math.round(sum / Math.max(1, n));
      }
    }
  }
  return { width: w, height: h, channels: ch, data: out };
}

function main() {
  const [inp, outp, fac] = process.argv.slice(2);
  if (!inp || !outp) { console.error('用法: node pngscale.js <in.png> <out.png> [factor]'); process.exit(1); }
  const factor = Math.max(1, parseInt(fac || '2', 10));
  const img = decodePng(fs.readFileSync(inp));
  const small = factor === 1 ? img : downscale(img, factor);
  fs.writeFileSync(outp, encodePng(small));
  console.log(`${img.width}x${img.height} -> ${small.width}x${small.height}  ${outp}`);
}

main();

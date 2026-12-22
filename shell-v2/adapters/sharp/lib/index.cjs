'use strict';
/**
 * sharp 兼容客户端（Android overlay 用）：把 sharp 的最小 API 子集（metadata / resize /
 * rotate / jpeg / png / webp / raw / toBuffer）转成对壳系统桥 /media/* 的调用。
 *
 * 为什么这样做：sharp 依赖 libvips 原生二进制，Android（bionic）没有可用预编译包，仓库
 * 红线也不带 .node/.so。之前用纯 JS 替身只能真编解码 PNG，JPEG 只能透传——「声明 JPEG、
 * 实为原图」被 provider 拒收，还会让请求图缩放循环永远拿回同样尺寸。这里改成让 Android
 * 的 BitmapFactory/Bitmap.compress 真解码、真缩放、真重编码，语义跟 sharp 对齐：
 *   - metadata() 报「文件固有宽高 + EXIF orientation」，有方向时上层会归一化重编码；
 *   - resize(width,height,fit:inside,withoutEnlargement:true) 真缩到目标盒内；
 *   - jpeg/webp 按 quality 编码，info.mediaType 按实际输出格式填；
 *   - raw().toBuffer() 走完整解码校验（损坏图在这里抛错，而不是上传后被拒）。
 *
 * 需要壳启动时注入的 env：APP_BRIDGE_PORT、APP_LOCAL_TOKEN。缺了会在真正用图时报错，
 * 不在 require 时报错（方便只 require 不处理的工具加载包）。
 */
const http = require('node:http');

const MIME = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };
const MAX_BODY_TIMEOUT_MS = 30000;

function config() {
  const port = Number(process.env.APP_BRIDGE_PORT || 0);
  const token = process.env.APP_LOCAL_TOKEN || '';
  if (!port || !token) {
    throw new Error('sharp-compat: APP_BRIDGE_PORT / APP_LOCAL_TOKEN are not set (engine must be started by the shell)');
  }
  return { port, token };
}

function bridgeRequest(method, path, headers, body) {
  return new Promise((resolve, reject) => {
    let cfg;
    try {
      cfg = config();
    } catch (error) {
      reject(error);
      return;
    }
    const h = Object.assign({ 'X-DSH-Token': cfg.token }, headers || {});
    if (body !== undefined && body !== null) h['Content-Length'] = String(body.length);
    const req = http.request({
      host: '127.0.0.1',
      port: cfg.port,
      method,
      path,
      agent: false,
      headers: h,
    }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({
        status: res.statusCode || 0,
        headers: res.headers || {},
        body: Buffer.concat(chunks),
      }));
    });
    req.on('error', reject);
    req.setTimeout(MAX_BODY_TIMEOUT_MS, () => req.destroy(new Error('sharp-compat: bridge request timeout')));
    if (body !== undefined && body !== null) req.write(body);
    req.end();
  });
}

function failureFromJson(json, status) {
  const error = new Error('sharp-compat: ' + (json && json.error ? json.error : 'media request failed (' + status + ')'));
  error.code = (json && json.code) || ('MEDIA_HTTP_' + status);
  error.status = status;
  return error;
}

function checkJson(res, what) {
  let json = null;
  try {
    json = JSON.parse(res.body.toString('utf8'));
  } catch (_notJson) {
    json = null;
  }
  if (res.status >= 400 || (json && json.ok === false)) {
    const error = failureFromJson(json, res.status);
    error.code = error.code || 'MEDIA_' + what.toUpperCase() + '_FAILED';
    throw error;
  }
  if (json === null) {
    const error = new Error('sharp-compat: bridge returned non-JSON for ' + what);
    error.code = 'MEDIA_BAD_RESPONSE';
    throw error;
  }
  return json;
}

function toBytes(input) {
  if (Buffer.isBuffer(input)) return input;
  if (input instanceof Uint8Array) return Buffer.from(input);
  if (Array.isArray(input)) return Buffer.from(input);
  if (input !== null && typeof input === 'object' && input.data !== undefined) return toBytes(input.data);
  throw new TypeError('sharp-compat: unsupported image input type');
}

function defaultFormatFor(bytes) {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
  return 'jpeg';
}

class Pipeline {
  #bytes;
  #resize = null;
  #codec = null;
  #quality = null;

  constructor(bytes) {
    this.#bytes = bytes;
  }

  clone() {
    const copy = new Pipeline(this.#bytes);
    copy.#resize = this.#resize;
    copy.#codec = this.#codec;
    copy.#quality = this.#quality;
    return copy;
  }

  /** EXIF 方向由引擎解码时按方向摆正；sharp 的 rotate() 无参语义就是 auto-orient。 */
  rotate() {
    return this;
  }

  toColourspace() {
    return this;
  }

  resize(options = {}) {
    const width = options.width === undefined || options.width === null ? 0 : Number(options.width);
    const height = options.height === undefined || options.height === null ? 0 : Number(options.height);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width < 0 || height < 0) {
      throw new TypeError('sharp-compat: resize width/height must be non-negative numbers');
    }
    this.#resize = { width: Math.round(width), height: Math.round(height) };
    return this;
  }

  jpeg(options = {}) {
    this.#codec = 'jpeg';
    if (options.quality !== undefined) this.#quality = clampQuality(options.quality);
    return this;
  }

  webp(options = {}) {
    this.#codec = 'webp';
    if (options.quality !== undefined) this.#quality = clampQuality(options.quality);
    return this;
  }

  png() {
    this.#codec = 'png';
    return this;
  }

  async metadata() {
    const res = await bridgeRequest('POST', '/media/info', { 'Content-Type': 'application/octet-stream' }, this.#bytes);
    const json = checkJson(res, 'info');
    const meta = {
      format: json.format,
      width: json.width,
      height: json.height,
      pages: json.animated ? 2 : 1,
      depth: json.depth || 'uchar',
      space: json.space || 'srgb',
      hasAlpha: json.hasAlpha === true,
    };
    if (json.orientation !== undefined && json.orientation !== null) meta.orientation = json.orientation;
    return meta;
  }

  /**
   * 像素访问。唯一消费方只把 toBuffer() 当「完整解码校验」：这里让桥做一次完整解码，
   * 损坏图会在 toBuffer() 抛错（对应旧的 detectImage 防线），返回值保持输入字节。
   */
  raw() {
    const self = this;
    return {
      async toBuffer() {
        const res = await bridgeRequest('POST', '/media/info', {
          'Content-Type': 'application/octet-stream',
          'X-DSH-Media-Decode': '1',
        }, self.#bytes);
        checkJson(res, 'decode');
        return self.#bytes;
      },
    };
  }

  async toBuffer(options) {
    const format = this.#codec || defaultFormatFor(this.#bytes);
    const headers = {
      'Content-Type': 'application/octet-stream',
      'X-DSH-Media-Op': 'resize',
      'X-DSH-Media-Target-Format': format,
    };
    if (this.#quality !== null) headers['X-DSH-Media-Quality'] = String(this.#quality);
    if (this.#resize !== null) {
      if (this.#resize.width > 0) headers['X-DSH-Media-Width'] = String(this.#resize.width);
      if (this.#resize.height > 0) headers['X-DSH-Media-Height'] = String(this.#resize.height);
    }
    const res = await bridgeRequest('POST', '/media/transform', headers, this.#bytes);
    const resType = String(res.headers['content-type'] || '');
    if (res.status >= 400 || resType.indexOf('application/json') === 0) {
      let json = null;
      try { json = JSON.parse(res.body.toString('utf8')); } catch (_notJson) { json = null; }
      throw failureFromJson(json, res.status);
    }
    const data = res.body;
    const outFormat = String(res.headers['x-dsh-media-format'] || format);
    const info = {
      width: Number(res.headers['x-dsh-media-width'] || 0),
      height: Number(res.headers['x-dsh-media-height'] || 0),
      format: outFormat,
      mediaType: MIME[outFormat] || 'application/octet-stream',
    };
    if (options && options.resolveWithObject === true) return { data, info };
    return data;
  }
}

function clampQuality(q) {
  const n = Number(q);
  if (!Number.isFinite(n)) throw new TypeError('sharp-compat: quality must be a number');
  return Math.max(1, Math.min(100, Math.round(n)));
}

/** sharp 入口：输入编码后的图像字节，返回链式管线。 */
function sharp(input) {
  return new Pipeline(toBytes(input));
}

module.exports = sharp;
module.exports.default = sharp;
module.exports.sharp = sharp;

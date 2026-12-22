# sharp 兼容包（Android overlay，draft）

把 `sharp` 的最小 API 子集转成对壳系统桥 `/media/*` 的调用；真正的解码/缩放/编码在壳进程里由
`AndroidMediaEngine`（BitmapFactory + Bitmap.compress）完成。

## 集成方式（将来由出包链落地，本卡不动 selfbuild）

- 覆盖 `dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/sharp` 整包（原包只带原生 libvips，
  Android 用不了）。`dsh-attachment-local` 的内核补丁里「改用 ./sharp-shim.js」那一段随之下线，
  恢复上游 `createLazyRequire("sharp", ...)`；`dsh-attachment-local.diff` 其余段（fsync 容错等）不动。
- 需要壳注入 env：`APP_BRIDGE_PORT`、`APP_LOCAL_TOKEN`。缺了只在真正处理图片时报错，`require` 不炸。
- 测试：`test/sharp-adapter-test.mjs`（需先起设备 E2E 桥，见 `shell-v2/tests/run-device-e2e.sh`）。

## API 支持范围

`sharp(bytes)` → `.metadata()` / `.resize({width,height,fit:"inside",withoutEnlargement:true})` /
`.rotate()`（引擎解码时按 EXIF 摆正）/ `.toColourspace()`（no-op）/ `.jpeg({quality})` /
`.webp({quality})` / `.png()` / `.raw().toBuffer()`（完整解码校验）/ `.toBuffer({resolveWithObject})` / `.clone()`。

已知边界：
- `resize` 只支持 fit-inside + 不放大（内核只用这一种）；放大请求会被忽略。
- `metadata()` 报「文件固有宽高 + orientation」（JPEG EXIF），16-bit PNG 报 `depth:"ushort"`，
  动图报 `pages:2`；`carriesRetainedMetadata` 关心的 exif/xmp/icc 等没有逐项探测，只有 orientation 会触发归一化。
- 输出格式由 `info.mediaType` 按服务端实际输出填；JPEG/PNG/WebP/GIF 之外不转 AVIF/TIFF。
- `raw().toBuffer()` 只做完整解码校验并回输入字节（上游唯一消费点是 `detectImage` 的防损坏图片校验）；
  不是 raw 像素缓冲，不要拿它当像素数据用。

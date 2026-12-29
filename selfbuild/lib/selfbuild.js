#!/usr/bin/env node
'use strict';
/**
 * DSH Android 自构建工具 —— 不需要 aapt2 / zipalign。
 *
 * 原理：复用「已装机 APK」的骨架（AndroidManifest.xml / resources.arsc / res/ / classes.dex），
 * 只替换 assets/payload.zip（引擎侧，STORE 存储）与可选的 classes.dex（App 侧 Java）。
 * 资源不动 → 不需要 aapt2；签名用 apksigner（见 selfbuild.sh）。
 *
 * 子命令：
 *   payload-extract <apk> <out.zip>
 *   payload-patch   <in.zip> <out.zip> <overlayDir>       # overlay 目录按 payload 相对路径覆盖
 *   forced-list-filter <in.txt> <out.txt> --payload <zip> --overlay <dir>  # 强制清单收敛到包里真有的条目
 *   apk-pack        <base.apk> <payload.zip> <out.apk> [--dex <classes.dex>] [--asset <本地文件>:<APK内条目>]
 *   apk-marks       <in.apk> <out.apk> [--kernel V] [--revision T]   # 写 dshroot 标记（原样搬运，不动对齐）
 *   check           <dir|zip> <manifest>                  # path|md5|keyword 行式校验
 *   inspect         <apk>
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { isSkipped } = require('./overlay-skip.js');
const crypto = require('crypto');
const { readZip, writeZip } = require('./ziptool.js');
const { slimDrop, slimEnabled } = require('./slim-payload.js');
const { EXECUTABLES: PAYLOAD_EXECUTABLES } = require('./payload-manifest-policy.js');

const ASSET = 'assets/payload.zip';
const KERNEL_PKG = 'dshroot/lib/node_modules/@deepseek-ai/dsh/package.json';
const MARK_KERNEL = 'assets/dshroot_kernel_version.txt';
const MARK_REVISION = 'assets/dshroot_revision.txt';

const md5 = (b) => crypto.createHash('md5').update(b).digest('hex');
const pad2 = (n) => String(n).padStart(2, '0');
/** 本地时间 yyyyMMddHHmmss（与旧 set-apk-markers.py 的 strftime 格式一致）。 */
const stamp = (d) => `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`
  + `${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
const die = (m) => { console.error('✗ ' + m); process.exit(1); };
const log = (m) => console.log(m);


/** zip 条目取原始数据（method 0=store，8=deflate） */
function data(e) {
  if (e.method === 0) return e.raw;
  return zlib.inflateRawSync(e.raw);
}

/** 按偏移读一段原始字节（流式搬运 zip 条目用，不 inflate）。 */
function readRawAt(fd, len, off) {
  const buf = Buffer.alloc(len);
  let n = 0;
  while (n < len) n += fs.readSync(fd, buf, n, len - n, off + n);
  return buf;
}

/** 按需读一个条目的**解压后**内容。只用于小文件；大条目用 copyRange。 */
function readEntryData(file, entry) {
  const fd = fs.openSync(file, 'r');
  let raw;
  try { raw = readRawAt(fd, entry.csize, entry.dataOffset); } finally { fs.closeSync(fd); }
  return entry.method === 0 ? raw : zlib.inflateRawSync(raw);
}

/** 分块算一个文件的 crc32 与大小（给 writeZip 的 rawFile 模式用，不整读进堆）。 */
function fileCrc32(file) {
  const fd = fs.openSync(file, 'r');
  const CH = 4 << 20;
  let crc = 0, size = 0;
  try {
    for (;;) {
      const buf = Buffer.allocUnsafe(CH);
      const n = fs.readSync(fd, buf, 0, CH, size);
      if (n === 0) break;
      crc = zlib.crc32(n === CH ? buf : buf.subarray(0, n), crc);
      size += n;
    }
  } finally { fs.closeSync(fd); }
  return { crc, size };
}

/** 把一个条目的原始字节分块复制到另一个文件（STORE 大条目用，不整读进堆）。 */
function copyRange(srcFile, entry, dstFile) {
  const fdIn = fs.openSync(srcFile, 'r'), fdOut = fs.openSync(dstFile, 'w');
  const CH = 4 << 20;
  try {
    let off = entry.dataOffset, left = entry.csize;
    while (left > 0) {
      const n = Math.min(CH, left);
      fs.writeSync(fdOut, readRawAt(fdIn, n, off));
      off += n; left -= n;
    }
  } finally { fs.closeSync(fdIn); fs.closeSync(fdOut); }
}

function walk(dir, rel, map) {
  for (const n of fs.readdirSync(dir)) {
    const f = path.join(dir, n);
    const r = rel ? rel + '/' + n : n;
    const st = fs.statSync(f);
    if (st.isDirectory()) walk(f, r, map);
    // 2026-10-18：`.bak-before-<事项>-<时间戳>` 这类备份过去能漏进 payload（只挡了 .bak 结尾）。
    // overlay 里每加一次备份就多一个垃圾文件进包，直接按前缀挡掉。
    // 2026-11-07：跳过集含 .md5/.sha256/.orig/.rej/.DS_Store/~，与 selfbuild.sh 的 ovl_find
    // **同源**（lib/overlay-skip.js）。以前各写一份，find 挡的 walk 不挡、walk 挡的 find 不挡，
    // 会出现「文件进了包，但 dshroot_forced.txt 里没有」的清单漂移。
    else if (!isSkipped(n)) map.set(r, fs.readFileSync(f));
  }
  return map;
}

const [cmd, ...args] = process.argv.slice(2);

if (cmd === 'payload-extract') {
  const [apk, out] = args;
  // 2026-10-19：改成按偏移分块复制。readZip(apk) 默认 load=true 会把整个 APK（156MB）
  // 的所有条目读进堆，再 writeFileSync 一份 payload（155MB）—— 手机上 free 只有
  // 200~450MB，这一步就能把 App 自己 OOM 掉。payload.zip 在 APK 里是 STORE，分块搬即可。
  const es = readZip(apk, { load: false });
  const p = es.find((e) => e.name === ASSET);
  if (!p) die('APK 里没有 ' + ASSET);
  if (p.method === 0) {
    const fdIn = fs.openSync(apk, 'r'), fdOut = fs.openSync(out, 'w');
    const CH = 4 << 20;
    try {
      let off = p.dataOffset, left = p.csize;
      while (left > 0) {
        const n = Math.min(CH, left);
        fs.writeSync(fdOut, readRawAt(fdIn, n, off));
        off += n; left -= n;
      }
    } finally { fs.closeSync(fdIn); fs.closeSync(fdOut); }
  } else {
    const fd = fs.openSync(apk, 'r');
    let raw;
    try { raw = readRawAt(fd, p.csize, p.dataOffset); } finally { fs.closeSync(fd); }
    fs.writeFileSync(out, zlib.inflateRawSync(raw));
  }
  log(`✓ 导出 ${ASSET} → ${out}（${fs.statSync(out).size} 字节，原 method=${p.method}）`);
}

else if (cmd === 'payload-patch') {
  const [zipIn, zipOut, overlay] = args;
  if (!overlay) die('用法: payload-patch <in.zip> <out.zip> <overlayDir>');
  const map = walk(overlay, '', new Map());
  const overlayTotal = map.size;
  log(`overlay 文件数: ${overlayTotal}`);
  // 2026-10-19：改成**流式**。原来 readZip(zipIn) 默认 load=true 会把 155MB 的 payload
  // 整份读进堆，writeZip 再攒一份输出 —— 手机上 free 只有 200~300MB 时直接 OOM 或被
  // LMK 杀（被杀的就是 com.deepseek.harness 自己，Shizuku 也跟着没）。
  // 现在只读中央目录，条目按需从源 zip 读**原始压缩字节**（不 inflate）原样搬运；
  // writeZip 见到 raw 就不重压缩、不重算 crc，所以输出与输入逐条等价。
  const es = readZip(zipIn, { load: false });
  // 内核换代（overlay 内核版本 ≠ 底包内核版本）：底包 dshroot 旧内核树里新树没有的条目
  // 必须丢弃，不能靠「overlay 只能覆盖不能删」把上一代的文件带进新包。
  const { kernelSwapNeeded, KERNEL_SWAP_PREFIX, retiredSeedPrefixes } = require('./kernel-swap.js');
  const swapInfo = kernelSwapNeeded(zipIn, overlay);
  const retired = retiredSeedPrefixes(zipIn, es, overlay, swapInfo.overlayVersion);
  if (retired.length) log(`  不再继承旧 profile 种子: ${retired.join(', ')}`);
  const swap = swapInfo.swap;
  let swapDropped = 0;
  log(`  ${swapInfo.reason}`);
  let rep = 0, add = 0, dropped = 0, sameSkip = 0;
  // 默认剥开发期文件；DSH_SLIM_PAYLOAD=0 可整体关掉（排查「某个包少了东西」时用）。
  const slim = slimEnabled();
  const added = [];       // overlay 里 payload 原本没有的路径：必须出声，不许静默追加
  const rewritten = [];   // 本轮真的被改写的条目：写进 .patched.txt，供事后核对「补丁到底跑没跑」
  const suspicious = [];  // 可疑追加（塞进已存在的包 / 开发备份名 / 整棵目录不存在）
  // 瘦身必须在**组装名册之前**就生效（2026-11-20 修）。
  // 以前 pending 直接拷整份 overlay，主循环又拿 `!pending.has(e.name)` 当前置条件，
  // 于是「overlay 里有、但属于开发期」的条目两头都进：既不剥掉，还作为覆盖内容写回 payload。
  // 实测一次出包就这样漏了 124 条（dshhome/profiles/web/node_modules 下的 .d.ts/.map 与 test 目录），
  // 压缩包里多背 1.27MB，设备端解包也要多解这些。
  // 在这里先按名称把 overlay 名册剥一遍 → 被判为开发期的名字既不进 payload，也不进 pending；
  // 下一步 forced 清单才能安心要求「pending 里的每一条都在包里」（见 selfbuild.sh 的 forced-list-filter）。
  let overlayDropped = 0;
  const overlayDroppedNames = [];
  if (slim) {
    for (const name of [...map.keys()]) {
      if (slimDrop(name)) { map.delete(name); overlayDropped++; overlayDroppedNames.push(name); }
    }
  }
  const pending = new Map(map);
  const fd = fs.openSync(zipIn, 'r');
  function* entries() {
    try {
      for (const e of es) {
        // 瘦身对**全部条目**一致生效，底包和 overlay 同一条路径同一套规则。
        // 这里**不能**再写成 `slim && !pending.has(e.name) && slimDrop(e.name)`：
        // overlay 覆盖进来的条目走的是同一条组装路径，用 pending.has 短路等于给 overlay 开后门——
        // 底包侧的开发期文件被剥掉，overlay 里同名的那份却原样写回（2026-11-20 实测残留 124 条）。
        // pending 已在上面按 slimDrop 收敛过，所以这里不会有「清单要求一个已被砍的文件」：
        // 被砍的条目既不在 payload 里，也不在名册里。
        if (retired.some(prefix => e.name.startsWith(prefix))) { dropped++; continue; }
        if (slim && slimDrop(e.name)) { dropped++; continue; }
        if (pending.has(e.name)) {
          const buf = pending.get(e.name);
          // 内容与底包逐字节相同 → 不算补丁，不写回，也不进 rewritten。
          // 为什么必须在这里判（2026-12-07）：overlay 里放的是整棵内核树（rc.1→rc.5 换代时
          // 一万六千多个文件），其中大多数与底包一字不差。原实现「overlay 有就覆盖」，
          // 于是 assets/dshroot_forced.txt 把整棵树都列成「开机必须强刷」—— 上一版 1069 条，
          // 这一版涨到 16499 条，设备首次开机要白刷一万两千多条（实测内容相同 12492 / 不同 1802）。
          // 判据落在这里而不是 forced-list-filter：本分支已经把两边的内容都读进内存了（e 与 buf），
          // 顺手比一次 sha256 几乎不花钱；放到后面单独扫一遍要多花近一分钟重读全树。
          let baseBuf = null;
          try {
            const rawBase = readRawAt(fd, e.csize, e.dataOffset);
            baseBuf = e.method === 0 ? rawBase : zlib.inflateRawSync(rawBase);
          } catch { baseBuf = null; }
          const same = baseBuf !== null && buf.length === baseBuf.length && md5(buf) === md5(baseBuf);
          pending.delete(e.name);
          if (same) { sameSkip++; yield { ...e, raw: readRawAt(fd, e.csize, e.dataOffset) }; continue; }
          log(`  替换 ${e.name}（${buf.length} 字节）→ ${md5(buf)}`);
          rep++; rewritten.push(e.name);
          yield { name: e.name, data: buf };
        } else if (swap && e.name.startsWith(KERNEL_SWAP_PREFIX)) {
          swapDropped++;
          continue;
        } else {
          yield { ...e, raw: readRawAt(fd, e.csize, e.dataOffset) };
        }
      }
      for (const [name, buf] of pending) {
        add++; added.push(name);
        log(`  新增 ${name}（${buf.length} 字节）`);
        // Zip 条目的 Unix 权限：overlay 在 /sdcard 上，chmod 被 FUSE 吃掉（chmod 755 读回仍是 660），
        // 所以执行位只能在这里写进 externalAttrs。设备侧仍以 manifest.executables 为准，这里只是让
        // 「payload 里这个条目是不是可执行」在 zip 元数据上也说真话。
        if (PAYLOAD_EXECUTABLES.includes(name)) {
          yield {
            name, data: buf, store: false,
            madeBy: (3 << 8) | 20,                 // Unix host，zip 工具才会按 unix mode 解读
            externalAttrs: (0o100755 << 16) >>> 0  // 普通文件 0755
          };
          continue;
        }
        yield { name, data: buf, store: false };
      }
    } finally { fs.closeSync(fd); }
  }
  writeZip(entries(), zipOut);
  log(`✓ 写出 ${zipOut}（替换 ${rep}，新增 ${add}，与底包相同跳过 ${sameSkip}，剥掉开发文件 ${dropped}（底包）+ ${overlayDropped}（overlay 名册），整棵内核换代丢弃旧树残留 ${swapDropped}，总条目 ${es.length + add - dropped - swapDropped}，${fs.statSync(zipOut).size} 字节）`);
  // 2026-11-07：补丁痕迹必须可核对，光看产物不行。
  // 背景：14 个真补丁早就烘进 295 出货包，于是「patch 阶段没跑」和「跑了但结果与底包相同」
  // 在产物上完全看不出区别；哪次漏跑，谁都不会发现。所以两样东西必须留下：
  //   ① 一行计数：overlay 多少文件 → 实际改写多少条 / 新增多少条；
  //   ② 一份 .patched.txt：被改写的条目名，事后能逐条核对。
  // 另外和 forced 清单对一遍：forced 清单（assets/dshroot_forced.txt）决定设备端开机强刷哪些文件，
  // 改写过的条目**必须**在里面，否则包内是新的、设备上还是旧的，症状是「改了没生效」。
  const patchedSide = zipOut + '.patched.txt';
  fs.writeFileSync(patchedSide, rewritten.length ? rewritten.join('\n') + '\n' : '');
  // forced 清单收敛到「本轮真的改过的条目」（2026-12-07）。
  // forced 清单在 payload-patch 之前由 find 扫 overlay 生成 —— 那时还不知道哪些文件与底包
  // 一字不差。overlay 里放了整棵内核树时，清单会把一万两千多个没变的文件也列成
  // 「开机必须强刷」，设备首次开机白白多刷一遍。这里已经知道真改动集合（rewritten + added），
  // 用它覆盖清单：留下的每一条都保证内容确实变了。
  const forcedPath = process.env.DSH_FORCED_LIST;
  if (forcedPath && fs.existsSync(forcedPath)) {
    const before = fs.readFileSync(forcedPath, 'utf8').split('\n').map((x) => x.trim()).filter(Boolean);
    // 清单里的名字带 `dshroot/` 前缀（assets/dshroot_forced.txt 是设备端解包后的路径），
    // 而 rewritten/added 记的是相对 payload 根的路径。两边必须先归一再比：直接拿
    // 「dshroot/runtime/bin/node」去比「runtime/bin/node」永远不相等，收敛会把整份清单
    // 砍到只剩恰好同名的那几条，紧接着的反向对账又把被砍掉的真改动判成「不在清单里」
    // 而让整个 patch 阶段失败 —— 出包卡在「改了等于没改」这一句上，根因却在上一段。
    const relPath = (n) => String(n).replace(/^dshroot\//, '');
    const touched = new Set([...rewritten, ...added].map(relPath));
    const after = before.filter((n) => touched.has(relPath(n)));
    fs.writeFileSync(forcedPath, after.length ? after.join('\n') + '\n' : '');
    if (before.length !== after.length) {
      log(`  forced 清单按真改动收敛：${before.length} → ${after.length} 条（去掉与底包内容相同的白刷条目）`);
    }
  }
  // overlay 侧被瘦身剥掉的名字单独留一份：这是 2026-11-20 那次漏口的证据面，
  // 想复核「这条到底是漏了还是有意剥的」不用重跑构建。
  if (overlayDropped) fs.writeFileSync(zipOut + '.slim-overlay-dropped.txt', overlayDroppedNames.join('\n') + '\n');
  const norm = (n) => n.replace(/^dshroot\//, '');
  // forced 清单只管**内核树**。`assets/dshroot_forced.txt` 是设备端「开机强制覆盖哪些文件」的白名单，
  // 而真正发出去的两份（1.48/295 共 119 条、1.48.1/297 共 123 条）里一条 dshhome 都没有 ——
  // dshhome/（DSH_HOME 种子：技能、profiles、员工名册）和 pet/（电子宠物）属**用户空间**，
  // 设备侧另有 DSHHOME_CONFIG_PATHS（官方配置，随包覆盖）与 DSHHOME_USER_PATHS（用户数据，永不覆盖）
  // 两张白名单在管；把它们塞进 forced 会连用户数据一起盖掉。
  // 所以这里只对内核树要求「入清单」，用户空间按前缀豁免 —— 且是**列名**，不是「非内核即豁免」：
  // 将来 payload 里出现新的顶层段，默认仍然要求入清单（会红），要豁免就显式加一行。
  const NON_FORCED_SCOPE = ['dshhome/', 'pet/'];
  let forcedNote = '（未提供 forced 清单，跳过对账）';
  const forcedList = process.env.DSH_FORCED_LIST;
  if (forcedList && fs.existsSync(forcedList)) {
    const forcedLines = fs.readFileSync(forcedList, 'utf8').split('\n').map((x) => x.trim()).filter(Boolean);
    const forced = new Set(forcedLines.map(norm));
    const touched = [...rewritten, ...added];            // 新增条目同样要进 forced 清单，否则设备端不会强刷
    const inKernelScope = (n) => !NON_FORCED_SCOPE.some((p) => n.startsWith(p));
    const notForced = touched.map(norm).filter((n) => inKernelScope(n) && !forced.has(n));
    const userSpace = touched.map(norm).filter((n) => !inKernelScope(n));
    forcedNote = notForced.length
      ? `⚠ forced 清单 ${forced.size} 条，但本轮动过的 ${notForced.length} 条内核文件不在其中（设备端开机不会强刷，改了等于没改）：${notForced.slice(0, 5).join(', ')}`
      : `✓ 本轮动过的内核文件（改写 ${rewritten.length} + 新增 ${added.length} 共 ${touched.length} 条里的 ${touched.length - userSpace.length} 条）全在 forced 清单里（清单共 ${forced.size} 条）；另有 ${userSpace.length} 条用户空间种子（${NON_FORCED_SCOPE.join(' ')}）按设备侧白名单处理，不进 forced`;
    if (notForced.length) process.exitCode = 1;
    // 反方向对账（2026-11-20 加）：清单里**每一条都必须真的在写出的 payload 里**。
    // 这一半以前没人查，而这个漏洞的另一半正好长在这里：瘦身只砍了底包侧，overlay 侧的开发期
    // 条目留着进包；一旦有人把它也从 payload 里剥掉，名字却还留在清单里，设备端开机强刷这条
    // 路径就落空（静默跳过），症状与「补丁没生效」完全一样，事后无从分辨。
    // 判据是**回读产物**而不是内存里的集合——写包的 bug 也能一起抓。
    const packed = new Set(readZip(zipOut, { load: false }).map((e) => norm(e.name)));
    const missingFromPkg = forcedLines.filter((n) => !packed.has(norm(n)));
    const slimInForced = forcedLines.filter((n) => slim && slimDrop(norm(n)));
    if (slimInForced.length) {
      log(`  ✗ forced 清单里有 ${slimInForced.length} 条被瘦身剥掉的开发期条目（设备端会强刷一条空路径）：${slimInForced.slice(0, 5).join(', ')}`);
      process.exitCode = 1;
    }
    if (missingFromPkg.length) {
      log(`  ✗ forced 清单 ${forcedLines.length} 条里有 ${missingFromPkg.length} 条不在 payload 里（设备端强刷会落空）：${missingFromPkg.slice(0, 5).join(', ')}`);
      process.exitCode = 1;
    } else if (!slimInForced.length) {
      log(`  ✓ forced 清单 ${forcedLines.length} 条全部在 payload 里（回读产物逐条核对，无瘦身误伤）`);
    }
  }
  log(`✓ patch 痕迹：overlay ${overlayTotal} 个文件（名册侧剥掉 ${overlayDropped} 条开发期文件）→ 改写 ${rep} 条 / 新增 ${add} 条（清单 ${patchedSide}）`);
  log(`  ${forcedNote}`);
  // 2026-11-07 修死代码：原来这里是
  //     if (missing.length) die('overlay 路径在 payload 中不存在: ...')
  // 但 `missing` 声明后从来没人 push，而这一行还在 entries() 生成器**之前**求值 ——
  // 等于"overlay 多出来的路径静默追加进 payload"完全没人管。.bak / 打错路径能混进包，
  // 走的就是这条通道（payload-patch 只按路径整文件覆盖，不做世代校验）。
  //
  // 追加本身是合法能力（新插件、新技能、locale 靠它），所以分三档：
  //   默认     ：整棵目录在 payload 里都不存在的路径 → 直接 die（打错路径的典型形态）；
  //              塞进已存在的包、开发备份名 → 只警告（版本升级会合法地多出文件）；
  //   STRICT=1 ：任何追加都 die（发行构建用，宁可停也别猜）；
  //   STRICT=0 ：连默认那一档也降级成警告（开发调试用）。
  // 为什么默认要挡「整棵目录不存在」：296 那次的 .bak 之所以能进包，就是因为追加路径
  // 没人管；而 `dshroot/nonexistent-dir/x.js` 这种形状没有任何合法版本升级会长出来。
  if (added.length) {
    const side = zipOut + '.added.txt';
    fs.writeFileSync(side, added.join('\n') + '\n');
    log(`⚠ overlay 里有 ${added.length} 条路径 payload 本来没有，已作为新文件追加（清单：${side}）`);
    const allNames = new Set(es.map((e) => e.name));
    // payload 里已存在的目录集合：用来判断「这棵目录树本来在不在」
    const knownDirs = new Set();
    for (const n of allNames) {
      let d = n;
      while (true) {
        const k = d.lastIndexOf('/');
        if (k < 0) break;
        d = d.slice(0, k);
        knownDirs.add(d);
      }
    }
    // 这些容器下长出全新子树是正常的（新包/新技能/新 profile 文件）
    const NEW_SUBTREE_OK = [/\/node_modules\//, /^dshhome\/skills\//, /^dshhome\/profiles\//, /^dshhome\/tools\//];
    const mode = process.env.DSH_PATCH_STRICT; // '1' 全严格 / '0' 全警告 / 其它=默认
    const fatal = [];
    for (const n of added) {
      const tag = [];
      if (/(^|\/)(\.[^/]*\.)?[^/]*\.(bak|orig|old|rej|swp|tmp)(-|$)/.test(n) || /~$/.test(n)) tag.push('开发备份名');
      let wholeNewTree = false;
      const parent = n.slice(0, n.lastIndexOf('/'));
      if (parent && !knownDirs.has(parent) && !NEW_SUBTREE_OK.some((rx) => rx.test(n))) {
        tag.push('整棵目录在 payload 里不存在');
        wholeNewTree = true;
      }
      // 找最近的、payload 里已有 package.json 的祖先目录 = 已存在的包 → 往老包里塞新文件多半是路径打错。
      // 走到 node_modules 边界就停：那是"新包安放在该在的位置"，不是打错路径；版本升级也会合法多出文件。
      let d = parent;
      for (let i = 0; i < 6 && d && d.includes('/'); i++) {
        if (d.slice(d.lastIndexOf('/') + 1) === 'node_modules') break;
        if (allNames.has(d + '/package.json')) { tag.push(`塞进已存在的包 ${d.slice(d.lastIndexOf('/') + 1)}`); break; }
        d = d.slice(0, d.lastIndexOf('/'));
      }
      if (tag.length) {
        log(`    ⚠ ${n}  ← ${tag.join(' / ')}`);
        suspicious.push(`    ${n}  ← ${tag.join(' / ')}`);
      }
      if (mode === '1' || (wholeNewTree && mode !== '0')) fatal.push(`${n}（${tag.join(' / ')}）`);
    }
    if (suspicious.length) {
      log(`⚠ 其中 ${suspicious.length} 条可疑（塞进已存在的包 / 开发备份名，默认只警告）`);
    }
    if (fatal.length) {
      fs.rmSync(zipOut, { force: true });
      die(`overlay 追加了 ${fatal.length} 条不该存在的路径，已删除输出、不打下去了：\n    ${fatal.join('\n    ')}\n` +
          `  判据：整棵目录在 payload 里不存在（多半是打错路径），或 DSH_PATCH_STRICT=1。\n` +
          `  真要新增这棵目录：确认路径无误后加 DSH_PATCH_STRICT=0 重跑，并在构建日志里留一句为什么。`);
    }
  }
}

else if (cmd === 'apk-pack') {
  const [base, payload, out] = args;
  const di = args.indexOf('--dex');
  const dexPath = di >= 0 ? args[di + 1] : null;
  // --asset <本地文件>:<APK 内条目名>（可重复）—— 替换 payload.zip / classes.dex 之外的 asset。
  // 为什么需要：pack 原本只换这两样，于是「虚拟屏核心 assets/vscreen_shizuku.jar」这类
  // 独立 asset，光改 Java 源码再 pack 也进不去包（2026-10-03 踩到，v143 差点白装）。
  const assetSpecs = [];
  const assetNames = new Set();
  const ai = args.indexOf('--asset-receipt');
  const assetReceipt = ai >= 0 ? args[ai + 1] : null;
  if (ai >= 0 && !assetReceipt) die('--asset-receipt 需要输出路径');
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--asset') {
      const v = args[i + 1] || '';
      const k = v.lastIndexOf(':');
      if (k <= 0) die('--asset 用法: <本地文件>:<APK 内条目名>');
      const src = v.slice(0, k), name = v.slice(k + 1);
      if (!name.startsWith('assets/') || name.split('/').includes('..') || name === ASSET) die('非法 --asset 条目: ' + name);
      if (assetNames.has(name)) die('--asset 条目重复: ' + name);
      assetNames.add(name);
      assetSpecs.push([src, name]);
    }
  }
  // 2026-10-19：payload 不再 readFileSync（155MB 进堆），改成 rawFile + 分块 crc。
  const pInfo = (!payload || payload === '-') ? null : fileCrc32(payload);
  const dbuf = dexPath ? fs.readFileSync(dexPath) : null;
  if (!pInfo && !dbuf && !assetSpecs.length) die('payload / --dex / --asset 至少要换一样');
  let hitP = 0, hitD = 0;
  const hitA = new Set();
  // 2026-10-19：骨架也改流式。readZip(base) 默认 load=true 会把整个 APK（156MB）
  // 连同 155MB 的新 payload 一起塞进堆 —— 手机上 free 250MB 左右必 OOM。
  const es = readZip(base, { load: false });
  let total = 0;
  function* entries() {
    const bfd = fs.openSync(base, 'r');
    try {
      for (const e of es) {
        const as = assetSpecs.find(([, name]) => name === e.name);
        if (as) {
          const buf = fs.readFileSync(as[0]);
          hitA.add(e.name);
          log(`  替换 ${e.name}: ${e.csize} → ${buf.length} 字节（来自 ${as[0]}）`);
          total++; yield { name: e.name, data: buf };
          continue;
        }
        if (e.name === ASSET && pInfo) {
          hitP++;
          log(`  替换 ${ASSET}: ${e.csize} → ${pInfo.size} 字节（STORE，分块写）`);
          total++; yield { name: e.name, rawFile: payload, crc: pInfo.crc, usize: pInfo.size };
          continue;
        }
        if (e.name === 'classes.dex' && dbuf) {
          hitD++;
          log(`  替换 classes.dex: ${e.csize} → ${dbuf.length} 字节（DEFLATE，原 usize=${e.usize}）`);
          total++; yield { name: e.name, data: dbuf };
          continue;
        }
        total++; yield { ...e, raw: readRawAt(bfd, e.csize, e.dataOffset) };
      }
      // 2026-10-17：允许新增骨架里没有的 asset（原实现直接 die）。
      // 用于随包发「overlay 强制覆盖清单」assets/dshroot_forced.txt —— 没有它，
      // 同内核升级时 fast 同步不会重写被 overlay 改过的内核文件（LAN 补丁就是这么漏的）。
      for (const [src, name] of assetSpecs) {
        if (hitA.has(name)) continue;
        const buf = fs.readFileSync(src);
        log(`  新增 ${name}: ${buf.length} 字节（来自 ${src}）`);
        total++; yield { name, data: buf };
      }
    } finally { fs.closeSync(bfd); }
  }
  writeZip(entries(), out);
  if (pInfo && !hitP) die('骨架里没有 ' + ASSET);
  if (dbuf && !hitD) die('骨架里没有 classes.dex');
  if (assetReceipt) {
    const assets = assetSpecs.map(([src, name]) => {
      const buf = fs.readFileSync(src);
      return { name, source: path.resolve(src), size: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') };
    });
    const tmp = assetReceipt + '.tmp-' + process.pid;
    fs.writeFileSync(tmp, JSON.stringify({ schema: 1, kind: 'packed-assets', assets }, null, 2) + '\n', { flag: 'wx' });
    fs.renameSync(tmp, assetReceipt);
  }
  log(`✓ 写出未签名 APK ${out}（${fs.statSync(out).size} 字节，条目 ${total}）`);
}

else if (cmd === 'apk-marks') {
  // 写 App 侧的两个 dshroot 标记（内核版本 + revision），走 ziptool 的「原样搬运」写包。
  //
  // 为什么不再用 Python zipfile 整体重写（旧 set-apk-markers.py，2026-10-10 查实长期静默失败）：
  //   ① 骨架 APK 的 resources.arsc 的 CRC 与中央目录不符（线上包也如此，Android 安装不校验），
  //      而 Python zipfile 读条目时**强校验 CRC** → BadZipFile → 标记一个都没写、退出 1；
  //   ② 整体重写会解压/重压全部条目，**丢掉 zipalign 对齐**。
  // 本实现只替换这两个条目的字节，其余条目 raw 原样搬运；写完**回读**再报成功。
  const [apk, out] = args;
  const ki = args.indexOf('--kernel');
  const ri = args.indexOf('--revision');
  let kernel = ki >= 0 ? args[ki + 1] : null;
  // revision 的期望值是 **payload 里那份 dshroot/REVISION**，不是「写标记这一刻的时钟」。
  // 为什么（2026-11-11 查实）：patch 阶段先把本次构建号写进 build-overlay/dshroot/REVISION
  // 再套进 payload；mark 阶段若各自取一次 new Date()，两个戳会差几秒到几分钟（实测差 16s）。
  // App 侧 dshrootRevisionChanged() 比的是「APK 里 dshroot_revision.txt」与「设备上 dshroot/REVISION」——
  // 两者本该相等，各戳一次的时刻永远不等 ⇒ 每次冷启动都判「revision 变了」而多跑一轮同步。
  // 留空 → 从 payload 读；读不到直接报错，不退回墙上时钟（那正是这个 bug 的成因）。
  let revision = ri >= 0 ? args[ri + 1] : null;
  // 2026-10-19：流式。原来 readZip 整读 APK，再 writeFileSync(data(p)) 复制一份 155MB payload。
  const es = readZip(apk, { load: false });
  if (!kernel || !revision) {
    const pe = es.find((e) => e.name === ASSET);
    if (!pe) die('APK 里没有 ' + ASSET + '，无法读出内核版本与 revision（可用 --kernel/--revision 指定）');
    if (pe.method !== 0) die('内层 payload 不是 STORE，暂不支持（method=' + pe.method + '）');
    // ziptool 只吃路径 → 内层 payload 分块落一次临时文件（用完即删），不整读进堆
    const tmp = path.join(process.env.DSH_WORK || path.dirname(out), '.marks-inner-payload.zip');
    copyRange(apk, pe, tmp);
    const inner = readZip(tmp, { load: false });
    let fail = null;
    try {
      if (!kernel) {
        const pkg = inner.find((e) => e.name === KERNEL_PKG);
        if (!pkg) fail = 'payload 里没有 ' + KERNEL_PKG;
        else kernel = JSON.parse(readEntryData(tmp, pkg).toString('utf8')).version;
      }
      if (!fail && !revision) {
        const rev = inner.find((e) => e.name === 'dshroot/REVISION');
        const v = rev ? readEntryData(tmp, rev).toString('utf8').trim() : '';
        if (!v) fail = 'payload 里没有 dshroot/REVISION —— 先跑 patch（构建号由它写），或用 --revision 指定';
        else revision = v;
      }
    } finally { fs.unlinkSync(tmp); }
    if (fail) die(fail);
  }
  if (!kernel) die('读不出内核版本，请用 --kernel 指定');
  if (!/^[0-9]{14}$/.test(String(revision))) die('revision 形态不对（期望 14 位 yyyyMMddHHmmss）：' + revision);
  let written = 0;
  function* marked() {
    const afd = fs.openSync(apk, 'r');
    try {
      for (const e of es) {
        if (e.name === MARK_KERNEL) { written++; yield { name: e.name, data: Buffer.from(kernel + '\n') }; continue; }
        if (e.name === MARK_REVISION) { written++; yield { name: e.name, data: Buffer.from(revision + '\n') }; continue; }
        yield { ...e, raw: readRawAt(afd, e.csize, e.dataOffset) };
      }
    } finally { fs.closeSync(afd); }
  }
  writeZip(marked(), out);
  if (written !== 2) die(`期望替换 2 项标记，实际 ${written} —— 包结构可能不对`);
  // 回读校验（按字节，别信"脚本没报错"）
  const back = readZip(out, { load: false });
  const gk = readEntryData(out, back.find((e) => e.name === MARK_KERNEL)).toString('utf8').trim();
  const gr = readEntryData(out, back.find((e) => e.name === MARK_REVISION)).toString('utf8').trim();
  if (gk !== kernel || gr !== revision) die(`回读不一致：kernel=${gk} revision=${gr}`);
  log(`✓ 标记已写入并回读验证：kernel=${gk}  revision=${gr}`);
}

else if (cmd === 'forced-list-filter') {
  // 把「overlay 强制清单」收敛到「这一版 payload 里真会有的条目」。
  //
  // 为什么必须在 payload-patch **之前**做（2026-11-20）：
  //   · 瘦身会从 payload 里剥掉开发期文件（规则在 lib/slim-payload.js）。清单若还列着它们，
  //     设备端开机强刷就是刷一条空路径，静默跳过 —— 症状和「补丁没生效」一模一样，事后分不出。
  //   · 清单有两个来源：build-overlay/dshroot（本次输入）与 ../v118/dsh-patches/overlay（历史补丁）。
  //     后者带着旧内核的 hashed chunk 名（runner-launch-*.js），底包换代后那些文件已经不存在；
  //     而 payload 的内容只可能来自「底包 + overlay」，所以这种名字永远进不了包。
  // 判据只有两条，都能当场推导，不另写名单：
  //   ① 名字被 slimDrop 命中 → patch 阶段会剥掉，砍；
  //   ② 底包里没有、overlay 里也没有 → patch 阶段不可能产出它，砍。
  const [inList, outList] = args;
  const pi = args.indexOf('--payload');
  const oi = args.indexOf('--overlay');
  const baseZip = pi >= 0 ? args[pi + 1] : null;
  const overlayDir = oi >= 0 ? args[oi + 1] : null;
  if (!inList || !outList || !baseZip || !overlayDir) {
    die('用法: forced-list-filter <in.txt> <out.txt> --payload <底包 payload.zip> --overlay <overlayDir>');
  }
  const inBase = new Set(readZip(baseZip, { load: false }).map((e) => e.name));
  const lines = fs.readFileSync(inList, 'utf8').split('\n').map((x) => x.trim()).filter(Boolean);
  const slim = slimEnabled();
  const kept = [], cutSlim = [], cutDead = [];
  for (const n of lines) {
    if (slim && slimDrop(n)) { cutSlim.push(n); continue; }
    if (!inBase.has(n) && !fs.existsSync(path.join(overlayDir, n))) { cutDead.push(n); continue; }
    kept.push(n);
  }
  fs.writeFileSync(outList, kept.length ? kept.join('\n') + '\n' : '');
  log(`✓ forced 清单收敛：${lines.length} → ${kept.length} 条（瘦身命中 ${cutSlim.length}，底包与 overlay 都没有 ${cutDead.length}）`);
  if (cutSlim.length) log(`  · 瘦身命中（会从 payload 剥掉，不能要求它存在）：${cutSlim.slice(0, 5).join(', ')}${cutSlim.length > 5 ? ' …' : ''}`);
  if (cutDead.length) log(`  · 历史残留（底包换代后已不存在）：${cutDead.slice(0, 5).join(', ')}${cutDead.length > 5 ? ' …' : ''}`);
}

else if (cmd === 'dex-extract') {
  const [apk, out] = args;
  const e = readZip(apk, { load: false }).find((x) => x.name === 'classes.dex');
  if (!e) die('APK 里没有 classes.dex');
  const buf = readEntryData(apk, e);
  fs.writeFileSync(out, buf);
  log(`✓ 导出 classes.dex → ${out}（${buf.length} 字节）`);
}

else if (cmd === 'check') {
  const [target, manifestPath] = args;
  if (!target || !manifestPath) die('用法: check <dir|zip> <manifest> [--dist] [--overlay <dir>]');
  const isZip = /\.zip$/i.test(target);
  // 清单第 2 列的 md5 是从某一棵树刷下来的**记录**，不是活的判据：拿活文件跟记录比，
  // 出包源一动就必红，红得没有意义。所以它只报漂移，判死交给「在不在 / 关键字 /
  // 与出包源是否一致」——后者是两份活的东西直接对，能常绿也真能拦住。
  const ovIdx = args.indexOf('--overlay');
  const overlayDir = ovIdx >= 0 ? args[ovIdx + 1] : null;
  if (ovIdx >= 0 && !overlayDir) die('--overlay 后面要跟一个目录');
  if (overlayDir && !fs.existsSync(overlayDir)) die('出包源目录不存在: ' + overlayDir);
  let map = null;
  if (!isZip) {
    if (!fs.statSync(target).isDirectory()) die('目标既不是目录也不是 .zip: ' + target);
  } else {
    map = new Map();
    // 2026-10-19：流式。原来 readZip(target) 会把 155MB 的 payload-check.zip 整份读进堆。
    for (const e of readZip(target, { load: false })) map.set(e.name, () => readEntryData(target, e));
  }
  const lines = fs.readFileSync(manifestPath, 'utf8').split('\n');
  let pass = 0, fail = 0, skip = 0;
  const fails = [], drifts = [], skips = [];
  // policy=local 的行在 --dist 模式下不校验（发行包主动剔除了它们）。跳过本身没问题，
  // 但「跳过了几条、跳过了谁」必须进结果行：否则把一条 all 改成 local 就等于从分母里
  // 悄悄删掉一条判据 —— 包里少个文件也没人喊，分母自己缩水，和「数了不算」同源。
  // 跳过集合还得与闸外点名册双向相等：名册没登记的跳过 = 那条补丁可以凭空消失；
  // 名册登记了这次却没跳过 = 名册上躺着一具尸体。名册读不了或结构烂 → 判不了，退 2，
  // 不给结论（红绿都可能是假的）。
  const distMode = args.includes('--dist');
  let ledgerFile = '';
  let ledgerPaths = null;
  if (distMode) {
    ledgerFile = path.resolve(process.env.DSH_MANIFEST_DIST_ABSENT_BASELINE_PATH
      || path.join(__dirname, '..', 'scripts', 'manifest-dist-absent-baseline.json'));
    let ledger;
    try { ledger = JSON.parse(fs.readFileSync(ledgerFile, 'utf8')); }
    catch (e) {
      console.error(`✗ 读不了缺席名册 ${ledgerFile}（${e.code || e.message}）→ 判不了「哪些允许不在」（返回 2，不是包不合规）`);
      process.exit(2);
    }
    const bad = [];
    if (!ledger || typeof ledger !== 'object') bad.push('顶层不是对象');
    else {
      if (!Array.isArray(ledger.entries)) bad.push('缺 entries 数组');
      if (typeof ledger._count !== 'number' || !Number.isInteger(ledger._count)) bad.push('缺整数 _count');
    }
    ledgerPaths = [];
    for (const it of Array.isArray(ledger && ledger.entries) ? ledger.entries : []) {
      if (!it || typeof it.path !== 'string' || !it.path) { bad.push('有条目缺 path'); continue; }
      if (typeof it.why !== 'string' || !it.why.trim()) bad.push(`${it.path}: 缺 why（登记不等于豁免，得写清凭什么不在）`);
      if (ledgerPaths.includes(it.path)) bad.push(`${it.path}: 重复登记`);
      ledgerPaths.push(it.path);
    }
    if (ledger && typeof ledger._count === 'number' && ledger._count !== ledgerPaths.length) {
      bad.push(`_count 写 ${ledger._count}，实际 ${ledgerPaths.length} 条 —— 两个数字必须同时改，改数字才有痕迹`);
    }
    if (bad.length) {
      console.error(`✗ 缺席名册自身不合法（${bad.length} 处）→ 判不了（返回 2，不是包不合规）：\n    ${bad.join('\n    ')}`);
      process.exit(2);
    }
  }
  const ledgerSet = new Set(ledgerPaths || []);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const [rel, wantMd5, keyword, policy = 'all', why = '', kwmin] = line.split('|').map((s) => (s || '').trim());
    if (!['all', 'local'].includes(policy)) die('未知清单策略: ' + policy);
    if (!keyword) die(`清单条目缺关键字列（路径后面第二根竖线是空的）: ${rel}`);
    if (distMode && policy === 'local') { skip++; skips.push({ rel, why }); continue; }
    let buf = null;
    if (isZip) {
      const hit = map.get(rel) || map.get(rel.replace(/^dshroot\//, 'dshroot/'));
      if (hit) buf = hit();
    } else {
      const f = path.join(target, rel);
      if (fs.existsSync(f)) buf = fs.readFileSync(f);
    }
    if (!buf) { fail++; fails.push(`${rel}\n    ✗ 文件不存在`); continue; }
    const got = md5(buf);
    const okMd5 = wantMd5 === '-' || !wantMd5 || got === wantMd5;
    // 关键字门槛：老清单只有「命中 ≥1」，新清单第 6 列写死最低次数。
    // 只查 >0 挡不住「补丁被削掉一半但这个词还在」的退化。
    const kwMin = keyword === '-' ? 0 : (kwmin === undefined || kwmin === '' ? 1 : parseInt(kwmin, 10));
    if (Number.isNaN(kwMin)) die(`清单条目第 6 列（最低命中次数）不是数字: ${rel}`);
    let okKw = true, kwCount = 0;
    if (keyword && keyword !== '-') {
      kwCount = (buf.toString('utf8').split(keyword).length - 1);
      okKw = kwCount >= kwMin;
    }
    if (okMd5 && okKw) { pass++; }
    else if (okKw) {
      // 关键字判据过了 = 补丁语义还在。md5 变了只是说明这棵树不是清单刷下来的那棵。
      // 装了旧包、出包源又往前走了一步，就是这个状态，不该报成「补丁丢了」。
      // 但要能出声：真被换成别的内容时，下面的「与出包源不一致」会把假绿补回来。
      pass++;
      drifts.push(`${rel}\n    · md5 ${got.slice(0, 12)} 与清单记录不同（关键字「${keyword}」命中 ${kwCount} 次，语义还在）`);
    }
    else {
      fail++;
      const p = [];
      if (!okMd5) p.push(`md5 ${got} ≠ 期望 ${wantMd5}`);
      if (!okKw) p.push(`关键字「${keyword}」命中 ${kwCount} 次，要求 ≥${kwMin} 次`);
      if (!okKw && why) p.push(`这个词代表: ${why}`);
      fails.push(`${rel}\n    ✗ ${p.join('；')}`);
    }
  }

  // 与出包源逐条对内容。这是**两份活的东西**直接比，不是跟记录比。
  // 差多少算问题，取决于被查的是谁：
  //   · zip（--apk 装机前预检）：包是刚从 overlay 打出来的，就该跟源一致；不同 = 打过之后
  //     源又动了，或者包拿错了 —— 这类要报出来。
  //   · 目录（装机副本）：装机是覆盖安装，出包源永远更新，落后是**正常状态**，只报不拦。
  // 判死靠上面那条（关键字），这里只负责把「差在哪」说清楚。
  const lagged = [];
  if (overlayDir) {
    const ovCache = new Map();
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const rel = line.split('|')[0].trim();
      if (!rel) continue;
      const ovf = path.join(overlayDir, rel);
      let ov = ovCache.get(rel);
      if (ov === undefined) {
        ov = fs.existsSync(ovf) ? fs.readFileSync(ovf) : null;
        ovCache.set(rel, ov);
      }
      if (!ov) continue;
      let cur = null;
      if (isZip) {
        const hit = map.get(rel);
        if (hit) cur = hit();
      } else {
        const f = path.join(target, rel);
        if (fs.existsSync(f)) cur = fs.readFileSync(f);
      }
      if (cur && Buffer.compare(cur, ov) !== 0) lagged.push(rel);
    }
  }

  // 跳过对账：跳过集合 ↔ 缺席名册，双向都得相等。
  // 只比「数量」没用：把一条 all 改成 local、再删掉载荷里那份文件，数量变 63，
  // 结论照样绿。所以这里比集合、点名到条。
  let ledgerBad = 0;
  if (distMode) {
    const inPayload = (rel) => (isZip ? map.has(rel) : fs.existsSync(path.join(target, rel)));
    const skipped = skips.map((s) => s.rel);
    const skippedSet = new Set(skipped);
    const unregistered = skipped.filter((p) => !ledgerSet.has(p));
    const corpses = (ledgerPaths || []).filter((p) => !skippedSet.has(p));
    if (skips.length) {
      log(`  ↷ --dist 跳过 ${skips.length} 条（policy=local：发行包主动剔除，本模式不校验内容）`);
      for (const s of skips) {
        log(`    · ${s.rel}`);
        if (s.why) log(`      ${s.why}`);
      }
      const stillThere = skipped.filter(inPayload);
      if (stillThere.length) {
        log(`    （其中 ${stillThere.length} 条在载荷里仍然存在：--dist 只是不校验它，不代表剔干净了；剔没剔干净由 verify-apk-payload.js 判）`);
      }
    } else {
      log('  ↷ --dist 跳过 0 条（清单里没有 policy=local 的行）');
    }
    if (unregistered.length || corpses.length) {
      ledgerBad = unregistered.length + corpses.length;
      log(`  ✗ 跳过集合与缺席名册对不上（${ledgerBad} 处）—— 名册: ${ledgerFile}`);
      for (const p of unregistered) {
        log(`    · 跳过了一条名册里没有的：${p}`);
        log('      （清单把它标成 policy=local 就跳出了分母，名册又没登记 → 这条补丁可以从包里凭空消失）');
      }
      for (const p of corpses) {
        log(`    · 名册登记了但这次没跳过：${p}`);
        log('      （名册上躺着一具尸体：清单里这行不再是 local，或者那行被删了）');
      }
    }
  }

  log(`检查 ${isZip ? 'zip' : '目录'}: ${target}`);
  for (const f of fails) log('  ' + f);
  for (const d of drifts) log('  ' + d);
  if (overlayDir) {
    if (!lagged.length) log('  与出包源比：逐条一致');
    else if (isZip) log(`  与出包源比：${lagged.length} 份不同 —— 这个包不是当前 overlay 打的，别拿它去装机`);
    else log(`  与出包源比：${lagged.length} 份不同（装机副本落后，等下次装机对齐）`);
    for (const l of lagged.slice(0, 8)) log(`    · ${l}`);
    if (lagged.length > 8) log(`    · …其余 ${lagged.length - 8} 份`);
  } else {
    log('  ⚠ 没给 --overlay：只按清单关键字判，无法发现「文件被换成同一代别的内容」');
  }
  log(`结果: ✅ ${pass} 通过  ❌ ${fail} 失败  ↷ ${skip} 跳过${distMode ? '（policy=local，--dist 模式）' : ''}  (共 ${pass + fail})`
    + (ledgerBad ? `  ⚠ 跳过名册对账失败 ${ledgerBad} 处 → 判 1` : ''));
  // 收尾用 exitCode 自然退出，不调 process.exit()：强制退出会在 stdio 还没刷完时拆环境，
  // 偶发卡死在退出阶段（输出已经打完、进程不退），这条路径正是装机前预检走的，不能有这个赌。
  process.exitCode = fail || ledgerBad ? 1 : 0;
}

else if (cmd === 'inspect') {
  const [apk] = args;
  const es = readZip(apk);
  log(`条目 ${es.length}：`);
  for (const e of es) {
    if (/dex|payload|arsc|Manifest/.test(e.name))
      log(`  ${e.name.padEnd(28)} method=${e.method} csize=${e.csize} usize=${e.usize}`);
  }
}

else {
  log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 17).map((l) => l.replace(/^ \* ?/, '')).join('\n'));
  process.exit(cmd ? 2 : 0);
}

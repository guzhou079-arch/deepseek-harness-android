#!/usr/bin/env node
/**
 * check-bg-injection.js —— 门禁：背景图层必须**不在**包里
 * ============================================================================
 * 这条判据以前是反的。它盯的东西值得记一笔，因为同一类事故在这里发生过两次：
 *
 *   ① 加载器与样式表分居两处。`dsh-bg.css`（壁纸 + 遮罩）自身不会被浏览器加载，
 *      全靠 open-in-app/lib/client.js 顶部的一段注入去插 `<link>`；而那个文件**同时**
 *      也在 build-overlay 里。overlay 那份若来自另一份来源、不含注入，出包时就把带
 *      注入的版本覆盖掉 —— 装上去壁纸不显示，且**看不出是覆盖造成的**（CSS 还在，
 *      只是没人引用）。曾经这么发过一版，用户那边「壁纸消失了」。
 *   ② 后来反过来：壁纸（1.4MB 照片）不再随包发，但注入和 CSS 还留着 → 冷启动去请求
 *      一个不存在的 `/dsh-bg-user.png`，控制台一片 404，页面底部还压着一层 `::before`
 *      抢首帧。产物「看着没坏」，代价是每次启动白跑一次解码。
 *
 * 所以判据必须验**结果**，而不是某一个文件的内容：随包发出去的那条 payload 条目里，
 * 不许再有 `/dsh-bg.css?rev=` 这条引用。有 = 违规（注入回来了，图却没随包）。
 *
 * ── 为什么 `--zip` 要拒收 APK（2026-11-21，真踩过）────────────────────
 * `--zip` 收的是 **payload.zip**。有人把整个 APK 传进来时，`readEntry()` 解出的
 * 是「嵌套 zip 的原始字节」。它的中央目录里带着一堆 payload 内部**文件名**，
 * 按 `includes('dsh-bg.css')` 判会撞上文件名而不是代码，于是假绿/假红都出现过。
 * 所以：找不到 entry 却找得到 `assets/payload.zip`（或 entry 名字像 APK 内路径）→ exit 2，
 * 点名「你把 APK 当成 payload.zip 传了」。
 *
 * 用法：
 *   node check-bg-injection.js <client.js 路径>
 *   node check-bg-injection.js --zip <payload.zip> --entry <zip 内条目名>
 *
 * 退出码（三态，跟工程其它闸一致）：
 *   0 = 背景图层确实不在（引用、样式表、图片都没进包）
 *   1 = 违规：注入仍在 / 样式表或图片仍随包
 *   2 = 无法判定：zip 或文件读不到、条目解出来是空的、用法错误、传错层级（APK 当 payload.zip）
 */
const fs = require('fs');
const path = require('path');

const ENTRY_DEFAULT = 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/'
  + '@deepseek-ai/dsh-client-ui-open-in-app/lib/client.js';

const CANNOT = 2;
const argv = process.argv.slice(2);
const opt = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};

/** 一份 client.js 文本里，背景图注入必须不在。返回 true = 干净（exit 0）。 */
function judge(t, label) {
  const hasRef = t.includes('/dsh-bg.css?rev=');
  const hasAny = t.includes('dsh-bg');
  if (hasRef) {
    console.error('  ✗ 背景图注入又回来了（/dsh-bg.css?rev= 引用仍在）');
    console.error('     ' + label);
    console.error('     背景图资产已不随包：这段注入只会去请求一个不存在的样式表，');
    console.error('     冷启动白跑一次请求与解码，页面底部还压着一层抢首帧的 ::before。');
    return false;
  }
  if (hasAny) {
    console.error('  ✗ 还有 dsh-bg 残留引用（注入已去，但文字里仍提到它）');
    console.error('     ' + label);
    console.error('     注释里提到也算 —— 下一个人会照着它把注入改回来。');
    return false;
  }
  console.log('  ✅ 背景图层已彻底移除（无注入、无残留引用）— ' + label);
  return true;
}

/** 样式表与图片是否还在随包集合里。 */
function assetViolations(names) {
  const bad = [];
  for (const n of names) {
    if (/\/dist\/dsh-bg\.css$/.test(n)) bad.push(n);
    else if (/\/dist\/dsh-bg-user\.(png|jpe?g|webp)$/i.test(n)) bad.push(n);
    else if (/\/dist\/dsh-bg\.svg$/.test(n)) bad.push(n);
  }
  return bad;
}

// ── zip 模式：查随包发出去的那条 payload 条目
const zipFile = opt('--zip');
if (zipFile) {
  const entry = opt('--entry') || ENTRY_DEFAULT;
  if (!fs.existsSync(zipFile)) {
    console.error('✗ 无法判定：payload 不存在：' + zipFile);
    console.error('  读不到判据对象，不能当成「背景图层已清掉」。');
    process.exit(CANNOT);
  }
  const { readZip, readEntry } = require(path.join(__dirname, '..', 'lib', 'ziptool.js'));
  let es;
  try {
    es = readZip(zipFile, { load: false });
  } catch (e) {
    console.error('✗ 无法判定：读不了 zip ' + zipFile + '：' + e.message);
    console.error('  这不是「注入丢了」，是传进来的东西不是 payload.zip。');
    process.exit(CANNOT);
  }
  // 传错层级：APK 里有 assets/payload.zip，payload.zip 里没有。
  // 必须在「找 entry」之前判：把 APK 传进来时 --entry 常常正好写成 assets/payload.zip，
  // 那个条目在 APK 里是真存在的，先按名字找就会"找到"，然后拿嵌套 zip 的字节去判。
  const looksLikeApk = es.some((e) => e.name === 'assets/payload.zip');
  const entryLooksApkPath = /^assets\//.test(entry) || /\.zip$/.test(entry);
  if (looksLikeApk) {
    console.error('  ✗ 无法判定：你把 APK 当成 payload.zip 传了');
    console.error('     这个 zip 里有 assets/payload.zip，说明它本身是 APK；payload.zip 才是 --zip 该收的东西。');
    console.error('     先抽出 assets/payload.zip 再传：unzip -p <APK> assets/payload.zip > /tmp/payload.zip');
    process.exit(CANNOT);
  }
  const hit = es.find((e) => e.name === entry);
  if (!hit) {
    if (entryLooksApkPath) {
      console.error('  ✗ 无法判定：--entry 写的是 APK 内路径（' + entry + '），不是 payload.zip 里的条目');
      console.error('     --zip 要收 payload.zip；APK 先抽出 assets/payload.zip 再传。');
      process.exit(CANNOT);
    }
    console.error('  ✗ payload 里没有这条：' + entry);
    console.error('     这不是"覆盖出问题"，是这条文件整体没进包 —— 判不了注入在不在。');
    process.exit(CANNOT);
  }
  // readZip 只给元信息（raw = 压缩字节），文本要用 readEntry 解压 —— 直接读 e.data 会拿到空内容，
  // 于是把「没问到」当成「已经清干净」（实测过一次）。
  let text;
  try {
    text = readEntry(zipFile, hit).toString('utf8');
  } catch (e) {
    console.error('✗ 无法判定：条目解不开（' + entry + '）：' + e.message);
    process.exit(CANNOT);
  }
  if (!text.trim()) {
    console.error('  ✗ 无法判定：条目解出来是空的（' + entry + '）');
    console.error('     判据对象为空 → 一次都没问到「注入在不在」，不是违规。');
    console.error('     多半是打进了空壳文件，或 zip 写入时数据没跟上。');
    process.exit(CANNOT);
  }
  let ok = judge(text, zipFile.split('/').pop() + ' → ' + entry);
  const leftovers = assetViolations(es.map((e) => e.name));
  if (leftovers.length) {
    console.error('  ✗ 背景图资产还在包里（' + leftovers.length + ' 条）：');
    for (const n of leftovers.slice(0, 10)) console.error('       ' + n);
    console.error('     注入清了但文件没清，等于包里白背 1.4MB 和数据指纹。');
    ok = false;
  } else {
    console.log('  ✅ 包里没有 dsh-bg.css / 壁纸图片条目');
  }
  process.exit(ok ? 0 : 1);
}

// ── 文件模式
const file = argv.find((a) => !a.startsWith('--'));
if (!file) {
  console.error('用法：node check-bg-injection.js <client.js>');
  console.error('      node check-bg-injection.js --zip <payload.zip> [--entry <条目名>]');
  console.error('      （--zip 收的是 payload.zip，不是 APK；APK 要先抽 assets/payload.zip）');
  process.exit(CANNOT);
}
if (!fs.existsSync(file)) {
  console.error('✗ 无法判定：文件不存在：' + file);
  console.error('  这条路径上没有文件 = 没有判据对象。想表达「overlay 里已经没有这个文件」，');
  console.error('  就别把它传给这道闸 —— selfbuild.sh 只在文件存在时才查 overlay 那份。');
  process.exit(CANNOT);
}

const t = fs.readFileSync(file, 'utf8');
if (!t.trim()) {
  console.error('✗ 无法判定：文件是空的：' + file);
  process.exit(CANNOT);
}
process.exit(judge(t, path.basename(file)) ? 0 : 1);

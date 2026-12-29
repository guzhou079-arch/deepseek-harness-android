'use strict';
/**
 * payload 瘦身规则：哪些条目属于「开发期才有、设备上运行时不读」。
 *
 * 一次出包的 payload 会带上内核整棵 node_modules（四万多个条目），其中近一半是
 * 给开发者用的：类型声明、源码 TypeScript、sourcemap、测试目录。设备解包这些条目要
 * 两分钟，剥掉后条目数实测 41446 → 23915；连普通 .ts/.mts/.cts 一起剥再降约 4~5 千条。
 *
 * 为什么只认这四类、且只动 node_modules 内部：
 *  - `.md` 一律保留。技能正文（SKILL.md）、插件参考（references/*.md）、clock.md
 *    都有代码在运行时真读，删了是静默的功能缺失，比多解压几秒糟糕得多。
 *    曾经按「非 .js 全砍」试过一次，12 个内置技能全废，别再来。
 *  - 只限定 node_modules 内，DSH_HOME 种子里的文档/技能不受影响。
 *  - 类型声明、sourcemap、测试目录都不是 require 的目标；普通 .ts/.mts/.cts 也
 *    没有运行时加载器会去 require（随包跑的是编译后的 .js / .cjs / .mjs）。
 *    等价验证：临时树里删掉全部 *.ts/*.cts/*.mts/*.map 后引擎启动 8s 不变、
 *    首页 HTML 逐字节一致、12 个 SKILL.md 完整、无新增报错。
 *
 * 这个规则同时被两处使用，必须是唯一真相源：
 *  - selfbuild.js 的 payload-patch：实际不写进 zip；
 *  - scripts/check-kernel-baseline.js：把它从「应该有」的期望集合里剔除。
 *    否则基线门禁会把这些被主动剥掉的条目判成「内核文件丢了」。
 */
function slimDrop(name) {
  if (!/\/node_modules\//.test(name)) return false;
  // 第三方 changelog：判据与分发包共用 scripts/dist-strip-rules.js，不在这里另立一套。
  // 为什么不走下面那条「.md 一律保留」：那条是为了技能正文 / 插件参考这类**运行时会读**
  // 的文档，而 node_modules 里第三方包的 CHANGELOG 没有任何代码去读。自用即对外，
  // 分发包不许带的，自用包也不带 —— 否则每次出包都要靠人记得再剥一遍。
  const { badRules, keepList } = require('../scripts/dist-strip-rules.js');
  if (!keepList().includes(name) && badRules({ keepUserBg: false }).some(([re]) => re.test(name))) {
    return true;
  }
  // 已下线的背景图层资产：样式表、壁纸照片、内置矢量星空。
  // 底包 payload 里这三条都在，而 overlay 只能覆盖、不能删 —— 不在打包这一层砍掉，
  // 它们会原样继承进新包。「照片还在包里」这种事，光把 CSS 改掉是盖不住的。
  // 规则必须在这里、而不是只写在 strip-dist-payload.js 里：内核基线闸
  // （scripts/check-kernel-baseline.js）也拿 slimDrop 剔除期望集，两边不同源就会互判为红。
  if (/\/dsh-web-frontend\/dist\/dsh-bg\.(css|svg)$/.test(name)) return true;
  if (/\/dsh-web-frontend\/dist\/dsh-bg-user\.(png|jpe?g|webp)$/i.test(name)) return true;
  // 内核层里被上游改名/合并掉的旧插件包。payload-patch 只能覆盖不能删，于是底包那份
  // 会整目录继承进新包：版本号停在上一代，check-payload-version-coherence 的
  // version-line 判据因此常年报混世代，而这道闸一旦被人加豁免就等于废了。
  // 只在**内核层**（dshroot/lib/...）删：dshhome/profiles 下同名包是用户的真实依赖
  // （profiles/web/package.json 显式钉着 dsh-experimental-agent-team-profile），动了就是卸用户插件。
  if (!/^dshroot\/lib\//.test(name)) {
    return /\.(d\.)?(ts|mts|cts)$|\.map$|(^|\/)(test|tests|__tests__)\//.test(name);
  }
  const RETIRED = [
    'dsh-api-account-controller',        // 并入 dsh-deepseek-account
    'dsh-deepseek-account-platform',     // 并入 dsh-deepseek-account
    'dsh-experimental-agent-team',       // 转正为 dsh-agent-team
    'dsh-experimental-agent-team-profile',
    'dsh-experimental-client-ui-agent-team', // 转正为 dsh-client-ui-agent-team
    'dsh-experimental-tool-agent-team',      // 转正为 dsh-tool-agent-team
    'dsh-office-to-pdf',                 // 转正为 dsh-office-kit / dsh-tool-office
  ];
  if (RETIRED.some((p) => name.includes('/node_modules/@deepseek-ai/' + p + '/'))) return true;
  return /\.(d\.)?(ts|mts|cts)$|\.map$|(^|\/)(test|tests|__tests__)\//.test(name);
}

/** 环境开关：DSH_SLIM_PAYLOAD=0 可整体关掉（排查「某个包少了东西」时用）。 */
function slimEnabled() {
  return process.env.DSH_SLIM_PAYLOAD !== '0';
}

exports.slimDrop = slimDrop;
exports.slimEnabled = slimEnabled;

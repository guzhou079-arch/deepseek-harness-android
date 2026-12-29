'use strict';
/**
 * overlay-skip.js —— 「overlay 里哪些文件不算出包内容」的唯一一份规则
 * ============================================================================
 * overlay 是长期存在的出包输入目录，编辑器/脚本会在里面留备份：`.bak`、`.bak-<事项>-<时间戳>`、
 * `.orig`、`.rej`、`~`、`.DS_Store`、以及校验文件 `.md5`/`.sha256`。这些东西不该进包，
 * 更不该进 `dshroot_forced.txt`（那份清单是给设备端强制覆盖用的，列进去等于让手机去覆盖
 * 一个本不该存在的路径）。
 *
 * 为什么抽成单独一个模块（2026-11-07）：
 *   这条规则原先有**两份独立实现**，一份是 sh 里的 `find -name`（生成 forced 清单），
 *   一份是 lib/selfbuild.js 的 walk 正则（真正往 payload 里盖文件）。两份各长各的：
 *     - find 挡 `.DS_Store` / `~` / `.orig` / `.rej`，不挡 `.md5` / `.sha256`
 *     - walk 挡 `.md5` / `.sha256`，不挡 `.orig` / `.rej` / `.DS_Store` / `~`
 *   结果就是「进包了，但出包清单不知道它进包了」——正好是 `dshroot_forced.txt` 那类问题的
 *   温床。两份各自维护的规则必然漂移，所以这里合成一份，两边都从这里取。
 *
 * 用法：
 *   const { isSkipped, findArgs, NAME_PATTERNS } = require('./overlay-skip.js');
 *   isSkipped('dsh-x/lib/client.js.bak-0.2.1rc5-20261106')  → true
 *   // sh 侧：node -e 'process.stdout.write(require(P).findArgs().join(" "))' <path>
 *   //        → "! -name *.bak ! -name *.bak-* ! -name *.md5 …"
 */

// find -name 用的 glob（basename 匹配）。改这里就等于同时改两端。
// `*.bak.*` / `*.pre-dist-*` 是带时间戳或阶段号的那两种：`.bak-` 一类的旧写法挡得住，
// `x.js.bak.20261120`、`dsh-bg.css.pre-dist-3` 这种点分隔的挡不住 —— 而它们同样是编辑器
// 与构建脚本留下的现场快照，进包就是一份没人认领的旧字节。
const NAME_PATTERNS = ['*.bak', '*.bak-*', '*.bak.*', '*.md5', '*.sha256', '*.orig', '*.rej', '*~', '.DS_Store', '*.pre-dist-*'];

// 与上面一份名单等价的正则，供 JS 侧逐条目判断（相对路径或 basename 都可以）。
// `scripts/dist-strip-rules.js` 的「开发备份」规则**派生自这里**（发行包那条路不经过 overlay-skip，
// 只有 strip 会清底包骨架解出来的东西）。所以这份名单就是唯一一份：改这里等于同时改 strip 与复核，
// 反过来，往别处再抄一份等价名单就会重新长出一个「各缺一块」的洞。
//
// **正则由 glob 派生，不是手写的第二份。** 这两份表示曾经不等价，而漂移方向正是最坏的那一边：
// glob `*.pre-dist-*` 末尾的 `*` 允许空串（`x.pre-dist-` 命中），手写的 `(\.pre-dist-[^/]+$)`
// 要求至少一个字符（不命中）。于是 find 侧剔除了它、walk 侧保留了它 —— 文件进了包，但
// `dshroot_forced.txt` 里没有它。这个模块生来就是为了杀这种清单漂移，不能自己再长一份出来。
//
// 变换前提：这里的 pattern 全是 **basename** glob（不含 `/`），所以 `*` 可以放心转成 `.*`；
// 将来真有人写带 `/` 的 pattern，就得换成「不跨 /」的写法，别默默沿用下面这行。
const globToRe = (g) => g.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
// 大小写敏感：find -name 也是大小写敏感，isSkipped 跟着它走，别加 i。
// 前缀 `(?:.*/)?` 是给「相对路径」入参留的口子：入参既可能是 basename，也可能是 `a/b/x.js.bak`；
// 判定仍然只按最后一节，语义与 basename glob 一致。
const SKIP_RE = new RegExp(`^(?:.*/)?(?:${NAME_PATTERNS.map(globToRe).join('|')})$`);

const isSkipped = (p) => SKIP_RE.test(String(p));

// 拼成 find 的过滤参数（沙箱里名字不含空格，直接 join 后由 shell 分词即可）。
const findArgs = () => NAME_PATTERNS.flatMap((p) => ['!', '-name', p]);

module.exports = { NAME_PATTERNS, SKIP_RE, isSkipped, findArgs };

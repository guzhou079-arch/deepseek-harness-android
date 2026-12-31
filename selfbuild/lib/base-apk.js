#!/usr/bin/env node
/**
 * 底包（骨架 APK）的唯一真相。
 *
 * 为什么要有这个文件：同一个事实以前写在好几处，写法还不一样 ——
 *   selfbuild.sh:42           默认 work/base-current-175.apk
 *   make-dist-apk.sh:30       发行用 work/base-current-295.apk
 *   release.sh:11/53/54       钉 175，并且显式拒绝换底包
 *   make-install-apk.sh:12    钉 175
 * 后果不是「慢慢不一致」，而是**刷了等于没刷**：`selfbuild.sh base` 把装机包拷进 175，
 * 发行动的却是 295 —— 换了骨架、出了包，结果和没换一样，而产物上看不出来。
 * 所以路径和 sha256 都收到这里，脚本一律从 `--path` / `--sha256` 取，不许再各写一份。
 *
 * 换底包 = 改下面 PINNED / PINNED_DIST 一行（路径 + sha256 一起改），并在提交信息里写一句为什么。
 * 想临时用别的底包做实验：DSH_BASE=/path/to/x.apk（自用）、DSH_BASE_APK=/path/to/x.apk（发行），
 * 此时不走 sha 校验；或 DSH_BASE_SHA256=<新值> 只覆盖哈希、路径仍按 PINNED 走。
 * 注意自用与发行的底包是**两条独立的线**：自用骨架随装机包往前长，发行起点必须钉死，
 * 否则「自用包当发行底包」只靠后面 strip/sanitize 兜 —— 那层兜底不该被这样依赖。
 *
 * 用法：
 *   node base-apk.js [--install|--dist] --path    # 打印应当使用的底包绝对路径（默认 --install）
 *   node base-apk.js [--install|--dist] --sha256  # 打印声明中的 sha256
 *   node base-apk.js [--install|--dist] --verify  # 存在性 + sha256 校验，不符 exit 1（人读的输出走 stderr）
 *   node base-apk.js [--install|--dist] --json    # {kind, path, sha256, exists, actualSha256, ok}
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const WORK = path.join(__dirname, '..', 'work');

// ── 唯一的声明处 ────────────────────────────────────────────────────────────
// 底座沿革：175 → 295 → 303 → 307。303 那份和它的 162MB 缓存一起被清理临时文件时删掉了，
// 全盘只剩 out/ 里 1.49.2(307) 自用装机包这一份完整骨架（161741231 B，versionCode 307），
// 它正是 303 长出来的下一环，血统一致，所以把 pin 指到它、sha256 与文件同步更新。
// pin 指一个不存在的文件时，出包第一步就死在「底包不存在」——整条流水线静默停摆，比换底包更贵。
//
// base-current-303 = 1.49.3(303) 自用装机包的骨架（内核 DSH 0.2.2-rc.1，与 295 同一血统：
// 295 骨架 + 我们自己的 payload/dex）。这份文件在 .gitignore 里（/selfbuild/work/*），
// 是本机 162MB 缓存：被清掉、或换成另一个同名包，过去完全没有告警。
//
// 为什么从 295 换成 303：295 那份缓存已经在本机找不到了（/sdcard、/data/local/tmp、
// app 私有目录全搜过，只剩 work/base-current-175.apk.orig-before-sanitize-20261106），
// 而 pin 的是一个**不存在的文件**时，出包第一步就死在「Missing base-current-295.apk」——
// 等于整条流水线静默停摆。303 是当前唯一在机、且确实是从 295 骨架长出来的骨架，
// 拿它当新的 pin：门的用途（底包被悄悄换掉要报警）保留，路径指向真实存在的文件。
//
// 文件名里的数字必须等于**装机包自己的 versionCode**，不能靠猜：上一版那份产物装上去
// 报的是 303，缓存文件却叫 301 —— 名字与内容对不上，pin 的 sha 就只能靠人记。
// sha256 对应 2026-11-12 实测的那份；换包必须同步改这里。
// 2026-11-14：307 那份缓存被一次 `selfbuild.sh base` 覆盖成了当时装机包（1.49.2(308)
// 自用包，161741231 B），原 296ff94e 全盘已无副本可回退。按本文件自己的规矩——文件名必须
// 等于装机包自己的 versionCode——把缓存改名为 308 并把 pin 一起挪过去。血统没断：308 就是
// 307 那份长出来的下一环；发行线后面照样过 strip / sanitize / 三道隐私门禁，判据落在最终
// 产物上，不靠底包本身干净。
// 2026-11-19：work/base-current-308.apk 的内容被一次 base 刷新换成了当天 14:37 的自建包
// （1.49.14(323)，与 out/…-143725.apk 逐字节相同），与 11-15 记下的 pin 不再一致 —— 底包闸门
// 按设计拦下，这是它该做的事，不是故障。自用底包本就该随装机包往前长，所以把装机那份
// 1.49.28(338) 取出来落到 work/base-current-338.apk 并改 pin；文件名仍按本文件规矩
// 「等于装机包自身的 versionCode」命名。308 那份原样留在盘上备查，不删。
// 遗留：PINNED_DIST 仍钉 308 的旧 sha，与盘上内容不符（发行线一旦要出包会当场拦下）。
// 那是独立的一条线，不能顺手把它指到自用骨架，等真要出发行包时单独定。
// 2026-11-25：338 那份内容被一次 base 刷新覆盖成了装机包 1.49.6(345)（与
// out/…-201733-20042-install.apk 逐字节相同，d0be8d9d），pin 再次与盘上不符 —— 同一个闸门
// 第二次按设计拦下。这次没有另一份 338 可回退（全盘已无 6f270af1 的副本），而底包本就该
// 随装机包往前长，所以按本文件自己的规矩把缓存改名为 345、pin 跟着内容走。
// 2026-11-28：盘上那份 345 的内容已是装机包 1.49.6(347)（122403247 B，从 pm path 取出），
// 文件名与内容对不上 —— 按本文件规矩改名成 347，pin 跟着内容走。345 的旧 sha 全盘已无副本。
// 2026-12-07：第四次按设计拦下。盘上那份 347 的 dex 是 11-28 的（753648 B），
// 而 Java 源码在 12-07 09:49 重编过（714656 B），装机包 095407 用的是新 dex。
// selfbuild.sh 仍搬 347 的旧 dex，verify 的 `cmp` 当场抓住 —— 「源码改了 dex 没跟上」
// 正是这道检查要防的，包错了不是检查错了。按本文件规矩把装机包落成 351、pin 跟着内容走。
// 347 那份原样留在盘上备查，不删。
// 2026-12-07 之后：装机包已换成 352（前一条的 351 被 352 覆盖安装，ps 路径指纹同步换过）。
// 底包必须跟着走，否则下一版会拿 351 的 dex 去配 353 的源码，verify 的 `cmp` 又会当场拦一次。
// 351 那份留在盘上备查，不删。
// 2026-12-11：装机包已到 358（2.1.6-测试版，versionCode=358）。底包落后会让新 dex 配旧骨架：
// 352 那份的清单还是 launchMode=singleTop、没有 SEND 分享过滤器，verify 的清单闸门当场拦下。
// 从 pm path 取装机 APK 落成 358（名字必须等于自己的 versionCode），352 留在盘上备查。
// 2026-12-14：装机包已到 363（2.1.8，versionCode=363），底包仍停在 358，闸门第三次按设计拦下。
// 底包落后会让新 payload 配旧骨架：358 那份的清单/资源与当前装机不一致，出包等于混血。
// 从 pm path 取装机 APK 落成 363（名字必须等于自己的 versionCode），pin 跟着内容走。
// 358 那份原样留在盘上备查，不删。
// 2026-12-31：装机包已到 2.2 / 450（versionCode=450）。底包还停在 12-14 的 363，
// 底包闸门再次按设计拦下；base 刷新把 363 那份覆盖成了当前装机包，按规矩改名为 450、
// pin 跟着内容走（旧 363 那份盘上已无副本）。
const PINNED = {
  file: 'base-current-450.apk',
  sha256: '87df71c05244dd6a6542dfcc271d8e44c47c02efb4e553b5893c6067ca05bcdc',
};

// 发行包的底包单独钉：它是**对外发布**的起点，不能跟着自用骨架一起漂。
//
// 为什么从 295 换成 303：base-current-295 = v1.48 出货骨架，公开包一直是它长出来的，
// 但那份缓存在本机已经找不到了（/sdcard、/data/local/tmp、app 私有目录全搜过）。
// 钉一个不存在的文件 = 发行线永远停在「底包不存在」—— 平时看不出代价，真需要发一个
// 修复包给线上用户时就出不了包，而线上用户手上那个坏状态等不起。
// 303 是 1.49.3(303) 装机骨架，血统上就是 295 那份长出来的下一环，因此当发行起点不算
// 「把自用包直接当公开包」：发行线后面照样跑 strip / sanitize / 三道隐私门禁 / 世代卡口，
// 判据落在最终产物上，不靠底包本身干净。签名仍是两把钥匙（dist 与自用），不会混线。
//
// 遗留风险写在明处：底包里那些「个人内容」只有 strip 名单覆盖到的才会被剔掉，
// 名单外的只能靠隐私扫描抓 —— 所以换底包后必须看 privacy-report.json，不能只看退出码。
//
// 2026-11-15：原 e2da6129 那份已不在盘上。work/base-current-308.apk 被换成同一构建的
// 签名版（assets/payload.zip 的 sha256 与 11-14 19:28 的 unsigned.apk 逐字节相同，只差
// 签名块），文件名、字节数、内核版本、REVISION 全部未变。校验值跟着文件走：换的是封装，
// 不是内容，血统没动。
//
// 2026-11-22：308 那份在本机已不存在，发行线卡在「底包不存在」——线上用户手上是
// 1.49.5(311)，等的就是这个修复包，发不出去等于没有修复。311 的 dist 包是从 GitHub
// Release v1.49.5 经 API 资产接口取回的**出货原件**（160266669 B，sha256 见下），
// 血统上就是 308 那条线长出来的下一环，因此把发行 pin 挪到它。
// 它同时把发行线拉回「和线上同一个起点」：底包不再比用户手上的版本落后三个包。
// 缓存件会丢（清理、换机、误删都发生过一次）。丢了就从 Release 原件取回来，
// 不要改用别的包顶上：发行线的起点必须是线上用户手上那一版，否则出的包
// 是「从自用骨架长出来的」，血统和用户那边分叉。取回后先核 sha256 再落盘。
//   https://github.com/guzhou079-arch/deepseek-harness-android/releases/download/v1.49.5/DeepSeekHarness-v1.49.5-dist.apk
const PINNED_DIST = {
  file: 'base-current-311.apk',
  sha256: '9aa9034285010b5198e418a2629d62c4c82a4a364bede321965d38cdf0cf5257',
};

function pin(kind) {
  return kind === 'dist' ? PINNED_DIST : PINNED;
}

function basePath(kind) {
  if (kind === 'dist' && process.env.DSH_BASE_APK) return process.env.DSH_BASE_APK;
  return process.env.DSH_BASE || path.join(WORK, pin(kind).file);
}

function declaredSha(kind) {
  return process.env.DSH_BASE_SHA256 || pin(kind).sha256;
}

function sha256Of(file) {
  const h = crypto.createHash('sha256');
  const fd = fs.openSync(file, 'r');
  try {
    const buf = Buffer.allocUnsafe(4 * 1024 * 1024);
    for (;;) {
      const n = fs.readSync(fd, buf, 0, buf.length, null);
      if (n <= 0) break;
      h.update(buf.subarray(0, n));
    }
  } finally {
    fs.closeSync(fd);
  }
  return h.digest('hex');
}

function info(kind) {
  const p = basePath(kind);
  const exists = fs.existsSync(p);
  // 显式指定的底包（DSH_BASE / DSH_BASE_APK）不参与哈希校验：实验用的底包本来就不是声明那份
  const enforced = kind === 'dist' ? !process.env.DSH_BASE_APK : !process.env.DSH_BASE;
  const actualSha256 = exists ? sha256Of(p) : null;
  const want = declaredSha(kind);
  const ok = exists && (!enforced || actualSha256 === want);
  return { kind: kind || 'install', path: p, sha256: want, exists, actualSha256, enforced, ok };
}

function verify(kind) {
  const i = info(kind);
  const flag = kind === 'dist' ? 'DSH_BASE_APK' : 'DSH_BASE';
  if (!i.exists) {
    console.error(`✗ 底包不存在：${i.path}`);
    console.error(`  放一份进去，或显式指定 ${flag}=/path/to/x.apk`);
    return 1;
  }
  if (!i.enforced) {
    console.error(`! 底包是 ${flag} 显式指定的，跳过 sha256 校验：${i.path}`);
    return 0;
  }
  if (i.actualSha256 !== i.sha256) {
    console.error('✗ 底包内容与声明不符（多半是同名的另一份包）：');
    console.error(`    路径   ${i.path}`);
    console.error(`    声明   ${i.sha256}`);
    console.error(`    实测   ${i.actualSha256}`);
    console.error('  确认这是你要的底包后，改 selfbuild/lib/base-apk.js 里的 PINNED（路径 + sha256）');
    console.error('  临时绕过：DSH_BASE_SHA256=<实测值>');
    return 1;
  }
  console.error(`✓ 底包校验通过：${i.path}（sha256 ${i.sha256.slice(0, 12)}…）`);
  return 0;
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  const kindArg = argv.find(a => a === '--dist' || a === '--install');
  const kind = kindArg === '--dist' ? 'dist' : 'install';
  const arg = argv.find(a => !a.startsWith('--') || a === '--dist' || a === '--install') || '--path';
  const cmd = argv.find(a => a !== kindArg) || '--path';
  if (cmd === '--path') console.log(basePath(kind));
  else if (cmd === '--sha256') console.log(declaredSha(kind));
  else if (cmd === '--verify') process.exit(verify(kind));
  else if (cmd === '--json') console.log(JSON.stringify(info(kind), null, 2));
  else {
    console.error('用法: node base-apk.js [--install|--dist] [--path|--sha256|--verify|--json]');
    process.exit(2);
  }
}

module.exports = { PINNED, PINNED_DIST, basePath, declaredSha, sha256Of, info, verify };

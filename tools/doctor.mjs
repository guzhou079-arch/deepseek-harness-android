#!/usr/bin/env node
/**
 * DSH doctor —— 能力台账：哪些能力现在**真的能用**。
 *
 * 为什么要有它：技能写了 25 个，但"写着有"和"跑得动"是两件事。
 * 2026-10-19 发现 office-kit 插件从 1.39.5 起就装错了目录、四个版本没人发现 ——
 * 这种"静默失效"只能靠主动探针，不能靠人记。
 *
 * 用法：
 *   node tools/doctor.mjs           # 人看
 *   node tools/doctor.mjs --json    # 机读
 *   node tools/doctor.mjs --skills  # 技能逐条列出（默认只报异常）
 *
 * 退出码：有 ❌ → 1；只有 ⚠️ 或全绿 → 0。
 *
 * 判据纪律：HTTP 码对 3080 区分不了路由在不在（鉴权中间件先返回 401，正对照也 401），
 * 所以办公插件用「包能 import + 补丁已注册」两个静态判据，不用状态码猜。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const FILES = process.env.HOME || '/data/user/0/com.deepseek.harness/files';
// 数据根解析（2026-11-17）：老布局放 /sdcard/DeepSeekHarness，开发者本机一直这么用。
// 新装的应用默认没有「所有文件访问权限」，那里不可写；能写就沿用老布局，写不了退到 App 私有目录。
const BASE_DIR = (function () {
  const legacy = '/sdcard/DeepSeekHarness';
  const probe = join(legacy, '.wprobe-' + process.pid);
  try {
    writeFileSync(probe, '');
    unlinkSync(probe);
    return legacy;
  } catch {
    return resolve(FILES);
  }
})();
const HOME = process.env.DSH_HOME || join(FILES, 'payload/dshhome');
const PROFILE = process.env.DSH_PROFILE_DIR || join(HOME, 'profiles/web');
// 可指向别处：自测拿假技能当夹具，不往真技能目录里塞东西。
const SKILLS = process.env.DSH_DOCTOR_SKILLS || join(HOME, 'skills');
const LOG = join(HOME, 'logs/plugins.log');
const STATE = join(dirname(process.argv[1] || '.'), '.doctor-state.json');
const OUT_JSON = process.argv.includes('--json');
const SHOW_SKILLS = process.argv.includes('--skills');
// --quiet：只报 warn/fail，全绿时一个字都不输出、直接 exit 0。
// 给 cron 用的 —— 定时体检的噪音只有两种结局：要么太吵被忽略，要么太安静没人看。
const QUIET = process.argv.includes('--quiet');

// ── 小工具 ─────────────────────────────────────────────────────────────
function sh(cmd, args, opts = {}) {
  try {
    const out = execFileSync(cmd, args, {
      timeout: opts.timeout ?? 5000,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      ...opts,
    });
    return { ok: true, out: String(out).trim() };
  } catch (e) {
    return { ok: false, out: String(e.stdout || '').trim(), err: String(e.stderr || e.message || '').trim().slice(0, 160) };
  }
}

function httpCode(port, path = '/') {
  const r = sh('curl', ['-s', '-m', '4', '-o', '/dev/null', '-w', '%{http_code}', `http://127.0.0.1:${port}${path}`]);
  return r.ok ? r.out : '';
}

/** 本地桥共享密钥：App 私有 prefs（同 uid 可读，第三方 App 读不到；读不到返回空）。 */
function localToken() {
  try {
    const xml = readFileSync(join(resolve(FILES, '..'), 'shared_prefs/dsh_prefs.xml'), 'utf8');
    return (xml.match(/name="local_token"[^>]*>([^<]+)</) || [])[1]?.trim() || '';
  } catch { return ''; }
}
const TOKEN = process.env.DSH_LOCAL_TOKEN || localToken();

function httpJson(port, path, opts = {}) {
  // 重试一次：无障碍桥在节点树很大时会慢到 4s 以上，单次超时会把"忙"误报成"挂"。
  // 2026-11-05：App 更新后 3181 也要 X-DSH-Token，不带 token 只拿到 unauthorized JSON，
  // 被下面判成「服务已开但未运行」——那是误报，桥其实跑得好好的。
  const headers = opts.token && TOKEN ? ['-H', `X-DSH-Token: ${TOKEN}`] : [];
  for (let i = 0; i < 2; i++) {
    const r = sh('curl', ['-s', '-m', '6', ...headers, `http://127.0.0.1:${port}${path}`]);
    if (r.ok && r.out) {
      try { return JSON.parse(r.out); } catch {}
    }
  }
  return null;
}

/**
 * 无障碍服务的本机状态：没开 / 崩了 / 开着没绑上，在 HTTP 层长得一模一样（3181 全不回话），
 * 只有读系统侧才分得清 —— 三种情况的下一步完全不同，混成一句「重启 App」等于让人白折腾。
 * 读不到（没 root / su 不给）返回 known:false，调用方如实说读不到，不猜。
 * DSH_DOCTOR_A11Y_PROBE 指向一段 shell：它打印 {enabled, services, crashed, binding} 的 JSON，
 * 自测靠它喂假状态，不依赖真机当前装没装服务。
 */
function a11yLocal() {
  const probe = process.env.DSH_DOCTOR_A11Y_PROBE;
  if (probe) {
    const r = sh('sh', ['-c', probe], { timeout: 8000 });
    if (!r.ok) return { known: false, why: `探针跑不动：${r.err || '未知'}` };
    try {
      const j = JSON.parse(r.out);
      return { known: true, enabled: String(j.enabled ?? ''), services: String(j.services ?? ''),
        bound: String(j.bound ?? ''), binding: String(j.binding ?? ''), crashed: String(j.crashed ?? '') };
    } catch {
      return { known: false, why: '探针输出的不是 JSON' };
    }
  }
  const dump = 'dumpsys accessibility | grep -E "Bound services:|Enabled services:|Binding services:|Crashed services:"';
  const r = sh('su', ['-c', `settings get secure accessibility_enabled; echo @@; settings get secure enabled_accessibility_services; echo @@; ${dump}`], { timeout: 15000 });
  if (!r.ok) return { known: false, why: r.err || 'su 不可用' };
  const parts = r.out.split('@@');
  if (parts.length < 2) return { known: false, why: 'settings 的输出不是预期格式' };
  const pick = (label) => {
    const m = r.out.match(new RegExp(`${label}:\\{([^}]*)\\}`));
    return m ? m[1].trim() : '';
  };
  return { known: true, enabled: parts[0].trim(), services: (parts[1] || '').trim(),
    bound: pick('Bound services'), binding: pick('Binding services'), crashed: pick('Crashed services') };
}

function sleepMs(ms) {
  try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch {}
}

/**
 * 引擎进程已经跑了多少秒；进程不在返回 null，读不出返回 NaN。
 * 用途：冷启动竞态下把"还没监听"和"真挂了"分开（见下面的 3080 判据）。
 */
function engineAgeSec() {
  const r = sh('ps', ['-o', 'etime,args']);
  if (!r.ok) return NaN;
  const line = r.out.split('\n').find((l) => l.includes('bin.js web') && !l.includes('ps -o'));
  if (!line) return null;
  const et = line.trim().split(/\s+/)[0];
  const m = et.match(/^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$/);
  if (!m) return NaN;
  return Number(m[1] || 0) * 86400 + Number(m[2] || 0) * 3600 + Number(m[3]) * 60 + Number(m[4]);
}

function resolveBin(name) {
  const dirs = [
    join(FILES, 'payload/runtime/bin'),
    join(FILES, 'payload/bin'),
    ...(process.env.PATH || '').split(':').filter(Boolean),
  ];
  for (const d of dirs) {
    const p = join(d, name);
    try { if (statSync(p).isFile()) return p; } catch {}
  }
  return '';
}

function fileMb(p) {
  try { return (statSync(p).size / 1048576).toFixed(0); } catch { return '?'; }
}

// ── 结果收集 ───────────────────────────────────────────────────────────
const groups = [];
let cur = null;
const group = (name) => { cur = { name, items: [] }; groups.push(cur); };
const add = (name, status, detail, fix = '') => cur.items.push({ name, status, detail, fix });

// ── 服务 ───────────────────────────────────────────────────────────────
group('服务');
{
  // 冷启动竞态：App 起来后 life 守护会补跑当天体检，此时引擎往往还在 bind 3080
  // （2026-10-23 实测：引擎进程 10:35:55 起、体检 10:36:02 跑 → 报「无响应」+ engineReady=false，
  //  两分钟后一查全绿）。所以先重试一次；仍不通且引擎进程很新，判「启动中」而不是 ❌。
  let c = httpCode(3080);
  if (c !== '401' && c !== '200') {
    sleepMs(1800);
    c = httpCode(3080);
  }
  if (c === '401' || c === '200') add('引擎 3080', 'ok', `HTTP ${c}`);
  else {
    const age = engineAgeSec();
    if (age !== null && isFinite(age) && age < 180) {
      add('引擎 3080', 'warn', `启动中（进程 ${Math.round(age)}s，3080 还没监听）`, '等它起来再体检；开机后第一张体检卡常有这一项');
    } else if (age === null) {
      add('引擎 3080', 'fail', '进程不在、端口不通', '重启 App');
    } else {
      add('引擎 3080', 'fail', c ? `HTTP ${c}` : '无响应', '看 logs/engine.log；或重启 App');
    }
  }

  // 新壳 /status 不再公开 engineReady，认证字段（running 等）要带 token 才返回；
  // 引擎是否就绪仍以 3080 的 HTTP 探测结果（上方 c）为准。
  const engineReady = c === '401' || c === '200';
  const n = httpJson(3081, '/status', { token: true });
  if (n && n.ok) {
    const authed = n.running !== undefined;
    if (engineReady && n.bridge === true && authed) {
      add('通知桥 3081', 'ok', `bridge=true enginePort=${n.enginePort ?? '?'} engineHTTP=${c}`);
    } else if (engineReady && n.bridge === true) {
      add('通知桥 3081', 'warn', `bridge=true enginePort=${n.enginePort ?? '?'} engineHTTP=${c}，但未带 token，读不到认证字段`,
        '设 DSH_LOCAL_TOKEN 或确认能读 App prefs 的 local_token');
    } else {
      add('通知桥 3081', 'warn', `bridge=${n.bridge === true} enginePort=${n.enginePort ?? '?'} engineHTTP=${c || '无响应'}`,
        '引擎未就绪时定时任务会失败');
    }
  } else add('通知桥 3081', 'fail', '无响应', '重启 App；这是定时/通知的唯一通道');

  const a = httpJson(Number(process.env.DSH_DOCTOR_A11Y_PORT || 3181), '/status', { token: true });
  const unauth = !!(a && a.ok === false && /unauthorized/i.test(String(a.error || '')));
  if (a && a.running) add('无障碍桥 3181', 'ok', `${a.nodeCount ?? '?'} 节点`);
  else if (unauth) add('无障碍桥 3181', 'fail', '鉴权不通过：带 token 也进不去', '读 App prefs 的 local_token 再探；token 换了要同步');
  else if (a) add('无障碍桥 3181', 'warn', '服务已开但未运行', '系统设置 → 无障碍 → 屏幕助手');
  else {
    // 桥不回话只是「用不了」，原因有三种，下一步各不相同 —— 去读系统侧再下结论。
    const loc = a11yLocal();
    const inList = !!(loc.known && /com\.deepseek\.harness/.test(loc.services || ''));
    const inCrashed = !!(loc.known && /com\.deepseek\.harness/.test(loc.crashed || ''));
    if (!loc.known) {
      add('无障碍桥 3181', 'fail', `无响应，且读不到本机无障碍状态：${loc.why}`,
        '只能从 HTTP 侧判断：确认 App 在前台、引擎在跑；重启 App 试一次');
    } else if (!inList) {
      add('无障碍桥 3181', 'warn',
        `无响应 —— 服务没开（accessibility_enabled=${loc.enabled || '空'}，启用名单里没有本 App），这不是故障，是还没启用`,
        '系统设置 → 无障碍 → DeepSeek Harness 屏幕助手 打开；开完再看这条，先别重启');
    } else if (inCrashed) {
      add('无障碍桥 3181', 'fail', '服务崩了（Crashed services 里有本 App）',
        '重绑：写空再写回启用名单，或 tools/build/a11y-repair.sh --force；重启 App 无效');
    } else {
      add('无障碍桥 3181', 'warn', '服务开着但没绑上（Enabled 有本 App，Binding services 空）',
        '等系统重绑（切一下无障碍开关会触发），或看 logcat -s AccessibilityManager；先别重启');
    }
  }
}

// ── 特权 ───────────────────────────────────────────────────────────────
group('特权');
{
  const sz = process.env.SHIZUKU_AVAILABLE === '1';
  const dex = process.env.SHIZUKU_DEX || '';
  if (sz && (!dex || existsSync(dex))) add('Shizuku', 'ok', '已授权');
  else if (sz) add('Shizuku', 'warn', '标记已授权但 dex 不在', '重新配对 Shizuku');
  else add('Shizuku', 'warn', '当前不可用（每周约 4 天会消失）', '需要特权的活等它回来；普通文件/网络/引擎不受影响');

  add('root', process.env.ROOT_AVAILABLE === '1' ? 'ok' : 'ok', process.env.ROOT_AVAILABLE === '1' ? '可用' : '未启用（正常）');
}

// ── 工具链 ─────────────────────────────────────────────────────────────
group('工具链');
{
  const bins = ['node', 'python3', 'rg', 'git', 'curl'];
  const missing = [];
  for (const b of bins) {
    const p = resolveBin(b);
    if (!p) { missing.push(b); continue; }
  }
  if (missing.length === 0) add('基础命令', 'ok', bins.join(' / '));
  else add('基础命令', 'fail', `缺：${missing.join(', ')}`, '装 runtime 或从 payload 恢复');

  const jars = ['android.jar', 'd8.jar', 'apksigner.jar'];
  const missJar = jars.filter((j) => !existsSync(join(FILES, 'toolchain', j)));
  add('出包工具链', missJar.length ? 'fail' : 'ok',
    missJar.length ? `缺 ${missJar.join(', ')}` : `3 个 jar 就位（${fileMb(join(FILES, 'toolchain/android.jar'))}MB）`,
    missJar.length ? '从 work/ 或备份恢复 toolchain/' : '');

  add('proot 构建环境', existsSync(join(FILES, 'work/linux/run.sh')) ? 'ok' : 'warn',
    existsSync(join(FILES, 'work/linux/run.sh')) ? 'run.sh 在' : '缺 run.sh',
    '没有它不能在本机编 Java');

  const keys = ['pkcs12.keystore', 'dist.keystore'].filter((k) => !existsSync(join(FILES, 'keys', k)));
  add('签名钥匙', keys.length ? 'fail' : 'ok', keys.length ? `缺 ${keys.join(', ')}` : '装机/发行两套都在',
    keys.length ? '从备份恢复 keys/' : '');
}

// ── 办公 ───────────────────────────────────────────────────────────────
group('办公');
{
  const pkgDir = join(PROFILE, 'node_modules/@deepseek-ai/dsh-office-kit');
  const hasPkg = existsSync(join(pkgDir, 'package.json'));
  add('office-kit 插件包', hasPkg ? 'ok' : 'fail',
    hasPkg ? 'profiles/web/node_modules/@deepseek-ai/ 下' : '不在引擎解析路径',
    hasPkg ? '' : '从 selfbuild/build-overlay/dshhome/profiles/web/node_modules/@deepseek-ai/ 复制');

  if (hasPkg) {
    const r = sh(process.execPath, ['--input-type=module', '-e',
      "import('@deepseek-ai/dsh-office-kit').then(m=>console.log('ok:'+Object.keys(m).length)).catch(e=>{console.log('fail:'+(e.code||e.message));process.exit(1)})",
    ], { cwd: PROFILE, timeout: 12000 });
    add('插件可加载', r.ok && r.out.startsWith('ok:') ? 'ok' : 'fail', r.out || r.err || '无输出',
      r.ok ? '' : '检查 node_modules 解析路径（引擎从 profiles/web 解析，不是 dshroot）');
  }

  const patch = join(HOME, 'cordis.patch.yml');
  const registered = existsSync(patch) && readFileSync(patch, 'utf8').includes('@deepseek-ai/dsh-office-kit');
  add('插件已注册', registered ? 'ok' : 'fail', registered ? 'cordis.patch.yml 有 insert 项' : '补丁里没有',
    registered ? '' : '在 cordis.patch.yml 的 insert 列表加 - name: @deepseek-ai/dsh-office-kit');

  const engine = join(HOME, 'office-kit/@deepseek-ai/libreoffice-kit-wasm/package.json');
  const engineOn = existsSync(engine);
  add('LibreOffice 引擎', engineOn ? 'ok' : 'warn',
    engineOn ? '已安装（$DSH_HOME/office-kit）' : '未安装（按需下载 ~48MB）',
    engineOn ? '' : '设置 → 文档预览 → 下载；或 POST /dsh-office-kit/install');
}

// ── 技能 ───────────────────────────────────────────────────────────────
group('技能');
{
  let dirs = [];
  try { dirs = readdirSync(SKILLS).filter((d) => { try { return statSync(join(SKILLS, d)).isDirectory(); } catch { return false; } }); } catch {}
  const bad = [];
  const descMap = new Map();
  const refMissing = [];
  let noFm = 0;

  for (const d of dirs) {
    const dir = join(SKILLS, d);
    const md = join(dir, 'SKILL.md');
    if (!existsSync(md)) { bad.push(`${d}（缺 SKILL.md）`); continue; }
    let text = '';
    try { text = readFileSync(md, 'utf8'); } catch { bad.push(`${d}（读不了）`); continue; }

    const fm = text.match(/^---\n([\s\S]*?)\n---/);
    if (!fm) { noFm++; continue; }
    const name = (fm[1].match(/^name:\s*(.+)$/m) || [])[1]?.trim() || '';
    let desc = (fm[1].match(/^description:\s*(.+)$/m) || [])[1]?.trim() || '';
    // YAML 折叠/字面块（description: > 或 |）在单行正则里只抓到一个 ">"，会把各技能的描述都当成重复。
    if (/^[>|][+-]?\d*$/.test(desc)) {
      const rest = fm[1].slice(fm[1].search(/^description:/m)).split('\n').slice(1);
      const block = [];
      for (const ln of rest) {
        if (/^\s+\S/.test(ln)) block.push(ln.trim());
        else if (ln.trim() === '') continue;
        else break;
      }
      desc = block.join(' ');
    }
    if (!name || name !== d) bad.push(`${d}（name=${name || '空'} 与目录不一致）`);
    if (desc) {
      const key = desc.slice(0, 60);
      if (descMap.has(key)) bad.push(`${d} 与 ${descMap.get(key)} 描述重复`);
      else descMap.set(key, d);
    }

    // 文档里引用的本地脚本是否真在（支持相对技能目录、绝对路径、payload/ 前缀）
    for (const m of text.matchAll(/(?:^|\s)(?:node|python3?|sh)\s+([\w./-]*scripts\/[\w./-]+)/g)) {
      const rel = m[1].replace(/^\.\//, '');
      const target = rel.startsWith('/') ? rel
        : rel.startsWith('payload/') ? join(FILES, rel)
        : join(dir, rel);
      if (!existsSync(target)) refMissing.push(`${d}: ${rel}`);
    }
  }

  add('技能目录', dirs.length ? 'ok' : 'fail', `${dirs.length} 个`, dirs.length ? '' : '检查 $DSH_HOME/skills');
  add('SKILL.md 结构', bad.length ? 'warn' : 'ok', bad.length ? bad.join('；').slice(0, 180) : '全部可解析', bad.length ? '补 frontmatter 或改目录名' : '');
  // 同一路径在说明书里出现多次是常态（一段命令示例重复举三遍），不去重的话
  // 一份缺 8 个脚本的技能会只显示「同一个文件三遍」，既看不出缺几个、也把别的技能挤掉。
  // 报的是「唯一路径数」，括号里才是引用处数。
  const refUniq = [...new Set(refMissing)];
  add('文档引用脚本', refUniq.length ? 'fail' : 'ok',
    refUniq.length
      ? `${refUniq.length} 个脚本不存在（共 ${refMissing.length} 处引用）：`
        + refUniq.slice(0, 6).join('；')
        + (refUniq.length > 6 ? ` 等 ${refUniq.length} 个` : '')
      : '引用的本地脚本都在',
    refUniq.length ? '要么补脚本，要么改 SKILL.md 里那条命令（本机跑不了的命令不该留在说明书里）' : '');
  if (noFm) add('无 frontmatter', 'warn', `${noFm} 个技能被跳过`, '补 YAML 头');

  if (SHOW_SKILLS) for (const d of dirs) add(`  · ${d}`, 'ok', '');
}

// ── 运维 ───────────────────────────────────────────────────────────────
// 2026-10-21 加：这一组补的是「静默失效」——当天修的几件事（备份连崩三天没人知道、
// 五段 cron 退化成每天、无障碍崩了要手动修）全都是没人主动问过才没暴露。
// 判据一律走「实际会走的路径」，不 dumpsys 猜状态：那既要特权，而特权每周有 4 天不在。
group('运维');
{
  // 生活守护：定时备份/日报/记忆清理全靠它，进程死了三条 cron 一起停
  const PID_FILE = join(FILES, 'tmp/life-daemon.pid');
  let pid = '';
  try { pid = readFileSync(PID_FILE, 'utf8').trim(); } catch {}
  if (!pid) {
    add('生活守护', 'fail', '没有 PID 文件，定时任务全停', 'node <tools>/life.js daemon start');
  } else {
    let alive = false;
    try { process.kill(Number(pid), 0); alive = true; } catch {}
    add('生活守护', alive ? 'ok' : 'fail', alive ? `PID ${pid}` : `PID ${pid} 已死，定时任务全停`,
      alive ? '' : 'node <tools>/life.js daemon start');
  }

  // 备份：每周日 23:00 一次，超过 8 天说明漏了整轮（10/20 那轮就是这么漏的）
  const BDIR = '/sdcard/Download/DSH_Backups';
  let bfiles = [];
  try {
    bfiles = readdirSync(BDIR).filter((f) => f.endsWith('.dshbackup'))
      .map((f) => { try { const s = statSync(join(BDIR, f)); return { f, size: s.size, mtime: s.mtimeMs }; } catch { return null; } })
      .filter(Boolean).sort((a, b) => b.mtime - a.mtime);
  } catch {}
  if (!bfiles.length) {
    add('备份', 'fail', '一个包都没有', 'node <tools>/backup.mjs create');
  } else {
    const ageH = (Date.now() - bfiles[0].mtime) / 3600000;
    const totalGB = (bfiles.reduce((s, x) => s + x.size, 0) / 1073741824).toFixed(1);
    const ageTxt = ageH < 24 ? `${Math.round(ageH)} 小时前` : `${Math.round(ageH / 24)} 天前`;
    const d = `最新 ${ageTxt}（${(bfiles[0].size / 1048576).toFixed(0)}MB）· 共 ${bfiles.length} 个 ${totalGB}G`;
    if (ageH > 24 * 8) add('备份', 'fail', `漏了整轮 —— ${d}`, '看 life 的 last_status；先手动跑一次 backup.mjs create');
    else if (ageH > 24 * 7 + 6) add('备份', 'warn', d, '正常是周日 23:00，快到期了');
    else add('备份', 'ok', d);
  }

  // 定时任务：上次执行失败的必须叫出来（作业崩了但 status 停在旧值，只有主动看才发现）
  try {
    const { DatabaseSync } = await import('node:sqlite');
    // 路径可用 DSH_DOCTOR_LIFEDB 指向别处：自测要造一份假库，不能拿真数据当夹具。
    const lifeDb = process.env.DSH_DOCTOR_LIFEDB || join(BASE_DIR, 'life.db');
    const db = new DatabaseSync(lifeDb, { readOnly: true, timeout: 3000 });
    const rows = db.prepare('SELECT id, enabled, last_status, next_run_at FROM scheduled_tasks').all();
    db.close();
    const on = rows.filter((r) => r.enabled);
    const bad = on.filter((r) => r.last_status && /^error/i.test(String(r.last_status)));
    if (bad.length) {
      // 分级而不是一律 fail：last_status 是「上一次执行」的结果，可能已是几小时前的历史值。
      // 只要 next_run_at 还在未来，说明任务没死、只是上次栽了 —— 报 ⚠️ 并写明「什么时候能自证」；
      // 否则这条红会一直挂到下次执行（weekly_backup 从 10/20 挂到现在），纯属噪音。
      const b = bad[0];
      const when = b.next_run_at ? new Date(b.next_run_at).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : '';
      const overdue = b.next_run_at && b.next_run_at < Date.now();
      const msg = `${bad.length} 个上次失败：[${b.id}] ${String(b.last_status).slice(0, 60)}`;
      if (overdue || !b.next_run_at) {
        add('定时任务', 'fail', msg, '过了下次执行时间还没跑 —— node <tools>/life.js cron');
      } else {
        add('定时任务', 'warn', `${msg}（下次 ${when} 会自证）`, '下次仍失败才算真故障');
      }
    } else {
      const next = on.filter((r) => r.next_run_at).sort((a, b) => a.next_run_at - b.next_run_at)[0];
      const when = next ? new Date(next.next_run_at).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : '';
      add('定时任务', 'ok', `${on.length} 个启用${next ? `，最近 ${when} [${next.id}]` : ''}`);
    }
  } catch (e) {
    // 别把「判据自身崩了」说成「读不到 life.db」：
    // 这条判据曾经因为一个 ReferenceError 从上线起一次都没跑过，而输出一直长得像
    // 「已检查、只是环境不行」。一个从没跑过的判据比没有判据更糟 —— 它看起来检查过了。
    // 所以代码级异常一律 fail 并自报家门，只有真的够不着文件/库才配说「读不到」。
    const code = (e && e.code) || '';
    const name = (e && e.name) || 'Error';
    const msg = String((e && e.message) || e).slice(0, 120);
    const libMissing = /node:sqlite/.test(msg) || code === 'ERR_UNKNOWN_BUILTIN_MODULE';
    const codeBug = !libMissing
      && (code === 'ERR_MODULE_NOT_FOUND' || ['ReferenceError', 'TypeError', 'SyntaxError'].includes(name));
    if (codeBug) {
      add('定时任务', 'fail', `体检判据自身报错（${name}）：${msg}`,
        '这是 tools/doctor.mjs 的 bug，不是本机环境问题 —— 别照这条去改数据');
    } else {
      add('定时任务', 'warn', '读不到 life.db：' + msg);
    }
  }

  // 磁盘：一个备份包 ~270MB，剩太少会写到一半失败
  const df = sh('df', ['-k', '/sdcard']);
  if (df.ok) {
    const cols = df.out.split('\n').pop().trim().split(/\s+/);
    const availGB = Number(cols[3]) / 1048576;
    if (!isFinite(availGB)) add('磁盘', 'warn', '解析不出剩余空间');
    else if (availGB < 2) add('磁盘', 'fail', `只剩 ${availGB.toFixed(1)}G，备份会失败`, '清旧的 .dshbackup');
    else if (availGB < 10) add('磁盘', 'warn', `剩 ${availGB.toFixed(0)}G（已用 ${cols[4]}）`, '留意备份目录');
    else add('磁盘', 'ok', `剩 ${availGB.toFixed(0)}G（已用 ${cols[4]}）`);
  } else add('磁盘', 'warn', 'df 读不到');

  // 内存：备份已改流式（峰值 97MB），但重活叠着跑仍可能把机器压到重启
  try {
    const mm = readFileSync('/proc/meminfo', 'utf8').match(/MemAvailable:\s+(\d+) kB/);
    const mb = mm ? Number(mm[1]) / 1024 : NaN;
    if (!isFinite(mb)) add('内存', 'warn', '读不到 MemAvailable');
    else if (mb < 400) add('内存', 'fail', `可用仅 ${mb.toFixed(0)}M`, '先别跑重活，这台机器压到重启过');
    else if (mb < 900) add('内存', 'warn', `可用 ${mb.toFixed(0)}M，偏紧`);
    else add('内存', 'ok', `可用 ${(mb / 1024).toFixed(1)}G`);
  } catch { add('内存', 'warn', '读不到 /proc/meminfo'); }
}

// ── 日志 ───────────────────────────────────────────────────────────────
group('日志');
{
  if (!existsSync(LOG)) add('plugins.log', 'warn', '还没有（引擎没写过）');
  else {
    const lines = readFileSync(LOG, 'utf8').trim().split('\n');
    const errs = lines.filter((l) => l.includes('[error]'));
    const ts = (l) => (l.match(/^(\d{4}-\d\d-\d\dT[\d:.]+Z)/) || [])[1] || '';
    const msg = (l) => l.replace(/^\S+\s+\[error\]\s*/, '');

    // 增量判据：只在意「上次 doctor 之后」新出现的 error。
    // 引擎不重启时日志里全是旧账，按时间新旧猜会把启动批次的错误一直误报成"新的"。
    let prev = {};
    try { prev = JSON.parse(readFileSync(STATE, 'utf8')); } catch {}
    const prevTs = typeof prev.lastLogTs === 'string' ? prev.lastLogTs : '';
    // 窗口约束：游标之后 + 最近 24 小时内，两条都满足才算「新增」。
    // 只靠游标不行 —— doctor 隔几天才跑一次时，中间攒的旧账全被算成新增
    // （2026-10-21 实测：游标停在 10-19，于是把 10-20 那批早已修好的 ERR_MODULE_NOT_FOUND 报成 9 条新增）。
    // 旧账仍会以「历史 error」计数显示，不丢信息，只是不再冒充当前故障。
    const winStart = new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 19);
    const newErrs = errs.filter((l) => ts(l) > prevTs && ts(l) > winStart);
    const lastErr = ts(errs[errs.length - 1] || '');
    const ageMin = lastErr ? (Date.now() - Date.parse(lastErr)) / 60000 : Infinity;
    const ago = ageMin > 120 ? `${Math.round(ageMin / 60)} 小时前` : `${Math.max(1, Math.round(ageMin))} 分钟前`;

    if (!errs.length) add('插件加载', 'ok', `无 error（${lines.length} 行）`);
    else if (!prevTs) add('插件加载', 'warn', `${errs.length} 条 error（首次检查，最近 ${ago}）：${msg(errs[errs.length - 1]).slice(0, 92)}`, '重启一次看是否复现');
    else if (newErrs.length) {
      // 同一类报错每次冷启动各来一遍（2026-10-23 实测：16 次启动 = 32 条），只报条数看着像 32 个故障。
      // 按正文去重后报「几类」，并给最多两类的原文（引号/路径归一，避免把路径差当成不同类）。
      const seen = new Map();
      for (const l of newErrs) {
        const k = msg(l).replace(/"[^"]*"|'[^']*'|\/\S*/g, '…').slice(0, 90);
        seen.set(k, (seen.get(k) || 0) + 1);
      }
      const cl = [...seen.entries()];
      const top = cl.slice(0, 2).map(([k, n]) => `×${n} ${k}`).join('；');
      // 带出这批错误自己最近一条的时间：doctor 一天才跑一次，扫到的常是「上次检查之后、这次检查之前」
      // 的一次性坏启动（2026-11-17 实测：179 条全是前一日 11:20 那次启动留下的，当前引擎好得很）。
      // 不标时间就只能看到「新增」两个字，把隔夜旧账当成此刻故障去查。
      const lastNew = ts(newErrs[newErrs.length - 1] || '');
      const newMin = lastNew ? (Date.now() - Date.parse(lastNew)) / 60000 : 0;
      const newAgo = newMin > 120 ? `${Math.round(newMin / 60)} 小时前` : `${Math.max(1, Math.round(newMin))} 分钟前`;
      const stale = newMin > 60;
      add('插件加载', 'fail', `${newErrs.length} 条新增 error（${cl.length} 类，最近一条 ${newAgo}）：${top.slice(0, 140)}`, stale ? '这批早于本次检查，多半是上次启动的旧账：先确认现在的工具/功能是否正常，别按当前故障查' : '看是不是缺包/路径错');
    }
    else add('插件加载', 'ok', `${errs.length} 条历史 error 无新增（最近 ${ago}）`);

    // 游标取「最后一条带时间戳的行」，不是物理最后一行：
    // 引擎记异常时会跟在堆栈后面，堆栈行没有时间戳（实测 plugins.log 末尾 11 行都是续行）。
    // 用物理最后一行会写出空串 → 下次仍判"首次检查"，增量机制永久失效、⚠️ 天天重报。
    // 整份日志都没有时间戳时退回上次游标，宁可不动也不清空。
    const lastTs = [...lines].reverse().map(ts).find(Boolean) || prevTs;
    try {
      writeFileSync(STATE, JSON.stringify({ lastLogTs: lastTs, lines: lines.length, checkedAt: new Date().toISOString() }));
    } catch {}
  }
}

// ── 输出 ───────────────────────────────────────────────────────────────
const flat = groups.flatMap((g) => g.items);
const count = (s) => flat.filter((i) => i.status === s).length;
const summary = { ok: count('ok'), warn: count('warn'), fail: count('fail') };

if (OUT_JSON) {
  console.log(JSON.stringify({ ts: new Date().toISOString(), summary, groups }, null, 2));
} else if (QUIET && !summary.warn && !summary.fail) {
  // 全绿零输出：cron 天天跑也不刷屏
} else {
  const sym = { ok: '✅', warn: '⚠️ ', fail: '❌' };
  console.log(`DSH doctor · ${new Date().toLocaleString('zh-CN', { hour12: false })}`);
  for (const g of groups) {
    // --quiet 时 ok 项全部略过，只留要人看的；技能组另只藏「逐条清单」
    const shown = g.items.filter((i) => (QUIET ? i.status !== 'ok' : true)
      && (SHOW_SKILLS || i.status !== 'ok' || !i.name.startsWith('  · ')));
    if (!shown.length) continue;
    console.log(`\n${g.name}`);
    for (const i of shown) {
      console.log(`  ${sym[i.status]} ${i.name}${i.detail ? ' — ' + i.detail : ''}`);
    }
  }
  console.log('\n' + '─'.repeat(46));
  console.log(`合计：${summary.ok} ✅  ${summary.warn} ⚠️  ${summary.fail} ❌`);

  const fails = flat.filter((i) => i.status === 'fail');
  const warns = flat.filter((i) => i.status === 'warn' && i.fix);
  if (fails.length) {
    console.log('\n需要修：');
    for (const f of fails) console.log(`  • ${f.name}：${f.detail}${f.fix ? ' → ' + f.fix : ''}`);
  }
  if (warns.length && !SHOW_SKILLS) {
    console.log('\n可选：');
    for (const w of warns) console.log(`  • ${w.name}：${w.fix}`);
  }
}

process.exit(summary.fail > 0 ? 1 : 0);

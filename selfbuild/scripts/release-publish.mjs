#!/usr/bin/env node
// All read-only gates run before --go permits any GitHub mutation.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
import { project, sb, VERSION, CODE, insist, checkArtifact, checkBaseline, checkEvidence, writeJson } from './release-receipts.mjs';
import { checkSynced } from './release-sync.mjs';
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; };
const REPO = 'guzhou079-arch/deepseek-harness-android', API = `https://api.github.com/repos/${REPO}`;

export async function publishVerifiedRelease({ request, artifact, tag, commit, title, body, name }) {
  let release = await request(`${API}/releases/tags/${tag}`, {}, true);
  if (!release) {
    // GitHub's tag lookup does not return drafts. Find an existing draft through
    // the list endpoint instead of creating another same-tag draft on retry.
    const releases = await request(`${API}/releases?per_page=100`);
    const drafts = releases.filter(r => r.tag_name === tag && r.draft);
    insist(drafts.length <= 1, 'Multiple draft releases exist for this tag; clean up duplicates explicitly');
    release = drafts[0] || null;
  }
  insist(!release || typeof release.draft === 'boolean', 'Release draft state unavailable');
  const existingAsset = (release?.assets || []).find(a => a.name === name);
  if (release && !release.draft) {
    insist(existingAsset && existingAsset.size === artifact.apkSize && existingAsset.digest === 'sha256:' + artifact.apkSha256,
      'Published release is incomplete; refusing to mutate it without a separate recovery decision');
  }
  const data = JSON.stringify({ tag_name: tag, target_commitish: commit, name: title, body, draft: release ? release.draft : true, prerelease: false });
  release = await request(release ? `${API}/releases/${release.id}` : `${API}/releases`, { method: release ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: data });
  let asset = (release.assets || []).find(a => a.name === name);
  if (asset) insist(asset.size === artifact.apkSize && asset.digest === 'sha256:' + artifact.apkSha256, 'Existing asset differs; replacement needs a separate explicit decision');
  else asset = await request(`https://uploads.github.com/repos/${REPO}/releases/${release.id}/assets?name=${encodeURIComponent(name)}`, { method: 'POST', headers: { 'Content-Type': 'application/vnd.android.package-archive', 'Content-Length': String(artifact.apkSize) }, body: fs.createReadStream(artifact.apk), duplex: 'half' });
  const fresh = await request(release.draft ? `${API}/releases/${release.id}` : `${API}/releases/tags/${tag}`), uploaded = fresh.assets.find(a => a.id === asset.id);
  insist(uploaded && uploaded.state === 'uploaded' && uploaded.size === artifact.apkSize && uploaded.digest === 'sha256:' + artifact.apkSha256, 'Uploaded asset SHA-256 verification failed');
  if (release.draft) {
    release = await request(`${API}/releases/${release.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ draft: false }) });
    insist(release.draft === false, 'Release did not leave draft state');
  }
  const finalRef = await request(`${API}/git/ref/tags/${tag}`); let finalObject = finalRef.object;
  if (finalObject.type === 'tag') finalObject = (await request(`${API}/git/tags/${finalObject.sha}`)).object;
  insist(finalObject.type === 'commit' && finalObject.sha === commit, 'Published tag does not match pushed source');
  writeJson(artifact.apk + '.published.json', { schema: 1, kind: 'published', ok: true, repo: REPO, tag, sourceCommit: commit, apkSha256: artifact.apkSha256, assetId: uploaded.id, verifiedAt: new Date().toISOString() });
  return uploaded;
}

// 闸的退出码是三态，不是布尔：0 通过 / 1 违规 / 2 无法判定。
// 2 必须和 1 一样阻断：判不了不等于合规，否则「验了个寂寞」也会被记成绿灯。
export function runGate(label, script, args, opts = {}) {
  insist(fs.existsSync(script), `Missing gate script: ${script}`);
  try {
    execFileSync(process.execPath, [script, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 << 20, ...opts });
  } catch (e) {
    const rc = typeof e.status === 'number' ? e.status : -1;
    // 闸的报告很长，只捞它的红行（连同红行下面那行 md5/期望），比笼统截尾巴有用。
    const lines = `${e.stdout || ''}${e.stderr || ''}`.split('\n').map(l => l.trimEnd()).filter(Boolean);
    const hit = [];
    lines.forEach((l, i) => { if (/[❌✗]/.test(l)) hit.push(l, lines[i + 1] || ''); });
    const report = (hit.length ? hit : lines.slice(-8)).slice(0, 14).join('\n');
    const why = rc === 2 ? 'undecidable (exit 2)' : `exit ${rc}`;
    throw new Error(`${label} failed: ${why}${report ? '\n' + report : ''}`);
  }
}

async function main() {
  insist(/^[0-9]+(?:\.[0-9]+)*$/.test(process.env.DSH_DIST_VERSION || '') && /^[1-9][0-9]*$/.test(process.env.DSH_DIST_CODE || ''), 'Set explicit DSH_DIST_VERSION and DSH_DIST_CODE');
  const artifactFile = arg('artifact', path.join(sb, `out/release-v${VERSION}-code${CODE}.json`)), artifact = checkArtifact(artifactFile);
  const baselineTag = arg('baseline-tag');
  const baseline = checkBaseline(arg('baseline', path.join(sb, `out/baseline-${baselineTag || 'unselected'}.json`)), baselineTag);
  checkEvidence(arg('privacy', artifact.apk + '.privacy.json'), 'privacy', artifact.apkSha256);
  checkEvidence(arg('isolated', artifact.apk + '.isolated.json'), 'isolated', artifact.apkSha256);
  const clone = arg('clone', `${process.env.DSH_VERIFY_DIR || '/data/user/0/com.deepseek.harness/files/_verify'}/ws-GitHub`);
  checkSynced(clone);
  // 两道正对口的闸，主语不同，别混：
  //   verify-apk-payload                主语是产物：包内 md5 逐条对 checks.manifest
  //   assert-manifest-matches-overlay   主语是源码树：清单的 md5 列 vs build-overlay，不看包
  // 后者只能在本地树跑：build-overlay 是本地构建输入，公开仓库里没有，在 clone 里跑恒判「无法判定」；
  // 而 checkSynced 已把本地清单与 clone 锁成逐字节一致，所以本地跑代表的就是要发的那份源码。
  // verify 咬的只是漂移（产物 vs 清单）；清单和包一起把错的东西说成对时它看不见，那归语义闸。
  runGate('verify-apk-payload', path.join(sb, 'scripts/verify-apk-payload.js'), [artifact.apk], { cwd: sb });
  runGate('assert-manifest-matches-overlay', path.join(sb, 'scripts/assert-manifest-matches-overlay.js'), [], { cwd: sb });
  const git = (...a) => { try { return execFileSync('git', ['-C', clone, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch { throw new Error('Source Git check failed'); } };
  insist(git('status', '--porcelain').length === 0, 'Publishing clone has uncommitted/untracked files');
  insist(git('branch', '--show-current') === 'main', 'Publishing clone must be on main');
  // 允许显式指定已推送到远端的提交（本机 github.com 直连不通时，源码经 API 推送，本地 clone 的 HEAD 与远端不一致）
  const commit = arg('commit') || git('rev-parse', 'HEAD'); insist(/^[a-f0-9]{40}$/.test(commit), 'Invalid source commit');
  const cfg = fs.readFileSync(path.join(clone, '.git/config'), 'utf8');
  const token = cfg.match(/https:\/\/[^:@\s]+:([^@\s]+)@github\.com\/guzhou079-arch\/deepseek-harness-android(?:\.git)?/)?.[1];
  insist(token, 'GitHub credential unavailable in publishing clone');
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'dsh-release' };
  async function request(url, init = {}, allow404 = false) {
    const response = await fetch(url, { ...init, headers: { ...headers, ...init.headers }, signal: AbortSignal.timeout(init.method === 'POST' && url.includes('uploads.github.com') ? 600000 : 15000) });
    if (allow404 && response.status === 404) return null;
    if (!response.ok) {
      // 带上远端原文：光看状态码猜不出 400 是"哪里不合规矩"
      let detail = ''; try { detail = (await response.text()).replace(/\s+/g, ' ').slice(0, 300); } catch { /* 读不到就算了 */ }
      insist(false, `GitHub ${init.method || 'GET'} ${url.split('?')[0]} → HTTP ${response.status}${detail ? ' · ' + detail : ''}`);
    }
    return response.json();
  }
  const remote = await request(`${API}/git/ref/heads/main`); insist(remote.object?.sha === commit, 'Source HEAD has not reached remote main; push source before tag');
  const currentBaseline = await request(`${API}/releases/tags/${baseline.tag}`);
  insist(currentBaseline.id === baseline.releaseId && currentBaseline.published_at && !currentBaseline.draft, `Published ${baseline.tag} baseline changed`);
  for (const a of baseline.assets) insist(currentBaseline.assets.some(x => x.id === a.id && x.digest === 'sha256:' + a.sha256), 'Published baseline asset changed');
  const tag = 'v' + VERSION;
  const tagRef = await request(`${API}/git/ref/tags/${tag}`, {}, true);
  let tagged = tagRef?.object;
  for (let i = 0; tagged?.type === 'tag' && i < 5; i++) tagged = (await request(`${API}/git/tags/${tagged.sha}`)).object;
  insist(!tagRef || tagged?.type === 'commit' && tagged.sha === commit, 'Existing release tag points to another commit');
  const hygiene = path.join(clone, 'selfbuild/scripts/check-repo-hygiene.sh');
  insist(fs.existsSync(hygiene), 'Repository hygiene checker missing');
  try { execFileSync('/system/bin/sh', [hygiene], { cwd: clone, stdio: 'inherit' }); } catch { throw new Error('Repository hygiene failed'); }
  // 发布正文现有两种命名：release-body-v2.1.md / release-body-2.1.md；优先带 v 的，兼容不带 v 的。
  const bodyCandidates = [path.join(sb, `notes/release-body-v${VERSION}.md`), path.join(sb, `notes/release-body-${VERSION}.md`)];
  const bodyFile = arg('body-file', bodyCandidates.find(f => fs.existsSync(f)) || bodyCandidates[0]);
  let body = fs.readFileSync(bodyFile, 'utf8').trim(); insist(body.length > 0, 'Empty release body');
  body = body.replace(/\n?---\n> 安装包 SHA-256：[^\n]*\n?$/u, '').trim() + `\n\n---\n> 安装包 SHA-256：\`${artifact.apkSha256}\`\n`;
  const name = `DeepSeekHarness-v${VERSION}-dist.apk`, title = arg('title', tag);
  console.log(`All gates passed: ${tag}/code${CODE}, source=${commit}, apk=${artifact.apkSha256}, asset=${name}`);
  if (!argv.includes('--go')) { console.log('Review complete; publishing requires explicit --go.'); process.exitCode = 1; return; }
  // Re-read immutable artifacts immediately before the first remote write.
  checkArtifact(artifactFile);
  const uploaded = await publishVerifiedRelease({ request, artifact, tag, commit, title, body, name });
  console.log('Published and verified:', uploaded.browser_download_url);
}
// 入口判定走 lib/is-main.js：path.resolve 解不了 /sdcard 软链接 → 恒假、脚本静默不跑。
if (require('../lib/is-main.js').isMain(import.meta.url)) {
  main().catch(e => { console.error('✗ ' + e.message); process.exitCode = 1; });
}

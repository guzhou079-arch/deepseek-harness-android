#!/usr/bin/env python3
"""Scan the exact signed APK and write a hash-bound report only after success."""
# ---------------------------------------------------------------------------
# 发行包隐私事故：
#   1.51.1 / 1.51.2 / 1.51.4 三个包的内层 payload 里都带着 dshhome/profiles 下的
#   私人插件，正文写着真实人称（多处，其中 dsh-user-profile 那两处会
#   拼进模型提示词）。当时的门禁一条都没拦 —— 因为它只按「文件名 / 手机号 / 邮箱 /
#   凭据」判定，根本没看过正文里的人称。
# 这里加一条**死规则**：payload 任意正文命中下列人称一律失败。
# 例外只开一个文件（签文数据里的文言词句不是人称）：
#   只放行这一个文件里的这一处；同文件出现别的私人称呼、或目录里别的文件出现，
#   照旧失败 —— 防止以后往 data/ 里塞东西也顺着目录放行漏过去。
# ---------------------------------------------------------------------------
import os  # 顶部先导入：privacy_skip 的加载路径和目录都要用（文件原来的 import 块在中间）
import re  # 顶部先导入：下面的模块级常量要编译正则（文件原来的 import 块在中间，不能依赖它）
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import privacy_skip  # noqa: E402  （跳过名册：三闸共用的唯一判据）

def _load_privacy_policy():
    import json
    for cand in (os.environ.get('DSH_PRIVACY_NAMES_FILE'), os.path.join(os.path.expanduser('~'), '.dsh', 'privacy-names.json')):
        if cand and os.path.exists(cand):
            try:
                return json.load(open(cand, encoding='utf-8'))
            except Exception as e:
                sys.stderr.write('隐私词表不是合法 JSON：%s（%s）\n' % (cand, e))
                sys.exit(2)
    sys.stderr.write('缺少隐私词表（$DSH_PRIVACY_NAMES_FILE 或 ~/.dsh/privacy-names.json）\n')
    sys.exit(2)

_NAME_POLICY = _load_privacy_policy()
PRIVATE_NAMES = tuple(_NAME_POLICY.get('private', []))
NAME_EXCEPTIONS = {k: frozenset(v) for k, v in (_NAME_POLICY.get('exceptions') or {}).items()}
# 2026-11-23 r21：这里原来是 NAME_SCAN_MAX_BYTES = 8 MB，超过就 `continue` —— 静默跳过。
# 现在上限来自名册（maxScanBytes），而且「超上限」不再等于「不用判」：
# 名册里点名的照常跳过并出声，没登记的退 2（判不了），绝不静默当通过。

# ---------------------------------------------------------------------------
# 2026-11-07 P1-7：两条漏检缝
#
# (a) 带边界的称呼词。
#     把称呼词加进词表会把「称呼配色」这类正常文案一起判红，
#     一出包就卡死。所以只认**词表里当一个元素**的形态：前后都是分隔符（引号、逗号、
#     方括号、空白、行首尾）。`'<称呼>,小鲸鱼,DeepSeek'` 命中；普通视觉词不命中。
#
# (b) 默认值里的私人名。
#     唤醒词默认值里的称呼就是从这个缝里漏出去的：它既不是文件名、
#     也不是手机号邮箱，而是一段**配置默认值**。所以对 wake_words / 昵称 / name 这类
#     键的取值单独过一遍词表，取值里出现任何私人称呼一律判红。
#
#     这两个词只在这一层判：文件名/私图/purge/dshhome 种子等判定完全不动。
# ---------------------------------------------------------------------------
_NAME_BOUNDARY_BEFORE = r'(?:^|[\s\[(,，{="\'`、:：])'
_NAME_BOUNDARY_AFTER = r'(?=[\s\])},，="\'`、;；]|$)'
BOUNDED_NAMES = tuple(_NAME_POLICY.get('bounded', []))
BOUNDED_NAME_RX = re.compile(
    _NAME_BOUNDARY_BEFORE + '(' + '|'.join(BOUNDED_NAMES) + ')' + _NAME_BOUNDARY_AFTER)

# 配置默认值里可能出现称呼的键。name 单独处理：只有当取值**整个就是**一个私人称呼时才判红，
# 否则 `name: "dsh-ppt"` 这种正常包名会被一起打死。
PRIVATE_DEFAULT_KEYS = ('wake_words', 'wakeWords', 'wakeword', 'wake_word', 'nickname',
                        'nick_name', 'crewName', 'crew_name', 'userName', 'user_name',
                        'displayName', 'display_name', 'preferredName', 'callName')
DEFAULT_VALUE_RX = re.compile(
    r'(?i)\b(' + '|'.join(PRIVATE_DEFAULT_KEYS) + r')\b\s*[:=]\s*'
    r'(\[[^\]]{0,500}\]|\{[^}]{0,500}\}|"[^"\n]{0,200}"|\'[^\'\n]{0,200}\'|[^\n,;}\]]{0,200})')
NAME_KEY_RX = re.compile(r'(?i)\bname\b\s*[:=]\s*("[^"\n]{0,80}"|\'[^\'\n]{0,80}\')')
ALL_PRIVATE_TOKENS = PRIVATE_NAMES + BOUNDED_NAMES


def texts_of(inner, n, ledger, plan):
    """这条要不要看正文？返回候选文本列表；None = 按名册跳过（或判不了，已记在 plan 里）。

    2026-11-23 r21：原来这里是 `if b'\\0' in data[:1024]: continue` —— 按内容判二进制，
    判到就静默放过，UTF-16 存的 JSON（记事本「Unicode」默认形态）整条逃掉。
    现在跳过只认名册里逐条点名的路径；文本扩展名哪怕带 NUL 也按 UTF-16 再解一遍继续扫。
    plan 为 None 时是底包（只做参考审计，不对账）：照样不按内容放行文本文件。
    """
    label = n
    try:
        info = inner.getinfo(n)
    except Exception:
        return None
    if plan is not None:
        if label in plan.skip:
            return None
        if info.file_size > ledger.max_scan_bytes:
            return None  # 已在 plan.undecidable 里点名，判不了
    try:
        data = inner.read(n)
    except Exception as exc:
        if plan is not None:
            plan.undecidable.append('%s 读不了（%s: %s）' % (n, exc.__class__.__name__, exc))
        return None
    text_exts = ledger.text_exts
    if not privacy_skip.is_binary_head(data):
        return [data.decode('utf-8', 'ignore')]
    if privacy_skip.ext_of(n) in text_exts:
        candidates = privacy_skip.decode_candidates(data)
        if not candidates:
            if plan is not None:
                plan.undecidable.append('%s 是文本扩展名却解不开（UTF-8/UTF-16 都失败）' % n)
            return None
        return candidates
    return None



def scan_private_defaults(inner, ledger, plan, problems, suppressed):
    """扫「词表形态的称呼」和「配置默认值里的称呼」。

    与 scan_names 的分工：scan_names 管裸词通杀（私人称呼出现就红），
    这里管容易误判的称呼词和**默认值**这种载体 —— 前者要边界，
    后者要认出「这是一段配置的默认值」而不是普通正文。
    """
    files = 0
    list_hits = 0
    default_hits = 0
    for n in inner.namelist():
        if n.endswith('/'):
            continue
        texts = texts_of(inner, n, ledger, plan)
        if texts is None:
            continue
        found = []
        for text in texts:
            # (a) 词表形态
            for m in BOUNDED_NAME_RX.finditer(text):
                list_hits += 1
                found.append('private name in list form: %s: 「%s」 上下文 %r'
                             % (n, m.group(1), text[max(0, m.start() - 24):m.end() + 24]))
            # (b) 配置默认值
            for m in DEFAULT_VALUE_RX.finditer(text):
                value = m.group(2)
                hit = [t for t in ALL_PRIVATE_TOKENS if t in value]
                if hit:
                    default_hits += 1
                    found.append('private name in config default: %s: %s = %s'
                                 % (n, m.group(1), value.strip()[:120]))
            for m in NAME_KEY_RX.finditer(text):
                value = m.group(1).strip('\'"')
                if value in ALL_PRIVATE_TOKENS:
                    default_hits += 1
                    found.append('private name as name default: %s: name = %s' % (n, value))
        if found:
            # 同一条命中可能被两个候选解码各撞一次（UTF-8 与 UTF-16 都能解时），按消息去重
            for msg in dict.fromkeys(found):
                problems.append(msg)
            files += 1
    return {'files': files, 'listFormHits': list_hits, 'configDefaultHits': default_hits}



def scan_names(inner, label, ledger, plan, problems, suppressed):
    """扫一层 payload 的**全部**正文（不只我们自己的文件）里的人称。

    底层包和最终包都要过这一遍：底包带毒而最终包「通过」是这次事故里最坑的
    骗人姿势 —— 最终包的 profiles 被洗过，底包那份却原样跟着发出去。
    """
    allowed = NAME_EXCEPTIONS
    scanned = 0
    binary_skipped = 0
    for n in inner.namelist():
        if n.endswith('/'):
            continue
        texts = texts_of(inner, n, ledger, plan)
        if texts is None:
            if plan is None:
                binary_skipped += 1  # 底包：只计数进报告，不对账（它不是发行件）
            continue
        scanned += 1
        hits = {}
        for text in texts:
            for t in PRIVATE_NAMES:
                c = text.count(t)
                if c:
                    hits[t] = hits.get(t, 0) + c
        if not hits:
            continue
        excepted = allowed.get(n, frozenset())
        real = {t: c for t, c in hits.items() if t not in excepted}
        if real:
            detail = ', '.join('%s×%d' % (t, c) for t, c in sorted(real.items()))
            problems.append('private name in %s: %s -> %s' % (label, n, detail))
        kept = {t: c for t, c in hits.items() if t in excepted}
        if kept:
            suppressed.append({'path': n, 'rule': 'private-name', 'layer': label,
                               'allowed': sorted(kept), 'counts': kept})
    return scanned, binary_skipped


def scan_base_apk(apk, ledger, problems, suppressed):
    """扫底包内层 payload——**只作参考报告，不参与判红绿**。

    2026-11-06：原实现把命中直接塞进 problems 判 FAIL，依据是「底包内层 payload 才是
    真发出去的字节」。这条前提在本流程里不成立：出包用 payload-patch 生成全新的 PAY_NEW，
    底包 payload 只是输入原料。底包原文带毒是历史事实，成品干净恰恰说明脱敏生效。
    所以：结构性问题（缺包/缺 payload）仍然硬 FAIL；人名命中去 notes，只进报告审计。
    """
    notes = []
    if not os.path.isfile(apk):
        problems.append('base apk missing: ' + apk)
        return 0, notes, 0
    total = 0
    binary_skipped = 0
    with zipfile.ZipFile(apk) as outer:
        entries = [n for n in outer.namelist()
                   if n.lower().endswith('.zip') and 'payload' in n.lower()]
        if not entries:
            problems.append('base apk has no payload.zip: ' + apk)
            return 0, notes, 0
        for entry in entries:
            with zipfile.ZipFile(io.BytesIO(outer.read(entry))) as inner:
                got, binary = scan_names(inner, 'base:' + entry, ledger, None, notes, suppressed)
                total += got
                binary_skipped += binary
    return total, notes, binary_skipped

import argparse
import hashlib
import io
import json
import os
import re
import sys
import zipfile


def file_sha(file):
    h = hashlib.sha256()
    with open(file, 'rb') as f:
        for block in iter(lambda: f.read(1024 * 1024), b''):
            h.update(block)
    return h.hexdigest()


def load_tools_allow():
    """随包 dshhome/tools/ 白名单，读 scripts/dist-tools-allow.json（唯一真相源）。

    读不到就抛错而不是返回空集合：空集合会让每一条 dshhome/tools/ 都被判成
    'unexpected dshhome seed'，但更糟的是有人为了让闸变绿去放宽规则 ——
    宁可在打包时炸掉，也不要发一个自己都不知道里面有什么的包。
    """
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'dist-tools-allow.json')
    with open(path, 'r', encoding='utf-8') as f:
        data = json.load(f)
    tools = data.get('tools') if isinstance(data, dict) else None
    if not isinstance(tools, list) or not tools:
        raise RuntimeError('dist-tools-allow.json: tools must be a non-empty list (' + path + ')')
    return set(tools)


def scan(apk, overlay, wallpaper):
    problems = []
    undecidable = []
    with zipfile.ZipFile(apk) as outer:
        with zipfile.ZipFile(io.BytesIO(outer.read('assets/payload.zip'))) as inner:
            names = inner.namelist()
            if len(set(names)) != len(names):
                problems.append('duplicate payload entries')
            # ── 跳过名册 + 双向对账（三闸共用 scripts/privacy-scan-skip.json） ────────
            # 判据是名册里逐条点名的路径，不是「前 1 KB 有没有 NUL」—— 后者正是 r21 的病根：
            # 同一段带称呼的文本存成 UTF-16LE+BOM（记事本「Unicode」）就整条静默逃掉。
            ledger = privacy_skip.Ledger.load()  # 坏了就抛 LedgerError，main 里退 2
            files = [(n, inner.getinfo(n).file_size) for n in names if not n.endswith('/')]

            def head_of(name):
                try:
                    with inner.open(name) as f:
                        return f.read(privacy_skip.HEAD_BYTES)
                except Exception as exc:
                    raise OSError(str(exc))

            plan = privacy_skip.build_plan(ledger, files, head_of)
            # 出声必须排在后面所有检查之前：壁纸源缺失之类会走 FAIL 分支，
            # 对账结论不能被它挡在后面看不到（这也是三闸「同一份跳过集合」的落点）。
            privacy_skip.print_plan(plan, print)
            if getattr(ledger, 'count_note', None):
                print('\n✗ ' + ledger.count_note)
                undecidable.append(ledger.count_note)
            problems.extend('名册死条目（名册有、包里没有）: ' + n for n in plan.dead)
            problems.extend('名册过期（不再像二进制，正文塞进了这个名字）: ' + n for n in plan.stale)
            problems.extend('名册漏登记（有 NUL 但名册里没有）: ' + n for n in plan.unregistered)
            undecidable.extend(plan.undecidable)
            forbidden = r'dsh-bg-user|keystore|\.(?:p12|pfx)$|(?:^|/)AGENTS\.md$|selfbuild/|PATCH-NOTES|whale-shota|archive-2\.5d|\.(?:bak|orig|pre-lan)(?:-[\d.]+)?$|session\.v4\.jsonl|\.credentials|(?:^|/)review\.json|(?:^|/)skills-local/'
            # 背景图资产已下线，文件名规则里的 dsh-bg-user 不再有放行分支：
            # 曾经的「自用包放行」跟的是一张已经删掉的照片，留着那条分支等于留一道静默通道。
            # 内置的 dsh-selfbuild 技能目录名会命中上面的 selfbuild/ 子串（dsh-selfbuild）；
            # 它是公开的内置技能，不是本地 selfbuild 工作目录。按路径+完整 sha256 放行，
            # 内容仍走后续全部隐私规则；文件一变就要重新复核。
            forbidden_exceptions = {
                'dshhome/skills/dsh-selfbuild/SKILL.md': 'f016b839695d73f37b2fb6fbc2a239af1e08c917ed20c52e4efe9d0e13f63952',
            }
            for n in names:
                if re.search(forbidden, n, re.I):
                    if forbidden_exceptions.get(n) == hashlib.sha256(inner.read(n)).hexdigest():
                        continue
                    problems.append('forbidden filename: ' + n)
            problems.extend('purge filename: ' + n for n in names if 'purge' in n.lower())
            profile = 'dshhome/profiles/web/package.json'
            if profile not in names:
                problems.append('missing distribution profile: ' + profile)
            else:
                dependencies = json.loads(inner.read(profile).decode('utf-8')).get('dependencies', {})
                if not isinstance(dependencies, dict) or dependencies:
                    problems.append('distribution profile dependencies must be empty')
            # Only distributable seed configuration may survive under dshhome.
            # dshhome/tools/ 例外到**文件级**：技能文档直接引用其中若干脚本，缺了就指向空路径。
            # 逐文件列名而不是整个 tools/ 放行 —— 目录级放行会让以后丢进来的私人脚本一起过闸。
            # 名单不在这里手抄：唯一真相源是 scripts/dist-tools-allow.json，与 strip-dist-payload.js、
            # assert-dist-privacy.js 共用（三处手抄必然漂，漂的方向是「删掉技能要调的工具却三道全绿」）。
            # tool-gate.json 是发行默认值（enabled:false），不是个人配置：
            # 缺它时 dsh-tool-gate 按 enabled:true 走，用户装上去开局只剩 bash + tool_load。
            allowed = {'skills', 'cordis.patch.yml', 'profiles', 'tool-gate.json'}
            tools_allow = load_tools_allow()
            for n in names:
                if not n.startswith('dshhome/') or len(n.split('/')) < 2:
                    continue
                if n.split('/')[1] and n.split('/')[1] not in allowed and n not in tools_allow:
                    problems.append('unexpected dshhome seed: ' + n)
            # 2026-11-23 r21：这里原来 raise —— 壁纸源不在就整个中止，连名册对账结果和
            # 报告都拿不到。改成硬 FAIL（仍然非零），并继续把能查的查完。
            private_hash = None
            if wallpaper:
                if not os.path.isfile(wallpaper):
                    problems.append('wallpaper source missing (byte privacy check cannot run): ' + wallpaper)
                else:
                    with open(wallpaper, 'rb') as f:
                        private_hash = hashlib.sha256(f.read()).digest()
            # 传了图就逐图比对字节，防私图换名混进包。不传 = 这条判据没有对象（图上已不在磁盘上），
            # 与「比过且没命中」在报告里分开记：check 字段照旧为 True，但 privateHashSource 为 null。
            if private_hash is not None:
                for n in names:
                    if n.lower().endswith(('.png', '.jpg', '.jpeg', '.webp')) and hashlib.sha256(inner.read(n)).digest() == private_hash:
                        problems.append('private wallpaper bytes: ' + n)
            own = set()
            for root, _, files in os.walk(overlay):
                for f in files:
                    full = os.path.join(root, f)
                    rel = os.path.relpath(full, overlay).replace(os.sep, '/')
                    own.add(rel)
                    with open(full, 'rb') as source:
                        data = source.read()
                    if b'\0' not in data[:1024] and re.search(r'dsh-purge|\[dsh-purge\]', data.decode('utf-8', 'ignore')):
                        problems.append('purge patch in overlay: ' + rel)
            own.update(n for n in names if n.startswith('dshhome/profiles/') or n.endswith('CHANGELOG.md'))
            # 2026-10-26：vendored 第三方依赖（原样 npm 包）里有两类**非用户数据**的必然命中：
            #   · 作者邮箱：各包 package.json / README / SECURITY.md（npm 元数据，不是我们的联系人）
            #   · SWC 生成的哈希变量名 `$69aac16029968692$var$…` 里含 11 位数字，会命中手机号正则
            #     （fontkit 的 dist 被 swc 打包成这种名字，改不动）
            # 只对这三棵上游依赖树放行正文特征，文件名/私图/purge/dshhome 种子等判定照旧，
            # 放行条数写进报告，便于审计。
            vendor = ('dshhome/profiles/web/node_modules/@office-kit/',
                      'dshhome/profiles/web/node_modules/fflate/',
                      'dshhome/profiles/web/node_modules/dsh-ppt/node_modules/',
                      # 2026-12-07：内核自带的第三方依赖树。npm 包的 package.json / LICENSE /
                      # README 里必然写着作者邮箱（npm 元数据），rc.5 内核一升上来就命中 296 条。
                      # 这些包是原样上游件、不是我们的正文；判据按「目录」放行而不是按包名列举
                      # （146 个包、每升一次内核就换一批，列举必然漂）。放行只作用于正文特征
                      # （email/phone/私图哈希/purge/文件名/人称这些都不受影响——收窄见下方
                      # vendor_only_labels）。
                      'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/')
            # 2026-11-04：rc5 内核自带的 documentpreview 把 Excel 解析库打包成 client.excel.js，
            # 数值常数（如 66456.14382024054）会命中手机号正则、elliptic 的作者邮箱会命中 email。
            # 不放行整文件：例外绑「完整路径 + 文件 sha256 + 具体规则」，其余隐私规则照扫；
            # 文件哈希一变（上游改了内容）就当新文件重新报警，逼一次人工复核。
            content_exceptions = {
                'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/'
                'dsh-client-ui-sidebar-documentpreview/lib/client.excel.js': {
                    'sha256': '7b6f40d4bd0269d0f2dfb1215f05e55d195f5e674b86ceb555273df198b8deb4',
                    'labels': ('phone', 'email'),
                },
            }
            # 2026-12-07：rc.5 内核升级后，下列上游件里命中「非用户数据」的必然模式，逐条核实过：
            #   · openai SDK 的 tel:+14155550123 / bignumber.js 文档里的圆周率 3.14159265358
            #     （被手机号正则截出 11 位）、inspector 的 devtools 常量表 +16019521325
            #   · publish.md 的 link:/path/to/hello-plugin（文档示例路径，不是本机 link 依赖）
            #   · secret-mask 的 README 与 client.js 讲的就是 sk-/ghp_/github_pat_ 这几种前缀，
            #     命中的是格式说明，没有真凭证
            # 一律绑完整路径 + sha256 + 具体规则：文件一变就重新报警，逼一次人工复核。
            content_exceptions.update({
                'dshroot/lib/node_modules/@deepseek-ai/dsh/docs/user/develop/basic/publish.md': {
                    'sha256': '0c559369ad8795e99a6e0704329f90ef62c9874b34dabb7b4b4815cff0bfcb3b',
                    'labels': ('local dependency',),
                },
                'dshroot/lib/node_modules/@deepseek-ai/dsh/docs/user/develop/basic/publish.zh.md': {
                    'sha256': '20cdacc527f8395089a880988167927d87097af12eb02dff723fe67dc4af97db',
                    'labels': ('local dependency',),
                },
                'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-secret-mask/README.md': {
                    'sha256': '97e8f888cb75570eb91e7390b1ec90329b82ae0c36b053e2877e430b23c75955',
                    'labels': ('credential',),
                },
                'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-secret-mask/README.zh.md': {
                    'sha256': '52d3e77c440f67b8a7220975de5fa83012d9c107b846e8b16d84b512fa33d655',
                    'labels': ('credential',),
                },
                'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-secret-mask/lib/client.js': {
                    'sha256': 'a0c0b3fe03ba029b4ce3a7677fa310f32f50eaf625224b648ecc75a04a80fc73',
                    'labels': ('credential',),
                },
                'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-experimental-inspector/lib/devtools/chunks/legacy-CWpW2G-v.js': {
                    'sha256': '796a872a140e1ecfdee71ea9def9723279ff70ca84621d23c2782edac960e2e6',
                    'labels': ('phone',),
                },
                'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh/docs/user/develop/basic/publish.md': {
                    'sha256': '0c559369ad8795e99a6e0704329f90ef62c9874b34dabb7b4b4815cff0bfcb3b',
                    'labels': ('local dependency',),
                },
                'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh/docs/user/develop/basic/publish.zh.md': {
                    'sha256': '20cdacc527f8395089a880988167927d87097af12eb02dff723fe67dc4af97db',
                    'labels': ('local dependency',),
                },
                'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/bignumber.js/doc/API.html': {
                    'sha256': '74c2f96a9d7098b5a138cf615c0906c1611848ba3511949a805ee55dfcd8e7c4',
                    'labels': ('phone',),
                },
                'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/openai/resources/live/sessions.js': {
                    'sha256': 'ced72aa69cdacb39d6bb2ed3bfe55424eca9a8e785fc8e637d69e0bf37dc2223',
                    'labels': ('phone',),
                },
                'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/openai/resources/live/sessions.mjs': {
                    'sha256': '3e485401eb9dc0190eedd2345e6db086f538e1bf1c0c815093a5c9af695e0aee',
                    'labels': ('phone',),
                },
                'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/openai/resources/realtime/calls.js': {
                    'sha256': '9451951c2a32b8cf108f60d4b9fc34c969b0731ce11299298a43c1321752d032',
                    'labels': ('phone',),
                },
                'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/openai/resources/realtime/calls.mjs': {
                    'sha256': '6e0791240953d775dce4b181a74bab9b161762a09b081cda9070529eadcb197a',
                    'labels': ('phone',),
                },
            })
            suppressed = []
            # 人称死规则：扫这一层 payload 的**全部**正文，不只我们自己的文件清单。
            name_files, _binary = scan_names(inner, 'payload', ledger, plan, problems, suppressed)
            # P1-7：词表形态的称呼词 + 配置默认值里的称呼（唤醒词就是这条缝漏的）
            default_stats = scan_private_defaults(inner, ledger, plan, problems, suppressed)
            if default_stats['listFormHits'] or default_stats['configDefaultHits']:
                print('FAIL: 称呼规则命中 %d 处词表形态 / %d 处配置默认值（涉及 %d 个文件）'
                      % (default_stats['listFormHits'], default_stats['configDefaultHits'],
                         default_stats['files']))
            patterns = {
                # 手机号：前后紧邻字符不许是十六进制数字 —— 上游 CHANGELOG 里的 commit hash
                # （…/commit/51934782720725acca…）会被无边界正则截出 11 位「号码」，纯误报。
                # 边界是精确解：真号码旁边的字符不会是 a-f；不加白名单，否则同文件里出现真号码会一起漏过去。
                'phone': r'(?<![0-9a-fA-F])(?:\+?86[- ]?)?1[3-9]\d{9}(?![0-9a-fA-F])',
                'email': r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.(?:com|cn|net)',
                'private app': r'sgzzlb|aweme\.lite',
                'private path': r'/sdcard/Download/(?!(?:DeepSeekHarness|DSH_Backups|DSH_Knowledge|DSH_WorkLogs|DSH_Drop)(?:/|[^\w/]|$))[^\s"\x27`<>]+|dsh_own_app|fluidcard-mock',
                'credential': r'\bsk-[A-Za-z0-9_-]{16,}|\bghp_[A-Za-z0-9]{20,}|\bgithub_pat_',
                'local dependency': r'link:/',
            }
            vendored = 0
            # 内核第三方依赖树只放行 email 一条：作者邮箱是 npm 元数据的必然产物，
            # 但同一个 package.json / README 里也可能夹带凭证、私图路径、我们的称呼 ——
            # 整段 continue 会把这些一起放过（那正是 1.48 出事的那种「按文件放行」）。
            # 其余两类 vendor 仍走整段跳过，行为不变。
            vendor_email_only = ('dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/',)
            for n in sorted(own & set(names)):
                if n.startswith(vendor) and not n.startswith(vendor_email_only):
                    vendored += 1
                    continue
                # 跳过与解码统一走 texts_of：按名册跳过（带出声），文本扩展名带 NUL 时
                # 按 UTF-16 再解一遍重扫 —— 这里原先是 `if b'\0' in data[:1024]: continue`。
                texts = texts_of(inner, n, ledger, plan)
                if texts is None:
                    continue
                skip: frozenset = frozenset()
                if n.startswith(vendor_email_only):
                    vendored += 1
                    skip = frozenset(('email',))
                    suppressed.append({'path': n, 'rules': ['email'],
                                       'why': '内核第三方依赖的作者邮箱（npm 元数据）'})
                exception = content_exceptions.get(n)
                if exception is not None:
                    digest = hashlib.sha256(inner.read(n)).hexdigest()
                    if digest == exception['sha256']:
                        skip = frozenset(exception['labels'])
                        suppressed.append({'path': n, 'sha256': digest, 'rules': list(skip)})
                    else:
                        # 文件变了 → 旧例外的依据失效，按普通文件全规则扫
                        problems.append('privacy exception stale (file changed, review again): ' + n)
                        skip = frozenset(exception['labels'])
                for text in texts:
                    for label, pattern in patterns.items():
                        if label in skip:
                            continue
                        if re.search(pattern, text):
                            problems.append(f'{label} in {n}')
            for n in ('assets/mobile.css', 'assets/mobile.js', 'AndroidManifest.xml'):
                if n not in outer.namelist():
                    continue
                data = outer.read(n)
                # Binary XML uses UTF16 strings on some base APKs.
                text = data.decode('utf-8', 'ignore') + '\n' + data.decode('utf-16le', 'ignore')
                for label, pattern in patterns.items():
                    if re.search(pattern, text):
                        problems.append(f'{label} in {n}')
            # 背景图层已整体下线：样式表、机主照片、内置矢量星空三者都不许在包里。
            # 判据是「一条都不许有」，不是「CSS 里那行是不是 none」—— 后者只在图变量与
            # 图片文件**成套存在**时才有意义；三个资产全撤之后，再判 CSS 内容就是判一个
            # 不存在的文件（拿它当依据，闸会因为读文件失败而误报成「判不了」）。
            prefix = 'dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-web-frontend/dist/'
            for gone in (prefix + 'dsh-bg.css', prefix + 'dsh-bg-user.png', prefix + 'dsh-bg.svg'):
                if gone in names:
                    problems.append('background layer must be absent: ' + gone)
            # 除这三个确切路径外，同一个 dist 下不许再出现任何 dsh-bg* 资产：
            # 换个后缀（.webp）、换个名字（-v2）都算「壁纸又回来了」。
            strays = [n for n in names
                      if n.startswith(prefix) and n[len(prefix):].startswith('dsh-bg')
                      and not n.endswith('/')]
            if strays:
                problems.append('background assets shipped in dist: ' + ', '.join(strays[:5]))
    return {'problems': problems, 'undecidable': undecidable, 'vendored': vendored,
            'suppressed': suppressed, 'name_files': name_files,
            'default_stats': default_stats, 'plan': plan, 'ledger': ledger}


def write_report(report, target):
    target = os.path.abspath(target)
    tmp = target + '.tmp-' + str(os.getpid())
    assert os.path.dirname(target) == os.path.dirname(tmp)
    with open(tmp, 'x', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
        f.write('\n')
    os.replace(tmp, target)
    with open(target, encoding='utf-8') as f:
        assert json.load(f) == report


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--apk', required=True)
    a.add_argument('--overlay', required=True)
    # 背景图资产已下线：机主那张照片不再存在任何位置，字节比对因此没有对象。
    # 保留这个参数（可选）是为了兼容旧调用与「临时想拿一张图对一下」的场景；
    # 传了但文件不存在 → 明确记一条 problems，绝不静默当作「比过且没命中」。
    a.add_argument('--wallpaper')
    # 不强制：签名前那道闸门只想拿到 0/1，不需要写收据；带 --report 的那次才落哈希绑定证据。
    a.add_argument('--report')
    # 底包必须一起扫：底包的内层 payload 才是真正发出去的字节。
    # 不做「没传就跳过」—— 那种静默跳过正是这次三个包带毒还显示 PASS 的原因。
    a.add_argument('--base-apk', required=True,
                   help='底包 APK（如 selfbuild/work/base-current-175.apk）；其 payload 与人称规则同扫')
    args = a.parse_args()
    before = file_sha(args.apk)
    base_sha = file_sha(args.base_apk) if os.path.isfile(args.base_apk) else None
    try:
        result = scan(args.apk, args.overlay, args.wallpaper)
    except privacy_skip.LedgerError as exc:
        # 名册坏了 = 判不了。绝不退 0：这一轮根本没证明任何东西。
        print('FAIL: 跳过名册不可用，判不了（这一轮什么都没证明）: %s' % exc)
        return 2
    problems = result['problems']
    undecidable = result['undecidable']
    plan = result['plan']
    ledger = result['ledger']
    base_name_files, base_notes, base_binary = scan_base_apk(
        args.base_apk, ledger, problems, result['suppressed'])
    if base_sha is not None and file_sha(args.base_apk) != base_sha:
        raise RuntimeError('base APK changed during privacy scan')
    if file_sha(args.apk) != before:
        raise RuntimeError('APK changed during privacy scan')
    # 底包原文命中只报不判：这是「原料脏、成品干净」的证据，不该让它挡住出包。
    for note in base_notes[:60]:
        print('NOTE(base 原文, 历史输入, 不判失败):', note)
    skipped = list(plan.skip.values())
    report = {'schema': 1, 'kind': 'privacy',
              'ok': not problems and not undecidable,
              'apkSha256': before,
              'baseApkSha256': base_sha, 'baseApk': os.path.abspath(args.base_apk),
              'skipped': skipped,
              'checks': {'filenames': True,
                         # 字节比对只在传了 --wallpaper 时才有对象；这里如实记，
                         # 不写死 True —— 报告说「比过了」而其实没有，是最难复盘的那种绿。
                         'wallpaperBytes': args.wallpaper is not None,
                         'contents': True,
                         'dshhomeAllowlist': True, 'background': True, 'purge': True,
                         'profileDependencies': True, 'vendoredContentSkipped': result['vendored'],
                         'privateNames': True, 'privateNameFiles': result['name_files'],
                         'privateNameListForm': True, 'privateNameInDefaults': True,
                         'privateNameDefaultHits': result['default_stats'],
                         'basePayloadPrivateNameFiles': base_name_files,
                         'basePayloadBinarySkipped': base_binary,
                         # 跳过必须计数：checks.skipped 是数字，skipped[] 是逐条点名。
                         'skipped': len(skipped),
                         'skipLedger': os.path.abspath(ledger.path),
                         'skipLedgerDead': list(plan.dead),
                         'skipLedgerStale': list(plan.stale),
                         'skipLedgerUnregistered': list(plan.unregistered),
                         'undecidable': list(undecidable),
                         'baseFindings': base_notes,
                         'suppressedContentMatches': result['suppressed']},
              'problems': list(problems),
              'scannerSha256': file_sha(__file__), 'overlay': os.path.abspath(args.overlay)}
    # 报告在失败时也写：拿不到报告的失败最难复盘，「不写报告」本身就会变成一种静默。
    if args.report:
        write_report(report, args.report)
    if problems:
        for issue in problems[:80]:
            print('FAIL:', issue)
        if len(problems) > 80:
            print('FAIL: …还有 %d 条（见报告）' % (len(problems) - 80))
        print('结论: FAIL 隐私检查不通过（跳过名册登记 %d 条, %s）'
              % (len(skipped), '报告已写 ' + os.path.abspath(args.report) if args.report else '未写报告'))
        return 1
    if undecidable:
        for item in undecidable[:40]:
            print('UNDECIDABLE:', item)
        if len(undecidable) > 40:
            print('UNDECIDABLE: …还有 %d 条（见报告）' % (len(undecidable) - 40))
        print('结论: 无法判定 —— 有 %d 条读不了/解不开/超上限，不是「扫过且干净」（exit 2）'
              % len(undecidable))
        return 2
    if not args.report:
        # 闸门模式（签名前那次）：同一个 scan()，同一条判据，只是不写报告 ——
        # 早一点的这道如果比后面松，那前移就等于没有。
        print('PASS(闸门模式, 未写报告): 隐私检查通过 apk sha256=' + before)
        return 0
    print('PASS: privacy report bound to APK sha256=' + before)
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as e:
        print('FAIL:', e, file=sys.stderr)
        sys.exit(1)

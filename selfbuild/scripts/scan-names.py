# -*- coding: utf-8 -*-
"""隐私硬卡口：payload 里不许出现私人名字/称呼。命中就非零退出，不许签。

为什么它必须存在（1.48/code296 事故）：
  sanitize 只认四个唤醒词，`哥`-class 称呼（哥的/哥定/告诉哥…）既不被它修、
  也不被任何现有门禁发现 —— 296 就是这么带着 27 处称呼出去的。

规则：
  硬失败: 带逗号的称呼词、私人全名                ← 带逗号的是唤醒词写法，全名直接就是人名
  硬失败: 称呼词组（哥的/哥定/告诉哥/我哥/弟弟 …）  ← 单看都像普通中文，发出去就是私事
  硬失败: 裸「哥」单字                             ← 先剔国名/货币名（墨西哥比索…）
  只报告: 称呼词的其余出现                         ← 同时是普通中文词（普通视觉词）

两个坑记在这：
  1. **别按「整份文件白名单」放行**。1.48 那版是 `dsh-android-console/lib/client.js` 被整体换成
     "本机版"，把带称呼的 `wake_words` 默认值带了进来——同一文件里其余 3 万行都是干净的，
     文件级放行会连这种夹带一起放过。
  2. 裸「哥」的放行必须是**路径 + 词双条件**（见 ALLOW）。只按词放行，等于这个字在所有文件里
     都不再报警；只按路径放行，等于那几份文件里的私人称呼也不再报警。两个都做过，都错。

2026-11-23 r21 补的第三个坑（跳过从「按内容」改成「按名册」）：
  原来这里用 `b'\0' in data[:1024]` 判二进制，判到就 continue —— 不计数、不点名、不影响退出码。
  同一段写着称呼的文本改存成「Unicode」（UTF-16LE+BOM，记事本默认形态），这道闸就当二进制放过。
  现在跳过只认 scripts/privacy-scan-skip.json 里逐条点名的路径（三闸共用一份），
  跳过的每条都点名；名册与包双向对账，对不上就红；文本扩展名哪怕带 NUL 也按 UTF-16 再解一遍重扫，
  解不开 → 判不了（exit 2）。读不了 / 真超上限同样退 2 —— 零目标从来不是「通过」。

用法:
  python3 scan-names.py <payload.zip | 已签名.apk | 解开的 payload 目录>
退出码: 0 = 干净；1 = 命中硬规则 / 名册对账不通过；2 = 输入坏了、名册坏了、
        读不了/解不开/超上限，或压根没有可扫的正文（零条目不构成通过）
"""
import io
import os
import re
import sys
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import privacy_skip  # noqa: E402  （跳过名册的唯一判据，三闸共用）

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
PRIVATE = tuple(_NAME_POLICY.get('private', []))
BOUNDED = tuple(_NAME_POLICY.get('bounded', []))
_EXEMPTED = {w for vals in (_NAME_POLICY.get('exceptions') or {}).values() for w in vals}
# 硬失败：带逗号的是唤醒词写法；全名直接就是人名（古典词例外不按裸词判）。
HARD = tuple(w + ',' for w in BOUNDED) + tuple(w for w in PRIVATE if w not in _EXEMPTED)
# 称呼/自称：单看任何一个都像普通中文，但出现在要发出去的包里就是私事外泄
HARD_PHRASES = ('哥的', '哥定', '哥说', '哥要', '哥让', '哥用', '哥给', '哥在', '哥帮',
                '问哥', '找哥', '帮哥', '告诉哥', '我哥', '咱哥', '哥哥', '弟弟')
# 裸「哥」：国名/货币名里天然带这个字（墨西哥比索、安哥拉宽扎、多巴哥元…）
BARE = '哥'
# 2026-11-07 修：原版紧邻写法漏掉「摩洛哥」「墨西哥」这类中间夹字的情况；
# 现在按整词写死。误报是卡口的慢性毒，一旦咬过好人，下一次真命中也会被当成噪音放过。
NOISE_RE = re.compile(r'(?:安哥拉|摩洛哥|墨西哥|多巴哥|托貝哥|托贝哥|哥(?:倫|伦|斯|斯大|斯达|得))')
# 裸「哥」放行表：(路径正则, 词, 为什么) —— 双条件，命中路径**且**命中该词才放行。
ALLOW = (
    (r'^dshhome/skills/dsh-zhanbu/data/jinsuo\.json$', '哥', '金锁数据：单个汉字是数据本身，不是人称'),
    (r'^dshhome/skills/dsh-zhanbu/data/strokes\.json$', '哥', '笔画表：码表内容，不是人称'),
    (r'(?:^|/)lib/client\.excel\.js$', '哥', '货币/地区名 + 内嵌 CJK 字表'),
    (r'(?:^|/)npm/node_modules/iconv-lite/encodings/', '哥', '整张 CJK 转码表'),
)
SOFT = BOUNDED
CTX = 60
ALLOW_USED = {}


def allow_reason(name, word, hits=1):
    """路径 + 词双条件。命中返回原因（并记一次使用），否则 None。

    hits 只用于汇报「豁免了几处」，不影响判定：一个文件被放行就是整份被放行。
    """
    for rx, w, why in ALLOW:
        if w == word and re.search(rx, name):
            files, occ = ALLOW_USED.get((rx, w), (0, 0))
            ALLOW_USED[(rx, w)] = (files + 1, occ + hits)
            return why
    return None


def entries_of(path):
    """把 zip / apk / 目录统一成 (label, [(name, size, reader, head_reader)])。

    目录模式是给「解开的 payload」用的：出包链上 assert 之后手上可能是 zip 也可能是目录，
    别为了接这个门禁去多打一个包。head_reader 只读前 1 KB —— 对账用，不是跳过判据。
    """
    if os.path.isdir(path):
        root = os.path.abspath(path)
        items = []

        def readers(full):
            def read():
                with open(full, 'rb') as f:
                    return f.read()

            def head():
                with open(full, 'rb') as f:
                    return f.read(privacy_skip.HEAD_BYTES)
            return read, head

        for dirpath, dirnames, filenames in os.walk(root):
            dirnames.sort()
            for fn in sorted(filenames):
                full = os.path.join(dirpath, fn)
                if not os.path.isfile(full) or os.path.islink(full):
                    continue
                rel = os.path.relpath(full, root).replace(os.sep, '/')
                read, head = readers(full)
                items.append((rel, os.path.getsize(full), read, head))
        return os.path.basename(root.rstrip('/')) or root, items

    outer = zipfile.ZipFile(path)
    if path.lower().endswith('.apk'):
        cand = [n for n in outer.namelist() if n.lower().endswith('.zip') and 'payload' in n.lower()]
        if not cand:
            raise SystemExit('✗ APK 里找不到 payload.zip: ' + path)
        buf = outer.read(cand[0])
        outer.close()
        outer = zipfile.ZipFile(io.BytesIO(buf))
        label = 'payload:' + cand[0]
    else:
        label = path.rsplit('/', 1)[-1]

    def readers(name):
        def read():
            return outer.read(name)

        def head():
            with outer.open(name) as f:
                return f.read(privacy_skip.HEAD_BYTES)
        return read, head

    items = []
    for info in outer.infolist():
        if info.is_dir():
            continue
        read, head = readers(info.filename)
        items.append((info.filename, info.file_size, read, head))
    return label, items


def main():
    if len(sys.argv) < 2:
        raise SystemExit('用法: python3 scan-names.py <payload.zip|apk|payload目录>')
    path = sys.argv[1]
    if not os.path.exists(path):
        raise SystemExit('✗ 输入不存在: ' + path)
    try:
        ledger = privacy_skip.Ledger.load()
    except privacy_skip.LedgerError as exc:
        print('✗ 跳过名册不可用，判不了（这一轮什么都没证明）：%s' % exc)
        print('\n结论: 无法判定 —— 名册读不了/结构不对（exit 2）')
        sys.exit(2)
    label, items = entries_of(path)
    names = [n for n, _, _, _ in items]
    hard_hits = []
    soft = {}
    scanned = 0
    exempt = 0
    undecidable = []

    # 文件名本身也不许带人名（有的人会拿人名命名文件）
    for n in names:
        for t in HARD:
            if t in n:
                hard_hits.append((n, 0, '文件名命中 %r' % t))

    # ── 跳过名册 + 双向对账（唯一判据是名册里的路径，不是 NUL） ──────────────
    sizes = {n: s for n, s, _, _ in items}
    heads = {}

    def head_of(name):
        if name not in heads:
            heads[name] = [i for i in items if i[0] == name][0][3]()
        return heads[name]

    plan = privacy_skip.build_plan(ledger, list(sizes.items()), head_of)
    undecidable.extend(plan.undecidable)
    if getattr(ledger, 'count_note', None):
        print('\n✗ ' + ledger.count_note)
        undecidable.append(ledger.count_note)
    privacy_skip.print_plan(plan, print)

    for n, size, reader, _head in items:
        if n in plan.skip:
            continue
        if size > ledger.max_scan_bytes:
            continue  # 已在 plan.undecidable 里点名
        # 2026-11-07 修：目录模式下会撞上不可读文件（payload/python 里的 .pyc 属主不同，
        # PermissionError 直接把整道门打成 traceback）。门禁不能因为一个坏文件就崩，
        # 但也不许静默跳过 —— 读不了就是判不了（exit 2），不装成熟视无睹。
        try:
            data = reader()
            texts = [data.decode('utf-8', 'ignore')]
            if privacy_skip.is_binary_head(data):
                if privacy_skip.ext_of(n) in ledger.text_exts:
                    # 文本扩展名却带 NUL：可能只是 UTF-16 存的。两个解码都扫，别漏。
                    texts = privacy_skip.decode_candidates(data)
                    if not texts:
                        undecidable.append('%s 是文本扩展名却解不开（UTF-8/UTF-16 都失败）' % n)
                        continue
                else:
                    continue  # 漏登记：已在 plan.unregistered 里点名
        except OSError as exc:
            undecidable.append('%s 读不了（%s）' % (n, exc.__class__.__name__))
            continue
        scanned += 1
        for text in texts:
            for t in HARD:
                if t in text:
                    for m in re.finditer(re.escape(t), text):
                        line = text.count('\n', 0, m.start()) + 1
                        seg = text[max(0, m.start() - CTX):m.end() + CTX].replace('\n', '⏎')
                        hard_hits.append((n, line, seg))
            # 称呼词组（子串即可，不适用任何放行 —— 这些词在任何文件里都是私事）
            for t in HARD_PHRASES:
                if t in text:
                    for m in re.finditer(re.escape(t), text):
                        line = text.count('\n', 0, m.start()) + 1
                        seg = text[max(0, m.start() - CTX):m.end() + CTX].replace('\n', '⏎')
                        hard_hits.append((n, line, '称呼词 %r …%s…' % (t, seg)))
            # 裸「哥」：先剔掉国名/货币名，再按单字判；放行看路径+词
            if BARE in text:
                left = NOISE_RE.sub('', text)
                if BARE in left:
                    if allow_reason(n, BARE, left.count(BARE)):
                        exempt += left.count(BARE)
                    else:
                        for m in re.finditer(BARE, left):
                            line = left.count('\n', 0, m.start()) + 1
                            seg = left[max(0, m.start() - CTX):m.start() + CTX].replace('\n', '⏎')
                            hard_hits.append((n, line, '裸「哥」 …%s…' % seg))
            for t in SOFT:
                c = text.count(t)
                if c:
                    soft.setdefault(n, {})[t] = c

    seen_line = set()
    uniq = []
    for n, line, seg in hard_hits:
        if line and seg.startswith('裸「哥」') and (n, line) in seen_line:
            continue
        if line:
            seen_line.add((n, line))
        uniq.append((n, line, seg))
    hard_hits = uniq

    print('\n扫描 %s：条目 %d，正文文件 %d（≤%d MB，按名册跳过 %d 个）'
          % (label, len(names), scanned, ledger.max_scan_bytes >> 20, len(plan.skip)))
    print('硬规则: %s' % ' | '.join(HARD))
    print('称呼词: %s' % ' | '.join(HARD_PHRASES))
    print('裸「哥」: 单字判（国名/货币名先剔；放行 %d 条路径+词白名单）' % len(ALLOW))
    if undecidable:
        print('\n✗ 判不了 %d 条（读不了 / 解不开 / 超上限且不在名册里 —— 不是放行，是没看）：'
              % len(undecidable))
        for n in undecidable[:20]:
            print('   %s' % n)
        if len(undecidable) > 20:
            print('   …还有 %d 条' % (len(undecidable) - 20))
    # 零条目/零正文不许判通过：这道闸的结论是「扫过的文件里没有私人称呼」，
    # 一份都没扫过时它什么都没证明。归零不是小概率事故 —— --payload 指到半截包、
    # 上游 extract 静默出空包、扫描被挪到 patch 之前，长出来都是这个样子。
    if not names:
        print('\n✗ 这个包里一条条目都没有 —— 没有任何东西被扫过，不能算通过')
        print('   常见原因：--payload 指到半截包/空包，或上游 extract 静默出了空包')
        print('\n结论: 无法判定 —— 条目为零，卡口没有作用对象（exit 2）')
        sys.exit(2)
    if scanned == 0:
        print('\n✗ 有条目 %d 个，但一条正文文件都没扫到（%d 个按名册跳过，%d 个判不了）'
              % (len(names), len(plan.skip), len(undecidable)))
        print('   卡口只对读成文本的文件下判断；正文为零说明包里没有可判的内容')
        print('\n结论: 无法判定 —— 正文文件为零，卡口没有作用对象（exit 2）')
        sys.exit(2)
    if undecidable:
        print('\n结论: 无法判定 —— 有 %d 条读不了/解不开/超上限，不是「扫过且干净」（exit 2）'
              % len(undecidable))
        sys.exit(2)
    if exempt:
        print('\n豁免 %d 处裸「哥」（路径+词双条件，逐条列出，别让它变成静默放过）：' % exempt)
        for (rx, w), (files, occ) in sorted(ALLOW_USED.items()):
            why = [x[2] for x in ALLOW if x[0] == rx and x[1] == w][0]
            print('   %-68s 裸「%s」 文件 %d 个 / %d 处  —— %s' % (rx, w, files, occ, why))
    unused = [(rx, w) for rx, w, _ in ALLOW if (rx, w) not in ALLOW_USED]
    if unused:
        print('\n! 白名单条目本轮没被触发（路径可能写错，或那些文件已经不放这个字了，别当它还有效）：')
        for rx, w in unused:
            print('   %s  裸「%s」' % (rx, w))
    if hard_hits:
        print('\n✗ 命中 %d 处 —— 不许签：' % len(hard_hits))
        for n, line, seg in hard_hits[:40]:
            print('   %s:%s  …%s…' % (n, line or '-', seg))
        if len(hard_hits) > 40:
            print('   …还有 %d 处' % (len(hard_hits) - 40))
    else:
        print('\n✓ 硬规则命中 0')
    if soft:
        print('\n（只报告，不判红：%d 个文件出现普通词形）' % len(soft))
        for n, c in soft.items():
            print('   %-100s %s' % (n, c))
    if plan.issues:
        print('\n✗ 名册对账不通过 %d 条（死条目 %d / 名册过期 %d / 漏登记 %d）—— 见上，'
              '跳过名册和包必须一一对上'
              % (len(plan.issues), len(plan.dead), len(plan.stale), len(plan.unregistered)))
    bad = bool(hard_hits or plan.issues)
    print('\n结论: %s' % ('FAIL 隐私硬伤，禁止出包' if bad else 'PASS 隐私卡口通过'))
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()

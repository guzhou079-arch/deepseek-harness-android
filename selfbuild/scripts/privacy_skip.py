#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""隐私闸共用的「跳过名册」—— 唯一判据是同目录的 privacy-scan-skip.json。

为什么要有这份东西（2026-11-23 r21）：
    三道闸（scan-names.py / scan-dist-privacy.py / assert-dist-privacy.js）原先都靠
    「前 1024 字节里有没有 NUL」判二进制，判到就 `continue` —— 不计数、不点名、不影响
    退出码。于是同一段写着私人称呼的文本，只要另存成「Unicode」（UTF-16LE+BOM，记事本
    「Unicode」的默认形态），三个闸一起把它当二进制放过，全绿出包。

现在的规矩：
    1. 跳过**只认名字**：名册里逐条点名的路径才许跳过（扩展名不是判据 —— 名字里到底
       有没有 NUL 是内容特征，不是文件身份）。
    2. 跳过必须出声：每个被跳过的条目进报告的 skipped[]（path/size/why），控制台逐条列。
    3. 名册与包双向对账：名册有包里没有 → 死条目；包里有 NUL 却没登记 → 漏登记；
       登记了但前 1 KB 已经没 NUL（正文塞进了这个文件名）→ 名册过期。三种都是红。
    4. 文本扩展名永远扫：带 NUL 就按 UTF-16 再解一遍；解不开 → 判不了（exit 2）。
       这条是为了「文本文件永远不许因为编码被跳过」。
    5. 读不了 / 真超上限 → 判不了（exit 2），绝不当 0 过。

读 1 KB 只用于对账，不是跳过判据：判据是名册里那条路径。这条区别很重要 ——
靠内容判跳过正是这次的事故，再拿内容当判据只是把同一个病换个位置。
"""

import json
import os

# 只给测试留的口子（口径同 DSH_DIST_PRIVACY_LISTS / DSH_DIST_TOOLS_ALLOW）：
# 造各种名册副本必须走 override，绝不在真文件上改来改去 —— 测试一崩，真名册就停在被改坏的状态。
ENV = 'DSH_PRIVACY_SKIP_PATH'
HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_PATH = os.path.join(HERE, 'privacy-scan-skip.json')
HEAD_BYTES = 1024


class LedgerError(Exception):
    """名册读不了 / 结构不对 —— 判不了（exit 2），不许当成 0 过。"""


def ext_of(name):
    """文件名的扩展名（小写，含点）。没有点 → ''；`.gitignore` 这种点开头算扩展名。"""
    base = name.rsplit('/', 1)[-1]
    if '.' not in base:
        return ''
    return '.' + base.rsplit('.', 1)[-1].lower()


def is_binary_head(head):
    return b'\0' in head[:HEAD_BYTES]


class Ledger(object):
    def __init__(self, path, entries, text_exts, max_scan_bytes):
        self.path = path
        self.entries = entries            # 有序 dict：path -> {'path','size','why'}
        self.text_exts = text_exts        # set，文本扩展名
        self.max_scan_bytes = max_scan_bytes

    @classmethod
    def load(cls, path=None):
        path = path or os.environ.get(ENV) or DEFAULT_PATH
        try:
            with open(path, 'r', encoding='utf-8') as f:
                data = json.load(f)
        except OSError as exc:
            raise LedgerError('名册读不了：%s（%s）' % (path, exc))
        except ValueError as exc:
            raise LedgerError('名册不是合法 JSON：%s（%s）' % (path, exc))
        if not isinstance(data, dict):
            raise LedgerError('名册顶层必须是对象：' + path)
        skipped = data.get('skipped')
        if not isinstance(skipped, list):
            raise LedgerError('名册要有 skipped 数组（逐条点名的跳过清单）：' + path)
        text_exts = data.get('textExtensions')
        if not isinstance(text_exts, dict) or not text_exts:
            raise LedgerError('名册要有非空的 textExtensions 对象（文本扩展名 → 说明）：' + path)
        max_bytes = data.get('maxScanBytes')
        if not isinstance(max_bytes, int) or isinstance(max_bytes, bool) or max_bytes < (1 << 20):
            raise LedgerError('名册要有 maxScanBytes（≥1 MB 的整数）：' + path)
        # _count 与清单对不上：清单本身还是可读的，所以不抛；但计数是证据的一部分，
        # 对不上就是判不了（exit 2）+ 明说，绝不「以数组为准，注释数字不管」。
        count_note = None
        count = data.get('_count')
        if count is not None and count != len(skipped):
            count_note = ('名册 _count=%r 与实际条数 %d 对不上（手改完忘了同步？）—— '
                          '计数和清单必须一起改，这一轮判不了：%s' % (count, len(skipped), path))
        entries = {}
        text_ext_set = set(k.lower() for k in text_exts)
        for i, item in enumerate(skipped):
            if not isinstance(item, dict):
                raise LedgerError('名册 skipped[%d] 必须是对象：%s' % (i, path))
            name = item.get('path')
            why = item.get('why')
            if not isinstance(name, str) or not name.strip():
                raise LedgerError('名册 skipped[%d] 缺 path：%s' % (i, path))
            if not isinstance(why, str) or not why.strip():
                raise LedgerError('名册条目缺 why（凭什么说它是二进制）：%s' % name)
            if name in entries:
                raise LedgerError('名册里重复登记同一个路径：%s' % name)
            ext = ext_of(name)
            if ext in text_ext_set:
                raise LedgerError('名册里登记了文本扩展名的文件（%s）—— 文本必须永远扫，'
                                  '这条登记会让正文被静默跳过' % name)
            entries[name] = {'path': name, 'size': item.get('size'), 'why': why}
        led = cls(path, entries, text_ext_set, max_bytes)
        led.count_note = count_note
        return led


class Plan(object):
    """一个 payload 的跳过计划 + 双向对账结果。"""

    def __init__(self, ledger):
        self.ledger = ledger
        self.skip = {}            # name -> {'path','size','why'}
        self.dead = []            # 名册死条目
        self.stale = []           # 名册过期
        self.unregistered = []    # 漏登记
        self.undecidable = []     # 判不了（exit 2）

    @property
    def issues(self):
        return list(self.dead) + list(self.stale) + list(self.unregistered)


def build_plan(ledger, items, head_of):
    """items: [(name, size)]；head_of(name) → 前 1 KB 字节（可能抛 OSError）。

    跳过只认名册里的路径。这里读 1 KB 只做两件事：
      · 登记说它是二进制，现在还是吗（没有 NUL 了 → 名册过期，红）；
      · 包里有 NUL 却没登记 → 漏登记（红）。
    """
    plan = Plan(ledger)
    present = {}
    for name, size in items:
        present[name] = size
    for name, entry in ledger.entries.items():
        if name not in present:
            plan.dead.append(name)
            continue
        try:
            head = head_of(name)
        except OSError as exc:
            plan.undecidable.append('%s 读不了（%s: %s）' % (name, exc.__class__.__name__, exc))
            continue
        if not is_binary_head(head):
            plan.stale.append(name)
        plan.skip[name] = {'path': name, 'size': present[name], 'why': entry['why']}
    for name, size in items:
        if name in plan.skip:
            continue
        if size > ledger.max_scan_bytes:
            plan.undecidable.append('%s 超过扫描上限 %d B 且不在名册里 —— 扫不了也判不了'
                                    % (name, ledger.max_scan_bytes))
            continue
        try:
            head = head_of(name)
        except OSError as exc:
            plan.undecidable.append('%s 读不了（%s: %s）' % (name, exc.__class__.__name__, exc))
            continue
        if is_binary_head(head) and ext_of(name) not in ledger.text_exts:
            plan.unregistered.append(name)
    return plan


def decode_candidates(data):
    """文本扩展名却带 NUL 时的候选解码。空列表 = 一个都解不开（判不了）。

    为什么要多解一遍：UTF-16LE+BOM 的文本文件前 1024 字节里必然有 NUL，
    只按 UTF-8 读会把它当二进制 —— 那正是这次要被堵死的缝。
    两个都扫而不是二选一：UTF-8 里夹一个 NUL 的文本同样要能抓出称呼。
    """
    out = []
    for enc in ('utf-8', 'utf-16'):
        try:
            out.append(data.decode(enc))
        except UnicodeError:
            pass
    if not out:
        for enc in ('utf-16-le', 'utf-16-be'):
            try:
                out.append(data.decode(enc))
                break
            except UnicodeError:
                pass
    return out


def print_plan(plan, printer):
    """把跳过清单和对账结果打到控制台（三闸口径一致，改文案三处一起改）。"""
    ledger = plan.ledger
    printer('· 按名册跳过 %d 个（名册 %s，判据是文件名不是 NUL；逐条点名见下）'
            % (len(plan.skip), ledger.path))
    for item in plan.skip.values():
        printer('   ↷ %s  %s B  —— %s' % (item['path'], item['size'], item['why']))
    if plan.dead:
        printer('\n✗ 名册死条目 %d 条（名册里有、包里没有 —— 这条登记已经不再保护任何东西）：'
                % len(plan.dead))
        for name in plan.dead:
            printer('   死条目 %s' % name)
    if plan.stale:
        printer('\n✗ 名册过期 %d 条（登记说它是二进制，但前 1 KB 已经没有 NUL；'
                '有人把正文塞进了这个文件名，按名册跳过等于没人看过它）：' % len(plan.stale))
        for name in plan.stale:
            printer('   名册过期 %s' % name)
    if plan.unregistered:
        printer('\n✗ 名册漏登记 %d 条（前 1 KB 有 NUL，但名册没登记这个文件 —— '
                '要么它该被扫，要么它该进名册）：' % len(plan.unregistered))
        for name in plan.unregistered:
            printer('   漏登记 %s' % name)

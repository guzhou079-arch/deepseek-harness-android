package com.deepseek.harness.platform;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 通知环形缓冲（t070）。与旧壳 AccessibilityService 里的 notifRing 同一份契约，
 * 但拆成纯 Java：NotificationListenerService 只负责把系统通知搬进来，路由只负责读。
 *
 * 契约：最多 50 条；seq 从 1 起单调递增、清空也不回退；条目固定 10 个字段
 * （seq/time/package/title/text/bigText/subText/ticker/category/ongoing）。
 * 读类路由在「通知使用权未授予 / 监听服务未连上」时统一返回 PERMISSION_DENIED
 * （旧壳把未订阅当空缓冲返回，新壳按 t065 §3.5 收窄，行为变更见报告）。
 */
public final class NotifyStore {

    public static final int MAX = 50;
    public static final long WAIT_MAX_MS = 60_000L;
    /** 与 NotifyArchive 一致的单字段上限：环形缓冲里存的是系统通知原文，不能无界。 */
    public static final int MAX_TITLE = 1024;
    public static final int MAX_TEXT = 65536;

    public static final class Entry {
        public final long seq;
        public final long time;
        public final String pkg;
        public final String title;
        public final String text;
        public final String bigText;
        public final String subText;
        public final String ticker;
        public final String category;
        public final boolean ongoing;

        Entry(long seq, long time, String pkg, String title, String text, String bigText,
              String subText, String ticker, String category, boolean ongoing) {
            this.seq = seq;
            this.time = time;
            this.pkg = pkg == null ? "" : pkg;
            this.title = clip(title, MAX_TITLE);
            this.text = clip(text, MAX_TEXT);
            this.bigText = clip(bigText, MAX_TEXT);
            this.subText = clip(subText, MAX_TITLE);
            this.ticker = clip(ticker, MAX_TITLE);
            this.category = category == null ? "" : category;
            this.ongoing = ongoing;
        }

        public Map<String, Object> toMap() {
            Map<String, Object> m = new LinkedHashMap<String, Object>();
            m.put("seq", Long.valueOf(seq));
            m.put("time", Long.valueOf(time));
            m.put("package", pkg);
            m.put("title", title);
            m.put("text", text);
            m.put("bigText", bigText);
            m.put("subText", subText);
            m.put("ticker", ticker);
            m.put("category", category);
            m.put("ongoing", Boolean.valueOf(ongoing));
            return m;
        }
    }

    private static String clip(String value, int max) {
        if (value == null) return "";
        return value.length() > max ? value.substring(0, max) : value;
    }

    public static final class Page {
        public final List<Entry> items;
        public final long seq;
        public final boolean timedOut;

        Page(List<Entry> items, long seq, boolean timedOut) {
            this.items = items;
            this.seq = seq;
            this.timedOut = timedOut;
        }
    }

    private final Object lock = new Object();
    private final ArrayList<Entry> ring = new ArrayList<Entry>();
    private long seq = 0L;
    private volatile boolean connected = false;

    /** NotificationListenerService.onListenerConnected / onListenerDisconnected 调。 */
    public void setConnected(boolean value) {
        connected = value;
        synchronized (lock) {
            lock.notifyAll();
        }
    }

    public boolean isConnected() {
        return connected;
    }

    /** 记录一条通知，返回新 seq。调用方（listener）负责填好系统字段，这里只做序号与环形裁剪。 */
    public long record(long time, String pkg, String title, String text, String bigText,
                       String subText, String ticker, String category, boolean ongoing) {
        synchronized (lock) {
            seq++;
            Entry e = new Entry(seq, time, pkg, title, text, bigText, subText, ticker, category, ongoing);
            ring.add(e);
            while (ring.size() > MAX) ring.remove(0);
            lock.notifyAll();
            return seq;
        }
    }

    private List<Entry> pickLocked(long since, int limit, String pkg, boolean clear) {
        List<Entry> picked = new ArrayList<Entry>();
        for (int i = 0; i < ring.size(); i++) {
            Entry e = ring.get(i);
            if (e.seq <= since) continue;
            if (pkg != null && pkg.length() > 0 && !pkg.equals(e.pkg)) continue;
            picked.add(e);
            if (picked.size() >= limit) break;
        }
        if (clear) ring.clear();
        return picked;
    }

    /** 读缓冲：seq > since、包名匹配、最多 limit 条；clear=true 读完清空整个缓冲。 */
    public Page pick(long since, int limit, String pkg, boolean clear) {
        if (limit <= 0) limit = 20;
        if (limit > MAX) limit = MAX;
        synchronized (lock) {
            List<Entry> items = pickLocked(since, limit, pkg, clear);
            return new Page(items, seq, false);
        }
    }

    /**
     * 长轮询：since 缺省（hasSince=false）= 只等「从现在起」的新条目；超时不算错误。
     * 阻塞当前桥连接线程，超时上限 60s（与旧壳一致）。
     */
    public Page waitFor(boolean hasSince, long since, long timeoutMs, String pkg) {
        if (timeoutMs <= 0) timeoutMs = 20_000L;
        if (timeoutMs > WAIT_MAX_MS) timeoutMs = WAIT_MAX_MS;
        long deadline = System.currentTimeMillis() + timeoutMs;
        synchronized (lock) {
            long from = hasSince ? since : seq;
            while (true) {
                List<Entry> picked = pickLocked(from, MAX, pkg, false);
                if (!picked.isEmpty()) return new Page(picked, seq, false);
                long remain = deadline - System.currentTimeMillis();
                if (remain <= 0) return new Page(new ArrayList<Entry>(), seq, true);
                try {
                    lock.wait(remain);
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                    return new Page(new ArrayList<Entry>(), seq, true);
                }
            }
        }
    }

    public int clear() {
        synchronized (lock) {
            int n = ring.size();
            ring.clear();
            return n;
        }
    }

    public long currentSeq() {
        synchronized (lock) {
            return seq;
        }
    }

    public int size() {
        synchronized (lock) {
            return ring.size();
        }
    }
}

package com.deepseek.harness.platform;

import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * CUA 快照账本（纯 Java，桌面单测可跑）。
 *
 * 每个窗口只保留最新一份快照；旧快照 id 在窗口被新读取替换、超过 TTL 或根本不存在时
 * 都应回 STALE_SNAPSHOT，让调用方重新读树，而不是拿旧元素 id 继续操作。历史表只用于
 * 给出更准确的过期原因，容量有界，不会无限增长。
 */
public final class CuaSnapshotStore {

    public static final long DEFAULT_TTL_MS = 30000L;
    public static final int HISTORY_LIMIT = 64;

    public static final class Snapshot {
        public final String id;
        public final long version;
        public final String windowId;
        public final String packageName;
        public final long createdAt;
        public final long expiresAt;
        public final String tree;
        public final int elementCount;
        public final boolean truncated;
        public final int maxElements;
        public final int maxDepth;
        public final boolean details;

        Snapshot(String id, long version, String windowId, String packageName, long createdAt, long expiresAt,
                 String tree, int elementCount, boolean truncated, int maxElements, int maxDepth, boolean details) {
            this.id = id;
            this.version = version;
            this.windowId = windowId;
            this.packageName = packageName;
            this.createdAt = createdAt;
            this.expiresAt = expiresAt;
            this.tree = tree;
            this.elementCount = elementCount;
            this.truncated = truncated;
            this.maxElements = maxElements;
            this.maxDepth = maxDepth;
            this.details = details;
        }

        public boolean expired(long now) {
            return now >= expiresAt;
        }
    }

    private final long ttlMs;
    private final LinkedHashMap<String, Snapshot> current = new LinkedHashMap<String, Snapshot>();
    private final LinkedHashMap<String, Snapshot> history = new LinkedHashMap<String, Snapshot>();
    private long version = 0;

    public CuaSnapshotStore(long ttlMs) {
        this.ttlMs = Math.max(1L, ttlMs);
    }

    public long ttlMs() {
        return ttlMs;
    }

    public synchronized Snapshot record(String windowId, String packageName, String tree, int elementCount,
                                        boolean truncated, int maxElements, int maxDepth, boolean details, long now) {
        prune(now);
        version++;
        Snapshot snapshot = new Snapshot("s" + version, version, windowId, packageName, now, now + ttlMs,
                tree == null ? "" : tree, elementCount, truncated, maxElements, maxDepth, details);
        current.put(windowId, snapshot);
        history.put(snapshot.id, snapshot);
        trimHistory();
        return snapshot;
    }

    /** 某窗口当前仍新鲜的快照；过期或不存在返回 null。 */
    public synchronized Snapshot current(String windowId, long now) {
        Snapshot snapshot = current.get(windowId);
        if (snapshot == null || snapshot.expired(now)) return null;
        return snapshot;
    }

    /**
     * 校验调用方带来的 snapshotId 是否仍是该窗口当前快照。返回 null 表示可以继续；
     * 否则返回给 STALE_SNAPSHOT 的具体原因。
     */
    public synchronized String check(String windowId, String snapshotId, long now) {
        if (snapshotId == null || snapshotId.isEmpty()) return null;
        Snapshot snapshot = history.get(snapshotId);
        if (snapshot == null) return "快照不存在或已过期（snapshotId 未知）；请重新读取无障碍树";
        if (windowId != null && !windowId.equals(snapshot.windowId)) {
            return "快照属于另一个窗口（" + snapshot.windowId + "）；请重新读取无障碍树";
        }
        if (snapshot.expired(now)) return "快照已过期（TTL " + ttlMs + "ms）；请重新读取无障碍树";
        Snapshot fresh = current.get(snapshot.windowId);
        if (fresh == null || !snapshotId.equals(fresh.id)) {
            return "快照已被更新的读取替换；请重新读取无障碍树";
        }
        return null;
    }

    public synchronized void prune(long now) {
        Iterator<Map.Entry<String, Snapshot>> it = current.entrySet().iterator();
        while (it.hasNext()) {
            Snapshot snapshot = it.next().getValue();
            if (snapshot == null || snapshot.expired(now)) it.remove();
        }
    }

    public synchronized int currentCount() {
        return current.size();
    }

    public synchronized int historyCount() {
        return history.size();
    }

    public synchronized long version() {
        return version;
    }

    private void trimHistory() {
        Iterator<Map.Entry<String, Snapshot>> it = history.entrySet().iterator();
        while (history.size() > HISTORY_LIMIT && it.hasNext()) {
            it.next();
            it.remove();
        }
    }
}

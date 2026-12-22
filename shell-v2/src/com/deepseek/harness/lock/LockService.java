package com.deepseek.harness.lock;

import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.charset.Charset;
import java.nio.channels.FileChannel;
import java.nio.channels.FileLock;
import java.nio.channels.OverlappingFileLockException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 文件锁租约服务：用真实 OS 文件锁（FileChannel.tryLock = POSIX fcntl 记录锁）替代旧的
 * 「旁置 .android-lock + pid 判活」文件。
 *
 * 谁持有锁：壳进程内的 FileChannel 持有 OS 锁，租约绑到请求的 ownerPid（引擎进程）。
 * 为什么不是引擎自己持有：Android 上 Node 没有原生 flock，而壳进程用 Java 就能拿真锁；
 * 只要壳活着，锁就是内核仲裁的，不是「大家遵守约定」的假锁。同一 JVM 对同一文件重复加锁
 * 会抛 OverlappingFileLockException，映射成 EAGAIN（第二个请求者必然是另一个引擎进程）。
 *
 * 释放路径有三条，全部覆盖：
 *   1. 显式 release（内核关闭 fd 前调用的 release 钩子）；
 *   2. 持有者进程死（pid + starttime 判活，1s 轮询；僵尸按死）；
 *   3. 持有者把锁 fd 关了（/proc/&lt;pid&gt;/fd/&lt;n&gt; 不再指向锁文件）——兜住显式 release
 *      请求没送达（例如进程正在退出）的情况，1s 内自动放锁。
 * 租约 30s 会在 owner 活着时由本服务的巡检自动续；活着且 fd 还开着的持有者不会被抢锁，
 * 哪怕它的 Node 事件循环卡了 30 秒——内核侧「卡死的写入者不能被剥夺锁」的安全性质不变。
 *
 * 不承诺与外部直接 flock(2) 的工具互斥：Java FileLock 在 Linux 上是 fcntl 锁，与 flock(2)
 * 属于两套锁表；只保证 DSH 自身的多进程之间（都走本服务）互斥。
 */
public final class LockService {

    public static final long LEASE_MS = 30000;
    public static final long RENEW_AHEAD_MS = 15000;
    public static final long REAP_INTERVAL_MS = 1000;
    public static final long MAX_TIMEOUT_MS = 30000;

    public static final class LockFailure extends Exception {
        public final int status;
        public final String code;

        public LockFailure(int status, String code, String message) {
            super(message);
            this.status = status;
            this.code = code;
        }
    }

    public static final class AcquireResult {
        public final String lockId;
        public final long expiresAt;
        public final String path;

        AcquireResult(String lockId, long expiresAt, String path) {
            this.lockId = lockId;
            this.expiresAt = expiresAt;
            this.path = path;
        }
    }

    public static final class HolderView {
        public final int ownerPid;
        public final String mode;
        public final long acquiredAt;
        public final long expiresAt;

        HolderView(int ownerPid, String mode, long acquiredAt, long expiresAt) {
            this.ownerPid = ownerPid;
            this.mode = mode;
            this.acquiredAt = acquiredAt;
            this.expiresAt = expiresAt;
        }
    }

    private static final class Lease {
        final String lockId;
        final int ownerPid;
        final long ownerStartTicks;
        final int ownerFd;
        final long acquiredAt;
        volatile long expiresAt;

        Lease(String lockId, int ownerPid, long ownerStartTicks, int ownerFd, long acquiredAt, long expiresAt) {
            this.lockId = lockId;
            this.ownerPid = ownerPid;
            this.ownerStartTicks = ownerStartTicks;
            this.ownerFd = ownerFd;
            this.acquiredAt = acquiredAt;
            this.expiresAt = expiresAt;
        }
    }

    private static final class HeldLock {
        final String path;
        final FileChannel channel;
        final FileLock lock;
        final boolean exclusive;
        final Map<String, Lease> leases = new LinkedHashMap<String, Lease>();

        HeldLock(String path, FileChannel channel, FileLock lock, boolean exclusive) {
            this.path = path;
            this.channel = channel;
            this.lock = lock;
            this.exclusive = exclusive;
        }
    }

    private final Object mutex = new Object();
    private final Map<String, HeldLock> held = new LinkedHashMap<String, HeldLock>();
    private final Map<String, String> idToPath = new LinkedHashMap<String, String>();
    private final SecureRandom random = new SecureRandom();
    private final File lockDir;
    private final Thread reaper;
    private volatile boolean closed;
    private volatile long reapCount;

    public LockService() {
        this(new File(System.getProperty("java.io.tmpdir"), "dsh-locks"));
    }

    public LockService(File lockDir) {
        if (lockDir == null) throw new IllegalArgumentException("lockDir is null");
        this.lockDir = lockDir;
        reaper = new Thread(new Runnable() {
            public void run() { reapLoop(); }
        }, "lock-reaper");
        reaper.setDaemon(true);
        reaper.start();
    }

    // ---- 对外动作 ----

    public AcquireResult acquire(String path, String mode, int ownerPid, long ownerStartTicks, int ownerFd, long timeoutMs)
            throws LockFailure {
        String normalizedMode = mode == null || mode.isEmpty() ? "ex" : mode.toLowerCase(java.util.Locale.US);
        if (!"ex".equals(normalizedMode) && !"sh".equals(normalizedMode)) {
            throw new LockFailure(400, "INVALID", "mode must be ex or sh");
        }
        if (path == null || path.trim().isEmpty()) throw new LockFailure(400, "INVALID", "path is required");
        if (ownerPid <= 1) throw new LockFailure(400, "INVALID", "ownerPid must be a positive process id");
        boolean exclusive = "ex".equals(normalizedMode);
        String key = canonicalLockPath(path);
        File lockFile = lockFileForKey(key);

        long start = ProcessLiveness.startTicks(ownerPid);
        if (start <= 0) throw new LockFailure(200, "STALE", "ownerPid " + ownerPid + " is not alive");
        if (ownerStartTicks > 0 && ownerStartTicks != start) {
            throw new LockFailure(200, "STALE", "ownerPid startticks mismatch (pid reused)");
        }
        long useStart = ownerStartTicks > 0 ? ownerStartTicks : start;
        int useFd = ownerFd;
        if (useFd >= 0) {
            String target = ProcessLiveness.fdTarget(ownerPid, useFd);
            if (target == null) {
                useFd = -1; // /proc/<pid>/fd 不可读：退回只按 pid 判活
            } else if (!samePath(target, key)) {
                throw new LockFailure(400, "INVALID", "ownerFd " + useFd + " does not reference the lock path");
            }
        }

        long deadline = System.currentTimeMillis() + Math.max(0, Math.min(timeoutMs, MAX_TIMEOUT_MS));
        boolean waited = false;
        while (true) {
            synchronized (mutex) {
                if (closed) throw new LockFailure(500, "INTERNAL", "lock service closed");
                HeldLock h = held.get(key);
                boolean contended = false;
                if (h == null) {
                    RandomAccessFile raf = null;
                    FileChannel channel = null;
                    FileLock fileLock = null;
                    try {
                        if (!lockDir.isDirectory() && !lockDir.mkdirs()) {
                            throw new IOException("cannot create lock directory");
                        }
                        raf = new RandomAccessFile(lockFile, "rw");
                        channel = raf.getChannel();
                        try {
                            fileLock = channel.tryLock(0L, Long.MAX_VALUE, !exclusive);
                        } catch (OverlappingFileLockException overlap) {
                            fileLock = null; // 本 JVM 已持有同一文件（另一个租约）→ 争用
                        }
                        if (fileLock == null) {
                            closeQuietly(channel, raf);
                            contended = true;
                        } else {
                            h = new HeldLock(key, channel, fileLock, exclusive);
                            held.put(key, h);
                        }
                    } catch (IOException io) {
                        closeQuietly(channel, raf);
                        throw new LockFailure(500, "IO", "cannot open lock file: " + io.getMessage());
                    }
                } else if (h.exclusive || exclusive) {
                    // 已有持有者，且要求的排他/现存排他互斥 → 争用
                    contended = true;
                }
                if (!contended && h != null) {
                    long now = System.currentTimeMillis();
                    String lockId = newLockId();
                    Lease lease = new Lease(lockId, ownerPid, useStart, useFd, now, now + LEASE_MS);
                    h.leases.put(lockId, lease);
                    idToPath.put(lockId, key);
                    return new AcquireResult(lockId, lease.expiresAt, key);
                }
            }
            // 争用
            if (timeoutMs <= 0 || System.currentTimeMillis() >= deadline) {
                if (waited) throw new LockFailure(200, "TIMEOUT", "lock is held by another owner");
                throw new LockFailure(200, "EAGAIN", "lock is held by another owner");
            }
            waited = true;
            try {
                Thread.sleep(20);
            } catch (InterruptedException stop) {
                Thread.currentThread().interrupt();
                throw new LockFailure(200, "TIMEOUT", "interrupted while waiting for lock");
            }
        }
    }

    public long renew(String lockId) throws LockFailure {
        if (lockId == null || lockId.isEmpty()) throw new LockFailure(400, "INVALID", "lockId is required");
        synchronized (mutex) {
            Lease lease = findLease(lockId);
            if (lease == null) throw new LockFailure(200, "STALE", "unknown or expired lockId");
            lease.expiresAt = System.currentTimeMillis() + LEASE_MS;
            return lease.expiresAt;
        }
    }

    public void release(String lockId) throws LockFailure {
        if (lockId == null || lockId.isEmpty()) throw new LockFailure(400, "INVALID", "lockId is required");
        synchronized (mutex) {
            String key = idToPath.get(lockId);
            if (key == null) throw new LockFailure(200, "STALE", "unknown or expired lockId");
            HeldLock h = held.get(key);
            idToPath.remove(lockId);
            if (h == null) return;
            h.leases.remove(lockId);
            if (h.leases.isEmpty()) releaseLock(key, h);
        }
    }

    /** 当前持有者视图（不含 lockId，避免他人凭 status 释放别人的锁）。 */
    public List<HolderView> status(String path) throws LockFailure {
        if (path == null || path.trim().isEmpty()) throw new LockFailure(400, "INVALID", "path is required");
        String key = canonicalLockPath(path);
        List<HolderView> views = new ArrayList<HolderView>();
        synchronized (mutex) {
            HeldLock h = held.get(key);
            if (h == null) return views;
            for (Lease lease : h.leases.values()) {
                views.add(new HolderView(lease.ownerPid, h.exclusive ? "ex" : "sh", lease.acquiredAt, lease.expiresAt));
            }
        }
        return views;
    }

    public long startTicksOf(int pid) {
        return ProcessLiveness.startTicks(pid);
    }

    public long reapCount() {
        return reapCount;
    }

    /** 立即跑一轮巡检（单测用；正常由后台线程每秒一次）。 */
    public void reapNow() {
        reapOnce();
    }

    public void close() {
        closed = true;
        reaper.interrupt();
        synchronized (mutex) {
            for (HeldLock h : new ArrayList<HeldLock>(held.values())) {
                h.leases.clear();
                releaseLock(h.path, h);
            }
            held.clear();
            idToPath.clear();
        }
    }

    // ---- 内部 ----

    private void reapLoop() {
        while (!closed) {
            try {
                Thread.sleep(REAP_INTERVAL_MS);
            } catch (InterruptedException stop) {
                if (closed) return;
            }
            if (closed) return;
            reapOnce();
        }
    }

    private void reapOnce() {
        synchronized (mutex) {
            reapCount++;
            long now = System.currentTimeMillis();
            List<String> emptyPaths = new ArrayList<String>();
            for (Map.Entry<String, HeldLock> entry : held.entrySet()) {
                String key = entry.getKey();
                HeldLock h = entry.getValue();
                List<String> dead = new ArrayList<String>();
                for (Lease lease : h.leases.values()) {
                    boolean ownerAlive = ProcessLiveness.alive(lease.ownerPid, lease.ownerStartTicks);
                    boolean fdHeld = lease.ownerFd < 0 || fdStillPointsAt(lease, key);
                    if (!ownerAlive || !fdHeld) {
                        dead.add(lease.lockId);
                    } else if (lease.expiresAt - now < RENEW_AHEAD_MS) {
                        lease.expiresAt = now + LEASE_MS;
                    }
                }
                for (String id : dead) {
                    h.leases.remove(id);
                    idToPath.remove(id);
                }
                if (h.leases.isEmpty()) emptyPaths.add(key);
            }
            for (String key : emptyPaths) {
                HeldLock h = held.get(key);
                if (h != null) releaseLock(key, h);
            }
        }
    }

    private static boolean fdStillPointsAt(Lease lease, String key) {
        String target = ProcessLiveness.fdTarget(lease.ownerPid, lease.ownerFd);
        return target != null && samePath(target, key);
    }

    private Lease findLease(String lockId) {
        String key = idToPath.get(lockId);
        if (key == null) return null;
        HeldLock h = held.get(key);
        if (h == null) return null;
        return h.leases.get(lockId);
    }

    private void releaseLock(String key, HeldLock h) {
        held.remove(key);
        for (String id : new ArrayList<String>(h.leases.keySet())) idToPath.remove(id);
        try {
            if (h.lock != null && h.lock.isValid()) h.lock.release();
        } catch (IOException ignored) {
            // 通道关闭也会放锁
        }
        try {
            if (h.channel != null) h.channel.close();
        } catch (IOException ignored) {
        }
    }

    /** 专用锁目录里的锁文件名 = sha256(目标真实路径).lock；不打开目标文件本身。 */
    public static String lockFileName(String canonicalPath) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(canonicalPath.getBytes(Charset.forName("UTF-8")));
            char[] digits = "0123456789abcdef".toCharArray();
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (int i = 0; i < digest.length; i++) {
                sb.append(digits[(digest[i] >>> 4) & 0xF]);
                sb.append(digits[digest[i] & 0xF]);
            }
            return sb.toString() + ".lock";
        } catch (Throwable bad) {
            throw new IllegalStateException("SHA-256 unavailable", bad);
        }
    }

    private File lockFileForKey(String canonicalPath) {
        return new File(lockDir, lockFileName(canonicalPath));
    }

    private String canonicalLockPath(String path) throws LockFailure {
        File f = new File(path);
        if (!f.isAbsolute()) throw new LockFailure(400, "INVALID", "path must be absolute");
        if (path.indexOf('\u0000') >= 0) throw new LockFailure(400, "INVALID", "path contains NUL");
        File parent = f.getParentFile();
        if (parent == null || !parent.isDirectory()) throw new LockFailure(200, "NOT_FOUND", "lock directory does not exist");
        if (f.isDirectory()) throw new LockFailure(200, "NOT_FOUND", "lock path is a directory");
        try {
            return f.getCanonicalPath();
        } catch (IOException bad) {
            throw new LockFailure(400, "INVALID", "cannot canonicalize path");
        }
    }

    private String newLockId() {
        byte[] bytes = new byte[16];
        random.nextBytes(bytes);
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (int i = 0; i < bytes.length; i++) sb.append(String.format("%02x", Integer.valueOf(bytes[i] & 0xff)));
        return sb.toString();
    }

    private static boolean samePath(String a, String b) {
        if (a == null || b == null) return false;
        try {
            return new File(a).getCanonicalPath().equals(new File(b).getCanonicalPath());
        } catch (IOException bad) {
            return a.equals(b);
        }
    }

    private static void closeQuietly(FileChannel channel, RandomAccessFile raf) {
        if (channel != null) {
            try { channel.close(); } catch (IOException ignored) {}
        }
        if (raf != null) {
            try { raf.close(); } catch (IOException ignored) {}
        }
    }
}

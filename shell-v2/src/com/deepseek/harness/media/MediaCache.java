package com.deepseek.harness.media;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/**
 * 媒体缓存：files/media-cache/&lt;sha256(input+params)&gt;.bin + .meta（LRU，默认 200MB）。
 *
 * 为什么按输入哈希 + 参数做键：一张图在同一组参数下只该编码一次；参数（边、预算、格式、
 * 质量、目标盒）进哈希，换参数自然 miss。命中时 touch 文件 mtime 作为 LRU 依据；
 * 超预算按最旧 mtime 先淘汰，meta 跟 bin 一起删，避免只剩孤儿元数据。
 */
public final class MediaCache {

    private final File dir;
    private final long maxBytes;

    public MediaCache(File dir, long maxBytes) {
        this.dir = dir;
        this.maxBytes = Math.max(0, maxBytes);
        if (!dir.exists()) dir.mkdirs();
    }

    public File dir() {
        return dir;
    }

    public long maxBytes() {
        return maxBytes;
    }

    public synchronized byte[] getBytes(String key) {
        File f = binFile(key);
        if (!f.isFile()) return null;
        try {
            byte[] data = readAll(f);
            long now = System.currentTimeMillis();
            f.setLastModified(now);
            File meta = metaFile(key);
            if (meta.isFile()) meta.setLastModified(now);
            return data;
        } catch (IOException unreadable) {
            return null;
        }
    }

    public synchronized String getMeta(String key) {
        File f = metaFile(key);
        if (!f.isFile()) return null;
        try {
            return new String(readAll(f), "UTF-8");
        } catch (IOException unreadable) {
            return null;
        }
    }

    /** 写入 bin + meta 并做一次淘汰；单条就超过 maxBytes 时不缓存（返回 false）。 */
    public synchronized boolean put(String key, byte[] bin, String meta) {
        if (bin == null || bin.length == 0) return false;
        if (bin.length > maxBytes) return false;
        if (!dir.isDirectory() && !dir.mkdirs()) return false;
        try {
            writeAtomic(binFile(key), bin);
            if (meta != null) writeAtomic(metaFile(key), meta.getBytes("UTF-8"));
        } catch (IOException failed) {
            return false;
        }
        evictLocked();
        return true;
    }

    public synchronized long totalBytes() {
        long total = 0;
        File[] files = dir.listFiles();
        if (files != null) {
            for (File f : files) {
                if (f.isFile() && f.getName().endsWith(".bin")) total += f.length();
            }
        }
        return total;
    }

    /** 淘汰到总量 ≤ maxBytes；按 mtime 最旧先删（与 LRU 语义一致，命中会 touch）。 */
    public synchronized void evict() {
        evictLocked();
    }

    private void evictLocked() {
        long total = 0;
        List<File> bins = new ArrayList<File>();
        File[] files = dir.listFiles();
        if (files != null) {
            for (File f : files) {
                if (f.isFile() && f.getName().endsWith(".bin")) {
                    bins.add(f);
                    total += f.length();
                }
            }
        }
        if (total <= maxBytes) return;
        Collections.sort(bins, new Comparator<File>() {
            public int compare(File a, File b) {
                long delta = a.lastModified() - b.lastModified();
                if (delta < 0) return -1;
                if (delta > 0) return 1;
                return a.getName().compareTo(b.getName());
            }
        });
        for (File f : bins) {
            if (total <= maxBytes) break;
            long len = f.length();
            String key = f.getName().substring(0, f.getName().length() - 4);
            if (f.delete()) {
                total -= len;
                File meta = metaFile(key);
                if (meta.exists()) meta.delete();
            }
        }
    }

    private File binFile(String key) {
        return new File(dir, key + ".bin");
    }

    private File metaFile(String key) {
        return new File(dir, key + ".meta");
    }

    private static void writeAtomic(File target, byte[] data) throws IOException {
        File tmp = new File(target.getParentFile(), target.getName() + ".tmp-" + Thread.currentThread().getId());
        FileOutputStream out = new FileOutputStream(tmp);
        try {
            out.write(data);
            out.flush();
            out.getFD().sync();
        } finally {
            out.close();
        }
        if (!tmp.renameTo(target)) {
            // rename 失败（目标存在且文件系统不允许覆盖等）：退化为直接写，再删临时文件
            FileOutputStream direct = new FileOutputStream(target);
            try {
                direct.write(data);
            } finally {
                direct.close();
            }
            tmp.delete();
        }
    }

    private static byte[] readAll(File f) throws IOException {
        long len = f.length();
        if (len <= 0 || len > Integer.MAX_VALUE) return new byte[0];
        byte[] buf = new byte[(int) len];
        FileInputStream in = new FileInputStream(f);
        try {
            int got = 0;
            while (got < len) {
                int n = in.read(buf, got, (int) (len - got));
                if (n < 0) break;
                got += n;
            }
            if (got == len) return buf;
            byte[] shorter = new byte[got];
            System.arraycopy(buf, 0, shorter, 0, got);
            return shorter;
        } finally {
            in.close();
        }
    }
}

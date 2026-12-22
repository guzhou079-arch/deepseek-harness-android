package com.deepseek.harness.platform;

import com.deepseek.harness.bridge.MiniJson;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 分享收件箱（纯文件逻辑）：批次目录 = &lt;root&gt;/&lt;uuid&gt;/，提交前写 manifest.partial，
 * 写完 rename 成 manifest.json（未提交的批次在下一次 snapshot 时被清掉）。
 *
 * 旧壳 ShareInbox 的 JSON 形状与限额保持不变（16 个附件 / 单文件 16MB / 批量 32MB /
 * 文本 256K 字符；最多 8 个待处理批次）。Android 的 Intent/ContentResolver 搬运在 ShareInbox。
 */
public final class ShareStore {

    public static final int MAX_FILES = 16;
    public static final int MAX_TEXT = 262144;
    public static final long MAX_FILE = 16L * 1024 * 1024;
    public static final long MAX_BATCH = 32L * 1024 * 1024;
    public static final int MAX_PENDING = 8;
    private static final int CHUNK_BYTES = 65536;

    private final File root;

    public ShareStore(File root) {
        this.root = root;
    }

    public File rootDir() {
        return root;
    }

    public static boolean validId(String id) {
        return id != null && id.length() == 36 && id.matches("[a-f0-9-]{36}");
    }

    public File batchDir(String id) throws IOException {
        if (!validId(id)) throw new IOException("无效分享标识");
        File dir = new File(root, id);
        File parent = dir.getCanonicalFile().getParentFile();
        if (parent == null || !parent.equals(root.getCanonicalFile())) throw new IOException("无效分享目录");
        return dir;
    }

    public Map<String, Object> readManifest(String id) throws IOException {
        File manifest = new File(batchDir(id), "manifest.json");
        if (manifest.length() > 1048576L) throw new IOException("分享记录过大");
        return MiniJson.parseObject(readText(manifest));
    }

    public void writeManifest(String id, Map<String, Object> manifest) throws IOException {
        File dir = batchDir(id);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("无法保存分享内容");
        File temporary = new File(dir, "manifest.partial");
        FileOutputStream out = new FileOutputStream(temporary);
        try {
            out.write(MiniJson.stringify(manifest).getBytes("UTF-8"));
            out.getFD().sync();
        } finally {
            out.close();
        }
        File target = new File(dir, "manifest.json");
        if (target.exists() && !target.delete()) throw new IOException("无法替换分享记录");
        if (!temporary.renameTo(target)) throw new IOException("无法提交分享记录");
    }

    public List<Map<String, Object>> pending() throws IOException {
        List<Map<String, Object>> list = new ArrayList<Map<String, Object>>();
        File[] dirs = root.listFiles();
        if (dirs == null) return list;
        for (int i = 0; i < dirs.length; i++) {
            File dir = dirs[i];
            if (!dir.isDirectory() || !validId(dir.getName())) continue;
            File manifest = new File(dir, "manifest.json");
            if (manifest.isFile()) {
                try {
                    list.add(readManifest(dir.getName()));
                } catch (IllegalArgumentException ignored) {
                    // 损坏的 manifest：不阻塞其它批次，留给清理逻辑处理
                }
            } else {
                ack(dir.getName());
            }
        }
        Collections.sort(list, new Comparator<Map<String, Object>>() {
            public int compare(Map<String, Object> a, Map<String, Object> b) {
                long x = num(a.get("createdAt"));
                long y = num(b.get("createdAt"));
                return x < y ? -1 : (x == y ? 0 : 1);
            }
        });
        return list;
    }

    public Map<String, Object> snapshot() throws IOException {
        synchronized (ShareStore.class) {
            List<Map<String, Object>> list = pending();
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            out.put("count", Long.valueOf(list.size()));
            out.put("batch", list.isEmpty() ? null : list.get(0));
            out.put("latest", list.isEmpty() ? null : list.get(list.size() - 1));
            return out;
        }
    }

    public Map<String, Object> chunk(String id, int index, long offset) throws IOException {
        synchronized (ShareStore.class) {
            File dir = batchDir(id);
            Map<String, Object> item = readManifest(id);
            Object filesRaw = item.get("files");
            if (!(filesRaw instanceof List)) throw new IOException("分享记录缺少附件列表");
            List<?> files = (List<?>) filesRaw;
            if (index < 0 || index >= files.size()) throw new IOException("无效附件编号");
            File f = new File(dir, "file-" + index);
            if (!f.getCanonicalFile().getParentFile().equals(dir.getCanonicalFile())
                    || offset < 0 || offset > f.length()) {
                throw new IOException("无效附件读取范围");
            }
            int size = (int) Math.min(CHUNK_BYTES, f.length() - offset);
            byte[] buffer = new byte[size];
            RandomAccessFile in = new RandomAccessFile(f, "r");
            try {
                in.seek(offset);
                in.readFully(buffer);
            } finally {
                in.close();
            }
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            out.put("data", base64(buffer));
            out.put("eof", Boolean.valueOf(offset + buffer.length == f.length()));
            return out;
        }
    }

    public void ack(String id) throws IOException {
        synchronized (ShareStore.class) {
            File dir = batchDir(id);
            if (!dir.isDirectory()) return;
            File[] files = dir.listFiles();
            if (files != null) {
                for (int i = 0; i < files.length; i++) {
                    File f = files[i];
                    if (!f.getCanonicalFile().getParentFile().equals(dir.getCanonicalFile()) || !f.isFile()) {
                        throw new IOException("无效分享文件");
                    }
                    if (!f.delete()) throw new IOException("无法清理已接收附件");
                }
            }
            if (!dir.delete()) throw new IOException("无法清理分享目录");
        }
    }

    /** 清掉过期批次（默认由壳启动/每小时调；只删有 manifest 且 createdAt 超龄的，以及未提交的残留）。 */
    public int cleanup(long maxAgeMs, long now) {
        synchronized (ShareStore.class) {
            int removed = 0;
            try {
                File[] dirs = root.listFiles();
                if (dirs == null) return 0;
                for (int i = 0; i < dirs.length; i++) {
                    File dir = dirs[i];
                    if (!dir.isDirectory() || !validId(dir.getName())) continue;
                    File manifest = new File(dir, "manifest.json");
                    boolean stale = !manifest.isFile();
                    if (!stale) {
                        try {
                            long at = num(readManifest(dir.getName()).get("createdAt"));
                            stale = now - at > maxAgeMs;
                        } catch (Throwable ignored) {
                            stale = true;
                        }
                    }
                    if (stale) {
                        try {
                            ack(dir.getName());
                            removed++;
                        } catch (IOException ignored) {
                        }
                    }
                }
            } catch (Throwable ignored) {
            }
            return removed;
        }
    }

    private static String readText(File f) throws IOException {
        FileInputStream in = new FileInputStream(f);
        try {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] b = new byte[8192];
            int n;
            while ((n = in.read(b)) != -1) {
                bytes.write(b, 0, n);
                if (bytes.size() > 1048576) throw new IOException("分享记录过大");
            }
            return bytes.toString("UTF-8");
        } finally {
            in.close();
        }
    }

    private static long num(Object v) {
        if (v instanceof Long) return ((Long) v).longValue();
        if (v instanceof Double) return (long) ((Double) v).doubleValue();
        if (v instanceof Number) return ((Number) v).longValue();
        return 0L;
    }

    private static final char[] B64 =
            "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".toCharArray();

    /** 自带 base64：不依赖 android.util.Base64，纯 JVM 与旧 Android 都能跑。 */
    public static String base64(byte[] data) {
        StringBuilder out = new StringBuilder(((data.length + 2) / 3) * 4);
        int i = 0;
        while (i + 2 < data.length) {
            int v = ((data[i] & 0xFF) << 16) | ((data[i + 1] & 0xFF) << 8) | (data[i + 2] & 0xFF);
            out.append(B64[(v >> 18) & 63]).append(B64[(v >> 12) & 63])
                    .append(B64[(v >> 6) & 63]).append(B64[v & 63]);
            i += 3;
        }
        if (i < data.length) {
            int v = (data[i] & 0xFF) << 16;
            if (i + 1 < data.length) v |= (data[i + 1] & 0xFF) << 8;
            out.append(B64[(v >> 18) & 63]).append(B64[(v >> 12) & 63]);
            out.append(i + 1 < data.length ? B64[(v >> 6) & 63] : '=').append('=');
        }
        return out.toString();
    }
}

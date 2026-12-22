package com.deepseek.harness.upgrade;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;

/**
 * 升级/迁移用到的文件原语（纯 Java，桌面 JVM 与 Android 都能跑）。
 *
 * 统一放这里的原因：安装、overlay、迁移日志都要「临时文件 + rename 原子替换」和
 * SHA-256；各写一份时容易一边用直接覆盖、一边用 rename，断电感电后留下的残文件形态不一样。
 */
public final class UpgradeFiles {

    private static final char[] HEX = "0123456789abcdef".toCharArray();

    private UpgradeFiles() {}

    public static String sha256Hex(byte[] data) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return hex(md.digest(data));
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    public static String sha256Hex(File file) throws IOException {
        MessageDigest md;
        try {
            md = MessageDigest.getInstance("SHA-256");
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
        InputStream in = new FileInputStream(file);
        try {
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
        } finally {
            try { in.close(); } catch (Throwable ignored) {}
        }
        return hex(md.digest());
    }

    private static String hex(byte[] b) {
        char[] out = new char[b.length * 2];
        for (int i = 0; i < b.length; i++) {
            int v = b[i] & 0xff;
            out[i * 2] = HEX[v >>> 4];
            out[i * 2 + 1] = HEX[v & 0x0f];
        }
        return new String(out);
    }

    public static String readText(File file) throws IOException {
        InputStream in = new FileInputStream(file);
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return new String(out.toByteArray(), "UTF-8");
        } finally {
            try { in.close(); } catch (Throwable ignored) {}
        }
    }

    public static void writeTextAtomic(File file, String text) throws IOException {
        writeAtomic(file, text.getBytes("UTF-8"));
    }

    /**
     * 原子写：同目录临时文件 → rename 覆盖。
     *
     * 不先删目标再 rename：那样中间有一个「目标不存在」的窗口，进程正好被杀时
     * 就会把 current 指针/版本文件弄丢。rename(2) 在 POSIX 上是原子的。
     */
    public static void writeAtomic(File file, byte[] data) throws IOException {
        File parent = file.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) {
            throw new IOException("cannot create dir: " + parent);
        }
        File tmp = new File(parent == null ? new File(".") : parent,
                file.getName() + ".tmp-" + System.nanoTime());
        FileOutputStream out = new FileOutputStream(tmp, false);
        try {
            out.write(data);
            out.flush();
            try { out.getFD().sync(); } catch (Throwable ignored) {}
        } finally {
            try { out.close(); } catch (Throwable ignored) {}
        }
        if (!tmp.renameTo(file)) {
            tmp.delete();
            throw new IOException("rename failed: " + tmp + " -> " + file);
        }
    }

    public static void copyFile(File src, File dst) throws IOException {
        File parent = dst.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) {
            throw new IOException("cannot create dir: " + parent);
        }
        InputStream in = new FileInputStream(src);
        File tmp = new File(parent == null ? new File(".") : parent,
                dst.getName() + ".copy-" + System.nanoTime());
        FileOutputStream out = null;
        try {
            out = new FileOutputStream(tmp);
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            out.flush();
            try { out.getFD().sync(); } catch (Throwable ignored) {}
            out.close();
            out = null;
            if (!tmp.renameTo(dst)) {
                tmp.delete();
                throw new IOException("rename failed: " + tmp + " -> " + dst);
            }
        } finally {
            try { in.close(); } catch (Throwable ignored) {}
            if (out != null) { try { out.close(); } catch (Throwable ignored) {} }
            if (tmp.exists()) tmp.delete();
        }
    }

    public static void copyRecursive(File src, File dst) throws IOException {
        if (!src.exists()) throw new IOException("not found: " + src);
        if (src.isDirectory()) {
            if (!dst.isDirectory() && !dst.mkdirs()) throw new IOException("mkdir failed: " + dst);
            File[] kids = src.listFiles();
            if (kids == null) throw new IOException("list failed: " + src);
            for (File kid : kids) copyRecursive(kid, new File(dst, kid.getName()));
        } else {
            copyFile(src, dst);
            if (src.canExecute()) {
                try { dst.setExecutable(true, true); } catch (Throwable ignored) {}
            }
        }
    }

    public static void deleteRecursive(File f) {
        if (f == null) return;
        // 不能先判 exists()：断掉的软链 exists() 是 false，直接 return 会把软链留下、
        // 父目录删不掉（runtime/lib 的 soname 链删了目标后就是这种形态）。
        // 也不能对软链用 isDirectory() 递归：File.isDirectory() 会跟随软链。
        if (!isSymlink(f) && f.isDirectory()) {
            File[] kids = f.listFiles();
            if (kids != null) {
                for (File kid : kids) deleteRecursive(kid);
            }
        }
        try { f.delete(); } catch (Throwable ignored) {}
    }

    /** 判断 f 本身是否为软链（比较「解析父目录后的直接路径」与「解析整条路径」）。 */
    private static boolean isSymlink(File f) {
        try {
            File parent = f.getParentFile();
            File pcanon = parent == null ? null : parent.getCanonicalFile();
            File direct = pcanon == null ? f : new File(pcanon, f.getName());
            return !direct.getAbsolutePath().equals(f.getCanonicalPath());
        } catch (Throwable t) {
            return false;
        }
    }

    /** 校验 zip/包内相对路径，拒绝绝对路径、反斜杠与任何 ".." 段。 */
    public static boolean isSafeRelativePath(String path) {
        if (path == null || path.isEmpty() || path.length() > 4096) return false;
        if (path.charAt(0) == '/') return false;
        if (path.indexOf('\\') >= 0 || path.indexOf('\u0000') >= 0) return false;
        String[] parts = path.split("/", -1);
        for (String p : parts) {
            if (p.isEmpty() || p.equals(".") || p.equals("..")) return false;
        }
        return true;
    }
}

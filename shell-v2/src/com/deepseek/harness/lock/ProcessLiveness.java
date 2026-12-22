package com.deepseek.harness.lock;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;

/**
 * 进程存活/身份与 fd 归属探测（Linux/Android 的 /proc）。
 *
 * 为什么不能只用 kill(pid,0)：PID 会被复用。锁租约记下持有者的 starttime（/proc/&lt;pid&gt;/stat
 * 第 22 字段），存活时再比对一次，避免「旧持有者死了、同一 PID 被新进程占用」时把锁判成
 * 还活着。僵尸进程按已死处理（它不会再写文件）。
 *
 * fd 归属：/proc/&lt;pid&gt;/fd/&lt;n&gt; 指向的文件就是打开描述符。引擎把锁 fd 号交给桥后，
 * 壳靠这个判断「fd 已关闭」——内核侧的释放钩子（close 前调 release）即使丢了请求，
 * 1 秒内也能自动释放，不会把活着的引擎永远当成持有者。
 */
public final class ProcessLiveness {

    private ProcessLiveness() {}

    /** 返回 startTicks；进程不存在/僵尸/不可读时返回 -1。 */
    public static long startTicks(int pid) {
        if (pid <= 1) return -1;
        byte[] stat = readSmall(new File("/proc/" + pid + "/stat"), 4096);
        if (stat == null || stat.length == 0) return -1;
        String text = new String(stat, java.nio.charset.Charset.forName("ISO-8859-1"));
        int close = text.lastIndexOf(')');
        if (close < 0 || close + 2 >= text.length()) return -1;
        String[] fields = text.substring(close + 2).trim().split(" ");
        // fields[0]=state(第3字段)，starttime 是第22字段 → 下标 19
        if (fields.length <= 19) return -1;
        char state = fields[0].isEmpty() ? '?' : fields[0].charAt(0);
        if (state == 'Z' || state == 'X' || state == 'x') return -1;
        try {
            return Long.parseLong(fields[19]);
        } catch (NumberFormatException bad) {
            return -1;
        }
    }

    public static boolean alive(int pid, long expectedStartTicks) {
        long s = startTicks(pid);
        if (s <= 0) return false;
        return expectedStartTicks <= 0 || s == expectedStartTicks;
    }

    /** fd 当前指向的文件规范路径；fd 已关闭/目标已删/不可读返回 null。 */
    public static String fdTarget(int pid, int fd) {
        if (pid <= 1 || fd < 0) return null;
        File link = new File("/proc/" + pid + "/fd/" + fd);
        if (!link.exists()) return null;
        try {
            return link.getCanonicalPath();
        } catch (IOException gone) {
            return null;
        }
    }

    private static byte[] readSmall(File file, int max) {
        if (!file.isFile()) return null;
        try {
            FileInputStream in = new FileInputStream(file);
            try {
                byte[] buf = new byte[max];
                int got = 0;
                while (got < max) {
                    int n = in.read(buf, got, max - got);
                    if (n < 0) break;
                    got += n;
                }
                if (got == max) return buf;
                byte[] shorter = new byte[got];
                System.arraycopy(buf, 0, shorter, 0, got);
                return shorter;
            } finally {
                in.close();
            }
        } catch (IOException unreadable) {
            return null;
        }
    }
}

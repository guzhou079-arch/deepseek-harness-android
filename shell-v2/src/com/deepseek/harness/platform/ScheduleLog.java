package com.deepseek.harness.platform;

import android.content.Context;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.io.RandomAccessFile;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/** 定时任务执行记录：沿用旧壳 filesDir/scheduled-log.txt 路径，列表接口回最近 50 行。 */
public final class ScheduleLog {

    private static final Object LOCK = new Object();

    private ScheduleLog() {}

    public static void log(Context ctx, String msg) {
        synchronized (LOCK) {
            try {
                File f = new File(ctx.getFilesDir(), "scheduled-log.txt");
                FileOutputStream fos = new FileOutputStream(f, true);
                try {
                    String line = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(new Date())
                            + " " + String.valueOf(msg).replace('\r', ' ').replace('\n', ' ') + "\n";
                    fos.write(line.getBytes("UTF-8"));
                } finally {
                    fos.close();
                }
            } catch (Throwable ignored) {
            }
        }
    }

    public static List<String> history(Context ctx, int limit) {
        synchronized (LOCK) {
            List<String> out = new ArrayList<String>();
            try {
                File f = new File(ctx.getFilesDir(), "scheduled-log.txt");
                if (!f.isFile() || !f.canRead()) return out;
                RandomAccessFile r = new RandomAccessFile(f, "r");
                try {
                    long start = Math.max(0, r.length() - 65536);
                    r.seek(start);
                    byte[] bytes = new byte[(int) (r.length() - start)];
                    r.readFully(bytes);
                    String[] lines = new String(bytes, "UTF-8").split("\n");
                    for (int i = start > 0 ? 1 : 0; i < lines.length; i++) {
                        String line = lines[i].trim();
                        if (!line.isEmpty()) out.add(line);
                    }
                } finally {
                    r.close();
                }
            } catch (Throwable ignored) {
            }
            if (out.size() > limit) return new ArrayList<String>(out.subList(out.size() - limit, out.size()));
            return out;
        }
    }

    /** 兼容旧文件读取（诊断用）：逐行读 UTF-8。 */
    static List<String> readLines(File f) throws Exception {
        List<String> out = new ArrayList<String>();
        BufferedReader r = new BufferedReader(new InputStreamReader(new FileInputStream(f), "UTF-8"));
        try {
            String s;
            while ((s = r.readLine()) != null) out.add(s);
        } finally {
            r.close();
        }
        return out;
    }
}

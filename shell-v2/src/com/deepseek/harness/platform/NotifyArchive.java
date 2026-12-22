package com.deepseek.harness.platform;

import com.deepseek.harness.bridge.MiniJson;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * 通知历史的本地归档（旧壳 NotificationArchive 的迁移）。
 *
 * 文件格式与旧壳逐字段一致：filesDir/notification-history/<uuid>.json，
 * 内容 {id,time,title,text}；title 截 1024、text 截 65536，最多保留 100 条，
 * 按 mtime 新→旧。旧装机留下的 100 条 JSON 直接可读，不写任何网络出口。
 */
public final class NotifyArchive {

    public static final String DIR_NAME = "notification-history";
    public static final int MAX_ITEMS = 100;
    public static final int MAX_TITLE = 1024;
    public static final int MAX_TEXT = 65536;
    private static final long MAX_RECORD_BYTES = MAX_TEXT * 8L;
    private static final Pattern NAME = Pattern.compile("[a-f0-9-]{36}\\.json");

    private NotifyArchive() {}

    /** 写一条归档；返回记录 id。失败抛 IOException（调用方决定是否影响通知本身）。 */
    public static synchronized String save(File filesDir, String title, String text) throws IOException {
        File dir = new File(filesDir, DIR_NAME);
        if (!dir.isDirectory() && !dir.mkdirs()) {
            throw new IOException("Cannot create notification archive");
        }
        String id = UUID.randomUUID().toString();
        String safeTitle = title == null ? "" : title.substring(0, Math.min(title.length(), MAX_TITLE));
        String safeText = text == null ? "" : text.substring(0, Math.min(text.length(), MAX_TEXT));
        Map<String, Object> record = new LinkedHashMap<String, Object>();
        record.put("id", id);
        record.put("time", Long.valueOf(System.currentTimeMillis()));
        record.put("title", safeTitle);
        record.put("text", safeText);
        File tmp = new File(dir, id + ".tmp");
        File dest = new File(dir, id + ".json");
        FileOutputStream stream = new FileOutputStream(tmp);
        try {
            stream.write(MiniJson.stringify(record).getBytes("UTF-8"));
            stream.getFD().sync();
        } finally {
            stream.close();
        }
        if (!tmp.renameTo(dest)) {
            throw new IOException("Cannot commit notification archive");
        }
        File[] items = entries(dir);
        for (int i = MAX_ITEMS; i < items.length; i++) {
            // 超出上限的是 mtime 最旧的那些（entries 已新→旧排序）。
            items[i].delete();
        }
        return id;
    }

    /** 新→旧列出最多 100 条；坏文件跳过，目录不存在返回空表（与旧壳 list 一致）。 */
    public static synchronized List<Map<String, Object>> list(File filesDir) {
        List<Map<String, Object>> out = new ArrayList<Map<String, Object>>();
        if (filesDir == null) return out;
        File[] files = entries(new File(filesDir, DIR_NAME));
        int limit = Math.min(files.length, MAX_ITEMS);
        for (int i = 0; i < limit; i++) {
            try {
                out.add(read(files[i]));
            } catch (Exception ignored) {
                // 单条损坏不拖垮整页（旧实现同样逐条 catch）。
            }
        }
        return out;
    }

    private static File[] entries(File dir) {
        File[] files = dir.listFiles(new java.io.FilenameFilter() {
            public boolean accept(File parent, String name) {
                return NAME.matcher(name).matches();
            }
        });
        if (files == null) return new File[0];
        Arrays.sort(files, new Comparator<File>() {
            public int compare(File a, File b) {
                return Long.compare(b.lastModified(), a.lastModified());
            }
        });
        return files;
    }

    private static Map<String, Object> read(File file) throws Exception {
        if (file.length() > MAX_RECORD_BYTES) throw new IOException("Notification record too large");
        FileInputStream stream = new FileInputStream(file);
        try {
            ByteArrayOutputStream body = new ByteArrayOutputStream();
            byte[] buffer = new byte[4096];
            int n;
            while ((n = stream.read(buffer)) != -1) {
                if (body.size() + n > MAX_RECORD_BYTES) throw new IOException("Notification record too large");
                body.write(buffer, 0, n);
            }
            return MiniJson.parseObject(new String(body.toByteArray(), "UTF-8"));
        } finally {
            stream.close();
        }
    }
}

package com.deepseek.harness.tests;

import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.platform.NotifyArchive;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.Charset;
import java.util.List;
import java.util.Map;

/**
 * NotifyArchive 纯逻辑回归：旧格式读写、标题/正文截断、mtime 新→旧排序、
 * 坏文件跳过、最多 100 条（旧装机留下的 100 条 JSON 原样可读）。
 */
public final class NotifyArchiveTest {

    private static final Charset UTF8 = Charset.forName("UTF-8");
    private static int checks = 0;
    private static int failed = 0;

    private static void check(boolean ok, String what) {
        checks++;
        if (!ok) {
            failed++;
            System.out.println("FAIL " + what);
        }
    }

    private static void eq(Object a, Object b, String what) {
        check(a == null ? b == null : a.equals(b), what + " expected=" + b + " actual=" + a);
    }

    public static void main(String[] args) throws Exception {
        oldFormatAndTruncation();
        sortsByMtimeAndSkipsBad();
        keepsAtMost100();
        System.out.println("NotifyArchiveTest: " + checks + " checks, " + (failed == 0 ? "ALL PASS" : failed + " FAILED"));
        if (failed != 0) System.exit(1);
    }

    private static File tempDir(String tag) {
        File dir = new File(System.getProperty("java.io.tmpdir"), "dsh-notify-" + tag + "-" + System.nanoTime());
        check(dir.mkdirs(), "temp dir " + tag);
        return dir;
    }

    private static String repeat(String s, int n) {
        StringBuilder sb = new StringBuilder(s.length() * n);
        for (int i = 0; i < n; i++) sb.append(s);
        return sb.toString();
    }

    private static void write(File f, String content) throws Exception {
        FileOutputStream out = new FileOutputStream(f);
        try {
            out.write(content.getBytes(UTF8));
        } finally {
            out.close();
        }
    }

    private static String read(File f) throws Exception {
        java.io.FileInputStream in = new java.io.FileInputStream(f);
        try {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] b = new byte[4096];
            int n;
            while ((n = in.read(b)) != -1) out.write(b, 0, n);
            return new String(out.toByteArray(), UTF8);
        } finally {
            in.close();
        }
    }

    private static void deleteTree(File f) {
        if (f == null) return;
        if (f.isDirectory()) {
            File[] kids = f.listFiles();
            if (kids != null) {
                for (int i = 0; i < kids.length; i++) deleteTree(kids[i]);
            }
        }
        f.delete();
    }

    private static void oldFormatAndTruncation() throws Exception {
        File dir = tempDir("format");
        try {
            String id = NotifyArchive.save(dir, repeat("天", 2000), repeat("x", 70000));
            check(id != null && id.matches("[a-f0-9-]{36}"), "id is UUID-like");
            File f = new File(new File(dir, NotifyArchive.DIR_NAME), id + ".json");
            check(f.isFile(), "archive file written with old name pattern");

            Map<String, Object> raw = MiniJson.parseObject(read(f));
            eq(id, raw.get("id"), "raw id");
            eq("天".length() * 1024, String.valueOf(raw.get("title")).length(), "raw title truncated to 1024 chars");
            eq(Integer.valueOf(65536), Integer.valueOf(String.valueOf(raw.get("text")).length()), "raw text truncated to 65536");
            check(raw.get("time") instanceof Long && ((Long) raw.get("time")).longValue() > 0L, "raw time number");
            eq(4, raw.size(), "raw record exactly 4 fields (id/time/title/text)");

            List<Map<String, Object>> items = NotifyArchive.list(dir);
            eq(1, items.size(), "list count 1");
            eq(id, items.get(0).get("id"), "list id");
            eq(Integer.valueOf(1024), Integer.valueOf(((String) items.get(0).get("title")).length()), "list title length");
            eq(Integer.valueOf(65536), Integer.valueOf(((String) items.get(0).get("text")).length()), "list text length");

            // null 输入按旧实现写空串，不抛
            String id2 = NotifyArchive.save(dir, null, null);
            File f2 = new File(new File(dir, NotifyArchive.DIR_NAME), id2 + ".json");
            Map<String, Object> raw2 = MiniJson.parseObject(read(f2));
            eq("", raw2.get("title"), "null title -> empty");
            eq("", raw2.get("text"), "null text -> empty");
            eq(2, NotifyArchive.list(dir).size(), "two records listed");
        } finally {
            deleteTree(dir);
        }
    }

    private static void sortsByMtimeAndSkipsBad() throws Exception {
        File dir = tempDir("sort");
        try {
            File archive = new File(dir, NotifyArchive.DIR_NAME);
            check(archive.mkdirs(), "archive dir");
            String id1 = "00000000-0000-4000-8000-000000000001";
            String id2 = "00000000-0000-4000-8000-000000000002";
            String id3 = "00000000-0000-4000-8000-000000000003";
            File f1 = new File(archive, id1 + ".json");
            File f2 = new File(archive, id2 + ".json");
            File f3 = new File(archive, id3 + ".json");
            write(f1, "{\"id\":\"" + id1 + "\",\"time\":3000000,\"title\":\"one\",\"text\":\"a\"}");
            // 旧壳 org.json 会写 `\/` 转义；新读取必须兼容。
            write(f2, "{\"id\":\"" + id2 + "\",\"time\":1000000,\"title\":\"旧\\/标题\",\"text\":\"b\"}");
            write(f3, "{\"id\":\"" + id3 + "\",\"time\":2000000,\"title\":\"three\",\"text\":\"c\"}");
            check(f1.setLastModified(3000000L), "mtime f1");
            check(f2.setLastModified(1000000L), "mtime f2");
            check(f3.setLastModified(2000000L), "mtime f3");

            // 坏文件名忽略；坏 JSON 跳过，不拖垮其它条
            write(new File(archive, "not-a-record.json"), "{\"id\":\"x\"}");
            File bad = new File(archive, "aaaaaaaa-0000-4000-8000-000000000009.json");
            write(bad, "{bad json");
            bad.setLastModified(9000000L);
            // 临时残留文件也不该被当成归档
            write(new File(archive, "bbbbbbbb-0000-4000-8000-000000000004.tmp"), "{\"id\":\"nope\"}");

            List<Map<String, Object>> items = NotifyArchive.list(dir);
            eq(3, items.size(), "valid records only");
            eq(id1, items.get(0).get("id"), "newest mtime first");
            eq(id3, items.get(1).get("id"), "middle mtime second");
            eq(id2, items.get(2).get("id"), "oldest mtime last");
            eq("旧/标题", items.get(2).get("title"), "legacy \\/ escape decoded");
        } finally {
            deleteTree(dir);
        }
    }

    private static void keepsAtMost100() throws Exception {
        File dir = tempDir("cap");
        try {
            File archive = new File(dir, NotifyArchive.DIR_NAME);
            check(archive.mkdirs(), "archive dir");
            long base = 1600000000000L;
            String[] ids = new String[102];
            for (int i = 0; i < 102; i++) {
                String id = String.format("10000000-0000-4000-8000-%012d", i);
                ids[i] = id;
                File f = new File(archive, id + ".json");
                write(f, "{\"id\":\"" + id + "\",\"time\":" + (base + i) + ",\"title\":\"old-" + i + "\",\"text\":\"x\"}");
                check(f.setLastModified(base + i * 1000L), "mtime old " + i);
            }
            List<Map<String, Object>> before = NotifyArchive.list(dir);
            eq(100, before.size(), "list caps at 100 even with 102 files");
            eq(ids[101], before.get(0).get("id"), "list cap keeps newest first");
            eq(ids[2], before.get(99).get("id"), "list cap drops the two oldest");

            String newId = NotifyArchive.save(dir, "NEWEST", "fresh");
            List<Map<String, Object>> after = NotifyArchive.list(dir);
            eq(100, after.size(), "save prunes to 100");
            eq(newId, after.get(0).get("id"), "saved record is newest");
            eq(ids[3], after.get(99).get("id"), "three oldest pruned after adding one");
            check(!new File(archive, ids[0] + ".json").exists(), "oldest pruned");
            check(!new File(archive, ids[1] + ".json").exists(), "second oldest pruned");
            check(!new File(archive, ids[2] + ".json").exists(), "third oldest pruned");
            check(new File(archive, ids[3] + ".json").isFile(), "fourth oldest retained");
            eq(100, archive.listFiles(new java.io.FileFilter() {
                public boolean accept(File f) { return f.getName().endsWith(".json"); }
            }).length, "archive directory holds exactly 100 json files");
        } finally {
            deleteTree(dir);
        }
    }
}

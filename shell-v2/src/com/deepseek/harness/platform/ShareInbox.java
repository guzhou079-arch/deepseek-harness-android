package com.deepseek.harness.platform;

import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Environment;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * 分享收件箱（Android 侧）：把 ACTION_SEND/SEND_MULTIPLE 的临时授权内容复制进 App 私有
 * cache/incoming-shares/&lt;uuid&gt;/（上限沿用旧壳：16 附件、单文件 16MB、批量 32MB、文本 256K、
 * 最多 8 个待处理批次），并尽力在 /sdcard/DeepSeekHarness/shares/&lt;日期&gt;/ 另存一份。
 * 文件格式与读取逻辑在纯类 ShareStore；这里只做 Intent/ContentResolver 搬运。
 */
public final class ShareInbox {

    private final Context app;
    private final ShareStore store;

    public ShareInbox(Context context) {
        this.app = context.getApplicationContext();
        this.store = new ShareStore(new File(this.app.getCacheDir(), "incoming-shares"));
    }

    public ShareStore store() {
        return store;
    }

    /** 入队一个分享 Intent，返回提交后的 manifest。 */
    public Map<String, Object> enqueue(Intent intent) throws Exception {
        synchronized (ShareStore.class) {
            File root = store.rootDir();
            if (!root.isDirectory() && !root.mkdirs()) throw new IOException("无法准备分享收件箱");
            if (store.pending().size() >= ShareStore.MAX_PENDING) {
                throw new IOException("分享收件箱已满，请先处理聊天框中的待收内容");
            }
            String id = UUID.randomUUID().toString();
            File dir = store.batchDir(id);
            if (!dir.mkdir()) throw new IOException("无法保存分享内容");
            boolean committed = false;
            try {
                Map<String, Object> item = new LinkedHashMap<String, Object>();
                item.put("id", id);
                item.put("createdAt", Long.valueOf(System.currentTimeMillis()));
                String text = "";
                CharSequence body = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
                if (body != null) text = body.toString();
                String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
                if (subject != null && !subject.isEmpty() && !subject.equals(text)) text = subject + "\n" + text;
                LinkedHashSet<Uri> uris = new LinkedHashSet<Uri>();
                if (Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction())) {
                    ArrayList<Uri> list = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                    if (list != null) uris.addAll(list);
                } else {
                    Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
                    if (uri != null) uris.add(uri);
                }
                ClipData clip = intent.getClipData();
                if (clip != null) {
                    for (int i = 0; i < Math.min(clip.getItemCount(), 64); i++) {
                        ClipData.Item c = clip.getItemAt(i);
                        if (c.getUri() != null) uris.add(c.getUri());
                        else if (body == null && c.getText() != null) text += (text.isEmpty() ? "" : "\n") + c.getText();
                    }
                }
                List<Object> errors = new ArrayList<Object>();
                if (text.length() > ShareStore.MAX_TEXT) {
                    text = text.substring(0, ShareStore.MAX_TEXT);
                    errors.add("文本超过 256K 字符，已截取前段");
                }
                item.put("text", text);
                List<Object> files = new ArrayList<Object>();
                long total = 0L;
                int index = 0;
                ContentResolver resolver = app.getContentResolver();
                for (Uri uri : uris) {
                    if (uri == null) continue;
                    if (index >= ShareStore.MAX_FILES) {
                        errors.add("最多接收 16 个附件，其余未导入");
                        break;
                    }
                    if (!"content".equals(uri.getScheme())
                            || (app.getPackageName() + ".logshare").equals(uri.getAuthority())) {
                        errors.add("附件需要发送方提供可读取的内容 URI");
                        continue;
                    }
                    File target = new File(dir, "file-" + index);
                    String name = "附件-" + (index + 1);
                    try {
                        Cursor cursor = resolver.query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null);
                        if (cursor != null) {
                            try {
                                if (cursor.moveToFirst() && !cursor.isNull(0)) name = cursor.getString(0);
                            } finally {
                                cursor.close();
                            }
                        }
                        name = name.replaceAll("[\\\\/\\p{Cntrl}]", "_");
                        if (name.length() > 160) name = name.substring(0, 160);
                        if (name.isEmpty()) name = "附件-" + (index + 1);
                        String mime = resolver.getType(uri);
                        if (mime == null || !mime.matches("[A-Za-z0-9.+_-]+/[A-Za-z0-9.+_-]+")) {
                            mime = "application/octet-stream";
                        }
                        long count = 0L;
                        InputStream in = resolver.openInputStream(uri);
                        if (in == null) throw new IOException("无法打开附件");
                        FileOutputStream out = new FileOutputStream(target);
                        try {
                            byte[] buffer = new byte[32768];
                            int n;
                            while ((n = in.read(buffer)) != -1) {
                                count += n;
                                if (count > ShareStore.MAX_FILE || total + count > ShareStore.MAX_BATCH) {
                                    throw new IOException("附件超过单文件 16MB 或本次 32MB 限制");
                                }
                                out.write(buffer, 0, n);
                            }
                        } finally {
                            try { in.close(); } catch (Throwable ignored) {}
                            try { out.close(); } catch (Throwable ignored) {}
                        }
                        Map<String, Object> file = new LinkedHashMap<String, Object>();
                        file.put("index", Long.valueOf(index));
                        file.put("name", name);
                        file.put("mime", mime);
                        file.put("bytes", Long.valueOf(count));
                        files.add(file);
                        total += count;
                        index++;
                    } catch (Exception e) {
                        if (target.exists() && !target.delete()) throw new IOException("无法清理未完成附件");
                        errors.add(name + ": " + (e.getMessage() == null ? "附件读取失败" : e.getMessage()));
                    }
                }
                item.put("files", files);
                item.put("errors", errors);
                String landed = archive(dir, files, text);
                if (landed != null) item.put("archive", landed);
                store.writeManifest(id, item);
                committed = true;
                return item;
            } finally {
                if (!committed) {
                    try { store.ack(id); } catch (Throwable ignored) {}
                }
            }
        }
    }

    /** 另存一份到 /sdcard/DeepSeekHarness/shares/&lt;日期&gt;/；失败只少一份副本，不影响入队。 */
    private String archive(File dir, List<Object> files, String text) {
        try {
            File shares = new File(Environment.getExternalStorageDirectory(), "DeepSeekHarness/shares");
            String dayName = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            String stamp = new SimpleDateFormat("HHmmss", Locale.US).format(new Date());
            File day = new File(shares, dayName);
            if (!day.isDirectory() && !day.mkdirs()) return null;
            boolean wrote = false;
            for (int i = 0; i < files.size(); i++) {
                Object raw = files.get(i);
                if (!(raw instanceof Map)) continue;
                Map<?, ?> file = (Map<?, ?>) raw;
                String name = String.valueOf(file.get("name") == null ? ("附件-" + (i + 1)) : file.get("name"));
                File source = new File(dir, "file-" + i);
                if (!source.isFile()) continue;
                File out = new File(day, stamp + "-" + name);
                for (int n = 2; out.exists() && n < 1000; n++) out = new File(day, stamp + "-" + n + "-" + name);
                FileInputStream in = new FileInputStream(source);
                FileOutputStream os = new FileOutputStream(out);
                try {
                    byte[] buffer = new byte[32768];
                    int n;
                    while ((n = in.read(buffer)) != -1) os.write(buffer, 0, n);
                } finally {
                    try { in.close(); } catch (Throwable ignored) {}
                    try { os.close(); } catch (Throwable ignored) {}
                }
                wrote = true;
            }
            if (text != null && !text.isEmpty()) {
                OutputStream os = new FileOutputStream(new File(day, stamp + "-分享文本.txt"));
                try {
                    os.write(text.getBytes("UTF-8"));
                } finally {
                    os.close();
                }
                wrote = true;
            }
            return wrote ? "/sdcard/DeepSeekHarness/shares/" + dayName : null;
        } catch (Throwable e) {
            return null;
        }
    }
}

package com.deepseek.harness.platform;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.util.Base64;

import java.io.File;
import java.io.FileNotFoundException;
import java.nio.charset.Charset;
import java.util.List;

/**
 * 旧壳文件/日志分享 URI 的只读兼容提供者（authority 保持 <包名>.logshare）。
 *
 * 新壳的 /open 文件动作与日志分享已经统一走 OpenFileProvider；保留这个入口只是为了
 * 历史会话或旧插件里已经发出去的 content://<包名>.logshare/... 链接还能打开。
 * 路径边界复用 OpenPathPolicy，与 /open 同一份规则，不沿用旧壳更宽松的白名单。
 *
 * 支持两种旧 URI 形状：
 *   content://<包名>.logshare/abs/<base64url(绝对路径)>
 *   content://<包名>.logshare/<cache/share 下的纯文件名>
 */
public final class LogShareProvider extends ContentProvider {

    private static final Charset UTF8 = Charset.forName("UTF-8");
    private static final String PATH_ABS = "abs";

    /** 旧壳使用的 authority；三版本共存时各自独立。 */
    public static String authorityOf(Context ctx) {
        return ctx.getPackageName() + ".logshare";
    }

    /** 待分享日志等文件原来统一放 cache/share；兼容旧 URI 时需要按此目录取名字。 */
    static File shareDir(Context ctx) {
        File dir = new File(ctx.getCacheDir(), "share");
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public String getType(Uri uri) {
        File file = resolve(uri);
        if (file == null) return null;
        if (file.isDirectory()) return OpenMime.DIRECTORY;
        return OpenMime.forFile(file);
    }

    /** 多数分享目标会查 DISPLAY_NAME 与 SIZE 来显示文件名和大小。 */
    @Override
    public Cursor query(Uri uri, String[] projection, String selection,
                        String[] selectionArgs, String sortOrder) {
        File file = resolve(uri);
        if (file == null || !file.exists()) return null;
        String[] columns = projection;
        if (columns == null || columns.length == 0) {
            columns = new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        }
        MatrixCursor cursor = new MatrixCursor(columns, 1);
        Object[] row = new Object[columns.length];
        for (int i = 0; i < columns.length; i++) {
            String column = columns[i];
            if (OpenableColumns.DISPLAY_NAME.equals(column)) {
                row[i] = file.getName();
            } else if (OpenableColumns.SIZE.equals(column)) {
                row[i] = Long.valueOf(file.isDirectory() ? 0L : file.length());
            } else {
                row[i] = null;
            }
        }
        cursor.addRow(row);
        return cursor;
    }

    /** 接收方读文件走这里，只读。 */
    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File file = resolve(uri);
        if (file == null || !file.isFile()) throw new FileNotFoundException(String.valueOf(uri));
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        throw new UnsupportedOperationException("read-only provider");
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        throw new UnsupportedOperationException("read-only provider");
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        throw new UnsupportedOperationException("read-only provider");
    }

    /** URI → 真实文件；每次都用 OpenPathPolicy 重新校验，不信任 URI 里编码的内容。 */
    private File resolve(Uri uri) {
        if (uri == null) return null;
        List<String> segments = uri.getPathSegments();
        if (segments == null || segments.isEmpty()) return null;
        Context ctx = getContext();
        if (ctx == null) return null;
        if (segments.size() == 2 && PATH_ABS.equals(segments.get(0))) {
            String absolute = decodeAbs(segments.get(1));
            if (absolute == null || absolute.isEmpty()) return null;
            OpenPathPolicy.Verdict verdict = OpenPathPolicy.check(absolute,
                    OpenFileProvider.sharedRoot(ctx), OpenFileProvider.filesRoot(ctx));
            return verdict.ok ? new File(verdict.path) : null;
        }
        if (segments.size() != 1) return null;
        String name = segments.get(0);
        if (name.isEmpty() || name.indexOf('/') >= 0 || name.indexOf('\\') >= 0 || name.indexOf("..") >= 0) {
            return null;
        }
        return new File(shareDir(ctx), name);
    }

    private static String decodeAbs(String segment) {
        if (segment == null || segment.isEmpty()) return null;
        try {
            return new String(Base64.decode(segment, Base64.URL_SAFE | Base64.NO_WRAP), UTF8);
        } catch (Throwable bad) {
            return null;
        }
    }
}

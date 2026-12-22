package com.deepseek.harness.platform;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.util.Base64;

import java.io.File;
import java.io.FileNotFoundException;
import java.nio.charset.Charset;
import java.util.List;

/**
 * /open 的只读文件 ContentProvider。
 *
 * 为什么不用系统 DocumentsProvider：共享存储的 externalstorage provider 由 MANAGE_DOCUMENTS
 * 守着，普通 App 不能替它签读授权；App 私有目录（含 payload 下的聊天附件）更没有别的对外入口。
 * 自家 provider 的 uid 就是这个应用，配合 FLAG_GRANT_READ_URI_PERMISSION 只对本次交给系统
 * 应用的那一个 URI 临时授权；provider 本身 exported=false，别的应用拿不到未授权的路径。
 *
 * URI 形如 content://<包名>.openfile/abs/<base64url(绝对路径)>。openFile/query/getType 每次
 * 都用 OpenPathPolicy 重新校验路径，不直接信任 URI 里编码的内容。
 */
public final class OpenFileProvider extends ContentProvider {

    private static final Charset UTF8 = Charset.forName("UTF-8");
    private static final String PATH_ABS = "abs";

    public static String authority(Context ctx) {
        return ctx.getPackageName() + ".openfile";
    }

    /** 把校验过的绝对路径编码成只读 content:// URI；真正读取时 provider 会再次校验。 */
    public static Uri uriForPath(Context ctx, String absolutePath) {
        String encoded = Base64.encodeToString(absolutePath.getBytes(UTF8), Base64.URL_SAFE | Base64.NO_WRAP);
        return Uri.parse("content://" + authority(ctx) + "/" + PATH_ABS + "/" + encoded);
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
        // 与 /open 的 Intent 类型同源：无后缀附件也读文件头嗅探，失败回 * / *。
        return OpenMime.forFile(file);
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs,
                        String sortOrder) {
        File file = resolve(uri);
        if (file == null) return null;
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

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new SecurityException("只读 provider");
        File file = resolve(uri);
        if (file == null) throw new FileNotFoundException("URI 不在允许范围或路径无效");
        if (!file.isFile()) throw new FileNotFoundException("不是可读文件");
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        throw new UnsupportedOperationException("只读 provider");
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        throw new UnsupportedOperationException("只读 provider");
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        throw new UnsupportedOperationException("只读 provider");
    }

    /** URI → 真实文件；只认 /abs/<base64url> 一种形状，且必须重新过 OpenPathPolicy。 */
    private File resolve(Uri uri) {
        if (uri == null) return null;
        List<String> segments = uri.getPathSegments();
        if (segments == null || segments.size() != 2 || !PATH_ABS.equals(segments.get(0))) return null;
        String absolute = decodeAbs(segments.get(1));
        if (absolute == null || absolute.isEmpty()) return null;
        Context ctx = getContext();
        if (ctx == null) return null;
        OpenPathPolicy.Verdict verdict = OpenPathPolicy.check(absolute, sharedRoot(ctx), filesRoot(ctx));
        return verdict.ok ? new File(verdict.path) : null;
    }

    private static String decodeAbs(String segment) {
        if (segment == null || segment.isEmpty()) return null;
        try {
            return new String(Base64.decode(segment, Base64.URL_SAFE | Base64.NO_WRAP), UTF8);
        } catch (Throwable bad) {
            return null;
        }
    }

    static String sharedRoot(Context ctx) {
        try {
            return Environment.getExternalStorageDirectory().getAbsolutePath();
        } catch (Throwable unavailable) {
            return null;
        }
    }

    static String filesRoot(Context ctx) {
        try {
            return ctx.getFilesDir().getAbsolutePath();
        } catch (Throwable unavailable) {
            return null;
        }
    }
}

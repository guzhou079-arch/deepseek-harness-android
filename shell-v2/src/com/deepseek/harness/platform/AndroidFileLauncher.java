package com.deepseek.harness.platform;

import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.provider.DocumentsContract;

/**
 * /open 的 Android 落点：把已经过 OpenPathPolicy 校验的真实路径变成 content:// URI，
 * 用临时读授权交给系统应用（不复制文件、不改权限）。
 *
 * 共享存储与 App 私有工作区的文件都走自家 OpenFileProvider：targetSdk 28 下 file:// URI
 * 会被 FileUriExposedException 挡掉，而 externalstorage 的文档 URI 不归本应用所有、
 * 没法代签读授权。reveal 在共享存储上优先用 externalstorage 的目录 URI 打开文件夹，
 * 系统不接时退回直接打开文件并标 fallback；私有目录的 reveal 由 OpenRoute 先行降级。
 *
 * 所有对外 startActivity 都要求本应用在前台：Android 10+ 后台启动界面会被系统静默拦掉，
 * 与其回 ok 却什么都没发生，不如明确报错让调用方提示用户。
 */
public final class AndroidFileLauncher implements OpenRoute.Launcher {

    private static final String EXTERNAL_STORAGE_DOCUMENTS = "com.android.externalstorage.documents";
    private static final String PRIMARY_DOC_ID = "primary:";
    private static final String FOREGROUND_REQUIRED = "请先把当前应用切回前台，再打开或分享文件";

    private final Context app;

    public AndroidFileLauncher(Context context) {
        this.app = context.getApplicationContext();
    }

    public OpenRoute.Launch view(String canonicalPath, String mime) {
        if (!AppForeground.is()) return OpenRoute.Launch.fail(FOREGROUND_REQUIRED);
        Uri uri = OpenFileProvider.uriForPath(app, canonicalPath);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, mime);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        return start(intent, OpenRoute.ACTION_VIEW, "系统里没有能打开它的应用");
    }

    public OpenRoute.Launch share(String canonicalPath, String mime) {
        if (!AppForeground.is()) return OpenRoute.Launch.fail(FOREGROUND_REQUIRED);
        Uri uri = OpenFileProvider.uriForPath(app, canonicalPath);
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType(mime);
        send.putExtra(Intent.EXTRA_STREAM, uri);
        // EXTRA_STREAM 之外的 ClipData 是授权随 Intent（含系统分享面板转发）传播的可靠载体。
        send.setClipData(ClipData.newRawUri("", uri));
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        Intent chooser = Intent.createChooser(send, "分享");
        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        return start(chooser, OpenRoute.ACTION_SHARE, "系统里没有能接收分享的应用");
    }

    public OpenRoute.Launch reveal(String canonicalPath, String sharedRelative, String mime, boolean directory) {
        if (!AppForeground.is()) return OpenRoute.Launch.fail(FOREGROUND_REQUIRED);
        String folder = sharedRelative == null ? "" : sharedRelative;
        if (!directory) {
            int cut = folder.lastIndexOf('/');
            folder = cut < 0 ? "" : folder.substring(0, cut);
        }
        String documentId = PRIMARY_DOC_ID + folder;
        Uri folderUri = DocumentsContract.buildDocumentUri(EXTERNAL_STORAGE_DOCUMENTS, documentId);
        Intent openFolder = new Intent(Intent.ACTION_VIEW);
        openFolder.setDataAndType(folderUri, OpenMime.DIRECTORY);
        // externalstorage 的 URI 属于系统 DocumentsProvider，不能由本应用追加读授权；
        // 能处理目录 URI 的文件管理器自己具备文档访问权限。
        openFolder.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            app.startActivity(openFolder);
            return OpenRoute.Launch.ok(OpenRoute.ACTION_REVEAL, false);
        } catch (ActivityNotFoundException noFolderHandler) {
            // 系统没有直接认目录 URI 的文件管理器，下面退回打开文件本身。
        } catch (SecurityException noGrant) {
            // 目录 URI 不可用时同样走回退，保证按钮有反馈，别假装已经打开文件夹。
        } catch (Throwable unavailable) {
            // 同上：启动失败不吞结果，交给回退或错误上报。
        }
        if (!directory) {
            OpenRoute.Launch fallback = view(canonicalPath, mime);
            if (fallback.ok) return OpenRoute.Launch.ok(OpenRoute.ACTION_VIEW, true);
            return OpenRoute.Launch.fail(fallback.error == null ? "系统里没有能打开它的应用" : fallback.error);
        }
        return OpenRoute.Launch.fail("系统里没有能打开这个文件夹的应用");
    }

    private OpenRoute.Launch start(Intent intent, String action, String notFoundMessage) {
        try {
            app.startActivity(intent);
            return OpenRoute.Launch.ok(action, false);
        } catch (ActivityNotFoundException notFound) {
            return OpenRoute.Launch.fail(notFoundMessage);
        } catch (SecurityException denied) {
            return OpenRoute.Launch.fail("系统拒绝了这次文件打开请求");
        } catch (Throwable failed) {
            return OpenRoute.Launch.fail("系统打不开（路径可能已失效或不可读）");
        }
    }
}

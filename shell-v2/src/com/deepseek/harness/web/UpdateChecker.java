package com.deepseek.harness.web;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.ConnectException;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.UnknownHostException;
import java.util.Locale;

import javax.net.ssl.SSLException;

/**
 * 关于页的「检查更新」。
 *
 * 唯一更新源是 GitHub；Gitee 副本已停更，两边都查只会让旧副本盖掉新版本。
 * 新壳还没有应用内下载、校验与安装这整套流程，所以这里只比对版本并跳转发布页，
 * 不伪造一个装不上的「立即更新」。
 *
 * 动作立即返回，网络与解析都在后台线程；结果回到主线程时再检查 Activity 状态，
 * 避免页面已关闭还去弹窗。同一时间只允许一个检查在跑。
 */
final class UpdateChecker {

    private static final String TAG = "UpdateChecker";
    private static final String REPO_PREFIX =
            "https://github.com/guzhou079-arch/deepseek-harness-android";
    private static final String GH_RELEASES_API =
            "https://api.github.com/repos/guzhou079-arch/deepseek-harness-android/releases/latest";
    private static final String GH_RELEASES_PAGE = REPO_PREFIX + "/releases";
    private static final int CONNECT_TIMEOUT_MS = 6000;
    private static final int READ_TIMEOUT_MS = 8000;
    private static final int MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

    private static final Object LOCK = new Object();
    private static boolean checking;

    private UpdateChecker() {}

    /** update.check 的实现：立即返回，结果用 Toast / 对话框反馈。 */
    static String check(final Activity activity) {
        if (activity == null) return fail("缺少界面上下文");
        final Context app = activity.getApplicationContext();
        // 开发者共存版与官方版包名不同，更新源只认官方 release：不检查，也不导去下载。
        if (app != null && app.getPackageName().endsWith(".dev")) {
            return fail("开发者共存版不提供官方更新检查");
        }
        synchronized (LOCK) {
            if (checking) {
                toastOnMain(app, "正在检查更新，请稍候…");
                return ok("正在检查更新，请稍候…");
            }
            checking = true;
        }
        toastOnMain(app, "正在检查更新…");
        try {
            Thread worker = new Thread(new Runnable() {
                public void run() {
                    try {
                        String local = localVersion(app);
                        if (local.isEmpty()) {
                            deliverFailure(activity, "读不到当前应用版本");
                            return;
                        }
                        ReleaseInfo latest;
                        try {
                            latest = fetchLatestRelease();
                        } catch (CheckException e) {
                            deliverFailure(activity, e.getMessage());
                            return;
                        }
                        deliverRelease(activity, local, latest);
                    } catch (Throwable t) {
                        deliverFailure(activity, "检查更新出错：" + describe(t));
                    } finally {
                        synchronized (LOCK) {
                            checking = false;
                        }
                    }
                }
            }, "update-check");
            worker.setDaemon(true);
            worker.start();
        } catch (Throwable t) {
            synchronized (LOCK) {
                checking = false;
            }
            return fail("无法启动检查更新线程");
        }
        return ok("正在检查更新…");
    }

    // ------------------------------------------------------------ 网络

    /**
     * 请求 GitHub 的 releases/latest 并解析出发布信息。
     * 所有失败都转成可读原因抛给调用方，不返回半截数据去参与版本比较。
     */
    private static ReleaseInfo fetchLatestRelease() throws CheckException {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(GH_RELEASES_API).openConnection();
            c.setConnectTimeout(CONNECT_TIMEOUT_MS);
            c.setReadTimeout(READ_TIMEOUT_MS);
            c.setInstanceFollowRedirects(true);
            c.setUseCaches(false);
            c.setRequestProperty("User-Agent", "dsh-android");
            c.setRequestProperty("Accept", "application/vnd.github+json");
            int code = c.getResponseCode();
            if (code != 200) throw new CheckException(httpReason(code));

            InputStream in = c.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try {
                byte[] buf = new byte[8192];
                int n;
                int total = 0;
                while ((n = in.read(buf)) > 0) {
                    total += n;
                    if (total > MAX_RESPONSE_BYTES) {
                        throw new CheckException("GitHub 返回内容过大，无法解析");
                    }
                    out.write(buf, 0, n);
                }
            } finally {
                try { in.close(); } catch (Throwable ignored) {}
            }

            JSONObject obj;
            try {
                obj = new JSONObject(new String(out.toByteArray(), "UTF-8"));
            } catch (Throwable t) {
                throw new CheckException("GitHub 返回的数据无法解析");
            }
            String tag = obj.optString("tag_name", "").trim();
            if (tag.isEmpty()) throw new CheckException("GitHub 返回里没有版本号");

            ReleaseInfo info = new ReleaseInfo();
            info.tag = tag;
            String page = obj.optString("html_url", "").trim();
            info.pageUrl = isReleaseUrl(page) ? page : GH_RELEASES_PAGE;
            JSONArray assets = obj.optJSONArray("assets");
            if (assets != null) {
                for (int i = 0; i < assets.length(); i++) {
                    JSONObject a = assets.optJSONObject(i);
                    if (a == null) continue;
                    String an = a.optString("name", "");
                    if (!an.toLowerCase(Locale.US).endsWith(".apk")) continue;
                    info.apkName = an;
                    info.apkSize = a.optLong("size", 0L);
                    break;
                }
            }
            return info;
        } catch (CheckException e) {
            throw e;
        } catch (Throwable t) {
            throw new CheckException(networkReason(t));
        } finally {
            if (c != null) try { c.disconnect(); } catch (Throwable ignored) {}
        }
    }

    private static String httpReason(int code) {
        if (code == 403 || code == 429) {
            return "GitHub 返回 HTTP " + code + "（可能触发了访问频率限制，稍后再试）";
        }
        if (code == 404) return "GitHub 返回 HTTP 404（没找到仓库的发布）";
        return "GitHub 返回 HTTP " + code;
    }

    private static String networkReason(Throwable t) {
        if (t instanceof UnknownHostException) return "连不上 GitHub（域名解析失败）";
        if (t instanceof SocketTimeoutException) return "连不上 GitHub（连接或读取超时）";
        if (t instanceof ConnectException) return "连不上 GitHub（网络不通）";
        if (t instanceof SSLException) return "访问 GitHub 失败（TLS 握手失败）";
        if (t instanceof IOException) return "网络请求失败：" + describe(t);
        return "检查更新出错：" + describe(t);
    }

    // ------------------------------------------------------------ 版本比较

    /**
     * release 标签 → 纯版本号：去掉 v/V 前缀，以及第一个 - 之后的后缀（-lite / -beta 等）。
     * 不采用「全文删 v」——那会把版本号里本来就有的字母一起改掉。
     */
    static String normalizeTag(String tag) {
        String t = tag == null ? "" : tag.trim();
        if (t.startsWith("v") || t.startsWith("V")) t = t.substring(1);
        int dash = t.indexOf('-');
        if (dash >= 0) t = t.substring(0, dash);
        return t.trim();
    }

    /** 按数字段比较版本号；段数不一致时短的一侧补 0。 */
    static boolean isNewerVersion(String latest, String local) {
        String[] a = (latest == null ? "" : latest).split("\\.");
        String[] b = (local == null ? "" : local).split("\\.");
        int n = Math.max(a.length, b.length);
        for (int i = 0; i < n; i++) {
            int x = i < a.length ? leadingInt(a[i]) : 0;
            int y = i < b.length ? leadingInt(b[i]) : 0;
            if (x != y) return x > y;
        }
        return false;
    }

    /** 取版本段的前导数字；带本地后缀的段（如 "21-rc1"）也能参与比较。 */
    private static int leadingInt(String s) {
        String t = s == null ? "" : s.trim();
        int i = 0;
        while (i < t.length() && Character.isDigit(t.charAt(i))) i++;
        if (i == 0) return 0;
        try {
            return Integer.parseInt(t.substring(0, i));
        } catch (Throwable ignored) {
            return 0;
        }
    }

    /**
     * 不是数字开头的标签不参与比较。仓库里还有 buildenv-* 这类非应用 release，
     * 万一它成了 latest，直接拿去做版本比较会得到「已是最新」的假结论。
     */
    private static boolean looksLikeVersion(String v) {
        return v != null && !v.isEmpty() && Character.isDigit(v.charAt(0));
    }

    private static String localVersion(Context app) {
        try {
            PackageInfo pi = app.getPackageManager().getPackageInfo(app.getPackageName(), 0);
            String v = pi == null ? null : pi.versionName;
            return v == null ? "" : v.trim();
        } catch (Throwable t) {
            log("read version", t);
            return "";
        }
    }

    // ------------------------------------------------------------ 结果与界面

    private static void deliverRelease(final Activity activity, final String local,
                                       final ReleaseInfo latest) {
        final String normalized = normalizeTag(latest.tag);
        if (!looksLikeVersion(normalized)) {
            deliverFailure(activity, "GitHub 最新发布（" + latest.tag + "）不是应用版本号");
            return;
        }
        final boolean newer = isNewerVersion(normalized, local);
        postToUi(activity, new Runnable() {
            public void run() {
                if (newer) showNewVersion(activity, local, latest);
                else toast(activity, "已是最新版本（" + local + "）");
            }
        });
    }

    private static void deliverFailure(final Activity activity, final String reason) {
        postToUi(activity, new Runnable() {
            public void run() {
                showFailure(activity, reason == null || reason.isEmpty() ? "未知原因" : reason);
            }
        });
    }

    /** 投到主线程并在真正执行前再确认 Activity 可用；已结束就丢弃结果，不弹窗。 */
    private static void postToUi(final Activity activity, final Runnable work) {
        if (activity == null || work == null) return;
        try {
            activity.runOnUiThread(new Runnable() {
                public void run() {
                    if (!alive(activity)) return;
                    try {
                        work.run();
                    } catch (Throwable t) {
                        log("show result", t);
                    }
                }
            });
        } catch (Throwable t) {
            log("post result", t);
        }
    }

    private static boolean alive(Activity activity) {
        try {
            return activity != null && !activity.isFinishing() && !activity.isDestroyed();
        } catch (Throwable t) {
            return activity != null && !activity.isFinishing();
        }
    }

    private static void showNewVersion(final Activity activity, String local, ReleaseInfo release) {
        StringBuilder msg = new StringBuilder();
        msg.append("当前版本：").append(local).append('\n');
        msg.append("最新版本：").append(release.tag);
        if (!release.apkName.isEmpty()) {
            msg.append("\n\n安装包：").append(release.apkName);
            if (release.apkSize > 0) {
                msg.append("（约 ").append(formatSize(release.apkSize)).append("）");
            }
        }
        msg.append("\n\n应用内下载安装暂未提供，请在 GitHub 发布页下载 APK 后安装。");
        final String pageUrl = release.pageUrl.isEmpty() ? GH_RELEASES_PAGE : release.pageUrl;
        try {
            new AlertDialog.Builder(activity)
                    .setTitle("发现新版本 " + release.tag)
                    .setMessage(msg.toString())
                    .setPositiveButton("打开 GitHub 下载", new DialogInterface.OnClickListener() {
                        public void onClick(DialogInterface d, int w) {
                            openReleasePage(activity, pageUrl);
                        }
                    })
                    .setNegativeButton("取消", null)
                    .show();
        } catch (Throwable t) {
            log("show new version dialog", t);
            toast(activity, "发现新版本 " + release.tag + "，请到 GitHub 发布页下载");
        }
    }

    private static void showFailure(final Activity activity, String reason) {
        String msg = "检查更新失败：" + reason + "\n\n可以稍后重试，或到 GitHub 发布页手动查看。";
        try {
            new AlertDialog.Builder(activity)
                    .setTitle("检查更新失败")
                    .setMessage(msg)
                    .setPositiveButton("打开 GitHub 发布页", new DialogInterface.OnClickListener() {
                        public void onClick(DialogInterface d, int w) {
                            openReleasePage(activity, GH_RELEASES_PAGE);
                        }
                    })
                    .setNegativeButton("关闭", null)
                    .show();
        } catch (Throwable t) {
            log("show failure dialog", t);
            toast(activity, "检查更新失败：" + reason);
        }
    }

    /** 沿用 open.url 的做法用系统浏览器打开，但只放行本仓库的发布页。 */
    private static void openReleasePage(Activity activity, String url) {
        String u = url == null ? "" : url.trim();
        if (!isReleaseUrl(u)) u = GH_RELEASES_PAGE;
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(u));
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            if (intent.resolveActivity(activity.getPackageManager()) == null) {
                toast(activity, "未找到可打开链接的应用");
                return;
            }
            activity.startActivity(intent);
        } catch (Throwable t) {
            log("open release page", t);
            toast(activity, "无法打开链接");
        }
    }

    private static boolean isReleaseUrl(String url) {
        return url != null && url.startsWith(REPO_PREFIX + "/releases");
    }

    // ------------------------------------------------------------ 小工具

    private static String formatSize(long bytes) {
        if (bytes >= 1048576L) {
            return String.format(Locale.US, "%.1f MB", bytes / 1048576.0);
        }
        if (bytes >= 1024L) return (bytes / 1024L) + " KB";
        return bytes + " B";
    }

    private static String describe(Throwable t) {
        if (t == null) return "未知错误";
        String m = t.getMessage();
        if (m != null && !m.trim().isEmpty()) return m.trim();
        String c = t.getClass().getSimpleName();
        return c == null || c.isEmpty() ? "未知错误" : c;
    }

    private static void toast(Activity activity, String msg) {
        if (activity == null || msg == null || msg.isEmpty()) return;
        try {
            com.deepseek.harness.i18n.NativeText.toast(activity, msg, Toast.LENGTH_SHORT);
        } catch (Throwable ignored) {}
    }

    /** 动作线程与后台线程用 Application Context 弹 Toast，不依赖 Activity 是否在前台。 */
    private static void toastOnMain(final Context app, final String msg) {
        if (app == null || msg == null || msg.isEmpty()) return;
        try {
            new Handler(Looper.getMainLooper()).post(new Runnable() {
                public void run() {
                    try {
                        com.deepseek.harness.i18n.NativeText.toast(app, msg, Toast.LENGTH_SHORT);
                    } catch (Throwable ignored) {}
                }
            });
        } catch (Throwable ignored) {}
    }

    private static String ok(String msg) {
        try {
            JSONObject o = new JSONObject();
            o.put("ok", true);
            if (msg != null && msg.length() > 0) o.put("msg", msg);
            return o.toString();
        } catch (Throwable ignored) {
            return "{\"ok\":true}";
        }
    }

    private static String fail(String msg) {
        try {
            JSONObject o = new JSONObject();
            o.put("ok", false);
            o.put("msg", msg == null || msg.isEmpty() ? "操作失败" : msg);
            return o.toString();
        } catch (Throwable ignored) {
            return "{\"ok\":false,\"msg\":\"操作失败\"}";
        }
    }

    private static void log(String where, Throwable t) {
        try {
            android.util.Log.w(TAG, where + ": " + t);
        } catch (Throwable ignored) {}
    }

    private static final class ReleaseInfo {
        String tag = "";
        String pageUrl = "";
        String apkName = "";
        long apkSize;
    }

    private static final class CheckException extends Exception {
        private static final long serialVersionUID = 1L;

        CheckException(String message) {
            super(message);
        }
    }
}

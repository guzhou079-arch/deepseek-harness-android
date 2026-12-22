package com.deepseek.harness.platform;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.util.Base64;

import java.io.ByteArrayOutputStream;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;

/**
 * /cua/apps 与 /cua/app/get 的 PackageManager 查询（Android 侧，读多写无）。
 *
 * 只列 ACTION_MAIN/CATEGORY_LAUNCHER 的可启动应用（需要清单里的 queries 声明才看得到全部）；
 * 授权身份用签名证书摘要参与哈希，换签不继承旧授权；图标缩成 PNG data URL 并保证 ≤65536 字符。
 */
final class CuaApps {

    private static final int ICON_MAX_CHARS = 65536;
    private static final int[] ICON_SIZES = {96, 72, 64, 48, 32};

    static final class Entry {
        final String pkg;
        final String label;

        Entry(String pkg, String label) {
            this.pkg = pkg;
            this.label = label;
        }
    }

    private CuaApps() {}

    /** 已安装可启动应用，按 label 排序、按包名去重。 */
    static List<Entry> launchable(Context app) {
        LinkedHashMap<String, Entry> out = new LinkedHashMap<String, Entry>();
        PackageManager pm = app.getPackageManager();
        if (pm == null) return new ArrayList<Entry>();
        Intent intent = new Intent(Intent.ACTION_MAIN);
        intent.addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> infos = null;
        try {
            infos = pm.queryIntentActivities(intent, 0);
        } catch (Throwable ignored) {
        }
        if (infos != null) {
            for (int i = 0; i < infos.size(); i++) {
                ResolveInfo ri = infos.get(i);
                if (ri == null || ri.activityInfo == null) continue;
                String pkg = ri.activityInfo.packageName;
                if (pkg == null || pkg.isEmpty() || out.containsKey(pkg)) continue;
                String label = "";
                try {
                    CharSequence cs = ri.loadLabel(pm);
                    if (cs != null) label = cs.toString().trim();
                } catch (Throwable ignored) {
                }
                if (label.isEmpty()) label = labelOf(pm, pkg);
                if (label.isEmpty()) label = pkg;
                out.put(pkg, new Entry(pkg, label));
            }
        }
        List<Entry> list = new ArrayList<Entry>(out.values());
        Collections.sort(list, new Comparator<Entry>() {
            public int compare(Entry a, Entry b) {
                int c = a.label.toLowerCase(Locale.US).compareTo(b.label.toLowerCase(Locale.US));
                return c != 0 ? c : a.pkg.compareTo(b.pkg);
            }
        });
        return list;
    }

    /** 大小写不敏感的 label/包名子串过滤；query 为 null 或空串时返回全部。 */
    static List<Entry> filter(List<Entry> all, String query) {
        if (query == null || query.isEmpty()) return all;
        String needle = query.toLowerCase(Locale.US);
        List<Entry> out = new ArrayList<Entry>();
        for (int i = 0; i < all.size(); i++) {
            Entry e = all.get(i);
            if (e.pkg.toLowerCase(Locale.US).contains(needle) || e.label.toLowerCase(Locale.US).contains(needle)) {
                out.add(e);
            }
        }
        return out;
    }

    /**
     * selector 支持精确包名、可选的 pkg: 前缀、精确 label（大小写不敏感）；重名 label 直接拒。
     * 可启动列表里找不到时再尝试按已安装包名精确取（非 launcher 包也可被 getApp 识别）。
     */
    static Entry find(Context app, String selector) {
        if (selector == null || selector.isEmpty()) return null;
        String sel = selector.startsWith("pkg:") ? selector.substring(4) : selector;
        if (sel.isEmpty()) return null;
        List<Entry> all = launchable(app);
        String low = sel.toLowerCase(Locale.US);
        Entry exactPkg = null;
        List<Entry> exactLabels = new ArrayList<Entry>();
        List<Entry> insensitivePkgs = new ArrayList<Entry>();
        for (int i = 0; i < all.size(); i++) {
            Entry e = all.get(i);
            if (exactPkg == null && e.pkg.equals(sel)) exactPkg = e;
            if (e.pkg.toLowerCase(Locale.US).equals(low)) insensitivePkgs.add(e);
            if (e.label.equalsIgnoreCase(sel)) exactLabels.add(e);
        }
        if (exactPkg != null) return exactPkg;
        if (exactLabels.size() == 1) return exactLabels.get(0);
        if (exactLabels.size() > 1) throw new IllegalArgumentException("selector 匹配到多个同名应用，请改用包名: " + sel);
        if (insensitivePkgs.size() == 1) return insensitivePkgs.get(0);
        if (insensitivePkgs.size() > 1) throw new IllegalArgumentException("selector 匹配到多个应用，请改用精确包名: " + sel);
        try {
            PackageManager pm = app.getPackageManager();
            if (pm != null) {
                ApplicationInfo info = pm.getApplicationInfo(sel, 0);
                if (info != null) {
                    String label = labelOf(pm, sel);
                    return new Entry(sel, label.isEmpty() ? sel : label);
                }
            }
        } catch (Throwable ignored) {
        }
        return null;
    }

    static String label(Context app, String pkg) {
        try {
            PackageManager pm = app.getPackageManager();
            String label = labelOf(pm, pkg);
            return label.isEmpty() ? pkg : label;
        } catch (Throwable ignored) {
            return pkg;
        }
    }

    private static String labelOf(PackageManager pm, String pkg) {
        if (pm == null || pkg == null) return "";
        try {
            ApplicationInfo info = pm.getApplicationInfo(pkg, 0);
            if (info == null) return "";
            CharSequence cs = pm.getApplicationLabel(info);
            return cs == null ? "" : cs.toString().trim();
        } catch (Throwable ignored) {
            return "";
        }
    }

    /** 签名证书（多签名按顺序拼接）的 SHA-256 十六进制；取不到返回 null。 */
    static String signerSha256(Context app, String pkg) {
        PackageManager pm = app.getPackageManager();
        if (pm == null) return null;
        PackageInfo info = null;
        try {
            info = pm.getPackageInfo(pkg, PackageManager.GET_SIGNING_CERTIFICATES);
        } catch (Throwable ignored) {
            try {
                info = pm.getPackageInfo(pkg, 0);
            } catch (Throwable ignoredAgain) {
            }
        }
        if (info == null) return null;
        Signature[] sigs = null;
        if (Build.VERSION.SDK_INT >= 28) {
            try {
                SigningInfo signing = info.signingInfo;
                if (signing != null) {
                    sigs = signing.hasMultipleSigners()
                            ? signing.getApkContentsSigners()
                            : signing.getSigningCertificateHistory();
                }
            } catch (Throwable ignored) {
            }
        }
        if (sigs == null) {
            try {
                sigs = info.signatures;
            } catch (Throwable ignored) {
            }
        }
        if (sigs == null || sigs.length == 0) return null;
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            for (int i = 0; i < sigs.length; i++) {
                if (sigs[i] != null) md.update(sigs[i].toByteArray());
            }
            return CuaIdentity.hex(md.digest());
        } catch (Throwable ignored) {
            return null;
        }
    }

    /** 应用图标 → PNG data URL；超过 65536 字符或取不到时返回 null。 */
    static String iconDataUrl(Context app, String pkg) {
        PackageManager pm = app.getPackageManager();
        if (pm == null) return null;
        Drawable drawable;
        try {
            drawable = pm.getApplicationIcon(pkg);
        } catch (Throwable ignored) {
            return null;
        }
        if (drawable == null) return null;
        for (int i = 0; i < ICON_SIZES.length; i++) {
            int size = ICON_SIZES[i];
            Bitmap bmp = null;
            try {
                bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
                Canvas canvas = new Canvas(bmp);
                drawable.setBounds(0, 0, size, size);
                drawable.draw(canvas);
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                bmp.compress(Bitmap.CompressFormat.PNG, 100, out);
                byte[] png = out.toByteArray();
                String url = "data:image/png;base64," + Base64.encodeToString(png, Base64.NO_WRAP);
                if (url.length() <= ICON_MAX_CHARS && url.matches("^data:image/png;base64,[A-Za-z0-9+/]+={0,2}$")) {
                    return url;
                }
            } catch (Throwable ignored) {
            } finally {
                if (bmp != null) {
                    try { bmp.recycle(); } catch (Throwable ignored) {}
                }
            }
        }
        return null;
    }
}

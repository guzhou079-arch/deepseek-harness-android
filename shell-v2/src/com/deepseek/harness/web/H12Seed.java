package com.deepseek.harness.web;

import android.content.Context;
import android.content.res.AssetManager;
import android.net.Uri;
import android.util.Log;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import com.deepseek.harness.diag.FaultRecorder;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.ByteArrayInputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * 随壳打包的 Web 前端启动种子。
 *
 * 引擎就绪前，页面所需的 HTML、初始资源与启动插件批次由这里按清单从 assets 直接返回；
 * API、WebSocket 和后续插件仍会打到同源的引擎。清单是构建时生成的
 * h12-seed/seed-manifest.json；没有种子时返回 null，壳沿用引擎直连路径。
 */
final class H12Seed {
    private static final String TAG = "H12Seed";
    private static final String ASSET_DIR = "h12-seed";
    private static final String MANIFEST_ASSET = ASSET_DIR + "/seed-manifest.json";
    /** 在 H12 种子主文档的 head 开头注册内核支持的 __DSH_LOCALE__ 桥。 */
    private static final String LOCALE_BRIDGE_JS =
            "(function(){try{var n=window.dshNativeLocale;if(!n||window.__DSH_LOCALE__)return;"
            + "window.__DSH_LOCALE__={read:function(){return new Promise(function(ok,no){"
            + "try{ok(JSON.parse(n.read()));}catch(e){no(e);}});},"
            + "onChange:function(locale){try{document.cookie='dsh_locale='+encodeURIComponent(String(locale))+'; path=/; SameSite=Lax';}catch(e){}"
            + "try{n.onChange(String(locale));}catch(e){}}};"
            + "}catch(e){}})();";

    static final class Row {
        final String file;
        final String mime;
        final String encoding;

        Row(String file, String mime, String encoding) {
            this.file = file;
            this.mime = mime;
            this.encoding = encoding;
        }
    }

    private final AssetManager assets;
    private final Map<String, Row> rows;
    private final String releaseLabel;
    private final String payloadSha256;

    private H12Seed(AssetManager assets, Map<String, Row> rows, String releaseLabel, String payloadSha256) {
        this.assets = assets;
        this.rows = rows;
        this.releaseLabel = releaseLabel;
        this.payloadSha256 = payloadSha256;
    }

    /** 读取清单。缺失或损坏都返回 null，由调用方决定是否走旧路径。 */
    static H12Seed load(Context context) {
        AssetManager assets = context.getApplicationContext().getAssets();
        InputStream in = null;
        try {
            in = assets.open(MANIFEST_ASSET);
            JSONObject manifest = new JSONObject(readUtf8(in));
            int version = manifest.optInt("version", 0);
            if (version != 1) throw new IOException("unsupported seed manifest version " + version);
            JSONArray section = manifest.getJSONArray("rows");
            Map<String, Row> map = new HashMap<String, Row>();
            for (int i = 0; i < section.length(); i++) {
                JSONObject item = section.getJSONObject(i);
                String key = item.getString("key");
                String file = item.getString("file");
                String type = item.getString("type");
                if (!key.startsWith("/")) throw new IOException("bad seed key: " + key);
                if (!H12SeedPolicy.safeFile(file)) throw new IOException("bad seed file: " + file);
                String[] content = H12SeedPolicy.splitContentType(type);
                map.put(key, new Row(file, content[0], content[1]));
            }
            if (map.isEmpty()) throw new IOException("seed manifest has no rows");
            JSONObject release = manifest.optJSONObject("release");
            String label = release == null ? ""
                    : release.optString("version", "") + "/" + release.optString("commit", "");
            String payloadSha = manifest.optString("payloadManifestSha256", "");
            if (!payloadSha.matches("[0-9a-f]{64}")) {
                throw new IOException("seed manifest has no valid payload manifest sha256");
            }
            return new H12Seed(assets, map, label, payloadSha);
        } catch (FileNotFoundException e) {
            Log.i(TAG, "seed manifest not packaged; static seed disabled");
            return null;
        } catch (Throwable t) {
            FaultRecorder.logEvent(context, "H12", "seed manifest unusable: " + t);
            return null;
        } finally {
            if (in != null) {
                try {
                    in.close();
                } catch (IOException ignored) {
                }
            }
        }
    }

    String releaseLabel() {
        return releaseLabel;
    }

    String payloadManifestSha256() {
        return payloadSha256;
    }

    /**
     * 只接管同源、GET、且清单里有的资源；根文档只接管主框架请求，
     * 这样页面自己发起的登录和 verify 请求仍会落到真实引擎。
     */
    WebResourceResponse intercept(WebResourceRequest request, int enginePort) throws IOException {
        if (request == null || !H12SeedPolicy.isGet(request.getMethod())) return null;
        Uri uri = request.getUrl();
        if (uri == null) return null;
        if (!H12SeedPolicy.isLoopbackHttp(uri.getScheme(), uri.getHost())) return null;
        if (!H12SeedPolicy.matchesEnginePort(uri.getPort(), enginePort)) return null;

        String key = H12SeedPolicy.key(uri.getEncodedPath(), uri.getEncodedQuery());
        Row row = key == null ? null : rows.get(key);
        if (row == null) {
            String decoded = H12SeedPolicy.key(uri.getPath(), uri.getQuery());
            if (decoded != null && !decoded.equals(key)) {
                key = decoded;
                row = rows.get(key);
            }
        }
        if (row == null) return null;
        if (!H12SeedPolicy.allows(key, request.isForMainFrame())) return null;

        InputStream data = assets.open(ASSET_DIR + "/" + row.file);
        if (request.isForMainFrame() && row.mime != null && row.mime.startsWith("text/html")) {
            try {
                data = injectLocaleBridge(data);
            } catch (Throwable ignored) {
                // 注入失败时退回原始种子；不能让启动页因此失败。
                try { data = assets.open(ASSET_DIR + "/" + row.file); } catch (Throwable also) {}
            }
        }
        Map<String, String> headers = new HashMap<String, String>();
        headers.put("Cache-Control", "no-store");
        return new WebResourceResponse(row.mime, row.encoding, 200, "OK", headers, data);
    }

    private static InputStream injectLocaleBridge(InputStream in) throws IOException {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int n;
        while ((n = in.read(buffer)) != -1) bo.write(buffer, 0, n);
        try { in.close(); } catch (Throwable ignored) {}
        String html = new String(bo.toByteArray(), StandardCharsets.UTF_8);
        if (html.contains("__DSH_LOCALE__")) return new ByteArrayInputStream(bo.toByteArray());
        String script = "<script>" + LOCALE_BRIDGE_JS + "</script>";
        int head = html.indexOf("<head>");
        if (head >= 0) html = html.substring(0, head + 6) + script + html.substring(head + 6);
        else html = script + html;
        return new ByteArrayInputStream(html.getBytes(StandardCharsets.UTF_8));
    }

    private static String readUtf8(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int n;
        while ((n = in.read(buffer)) != -1) out.write(buffer, 0, n);
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }
}

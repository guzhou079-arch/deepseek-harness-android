package com.deepseek.harness.platform;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.bridge.SystemBridge;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStreamReader;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * GET /changelog：读取随包分发的 CHANGELOG.md（与旧壳同样的响应字段
 * {ok, version, path, text}，最多前 3000 行；version 取前 400 行里首个 "## v…" 标题）。
 *
 * 与旧壳免 token 不同，新壳只有 /status 公开；本路由同样要求 X-DSH-Token。
 * 候选文件按优先级传入：当前 payload 代的 dshroot、旧布局 dshroot、共享 dshhome。
 */
public final class ChangelogRoute implements SystemBridge.Route {

    public static final String PREFIX = "/changelog";
    private static final int MAX_LINES = 3000;
    private static final int VERSION_SCAN_LINES = 400;

    private final File[] candidates;

    public ChangelogRoute(File... candidates) {
        this.candidates = candidates == null ? new File[0] : candidates;
    }

    public BridgeResponse handle(BridgeRequest request) {
        if (!PREFIX.equals(request.path)) {
            return BridgeResponse.error(404, "NOT_FOUND", "未知更新日志路径");
        }
        if (!"GET".equals(request.method)) {
            return BridgeResponse.error(405, "METHOD_NOT_ALLOWED", "GET required");
        }
        File file = pick();
        if (file == null) {
            return legacyFailure("找不到 CHANGELOG.md（既不在 dshroot 也不在 dshhome）");
        }
        try {
            StringBuilder text = new StringBuilder();
            String version = "";
            BufferedReader reader = new BufferedReader(
                    new InputStreamReader(new FileInputStream(file), "UTF-8"));
            try {
                String line;
                int count = 0;
                while ((line = reader.readLine()) != null && count < MAX_LINES) {
                    if (version.isEmpty() && count < VERSION_SCAN_LINES) {
                        version = versionOf(line, version);
                    }
                    text.append(line).append('\n');
                    count++;
                }
            } finally {
                reader.close();
            }
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            out.put("version", version);
            out.put("path", file.getAbsolutePath());
            out.put("text", text.toString());
            return BridgeResponse.json(200, MiniJson.stringify(out));
        } catch (Throwable failure) {
            String message = failure.getMessage() == null ? String.valueOf(failure) : failure.getMessage();
            return legacyFailure("读取失败：" + message);
        }
    }

    private File pick() {
        for (int i = 0; i < candidates.length; i++) {
            File candidate = candidates[i];
            if (candidate != null && candidate.isFile()) return candidate;
        }
        return null;
    }

    private static String versionOf(String line, String current) {
        String t = line.trim();
        if (!t.startsWith("## v")) return current;
        String s = t.substring(3).trim();
        int cut = s.indexOf("——");
        if (cut > 0) s = s.substring(0, cut).trim();
        int space = s.indexOf(' ');
        if (space > 0) s = s.substring(0, space);
        return s;
    }

    private static BridgeResponse legacyFailure(String error) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.FALSE);
        out.put("error", error);
        return BridgeResponse.json(200, MiniJson.stringify(out));
    }
}

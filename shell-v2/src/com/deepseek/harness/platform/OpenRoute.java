package com.deepseek.harness.platform;

import com.deepseek.harness.bridge.BridgeLog;
import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.bridge.SystemBridge;

import java.io.File;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * POST /open：把文件交给系统应用（view=默认应用打开，share=系统分享，reveal=所在文件夹）。
 *
 * 请求体 {"path":"<绝对路径>","action":"view|reveal|share"}，action 缺省 view。响应保持旧
 * /open 与 dsh-doc-actions 约定的 JSON：成功 {ok:true,action,mime,fallback?}，失败
 * {ok:false,error}；非 POST 405、路径/JSON 不合法 400。路径边界统一交给 OpenPathPolicy，
 * 共享存储与 App 私有工作区都支持，私有文件通过 OpenFileProvider 的临时 URI 授权读取，
 * 不复制到公共目录。
 *
 * 纯逻辑（鉴权/路由/JSON 之外的部分）不直接引用 Android 类，Android 落点由 Launcher 注入，
 * 方便在没有 Android 运行时的环境里单测请求契约与路径判定。
 */
public final class OpenRoute implements SystemBridge.Route {

    public static final String PREFIX = "/open";
    /** 旧壳 /open-file：dsh-native-command 的原生打开约定，只带 path，没有 action。 */
    public static final String OPEN_FILE_PREFIX = "/open-file";
    public static final String ACTION_VIEW = "view";
    public static final String ACTION_REVEAL = "reveal";
    public static final String ACTION_SHARE = "share";

    /** App 内配置编辑器入口；配置文档走这里，不交给系统应用。 */
    public interface ConfigDocumentOpener {
        void open(String canonicalPath);
    }

    /** 一次系统动作的结果；action 是实际执行的动作（reveal 退化后为 view），fallback 供页面提示。 */
    public static final class Launch {
        public final boolean ok;
        public final String action;
        public final boolean fallback;
        public final String error;

        private Launch(boolean ok, String action, boolean fallback, String error) {
            this.ok = ok;
            this.action = action;
            this.fallback = fallback;
            this.error = error;
        }

        public static Launch ok(String action, boolean fallback) {
            return new Launch(true, action, fallback, null);
        }

        public static Launch fail(String error) {
            return new Launch(false, null, false, error);
        }
    }

    /** Android 落点（纯逻辑测试可注入假实现）。 */
    public interface Launcher {
        Launch view(String canonicalPath, String mime);

        Launch share(String canonicalPath, String mime);

        Launch reveal(String canonicalPath, String sharedRelative, String mime, boolean directory);
    }

    private final String sharedRoot;
    private final String filesRoot;
    private final Launcher launcher;
    private final BridgeLog log;
    private final ConfigDocumentOpener configDocument;

    public OpenRoute(String sharedRoot, String filesRoot, Launcher launcher, BridgeLog log) {
        this(sharedRoot, filesRoot, launcher, log, null);
    }

    public OpenRoute(String sharedRoot, String filesRoot, Launcher launcher, BridgeLog log,
                     ConfigDocumentOpener configDocument) {
        this.sharedRoot = sharedRoot;
        this.filesRoot = filesRoot;
        this.launcher = launcher;
        this.log = log;
        this.configDocument = configDocument;
    }

    public BridgeResponse handle(BridgeRequest request) {
        boolean legacyOpenFile = OPEN_FILE_PREFIX.equals(request.path);
        if (!PREFIX.equals(request.path) && !legacyOpenFile) {
            return BridgeResponse.error(404, "NOT_FOUND", "未知文件动作路由");
        }
        if (!"POST".equals(request.method)) {
            return BridgeResponse.error(405, "METHOD_NOT_ALLOWED", "只支持 POST");
        }
        String text = request.bodyText().trim();
        if (text.isEmpty()) return invalid("请求体不是 JSON 对象");
        Map<String, Object> body;
        try {
            body = MiniJson.parseObject(text);
        } catch (IllegalArgumentException bad) {
            return invalid("请求体不是 JSON 对象");
        }

        String rawPath;
        String action;
        try {
            rawPath = MiniJson.str(body, "path");
            action = MiniJson.str(body, "action");
        } catch (IllegalArgumentException bad) {
            return invalid("path/action 必须是字符串");
        }
        if (rawPath == null || rawPath.trim().isEmpty()) return invalid("缺少 path 参数");
        if (action == null || action.trim().isEmpty()) action = ACTION_VIEW;
        else action = action.trim();
        if (!ACTION_VIEW.equals(action) && !ACTION_REVEAL.equals(action) && !ACTION_SHARE.equals(action)) {
            return invalid("不认识的动作: " + action);
        }

        if (legacyOpenFile && configDocument != null && new File(rawPath).isAbsolute()
                && ConfigDocumentPolicy.isConfigDocument(rawPath, filesRoot)) {
            String canonical;
            try {
                canonical = new File(rawPath).getCanonicalPath();
            } catch (IOException bad) {
                return invalid("路径无法解析");
            }
            if (!new File(canonical).isFile()) return failure("配置文件不存在");
            configDocument.open(canonical);
            logEvent("OPEN config ok");
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            out.put("path", canonical);
            out.put("config", Boolean.TRUE);
            return BridgeResponse.json(200, MiniJson.stringify(out));
        }

        OpenPathPolicy.Verdict verdict = OpenPathPolicy.check(rawPath, sharedRoot, filesRoot);
        if (!verdict.ok) {
            logEvent("OPEN " + action + " rejected");
            return invalid(verdict.error);
        }
        File file = new File(verdict.path);
        boolean directory = file.isDirectory();
        // /open-file 没有 action 字段：说要打开一个目录，实际就是把它亮给系统文件管理器。
        if (directory && legacyOpenFile && ACTION_VIEW.equals(action)) action = ACTION_REVEAL;
        // 无后缀附件（content-addressed 文件名）由 forFile 读文件头嗅探，Intent 类型才有真实 MIME。
        String mime = directory ? OpenMime.DIRECTORY : OpenMime.forFile(file);

        if (ACTION_REVEAL.equals(action)) {
            if (verdict.root == OpenPathPolicy.ROOT_FILES) {
                // 私有目录没有可交给系统文件管理器的文件夹入口；退回直接打开文件，页面会明确提示。
                if (directory) return failure("App 私有目录里的文件夹不能在系统文件管理器中打开");
                if (!file.canRead()) return failure("没有读取这个文件的权限");
                Launch fallback = launcher.view(verdict.path, mime);
                if (fallback != null && fallback.ok) {
                    return respond(action, mime, Launch.ok(ACTION_VIEW, true));
                }
                return respond(action, mime, fallback);
            }
            return respond(action, mime, launcher.reveal(verdict.path, verdict.relative, mime, directory));
        }

        if (directory) {
            return invalid("目录不能用「" + (ACTION_SHARE.equals(action) ? "分享" : "打开") + "」，请用「文件夹」");
        }
        if (!file.canRead()) return failure("没有读取这个文件的权限");
        if (ACTION_SHARE.equals(action)) {
            return respond(action, mime, launcher.share(verdict.path, mime));
        }
        return respond(action, mime, launcher.view(verdict.path, mime));
    }

    private BridgeResponse respond(String requestedAction, String mime, Launch launch) {
        if (launch != null && launch.ok) {
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            out.put("action", launch.action == null ? requestedAction : launch.action);
            if (mime != null && !mime.isEmpty()) out.put("mime", mime);
            if (launch.fallback) out.put("fallback", Boolean.TRUE);
            logEvent("OPEN " + requestedAction + " ok" + (launch.fallback ? " fallback" : ""));
            return BridgeResponse.json(200, MiniJson.stringify(out));
        }
        String error = launch == null || launch.error == null || launch.error.isEmpty()
                ? "系统打不开（路径可能已失效或不可读）" : launch.error;
        logEvent("OPEN " + requestedAction + " failed");
        return failure(error);
    }

    /** 请求/路径不合法：HTTP 400 + {ok:false,error}，带 code 方便排查。 */
    private static BridgeResponse invalid(String error) {
        return BridgeResponse.error(400, "INVALID", error);
    }

    /** 业务失败（找不到应用、私有目录定位不了等）：保持旧 /open 的 HTTP 200 + {ok:false,error}。 */
    private static BridgeResponse failure(String error) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.FALSE);
        out.put("error", error == null || error.isEmpty() ? "打开失败" : error);
        return BridgeResponse.json(200, MiniJson.stringify(out));
    }

    /** 只记动作与结果，不记路径和 token；路径里可能带用户文件名或私有目录结构。 */
    private void logEvent(String line) {
        if (log == null) return;
        try {
            log.log(line);
        } catch (Throwable ignored) {
        }
    }
}

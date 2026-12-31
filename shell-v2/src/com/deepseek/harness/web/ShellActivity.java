package com.deepseek.harness.web;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewTreeObserver;
import android.view.Window;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import com.deepseek.harness.app.CoreService;
import com.deepseek.harness.app.EngineEnvironment;
import com.deepseek.harness.app.EnginePorts;
import com.deepseek.harness.app.EngineSupervisor;
import com.deepseek.harness.app.LocalToken;
import com.deepseek.harness.app.ShellUpgrade;
import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.diag.FaultRecorder;
import com.deepseek.harness.diag.StartupTrace;
import com.deepseek.harness.i18n.LocaleBridge;
import com.deepseek.harness.i18n.NativeText;
import com.deepseek.harness.platform.AppForeground;
import com.deepseek.harness.platform.DraftInputBridge;
import com.deepseek.harness.platform.NotifyIntentTag;
import com.deepseek.harness.platform.OverlayRoute;
import com.deepseek.harness.platform.PlatformHost;
import com.deepseek.harness.upgrade.PayloadLayout;

import org.json.JSONObject;
import org.json.JSONArray;

import java.io.File;
import java.io.RandomAccessFile;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 新壳 WebView 宿主（t066）。
 *
 * 边界（t065 §3.4）：
 *   - 只加载引擎回环源 http://127.0.0.1:<enginePort> 与壳自带兜底页；
 *   - 受信文档用 ShellActivity 自己的 URL 判定（onPageStarted 清零，onPageFinished 置位），
 *     JS 桥方法里只信这个 volatile 标志，不在桥线程碰 WebView；
 *   - 外链/非回环源一律交给系统 Intent，不在 WebView 内打开；
 *   - 文件选择必须实现 onShowFileChooser；麦克风/摄像头只对受信引擎文档放行；
 *   - 返回键先问页面（window.__dshBack），再回退历史，最后退出；
 *   - 主题色由页面 dshshell.onBg 上报，壳写状态栏/导航栏/WebView 底色。
 *
 * 本卡不包含：dshinput（分享/听写，t070）、系统桥路由、原生设置页、开机动画。
 */
public final class ShellActivity extends Activity implements EngineSupervisor.Listener {

    private static final String TAG = "ShellActivity";
    private static final String FALLBACK_URL = "file:///android_asset/fallback.html";
    /** 与 CtlExtras 的安全模式键一致（新壳自己的键，不沿用旧壳 safe_mode_active）。 */
    private static final String KEY_SAFE_MODE = "shell_safe_mode_active";
    private static final int REQ_FILE = 1001;
    private static final int REQ_CAMERA_CAPTURE = 1002;
    private static final int DEFAULT_BG = BootSkeletonView.BG;

    private FrameLayout root;
    private BootSkeletonView skeleton;
    private WebView webView;
    private volatile int enginePort;
    /** 页面报上来的 chrome 底色（onBg），原生弹层跟它取同族色。 */
    private volatile int lastChromeColor = DEFAULT_BG;
    private volatile boolean trustedWebDocument;
    private volatile boolean fallbackActive;
    private volatile long fallbackSince;
    private volatile long pageStartedAt;
    private volatile String lastLoadedUrl;
    private volatile boolean firstDrawDone;
    private volatile boolean skeletonHidden;
    private volatile String pendingEngineUrl;
    private volatile boolean pendingFallback;
    /** 划掉任务退出后重新打开：正在拉起引擎，短时 STOPPED 事件不切兜底页。 */
    private volatile boolean resumeFromExit;

    /** 包内静态前端种子；null 表示未携带，沿用引擎直连路径。 */
    private volatile H12Seed h12Seed;
    /** 种子页已完成加载，可以把引擎登录地址交给它。 */
    private volatile boolean h12PageReady;
    /** READY 时拿到的引擎登录地址。 */
    private volatile String h12TokenUrl;
    /** 同一次连接只注入一次登录脚本，显式重试时重新校验。 */
    private volatile boolean h12AuthAttempted;
    private int h12Attempt;
    /** 种子页当前所在的引擎源，端口切换时用来判断是否重载。 */
    private volatile String h12Origin;
    /** 种子页认证失败后本 Activity 降级到引擎直连页，不再拦截种子。 */
    private volatile boolean h12LegacyMode;

    private ValueCallback<Uri[]> fileCallback;
    private Uri cameraOutputUri;
    private DraftInputBridge draftInput;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        maybeStartOnboarding();
        StartupTrace.mark(this, "activity.onCreate", "");
        enginePort = EnginePorts.current(this);
        h12Seed = H12Seed.load(this);
        PlatformHost.get(this).cleanupExpiredShares();

        root = new FrameLayout(this);
        root.setBackgroundColor(DEFAULT_BG);
        skeleton = new BootSkeletonView(this);
        root.addView(skeleton, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        StartupTrace.mark(this, "skeleton.shown", "");

        EngineSupervisor supervisor = EngineSupervisor.get(this);
        supervisor.addListener(this);
        StartupTrace.mark(this, "supervisor.listener", "state=" + supervisor.state().name());
        CoreService.clearExitMarker(getApplicationContext());
        final boolean wasExitStopped = supervisor.stoppedByExit();
        if (wasExitStopped) {
            // 划掉最近任务会停引擎并留下停止标记；重新打开 App 是正常冷启动，自动重新拉起引擎。
            resumeEngineIfExited();
        } else {
            CoreService.ensureRunning(getApplicationContext(), "activity-create");
        }
        StartupTrace.mark(this, "core.ensure", "");

        if (supervisor.state() == EngineSupervisor.State.READY && supervisor.tokenizedUrl() != null) {
            if (h12Seed != null) h12TokenUrl = supervisor.tokenizedUrl();
            else pendingEngineUrl = supervisor.tokenizedUrl();
        } else if (!wasExitStopped && isFailureState(supervisor.state())) {
            pendingFallback = true;
        }
        handleNotificationIntent(getIntent());

        // 首屏骨架必须先落一个 frame；WebView 的构造和引擎页加载都放到首帧之后，
        // 避免首帧被 WebView 初始化（几十到几百毫秒）吃掉。
        root.getViewTreeObserver().addOnDrawListener(new ViewTreeObserver.OnDrawListener() {
            @Override
            public void onDraw() {
                ViewTreeObserver vto = root == null ? null : root.getViewTreeObserver();
                if (vto != null && vto.isAlive()) {
                    try { vto.removeOnDrawListener(this); } catch (Throwable ignored) {}
                }
                if (firstDrawDone) return;
                firstDrawDone = true;
                StartupTrace.mark(ShellActivity.this, "skeleton.firstDraw", "");
                // 首帧之后就建 WebView：提前把 WebView 建好等引擎 URL，建 WebView 的耗时能和引擎启动重叠。
                root.post(new Runnable() {
                    public void run() { ensureWebView(); }
                });
            }
        });

        // Android 13+ 的预测性返回：清单开了 enableOnBackInvokedCallback 后系统不再走 onBackPressed，
        // 必须挂 OnBackInvokedCallback，否则侧滑直接 finish 掉 Activity（等于退出应用）。
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                    new OnBackInvokedCallback() {
                        @Override
                        public void onBackInvoked() {
                            handleBackPressed();
                        }
                    });
        }
    }

    private static boolean isFailureState(EngineSupervisor.State state) {
        return state == EngineSupervisor.State.DEGRADED
                || state == EngineSupervisor.State.FAILED
                || state == EngineSupervisor.State.STOPPED;
    }

    /**
     * 首启引导入口。ShellActivity 是 singleTask 的 LAUNCHER：已有任务时从桌面重新点开会把
     * 栈顶的 OnboardingActivity 清掉并回调 onNewIntent，所以 onNewIntent 也要补拉，
     * 保证 onboarding_done 没写之前不会被桌面入口绕过；进程内有实例时跳过以免重复。
     */
    private void maybeStartOnboarding() {
        if (!OnboardingState.shouldShow(this)) return;
        if (OnboardingActivity.isAliveInProcess()) return;
        try {
            startActivity(new Intent(this, OnboardingActivity.class));
            StartupTrace.mark(this, "onboarding.shown", "");
        } catch (Throwable t) {
            FaultRecorder.logEvent(this, "ONBOARD", "start failed: " + t);
        }
    }

    /**
     * WebView 延迟到首帧后再建；建好后放在骨架下面（addView index 0），骨架继续盖着，
     * 直到引擎页/兜底页首次提交内容（onPageCommitVisible / onPageFinished）才揭掉。
     */
    private void ensureWebView() {
        if (webView != null || isFinishing()) return;
        try {
            webView = new WebView(this);
            webView.setBackgroundColor(DEFAULT_BG);
            configureWebView();
            addJavascriptBridges();
            root.addView(webView, 0, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            StartupTrace.mark(this, "webview.created", "");
        } catch (Throwable t) {
            webView = null;
            FaultRecorder.logEvent(this, "WEBVIEW", "create failed: " + t);
            return;
        }
        if (pendingFallback) {
            pendingFallback = false;
            showFallbackNow();
        } else if (h12Seed != null && !h12LegacyMode) {
            loadH12Frontend();
        } else {
            String url = pendingEngineUrl;
            if (url != null) {
                pendingEngineUrl = null;
                loadEngineNow(url);
            }
        }
    }

    private void hideSkeleton(String reason) {
        if (skeletonHidden) return;
        skeletonHidden = true;
        try { if (skeleton != null) skeleton.setVisibility(View.GONE); } catch (Throwable ignored) {}
        StartupTrace.mark(this, "skeleton.hidden", reason == null ? "" : reason);
    }

    private void configureWebView() {
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        try {
            s.setAllowFileAccessFromFileURLs(false);
            s.setAllowUniversalAccessFromFileURLs(false);
        } catch (Throwable ignored) {}
        try {
            s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        } catch (Throwable ignored) {}
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request == null || request.getUrl() == null) return false;
                // 子框架里的 blob:/about:/data: 是文档预览 iframe 自己加载的文档，不算外部链接；
                // 交给系统会找不到 Activity 接管，并把 iframe 留成空白。
                if (!request.isForMainFrame()
                        && WebOriginPolicy.isSubframeInternalDocument(request.getUrl().toString())) return false;
                return handleNavigation(request.getUrl().toString());
            }

            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleNavigation(url);
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (h12LegacyMode || h12Seed == null || request == null) return null;
                try {
                    return h12Seed.intercept(request, enginePort);
                } catch (Throwable t) {
                    FaultRecorder.logEvent(ShellActivity.this, "H12", "seed request failed: " + t);
                    return null;
                }
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                trustedWebDocument = false;
                h12Attempt++;
                h12PageReady = false;
                h12AuthAttempted = false;
                // 文档切换（含引擎重启/重载）后旧文档的 file input 回调已失效，连同拍照临时行一起清掉。
                cancelFileChooser();
                if (draftInput != null) draftInput.navigation();
                pageStartedAt = System.currentTimeMillis();
                lastLoadedUrl = url;
                StartupTrace.mark(ShellActivity.this, "page.started",
                        (url != null && url.startsWith(FALLBACK_URL)) ? "fallback"
                                : (isH12SeedUrl(url) ? "seed" : "engine"));
            }

            @Override
            public void onPageCommitVisible(WebView view, String url) {
                // 首个可见内容提交：骨架退场，让页面接管（引擎页与兜底页都认）。
                if (url != null && (WebOriginPolicy.isTrustedDocument(url, enginePort)
                        || url.startsWith("file:///android_asset/"))) {
                    StartupTrace.mark(ShellActivity.this, "page.firstContent",
                            WebOriginPolicy.isTrustedDocument(url, enginePort)
                                    ? (isH12SeedUrl(url) ? "seed" : "engine") : "fallback");
                    hideSkeleton("page.firstContent");
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                boolean trusted = WebOriginPolicy.isTrustedDocument(url, enginePort);
                trustedWebDocument = trusted;
                StartupTrace.mark(ShellActivity.this, "page.finished",
                        (trusted ? "trusted" : "fallback") + " ms=" + (System.currentTimeMillis() - pageStartedAt));
                if (trusted) {
                    evaluateJs(view, BACK_JS);
                    // 0.3.0 的 UI 挂载（.dsh-skel 摘除 / 首个可输入输入框出现）只在前端内部可见；
                    // 壳用只读 DOM 探针打点到 diag/boot-trace.log（DSH_UI_MOUNTED / DSH_UI_READY），
                    // 页面不可信时不注入。
                    evaluateJs(view, UI_PROBE_JS);
                    evaluateJs(view, COMPOSER_FIT_JS);
                    evaluateJs(view, HOME_TYPE_JS);
                    injectDraftBootstrap(view);
                    if (isH12SeedUrl(url)) {
                        h12PageReady = true;
                        maybeAuthorizeH12();
                    }
                    FaultRecorder.logEvent(ShellActivity.this, "PAGE",
                            "finished trusted url-port=" + enginePort + " ms=" + (System.currentTimeMillis() - pageStartedAt));
                } else {
                    if (url != null && url.startsWith("file:///android_asset/")) {
                        StartupTrace.mark(ShellActivity.this, "fallback.finished", "");
                        hideSkeleton("fallback");
                    }
                    FaultRecorder.logEvent(ShellActivity.this, "PAGE", "finished untrusted (fallback/asset)");
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame() && !fallbackActive) {
                    FaultRecorder.logEvent(ShellActivity.this, "PAGE",
                            "main frame error: " + (error == null ? "?" : error.getDescription()));
                    showFallback();
                }
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
                if (request == null || !request.isForMainFrame() || errorResponse == null) return;
                if (errorResponse.getStatusCode() != 401) return;
                // 引擎重启后旧 cookie 会失效；Supervisor 若有新 token 且与当前 URL 不同才重载，
                // 避免用同一个失效 token 死循环刷新。
                final String fresh = EngineSupervisor.get(ShellActivity.this).tokenizedUrl();
                final String current = view.getUrl();
                if (fresh != null && !fresh.equals(current)) {
                    view.post(new Runnable() {
                        public void run() { loadEngine(fresh); }
                    });
                } else {
                    runOnUiThread(new Runnable() {
                        public void run() { showFallback(); }
                    });
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (!trustedWebDocument) {
                    callback.onReceiveValue(null);
                    return true;
                }
                cancelFileChooser();
                fileCallback = callback;
                if (attachWantsImage(params)) {
                    try {
                        AttachChooserDialog.show(ShellActivity.this, lastChromeColor,
                                new AttachChooserDialog.Listener() {
                                    @Override public void onChoose(int which) {
                                        if (which == AttachChooserDialog.CHOOSE_CAMERA) launchCameraCapture();
                                        else if (which == AttachChooserDialog.CHOOSE_ALBUM) launchAlbumPicker(params);
                                        else launchFilePicker(params);
                                    }
                                    @Override public void onCancel() { cancelFileChooser(); }
                                });
                        return true;
                    } catch (Throwable t) {
                        FaultRecorder.logEvent(ShellActivity.this, "FILE", "attach dialog failed: " + t);
                    }
                }
                return launchFilePicker(params);
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(new Runnable() {
                    public void run() {
                        try {
                            String origin = request.getOrigin() == null ? "" : request.getOrigin().toString();
                            if (!trustedWebDocument || !WebOriginPolicy.isTrustedDocument(origin, enginePort)) {
                                request.deny();
                                return;
                            }
                            List<String> allow = new ArrayList<String>();
                            String[] resources = request.getResources();
                            if (resources != null) {
                                for (int i = 0; i < resources.length; i++) {
                                    String r = resources[i];
                                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)
                                            || PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) {
                                        allow.add(r);
                                    }
                                }
                            }
                            if (allow.isEmpty()) request.deny();
                            else request.grant(allow.toArray(new String[allow.size()]));
                        } catch (Throwable t) {
                            try { request.deny(); } catch (Throwable ignored) {}
                        }
                    }
                });
            }

            @Override
            public boolean onConsoleMessage(ConsoleMessage message) {
                try {
                    String text = message == null ? null : message.message();
                    if (text != null && text.startsWith("DSH_UI_")) {
                        String event = text.startsWith("DSH_UI_MOUNTED") ? "ui.mounted"
                                : text.equals("DSH_UI_SEND_READY") ? "ui.sendReady"
                                : text.startsWith("DSH_UI_READY") ? "ui.ready" : "ui.probe";
                        StartupTrace.mark(ShellActivity.this, event, text);
                    }
                    if (text != null && text.startsWith("H12_SHELL_AUTH_")) {
                        StartupTrace.mark(ShellActivity.this, "h12.auth", text);
                        if (text.startsWith("H12_SHELL_AUTH_FAILED")) {
                            final String failure = text;
                            runOnUiThread(new Runnable() {
                                public void run() { failH12(failure, false); }
                            });
                        }
                    }
                    if (message != null && message.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                        FaultRecorder.logEvent(ShellActivity.this, "WEBVIEW",
                                "console error: " + message.message() + " (" + message.sourceId()
                                        + ":" + message.lineNumber() + ")");
                    }
                } catch (Throwable ignored) {}
                return false;
            }
        });
    }

    /** 返回 true = 壳已消费，不让 WebView 继续加载。 */
    private boolean handleNavigation(String url) {
        if (url == null) return false;
        if (WebOriginPolicy.classify(url, enginePort) == WebOriginPolicy.Navigation.INTERNAL) return false;
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Throwable t) {
            FaultRecorder.logEvent(this, "NAV", "external navigation failed: " + t);
        }
        return true;
    }

    private void loadEngine(String tokenizedUrl) {
        if (tokenizedUrl == null || tokenizedUrl.isEmpty()) return;
        pendingEngineUrl = tokenizedUrl;
        pendingFallback = false;
        StartupTrace.mark(this, "engine.loadQueued", "state=" + (webView == null ? "no-webview" : "webview"));
        if (!firstDrawDone) return;
        if (webView == null) {
            ensureWebView();
            return;
        }
        pendingEngineUrl = null;
        loadEngineNow(tokenizedUrl);
    }

    private void loadEngineNow(String tokenizedUrl) {
        fallbackActive = false;
        StartupTrace.mark(this, "webview.loadEngine", "");
        try {
            webView.loadUrl(tokenizedUrl);
        } catch (Throwable t) {
            FaultRecorder.logEvent(this, "PAGE", "load engine failed: " + t);
            showFallback();
        }
    }

    /** 引擎就绪前先把种子页面加载出来；登录放在 READY 之后由脚本完成。 */
    private void loadH12Frontend() {
        if (h12LegacyMode || webView == null || h12Seed == null) return;
        pendingEngineUrl = null;
        h12PageReady = false;
        h12AuthAttempted = false;
        fallbackActive = false;
        String origin = "http://127.0.0.1:" + enginePort + "/";
        h12Origin = origin;
        StartupTrace.mark(this, "h12.page.load",
                "port=" + enginePort + (h12Seed.releaseLabel().isEmpty() ? "" : " seed=" + h12Seed.releaseLabel()));
        try {
            webView.loadUrl(origin);
        } catch (Throwable t) {
            FaultRecorder.logEvent(this, "PAGE", "load h12 seed failed: " + t);
            showFallback();
        }
    }

    /** READY 后：同源种子页直接登录；端口变了或正在兜底页就重新加载种子页。 */
    private void handleH12Ready(String tokenizedUrl) {
        if (tokenizedUrl == null || tokenizedUrl.isEmpty()) return;
        if (h12LegacyMode) {
            loadEngine(tokenizedUrl);
            return;
        }
        if (!h12PayloadCompatible()) {
            failH12("payload manifest mismatch", false);
            return;
        }
        if (!tokenizedUrl.equals(h12TokenUrl)) {
            h12TokenUrl = tokenizedUrl;
            h12AuthAttempted = false;
        }
        pendingEngineUrl = null;
        pendingFallback = false;
        if (!firstDrawDone) return;
        if (webView == null) {
            ensureWebView();
            return;
        }
        String origin = "http://127.0.0.1:" + enginePort + "/";
        if (fallbackActive || !origin.equals(h12Origin)) {
            loadH12Frontend();
            return;
        }
        maybeAuthorizeH12();
    }

    private boolean isH12SeedUrl(String url) {
        return !h12LegacyMode && h12Seed != null && h12Origin != null && url != null && url.startsWith(h12Origin);
    }

    private void maybeAuthorizeH12() {
        if (h12LegacyMode || h12Seed == null || webView == null || !h12PageReady || h12AuthAttempted) return;
        String tokenized = h12TokenUrl;
        if (tokenized == null || tokenized.isEmpty()) return;
        if (!h12PayloadCompatible()) {
            failH12("payload manifest mismatch", false);
            return;
        }
        h12Attempt++;
        h12AuthAttempted = true;
        StartupTrace.mark(this, "h12.auth.inject", "port=" + enginePort);
        evaluateJs(webView, h12AuthScript(tokenized));
    }

    /** 仅未放行的受信种子可以留在原页；异步回调不能覆盖后续页面或新一轮认证。 */
    private void failH12(final String reason, final boolean stopped) {
        if (webView == null || !h12PageReady || !trustedWebDocument || h12LegacyMode
                || !isH12SeedUrl(webView.getUrl())) {
            if (stopped) showFallback(); else enterH12LegacyMode(reason);
            return;
        }
        final int attempt = ++h12Attempt;
        final boolean mismatch = "payload manifest mismatch".equals(reason);
        webView.evaluateJavascript("!!(window.h12Link && window.h12Link.fail(" + mismatch + "))",
                new ValueCallback<String>() {
                    public void onReceiveValue(String kept) {
                        if (attempt != h12Attempt || webView == null || isFinishing() || isDestroyed()) return;
                        if ("true".equals(kept)) {
                            StartupTrace.mark(ShellActivity.this, "h12.draftHeld", mismatch ? "version" : "retry");
                            return;
                        }
                        if (stopped) showFallback(); else enterH12LegacyMode(reason);
                    }
                });
    }

    private void enterH12LegacyMode(String reason) {
        if (h12LegacyMode || h12Seed == null) return;
        h12LegacyMode = true;
        h12PageReady = false;
        StartupTrace.mark(this, "h12.fallback", reason == null ? "" : reason);
        FaultRecorder.logEvent(this, "H12", "fallback to engine page: " + reason);
        EngineSupervisor supervisor = EngineSupervisor.get(this);
        String tokenized = supervisor.tokenizedUrl();
        if (supervisor.state() == EngineSupervisor.State.READY && tokenized != null) loadEngine(tokenized);
        else showFallback();
    }

    /** 当前活动 payload 代必须就是种子生成时对应的那一代（按 payload 清单 SHA 识别）。 */
    private boolean h12PayloadCompatible() {
        if (h12Seed == null) return false;
        try {
            PayloadLayout.Pointer pointer = ShellUpgrade.layout(this).readPointer();
            return H12SeedPolicy.payloadMatches(h12Seed.payloadManifestSha256(),
                    pointer == null ? null : pointer.manifestSha256);
        } catch (Throwable t) {
            FaultRecorder.logEvent(this, "H12", "payload check failed: " + t);
            return false;
        }
    }

    /**
     * 页面内拿会话 cookie：先 verify 看旧 cookie 还能不能用，401 时用引擎登录地址换一次
     * （与浏览器里页面自己登录同路径），成功后 verify 并 release。
     */
    private static String h12AuthScript(String tokenizedUrl) {
        return "(function(){try{"
                + "var token=" + JSONObject.quote(tokenizedUrl) + ";"
                + "var link=window.h12Link;"
                + "if(!link){console.error('H12_SHELL_AUTH_FAILED no-link');return;}"
                + "if(link.info.phase!=='starting')return;"
                + "var done=false,attempt=link.attempt;"
                + "function stale(){return done||attempt!==link.attempt||link.info.phase!=='starting';}"
                + "function fail(reason){if(stale())return;done=true;console.error('H12_SHELL_AUTH_FAILED '+reason);}"
                + "function release(){if(stale())return;done=true;link.release();console.log('H12_SHELL_AUTH_OK');}"
                + "function verify(allowLogin,n){"
                + "if(stale())return;"
                + "link.verify().then(function(status){"
                + "if(stale())return;"
                + "if(status===200){release();return;}"
                + "if((status===401||status===403)&&allowLogin){login();return;}"
                + "if(n<20){setTimeout(function(){verify(allowLogin,n+1);},250);return;}"
                + "fail('verify-'+status);"
                + "}).catch(function(error){"
                + "if(done)return;"
                + "if(n<20){setTimeout(function(){verify(allowLogin,n+1);},250);return;}"
                + "fail('verify-error '+(error&&error.message||error));"
                + "});}"
                + "function login(){"
                + "if(stale())return;"
                + "try{"
                + "var xhr=new XMLHttpRequest();"
                + "xhr.open('GET',token,true);"
                + "xhr.withCredentials=true;"
                + "xhr.timeout=10000;"
                + "xhr.onloadend=function(){"
                + "if(stale())return;"
                + "if(xhr.status===200){verify(false,0);}else{fail('login-'+xhr.status);}"
                + "};"
                + "xhr.send();"
                + "}catch(error){fail('login-error '+(error&&error.message||error));}"
                + "}"
                + "verify(true,0);"
                + "}catch(error){console.error('H12_SHELL_AUTH_FAILED thrown '+(error&&error.message||error));}})()";
    }

    private void showFallback() {
        pendingEngineUrl = null;
        pendingFallback = true;
        if (!firstDrawDone) return;
        if (webView == null) {
            ensureWebView();
            return;
        }
        pendingFallback = false;
        showFallbackNow();
    }

    private void showFallbackNow() {
        if (fallbackActive && lastLoadedUrl != null && lastLoadedUrl.startsWith("file:///android_asset/")) return;
        fallbackActive = true;
        fallbackSince = System.currentTimeMillis();
        trustedWebDocument = false;
        StartupTrace.mark(this, "fallback.load", "");
        try {
            webView.loadUrl(FALLBACK_URL);
        } catch (Throwable t) {
            FaultRecorder.logEvent(this, "PAGE", "load fallback failed: " + t);
        }
    }

    private void addJavascriptBridges() {
        webView.addJavascriptInterface(new ShellBridge(), "dshshell");
        webView.addJavascriptInterface(new BootBridge(), "dshboot");
        webView.addJavascriptInterface(new LocaleBridge(getApplicationContext()), "dshNativeLocale");
        draftInput = PlatformHost.get(this).newDraftInputBridge(this, new DraftInputBridge.Guard() {
            public boolean allowed() {
                return trustedWebDocument;
            }
        });
        webView.addJavascriptInterface(draftInput, "dshinput");
        draftInput.accept(getIntent());
    }

    /** 把 dshinput 凭据补注入页面（幂等；不轮换令牌）。页面没走完加载/分享进来/回前台时都要补。 */
    private void injectDraftBootstrap(WebView view) {
        if (view == null || draftInput == null || !trustedWebDocument) return;
        view.post(new Runnable() {
            public void run() {
                try {
                    if (webView != null) webView.evaluateJavascript(draftInput.bootstrap(), null);
                } catch (Throwable ignored) {
                }
            }
        });
    }

    private void evaluateJs(WebView view, String js) {
        try { view.evaluateJavascript(js, null); } catch (Throwable ignored) {}
    }

    // ---- EngineSupervisor.Listener ----

    @Override
    public void onState(final EngineSupervisor.State state, final String detail) {
        runOnUiThread(new Runnable() {
            public void run() {
                if (state == EngineSupervisor.State.READY) {
                    // onReady 负责加载
                } else if (state == EngineSupervisor.State.STOPPED && resumeFromExit) {
                    // 退出后重开的启动过程中，忽略上一次停止状态留下的 STOPPED。
                } else if (state == EngineSupervisor.State.DEGRADED
                        || state == EngineSupervisor.State.FAILED
                        || state == EngineSupervisor.State.STOPPED) {
                    failH12("unavailable", true);
                }
            }
        });
    }

    @Override
    public void onReady(final String tokenizedUrl) {
        runOnUiThread(new Runnable() {
            public void run() {
                resumeFromExit = false;
                // 端口被设置页切换后，这里拿到的已经是新端口的 URL；先同步源判断用的端口再加载。
                enginePort = EngineSupervisor.get(ShellActivity.this).enginePort();
                if (h12Seed != null) handleH12Ready(tokenizedUrl);
                else loadEngine(tokenizedUrl);
            }
        });
    }

    @Override
    public void onFault(File snapshot, String reason) {
        FaultRecorder.logEvent(this, "FAULT", "snapshot=" + (snapshot == null ? "-" : snapshot.getName())
                + " reason=" + reason);
    }

    // ---- 生命周期 ----

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        maybeStartOnboarding();
        // singleTask 不重载页面：分享只入队，令牌与桥在这里补一下（WebView 复用文档时 onPageFinished 不会再走）
        if (draftInput != null) {
            draftInput.accept(intent);
            injectDraftBootstrap(webView);
        }
        handleNotificationIntent(intent);
        FaultRecorder.logEvent(this, "INTENT", "onNewIntent action=" + (intent == null ? "null" : intent.getAction()));
    }

    /** 通知 extras：open=app 的点击不带 extras，直接回会话；其余点击弹通知卡片。 */
    private void handleNotificationIntent(Intent intent) {
        if (intent == null) return;
        boolean trusted = NotifyIntentTag.matches(
                NotifyIntentTag.derive(LocalToken.get(this)),
                intent.getStringExtra(NotifyIntentTag.EXTRA));
        String title = intent.getStringExtra("notification_title");
        String content = intent.getStringExtra("notification_content");
        if (content == null) {
            title = intent.getStringExtra("auto_session_title");
            content = intent.getStringExtra("auto_session_content");
        }
        intent.removeExtra("notification_title");
        intent.removeExtra("notification_content");
        intent.removeExtra("auto_session_title");
        intent.removeExtra("auto_session_content");
        intent.removeExtra(NotifyIntentTag.EXTRA);
        if (content == null || content.trim().isEmpty()) return;
        if (!trusted) {
            // ShellActivity 导出：其它 App 可显式带 extras 拉起，只有自家通知的 PendingIntent 才带得出标记。
            FaultRecorder.logEvent(this, "NOTIFY", "ignored unauthenticated notification extras");
            return;
        }
        showNotificationContent(title == null || title.isEmpty() ? "通知" : title, content);
    }

    private void showNotificationContent(String title, String content) {
        if (content == null || content.trim().isEmpty()) return;
        if (isFinishing() || isDestroyed()) return;
        try {
            ShellCardDialog.show(this, lastChromeColor,
                    title == null || title.trim().isEmpty() ? "通知" : title, content);
        } catch (Throwable t) {
            FaultRecorder.logEvent(this, "NOTIFY", "show card failed: " + t);
        }
    }

    @Override
    protected void onPause() {
        AppForeground.set(false);
        if (draftInput != null) draftInput.pause();
        try {
            PlatformHost.get(this).nfcController().onPause();
        } catch (Throwable ignored) {
        }
        if (webView != null) {
            try { webView.onPause(); } catch (Throwable ignored) {}
        }
        super.onPause();
    }

    /** 划掉任务退出后回到前台：自动重新拉起引擎，只发一次，等 READY 清标记。 */
    private void resumeEngineIfExited() {
        EngineSupervisor s = EngineSupervisor.get(this);
        if (!s.stoppedByExit() || resumeFromExit) return;
        resumeFromExit = true;
        CoreService.clearExitMarker(getApplicationContext());
        CoreService.restartEngine(getApplicationContext());
    }

    @Override
    protected void onResume() {
        super.onResume();
        AppForeground.set(true);
        resumeEngineIfExited();
        try {
            PlatformHost.get(this).nfcController().onResume(this);
        } catch (Throwable ignored) {
        }
        if (draftInput != null) draftInput.resume();
        injectDraftBootstrap(webView);
        if (webView != null) {
            try { webView.onResume(); } catch (Throwable ignored) {}
        }
    }

    @Override
    protected void onDestroy() {
        cancelFileChooser();
        EngineSupervisor.get(this).removeListener(this);
        if (draftInput != null) draftInput.destroy();
        try {
            PlatformHost.get(this).nfcController().detach();
        } catch (Throwable ignored) {
        }
        AppForeground.set(false);
        if (webView != null) {
            try { webView.destroy(); } catch (Throwable ignored) {}
            webView = null;
        }
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        handleBackPressed();
    }

    /** 返回链：先问页面（__dshBack），再回退 WebView 历史，最后退出。 */
    private void handleBackPressed() {
        cancelFileChooser();
        if (webView == null) {
            finish();
            return;
        }
        if (fallbackActive) {
            finish();
            return;
        }
        webView.evaluateJavascript(
                "(function(){try{return (window.__dshBack&&window.__dshBack())?'1':'0'}catch(e){return '0'}})()",
                new ValueCallback<String>() {
                    public void onReceiveValue(final String value) {
                        runOnUiThread(new Runnable() {
                            public void run() {
                                if (value != null && (value.contains("1"))) return;
                                if (webView != null && webView.canGoBack()) {
                                    webView.goBack();
                                } else {
                                    finish();
                                }
                            }
                        });
                    }
                });
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE) {
            if (fileCallback == null) return;
            Uri[] result = null;
            try {
                if (resultCode == RESULT_OK && data != null) {
                    if (data.getClipData() != null) {
                        int n = data.getClipData().getItemCount();
                        result = new Uri[n];
                        for (int i = 0; i < n; i++) result[i] = data.getClipData().getItemAt(i).getUri();
                    } else if (data.getData() != null) {
                        result = new Uri[]{data.getData()};
                    }
                }
            } catch (Throwable ignored) {}
            fileCallback.onReceiveValue(result);
            fileCallback = null;
            return;
        }
        if (requestCode == REQ_CAMERA_CAPTURE) {
            Uri pending = cameraOutputUri;
            cameraOutputUri = null;
            Uri out = null;
            Uri file = pending;
            if (resultCode == RESULT_OK) {
                if (file == null && data != null) file = data.getData();
                // 相机忽略 EXTRA_OUTPUT 时条目会停在 0 字节，这样的空文件不能当附件交回前端。
                if (file != null && (file != pending || mediaSize(file) > 0)) out = file;
            }
            if (out == null) {
                deleteMediaRow(pending);
                if (resultCode == RESULT_OK) {
                    toastMsg("拍照没有返回图片，请重试或改用「相册选择」");
                }
            }
            ValueCallback<Uri[]> cb = fileCallback;
            fileCallback = null;
            if (cb != null) {
                try { cb.onReceiveValue(out == null ? null : new Uri[]{out}); } catch (Throwable ignored) {}
            }
            return;
        }
        if (CtlExtras.onActivityResult(this, requestCode, resultCode, data)) return;
        super.onActivityResult(requestCode, resultCode, data);
    }

    // ---- 附件：拍照 / 文件选择 ----

    private boolean attachWantsImage(WebChromeClient.FileChooserParams params) {
        if (params == null) return false;
        try {
            return FileChooserAcceptPolicy.wantsImage(params.getAcceptTypes());
        } catch (Throwable ignored) {
            return false;
        }
    }

    private boolean launchFilePicker(WebChromeClient.FileChooserParams params) {
        try {
            Intent intent = params != null ? params.createIntent() : null;
            if (intent == null) intent = new Intent(Intent.ACTION_GET_CONTENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            if (intent.getType() == null) intent.setType("*/*");
            startActivityForResult(Intent.createChooser(intent, "选择文件"), REQ_FILE);
            return true;
        } catch (Throwable t) {
            FaultRecorder.logEvent(ShellActivity.this, "FILE", "chooser failed: " + t);
            cancelFileChooser();
            return false;
        }
    }

    /**
     * 相册选择：API 33+ 用系统 Photo Picker（多选通过 EXTRA_PICK_IMAGES_MAX 开启），
     * 低版本用 ACTION_GET_CONTENT + image/*；结果统一走 REQ_FILE 的 Uri/ClipData 回传。
     * 相册入口起不来时回退文件选择器，避免点击后没有反应。
     */
    private void launchAlbumPicker(WebChromeClient.FileChooserParams params) {
        boolean multiple = params != null
                && params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE;
        if (Build.VERSION.SDK_INT >= 33) {
            try {
                Intent intent = new Intent(MediaStore.ACTION_PICK_IMAGES);
                if (multiple) {
                    intent.putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, MediaStore.getPickImagesMaxLimit());
                }
                startActivityForResult(intent, REQ_FILE);
                return;
            } catch (Throwable t) {
                FaultRecorder.logEvent(ShellActivity.this, "FILE", "photo picker failed: " + t);
            }
        } else {
            try {
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.setType("image/*");
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                if (multiple) intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                startActivityForResult(intent, REQ_FILE);
                return;
            } catch (Throwable t) {
                FaultRecorder.logEvent(ShellActivity.this, "FILE", "image chooser failed: " + t);
            }
        }
        launchFilePicker(params);
    }

    /**
     * 拍照：往 MediaStore 插一行 → 把该 URI 以写权限交给相机 → 回来后作为附件交回前端。
     * 不新增 ContentProvider、不改清单，输出走 MediaStore 自己 insert 的行。
     */
    private void launchCameraCapture() {
        try {
            cleanupCameraOutput();
            ContentValues v = new ContentValues();
            v.put(MediaStore.Images.Media.DISPLAY_NAME,
                    "DSH_" + new SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(new Date()) + ".jpg");
            v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
            if (Build.VERSION.SDK_INT >= 29) {
                v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/DSH");
            }
            Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
            if (uri == null) {
                toastMsg("无法创建照片文件（存储权限是否已给？）");
                cancelFileChooser();
                return;
            }
            cameraOutputUri = uri;
            Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            i.putExtra(MediaStore.EXTRA_OUTPUT, uri);
            i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivityForResult(i, REQ_CAMERA_CAPTURE);
        } catch (Throwable t) {
            FaultRecorder.logEvent(ShellActivity.this, "FILE", "camera capture failed: " + t);
            toastMsg("打不开相机：" + t.getClass().getSimpleName());
            cancelFileChooser();
        }
    }

    /** 附件流程中途取消：把 null 交回 WebView，并清掉刚插入的空照片条目。 */
    private void cancelFileChooser() {
        ValueCallback<Uri[]> cb = fileCallback;
        fileCallback = null;
        if (cb != null) {
            try { cb.onReceiveValue(null); } catch (Throwable ignored) {}
        }
        cleanupCameraOutput();
    }

    private void cleanupCameraOutput() {
        Uri uri = cameraOutputUri;
        cameraOutputUri = null;
        deleteMediaRow(uri);
    }

    private void deleteMediaRow(Uri uri) {
        if (uri == null) return;
        try { getContentResolver().delete(uri, null, null); } catch (Throwable ignored) {}
    }

    /** 照片大小（字节）；查不到返回 -1。用来判相机到底写没写进去。 */
    private long mediaSize(Uri uri) {
        Cursor c = null;
        try {
            c = getContentResolver().query(uri, new String[]{OpenableColumns.SIZE}, null, null, null);
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(OpenableColumns.SIZE);
                if (idx >= 0 && !c.isNull(idx)) return c.getLong(idx);
            }
        } catch (Throwable ignored) {
        } finally {
            if (c != null) { try { c.close(); } catch (Throwable ignored) {} }
        }
        return -1;
    }

    private void toastMsg(String msg) {
        try { NativeText.toast(ShellActivity.this, msg, Toast.LENGTH_SHORT); } catch (Throwable ignored) {}
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == DraftInputBridge.REQ_MIC && draftInput != null) {
            draftInput.permissionResult(grantResults);
        }
    }

    // ---- JS 桥：受信文档才可用 ----

    private final class ShellBridge {
        @JavascriptInterface
        public String ctlState() {
            if (!trustedWebDocument) return "{\"error\":\"untrusted document\"}";
            return localizeCtlStateJson(ctlStateJson());
        }

        @JavascriptInterface
        public String ctlAct(String id, String arg) {
            if (!trustedWebDocument) return "{\"ok\":false,\"msg\":\"untrusted document\"}";
            return localizeCtlActionJson(ctlAction(id, arg));
        }

        @JavascriptInterface
        public void onBg(String css) {
            if (!trustedWebDocument) return;
            final int color = parseCssColor(css);
            if (color == 0) return;
            runOnUiThread(new Runnable() {
                public void run() { applyChromeColor(color); }
            });
        }
    }

    private final class BootBridge {
        @JavascriptInterface
        public String state() {
            if (!fallbackActive) return "{}";
            return localizeFallbackJson(fallbackStateJson(), "engine", "lastError", "version", "webview");
        }

        @JavascriptInterface
        public String action(String id) {
            if (!fallbackActive) {
                return localizeFallbackJson("{\"ok\":false,\"msg\":\"当前不是兜底页\"}", "msg");
            }
            return localizeFallbackJson(fallbackAction(id), "msg");
        }
    }

    /** 兜底页只翻译展示字段，路径、版本、机型等数据原样保留。 */
    private String localizeFallbackJson(String json, String... keys) {
        try {
            JSONObject o = new JSONObject(json);
            for (String key : keys) {
                if (o.has(key) && o.opt(key) instanceof String) {
                    o.put(key, NativeText.translateString(this, o.optString(key)));
                }
            }
            return o.toString();
        } catch (Throwable ignored) {
            return json;
        }
    }

    /** 兜底页状态：旧页契约（status/waited/version/model/android/webview/engine/lastError/logPath）
     *  + 新壳升级/回滚字段（rollbackAnyAvailable/backupAvailable/blockedGeneration 等）。 */
    private String fallbackStateJson() {
        try {
            EngineSupervisor s = EngineSupervisor.get(this);
            EngineSupervisor.State st = s.state();
            String status;
            if (st == EngineSupervisor.State.READY && s.tokenizedUrl() != null) status = "ready";
            else if (st == EngineSupervisor.State.DEGRADED) status = "pluginfailed";
            else if (st == EngineSupervisor.State.FAILED || st == EngineSupervisor.State.STOPPED) status = "offline";
            else status = "booting";
            long waited = fallbackSince == 0L ? 0 : Math.max(0, (System.currentTimeMillis() - fallbackSince) / 1000);
            JSONObject o = new JSONObject();
            o.put("fallbackActive", true);
            o.put("status", status);
            o.put("state", st.name());
            o.put("waited", waited);
            o.put("waitedMs", System.currentTimeMillis() - fallbackSince);
            o.put("detail", s.stateDetail() == null ? "" : s.stateDetail());
            o.put("tokenReady", s.tokenizedUrl() != null);
            o.put("version", versionLabel());
            o.put("model", Build.MANUFACTURER + " " + Build.MODEL);
            o.put("android", Build.VERSION.RELEASE + "（API " + Build.VERSION.SDK_INT + "）");
            o.put("webview", webViewVersionText());
            o.put("engine", engineStateOneLine(st, s));
            o.put("logPath", EngineEnvironment.engineLogFile(this).getAbsolutePath());
            // 升级/迁移状态（generation、profile 版本、上次失败阶段、回滚/备份可用性）
            try {
                JSONObject up = new JSONObject(ShellUpgrade.statusJson(this));
                Iterator<String> keys = up.keys();
                while (keys.hasNext()) {
                    String k = keys.next();
                    if (!o.has(k)) o.put(k, up.get(k));
                }
            } catch (Throwable ignored) {}
            StringBuilder err = new StringBuilder();
            String detail = s.stateDetail();
            if (detail != null && !detail.isEmpty()) err.append(detail);
            String stage = o.optString("lastErrorStage", "");
            String upErr = o.optString("lastError", "");
            if (!stage.isEmpty() || !upErr.isEmpty()) {
                if (err.length() > 0) err.append("；");
                err.append("升级/迁移失败：").append(stage);
                if (!upErr.isEmpty()) err.append(" — ").append(upErr);
            }
            o.put("lastError", err.toString());
            return o.toString();
        } catch (Throwable t) {
            return "{\"status\":\"offline\",\"waited\":0,\"version\":\"\",\"model\":\"\",\"android\":\"\","
                    + "\"webview\":\"\",\"engine\":\"状态拼装失败\",\"lastError\":\"\",\"logPath\":\"\"}";
        }
    }

    /** 兜底页动作：旧页的 retry/copy/share/safe/open-log/openinbrowser/enter 语义按新壳能力落地；
     *  另保留新壳升级恢复动作。旧页的 reextract 不迁：新壳没有 payload/.extracted 那套标记。 */
    private String fallbackAction(String id) {
        try {
            if ("enter".equals(id)) {
                final String url = EngineSupervisor.get(this).tokenizedUrl();
                if (url == null) return "{\"ok\":false,\"msg\":\"引擎还没给令牌，先点「重新连接」\"}";
                enterMainUi(url);
                return "{\"ok\":true,\"msg\":\"正在进入主界面\"}";
            }
            if ("retry".equals(id)) {
                EngineSupervisor s = EngineSupervisor.get(this);
                EngineSupervisor.State st = s.state();
                if (st == EngineSupervisor.State.READY && s.tokenizedUrl() != null) {
                    enterMainUi(s.tokenizedUrl());
                    return "{\"ok\":true,\"msg\":\"正在进入主界面\"}";
                }
                if (st == EngineSupervisor.State.DEGRADED || st == EngineSupervisor.State.FAILED
                        || st == EngineSupervisor.State.STOPPED || st == EngineSupervisor.State.BACKOFF) {
                    CoreService.restartEngine(getApplicationContext());
                    return "{\"ok\":true,\"msg\":\"正在重新启动引擎…\"}";
                }
                return "{\"ok\":true,\"msg\":\"引擎正在启动，先等一等…\"}";
            }
            if ("copy".equals(id)) {
                final String text = fallbackDiagText();
                runOnUiThread(new Runnable() {
                    public void run() {
                        try {
                            ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                            if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("DSH 诊断", text));
                            toastMsg("诊断信息已复制，粘到群里即可");
                        } catch (Throwable t) {
                            toastMsg("复制失败：" + t.getMessage());
                        }
                    }
                });
                return "{\"ok\":true,\"msg\":\"诊断信息已复制\"}";
            }
            if ("share".equals(id)) {
                final String text = fallbackDiagText();
                runOnUiThread(new Runnable() {
                    public void run() {
                        try {
                            Intent send = new Intent(Intent.ACTION_SEND);
                            send.setType("text/plain");
                            send.putExtra(Intent.EXTRA_SUBJECT, "DeepSeek Harness 诊断");
                            send.putExtra(Intent.EXTRA_TEXT, text);
                            Intent chooser = Intent.createChooser(send, "分享诊断");
                            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(chooser);
                        } catch (Throwable t) {
                            toastMsg("调不起分享：" + t.getMessage());
                        }
                    }
                });
                return "{\"ok\":true,\"msg\":\"正在打开分享…\"}";
            }
            if ("open-log".equals(id)) {
                // 复用设置页的日志文件分享（OpenFileProvider），不用旧的 LogShareProvider。
                return ctlAction("log.share", null);
            }
            if ("openinbrowser".equals(id)) {
                final String url = EngineSupervisor.get(this).tokenizedUrl();
                if (url == null) return "{\"ok\":false,\"msg\":\"引擎还没给令牌，暂时不能在浏览器打开\"}";
                runOnUiThread(new Runnable() {
                    public void run() {
                        try {
                            Intent view = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                            view.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(view);
                        } catch (Throwable t) {
                            toastMsg("没能唤起系统浏览器：" + t.getMessage());
                        }
                    }
                });
                return "{\"ok\":true,\"msg\":\"已交给系统浏览器\"}";
            }
            if ("safe".equals(id)) {
                if (safeModeActive()) return "{\"ok\":false,\"msg\":\"当前已在安全模式\"}";
                return ctlAction("rescue.toggle", null);
            }
            if ("restartEngine".equals(id)) {
                CoreService.restartEngine(getApplicationContext());
                return "{\"ok\":true}";
            }
            if ("stopEngine".equals(id)) {
                CoreService.stopEngine(getApplicationContext());
                return "{\"ok\":true}";
            }
            if ("rollbackGeneration".equals(id)) {
                boolean ok = ShellUpgrade.rollbackToPrevious(getApplicationContext(), false,
                        "manual rollback from fallback");
                if (ok) CoreService.restartEngine(getApplicationContext());
                return ok ? "{\"ok\":true,\"msg\":\"已回滚到上一代，正在重启引擎…\"}"
                        : "{\"ok\":false,\"msg\":\"没有可回滚的上一代\"}";
            }
            if ("restoreProfileBackup".equals(id)) {
                int n = ShellUpgrade.restoreProfileBackup(getApplicationContext());
                return n >= 0 ? "{\"ok\":true,\"restored\":" + n + "}"
                        : "{\"ok\":false,\"msg\":\"没有可用 profile 备份\"}";
            }
            if ("retryUpgrade".equals(id)) {
                ShellUpgrade.clearBlocked(getApplicationContext());
                CoreService.restartEngine(getApplicationContext());
                return "{\"ok\":true,\"msg\":\"已清除阻塞，正在重启引擎…\"}";
            }
            return "{\"ok\":false,\"msg\":\"unknown action\"}";
        } catch (Throwable t) {
            return "{\"ok\":false,\"msg\":\"action failed\"}";
        }
    }

    /** 进主界面：有种子时仍走种子页（与 onReady 同一路径），否则回引擎直连页。 */
    private void enterMainUi(final String tokenizedUrl) {
        if (tokenizedUrl == null || tokenizedUrl.isEmpty()) return;
        // 桥动作在 JavaBridge 线程：切页面必须回主线程。
        runOnUiThread(new Runnable() {
            public void run() {
                if (h12Seed != null) handleH12Ready(tokenizedUrl);
                else loadEngine(tokenizedUrl);
            }
        });
    }

    private boolean safeModeActive() {
        try {
            return getSharedPreferences(EnginePorts.PREFS, MODE_PRIVATE).getBoolean(KEY_SAFE_MODE, false);
        } catch (Throwable t) {
            return false;
        }
    }

    private String engineStateOneLine(EngineSupervisor.State st, EngineSupervisor s) {
        String detail = s.stateDetail() == null ? "" : s.stateDetail();
        switch (st) {
            case READY:
                return "运行中（端口 " + s.enginePort() + " 已应答）";
            case DEGRADED:
                return "端口已应答，但前端插件没装配上";
            case PREPARING:
            case SPAWNING:
            case WAITING_HTTP:
            case WAITING_TOKEN:
            case BACKOFF:
                return "启动中（" + st.name() + "）" + (detail.isEmpty() ? "" : "：" + detail);
            case STOPPED:
                return "已停止" + (detail.isEmpty() ? "" : "：" + detail);
            case FAILED:
                return "启动失败" + (detail.isEmpty() ? "" : "：" + detail);
            default:
                return "未启动" + (detail.isEmpty() ? "" : "：" + detail);
        }
    }

    private String versionLabel() {
        String v = "";
        try {
            v = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Throwable ignored) {}
        String k = "";
        try {
            k = new JSONObject(ShellUpgrade.statusJson(this)).optString("kernelVersion", "");
        } catch (Throwable ignored) {}
        return v + (k.isEmpty() ? "" : " · 内核 " + k);
    }

    private String webViewVersionText() {
        try {
            // 只读静态包信息：state()/copy 可能跑在 WebView 的 JavaBridge 线程，不碰 webView 实例。
            if (Build.VERSION.SDK_INT < 26) return "未知";
            android.content.pm.PackageInfo pi = WebView.getCurrentWebViewPackage();
            if (pi == null || pi.versionName == null) return "未知";
            String pkg = pi.versionName;
            int chrome = parseChromeMajor(pkg);
            return chrome < 0 ? pkg : (pkg + "（Chromium " + chrome + "）");
        } catch (Throwable t) {
            return "未知";
        }
    }

    /** 从 UA（"... Chrome/51.0.2704.81 ..."）或 WebView 包版本名（"80.0.3987.149"）取主版本号。 */
    private static int parseChromeMajor(String s) {
        if (s == null) return -1;
        int start = -1;
        int i = s.indexOf("Chrome/");
        if (i >= 0) {
            start = i + "Chrome/".length();
        } else {
            i = s.indexOf("Chrome ");
            if (i >= 0) start = i + "Chrome ".length();
        }
        if (start < 0) {
            int j = 0;
            while (j < s.length() && !Character.isDigit(s.charAt(j))) j++;
            if (j >= s.length()) return -1;
            start = j;
        }
        int e = start;
        while (e < s.length() && Character.isDigit(s.charAt(e))) e++;
        if (e == start) return -1;
        try {
            return Integer.parseInt(s.substring(start, e));
        } catch (Throwable t) {
            return -1;
        }
    }

    private String fallbackDiagText() {
        EngineSupervisor s = EngineSupervisor.get(this);
        EngineSupervisor.State st = s.state();
        StringBuilder b = new StringBuilder();
        b.append("===== DeepSeek Harness 诊断 =====\n");
        b.append("时间：").append(new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(new Date())).append('\n');
        b.append("版本：").append(versionLabel()).append('\n');
        b.append("包名：").append(getPackageName()).append('\n');
        b.append("机型：").append(Build.MANUFACTURER).append(' ').append(Build.MODEL).append('\n');
        b.append("系统：").append(Build.VERSION.RELEASE).append("（API ").append(Build.VERSION.SDK_INT).append("）\n");
        b.append("WebView：").append(webViewVersionText()).append('\n');
        b.append("引擎：").append(engineStateOneLine(st, s)).append('\n');
        if (s.stateDetail() != null && !s.stateDetail().isEmpty()) {
            b.append("详情：").append(s.stateDetail()).append('\n');
        }
        File engineLog = EngineEnvironment.engineLogFile(this);
        b.append("日志：").append(engineLog.getAbsolutePath()).append('\n');
        b.append("\n----- dsh-web.log（末尾 60 行）-----\n");
        b.append(tailOf(engineLog, 60));
        b.append("\n----- shell.log（末尾 40 行）-----\n");
        b.append(tailOf(new File(getFilesDir(), "diag/shell.log"), 40));
        return b.toString();
    }

    private static String tailOf(File f, int maxLines) {
        try {
            if (f == null || !f.isFile() || f.length() == 0L) return "（空）";
            RandomAccessFile raf = new RandomAccessFile(f, "r");
            String s;
            try {
                long len = raf.length();
                long start = Math.max(0, len - 65536);
                raf.seek(start);
                byte[] buf = new byte[(int) (len - start)];
                raf.readFully(buf);
                s = new String(buf, "UTF-8");
            } finally {
                try { raf.close(); } catch (Throwable ignored) {}
            }
            String[] lines = s.split("\n");
            if (lines.length <= maxLines) return s;
            StringBuilder sb = new StringBuilder();
            for (int i = lines.length - maxLines; i < lines.length; i++) sb.append(lines[i]).append('\n');
            return sb.toString();
        } catch (Throwable t) {
            return "读取失败：" + t.getMessage();
        }
    }

    private void localizeStringField(JSONObject o, String key, boolean exact) {
        if (o == null) return;
        Object v = o.opt(key);
        if (!(v instanceof String)) return;
        String s = (String) v;
        String t = exact ? NativeText.translateStringExact(this, s) : NativeText.translateString(this, s);
        if (t != null && !t.equals(s)) {
            try { o.put(key, t); } catch (Throwable ignored) {}
        }
    }

    private void localizeRowFields(JSONArray rows, String[] fields, boolean exact) {
        if (rows == null) return;
        for (int i = 0; i < rows.length(); i++) {
            JSONObject row = rows.optJSONObject(i);
            if (row == null) continue;
            for (int j = 0; j < fields.length; j++) localizeStringField(row, fields[j], exact);
        }
    }

    /**
     * 控制台状态的展示层本地化。只翻明确由壳生成的展示字段；
     * workspace.path、log.path、插件 id、定时任务名/历史等用户数据保持原样。
     */
    private String localizeCtlStateJson(String json) {
        try {
            JSONObject root = new JSONObject(json);
            JSONObject engine = root.optJSONObject("engine");
            if (engine != null) {
                localizeStringField(engine, "state", false);
                localizeStringField(engine, "meta", false);
            }
            JSONObject perm = root.optJSONObject("perm");
            if (perm != null) {
                localizeStringField(perm, "summary", false);
                localizeRowFields(perm.optJSONArray("rows"), new String[]{"title", "desc", "state"}, false);
            }
            JSONObject plugins = root.optJSONObject("plugins");
            if (plugins != null) {
                localizeStringField(plugins, "summary", false);
                // 内置插件名/描述是精确词条；用户自建插件名称不翻，故整串匹配。
                localizeRowFields(plugins.optJSONArray("rows"), new String[]{"title", "desc"}, true);
            }
            JSONObject rescue = root.optJSONObject("rescue");
            if (rescue != null) localizeStringField(rescue, "desc", false);
            JSONObject schedules = root.optJSONObject("schedules");
            if (schedules != null) {
                localizeStringField(schedules, "lifeError", false);
                localizeStringField(schedules, "historyError", false);
                localizeStringField(schedules, "error", false);
                localizeRowFields(schedules.optJSONArray("items"), new String[]{"last_status"}, false);
            }
            JSONObject buildEnv = root.optJSONObject("buildEnv");
            if (buildEnv != null) {
                localizeStringField(buildEnv, "summary", false);
                localizeStringField(buildEnv, "statusText", false);
                localizeStringField(buildEnv, "stage", false);
                localizeStringField(buildEnv, "err", false);
            }
            JSONObject log = root.optJSONObject("log");
            if (log != null) localizeStringField(log, "summary", false);
            return root.toString();
        } catch (Throwable ignored) {
            return json;
        }
    }

    /** 动作结果只翻顶层提示字段；items/failed/path/history 等数据保持原样。 */
    private String localizeCtlActionJson(String json) {
        try {
            JSONObject root = new JSONObject(json);
            localizeStringField(root, "msg", false);
            localizeStringField(root, "error", false);
            localizeStringField(root, "hint", false);
            localizeStringField(root, "warning", false);
            return root.toString();
        } catch (Throwable ignored) {
            return json;
        }
    }

    private String ctlStateJson() {
        try {
            EngineSupervisor s = EngineSupervisor.get(this);
            JSONObject o = new JSONObject();
            o.put("ok", true);
            o.put("engineState", s.state().name());
            o.put("enginePort", s.enginePort());
            o.put("tokenReady", s.tokenizedUrl() != null);
            o.put("trusted", trustedWebDocument);
            // 设置页里拆出来的功能页仍按旧控制台形状读 ctlState：少了 engine/extract/version
            // 这些字段，引擎明明在跑也会显示「引擎未运行」。这里补齐它们读的字段。
            EngineSupervisor.State st = s.state();
            boolean running = st == EngineSupervisor.State.READY
                    || st == EngineSupervisor.State.DEGRADED;
            boolean busy = st == EngineSupervisor.State.PREPARING
                    || st == EngineSupervisor.State.SPAWNING
                    || st == EngineSupervisor.State.WAITING_HTTP
                    || st == EngineSupervisor.State.WAITING_TOKEN;
            JSONObject en = new JSONObject();
            en.put("running", running);
            en.put("busy", busy);
            en.put("state", running ? "运行中" : (busy ? "启动中" : "未运行"));
            en.put("meta", "端口 " + s.enginePort());
            o.put("engine", en);
            JSONObject ex = new JSONObject();
            ex.put("ready", true);
            ex.put("busy", false);
            o.put("extract", ex);
            try {
                o.put("version", getPackageManager().getPackageInfo(getPackageName(), 0).versionName);
            } catch (Throwable ignored) {}
            // 设置二级页要的权限 / 工作区 / 插件 / 安全模式 / 定时任务（状态只读，探测走缓存与后台线程）
            try {
                CtlExtras.appendState(this, o);
            } catch (Throwable ignored) {}
            return o.toString();
        } catch (Throwable t) {
            return "{\"ok\":false}";
        }
    }

    private String ctlAction(String id, String arg) {
        try {
            if ("h12.retry".equals(id) || "h12.direct".equals(id)) {
                if (!trustedWebDocument || h12LegacyMode || !h12PageReady) return "{\"ok\":false}";
                final boolean direct = "h12.direct".equals(id);
                runOnUiThread(new Runnable() {
                    public void run() {
                        if (webView == null || !trustedWebDocument || !h12PageReady || !isH12SeedUrl(webView.getUrl())) return;
                        h12Attempt++;
                        h12AuthAttempted = false;
                        if (direct && !h12PayloadCompatible()) enterH12LegacyMode("payload manifest mismatch");
                        else fallbackAction("retry");
                    }
                });
                return "{\"ok\":true}";
            }
            // 设置页桌宠开关走受信文档的 dshshell 桥，不再裸 fetch 3081：/overlay 仍是
            // X-DSH-Token 路由，桥只替同页调用，不把 token 暴露给页面。
            if ("overlay".equals(id)) {
                String q = arg == null ? "" : arg.trim();
                if (q.startsWith("?")) q = q.substring(1);
                BridgeRequest req = new BridgeRequest("GET", "/overlay" + (q.isEmpty() ? "" : "?" + q),
                        new java.util.HashMap<String, String>(), null);
                BridgeResponse resp = new OverlayRoute(getApplicationContext()).handle(req);
                return new String(resp.body, "UTF-8");
            }
            if ("restartEngine".equals(id) || "engine.restart".equals(id)) {
                CoreService.restartEngine(getApplicationContext());
                return "{\"ok\":true}";
            }
            if ("stopEngine".equals(id) || "engine.stop".equals(id)) {
                CoreService.stopEngine(getApplicationContext());
                return "{\"ok\":true}";
            }
            if ("engine.start".equals(id)) {
                CoreService.ensureRunning(getApplicationContext(), "console");
                return "{\"ok\":true}";
            }
            if ("reload".equals(id)) {
                runOnUiThread(new Runnable() {
                    public void run() {
                        EngineSupervisor s = EngineSupervisor.get(ShellActivity.this);
                        if (s.tokenizedUrl() == null) {
                            showFallback();
                        } else if (h12Seed != null && !h12LegacyMode) {
                            h12TokenUrl = s.tokenizedUrl();
                            h12AuthAttempted = false;
                            loadH12Frontend();
                        } else {
                            loadEngine(s.tokenizedUrl());
                        }
                    }
                });
                return "{\"ok\":true}";
            }
            if ("settings.open".equals(id)) {
                runOnUiThread(new Runnable() {
                    public void run() {
                        startActivity(new Intent(ShellActivity.this, SettingsActivity.class));
                    }
                });
                return "{\"ok\":true}";
            }
            String extra = CtlExtras.action(this, id, arg);
            if (extra != null) return extra;
            return "{\"ok\":false,\"msg\":\"unknown action\"}";
        } catch (Throwable t) {
            return "{\"ok\":false,\"msg\":\"action failed\"}";
        }
    }

    // ---- 主题 ----

    private static final Pattern HEX3 = Pattern.compile("^#([0-9a-fA-F]{3})$");
    private static final Pattern HEX6 = Pattern.compile("^#([0-9a-fA-F]{6})$");
    private static final Pattern RGB = Pattern.compile("^rgba?\\(\\s*(\\d{1,3})\\s*,\\s*(\\d{1,3})\\s*,\\s*(\\d{1,3})");

    private static int parseCssColor(String css) {
        if (css == null) return 0;
        String v = css.trim();
        try {
            Matcher m = HEX6.matcher(v);
            if (m.find()) return 0xFF000000 | Integer.parseInt(m.group(1), 16);
            m = HEX3.matcher(v);
            if (m.find()) {
                String h = m.group(1);
                int r = Integer.parseInt(h.substring(0, 1) + h.substring(0, 1), 16);
                int g = Integer.parseInt(h.substring(1, 2) + h.substring(1, 2), 16);
                int b = Integer.parseInt(h.substring(2, 3) + h.substring(2, 3), 16);
                return 0xFF000000 | (r << 16) | (g << 8) | b;
            }
            m = RGB.matcher(v);
            if (m.find()) {
                int r = clamp(Integer.parseInt(m.group(1)));
                int g = clamp(Integer.parseInt(m.group(2)));
                int b = clamp(Integer.parseInt(m.group(3)));
                return 0xFF000000 | (r << 16) | (g << 8) | b;
            }
        } catch (Throwable ignored) {}
        return 0;
    }

    private static int clamp(int v) { return v < 0 ? 0 : (v > 255 ? 255 : v); }

    private void applyChromeColor(int color) {
        try {
            lastChromeColor = color;
            if (root != null) root.setBackgroundColor(color);
            if (webView != null) webView.setBackgroundColor(color);
            Window w = getWindow();
            if (Build.VERSION.SDK_INT >= 21) w.setStatusBarColor(color);
            if (Build.VERSION.SDK_INT >= 26) w.setNavigationBarColor(color);
        } catch (Throwable ignored) {}
    }

    /**
     * 聊天可输入探测（只读 DOM，不调用引擎、不改页面）：
     *   DSH_UI_MOUNTED —— #root 已有子节点且 .dsh-skel 已退场；
     *   DSH_UI_READY   —— 可见的输入框（textarea / contenteditable）出现，近似「基础聊天可交互」。
     * 单页只跑一次，90 秒后自停。打点只用于 t069 基线，不参与任何交互逻辑。
     */
    private static final String UI_PROBE_JS =
            "(function(){try{if(window.__dshUiProbeV)return;window.__dshUiProbeV=1;"
                    + "var started=Date.now(),mounted=false,ready=false,any=false;"
                    + "function vis(e){if(!e)return false;if(!(e.offsetWidth||e.offsetHeight||e.getClientRects().length))return false;"
                    + "try{var s=getComputedStyle(e);return s.visibility!=='hidden'&&s.display!=='none';}catch(x){return true;}}"
                    + "function tick(){"
                    + "if(!mounted){var r=document.getElementById('root');if(r&&r.children.length>0&&!document.querySelector('.dsh-skel')){mounted=true;console.log('DSH_UI_MOUNTED');}}"
                    + "if(!any){var a=document.querySelector('textarea,[contenteditable=\"true\"]');if(a){any=true;console.log('DSH_UI_INPUT_DOM');}}"
                    + "if(!ready){var c=document.querySelector('textarea:not([disabled]),[contenteditable=\"true\"]');if(vis(c)){ready=true;console.log('DSH_UI_READY');}}"
                    + "if((mounted&&ready)||Date.now()-started>90000){clearInterval(t);}}"
                    + "var t=setInterval(tick,120);tick();}catch(e){}})()";

/**
     * 模型选择器长名的兜底：原生紧凑判定在部分设备/时机下不生效，长模型名会
     * 把发送按钮顶出可视区。按行的可用宽度压住模型按钮；原生已折叠成图标时不参与。
     */
    private static final String COMPOSER_FIT_JS =
            "(function(){try{if(window.__dshComposerFitV)return;window.__dshComposerFitV=1;"
                    + "function trig(){var l=document.querySelectorAll('button[style*=\"--dsh-model-anchor\"]');"
                    + "for(var i=0;i<l.length;i++)if(l[i].getClientRects().length)return l[i];return null;}"
                    + "function rowOf(b){var e=b;for(var i=0;i<8&&e&&e.parentElement;i++){e=e.parentElement;"
                    + "try{var s=getComputedStyle(e);if(s.display==='flex'&&s.flexWrap==='wrap'&&e.children.length>=2)return e;}catch(x){}}return null;}"
                    + "function fit(){var b=trig();if(!b)return;try{var r=rowOf(b);if(!r||r.hasAttribute('data-model-compact'))return;"
                    + "if(b.style.maxWidth)b.style.removeProperty('max-width');"
                    + "var s=getComputedStyle(r);"
                    + "var avail=r.getBoundingClientRect().width-(parseFloat(s.paddingLeft)||0)-(parseFloat(s.paddingRight)||0);"
                    + "if(!(avail>0))return;"
                    + "var gap=parseFloat(s.columnGap);if(!(gap>0))gap=0;"
                    + "var sum=0,n=0,k=r.children;"
                    + "for(var i=0;i<k.length;i++){var w=k[i].getBoundingClientRect().width;if(w>0){sum+=w;n++;}}"
                    + "var cut=Math.max(sum+Math.max(0,n-1)*gap-avail,(r.scrollWidth-r.clientWidth)||0);"
                    + "if(cut>0.5){var cur=b.getBoundingClientRect().width;if(cur>0){"
                    + "var next=Math.max(72,cur-cut-1);if(next<cur)b.style.setProperty('max-width',next+'px','important');}}}catch(e){}}"
                    + "setInterval(fit,700);window.addEventListener('resize',fit);"
                    + "document.addEventListener('visibilitychange',fit);"
                    + "if(document.fonts&&document.fonts.addEventListener)document.fonts.addEventListener('loadingdone',fit);"
                    + "fit();}catch(e){}})()";

    /**
     * 首页 hero 标题的字形覆盖：0.4 的标题是 26px/500，偏紧偏重；改成更大的字号、更轻的字重和更松的行高。
     * 只作用于独立空白会话页的 hero（data-phase=hero），不碰会话中消息正文。用 class 后缀选元素，
     * 避免 CSS Modules 的哈希前缀变化让样式完全失效；样式元素只插入一次，随文档存活。
     */
    private static final String HOME_TYPE_JS =
            "(function(){try{"
                    + "if(document.getElementById('dsh-android-home-type'))return;"
                    + "var s=document.createElement('style');s.id='dsh-android-home-type';"
                    + "s.textContent='[data-phase=\"hero\"] [class$=\"_headline\"]{"
                    + "font-size:30px!important;font-size:clamp(28px,8vw,32px)!important;"
                    + "font-weight:400!important;line-height:1.35!important;letter-spacing:.01em!important}';"
                    + "(document.head||document.documentElement).appendChild(s);"
                    + "}catch(e){}})();";

    /**
     * 返回键的前端适配（沿用旧壳注入脚本的语义，window.__dshBack() 返回是否消费）：
     * 先关弹层/侧栏，再让壳回退页面历史。等 qianduan 给出正式契约后替换。
     */
    private static final String BACK_JS =
            "(function(){if(window.__dshBack&&window.__dshBack.__v===7)return;"
                    + "function vis(e){if(!e||e.disabled)return false;"
                    + "if(!(e.offsetWidth||e.offsetHeight||e.getClientRects().length))return false;"
                    + "try{return getComputedStyle(e).visibility!=='hidden';}catch(x){return true;}}"
                    + "function lab(re,root){var a=(root||document).querySelectorAll('button,[role=button]');"
                    + "for(var i=0;i<a.length;i++){var s=(a[i].getAttribute('aria-label')||'')+' '+(a[i].getAttribute('title')||'');"
                    + "if(re.test(s)&&vis(a[i]))return a[i];}return null;}"
                    + "var f=function(){try{"
                    + "var d=document.querySelector('[role=dialog][aria-modal=\"true\"],dialog[open]');"
                    + "if(d){var sbt=d.querySelector('[data-sidebar-toggle]');if(sbt&&vis(sbt)){sbt.click();return true;}"
                    + "if(d.getAttribute('data-shortcut-modal')==='settings'&&d.getAttribute('data-dsh-level')!=='section'){var smm=d.parentElement?d.parentElement.querySelector('[class*=\"_mask\"]'):null;if(smm){smm.click();return true;}}"
                    + "var cb=d.querySelector('.ctl-back');if(vis(cb)){cb.click();return true;}"
                    + "var bk=d.querySelector('.dshx_back');if(vis(bk)){bk.click();return true;}"
                    + "var lb=lab(/返回|上一级|^back$|^back to /i,d);if(lb){lb.click();return true;}"
                    + "var b=d.querySelectorAll('button');for(var i=0;i<b.length;i++){"
                    + "if(b[i].closest&&b[i].closest('[data-row-key]'))continue;"
                    + "var s=(b[i].getAttribute('aria-label')||'').trim();"
                    + "if(/^(close|cancel|dismiss|关闭|取消)$/i.test(s)&&vis(b[i])){b[i].click();return true;}}"
                    + "var fmm=d.parentElement?d.parentElement.querySelector('[class*=\"_mask\"]'):null;if(fmm){fmm.click();return true;}return false;}"
                    + "var sc=document.querySelector('.dsh-mobile-scrim');"
                    + "if(sc){sc.click();return true;}"
                    + "if(window.innerWidth>700)return false;"
                    + "var r=document.querySelector('[data-sidebar-collapsed]');"
                    + "if(!r){var t=lab(/sidebar|侧栏|侧边栏/i);if(t&&t.offsetParent!==null){t.click();return true;}}"
                    + "return false;}catch(e){return false;}};f.__v=7;window.__dshBack=f;})()";
}

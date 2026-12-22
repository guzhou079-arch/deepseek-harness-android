package com.deepseek.harness.platform;

import android.app.Activity;
import android.content.Context;
import android.os.Environment;

import com.deepseek.harness.bridge.BridgeLog;
import com.deepseek.harness.bridge.SystemBridge;
import com.deepseek.harness.upgrade.PayloadLayout;
import com.deepseek.harness.web.ConfigEditorActivity;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/**
 * 平台桥装配点（t070）：持有进程内平台状态，给 BridgeHost 交出一组路由注册。
 * 所有能力都走同一个 SystemBridge（端口/鉴权/fence），服务与壳共享同一份单例状态。
 */
public final class PlatformHost {

    private static volatile PlatformHost instance;

    public static PlatformHost get(Context ctx) {
        PlatformHost h = instance;
        if (h != null) return h;
        synchronized (PlatformHost.class) {
            if (instance == null) instance = new PlatformHost(ctx.getApplicationContext());
            return instance;
        }
    }

    private final Context app;
    private final NotifyStore notifyStore = new NotifyStore();
    private final NfcState nfcState = new NfcState();
    private ShareInbox shareInbox;
    private NfcController nfcController;
    private VoiceController voiceController;
    private AndroidNotifySender notifySender;
    private AndroidShellExecutor shellExecutor;
    private VscreenPreviewController vscreenPreview;
    private volatile boolean shareCleanupScheduled;

    private PlatformHost(Context app) {
        this.app = app;
    }

    public Context app() {
        return app;
    }

    public NotifyStore notifyStore() {
        return notifyStore;
    }

    public NfcState nfcState() {
        return nfcState;
    }

    public synchronized ShareInbox shareInbox() {
        if (shareInbox == null) shareInbox = new ShareInbox(app);
        return shareInbox;
    }

    public synchronized NfcController nfcController() {
        if (nfcController == null) nfcController = new NfcController(app, nfcState);
        return nfcController;
    }

    public VoiceController voiceController() {
        VoiceController v = voiceController;
        if (v != null) return v;
        synchronized (this) {
            if (voiceController == null) voiceController = VoiceController.get(app);
            return voiceController;
        }
    }

    public synchronized AndroidNotifySender notifySender() {
        if (notifySender == null) notifySender = new AndroidNotifySender(app);
        return notifySender;
    }

    public synchronized AndroidShellExecutor shellExecutor() {
        if (shellExecutor == null) shellExecutor = new AndroidShellExecutor(app);
        return shellExecutor;
    }

    /** App 侧虚拟屏预览窗（旧 VsreenBridgeService 的 App 端那半）。 */
    public synchronized VscreenPreviewController vscreenPreview() {
        if (vscreenPreview == null) vscreenPreview = new VscreenPreviewController(app);
        return vscreenPreview;
    }

    public DraftInputBridge newDraftInputBridge(Activity activity, DraftInputBridge.Guard guard) {
        return new DraftInputBridge(activity, guard, shareInbox(), voiceController());
    }

    /**
     * 清理 7 天前的分享批次：每个进程只起一个守护线程，立即跑一次后每小时一次。
     * 旧壳没有过期清理，批次只在前端 acknowledge 时删除；这是新壳补的收件箱治理。
     */
    public void cleanupExpiredShares() {
        if (shareCleanupScheduled) return;
        synchronized (this) {
            if (shareCleanupScheduled) return;
            shareCleanupScheduled = true;
        }
        Thread thread = new Thread(new Runnable() {
            public void run() {
                while (true) {
                    try {
                        shareInbox().store().cleanup(7L * 24L * 3600L * 1000L, System.currentTimeMillis());
                    } catch (Throwable ignored) {
                    }
                    try {
                        Thread.sleep(3600L * 1000L);
                    } catch (InterruptedException stop) {
                        return;
                    }
                }
            }
        }, "share-cleanup");
        thread.setDaemon(true);
        thread.start();
    }

    /** CHANGELOG.md 候选：当前 payload 代 dshroot → 旧布局 dshroot → 共享 dshhome。 */
    private File[] changelogCandidates() {
        ArrayList<File> out = new ArrayList<File>();
        File filesDir = app.getFilesDir();
        try {
            PayloadLayout layout = new PayloadLayout(filesDir);
            String active = layout.activeGeneration();
            if (active != null && PayloadLayout.isValidGenerationId(active)) {
                out.add(new File(new File(layout.genDir(active), "dshroot"), "CHANGELOG.md"));
            }
        } catch (Throwable ignored) {
        }
        out.add(new File(new File(filesDir, "payload"), "dshroot/CHANGELOG.md"));
        out.add(new File(new File(filesDir, "payload"), "dshhome/CHANGELOG.md"));
        return out.toArray(new File[out.size()]);
    }

    /**
     * 系统桥 3081/3181 的平台路由。旧路径与旧插件用到的字段形状保持不变（见报告契约表）；
     * 新命名空间 /notifications/* /nfc/* /accessibility/* 等在同一处理器里并行。
     */
    public List<SystemBridge.Registration> registrations(BridgeLog log) {
        List<SystemBridge.Registration> routes = new ArrayList<SystemBridge.Registration>();
        int json = 64 * 1024;
        NotifyRoute notifyRoute = new NotifyRoute(notifyStore, notifySender());
        for (int i = 0; i < NotifyRoute.PREFIXES.length; i++) {
            routes.add(new SystemBridge.Registration(NotifyRoute.PREFIXES[i], notifyRoute, json, false));
        }
        routes.add(new SystemBridge.Registration(ClipboardRoute.PREFIX, new ClipboardRoute(app), json, false));
        OpenRoute openRoute = new OpenRoute(OpenFileProvider.sharedRoot(app), OpenFileProvider.filesRoot(app),
                new AndroidFileLauncher(app), log, new OpenRoute.ConfigDocumentOpener() {
                    public void open(String canonicalPath) {
                        ConfigEditorActivity.open(app, canonicalPath);
                    }
                });
        routes.add(new SystemBridge.Registration(OpenRoute.PREFIX, openRoute, json, false));
        // 旧壳 /open-file 由 dsh-native-command 的原生打开调用；配置文档走 App 内编辑器。
        routes.add(new SystemBridge.Registration(OpenRoute.OPEN_FILE_PREFIX, openRoute, json, false));
        ShellRoute shellRoute = new ShellRoute(shellExecutor(), new ShellRoute.ScreenGuard() {
            public boolean begin(String label) { return ScreenOpsBar.begin(app, label); }
            public void passThrough(long ms) { ScreenOpsBar.passThrough(app, ms); }
            public void end(boolean ok) { ScreenOpsBar.end(app, ok); }
        });
        routes.add(new SystemBridge.Registration(ShellRoute.PREFIX, shellRoute, json, false));
        routes.add(new SystemBridge.Registration(ScheduleRoute.PREFIX, new ScheduleRoute(app), json, false));
        VoiceRoute voiceRoute = new VoiceRoute(voiceController(),
                Environment.getExternalStorageDirectory().getAbsolutePath(),
                app.getFilesDir().getAbsolutePath(),
                app.getCacheDir().getAbsolutePath());
        for (int i = 0; i < VoiceRoute.PREFIXES.length; i++) {
            routes.add(new SystemBridge.Registration(VoiceRoute.PREFIXES[i], voiceRoute, json, false));
        }
        // 本地 SenseVoice 转写：宿主 voice.js 把录音落盘后经这条路由调壳内 JNI。
        routes.add(new SystemBridge.Registration(LocalSttRoute.PREFIX, new LocalSttRoute(
                Environment.getExternalStorageDirectory(), app.getFilesDir(), app.getCacheDir()), 8 * 1024, false));
        NfcRoute nfcRoute = new NfcRoute(nfcState, nfcController());
        for (int i = 0; i < NfcRoute.PREFIXES.length; i++) {
            routes.add(new SystemBridge.Registration(NfcRoute.PREFIXES[i], nfcRoute, json, false));
        }
        routes.add(new SystemBridge.Registration(ShareRoute.PREFIX, new ShareRoute(shareInbox().store()), json, false));
        routes.add(new SystemBridge.Registration(UsageRoute.PREFIX, new UsageRoute(app), json, false));
        routes.add(new SystemBridge.Registration(SettingRoute.PREFIX, new SettingRoute(app), json, false));
        routes.add(new SystemBridge.Registration(ChangelogRoute.PREFIX,
                new ChangelogRoute(changelogCandidates()), json, false));
        AccessibilityRoute a11y = new AccessibilityRoute(app);
        for (int i = 0; i < AccessibilityRoute.PREFIXES.length; i++) {
            routes.add(new SystemBridge.Registration(AccessibilityRoute.PREFIXES[i], a11y, 256 * 1024, false));
        }
        // CUA P0 只读观察：/cua/* 只登记在 3081，走同一套 X-DSH-Token 校验；3181 别名口不扩。
        routes.add(new SystemBridge.Registration(CuaRoute.PREFIX, new CuaRoute(app), json, false));
        // /overlay 仍走 X-DSH-Token（与其它桥动作一致）；设置页经 dshshell.ctlAct('overlay', query)
        // 走受信文档 JS 桥到壳里，不再裸 fetch 3081。
        routes.add(new SystemBridge.Registration(OverlayRoute.PREFIX, new OverlayRoute(app), json, false));
        return routes;
    }

    /** 8999 虚拟屏代理口的路由（旧插件写死 8999，不跟引擎端口走）。 */
    public List<SystemBridge.Registration> vscreenRegistrations(BridgeLog log) {
        List<SystemBridge.Registration> routes = new ArrayList<SystemBridge.Registration>();
        VscreenRoute vscreenRoute = new VscreenRoute(app, shellExecutor());
        routes.add(new SystemBridge.Registration(VscreenRoute.PREFIX, vscreenRoute, 64 * 1024, false));
        for (int i = 0; i < VscreenRoute.CONTROL_PREFIXES.length; i++) {
            routes.add(new SystemBridge.Registration(VscreenRoute.CONTROL_PREFIXES[i],
                    vscreenRoute, 64 * 1024, false));
        }
        return routes;
    }
}

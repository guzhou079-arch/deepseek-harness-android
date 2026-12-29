package com.deepseek.harness.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.Log;
import android.view.KeyEvent;

import java.io.File;
import java.io.FileInputStream;

import com.deepseek.harness.R;
import com.deepseek.harness.i18n.NativeText;
import com.deepseek.harness.diag.FaultRecorder;
import com.deepseek.harness.diag.StartupTrace;
import com.deepseek.harness.platform.MediaButtonPolicy;
import com.deepseek.harness.platform.OverlayService;
import com.deepseek.harness.platform.PlatformHost;
import com.deepseek.harness.platform.VoiceController;
import com.deepseek.harness.platform.VscreenCore;
import com.deepseek.harness.web.ShellActivity;

/**
 * 前台保活服务 + 引擎守护入口（t066）。
 *
 * 前台类型：API34+ 先试 specialUse（manifest 同时声明 dataSync 作为退化），
 * 某些 ROM/校验拒绝 specialUse 时运行期退到 dataSync；再失败退回无类型 startForeground。
 * 旧壳把 OverlayService 声明成 microphone 类型来保活，是错配；新壳拆开（悬浮窗在 t070）。
 *
 * 定时/闹钟/开机唤醒一律只调 {@link #ensureRunning(Context, String)}；不再自己拼 env 起 node
 * （旧 ScheduleExecutor 有一份重复实现，曾漏掉 APP_* 环境）。
 */
public final class CoreService extends Service {

    private static final String TAG = "CoreService";
    private static final String CHANNEL_ID = "dsh_core";
    private static final int NOTIF_ID = 1;

    public static final String ACTION_ENSURE_RUNNING = "com.deepseek.harness.action.ENSURE_ENGINE";
    public static final String ACTION_STOP_ENGINE = "com.deepseek.harness.action.STOP_ENGINE";
    public static final String ACTION_RESTART_ENGINE = "com.deepseek.harness.action.RESTART_ENGINE";
    public static final String EXTRA_REASON = "reason";

    private EngineSupervisor supervisor;
    private MediaSession mediaSession;
    private final Object startLock = new Object();
    private volatile int startEpoch;
    private static volatile CoreService instance;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private static final String KEY_EXIT_MARKER = "engine_exit_by_task";

    static boolean isExitMarkerSet(Context ctx) {
        try {
            return ctx.getSharedPreferences(EnginePorts.PREFS, Context.MODE_PRIVATE)
                    .getBoolean(KEY_EXIT_MARKER, false);
        } catch (Throwable t) {
            return false;
        }
    }

    public static void clearExitMarker(Context ctx) {
        try {
            ctx.getSharedPreferences(EnginePorts.PREFS, Context.MODE_PRIVATE)
                    .edit().remove(KEY_EXIT_MARKER).commit();
        } catch (Throwable ignored) {
        }
    }

    private static void setExitMarker(Context ctx) {
        try {
            ctx.getSharedPreferences(EnginePorts.PREFS, Context.MODE_PRIVATE)
                    .edit().putBoolean(KEY_EXIT_MARKER, true).commit();
        } catch (Throwable ignored) {
        }
    }

    public static void ensureRunning(Context ctx, String reason) {
        Intent i = new Intent(ctx, CoreService.class)
                .setAction(ACTION_ENSURE_RUNNING)
                .putExtra(EXTRA_REASON, reason == null ? "" : reason);
        if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
        else ctx.startService(i);
    }

    public static void stopEngine(Context ctx) {
        Intent i = new Intent(ctx, CoreService.class).setAction(ACTION_STOP_ENGINE);
        if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
        else ctx.startService(i);
    }

    public static void restartEngine(Context ctx) {
        Intent i = new Intent(ctx, CoreService.class).setAction(ACTION_RESTART_ENGINE);
        if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
        else ctx.startService(i);
    }

    /** 语言偏好切换后刷新保活通知与渠道名；服务没起来时什么都不做。 */
    public static void refreshNotificationLanguage() {
        final CoreService svc = instance;
        if (svc == null) return;
        svc.mainHandler.post(new Runnable() {
            @Override
            public void run() {
                try {
                    if (instance == null) return;
                    instance.createChannel();
                    instance.enterForeground();
                } catch (Throwable ignored) {
                }
            }
        });
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        StartupTrace.mark(this, "service.onCreate", "");
        createChannel();
        enterForeground();
        initMediaSession();
        supervisor = EngineSupervisor.get(this);
        // 系统桥与引擎同进程保活：引擎一起来就可能调 /media /lock /pty，桥必须先于引擎可用。
        BridgeHost.start(this, supervisor.enginePort());
        StartupTrace.mark(this, "bridge.started", "port=" + (supervisor.enginePort() + 1));
        try {
            PlatformHost.get(this).cleanupExpiredShares();
        } catch (Throwable t) {
            FaultRecorder.logEvent(this, "CORE", "share cleanup schedule failed: " + t);
        }
        // 旧壳的启动恢复语义：用户上次开着悬浮球/虚拟屏预览，重启后接着开（无权限/没开过就什么都不做）。
        try {
            OverlayService.restoreIfWanted(this);
        } catch (Throwable t) {
            FaultRecorder.logEvent(this, "CORE", "overlay restore failed: " + t);
        }
        try {
            PlatformHost.get(this).vscreenPreview().restore();
        } catch (Throwable t) {
            FaultRecorder.logEvent(this, "CORE", "vscreen preview restore failed: " + t);
        }
        // 8998 上可能还留着旧壳拉起的旧 core（无 token、旧 build）。启动后在后台检查：
        // 只有确实有 build 不匹配的 core 才清理并用新 jar 重拉，没在跑就不主动 spawn。
        try {
            final Context appCtx = getApplicationContext();
            new Thread(new Runnable() {
                public void run() {
                    VscreenCore.reconcileRunningCore(appCtx, PlatformHost.get(appCtx).shellExecutor());
                }
            }, "vscreen-core-reconcile").start();
        } catch (Throwable t) {
            FaultRecorder.logEvent(this, "CORE", "vscreen core reconcile schedule failed: " + t);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        synchronized (startLock) { startEpoch++; }
        // 系统按 START_STICKY 重建服务时 intent 为空；若用户上次是划掉退出，
        // 这次重建不是用户要的，停掉且不再自动重启。
        if (intent == null && isExitMarkerSet(this)) {
            FaultRecorder.logEvent(this, "CORE", "sticky restart after task exit: stop without engine");
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (intent != null) clearExitMarker(this);
        supervisor = EngineSupervisor.get(this);
        String action = intent == null ? null : intent.getAction();
        try {
            if (ACTION_STOP_ENGINE.equals(action)) {
                new Thread(new Runnable() {
                    public void run() { supervisor.stopByUser(); }
                }, "engine-stop").start();
            } else if (ACTION_RESTART_ENGINE.equals(action)) {
                new Thread(new Runnable() {
                    public void run() { supervisor.restart(); }
                }, "engine-restart").start();
            } else {
                String reason = intent == null ? "" : intent.getStringExtra(EXTRA_REASON);
                supervisor.ensureRunning(reason == null || reason.isEmpty() ? "core-service" : reason);
            }
        } catch (Throwable t) {
            FaultRecorder.logEvent(this, "CORE", "onStartCommand failed: " + t);
        }
        return START_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // 最近任务划掉 = 用户退出：停内核和 life 守护再关服务，避免前台服务继续常驻耗电。
        // 定时任务仍由 AlarmManager -> WakeReceiver 到点重新拉起。
        FaultRecorder.logEvent(this, "CORE", "task removed: stopping engine and life daemon");
        final Context appCtx = getApplicationContext();
        final EngineSupervisor supervisor = EngineSupervisor.get(appCtx);
        final int mark = supervisor.markExitStop();
        setExitMarker(this);
        final int epochAtExit;
        synchronized (startLock) { epochAtExit = startEpoch; }
        Thread t = new Thread(new Runnable() {
            public void run() {
                boolean stopped = false;
                try {
                    stopped = supervisor.finishExitStop(mark, new Runnable() {
                        public void run() { stopLifeDaemon(appCtx); }
                    });
                } catch (Throwable ignored) {}
                if (!stopped) return;
                // 停止期间用户又打开了 App（发了新的 start）：别把刚拉起的服务停掉。
                // 系统迟到的 START_STICKY 重建（intent 为空）由 onStartCommand 的退出标记拦掉。
                synchronized (startLock) {
                    if (startEpoch == epochAtExit) stopSelf();
                }
            }
        }, "task-removed-stop");
        t.setDaemon(true);
        t.start();
        super.onTaskRemoved(rootIntent);
    }

    private static void stopLifeDaemon(Context ctx) {
        try {
            File pidFile = new File(new File(ctx.getFilesDir(), "tmp"), "life-daemon.pid");
            if (!pidFile.isFile()) return;
            byte[] buf = new byte[32];
            int n;
            FileInputStream in = new FileInputStream(pidFile);
            try { n = in.read(buf); } finally { in.close(); }
            if (n <= 0) return;
            int pid = Integer.parseInt(new String(buf, 0, n).trim());
            if (pid <= 1 || pid == android.os.Process.myPid()) return;
            File cmdFile = new File("/proc/" + pid + "/cmdline");
            byte[] cbuf = new byte[512];
            int cn;
            FileInputStream cin = new FileInputStream(cmdFile);
            try { cn = cin.read(cbuf); } finally { cin.close(); }
            String cmd = cn > 0 ? new String(cbuf, 0, cn) : "";
            if (!cmd.contains("life.js")) return;
            android.os.Process.sendSignal(pid, 15);
        } catch (Throwable ignored) {
        }
    }

    @Override
    public void onDestroy() {
        // 不主动杀引擎：后台任务/长回答可能还在跑；进程被杀后下次启动由 EngineProcess 清残留。
        instance = null;
        FaultRecorder.logEvent(this, "CORE", "service destroyed");
        if (mediaSession != null) {
            try {
                mediaSession.setActive(false);
                mediaSession.release();
            } catch (Throwable ignored) {
            }
            mediaSession = null;
        }
        super.onDestroy();
    }

    /**
     * 蓝牙耳机/媒体按钮触发语音对讲（旧 EngineService 的同款 MediaSession 语义）：
     * 收到 ACTION_DOWN 的耳机钩子 / 播放暂停 / 播放 / 暂停 键，400ms 防抖后交给
     * VoiceController.triggerVoiceInteraction（自建录音 + 云端识别）。
     */
    private void initMediaSession() {
        if (Build.VERSION.SDK_INT < 21) return;
        try {
            mediaSession = new MediaSession(this, "DSH_VoiceSession");
            mediaSession.setCallback(new MediaSession.Callback() {
                private long lastHookTime = 0L;

                @Override
                public boolean onMediaButtonEvent(Intent mediaButtonIntent) {
                    if (mediaButtonIntent != null
                            && Intent.ACTION_MEDIA_BUTTON.equals(mediaButtonIntent.getAction())) {
                        KeyEvent event = (KeyEvent) mediaButtonIntent.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
                        if (event != null) {
                            long now = System.currentTimeMillis();
                            if (MediaButtonPolicy.shouldTrigger(event.getAction(), event.getKeyCode(),
                                    lastHookTime, now)) {
                                lastHookTime = now;
                                Log.i(TAG, "media button triggered voice wake-up");
                                VoiceController.get(CoreService.this).triggerVoiceInteraction();
                                return true;
                            }
                        }
                    }
                    return super.onMediaButtonEvent(mediaButtonIntent);
                }
            });
            PlaybackState.Builder stateBuilder = new PlaybackState.Builder()
                    .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE
                            | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP)
                    .setState(PlaybackState.STATE_PLAYING, 0, 1.0f);
            mediaSession.setPlaybackState(stateBuilder.build());
            mediaSession.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS
                    | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
            mediaSession.setActive(true);
        } catch (Throwable t) {
            FaultRecorder.logEvent(this, "CORE", "initMediaSession failed: " + t);
        }
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < 26) return;
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID,
                    NativeText.translateString(this, getString(R.string.engine_channel)), NotificationManager.IMPORTANCE_LOW);
            ch.setDescription(NativeText.translateString(this, getString(R.string.engine_notification_text)));
            nm.createNotificationChannel(ch);
        } catch (Throwable t) {
            Log.w(TAG, "createChannel failed", t);
        }
    }

    private void enterForeground() {
        Notification n = buildNotification();
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else if (Build.VERSION.SDK_INT >= 29) {
                startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            } else {
                startForeground(NOTIF_ID, n);
            }
        } catch (Throwable first) {
            FaultRecorder.logEvent(this, "CORE", "specialUse foreground rejected: " + first);
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
                } else {
                    startForeground(NOTIF_ID, n);
                }
            } catch (Throwable second) {
                FaultRecorder.logEvent(this, "CORE", "dataSync foreground rejected: " + second);
                try { startForeground(NOTIF_ID, n); } catch (Throwable ignored) {}
            }
        }
    }

    private Notification buildNotification() {
        Intent open = new Intent(this, ShellActivity.class)
                .setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) b = new Notification.Builder(this, CHANNEL_ID);
        else b = new Notification.Builder(this);
        return b.setContentTitle(NativeText.translateString(this, getString(R.string.engine_notification_title)))
                .setContentText(NativeText.translateString(this, getString(R.string.engine_notification_text)))
                .setSmallIcon(R.drawable.ic_stat_engine)
                .setContentIntent(pi)
                .setOngoing(true)
                .setPriority(Notification.PRIORITY_LOW)
                .build();
    }
}

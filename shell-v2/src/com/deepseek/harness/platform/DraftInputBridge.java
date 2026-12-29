package com.deepseek.harness.platform;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import com.deepseek.harness.bridge.MiniJson;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * dshinput：分享收件箱 + 听写（t070）。只对受信引擎文档可用；每次导航轮换凭据
 * （DraftInputToken；bootstrap 只设 window.__DSH_INPUT_TOKEN，不轮换）。
 *
 * 分享与听写都只变成草稿（写入输入栏），绝不自动发送。旧壳 DraftInputBridge 同模型，
 * 依赖改为新平台类（ShareInbox / VoiceController），不碰旧壳。
 */
public final class DraftInputBridge {

    public static final int REQ_MIC = 202;

    public interface Guard {
        boolean allowed();
    }

    private final Activity activity;
    private final Guard guard;
    private final ShareInbox inbox;
    private final VoiceController voice;
    private final DraftInputToken token = new DraftInputToken();
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final Object lock = new Object();

    private volatile boolean foreground = true;
    private boolean grantedPending = false;
    private String voiceId = "";
    private String state = "idle";
    private String text = "";
    private String error = "";
    private DictationHandle owner;
    private VoiceController.DictationCallback ownerCallback;
    private volatile long lastRejectLog = 0L;

    private final class DictationHandle {
        final String id;

        DictationHandle(String id) {
            this.id = id;
        }
    }

    public DraftInputBridge(Activity activity, Guard guard, ShareInbox inbox, VoiceController voice) {
        this.activity = activity;
        this.guard = guard;
        this.inbox = inbox;
        this.voice = voice;
    }

    /** 注入页面的脚本（幂等）。 */
    public String bootstrap() {
        return token.bootstrapJs();
    }

    /** 每次导航调用：轮换凭据并中断进行中的听写。 */
    public void navigation() {
        token.rotate();
        cancel();
    }

    /** 收一个分享 Intent：只入队，不自动发消息、不重载页面。 */
    public void accept(Intent incoming) {
        if (incoming == null || incoming.getBooleanExtra("dsh.shareHandled", false)) return;
        String action = incoming.getAction();
        if (!Intent.ACTION_SEND.equals(action) && !Intent.ACTION_SEND_MULTIPLE.equals(action)) return;
        final Intent copy = new Intent(incoming);
        incoming.putExtra("dsh.shareHandled", true);
        new Thread(new Runnable() {
            public void run() {
                try {
                    inbox.enqueue(copy);
                } catch (final Exception e) {
                    ui.post(new Runnable() {
                        public void run() {
                            try {
                                com.deepseek.harness.i18n.NativeText.toast(activity, "分享接收失败: " + e.getMessage(), Toast.LENGTH_LONG);
                            } catch (Throwable ignored) {
                            }
                        }
                    });
                }
            }
        }, "share-inbox").start();
    }

    private boolean admitted(String credential) {
        return token.admit(guard.allowed(), credential);
    }

    // ---- 分享 ----

    @JavascriptInterface
    public String shareState(String credential) {
        if (!admitted(credential)) {
            rejectLogged("shareState");
            return failure("untrusted document");
        }
        try {
            return MiniJson.stringify(inbox.store().snapshot());
        } catch (Exception e) {
            return failure(e.getMessage());
        }
    }

    @JavascriptInterface
    public String shareChunk(String credential, String id, int index, long offset) {
        if (!admitted(credential)) return failure("untrusted document");
        try {
            return MiniJson.stringify(inbox.store().chunk(id, index, offset));
        } catch (Exception e) {
            return failure(e.getMessage());
        }
    }

    @JavascriptInterface
    public String shareAck(String credential, String id) {
        if (!admitted(credential)) return failure("untrusted document");
        try {
            inbox.store().ack(id);
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            return MiniJson.stringify(out);
        } catch (Exception e) {
            return failure(e.getMessage());
        }
    }

    private void rejectLogged(String what) {
        long now = System.currentTimeMillis();
        if (now - lastRejectLog > 5000L) {
            lastRejectLog = now;
            android.util.Log.w("DraftInput", what + " rejected: trusted=" + guard.allowed());
        }
    }

    // ---- 听写 ----

    @JavascriptInterface
    public String voiceState(String credential) {
        if (!admitted(credential)) return failure("untrusted document");
        synchronized (lock) {
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            out.put("ok", Boolean.TRUE);
            out.put("id", voiceId);
            out.put("state", state);
            out.put("text", text);
            out.put("error", error);
            return MiniJson.stringify(out);
        }
    }

    @JavascriptInterface
    public String voiceAct(final String credential, final String action, final String id) {
        if (!admitted(credential)) return failure("untrusted document");
        if (id == null || !id.matches("[A-Za-z0-9_-]{1,120}")
                || !("start".equals(action) || "stop".equals(action) || "cancel".equals(action))) {
            return failure("无效听写操作");
        }
        synchronized (lock) {
            if ("start".equals(action)) {
                if (owner != null || isBusyState(state)) return failure("已有听写正在进行");
                voiceId = id;
                state = "starting";
                text = "";
                error = "";
            }
        }
        ui.post(new Runnable() {
            public void run() {
                if (!admitted(credential)) return;
                synchronized (lock) {
                    if ("start".equals(action)) {
                        if (!id.equals(voiceId) || !"starting".equals(state)) return;
                        if (!foreground) {
                            voiceId = id;
                            state = "error";
                            error = "请在应用前台开始听写";
                            return;
                        }
                        if (owner != null || "permission".equals(state)) return;
                        voiceId = id;
                        state = "starting";
                        text = "";
                        error = "";
                        grantedPending = false;
                        if (Build.VERSION.SDK_INT >= 23 && activity.checkSelfPermission("android.permission.RECORD_AUDIO")
                                != PackageManager.PERMISSION_GRANTED) {
                            state = "permission";
                            activity.requestPermissions(new String[]{"android.permission.RECORD_AUDIO"}, REQ_MIC);
                        } else {
                            begin(id);
                        }
                    } else if (id.equals(voiceId)) {
                        if ("cancel".equals(action)) {
                            cancel();
                        } else if (owner != null && ownerCallback != null) {
                            state = "recognizing";
                            voice.stopDictation(ownerCallback);
                        }
                    }
                }
            }
        });
        return "{\"ok\":true}";
    }

    private static boolean isBusyState(String s) {
        return "permission".equals(s) || "starting".equals(s) || "listening".equals(s)
                || "recognizing".equals(s) || "recording".equals(s);
    }

    private void begin(final String id) {
        if (!foreground || !guard.allowed() || !id.equals(voiceId)) {
            cancel();
            return;
        }
        state = "starting";
        final DictationHandle handle = new DictationHandle(id);
        owner = handle;
        final VoiceController.DictationCallback callback = new VoiceController.DictationCallback() {
            public void onStateChange(String next, String message) {
                synchronized (lock) {
                    if (owner == handle) {
                        state = next;
                        if ("cancelled".equals(next)) {
                            owner = null;
                            ownerCallback = null;
                        }
                    }
                }
            }

            public void onResult(String value, boolean isFinal) {
                synchronized (lock) {
                    if (owner != handle) return;
                    text = value == null ? "" : value;
                    if (isFinal) {
                        state = text.isEmpty() ? "empty" : "final";
                        owner = null;
                        ownerCallback = null;
                    }
                }
            }

            public void onError(String message) {
                synchronized (lock) {
                    if (owner != handle) return;
                    error = message == null ? "无法启动听写" : message;
                    state = "error";
                    owner = null;
                    ownerCallback = null;
                }
            }
        };
        ownerCallback = callback;
        voice.startDictation(callback);
    }

    public void permissionResult(int[] results) {
        synchronized (lock) {
            if (!"permission".equals(state)) return;
            if (results != null && results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
                if (foreground) begin(voiceId);
                else grantedPending = true;
            } else {
                state = "error";
                error = "麦克风权限未授予";
            }
        }
    }

    private void cancel() {
        final VoiceController.DictationCallback callback;
        synchronized (lock) {
            callback = ownerCallback;
            owner = null;
            ownerCallback = null;
            grantedPending = false;
            state = "cancelled";
        }
        if (callback != null) {
            ui.post(new Runnable() {
                public void run() {
                    voice.cancelDictation(callback);
                }
            });
        }
    }

    public void resume() {
        synchronized (lock) {
            foreground = true;
            if (grantedPending) {
                grantedPending = false;
                begin(voiceId);
            }
        }
    }

    public void pause() {
        synchronized (lock) {
            foreground = false;
            if (owner != null || "starting".equals(state)) cancel();
        }
    }

    public void destroy() {
        synchronized (lock) {
            foreground = false;
            cancel();
        }
    }

    private static String failure(String message) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.FALSE);
        out.put("error", message == null ? "操作失败" : message);
        return MiniJson.stringify(out);
    }
}

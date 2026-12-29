package com.deepseek.harness.i18n;

import android.content.Context;
import android.webkit.JavascriptInterface;

import com.deepseek.harness.app.CoreService;
import com.deepseek.harness.app.EngineEnvironment;
import com.deepseek.harness.platform.AndroidNotifySender;
import com.deepseek.harness.platform.OverlayService;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

/** 暴露给 Web 页面 __DSH_LOCALE__ 桥的原生侧：读写原生语言偏好。 */
public final class LocaleBridge {
    private final Context context;

    public LocaleBridge(Context context) {
        this.context = context.getApplicationContext();
    }

    @JavascriptInterface
    public String read() {
        try {
            JSONObject out = new JSONObject();
            out.put("languages", NativeText.systemLanguages(context));
            String pref = NativeText.storedPreference(context);
            out.put("preference", pref == null ? JSONObject.NULL : pref);
            return out.toString();
        } catch (Throwable t) {
            return "{\"languages\":[],\"preference\":null}";
        }
    }

    @JavascriptInterface
    public void onChange(String locale) {
        try {
            String before = NativeText.storedPreference(context);
            NativeText.setPreference(context, locale);
            String normalized = NativeText.storedPreference(context);
            if (normalized != null) {
                writeMarker(normalized);
                if (!normalized.equals(before)) refreshNotifications();
            }
        } catch (Throwable ignored) {}
    }

    /** 语言切换后让已在运行的常驻通知与渠道名立即跟上新语言。 */
    private void refreshNotifications() {
        try { CoreService.refreshNotificationLanguage(); } catch (Throwable ignored) {}
        try { OverlayService.refreshNotificationLanguage(); } catch (Throwable ignored) {}
        try { AndroidNotifySender.refreshChannel(context); } catch (Throwable ignored) {}
    }

    /**
     * 给 Node 半边（turn-notify、服务端设置页、技能目录等）一个不依赖内核私有
     * settings 结构的语言标记。内核 locale 偏好仍在 Host settings 中，这里只是
     * 把当前生效值镜像出来。
     */
    private void writeMarker(String language) throws Exception {
        File home = EngineEnvironment.dshHome(context);
        if (!home.isDirectory()) return;
        File tmp = new File(home, "native-locale.tmp");
        File dst = new File(home, "native-locale");
        FileOutputStream out = new FileOutputStream(tmp);
        try {
            out.write((language + "\n").getBytes(StandardCharsets.UTF_8));
        } finally {
            try { out.close(); } catch (Throwable ignored) {}
        }
        if (!tmp.renameTo(dst)) {
            // 极少数 fuse/权限组合下 rename 会失败；直接写目标文件兜底。
            FileOutputStream direct = new FileOutputStream(dst);
            try { direct.write((language + "\n").getBytes(StandardCharsets.UTF_8)); } finally { direct.close(); }
            try { tmp.delete(); } catch (Throwable ignored) {}
        }
    }
}

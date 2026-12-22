package com.deepseek.harness.platform;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/**
 * 附件/缓存/分享目录白名单（纯 Java）。
 *
 * /tts playAudio、/localstt 这类只该访问媒体缓存与附件的路由不能放开整个文件系统；
 * 这里只放行构造时给定的几个目录，校验时把目标路径和目录都取真实路径再比对，
 * 防止词法通过后被软链带出白名单。
 */
public final class RestrictedPathPolicy {

    private final File[] dirs;

    public RestrictedPathPolicy(File... dirs) {
        if (dirs == null) throw new IllegalArgumentException("dirs is null");
        this.dirs = dirs.clone();
    }

    /**
     * /tts playAudio 的体积上限目录集：共享存储的语音/缓存目录、私有回退目录与 App cache。
     * voice.js 的落盘根随 /sdcard 可写性在共享与私有之间切换，两边都要覆盖。
     */
    public static RestrictedPathPolicy forVoiceAudio(String sharedRoot, String filesRoot, String cacheRoot) {
        List<File> dirs = new ArrayList<File>();
        if (sharedRoot != null && !sharedRoot.isEmpty()) {
            File shared = new File(sharedRoot);
            dirs.add(new File(shared, "DeepSeekHarness/tmp-voice"));
            dirs.add(new File(shared, "DeepSeekHarness/tmp"));
            dirs.add(new File(shared, "DeepSeekHarness/shares"));
            dirs.add(new File(shared, "DeepSeekHarness/attachments"));
            dirs.add(new File(shared, "DeepSeekHarness/cache"));
        }
        if (filesRoot != null && !filesRoot.isEmpty()) {
            File files = new File(filesRoot);
            dirs.add(new File(files, "tmp-voice"));
            dirs.add(new File(files, "tmp"));
            dirs.add(new File(files, "payload/dshhome/attachments"));
            dirs.add(new File(files, "payload/dshhome/tmp"));
        }
        if (cacheRoot != null && !cacheRoot.isEmpty()) dirs.add(new File(cacheRoot));
        return new RestrictedPathPolicy(dirs.toArray(new File[dirs.size()]));
    }

    /** /localstt 录音白名单：dshhome/tmp、附件、共享临时目录与 App cache。 */
    public static RestrictedPathPolicy forLocalSttAudio(File sharedRoot, File filesRoot, File cacheRoot) {
        List<File> dirs = new ArrayList<File>();
        if (filesRoot != null) {
            dirs.add(new File(filesRoot, "payload/dshhome/tmp"));
            dirs.add(new File(filesRoot, "payload/dshhome/attachments"));
        }
        if (cacheRoot != null) dirs.add(cacheRoot);
        if (sharedRoot != null) {
            dirs.add(new File(sharedRoot, "DeepSeekHarness/tmp"));
            dirs.add(new File(sharedRoot, "DeepSeekHarness/shares"));
            dirs.add(new File(sharedRoot, "DeepSeekHarness/attachments"));
        }
        return new RestrictedPathPolicy(dirs.toArray(new File[dirs.size()]));
    }

    /** /localstt 模型与词表白名单：只放 dshhome/voice-models。 */
    public static RestrictedPathPolicy forLocalSttModels(File filesRoot) {
        if (filesRoot == null) return new RestrictedPathPolicy();
        return new RestrictedPathPolicy(new File(filesRoot, "payload/dshhome/voice-models"));
    }

    /** 校验通过返回真实绝对路径；不存在、非普通文件或不在白名单内返回 null。 */
    public String check(String rawPath) {
        if (rawPath == null) return null;
        String raw = rawPath.trim();
        if (raw.isEmpty() || raw.indexOf('\0') >= 0 || !raw.startsWith("/")) return null;
        File target = new File(raw);
        if (!target.isFile()) return null;
        String canonical;
        try {
            canonical = target.getCanonicalPath();
        } catch (IOException bad) {
            return null;
        }
        for (int i = 0; i < dirs.length; i++) {
            File dir = dirs[i];
            if (dir == null) continue;
            String root;
            try {
                root = dir.getCanonicalPath();
            } catch (IOException bad) {
                continue;
            }
            if (canonical.startsWith(root + File.separator)) return canonical;
        }
        return null;
    }
}

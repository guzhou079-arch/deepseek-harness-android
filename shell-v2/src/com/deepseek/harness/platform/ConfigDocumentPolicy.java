package com.deepseek.harness.platform;

import java.io.File;

/**
 * 允许在 App 内直接编辑的配置文档（纯判断，便于单测）。
 *
 * 设置页的「打开配置文件」拿到的是 dshhome 里的补丁文件，位于 App 私有目录。
 * 私有目录既过不了共享文件白名单，也没有外部编辑器能把改动写回去，
 * 所以这两类文档由壳自己的编辑器接住，不交给系统。
 */
public final class ConfigDocumentPolicy {

    private ConfigDocumentPolicy() {
    }

    /**
     * dshhome 里允许在 App 内编辑的文档：根补丁与 profiles/<name>/cordis.patch.yml。
     *
     * @param absPath App 给的绝对路径
     * @param filesDir App 的 filesDir；dshhome 固定在其下 payload/dshhome
     */
    public static boolean isConfigDocument(String absPath, String filesDir) {
        try {
            if (absPath == null || absPath.isEmpty() || filesDir == null || filesDir.isEmpty()) return false;
            String root = new File(new File(filesDir), "payload/dshhome").getCanonicalPath();
            String path = new File(absPath).getCanonicalPath();
            if (!path.startsWith(root + "/")) return false;
            String rel = path.substring(root.length() + 1);
            if ("cordis.patch.yml".equals(rel)) return true;
            String[] parts = rel.split("/");
            return parts.length == 3 && "profiles".equals(parts[0])
                    && "cordis.patch.yml".equals(parts[2])
                    && parts[1].matches("[A-Za-z0-9._-]+");
        } catch (Throwable ignored) {
            return false;
        }
    }
}

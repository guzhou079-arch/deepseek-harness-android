package com.deepseek.harness.web;

import java.util.Locale;

/**
 * 附件选择器的 accept 类型判定（纯 Java，可单测）。
 * 只有「要的是图片」时才值得在系统文件选择器前多给一个「拍照」入口；
 * accept 为空、通配、image 或图片扩展名都按图片处理，其它类型保持直接文件选择。
 */
public final class FileChooserAcceptPolicy {

    private FileChooserAcceptPolicy() {}

    public static boolean wantsImage(String[] acceptTypes) {
        if (acceptTypes == null || acceptTypes.length == 0) return true;
        for (int i = 0; i < acceptTypes.length; i++) {
            String raw = acceptTypes[i];
            String s = raw == null ? "" : raw.trim().toLowerCase(Locale.US);
            if (s.isEmpty() || s.equals("*/*") || s.contains("image")) return true;
            if (s.contains(".jpg") || s.contains(".jpeg") || s.contains(".png")
                    || s.contains(".heic") || s.contains(".webp") || s.contains(".gif")
                    || s.contains(".bmp")) return true;
        }
        return false;
    }
}

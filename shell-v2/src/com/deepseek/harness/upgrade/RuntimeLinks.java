package com.deepseek.harness.upgrade;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/**
 * 应用 runtime/lib/LINKS.txt 里的 soname 软链（旧壳 applyLinks 的等价位）。
 *
 * payload.zip 不保留硬链/软链，node 与各 .so 依赖 runtime/lib 下的 soname 名。
 * 不补链会以「CANNOT LINK EXECUTABLE … libz.so.1 not found」这类看不懂的运行时错误炸掉。
 * 这里放在每一代的 gen 目录里生成，换代互不污染；优先 symlink（相对目标，目录可整体搬），
 * 失败退化为复制。
 */
public final class RuntimeLinks {

    public static final class Result {
        public int linked = 0;
        public int copied = 0;
        public int skipped = 0;
        public final List<String> notes = new ArrayList<String>();
    }

    private RuntimeLinks() {}

    public static Result apply(File genDir, LinkOps links) throws IOException {
        Result r = new Result();
        File lib = new File(genDir, "runtime/lib");
        File list = new File(lib, "LINKS.txt");
        if (!list.isFile()) return r;
        String text = UpgradeFiles.readText(list);
        String[] lines = text.split("\n");
        for (String raw : lines) {
            String line = raw.trim();
            if (line.isEmpty() || line.startsWith("#")) continue;
            String[] parts = line.split("\\s+");
            if (parts.length < 2) {
                r.skipped++;
                continue;
            }
            String linkName = parts[0].trim();
            String target = parts[1].trim();
            if (!simpleName(linkName) || !simpleName(target)) {
                r.notes.add("bad LINKS entry ignored: " + line);
                r.skipped++;
                continue;
            }
            File link = new File(lib, linkName);
            File src = new File(lib, target);
            if (link.exists() || (!src.isFile() && !src.exists())) {
                r.skipped++;
                continue;
            }
            boolean made = false;
            if (links != null) {
                try {
                    made = links.createSymlink(link, target);
                } catch (Throwable ignored) {
                    made = false;
                }
            }
            if (made) {
                r.linked++;
            } else {
                if (!src.exists()) {
                    r.skipped++;
                    continue;
                }
                UpgradeFiles.copyFile(src, link);
                r.copied++;
            }
        }
        return r;
    }

    private static boolean simpleName(String s) {
        return s != null && !s.isEmpty() && s.indexOf('/') < 0 && s.indexOf('\\') < 0
                && !s.equals(".") && !s.equals("..") && s.indexOf("..") < 0;
    }
}

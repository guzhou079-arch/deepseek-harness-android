package com.deepseek.harness.upgrade;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.List;

/**
 * profile 里「指向内核包」的软链修复。
 *
 * 背景：插件在 profiles/web 下按裸名解析内核包，内核包只在 dshroot 里；旧壳每次启动前按
 * PROFILE-KERNEL-LINKS.txt 补软链，链指向旧的 payload/dshroot。换成 generation 布局后，
 * 旧链会指到旧代的 dshroot（混代解析）或悬空 —— 所以每次换代前后都要：
 *   1. 清掉指向旧代/悬空/已退役的链；
 *   2. 按清单重新链到当前代 <gen>/dshroot 下的包。
 */
public final class ProfileLinkRepair {

    private static final String NESTED_KERNEL_PKGS =
            "dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai";

    private ProfileLinkRepair() {}

    public static final class Result {
        public int created = 0;
        public int relinked = 0;
        public int pruned = 0;
        public final List<String> notes = new ArrayList<String>();
    }

    public static Result repair(File dshHome, File genDir, LinkOps links) {
        Result r = new Result();
        if (dshHome == null || genDir == null || links == null) return r;
        pruneStale(dshHome, genDir, links, r);
        ensureFromList(dshHome, genDir, links, r);
        return r;
    }

    public static void pruneStale(File dshHome, File genDir, LinkOps links, Result r) {
        File profiles = new File(dshHome, "profiles");
        File[] ps = profiles.listFiles();
        if (ps == null) return;
        String current = genDir.getAbsolutePath();
        for (File prof : ps) {
            File nm = new File(prof, "node_modules");
            if (!nm.isDirectory() || links.isSymlink(nm)) continue;
            pruneUnder(nm, current, links, r, 0);
        }
    }

    private static void pruneUnder(File dir, String currentGen, LinkOps links, Result r, int depth) {
        if (depth > 12) return;
        File[] kids = dir.listFiles();
        if (kids == null) return;
        for (File f : kids) {
            if (links.isSymlink(f)) {
                String name = f.getName();
                boolean retired = "dsh-credentials".equals(name) || "dsh-tools".equals(name);
                String target = links.readLink(f);
                boolean broken = links.isBrokenSymlink(f);
                boolean intoPayload = target != null
                        && (target.contains("/payload/dshroot/") || target.contains("/payload/gen/"));
                boolean pointsToCurrent = target != null && (target.equals(currentGen)
                        || target.startsWith(currentGen + File.separator));
                if (retired || broken || (intoPayload && !pointsToCurrent)) {
                    if (links.deleteLink(f)) r.pruned++;
                }
                continue;
            }
            if (f.isDirectory()) pruneUnder(f, currentGen, links, r, depth + 1);
        }
    }

    public static void ensureFromList(File dshHome, File genDir, LinkOps links, Result r) {
        File list = new File(dshHome, "profiles/web/PROFILE-KERNEL-LINKS.txt");
        File kernel = new File(genDir, NESTED_KERNEL_PKGS);
        File prof = new File(dshHome, "profiles/web/node_modules/@deepseek-ai");
        if (!list.isFile() || !kernel.isDirectory()) {
            r.notes.add("kernel links skipped: list=" + list.isFile() + " kernel=" + kernel.isDirectory());
            return;
        }
        if (!prof.isDirectory() && !prof.mkdirs()) {
            r.notes.add("kernel links skipped: cannot create " + prof);
            return;
        }
        BufferedReader reader = null;
        try {
            reader = new BufferedReader(new InputStreamReader(new FileInputStream(list), "UTF-8"));
            String line;
            while ((line = reader.readLine()) != null) {
                line = line.trim();
                if (line.isEmpty() || line.startsWith("#")) continue;
                if (line.indexOf('/') >= 0 || line.indexOf('\\') >= 0 || line.contains("..")) {
                    r.notes.add("bad kernel link entry ignored: " + line);
                    continue;
                }
                File src = new File(kernel, line);
                if (!src.isDirectory()) {
                    r.notes.add("kernel package missing for link: " + line);
                    continue;
                }
                File dst = new File(prof, line);
                String expected = src.getAbsolutePath();
                if (links.isSymlink(dst)) {
                    String target = links.readLink(dst);
                    if (expected.equals(target)) continue;
                    if (!links.deleteLink(dst)) {
                        r.notes.add("cannot replace link: " + line);
                        continue;
                    }
                    if (links.createSymlink(dst, expected)) r.relinked++;
                } else if (!dst.exists()) {
                    if (links.createSymlink(dst, expected)) r.created++;
                }
            }
        } catch (IOException e) {
            r.notes.add("kernel links read failed: " + e.getMessage());
        } finally {
            try { if (reader != null) reader.close(); } catch (Throwable ignored) {}
        }
    }
}

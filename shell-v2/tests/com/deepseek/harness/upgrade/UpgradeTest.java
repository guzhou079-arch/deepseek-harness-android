package com.deepseek.harness.upgrade;

import com.deepseek.harness.bridge.MiniJson;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * t068 纯逻辑测试（proot JDK17）：在隔离临时目录里造 payload.zip 与 dshhome 夹具，
 * 覆盖升级、热启动跳过、回滚、profile 迁移与失败回滚、数据完整性、坏包拒绝。
 * 不碰真实 files/payload 运行树。
 */
public final class UpgradeTest {

    private static int checks = 0;
    private static int failures = 0;

    private static void check(String name, boolean ok) {
        checks++;
        if (ok) System.out.println("ok   " + name);
        else { failures++; System.out.println("FAIL " + name); }
    }

    private static void eq(String name, Object actual, Object expected) {
        check(name + " (got=" + actual + ", want=" + expected + ")",
                actual == null ? expected == null : actual.equals(expected));
    }

    private static final class Payload {
        String generation;
        String kernelVersion = "0.3.0-rc.2";
        int layoutVersion = 2;
        final LinkedHashMap<String, byte[]> files = new LinkedHashMap<String, byte[]>();
        final List<String> managed = new ArrayList<String>();
        final List<String> executables = new ArrayList<String>();

        Payload(String generation) {
            this.generation = generation;
        }

        Payload add(String path, String content) {
            return add(path, content.getBytes(utf8()));
        }

        Payload add(String path, byte[] content) {
            files.put(path, content);
            return this;
        }

        Payload managed(String... prefixes) {
            managed.addAll(Arrays.asList(prefixes));
            return this;
        }

        Payload exec(String path) {
            executables.add(path);
            return this;
        }

        byte[] manifestBytes() {
            Map<String, PayloadManifest.FileEntry> entries = new LinkedHashMap<String, PayloadManifest.FileEntry>();
            for (Map.Entry<String, byte[]> e : files.entrySet()) {
                entries.put(e.getKey(), new PayloadManifest.FileEntry(e.getKey(),
                        UpgradeFiles.sha256Hex(e.getValue()), e.getValue().length,
                        executables.contains(e.getKey())));
            }
            PayloadManifest m = new PayloadManifest(1, generation, kernelVersion, layoutVersion,
                    "2026-12-16T00:00:00Z", managed, executables, entries);
            return m.toJson().getBytes(utf8());
        }

        byte[] zip() {
            return zipWith(manifestBytes(), files, true);
        }
    }

    private static byte[] zipWith(byte[] manifestBytes, LinkedHashMap<String, byte[]> files, boolean manifestFirst) {
        try {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            ZipOutputStream zos = new ZipOutputStream(bos);
            if (manifestFirst) put(zos, PayloadManifest.FILE_NAME, manifestBytes);
            for (Map.Entry<String, byte[]> e : files.entrySet()) put(zos, e.getKey(), e.getValue());
            if (!manifestFirst) put(zos, PayloadManifest.FILE_NAME, manifestBytes);
            zos.close();
            return bos.toByteArray();
        } catch (IOException e) {
            throw new RuntimeException(e);
        }
    }

    private static void put(ZipOutputStream zos, String name, byte[] data) throws IOException {
        ZipEntry e = new ZipEntry(name);
        e.setTime(0L);
        zos.putNextEntry(e);
        zos.write(data);
        zos.closeEntry();
    }

    private static PayloadInstaller.Source source(final byte[] zip) {
        return new PayloadInstaller.Source() {
            public InputStream open() {
                return new ByteArrayInputStream(zip);
            }
        };
    }

    private static LinkOps jdkLinks() {
        return new LinkOps() {
            public boolean isSymlink(File f) {
                return Files.isSymbolicLink(f.toPath());
            }

            public boolean isBrokenSymlink(File f) {
                return isSymlink(f) && !Files.exists(f.toPath());
            }

            public String readLink(File f) {
                try {
                    return Files.readSymbolicLink(f.toPath()).toString();
                } catch (Throwable t) {
                    return null;
                }
            }

            public boolean createSymlink(File link, String target) {
                try {
                    File parent = link.getParentFile();
                    if (parent != null) parent.mkdirs();
                    Files.createSymbolicLink(link.toPath(), Paths.get(target));
                    return true;
                } catch (Throwable t) {
                    return false;
                }
            }

            public boolean deleteLink(File f) {
                try {
                    return Files.deleteIfExists(f.toPath());
                } catch (Throwable t) {
                    return false;
                }
            }
        };
    }

    private static java.nio.charset.Charset utf8() {
        return java.nio.charset.StandardCharsets.UTF_8;
    }

    private static String utf8(byte[] b) {
        try { return new String(b, "UTF-8"); }
        catch (Exception e) { throw new IllegalStateException(e); }
    }

    private static void write(File f, String text) throws IOException {
        UpgradeFiles.writeTextAtomic(f, text);
    }

    private static String read(File f) throws IOException {
        return UpgradeFiles.readText(f);
    }

    private static Payload fullPayload(String gen, String kernel) {
        Payload p = new Payload(gen);
        p.kernelVersion = kernel;
        p.add("runtime/bin/node", "#!/bin/sh\necho node-" + kernel + "\n").exec("runtime/bin/node");
        p.add("runtime/lib/libdemo.so.1.2.3", "fake-lib-" + kernel + "\n");
        p.add("runtime/lib/LINKS.txt", "# soname links\nlibdemo.so.1\tlibdemo.so.1.2.3\n");
        p.add("bin/bash", "#!/bin/sh\necho bash\n").exec("bin/bash");
        p.add("dshroot/REVISION", kernel + "\n");
        p.add("dshroot/lib/node_modules/@deepseek-ai/dsh/package.json",
                "{\"name\":\"@deepseek-ai/dsh\",\"version\":\"" + kernel + "\"}\n");
        p.add("dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-tools/package.json",
                "{\"name\":\"@deepseek-ai/dsh-tools\",\"version\":\"" + kernel + "\"}\n");
        p.add("dshhome/settings.yaml", "# ship template settings\nmodel: ship-default\n");
        p.add("dshhome/.credentials.yaml", "# ship template credentials\n");
        p.add("dshhome/profiles/web/package.json",
                "{\n  \"name\": \"dsh-profile-web\",\n  \"dependencies\": {\"dsh-ppt\": \"^0.13.0\"},\n"
                        + "  \"dsh\": {\"profile\": {\"bundles\": [\"@deepseek-ai/dsh-base\", \"@deepseek-ai/dsh-web-app\"]}}\n}\n");
        p.add("dshhome/profiles/web/cordis.patch.yml", "# ship patch template\n- id: template\n  disabled: true\n");
        p.add("dshhome/tools/doctor.mjs", "// ship doctor " + kernel + "\n");
        p.add("dshhome/tools/lib/helper.mjs", "// ship helper " + kernel + "\n");
        p.add("dshhome/profiles/web/PROFILE-KERNEL-LINKS.txt", "# comment\ndsh-tools\n");
        p.add("dshhome/profiles/web/node_modules/official-pkg/package.json",
                "{\"name\":\"official-pkg\",\"version\":\"" + kernel + "\"}\n");
        p.add("dshhome/profiles/web/node_modules/@deepseek-ai/dsh-office-kit/package.json",
                "{\"name\":\"@deepseek-ai/dsh-office-kit\",\"version\":\"0.1.0\"}\n");
        p.managed("dshhome/skills/", "dshhome/tools/", "dshhome/profiles/web/node_modules/",
                "dshhome/profiles/web/PROFILE-KERNEL-LINKS.txt", "dshhome/profiles/web/package.json",
                "dshhome/profiles/web/cordis.patch.yml", "dshhome/cordis.patch.yml");
        return p;
    }

    private static void seedUserData(File filesDir) throws IOException {
        File home = new File(filesDir, "payload/dshhome");
        write(new File(home, "settings.yaml"), "model: my-model\napiKey: user-secret\n");
        write(new File(home, ".credentials.yaml"), "credentials: keep-me\n");
        write(new File(home, "sessions/s1.jsonl"), "{\"session\":\"keep\"}\n");
        write(new File(home, "sessions/s2.jsonl.bak"), "backup-session\n");
        write(new File(home, "storages/state.json"), "{\"storage\":\"keep\"}\n");
        write(new File(home, "profiles/web/cordis.patch.yml"), "# user patch\n- id: user-row\n  disabled: false\n");
        write(new File(home, "profiles/web/package.json"),
                "{\n  \"name\": \"dsh-profile-web\",\n"
                        + "  \"dependencies\": {\"my-plugin\": \"1.0.0\", \"@deepseek-ai/dsh-experimental-agent-team-profile\": \"0.1.0\"},\n"
                        + "  \"dsh\": {\"profile\": {\"bundles\": [\"my-plugin\", \"@deepseek-ai/dsh-experimental-agent-team-profile\"]}}\n}\n");
        write(new File(home, "profiles/web/node_modules/my-plugin/package.json"),
                "{\"name\":\"my-plugin\",\"version\":\"1.0.0\"}\n");
        write(new File(home, "tools/doctor.mjs"), "// old doctor\n");
        write(new File(home, "tools/lib/helper.mjs"), "// old helper\n");
        write(new File(home, "tools/mine.mjs"), "// user tool\n");
        write(new File(home, "profiles/web/node_modules/@deepseek-ai/dsh-office-kit/package.json"),
                "{\"name\":\"@deepseek-ai/dsh-office-kit\",\"version\":\"0.1.0-old\"}\n");
        // 旧壳留下的、指向 legacy payload/dshroot 的链（换 generation 后应被清掉再重链）
        File oldTarget = new File(filesDir, "payload/dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-tools");
        File link = new File(home, "profiles/web/node_modules/@deepseek-ai/dsh-tools");
        link.getParentFile().mkdirs();
        Files.createSymbolicLink(link.toPath(), oldTarget.toPath());
        File retired = new File(home, "profiles/web/node_modules/@deepseek-ai/dsh-credentials");
        Files.createSymbolicLink(retired.toPath(), oldTarget.toPath());
    }

    public static void main(String[] args) throws Exception {
        File root = new File(args.length > 0 ? args[0]
                : "/data/user/0/com.deepseek.harness/files/tmp/forge-t068/upgrade-test");
        UpgradeFiles.deleteRecursive(root);
        if (!root.mkdirs()) throw new IOException("cannot create " + root);

        File filesDir = new File(root, "files-a");
        PayloadLayout layout = new PayloadLayout(filesDir);
        UpgradeStateStore state = new UpgradeStateStore(layout.shellDir());
        UpgradeCoordinator coord = new UpgradeCoordinator(layout, state, jdkLinks());
        seedUserData(filesDir);

        // ---- 1. 首次升级：解包、校验、迁移、overlay、指针 ----
        Payload p1 = fullPayload("gen-1", "0.3.0-rc.2");
        byte[] zip1 = p1.zip();
        UpgradeCoordinator.PrepareResult pr1 = coord.prepare(source(zip1));
        eq("first prepare outcome", pr1.outcome, PayloadInstaller.Outcome.INSTALLED);
        eq("first prepare generation", pr1.generation, "gen-1");
        eq("first prepare changed", Boolean.valueOf(pr1.changedGeneration), Boolean.TRUE);
        check("gen-1 dir exists", layout.genDir("gen-1").isDirectory());
        check("gen-1 complete marker", new File(layout.genDir("gen-1"), ".complete").isFile());
        check("gen-1 manifest copy", new File(layout.genDir("gen-1"), PayloadManifest.FILE_NAME).isFile());
        check("current pointer -> gen-1", "gen-1".equals(layout.readPointer().generation));
        eq("profile-version = 3", read(new File(layout.dshHome(), ".profile-version")).trim(), "3");
        eq("node executable bit", Boolean.valueOf(new File(layout.genDir("gen-1"), "runtime/bin/node").canExecute()), Boolean.TRUE);
        File demoLink = new File(layout.genDir("gen-1"), "runtime/lib/libdemo.so.1");
        check("runtime soname link created", demoLink.exists());
        eq("runtime soname link resolves", read(demoLink), "fake-lib-0.3.0-rc.2\n");

        File home = layout.dshHome();
        eq("user settings preserved", read(new File(home, "settings.yaml")), "model: my-model\napiKey: user-secret\n");
        eq("credentials preserved", read(new File(home, ".credentials.yaml")), "credentials: keep-me\n");
        eq("session preserved", read(new File(home, "sessions/s1.jsonl")), "{\"session\":\"keep\"}\n");
        eq("storage preserved", read(new File(home, "storages/state.json")), "{\"storage\":\"keep\"}\n");
        eq("user patch preserved", read(new File(home, "profiles/web/cordis.patch.yml")), "# user patch\n- id: user-row\n  disabled: false\n");
        eq("user plugin preserved", read(new File(home, "profiles/web/node_modules/my-plugin/package.json")),
                "{\"name\":\"my-plugin\",\"version\":\"1.0.0\"}\n");

        Map<String, Object> pkg = MiniJson.parseObject(read(new File(home, "profiles/web/package.json")));
        @SuppressWarnings("unchecked")
        Map<String, Object> deps = (Map<String, Object>) pkg.get("dependencies");
        @SuppressWarnings("unchecked")
        Map<String, Object> dsh = (Map<String, Object>) pkg.get("dsh");
        @SuppressWarnings("unchecked")
        Map<String, Object> prof = (Map<String, Object>) dsh.get("profile");
        @SuppressWarnings("unchecked")
        List<Object> bundles = (List<Object>) prof.get("bundles");
        check("user plugin dep kept", deps.containsKey("my-plugin"));
        check("ship dep present", deps.containsKey("dsh-ppt"));
        check("retired bundle removed", !bundles.contains("@deepseek-ai/dsh-experimental-agent-team-profile"));
        check("retired dep removed", !deps.containsKey("@deepseek-ai/dsh-experimental-agent-team-profile"));
        check("user bundle kept", bundles.contains("my-plugin"));
        check("ship bundle kept", bundles.contains("@deepseek-ai/dsh-web-app"));

        check("selfmade office-kit moved out",
                !new File(home, "profiles/web/node_modules/@deepseek-ai/dsh-office-kit").exists());
        check("office-kit backup exists",
                new File(home, "profiles/web/dsh-office-kit.bak-before-030/package.json").isFile());
        File link = new File(home, "profiles/web/node_modules/@deepseek-ai/dsh-tools");
        String kernelLinkTail = "dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-tools";
        check("dsh-tools relinked to current gen",
                jdkLinks().readLink(link) != null && jdkLinks().readLink(link).contains("/gen/gen-1/" + kernelLinkTail));
        eq("dsh-tools link resolves to gen-1 kernel pkg",
                read(new File(link, "package.json")),
                "{\"name\":\"@deepseek-ai/dsh-tools\",\"version\":\"0.3.0-rc.2\"}\n");
        check("retired dsh-credentials link removed",
                !new File(home, "profiles/web/node_modules/@deepseek-ai/dsh-credentials").exists());
        eq("ship official pkg applied", read(new File(home, "profiles/web/node_modules/official-pkg/package.json")),
                "{\"name\":\"official-pkg\",\"version\":\"0.3.0-rc.2\"}\n");
        eq("managed tools/doctor.mjs overwritten with ship version",
                read(new File(home, "tools/doctor.mjs")), "// ship doctor 0.3.0-rc.2\n");
        eq("managed tools/lib/helper.mjs overwritten with ship version",
                read(new File(home, "tools/lib/helper.mjs")), "// ship helper 0.3.0-rc.2\n");
        eq("user file under tools/ preserved", read(new File(home, "tools/mine.mjs")), "// user tool\n");

        check("markReady ok", coord.markReady());
        check("known-good marker written", new File(layout.genDir("gen-1"), ".known-good").isFile());

        // ---- 2. 同代热启动：跳过解包/overlay/迁移 ----
        int backupsBefore = layout.backupRoot().listFiles() == null ? 0 : layout.backupRoot().listFiles().length;
        UpgradeCoordinator.PrepareResult prHot = coord.prepare(source(zip1));
        eq("hot start outcome", prHot.outcome, PayloadInstaller.Outcome.SKIPPED);
        eq("hot start changed", Boolean.valueOf(prHot.changedGeneration), Boolean.FALSE);
        check("hot start note", prHot.notes.toString().contains("hot start"));
        check("hot start takes fast path (no manifest JSON parse)", prHot.notes.toString().contains("hot start (fast)"));
        int backupsAfter = layout.backupRoot().listFiles() == null ? 0 : layout.backupRoot().listFiles().length;
        eq("hot start creates no backup", Integer.valueOf(backupsAfter), Integer.valueOf(backupsBefore));
        check("hot start keeps known-good", new File(layout.genDir("gen-1"), ".known-good").isFile());
        eq("hot start leaves profile-version", read(new File(home, ".profile-version")).trim(), "3");

        // ---- 3. 升级到 gen-2，未 markReady 就熔断 -> 自动回滚 ----
        Payload p2 = fullPayload("gen-2", "0.3.0-rc.3");
        p2.add("dshhome/profiles/web/node_modules/official-pkg/new-v2-only.txt", "v2 only\n");
        p2.add("dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-tools/package.json",
                "{\"name\":\"@deepseek-ai/dsh-tools\",\"version\":\"0.3.0-rc.3\"}\n");
        byte[] zip2 = p2.zip();
        UpgradeCoordinator.PrepareResult pr2 = coord.prepare(source(zip2));
        eq("gen-2 prepare outcome", pr2.outcome, PayloadInstaller.Outcome.INSTALLED);
        eq("gen-2 pointer", "gen-2".equals(layout.readPointer().generation) ? "gen-2" : layout.readPointer().generation, "gen-2");
        eq("gen-2 previousGeneration", layout.readPointer().previousGeneration, "gen-1");
        check("gen-1 kept on disk", layout.genDir("gen-1").isDirectory());
        eq("gen-2 official pkg applied", read(new File(home, "profiles/web/node_modules/official-pkg/package.json")),
                "{\"name\":\"official-pkg\",\"version\":\"0.3.0-rc.3\"}\n");
        check("gen-2 only file applied", new File(home, "profiles/web/node_modules/official-pkg/new-v2-only.txt").isFile());
        check("gen-2 kernel relink",
                jdkLinks().readLink(link) != null && jdkLinks().readLink(link).contains("/gen/gen-2/" + kernelLinkTail));
        check("gen-2 not known-good yet", !new File(layout.genDir("gen-2"), ".known-good").isFile());
        check("rollback candidate available", coord.hasRollbackCandidate(true));

        check("auto rollback to known-good succeeds", coord.rollbackToPrevious(true, "engine fuse"));
        eq("rollback pointer -> gen-1", layout.readPointer().generation, "gen-1");
        check("gen-2 marked failed", new File(layout.genDir("gen-2"), ".failed").isFile());
        check("gen-2 known-good removed", !new File(layout.genDir("gen-2"), ".known-good").isFile());
        eq("rollback restores official pkg", read(new File(home, "profiles/web/node_modules/official-pkg/package.json")),
                "{\"name\":\"official-pkg\",\"version\":\"0.3.0-rc.2\"}\n");
        check("rollback removes gen-2-only file", !new File(home, "profiles/web/node_modules/official-pkg/new-v2-only.txt").exists());
        eq("rollback keeps user settings", read(new File(home, "settings.yaml")), "model: my-model\napiKey: user-secret\n");
        eq("rollback keeps session", read(new File(home, "sessions/s1.jsonl")), "{\"session\":\"keep\"}\n");
        eq("rollback restores profile-version", read(new File(home, ".profile-version")).trim(), "3");
        check("rollback relinks kernel",
                jdkLinks().readLink(link) != null && jdkLinks().readLink(link).contains("/gen/gen-1/" + kernelLinkTail));
        check("gen-1 still known-good", new File(layout.genDir("gen-1"), ".known-good").isFile());

        // 回滚后同一个失败包再冷启动：不能自动把 gen-2 又切回来
        UpgradeCoordinator.PrepareResult prBlocked = coord.prepare(source(zip2));
        eq("blocked generation stays on old", prBlocked.generation, "gen-1");
        eq("blocked prepare outcome", prBlocked.outcome, PayloadInstaller.Outcome.SKIPPED);
        check("blocked prepare note", prBlocked.notes.toString().contains("blocked"));
        eq("blocked prepare keeps pointer", layout.readPointer().generation, "gen-1");

        // markReady on gen-1 后清理失败代，最多 2 代
        check("markReady after rollback", coord.markReady());
        check("failed gen-2 pruned", !layout.genDir("gen-2").exists());
        eq("generation count after rollback", Integer.valueOf(layout.listGenerations().size()), Integer.valueOf(1));
        check("no auto rollback candidate after prune", !coord.hasRollbackCandidate(true));

        // ---- 4. 连续升级两代，保留上限 2 代 ----
        Payload p3 = fullPayload("gen-3", "0.3.0-rc.4");
        coord.prepare(source(p3.zip()));
        coord.markReady();
        eq("gens after gen-3", Integer.valueOf(layout.listGenerations().size()), Integer.valueOf(2));
        check("gen-1 kept as previous", layout.genDir("gen-1").isDirectory());
        Payload p4 = fullPayload("gen-4", "0.3.0-rc.5");
        coord.prepare(source(p4.zip()));
        coord.markReady();
        eq("gens after gen-4", Integer.valueOf(layout.listGenerations().size()), Integer.valueOf(2));
        check("gen-4 current", layout.genDir("gen-4").isDirectory());
        check("gen-3 kept as previous", layout.genDir("gen-3").isDirectory());
        check("gen-1 pruned", !layout.genDir("gen-1").exists());
        check("gen-2 pruned earlier", !layout.genDir("gen-2").exists());

        // ---- 5. profile-version 已到表尾时无新迁移 ----
        ProfileMigrator idle = ProfileMigrator.standard(home, layout.payloadRoot(), "gen-4",
                layout.genDir("gen-4"), layout.backupRoot(), jdkLinks());
        ProfileMigrator.Result idleResult = idle.migrate();
        check("idempotent migration no change", !idleResult.changed);
        eq("idempotent migration keeps version", Integer.valueOf(idle.readVersion()), Integer.valueOf(3));

        // ---- 6. 迁移失败回滚（自定义失败步骤） ----
        File failFiles = new File(root, "files-fail");
        File failHome = new File(failFiles, "payload/dshhome");
        write(new File(failHome, "profiles/web/package.json"), "{\"name\":\"keep\"}\n");
        write(new File(failHome, "marker.txt"), "before\n");
        List<ProfileMigrator.Migration> failing = new ArrayList<ProfileMigrator.Migration>();
        failing.add(new ProfileMigrator.Migration() {
            public int version() { return 1; }
            public String id() { return "step-one"; }
            public String description() { return "test step one"; }
            public void apply(ProfileMigrator.Context ctx) throws Exception {
                ctx.journal.writeText(new File(ctx.dshHome, "marker.txt"), "after\n");
                ctx.journal.writeText(new File(ctx.dshHome, "created-by-migration.txt"), "new\n");
            }
        });
        failing.add(new ProfileMigrator.Migration() {
            public int version() { return 2; }
            public String id() { return "step-boom"; }
            public String description() { return "test step two fails"; }
            public void apply(ProfileMigrator.Context ctx) throws Exception {
                ctx.journal.writeText(new File(ctx.dshHome, "marker.txt"), "after2\n");
                throw new IllegalStateException("boom");
            }
        });
        ProfileMigrator failingMig = new ProfileMigrator(failHome, new File(failFiles, "payload"),
                "gen-fail", new File(failFiles, "payload/gen/gen-fail"), new File(failFiles, "backup"),
                failing, jdkLinks());
        boolean threw = false;
        ProfileMigrator.Failure caught = null;
        try {
            failingMig.migrate();
        } catch (ProfileMigrator.Failure f) {
            threw = true;
            caught = f;
        }
        check("failing migration throws", threw);
        if (caught != null) {
            check("failure rolledBack flag", caught.rolledBack);
            check("failure backupDir exists", caught.backupDir != null && caught.backupDir.isDirectory());
            eq("failure step id", caught.stepId, "step-boom");
        }
        eq("failed migration restores marker", read(new File(failHome, "marker.txt")), "before\n");
        check("failed migration deletes created file", !new File(failHome, "created-by-migration.txt").exists());
        check("failed migration keeps profile-version absent", !new File(failHome, ".profile-version").exists());

        // 迁移成功后 commit 了 journal，可跨进程恢复
        List<ProfileMigrator.Migration> oneStep = new ArrayList<ProfileMigrator.Migration>();
        oneStep.add(new ProfileMigrator.Migration() {
            public int version() { return 1; }
            public String id() { return "step-one"; }
            public String description() { return "test step one"; }
            public void apply(ProfileMigrator.Context ctx) throws Exception {
                ctx.journal.writeText(new File(ctx.dshHome, "marker.txt"), "committed\n");
            }
        });
        ProfileMigrator okMig = new ProfileMigrator(failHome, new File(failFiles, "payload"),
                "gen-ok", new File(failFiles, "payload/gen/gen-ok"), new File(failFiles, "backup"),
                oneStep, jdkLinks());
        ProfileMigrator.Result okRes = okMig.migrate();
        check("one-step migration changed", okRes.changed);
        eq("one-step version file", read(new File(failHome, ".profile-version")).trim(), "1");
        check("one-step journal exists", FileJournal.hasJournal(okRes.backupDir));
        int restored = ProfileMigrator.restoreBackup(okRes.backupDir, failHome);
        check("restore from committed backup works", restored >= 2);
        eq("restore committed restores marker", read(new File(failHome, "marker.txt")), "before\n");
        check("restore committed removes version file", !new File(failHome, ".profile-version").exists());

        // 损坏的 .profile-version 必须失败而不是重跑迁移
        write(new File(failHome, ".profile-version"), "not-a-number\n");
        boolean corruptThrew = false;
        try {
            okMig.migrate();
        } catch (ProfileMigrator.Failure f) {
            corruptThrew = true;
        }
        check("corrupt profile-version fails", corruptThrew);
        eq("corrupt version not overwritten", read(new File(failHome, ".profile-version")), "not-a-number\n");

        // ---- 7. 坏包拒绝：哈希不符 / 清单不在首位 / 未列文件 / 缺文件 ----
        File badFiles = new File(root, "files-bad");
        PayloadLayout badLayout = new PayloadLayout(badFiles);
        seedUserData(badFiles);
        UpgradeCoordinator badCoord = new UpgradeCoordinator(badLayout,
                new UpgradeStateStore(badLayout.shellDir()), jdkLinks());
        String beforeSettings = read(new File(badLayout.dshHome(), "settings.yaml"));

        Payload pb = fullPayload("gen-bad-hash", "0.3.0-rc.2");
        byte[] goodManifest = pb.manifestBytes();
        LinkedHashMap<String, byte[]> tampered = new LinkedHashMap<String, byte[]>();
        for (Map.Entry<String, byte[]> e : pb.files.entrySet()) tampered.put(e.getKey(), e.getValue());
        byte[] bashBytes = tampered.get("bin/bash");
        byte[] tamperedBytes = bashBytes.clone();
        tamperedBytes[0] = (byte) (tamperedBytes[0] ^ 1);
        tampered.put("bin/bash", tamperedBytes);
        String stage = expectInstallFailure(badCoord, zipWith(goodManifest, tampered, true));
        check("tampered zip rejected as HASH_MISMATCH", stage != null && stage.contains("HASH_MISMATCH"));
        check("tampered zip leaves no gen dir", !badLayout.genDir("gen-bad-hash").exists());
        check("tampered zip leaves current pointer absent", badLayout.readPointer() == null);

        Payload pb2 = fullPayload("gen-bad-first", "0.3.0-rc.2");
        stage = expectInstallFailure(badCoord, zipWith(pb2.manifestBytes(), pb2.files, false));
        check("manifest-not-first rejected", stage != null && stage.contains("MANIFEST_NOT_FIRST"));

        Payload pb3 = fullPayload("gen-bad-unlisted", "0.3.0-rc.2");
        LinkedHashMap<String, byte[]> extra = new LinkedHashMap<String, byte[]>();
        for (Map.Entry<String, byte[]> e : pb3.files.entrySet()) extra.put(e.getKey(), e.getValue());
        extra.put("bin/evil", "x\n".getBytes(utf8()));
        stage = expectInstallFailure(badCoord, zipWith(pb3.manifestBytes(), extra, true));
        check("unlisted zip entry rejected", stage != null && stage.contains("UNLISTED_FILE"));

        Payload pb4 = fullPayload("gen-bad-missing", "0.3.0-rc.2");
        LinkedHashMap<String, byte[]> fewer = new LinkedHashMap<String, byte[]>();
        boolean skipped = false;
        for (Map.Entry<String, byte[]> e : pb4.files.entrySet()) {
            if (!skipped && e.getKey().equals("bin/bash")) { skipped = true; continue; }
            fewer.put(e.getKey(), e.getValue());
        }
        stage = expectInstallFailure(badCoord, zipWith(pb4.manifestBytes(), fewer, true));
        check("missing manifest file rejected", stage != null && stage.contains("MISSING_FILE"));

        eq("bad zips leave settings untouched", read(new File(badLayout.dshHome(), "settings.yaml")), beforeSettings);
        check("bad zips leave profile-version absent", !new File(badLayout.dshHome(), ".profile-version").exists());

        // ---- 8. manifest 校验的纯解析负例 ----
        String sha = UpgradeFiles.sha256Hex("x".getBytes(utf8()));
        String badGen = "{\"schema\":1,\"generation\":\"bad/gen\",\"kernelVersion\":\"0.3.0\","
                + "\"layoutVersion\":2,\"files\":{\"a\":{\"sha256\":\"" + sha + "\",\"size\":1}}}";
        String badSchema = badGen.replace("bad/gen", "gen-ok").replace("\"schema\":1", "\"schema\":2");
        String traversal = badGen.replace("bad/gen", "gen-ok").replace("\"a\"", "\"../a\"");
        expectBadJson("invalid generation", badGen);
        expectBadJson("unsupported schema", badSchema);
        expectBadJson("path traversal", traversal);

        // ---- 9. 回滚拉黑 + 手工「重试新版」解除 ----
        File retryFiles = new File(root, "files-retry");
        PayloadLayout rl = new PayloadLayout(retryFiles);
        seedUserData(retryFiles);
        UpgradeCoordinator rc = new UpgradeCoordinator(rl,
                new UpgradeStateStore(rl.shellDir()), jdkLinks());
        rc.prepare(source(zip1));
        rc.markReady();
        rc.prepare(source(zip2));
        check("retry scenario rollback", rc.rollbackToPrevious(true, "engine fuse"));
        UpgradeCoordinator.PrepareResult again = rc.prepare(source(zip2));
        eq("retry scenario blocked stays old", again.generation, "gen-1");
        rc.clearBlocked();
        UpgradeCoordinator.PrepareResult retried = rc.prepare(source(zip2));
        eq("clearBlocked allows retry switch", retried.generation, "gen-2");
        eq("clearBlocked retry outcome", retried.outcome, PayloadInstaller.Outcome.REUSED);
        check("clearBlocked retry pointer", "gen-2".equals(rl.readPointer().generation));
        check("clearBlocked cleared failed marker",
                !new File(rl.genDir("gen-2"), ".failed").isFile());

        System.out.println(failures == 0
                ? "UpgradeTest ALL PASS (" + checks + " checks)"
                : "UpgradeTest FAILURES " + failures + "/" + checks);
        if (failures != 0) System.exit(1);
    }

    private static void expectBadJson(String name, String json) {
        boolean threw = false;
        try {
            PayloadManifest.parse(json);
        } catch (IllegalArgumentException e) {
            threw = true;
        }
        check("bad manifest rejected: " + name, threw);
    }

    private static String expectInstallFailure(UpgradeCoordinator coord, byte[] zip) {
        try {
            coord.prepare(source(zip));
            return null;
        } catch (UpgradeCoordinator.Failure f) {
            return f.stage;
        } catch (Exception e) {
            return "UNEXPECTED:" + e;
        }
    }
}

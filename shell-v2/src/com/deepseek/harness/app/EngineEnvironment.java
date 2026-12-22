package com.deepseek.harness.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.util.Base64;
import android.util.Log;

import com.deepseek.harness.upgrade.PayloadLayout;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.cert.Certificate;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.Enumeration;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 启动命令与环境变量的唯一持有者。旧壳在 MainActivity.spawnNode 和 ScheduleExecutor.startEngine
 * 各拼一份 env（定时任务那份曾漏掉 APP_*，导致定时会话里平台工具全不可用）；新壳只在这里产出一份
 * SpawnSpec，Supervisor / Schedule / 手动重启都用它。
 *
 * 注意：本类只负责「怎么起」；「何时起、起来没有、该不该重拉」归 EngineSupervisor。
 */
public final class EngineEnvironment {

    public static final String REL_BINJS = "lib/node_modules/@deepseek-ai/dsh/lib/bin.js";
    public static final String KEY_WORKSPACE = "workspace_path";
    private static final String TAG = "EngineEnvironment";
    private static final String KEY_CA_STAMP = "ca_bundle_stamp_v2";
    private static final String KEY_CA_PATH = "ca_bundle_path_v2";

    public static final class SpawnSpec {
        public final String[] command;
        public final Map<String, String> env;
        public final File engineLog;
        public final File payloadDir;
        public final File nodeFile;
        public final File binJsFile;
        public final File dshHome;

        SpawnSpec(String[] command, Map<String, String> env, File engineLog,
                  File payloadDir, File nodeFile, File binJsFile, File dshHome) {
            this.command = command;
            this.env = env;
            this.engineLog = engineLog;
            this.payloadDir = payloadDir;
            this.nodeFile = nodeFile;
            this.binJsFile = binJsFile;
            this.dshHome = dshHome;
        }
    }

    private EngineEnvironment() {}

    public static File payloadDir(Context ctx) {
        return new File(ctx.getFilesDir(), "payload");
    }

    public static File dshHome(Context ctx) {
        return new File(payloadDir(ctx), "dshhome");
    }

    public static File dshrootDir(Context ctx) {
        return new File(payloadDir(ctx), "dshroot");
    }

    public static File engineLogFile(Context ctx) {
        // 沿用旧路径：出包/验机脚本、用户习惯都读 files/dsh-web.log
        return new File(ctx.getFilesDir(), "dsh-web.log");
    }

    public static String pkgRoot(Context ctx) {
        String p = ctx.getPackageName();
        if (p != null) {
            if (p.contains("beta")) return "DeepSeekHarnessLite";
            if (p.contains("compat")) return "DeepSeekHarnessCompat";
        }
        return "DeepSeekHarness";
    }

    public static SpawnSpec build(Context ctx, int enginePort) {
        Context app = ctx.getApplicationContext();
        File payloadRoot = payloadDir(app);
        // 新布局下内核/运行时在 files/payload/gen/<当前代>/ 里；用户数据根（DSH_HOME）仍是
        // files/payload/dshhome，跨代共享。没有 current 指针时退回旧布局，只作过渡兜底；
        // 正常流程由 ShellUpgrade 在拉起引擎前保证 current 指向完整代。
        File payload = PayloadLayout.resolveRuntimeRoot(app.getFilesDir(), payloadRoot);
        String activeGeneration = payload.equals(payloadRoot) ? null : payload.getName();
        File node = new File(payload, "runtime/bin/node");
        File binJs = new File(new File(payload, "dshroot"), REL_BINJS);
        File home = dshHome(app);
        File bin = new File(payload, "bin");
        File tmp = new File(app.getCacheDir(), "tmp");
        if (!tmp.exists()) tmp.mkdirs();

        String[] command = {
                node.getAbsolutePath(),
                "--expose-internals",
                binJs.getAbsolutePath(),
                "web",
                "--host", "127.0.0.1",
                "--port", String.valueOf(enginePort),
                // 新壳自己承载 WebView；不传 --no-open 时 0.3.0 会在引擎里再 spawn 一个
                // 浏览器启动器（Android 上 xdg-open 必然 ENOENT），白耗一次进程与日志。
                "--no-open"
        };

        Map<String, String> env = new LinkedHashMap<String, String>();
        env.put("LD_LIBRARY_PATH", new File(payload, "runtime/lib").getAbsolutePath());
        File openssl = new File(payload, "runtime/etc/openssl.cnf");
        if (openssl.exists()) env.put("OPENSSL_CONF", openssl.getAbsolutePath());

        File filesDir = app.getFilesDir();
        env.put("PATH", new File(filesDir, "bin").getAbsolutePath() + ":"
                + new File(filesDir, ".local/bin").getAbsolutePath() + ":"
                + bin.getAbsolutePath() + ":"
                + new File(payload, "runtime/bin").getAbsolutePath() + ":"
                + new File(filesDir, ".npm-global/bin").getAbsolutePath()
                + ":/system/bin:/system/xbin");
        env.put("HOME", filesDir.getAbsolutePath());
        env.put("DSH_HOME", home.getAbsolutePath());
        env.put("DSH_PAYLOAD_GEN", activeGeneration == null ? "" : activeGeneration);
        // R9：壳版本标识给引擎/插件排障用（内核暂不消费，先由壳侧稳定发出并写入契约文档）。
        String shellVersion = shellVersion(app);
        if (shellVersion.length() > 0) env.put("DSH_SHELL_VERSION", shellVersion);
        env.put("TMPDIR", tmp.getAbsolutePath());
        env.put("TERM", "xterm");
        // 右侧终端按 process.env.SHELL 起 shell；Android 上 libuv 的 getpwuid 回退会填 Termux 的
        // bash 路径（本机未必装 Termux），必须显式指到系统 sh。
        env.put("SHELL", "/system/bin/sh");
        // 无 tty 的 AI bash 需要凭据时立刻失败，别挂住等输入
        env.put("GIT_TERMINAL_PROMPT", "0");
        // 内置 git 的 exec-path/template 是 Termux 编译期写死的路径；不重定向到 payload 内的 git/，
        // 远程助手（git-remote-https）找不到，分页器也会去拉不存在的 less。
        File gitDir = new File(payload, "git");
        env.put("GIT_EXEC_PATH", new File(gitDir, "libexec/git-core").getAbsolutePath());
        env.put("GIT_TEMPLATE_DIR", new File(gitDir, "templates").getAbsolutePath());
        env.put("GIT_PAGER", "cat");

        // v8 编译缓存：二次启动免重复解析
        File cc = new File(filesDir, "node-compile-cache");
        if (cc.isDirectory() || cc.mkdirs()) env.put("NODE_COMPILE_CACHE", cc.getAbsolutePath());

        env.put("SHIZUKU_APP_ID", app.getPackageName());
        PrivilegeStatus privilege = PrivilegeStatus.probe(app);
        env.put("SHIZUKU_AVAILABLE", privilege.shizukuAvailable ? "1" : "0");
        env.put("ROOT_AVAILABLE", privilege.rootAvailable ? "1" : "0");
        env.put("ROOT_SU", privilege.suPath);
        // 旧壳的 CA bundle 逻辑：内置 curl/git 的 libcrypto 把 CA 目录编译死到 Termux 路径，
        // 不合成一份文件就一个 CA 都没有；用户抓包代理装的 CA 还在系统目录之外，必须一起收。
        // 写 app 私有目录（不写 payload）：换 generation 不会把证书冲掉。
        File caBundle = ensureCaBundle(app, privilege);
        if (caBundle != null) {
            String caPath = caBundle.getAbsolutePath();
            env.put("SSL_CERT_FILE", caPath);
            env.put("CURL_CA_BUNDLE", caPath);
            env.put("GIT_SSL_CAINFO", caPath);
            env.put("NODE_EXTRA_CA_CERTS", caPath);
        }
        File gitConfig = ensureGitConfig(app, caBundle);
        if (gitConfig != null) env.put("GIT_CONFIG_GLOBAL", gitConfig.getAbsolutePath());

        // 随包附件：插件读 SHIZUKU_DEX；虚拟屏 core 由 VscreenCore 从 VS_DEX/私有目录找回。
        File rishDex = SupportAssets.ensureRishDex(app);
        env.put("SHIZUKU_DEX", rishDex == null ? "" : rishDex.getAbsolutePath());
        File vscreenJar = SupportAssets.ensureVscreenJar(app);
        env.put("VS_DEX", vscreenJar == null ? "" : vscreenJar.getAbsolutePath());

        // 平台桥通道契约：新壳统一到 APP_BRIDGE_PORT（=引擎口+1），旧插件仍认 APP_NOTIFY_PORT /
        // APP_A11Y_PORT；过渡期两者同值（见 t065 §3.2）。
        env.put("APP_LOCAL_TOKEN", LocalToken.get(app));
        env.put("APP_ENGINE_PORT", String.valueOf(enginePort));
        env.put("APP_BRIDGE_PORT", String.valueOf(enginePort + 1));
        // dsh-doc-actions 的 /open 转发认这个专用名字（缺省 3081）；引擎口改端口时也要跟着变。
        env.put("DSH_OPEN_BRIDGE_PORT", String.valueOf(enginePort + 1));
        env.put("APP_NOTIFY_PORT", String.valueOf(enginePort + 1));
        env.put("APP_A11Y_PORT", String.valueOf(enginePort + 101));
        // 虚拟屏预览/控制口固定 8999（与引擎口无关，旧插件 dsh-tool-vscreen 写死读它）
        env.put("APP_VSCREEN_PORT", "8999");
        // PTY/锁适配层优先用随包的 Python3（bionic 可执行），别去 PATH 里撞系统缺模块的 python。
        env.put("DSH_PYTHON", new File(payload, "bin/python3").getAbsolutePath());

        // 可选工作区（设置页写入 dsh_prefs.workspace_path；未设置不注入）
        // H05 已取消局域网访问：引擎固定 --host 127.0.0.1，不再注入 DSH_ALLOW_LAN；
        // 顺手清掉旧版本留下的 lan_access，避免设置页/排障脚本误以为开关还开着。
        try {
            SharedPreferences sp = app.getSharedPreferences(EnginePorts.PREFS, Context.MODE_PRIVATE);
            String ws = sp.getString(KEY_WORKSPACE, null);
            if (ws != null && ws.length() > 0) env.put("DSH_WORKSPACE", ws);
            if (sp.contains("lan_access")) sp.edit().remove("lan_access").apply();
        } catch (Throwable ignored) {}

        return new SpawnSpec(command, env, engineLogFile(app), payload, node, binJs, home);
    }

    /** R9 壳版本标识：versionName+versionCode（如 2.1.48+417）；读不到返回空串。 */
    private static String shellVersion(Context app) {
        try {
            PackageInfo pi = app.getPackageManager().getPackageInfo(app.getPackageName(), 0);
            String name = pi.versionName == null ? "" : pi.versionName;
            long code = android.os.Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
            if (name.isEmpty() && code <= 0L) return "";
            return name + "+" + code;
        } catch (Throwable ignored) {
            return "";
        }
    }

    // ---------------------------------------------------------------------
    // CA bundle / git config（旧壳 ensureSystemCaBundle / ensureGitConfig 的迁移）
    // ---------------------------------------------------------------------

    private static File ensureCaBundle(Context app, PrivilegeStatus privilege) {
        File[] dirs = privateWriteDirs(app);
        File sysDir = new File("/system/etc/security/cacerts");
        File userDir = new File("/data/misc/user/0/cacerts-added");
        File legacyDir = new File("/data/misc/keychain/cacerts-added");
        String stamp = dirStamp(sysDir) + "|" + dirStamp(userDir) + "|" + dirStamp(legacyDir);
        SharedPreferences sp = null;
        try { sp = app.getSharedPreferences(EnginePorts.PREFS, Context.MODE_PRIVATE); } catch (Throwable ignored) {}
        String prevPath = sp == null ? "" : sp.getString(KEY_CA_PATH, "");
        boolean dirsReadable = dirReadable(sysDir) && dirReadable(userDir) && dirReadable(legacyDir);
        if (dirsReadable && sp != null && prevPath.length() > 0
                && stamp.equals(sp.getString(KEY_CA_STAMP, ""))) {
            File prev = new File(prevPath);
            if (prev.isFile() && prev.length() > 1024L) return prev;
        }
        byte[] bundle = null;
        try {
            bundle = buildCaBundle(privilege, sysDir, userDir, legacyDir);
        } catch (Throwable t) {
            Log.w(TAG, "CA bundle build failed", t);
        }
        if (bundle != null && bundle.length > 1024) {
            for (int i = 0; i < dirs.length; i++) {
                File out = new File(dirs[i], "ca-bundle.pem");
                if (!writeAtomic(out, bundle, true)) continue;
                if (sp != null) {
                    sp.edit().putString(KEY_CA_STAMP, stamp)
                            .putString(KEY_CA_PATH, out.getAbsolutePath()).apply();
                }
                Log.i(TAG, "CA bundle -> " + out.getAbsolutePath() + " (" + bundle.length + " B)");
                return out;
            }
        }
        // 生成/写入失败时退回已有的 bundle，别让引擎因为证书文件卡住启动。
        File old = existingCaBundle(app, prevPath);
        if (old != null) Log.w(TAG, "CA bundle: fallback to existing " + old);
        return old;
    }

    private static File ensureGitConfig(Context app, File caBundle) {
        StringBuilder sb = new StringBuilder();
        sb.append("# DSH Android 自动生成；每次启动引擎都会重写，改这里会被覆盖。\n");
        File userCfg = new File(app.getFilesDir(), ".gitconfig");
        if (userCfg.isFile()) {
            sb.append("[include]\n\tpath = ").append(userCfg.getAbsolutePath()).append("\n");
        }
        // ssh 形式在 Android 上永远不可用（payload 不带 ssh 客户端/密钥），改成 https。
        // 写成配置文件而不是 GIT_CONFIG_KEY_<n> 环境变量：后者名字含 KEY，会被子进程环境清洗掉。
        sb.append("[url \"https://github.com/\"]\n");
        sb.append("\tinsteadOf = git+ssh://git@github.com/\n");
        sb.append("\tinsteadOf = git+ssh://git@github.com:/\n");
        sb.append("\tinsteadOf = ssh://git@github.com/\n");
        sb.append("\tinsteadOf = git@github.com:\n");
        sb.append("[url \"https://gitee.com/\"]\n");
        sb.append("\tinsteadOf = git+ssh://git@gitee.com/\n");
        sb.append("\tinsteadOf = git+ssh://git@gitee.com:/\n");
        sb.append("\tinsteadOf = ssh://git@gitee.com/\n");
        sb.append("\tinsteadOf = git@gitee.com:\n");
        if (caBundle != null) {
            sb.append("[http]\n\tsslCAInfo = ").append(caBundle.getAbsolutePath()).append("\n");
        }
        byte[] bytes;
        try {
            bytes = sb.toString().getBytes("UTF-8");
        } catch (IOException e) {
            Log.w(TAG, "git config encode failed", e);
            return null;
        }
        File[] dirs = privateWriteDirs(app);
        for (int i = 0; i < dirs.length; i++) {
            File out = new File(dirs[i], "gitconfig");
            if (writeAtomic(out, bytes, true)) {
                Log.i(TAG, "git config -> " + out.getAbsolutePath());
                return out;
            }
        }
        return null;
    }

    private static File[] privateWriteDirs(Context app) {
        File files = app.getFilesDir();
        File preferred = new File(files, "etc");
        File fallback = new File(files, "etc-app");
        // 旧临时修复用 root 建过 files/etc 时，目录属于 root，app 无法在其中原子替换；
        // 退到同级 etc-app 并让 env 指向实际文件，引擎不依赖固定路径。
        if (ensureDir(preferred)) return new File[]{preferred, fallback};
        return new File[]{fallback};
    }

    private static boolean ensureDir(File dir) {
        try {
            if (!dir.isDirectory() && !dir.mkdirs()) return false;
            return dir.isDirectory() && dir.canWrite();
        } catch (Throwable t) {
            return false;
        }
    }

    private static File existingCaBundle(Context app, String prevPath) {
        if (prevPath != null && prevPath.length() > 0) {
            File prev = new File(prevPath);
            if (prev.isFile() && prev.length() > 1024L) return prev;
        }
        File preferred = new File(new File(app.getFilesDir(), "etc"), "ca-bundle.pem");
        if (preferred.isFile() && preferred.length() > 1024L) return preferred;
        File fallback = new File(new File(app.getFilesDir(), "etc-app"), "ca-bundle.pem");
        if (fallback.isFile() && fallback.length() > 1024L) return fallback;
        return null;
    }

    private static boolean writeAtomic(File out, byte[] data, boolean readableAll) {
        File dir = out.getParentFile();
        if (dir == null) return false;
        File tmp = new File(dir, out.getName() + ".tmp-" + android.os.Process.myPid());
        FileOutputStream fos = null;
        try {
            if (!dir.isDirectory() && !dir.mkdirs()) return false;
            fos = new FileOutputStream(tmp);
            fos.write(data);
            try { fos.getFD().sync(); } catch (Throwable ignored) {}
            fos.close();
            fos = null;
            if (readableAll) tmp.setReadable(true, false);
            if (tmp.renameTo(out)) return true;
            if (out.exists() && out.delete() && tmp.renameTo(out)) return true;
            return false;
        } catch (Throwable t) {
            Log.w(TAG, "atomic write failed: " + out, t);
            return false;
        } finally {
            if (fos != null) try { fos.close(); } catch (Throwable ignored) {}
            if (tmp.exists()) tmp.delete();
        }
    }

    private static byte[] buildCaBundle(PrivilegeStatus privilege, File sysDir, File userDir, File legacyDir) {
        LinkedHashMap<String, byte[]> certs = new LinkedHashMap<String, byte[]>();
        int sys = collectCertsFromDir(sysDir, certs);
        int user = collectCertsFromDir(userDir, certs) + collectCertsFromDir(legacyDir, certs);
        // 用户抓包代理装的 CA 在系统目录之外；部分机型/策略下 app 读不到那个目录，
        // 用系统 KeyStore（AndroidCAStore）兜底，再不行且 root 可用时才走 su。
        if (sys == 0 || user == 0) {
            int[] store = collectCertsFromAndroidStore(certs);
            if (user == 0 && store[1] == 0 && privilege != null && privilege.rootAvailable) {
                byte[] viaSu = readCertsViaSu(privilege.suPath, userDir, legacyDir);
                if (viaSu != null) parsePemBlocks(viaSu, certs);
            }
        }
        if (certs.isEmpty()) return null;
        Log.i(TAG, "CA bundle sources: system=" + sys + " user=" + user + " total=" + certs.size());
        return encodePem(certs);
    }

    private static int collectCertsFromDir(File dir, Map<String, byte[]> certs) {
        if (dir == null) return 0;
        File[] files = dir.listFiles();
        if (files == null) return 0;
        int count = 0;
        CertificateFactory cf;
        try {
            cf = CertificateFactory.getInstance("X.509");
        } catch (Throwable t) {
            return 0;
        }
        for (int i = 0; i < files.length; i++) {
            File f = files[i];
            if (!f.isFile() || f.length() <= 0 || f.length() > 2L * 1024 * 1024) continue;
            FileInputStream in = null;
            try {
                in = new FileInputStream(f);
                Certificate c = cf.generateCertificate(in);
                if (c instanceof X509Certificate) {
                    count++;
                    putCert(certs, c.getEncoded());
                }
            } catch (Throwable ignored) {
                // 目录里混进坏文件时跳过它，别让整份 bundle 生成失败
            } finally {
                if (in != null) try { in.close(); } catch (Throwable ignored) {}
            }
        }
        return count;
    }

    private static int[] collectCertsFromAndroidStore(Map<String, byte[]> certs) {
        int[] counts = new int[2];
        try {
            KeyStore ks = KeyStore.getInstance("AndroidCAStore");
            ks.load(null, null);
            Enumeration<String> aliases = ks.aliases();
            while (aliases.hasMoreElements()) {
                String alias = aliases.nextElement();
                try {
                    Certificate c = ks.getCertificate(alias);
                    if (!(c instanceof X509Certificate)) continue;
                    if (putCert(certs, c.getEncoded())) {
                        counts[0]++;
                        if (alias != null && alias.startsWith("user:")) counts[1]++;
                    }
                } catch (Throwable ignored) {}
            }
        } catch (Throwable t) {
            Log.w(TAG, "AndroidCAStore fallback failed", t);
        }
        return counts;
    }

    private static byte[] readCertsViaSu(String suPath, File userDir, File legacyDir) {
        Process p = null;
        try {
            String cmd = "cat " + shellQuote(userDir.getAbsolutePath()) + "/*.0 "
                    + shellQuote(legacyDir.getAbsolutePath()) + "/*.0 2>/dev/null";
            p = new ProcessBuilder(suPath, "-c", cmd).redirectErrorStream(true).start();
            InputStream in = p.getInputStream();
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            long deadline = System.currentTimeMillis() + 2000L;
            while (System.currentTimeMillis() < deadline) {
                while (in.available() > 0) {
                    int n = in.read(buf);
                    if (n < 0) break;
                    bos.write(buf, 0, n);
                    if (bos.size() > 8 * 1024 * 1024) break;
                }
                try {
                    p.exitValue();
                    break;
                } catch (IllegalThreadStateException alive) {
                    try { Thread.sleep(50); } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        break;
                    }
                }
            }
            while (in.available() > 0) {
                int n = in.read(buf);
                if (n < 0) break;
                bos.write(buf, 0, n);
                if (bos.size() > 8 * 1024 * 1024) break;
            }
            return bos.size() > 0 ? bos.toByteArray() : null;
        } catch (Throwable t) {
            Log.w(TAG, "su CA read failed", t);
            return null;
        } finally {
            if (p != null) try { p.destroy(); } catch (Throwable ignored) {}
        }
    }

    private static void parsePemBlocks(byte[] data, Map<String, byte[]> certs) {
        try {
            String text = new String(data, "US-ASCII");
            String begin = "-----BEGIN CERTIFICATE-----";
            String end = "-----END CERTIFICATE-----";
            int from = 0;
            CertificateFactory cf = CertificateFactory.getInstance("X.509");
            while (true) {
                int b = text.indexOf(begin, from);
                if (b < 0) break;
                int e = text.indexOf(end, b);
                if (e < 0) break;
                int after = e + end.length();
                try {
                    Certificate c = cf.generateCertificate(new ByteArrayInputStream(
                            text.substring(b, after).getBytes("US-ASCII")));
                    if (c instanceof X509Certificate) putCert(certs, c.getEncoded());
                } catch (Throwable ignored) {}
                from = after;
            }
        } catch (Throwable t) {
            Log.w(TAG, "parse su CA output failed", t);
        }
    }

    private static byte[] encodePem(Map<String, byte[]> certs) {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream(certs.size() * 1400);
            byte[] begin = "-----BEGIN CERTIFICATE-----\n".getBytes("US-ASCII");
            byte[] end = "-----END CERTIFICATE-----\n".getBytes("US-ASCII");
            for (byte[] der : certs.values()) {
                out.write(begin);
                String b64 = Base64.encodeToString(der, Base64.NO_WRAP);
                for (int i = 0; i < b64.length(); i += 64) {
                    out.write(b64.substring(i, Math.min(i + 64, b64.length())).getBytes("US-ASCII"));
                    out.write('\n');
                }
                out.write(end);
            }
            return out.toByteArray();
        } catch (IOException e) {
            Log.w(TAG, "encode CA bundle failed", e);
            return null;
        }
    }

    private static boolean putCert(Map<String, byte[]> certs, byte[] der) {
        if (der == null || der.length == 0) return false;
        String key;
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] d = md.digest(der);
            StringBuilder sb = new StringBuilder(d.length * 2);
            for (int i = 0; i < d.length; i++) {
                sb.append(Character.forDigit((d[i] >>> 4) & 0xF, 16));
                sb.append(Character.forDigit(d[i] & 0xF, 16));
            }
            key = sb.toString();
        } catch (Throwable t) {
            key = der.length + ":" + System.identityHashCode(der);
        }
        if (certs.containsKey(key)) return false;
        certs.put(key, der);
        return true;
    }

    private static String dirStamp(File dir) {
        if (dir == null) return "x";
        File[] files = dir.listFiles();
        if (files == null) return "x";
        int n = 0;
        long newest = 0L;
        for (int i = 0; i < files.length; i++) {
            File f = files[i];
            if (!f.isFile() || f.length() <= 0) continue;
            n++;
            long m = f.lastModified();
            if (m > newest) newest = m;
        }
        return n + ":" + newest;
    }

    private static boolean dirReadable(File dir) {
        if (dir == null || !dir.exists()) return true;
        return dir.listFiles() != null;
    }

    private static String shellQuote(String s) {
        return "'" + s.replace("'", "'\\''") + "'";
    }
}

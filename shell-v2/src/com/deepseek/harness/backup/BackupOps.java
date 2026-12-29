package com.deepseek.harness.backup;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.widget.Toast;

import com.deepseek.harness.app.CoreService;
import com.deepseek.harness.app.EngineEnvironment;
import com.deepseek.harness.app.EnginePorts;
import com.deepseek.harness.app.EngineSupervisor;
import com.deepseek.harness.diag.FaultRecorder;
import com.deepseek.harness.upgrade.PayloadLayout;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.RandomAccessFile;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 备份与迁移页的壳侧执行器（t103 第三批）。
 *
 * 三个前端动作：
 *   snapshot            —— 后台跑 backup.mjs create --name console-backup，立即返回；
 *   backup.snapshotImport —— SAF 选 .dshbackup，确认后后台「先存一份当前状态 → 停引擎 → restore → 重拉」；
 *   backup.import       —— 旧版 zip 导入在新壳布局下不满足安全前提，明确拒绝（见 {@link #zipImportRefused}）。
 *
 * 工具选择：当前代的 backup.mjs 不止一份——gen/dshroot/.../tools/backup.mjs 是 v1 老格式（DSHB），
 * gen/dshhome/skills/dsh-backup/scripts/backup.mjs 才是 dsh-backup 技能和现有 DSHBK2 快照用的 v2。
 * 选工具时按脚本内容里的格式标记核对，避免拿 v1 脚本去读 v2 快照（或反过来）。
 *
 * 线程边界：state 查询不经过本类；本类所有文件拷贝、子进程、停/启引擎都在后台线程，
 * 只把 Toast 和确认框 post 回主线程。备份或还原同一时间只允许一个。
 */
public final class BackupOps {

    private static final String TAG = "BackupOps";

    /** 从 .dshbackup 还原的 SAF 请求码（避开 ShellActivity 1001/1002 和 CtlExtras 4001/4002）。 */
    public static final int REQ_SNAPSHOT_FILE = 4003;

    private static final String KEY_SAFE_MODE = "shell_safe_mode_active";
    private static final String SKILL_SCRIPT_REL = "skills/dsh-backup/scripts/backup.mjs";
    private static final String SKILL_LEGACY_REL = "skills/dsh-backup/scripts/backup-v1-legacy.mjs";
    private static final String KERNEL_TOOL_REL =
            "dshroot/lib/node_modules/@deepseek-ai/dsh/tools/backup.mjs";
    private static final String LEGACY_TOOLS_ROOT = "/sdcard/DeepSeekHarness/tools/backup.mjs";

    /** 单个快照文件允许的最大体积。现有设备备份到 2.2GB，别用旧的 2GB 上限把它挡掉。 */
    private static final long MAX_STAGE_BYTES = 16L * 1024L * 1024L * 1024L;
    private static final long MAX_MANIFEST_BYTES = 64L * 1024L * 1024L;
    private static final int MAX_OUTPUT_KEEP = 262144;
    private static final long ENGINE_STOP_WAIT_MS = 8000L;

    private static final Pattern BACKUP_PATH =
            Pattern.compile("(/[^\\s\\r\\n\\t\"']+\\.dshbackup)");

    private static final AtomicBoolean BUSY = new AtomicBoolean(false);

    private BackupOps() {}

    // ------------------------------------------------------------ 前端动作入口

    /** 「立即备份」：后台生成 console-backup 快照，动作本身立即返回。 */
    public static String snapshot(Activity activity) {
        if (activity == null) return fail("当前界面不可用");
        final Context app = activity.getApplicationContext();
        if (!begin()) return fail("正在备份或还原中，请稍候…");

        StringBuilder nodeTried = new StringBuilder();
        final File node = resolveNode(app, nodeTried);
        if (node == null) {
            end();
            return fail("找不到引擎 node（试过：" + nodeTried + "），可能 payload 还没安装完整");
        }
        StringBuilder toolTried = new StringBuilder();
        final File tool = resolveCreateTool(app, toolTried);
        if (tool == null) {
            end();
            return fail("找不到备份工具脚本 backup.mjs（试过：" + toolTried + "）");
        }

        toast(app, "正在生成时光机快照…");
        Thread t = new Thread(new Runnable() {
            public void run() {
                try {
                    Run r = runTool(app, node, tool, "create", "--name", "console-backup");
                    if (r.exit == 0) {
                        String path = findBackupPath(r.output);
                        if (path != null) toast(app, "备份已保存：" + path);
                        else toast(app, "备份完成，文件已写入 DSH 备份目录");
                    } else {
                        FaultRecorder.logEvent(app, "BACKUP", "snapshot create exit=" + r.exit + " "
                                + tail(r.output));
                        toast(app, "备份失败：" + reason(r.output));
                    }
                } catch (Throwable e) {
                    FaultRecorder.logEvent(app, "BACKUP", "snapshot create error: " + e);
                    toast(app, "备份失败：" + shortMsg(e, "运行备份脚本出错"));
                } finally {
                    end();
                }
            }
        }, "dsh-backup-create");
        t.setDaemon(true);
        try {
            t.start();
        } catch (Throwable e) {
            end();
            return fail("无法启动后台备份线程：" + shortMsg(e, "线程启动失败"));
        }
        return ok();
    }

    /** 「从时光机快照还原」第一步：打开系统文件选择器。 */
    public static String openSnapshotPicker(Activity activity) {
        if (activity == null) return fail("当前界面不可用");
        if (BUSY.get()) return fail("正在备份或还原中，请稍候…");
        if (safeModeActive(activity.getApplicationContext())) {
            return fail("当前在安全模式：先退出安全模式再还原备份");
        }
        try {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("*/*");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            activity.startActivityForResult(i, REQ_SNAPSHOT_FILE);
            return ok();
        } catch (Throwable t) {
            return fail("无法打开文件选择器：" + shortMsg(t, "系统没有可用的文件选择器"));
        }
    }

    /**
     * 「从备份导入还原」：旧版 zip 的偏好设置与新壳不兼容，用户层也绑定旧版内核，
     * 直接覆盖可能让引擎起不来；不写任何数据，直接给可读原因。
     */
    public static String zipImportRefused(Activity activity) {
        String msg = "旧版 zip 导入在新壳里已停用：旧包里的偏好设置（旧壳 dsh_setup）和新壳 dsh_prefs 不兼容，"
                + "profile 用户层也绑定旧版内核，覆盖后可能让引擎起不来。"
                + "请改用「一键还原」选 .dshbackup 快照——当前版本的快照已包含记忆库、会话和全部配置。";
        if (activity != null) {
            FaultRecorder.logEvent(activity.getApplicationContext(), "BACKUP",
                    "backup.import refused: legacy zip format unsupported in new shell");
        }
        return fail(msg);
    }

    // ------------------------------------------------------------ SAF 回调

    /** CtlExtras/ShellActivity.onActivityResult 的回调入口；返回 true 表示已消费。 */
    public static boolean onActivityResult(Activity activity, int requestCode, int resultCode, Intent data) {
        if (requestCode != REQ_SNAPSHOT_FILE) return false;
        if (resultCode == Activity.RESULT_OK && data != null && data.getData() != null) {
            afterPickSnapshot(activity, data.getData());
        }
        return true;
    }

    private static void afterPickSnapshot(final Activity activity, final Uri uri) {
        if (activity == null) return;
        try {
            new AlertDialog.Builder(activity)
                    .setTitle("从时光机快照还原")
                    .setMessage("会把快照里的记忆库、全部会话、配置与技能写回本机，然后重启引擎。\n\n"
                            + "还原前会先自动存一份当前状态的快照，出问题还能再还原回来。\n\n"
                            + "整个过程可能要一两分钟，别中途退出。开始还原吗？")
                    .setPositiveButton("开始还原", new DialogInterface.OnClickListener() {
                        public void onClick(DialogInterface d, int which) {
                            startSnapshotRestore(activity, uri);
                        }
                    })
                    .setNegativeButton("取消", null)
                    .show();
        } catch (Throwable t) {
            toast(activity.getApplicationContext(), "打不开确认对话框");
        }
    }

    // ------------------------------------------------------------ 还原流程

    private static void startSnapshotRestore(final Activity activity, final Uri uri) {
        final Context app = activity.getApplicationContext();
        if (!begin()) {
            toast(app, "正在备份或还原中，请稍候…");
            return;
        }
        if (safeModeActive(app)) {
            end();
            toast(app, "当前在安全模式：先退出安全模式再还原");
            return;
        }
        toast(app, "正在准备还原…");
        Thread t = new Thread(new Runnable() {
            public void run() {
                File staged = null;
                boolean engineStopped = false;
                boolean preBackedUp = false;
                String err = null;
                try {
                    staged = stage(app, uri);
                    String fmt = detectSnapshotFormat(staged);
                    if (fmt == null) {
                        throw new IOException("这个文件不是时光机快照（需要 DSHB 或 DSHBK2 容器），"
                                + "请选「立即备份」产出的 .dshbackup");
                    }
                    StringBuilder tried = new StringBuilder();
                    File node = resolveNode(app, tried);
                    if (node == null) throw new IOException("找不到引擎 node（试过：" + tried + "）");
                    File tool;
                    if ("v2".equals(fmt)) tool = resolveV2Tool(app, tried);
                    else tool = resolveV1Tool(app, tried);
                    if (tool == null) {
                        throw new IOException("找不到能还原这种快照的 backup.mjs（试过：" + tried + "）");
                    }
                    File safetyTool = resolveCreateTool(app, new StringBuilder());
                    if (safetyTool == null) safetyTool = tool;

                    // 硬要求：先存一份当前状态；这一步失败就中止，绝不在没有后路时覆盖。
                    toast(app, "正在备份当前状态…");
                    Run pre = runTool(app, node, safetyTool, "create", "--name", "before-restore");
                    if (pre.exit != 0) {
                        throw new IOException("还原前备份失败，已中止，数据没有被改动："
                                + reason(pre.output));
                    }
                    preBackedUp = true;

                    toast(app, "正在停止引擎并还原，别中途退出…");
                    engineStopped = true;
                    try {
                        EngineSupervisor.get(app).stopByUser();
                    } catch (Throwable st) {
                        FaultRecorder.logEvent(app, "BACKUP", "stop engine before restore: " + st);
                    }
                    if (!waitEngineQuiet(app, ENGINE_STOP_WAIT_MS)) {
                        throw new IOException("引擎停不下来（端口仍在监听），已中止还原，数据没有被改动");
                    }

                    Run rr = runTool(app, node, tool, "restore", staged.getAbsolutePath(), "--yes");
                    if (rr.exit != 0) {
                        throw new IOException("还原脚本退出码 " + rr.exit + "：" + reason(rr.output));
                    }
                    toast(app, "快照已写回，正在重启引擎…");
                } catch (Throwable e) {
                    err = shortMsg(e, "还原出错");
                    FaultRecorder.logEvent(app, "BACKUP", "snapshot restore failed: " + err
                            + (preBackedUp ? " (pre-restore snapshot exists)" : ""));
                } finally {
                    if (staged != null) staged.delete();
                    if (engineStopped) {
                        try { CoreService.restartEngine(app); } catch (Throwable ignored) {}
                    }
                    end();
                }
                if (err != null) {
                    toast(app, "还原失败：" + err + (preBackedUp ? "（还原前快照已存，可用「一键还原」回退）" : ""));
                }
            }
        }, "dsh-snapshot-restore");
        t.setDaemon(true);
        try {
            t.start();
        } catch (Throwable e) {
            end();
            toast(app, "无法启动后台还原线程：" + shortMsg(e, "线程启动失败"));
        }
    }

    /** 引擎停止后确认端口真的没人听了；还原期间引擎边读边写会拿到半截文件。 */
    private static boolean waitEngineQuiet(Context app, long ms) {
        int port;
        try {
            port = EngineSupervisor.get(app).enginePort();
        } catch (Throwable t) {
            return false;
        }
        long deadline = System.currentTimeMillis() + ms;
        while (System.currentTimeMillis() < deadline) {
            if (!EnginePorts.inUse(port)) return true;
            try {
                Thread.sleep(200L);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            }
        }
        return !EnginePorts.inUse(port);
    }

    // ------------------------------------------------------------ 快照文件暂存与格式检查

    private static File stage(Context app, Uri uri) throws IOException {
        File file = File.createTempFile("dsh-snapshot-", ".dshbackup", app.getCacheDir());
        boolean complete = false;
        InputStream in = null;
        FileOutputStream out = null;
        try {
            in = app.getContentResolver().openInputStream(uri);
            if (in == null) throw new IOException("无法读取所选文件");
            out = new FileOutputStream(file);
            byte[] buf = new byte[65536];
            long size = 0;
            int n;
            while ((n = in.read(buf)) != -1) {
                size += n;
                if (size > MAX_STAGE_BYTES) throw new IOException("备份文件过大（超过 16GB）");
                out.write(buf, 0, n);
            }
            out.close();
            out = null;
            complete = true;
            return file;
        } finally {
            if (in != null) try { in.close(); } catch (Throwable ignored) {}
            if (out != null) try { out.close(); } catch (Throwable ignored) {}
            if (!complete) file.delete();
        }
    }

    /**
     * 只认两种容器：v1 的 [DSHB][4B 清单长度][清单 JSON][gzip] 和 v2 的 DSHBK2 头/尾标记。
     * 这里做不依赖脚本的廉价结构核对（截断/选错文件当场报），完整校验交给 backup.mjs。
     *
     * @return "v1" / "v2" / null
     */
    private static String detectSnapshotFormat(File f) {
        RandomAccessFile raf = null;
        try {
            raf = new RandomAccessFile(f, "r");
            long len = raf.length();
            if (len < 8) return null;
            int n = (int) Math.min(len, 64L);
            byte[] head = new byte[64];
            raf.readFully(head, 0, n);
            boolean v2Magic = n >= 64
                    && head[0] == 'D' && head[1] == 'S' && head[2] == 'H' && head[3] == 'B'
                    && head[4] == 'K' && head[5] == '2' && head[6] == '\n' && head[7] == '\n';
            if (v2Magic) {
                long dataEnd = 0;
                for (int i = 0; i < 8; i++) dataEnd |= ((long) (head[8 + i] & 0xFF)) << (8 * i);
                long mLen = ((long) (head[16] & 0xFF))
                        | ((long) (head[17] & 0xFF) << 8)
                        | ((long) (head[18] & 0xFF) << 16)
                        | ((long) (head[19] & 0xFF) << 24);
                if (dataEnd < 64 || dataEnd > len || mLen <= 0 || mLen > MAX_MANIFEST_BYTES
                        || dataEnd + mLen + 8 > len) {
                    return null;
                }
                byte[] tail = new byte[8];
                raf.seek(dataEnd + mLen);
                raf.readFully(tail);
                boolean tailOk = tail[0] == 'D' && tail[1] == 'S' && tail[2] == 'H' && tail[3] == 'E'
                        && tail[4] == 'N' && tail[5] == 'D' && tail[6] == '\n' && tail[7] == '\n';
                return tailOk ? "v2" : null;
            }
            if (head[0] == 'D' && head[1] == 'S' && head[2] == 'H' && head[3] == 'B') {
                long mLen = ((long) (head[4] & 0xFF) << 24)
                        | ((long) (head[5] & 0xFF) << 16)
                        | ((long) (head[6] & 0xFF) << 8)
                        | (long) (head[7] & 0xFF);
                if (mLen <= 0 || mLen > MAX_MANIFEST_BYTES || 8L + mLen > len) return null;
                byte[] first = new byte[1];
                raf.seek(8);
                raf.readFully(first);
                return first[0] == '{' ? "v1" : null;
            }
            return null;
        } catch (Throwable t) {
            return null;
        } finally {
            if (raf != null) try { raf.close(); } catch (Throwable ignored) {}
        }
    }

    // ------------------------------------------------------------ 工具定位

    private static String activeGen(Context app) {
        try {
            PayloadLayout layout = new PayloadLayout(app.getFilesDir());
            String gen = layout.activeGeneration();
            if (gen == null) gen = layout.recoverActiveGeneration();
            return gen;
        } catch (Throwable t) {
            return null;
        }
    }

    private static File genDirOf(Context app) {
        String gen = activeGen(app);
        if (gen == null) return null;
        try {
            return new PayloadLayout(app.getFilesDir()).genDir(gen);
        } catch (Throwable t) {
            return null;
        }
    }

    /** node 与它的 runtime/lib 必须来自同一代。 */
    private static File resolveNode(Context app, StringBuilder tried) {
        File files = app.getFilesDir();
        File genDir = genDirOf(app);
        if (genDir != null) {
            File node = new File(genDir, "runtime/bin/node");
            if (tried.length() > 0) tried.append("；");
            tried.append(node.getAbsolutePath());
            if (node.isFile()) return node;
        }
        File legacy = new File(files, "payload/runtime/bin/node");
        if (tried.length() > 0) tried.append("；");
        tried.append(legacy.getAbsolutePath());
        return legacy.isFile() ? legacy : null;
    }

    /** v2 脚本：当前代技能种子的那份 → dshhome 活的那份 → /sdcard 旧运行副本。 */
    private static List<File> v2Candidates(Context app) {
        List<File> out = new ArrayList<File>();
        File genDir = genDirOf(app);
        if (genDir != null) out.add(new File(genDir, "dshhome/" + SKILL_SCRIPT_REL));
        out.add(new File(EngineEnvironment.dshHome(app), SKILL_SCRIPT_REL));
        out.add(new File(LEGACY_TOOLS_ROOT));
        return out;
    }

    /** v1 脚本（旧 DSHB 快照）：当前代内核区 → 旧 payload 落点 → 技能目录里的 legacy 副本 → /sdcard 副本。 */
    private static List<File> v1Candidates(Context app) {
        List<File> out = new ArrayList<File>();
        File genDir = genDirOf(app);
        if (genDir != null) out.add(new File(genDir, KERNEL_TOOL_REL));
        out.add(new File(app.getFilesDir(), "payload/" + KERNEL_TOOL_REL));
        out.add(new File(EngineEnvironment.dshHome(app), SKILL_LEGACY_REL));
        out.add(new File(LEGACY_TOOLS_ROOT));
        return out;
    }

    private static File resolveV2Tool(Context app, StringBuilder tried) {
        return firstTool(v2Candidates(app), true, tried);
    }

    private static File resolveV1Tool(Context app, StringBuilder tried) {
        return firstTool(v1Candidates(app), false, tried);
    }

    /** 生成快照优先用 v2（与技能/现有快照同格式）；实在没有才退回 v1。 */
    private static File resolveCreateTool(Context app, StringBuilder tried) {
        File v2 = firstTool(v2Candidates(app), true, tried);
        if (v2 != null) return v2;
        return firstTool(v1Candidates(app), false, tried);
    }

    private static File firstTool(List<File> candidates, boolean wantV2, StringBuilder tried) {
        for (int i = 0; i < candidates.size(); i++) {
            File f = candidates.get(i);
            if (tried != null) {
                if (tried.length() > 0) tried.append("；");
                tried.append(f.getAbsolutePath());
            }
            if (!f.isFile() || f.length() <= 0) continue;
            if (scriptMatches(f, wantV2)) return f;
        }
        return null;
    }

    /** 脚本自己认哪种容器：v2 脚本带 DSHBK2 魔数，v1 脚本只认 DSHB。 */
    private static boolean scriptMatches(File script, boolean wantV2) {
        String text = readHead(script, 512 * 1024);
        if (text == null) return false;
        boolean v2 = text.indexOf("DSHBK2") >= 0;
        if (wantV2) return v2;
        return !v2 && text.indexOf("DSHB") >= 0;
    }

    private static String readHead(File f, int max) {
        InputStream in = null;
        try {
            in = new java.io.FileInputStream(f);
            byte[] buf = new byte[max];
            int off = 0;
            int n;
            while (off < max && (n = in.read(buf, off, max - off)) > 0) off += n;
            return new String(buf, 0, off, "UTF-8");
        } catch (Throwable t) {
            return null;
        } finally {
            if (in != null) try { in.close(); } catch (Throwable ignored) {}
        }
    }

    // ------------------------------------------------------------ 子进程

    private static final class Run {
        int exit;
        String output = "";
    }

    private static Run runTool(Context app, File node, File tool, String... args) throws IOException {
        List<String> cmd = new ArrayList<String>();
        cmd.add(node.getAbsolutePath());
        cmd.add(tool.getAbsolutePath());
        for (int i = 0; i < args.length; i++) cmd.add(args[i]);
        Process p = null;
        try {
            ProcessBuilder pb = new ProcessBuilder(cmd);
            pb.directory(app.getFilesDir());
            pb.redirectErrorStream(true);
            Map<String, String> env = pb.environment();
            File nodeBin = node.getParentFile();
            File runDir = nodeBin == null ? null : nodeBin.getParentFile();
            File libDir = runDir == null ? null : new File(runDir, "lib");
            if (libDir != null && libDir.isDirectory()) {
                env.put("LD_LIBRARY_PATH", libDir.getAbsolutePath());
            }
            env.put("DSH_HOME", EngineEnvironment.dshHome(app).getAbsolutePath());
            env.put("HOME", app.getFilesDir().getAbsolutePath());
            File tmp = new File(app.getCacheDir(), "tmp");
            try { if (!tmp.isDirectory() && !tmp.mkdirs()) { /* 让脚本用系统临时目录 */ } } catch (Throwable ignored) {}
            if (tmp.isDirectory()) env.put("TMPDIR", tmp.getAbsolutePath());
            String oldPath = env.get("PATH");
            StringBuilder path = new StringBuilder();
            if (nodeBin != null) path.append(nodeBin.getAbsolutePath()).append(':');
            path.append("/system/bin:/system/xbin");
            if (oldPath != null && oldPath.length() > 0) path.append(':').append(oldPath);
            env.put("PATH", path.toString());

            p = pb.start();
            InputStream in = p.getInputStream();
            InputStreamReader reader = new InputStreamReader(in, "UTF-8");
            StringBuilder out = new StringBuilder();
            char[] buf = new char[4096];
            int n;
            while ((n = reader.read(buf)) != -1) {
                out.append(buf, 0, n);
                if (out.length() > MAX_OUTPUT_KEEP) out.delete(0, out.length() - MAX_OUTPUT_KEEP / 2);
            }
            try { reader.close(); } catch (Throwable ignored) {}
            int code;
            try {
                code = p.waitFor();
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
                throw new IOException("备份脚本被中断");
            }
            Run r = new Run();
            r.exit = code;
            r.output = out.toString();
            return r;
        } finally {
            if (p != null) try { p.destroy(); } catch (Throwable ignored) {}
        }
    }

    // ------------------------------------------------------------ 输出解析 / 小工具

    private static String findBackupPath(String output) {
        if (output == null) return null;
        Matcher m = BACKUP_PATH.matcher(output);
        String last = null;
        while (m.find()) last = m.group(1);
        return last;
    }

    /** 子进程失败时挑一行给人看的：优先 ❌ / Error:，否则最后一行非空输出。 */
    private static String reason(String output) {
        if (output == null) return "脚本没有输出";
        String[] lines = output.replace('\r', '\n').split("\n");
        String lastNonEmpty = null;
        String marked = null;
        for (int i = 0; i < lines.length; i++) {
            String s = lines[i].trim();
            if (s.isEmpty()) continue;
            lastNonEmpty = s;
            if (s.indexOf("❌") >= 0 || s.indexOf("Error:") >= 0 || s.indexOf("错误") >= 0) marked = s;
        }
        String pick = marked != null ? marked : lastNonEmpty;
        if (pick == null) return "脚本没有输出";
        return truncate(pick.replace("❌", "").trim(), 200);
    }

    private static String tail(String output) {
        if (output == null) return "";
        String s = output.replace('\r', '\n').trim();
        return s.length() <= 400 ? s : s.substring(s.length() - 400);
    }

    private static String shortMsg(Throwable t, String fallback) {
        if (t == null) return fallback;
        String m = t.getMessage();
        if (m == null || m.trim().isEmpty()) m = t.getClass().getSimpleName();
        return truncate(m.trim(), 220);
    }

    private static String truncate(String s, int max) {
        if (s == null) return "";
        if (s.length() <= max) return s;
        return s.substring(0, max - 1) + "…";
    }

    private static boolean safeModeActive(Context app) {
        try {
            SharedPreferences sp = app.getSharedPreferences(EnginePorts.PREFS, Context.MODE_PRIVATE);
            return sp.getBoolean(KEY_SAFE_MODE, false);
        } catch (Throwable t) {
            return false;
        }
    }

    private static boolean begin() {
        return BUSY.compareAndSet(false, true);
    }

    private static void end() {
        BUSY.set(false);
    }

    private static void toast(final Context app, final String msg) {
        if (app == null || msg == null || msg.isEmpty()) return;
        try {
            new Handler(Looper.getMainLooper()).post(new Runnable() {
                public void run() {
                    try {
                        com.deepseek.harness.i18n.NativeText.toast(app, msg, Toast.LENGTH_SHORT);
                    } catch (Throwable ignored) {}
                }
            });
        } catch (Throwable ignored) {}
    }

    private static String ok() {
        return "{\"ok\":true}";
    }

    private static String fail(String msg) {
        try {
            JSONObject o = new JSONObject();
            o.put("ok", false);
            o.put("msg", msg == null || msg.isEmpty() ? "操作失败" : msg);
            return o.toString();
        } catch (Throwable t) {
            return "{\"ok\":false,\"msg\":\"操作失败\"}";
        }
    }
}

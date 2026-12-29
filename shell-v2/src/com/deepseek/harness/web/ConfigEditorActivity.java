package com.deepseek.harness.web;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import com.deepseek.harness.upgrade.PayloadLayout;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

/**
 * App 内的配置文档编辑器（设置页「打开配置文件」的落点）。
 *
 * 那份文档躺在 App 私有目录，外部编辑器既打不开也写不回去，所以由壳自己给编辑界面：
 * 保存前校验 YAML，留一份 .bak-edit 可回退，保存后提示重启引擎生效。
 */
public class ConfigEditorActivity extends Activity {

    private static final String EXTRA_PATH = "config_doc_path";

    private static final int D_BG = 0xFF151517;
    private static final int D_CARD = 0xFF232324;
    private static final int D_TEXT = 0xFFE6EDF3;
    private static final int D_DIM = 0xFF8B98A9;
    private static final int D_LINE = 0x1FFFFFFF;
    private static final int L_BG = 0xFFF5F6F8;
    private static final int L_CARD = 0xFFFFFFFF;
    private static final int L_TEXT = 0xFF1F2328;
    private static final int L_DIM = 0xFF6B7280;
    private static final int L_LINE = 0x14000000;
    private static final int ACCENT = 0xFF4D8DFF;

    private boolean dark;
    private int BG, CARD, TEXT, DIM, LINE;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private File document;
    private EditText editor;
    private TextView saveButton;
    private boolean saving;

    /** 桥接线程调用：主线程拉起编辑器，已有实例就复用它。 */
    public static void open(final Context context, final String canonicalPath) {
        if (context == null || canonicalPath == null || canonicalPath.isEmpty()) return;
        final Context app = context.getApplicationContext();
        new Handler(Looper.getMainLooper()).post(new Runnable() {
            public void run() {
                try {
                    Intent intent = new Intent(app, ConfigEditorActivity.class);
                    intent.putExtra(EXTRA_PATH, canonicalPath);
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                    app.startActivity(intent);
                } catch (Throwable ignored) {
                }
            }
        });
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        dark = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;
        if (dark) { BG = D_BG; CARD = D_CARD; TEXT = D_TEXT; DIM = D_DIM; LINE = D_LINE; }
        else      { BG = L_BG; CARD = L_CARD; TEXT = L_TEXT; DIM = L_DIM; LINE = L_LINE; }
        getWindow().setBackgroundDrawable(new ColorDrawable(BG));
        applySystemBarColors();

        String path = getIntent() == null ? null : getIntent().getStringExtra(EXTRA_PATH);
        if (path == null || path.isEmpty()) {
            toast("没有要打开的配置文件");
            finish();
            return;
        }
        document = new File(path);
        String text;
        try {
            text = readText(document);
        } catch (Throwable t) {
            toast("读取配置文件失败：" + t.getMessage());
            finish();
            return;
        }
        setContentView(buildPage(text));
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        // singleTop 复用旧实例时重新读一份，别把上一次的编辑残留带进来。
        String path = intent == null ? null : intent.getStringExtra(EXTRA_PATH);
        if (path == null || path.isEmpty()) return;
        document = new File(path);
        try {
            if (editor != null) editor.setText(readText(document));
        } catch (Throwable t) {
            toast("读取配置文件失败：" + t.getMessage());
        }
    }

    @Override
    public void onBackPressed() {
        finish();
    }

    private void applySystemBarColors() {
        try {
            android.view.Window w = getWindow();
            w.setStatusBarColor(BG);
            w.setNavigationBarColor(BG);
            int flags = w.getDecorView().getSystemUiVisibility();
            if (!dark) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            else flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            w.getDecorView().setSystemUiVisibility(flags);
        } catch (Throwable ignored) {
        }
    }

    private View buildPage(String text) {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BG);
        root.setFitsSystemWindows(true);

        root.addView(buildTopBar(), new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(52)));

        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.VERTICAL);
        head.setPadding(dp(18), dp(4), dp(18), dp(2));

        TextView pathView = new TextView(this);
        pathView.setText(document.getAbsolutePath());
        pathView.setTextSize(11.5f);
        pathView.setTextColor(DIM);
        head.addView(pathView);

        TextView hint = new TextView(this);
        hint.setText("保存后重启引擎生效；保存前会校验 YAML，改坏了可点「撤销保存」回到上一份。");
        hint.setTextSize(12f);
        hint.setTextColor(DIM);
        hint.setPadding(0, dp(4), 0, 0);
        head.addView(hint);
        root.addView(head, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        editor = new EditText(this);
        editor.setTypeface(Typeface.MONOSPACE);
        editor.setTextSize(12f);
        editor.setTextColor(TEXT);
        editor.setGravity(Gravity.TOP | Gravity.START);
        editor.setInputType(InputType.TYPE_CLASS_TEXT
                | InputType.TYPE_TEXT_FLAG_MULTI_LINE
                | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        editor.setHorizontallyScrolling(false);
        editor.setMinLines(10);
        editor.setBackground(roundRect(CARD, 14, 1, LINE));
        editor.setPadding(dp(14), dp(12), dp(14), dp(12));
        editor.setText(text);
        editor.setSelection(0);
        LinearLayout.LayoutParams editorLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1);
        editorLp.setMargins(dp(14), dp(10), dp(14), dp(6));
        root.addView(editor, editorLp);

        final File backup = backupOf();
        LinearLayout acts = new LinearLayout(this);
        acts.setOrientation(LinearLayout.HORIZONTAL);
        acts.setGravity(Gravity.CENTER_VERTICAL);
        acts.setPadding(dp(14), dp(6), dp(14), dp(14));
        if (backup.isFile()) {
            TextView undo = actionButton("撤销保存", false, new View.OnClickListener() {
                @Override public void onClick(View v) { undoLastSave(); }
            });
            acts.addView(undo);
        }
        View spacer = new View(this);
        acts.addView(spacer, new LinearLayout.LayoutParams(0, 1, 1));
        TextView cancel = actionButton("取消", false, new View.OnClickListener() {
            @Override public void onClick(View v) { finish(); }
        });
        acts.addView(cancel);
        saveButton = actionButton("保存", true, new View.OnClickListener() {
            @Override public void onClick(View v) { save(); }
        });
        LinearLayout.LayoutParams saveLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        saveLp.leftMargin = dp(8);
        acts.addView(saveButton, saveLp);
        root.addView(acts, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return root;
    }

    private View buildTopBar() {
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(BG);
        bar.setPadding(dp(6), 0, dp(16), 0);

        View back = new View(this) {
            private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
            @Override protected void onDraw(Canvas canvas) {
                p.setColor(TEXT);
                p.setStrokeWidth(Math.max(2, dp(2)));
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeCap(Paint.Cap.ROUND);
                p.setStrokeJoin(Paint.Join.ROUND);
                float cx = getWidth() / 2f, cy = getHeight() / 2f, s = dp(8);
                Path path = new Path();
                path.moveTo(cx + s * 0.55f, cy - s);
                path.lineTo(cx - s * 0.55f, cy);
                path.lineTo(cx + s * 0.55f, cy + s);
                canvas.drawPath(path, p);
            }
        };
        back.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { finish(); }
        });
        bar.addView(back, new LinearLayout.LayoutParams(dp(44), dp(44)));

        TextView title = new TextView(this);
        title.setText("配置文件");
        title.setTextSize(18f);
        title.setTextColor(TEXT);
        title.setPadding(dp(6), 0, 0, 0);
        bar.addView(title, new LinearLayout.LayoutParams(0,
                ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        return bar;
    }

    private TextView actionButton(String label, boolean primary, View.OnClickListener click) {
        TextView b = new TextView(this);
        b.setText(label);
        b.setTextSize(14f);
        b.setTextColor(primary ? Color.WHITE : TEXT);
        b.setGravity(Gravity.CENTER);
        b.setPadding(dp(18), dp(10), dp(18), dp(10));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(primary ? ACCENT : CARD);
        bg.setCornerRadius(dp(22));
        if (!primary) bg.setStroke(Math.max(1, dp(1)), LINE);
        b.setBackground(bg);
        b.setClickable(true);
        b.setOnClickListener(click);
        return b;
    }

    private File backupOf() {
        return new File(document.getParentFile(), document.getName() + ".bak-edit");
    }

    private void save() {
        if (saving) return;
        String body = editor == null ? "" : editor.getText().toString();
        if (body.trim().isEmpty()) { toast("内容是空的，没有保存"); return; }
        if (!body.endsWith("\n")) body = body + "\n";
        final String content = body;
        final File file = document;
        final File backup = backupOf();
        saving = true;
        saveButton.setEnabled(false);
        new Thread(new Runnable() {
            @Override public void run() {
                final String problem = yamlProblem(content);
                if (problem != null) {
                    ui.post(new Runnable() {
                        @Override public void run() {
                            saving = false;
                            saveButton.setEnabled(true);
                            new AlertDialog.Builder(ConfigEditorActivity.this)
                                    .setTitle("没有保存：这份 YAML 解析不了")
                                    .setMessage(problem)
                                    .setPositiveButton("知道了", null)
                                    .show();
                        }
                    });
                    return;
                }
                try {
                    if (file.isFile()) writeText(backup, readText(file));
                    writeText(file, content);
                } catch (final Throwable t) {
                    ui.post(new Runnable() {
                        @Override public void run() {
                            saving = false;
                            saveButton.setEnabled(true);
                            toast("保存失败：" + t.getMessage());
                        }
                    });
                    return;
                }
                ui.post(new Runnable() {
                    @Override public void run() {
                        toast("已保存，重启引擎后生效");
                        finish();
                    }
                });
            }
        }, "config-save").start();
    }

    private void undoLastSave() {
        final File file = document;
        final File backup = backupOf();
        if (!backup.isFile()) { toast("没有可撤回的备份"); return; }
        try {
            writeText(file, readText(backup));
        } catch (Throwable t) {
            toast("还原失败：" + t.getMessage());
            return;
        }
        toast("已回到上一份备份（重启引擎生效）");
        finish();
    }

    /** YAML 语法检查；返回 null 表示没毛病（或本机没有校验器，交给内核自己报）。 */
    private String yamlProblem(String body) {
        // 与引擎同一代运行时：新布局 node/yaml 都在 gen/<active>/ 下，不能拼回旧 payload 根。
        File payload = PayloadLayout.resolveRuntimeRoot(getFilesDir(), new File(getFilesDir(), "payload"));
        File node = new File(payload, "runtime/bin/node");
        File yaml = new File(payload,
                "dshroot/lib/node_modules/@deepseek-ai/dsh/node_modules/yaml");
        if (!node.isFile() || !yaml.isDirectory()) return null;
        File tmp = null;
        try {
            tmp = File.createTempFile("cfg-check-", ".yml", getCacheDir());
            writeText(tmp, body);
            ProcessBuilder pb = new ProcessBuilder(node.getAbsolutePath(), "-e",
                    "const fs=require('fs');const Y=require(process.argv[2]);"
                            + "try{Y.parse(fs.readFileSync(process.argv[1],'utf8'))}catch(e){"
                            + "console.error(String(e&&e.message||e));process.exit(3)}",
                    tmp.getAbsolutePath(), yaml.getAbsolutePath());
            pb.redirectErrorStream(true);
            Process process = pb.start();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[2048];
            int n;
            while ((n = process.getInputStream().read(buf)) > 0) out.write(buf, 0, n);
            process.getInputStream().close();
            int status = process.waitFor();
            if (status == 0) return null;
            String message = out.toString("UTF-8").trim();
            if (message.isEmpty()) message = "内核的 YAML 解析器拒绝了这份内容（退出码 " + status + "）";
            return message;
        } catch (Throwable t) {
            return null;
        } finally {
            if (tmp != null) tmp.delete();
        }
    }

    private static String readText(File file) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        FileInputStream in = new FileInputStream(file);
        try {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        } finally {
            try { in.close(); } catch (Throwable ignored) {}
        }
        return out.toString("UTF-8");
    }

    private static void writeText(File file, String text) throws IOException {
        File parent = file.getAbsoluteFile().getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) {
            throw new IOException("建不了目录 " + parent);
        }
        FileOutputStream out = new FileOutputStream(file, false);
        try {
            out.write(text.getBytes(StandardCharsets.UTF_8));
            out.flush();
            out.getFD().sync();
        } finally {
            try { out.close(); } catch (Throwable ignored) {}
        }
    }

    private GradientDrawable roundRect(int fill, int radiusDp, int strokeDp, int strokeColor) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(radiusDp));
        if (strokeDp > 0) d.setStroke(Math.max(1, dp(strokeDp)), strokeColor);
        return d;
    }

    private void toast(String s) {
        try {
            com.deepseek.harness.i18n.NativeText.toast(getApplicationContext(), s, Toast.LENGTH_LONG);
        } catch (Throwable ignored) {
        }
    }

    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}

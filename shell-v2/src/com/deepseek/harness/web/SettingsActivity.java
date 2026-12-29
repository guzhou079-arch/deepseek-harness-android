package com.deepseek.harness.web;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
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
import android.widget.ScrollView;
import android.widget.TextView;

import com.deepseek.harness.app.EnginePorts;
import com.deepseek.harness.app.EngineSupervisor;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.Charset;

/**
 * 原生设置页（引擎 / 关于）。
 *
 * 为什么这一页不用网页实现：壳层的引擎端口、版本与内核信息不属于内核前端的数据，
 * 网页侧拿不到也改不了；放在原生 View 里，壳换皮/内核升级都不牵这条线。
 *
 * 引擎端口改动：先落盘，再让 EngineSupervisor 收掉旧端口引擎、把系统桥挪过去并在新端口重拉。
 * 只改 SharedPreferences 不换运行态的话，当前进程仍指着旧端口，重启前都不会生效。
 */
public class SettingsActivity extends Activity {

    // ==================== 标度（全部 dp，唯一真值）====================
    private static final int ROW_MIN_H = 52;
    private static final int ROW_PAD_X = 16;
    private static final int PAGE_PAD_X = 12;
    private static final int RADIUS_MD = 20;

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

    private boolean dark;
    private int BG, CARD, TEXT, DIM, LINE;

    private final Handler ui = new Handler(Looper.getMainLooper());

    // ==================== 生命周期 ====================

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        dark = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;
        if (dark) { BG = D_BG; CARD = D_CARD; TEXT = D_TEXT; DIM = D_DIM; LINE = D_LINE; }
        else      { BG = L_BG; CARD = L_CARD; TEXT = L_TEXT; DIM = L_DIM; LINE = L_LINE; }

        getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(BG));
        applySystemBarColors();

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BG);
        root.setFitsSystemWindows(true);

        root.addView(buildTopBar(),
                new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(52)));

        ScrollView scroll = new ScrollView(this);
        scroll.setVerticalScrollBarEnabled(false);
        scroll.setFillViewport(true);

        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(PAGE_PAD_X), dp(2), dp(PAGE_PAD_X), dp(28));
        scroll.addView(content, new ScrollView.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        buildEngineSection(content);
        buildAboutSection(content);

        root.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        setContentView(root);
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
        } catch (Throwable ignored) {}
    }

    // ==================== 骨架 ====================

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
        title.setText("设置");
        title.setTextSize(18);
        title.setTextColor(TEXT);
        title.setPadding(dp(6), 0, 0, 0);
        bar.addView(title, new LinearLayout.LayoutParams(0,
                ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        return bar;
    }

    private void section(LinearLayout parent, String title) {
        TextView t = new TextView(this);
        t.setText(title);
        t.setTextSize(13);
        t.setTextColor(DIM);
        t.setPadding(dp(6), dp(18), dp(6), dp(6));
        parent.addView(t);
    }

    private LinearLayout group(LinearLayout parent) {
        LinearLayout g = new LinearLayout(this);
        g.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg = roundRect(CARD, RADIUS_MD, 1, LINE);
        g.setBackground(bg);
        g.setClipToOutline(true);
        parent.addView(g, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return g;
    }

    private GradientDrawable roundRect(int fill, int radiusDp, int strokeDp, int strokeColor) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(radiusDp));
        if (strokeDp > 0) d.setStroke(Math.max(1, dp(strokeDp)), strokeColor);
        return d;
    }

    private LinearLayout rowBase() {
        LinearLayout r = new LinearLayout(this);
        r.setOrientation(LinearLayout.HORIZONTAL);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setMinimumHeight(dp(ROW_MIN_H));
        r.setPadding(dp(ROW_PAD_X), dp(11), dp(ROW_PAD_X), dp(11));
        return r;
    }

    private void divider(LinearLayout group) {
        View line = new View(this);
        line.setBackgroundColor(LINE);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(0.5f)));
        lp.leftMargin = dp(ROW_PAD_X);
        group.addView(line, lp);
    }

    private LinearLayout textBlock(String title, String sub) {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        TextView t = new TextView(this);
        t.setText(title);
        t.setTextSize(16);
        t.setTextColor(TEXT);
        c.addView(t, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        if (sub != null && sub.length() > 0) {
            TextView s = new TextView(this);
            s.setText(sub);
            s.setTextSize(13);
            s.setTextColor(DIM);
            s.setPadding(0, dp(3), 0, 0);
            c.addView(s, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        }
        return c;
    }

    private TextView valueText(String v) {
        TextView tv = new TextView(this);
        tv.setText(v == null ? "" : v);
        tv.setTextSize(13);
        tv.setTextColor(DIM);
        tv.setPadding(dp(10), 0, 0, 0);
        return tv;
    }

    private void tapRow(LinearLayout group, String title, String sub, String value,
                        View.OnClickListener onClick) {
        if (group.getChildCount() > 0) divider(group);
        LinearLayout r = rowBase();
        r.addView(textBlock(title, sub), new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        if (value != null && value.length() > 0) r.addView(valueText(value));
        if (onClick != null) r.setOnClickListener(onClick);
        group.addView(r, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
    }

    // ==================== 引擎 ====================

    private void buildEngineSection(LinearLayout content) {
        section(content, "引擎");
        LinearLayout g = group(content);

        final int port = EnginePorts.current(this);
        final TextView stateValue = valueText("检测中…");
        divider(g);
        LinearLayout r = rowBase();
        r.addView(textBlock("运行状态", "127.0.0.1:" + port), new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        r.addView(stateValue);
        g.addView(r, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        tapRow(g, "重新检测", null, null, new View.OnClickListener() {
            @Override public void onClick(View v) {
                probeEngine(port, stateValue);
            }
        });
        tapRow(g, "引擎端口",
                EnginePorts.isCustom(this)
                        ? "已自定义（默认 " + EnginePorts.defaultFor(this) + "）"
                        : "默认按安装版本区分",
                String.valueOf(port), new View.OnClickListener() {
                    @Override public void onClick(View v) { showPortDialog(); }
                });
        probeEngine(port, stateValue);
    }

    /** 探一下首页是否应答。只判断「有没有人听」，不解析内容。 */
    private void probeEngine(final int port, final TextView out) {
        out.setText("检测中…");
        new Thread(new Runnable() {
            @Override public void run() {
                String result;
                HttpURLConnection c = null;
                try {
                    c = (HttpURLConnection) new URL("http://127.0.0.1:" + port + "/").openConnection();
                    c.setConnectTimeout(1200);
                    c.setReadTimeout(1200);
                    c.setRequestMethod("GET");
                    c.setInstanceFollowRedirects(false);
                    int code = c.getResponseCode();
                    // 401 也说明引擎在听：只是这一跳没带令牌。
                    result = (code >= 200 && code < 500) ? "运行中" : ("异常 " + code);
                } catch (Throwable e) {
                    result = "未运行";
                } finally {
                    try { if (c != null) c.disconnect(); } catch (Throwable ignored) {}
                }
                final String label = result;
                ui.post(new Runnable() {
                    @Override public void run() { out.setText(label); }
                });
            }
        }).start();
    }

    private void showPortDialog() {
        final LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(20), dp(10), dp(20), 0);

        TextView hint = new TextView(this);
        hint.setTextSize(13);
        hint.setTextColor(DIM);
        hint.setText("范围 " + EnginePorts.MIN_PORT + "–" + EnginePorts.MAX_PORT
                + "；默认值 " + EnginePorts.defaultFor(this)
                + "。通知端口 = 端口 + 1，无障碍端口 = 端口 + 101。");
        box.addView(hint);

        final EditText ed = new EditText(this);
        ed.setInputType(InputType.TYPE_CLASS_NUMBER);
        ed.setText(String.valueOf(EnginePorts.current(this)));
        ed.setSelection(ed.getText().length());
        box.addView(ed, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        new AlertDialog.Builder(this)
                .setTitle("引擎端口")
                .setView(box)
                .setPositiveButton("保存", new DialogInterface.OnClickListener() {
                    @Override public void onClick(DialogInterface d, int which) {
                        int v;
                        try {
                            v = Integer.parseInt(ed.getText().toString().trim());
                        } catch (Throwable t) {
                            toast("请输入数字端口");
                            return;
                        }
                        applyPort(v);
                    }
                })
                .setNeutralButton("恢复默认", new DialogInterface.OnClickListener() {
                    @Override public void onClick(DialogInterface d, int which) {
                        int old = EnginePorts.current(SettingsActivity.this);
                        EnginePorts.reset(SettingsActivity.this);
                        int now = EnginePorts.current(SettingsActivity.this);
                        if (now != old) {
                            switchEngineTo(now);
                            recreate();
                        }
                    }
                })
                .setNegativeButton("取消", null)
                .show();
    }

    private void applyPort(int v) {
        int old = EnginePorts.current(this);
        String err = EnginePorts.save(this, v);
        if (err != null) { toast(err); return; }
        if (v == old) { toast("端口没变，还是 " + v); return; }
        switchEngineTo(v);
        recreate();
    }

    /** 运行态跟上已落盘的新端口：旧引擎回收 + 系统桥迁移 + 新端口重拉，全部在后台线程做。 */
    private void switchEngineTo(final int port) {
        final android.content.Context app = getApplicationContext();
        toast("已改为 " + port + "，正在切换引擎…");
        new Thread(new Runnable() {
            @Override public void run() {
                EngineSupervisor.get(app).switchPort(port);
            }
        }, "settings-port-switch").start();
    }

    private void toast(String s) {
        com.deepseek.harness.i18n.NativeText.toast(this.getApplicationContext(), s,
                android.widget.Toast.LENGTH_SHORT);
    }

    // ==================== 关于 ====================

    private void buildAboutSection(LinearLayout content) {
        section(content, "关于");
        LinearLayout g = group(content);
        tapRow(g, "App 版本", null, appVersion(), null);
        tapRow(g, "内核版本", null, kernelVersion(), null);
        tapRow(g, "内核 revision", null, kernelRevision(), null);
        tapRow(g, "重新查看权限引导", "查看各项权限状态与系统设置入口（不会修改完成状态）",
                null, new View.OnClickListener() {
                    @Override public void onClick(View v) {
                        openOnboardingReopen();
                    }
                });
    }

    /** 重新查看只读浏览：OnboardingActivity 的 reopen 模式不写 done，也不改已有进度。 */
    private void openOnboardingReopen() {
        try {
            Intent i = new Intent(this, OnboardingActivity.class)
                    .putExtra(OnboardingActivity.EXTRA_REOPEN, true);
            if (i.resolveActivity(getPackageManager()) == null) {
                toast("无法打开权限引导");
                return;
            }
            startActivity(i);
        } catch (Throwable t) {
            toast("无法打开权限引导");
        }
    }

    private String appVersion() {
        try {
            PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            return pi.versionName + " (" + pi.versionCode + ")";
        } catch (Throwable e) {
            return "—";
        }
    }

    /** 当前 generation 的元数据（payload/current）；运行中的引擎就是按这份激活的。 */
    private JSONObject currentPayload() {
        File f = new File(getFilesDir(), "payload/current");
        if (!f.isFile()) return null;
        FileInputStream in = null;
        try {
            in = new FileInputStream(f);
            byte[] b = new byte[(int) Math.min(f.length(), 4096)];
            int n = in.read(b);
            if (n <= 0) return null;
            return new JSONObject(new String(b, 0, n, Charset.forName("UTF-8")));
        } catch (Throwable e) {
            return null;
        } finally {
            try { if (in != null) in.close(); } catch (Throwable ignored) {}
        }
    }

    private String kernelVersion() {
        JSONObject cur = currentPayload();
        String v = cur == null ? "" : cur.optString("kernelVersion", "");
        return v == null || v.isEmpty() ? "—" : v;
    }

    private String kernelRevision() {
        // 新布局是 payload/gen/<generation>/dshroot/REVISION；旧的 payload/dshroot 只作回退。
        JSONObject cur = currentPayload();
        String gen = cur == null ? "" : cur.optString("generation", "");
        if (gen != null && gen.length() > 0) {
            String r = readRevision(new File(new File(new File(new File(getFilesDir(),
                    "payload/gen"), gen), "dshroot"), "REVISION"));
            if (r != null) return r;
        }
        String r = readRevision(new File(new File(getFilesDir(), "payload/dshroot"), "REVISION"));
        return r == null ? "—" : r;
    }

    private static String readRevision(File f) {
        FileInputStream in = null;
        try {
            in = new FileInputStream(f);
            byte[] b = new byte[(int) Math.min(f.length(), 128)];
            int n = in.read(b);
            if (n <= 0) return null;
            return new String(b, 0, n, Charset.forName("UTF-8")).trim();
        } catch (Throwable e) {
            return null;
        } finally {
            try { if (in != null) in.close(); } catch (Throwable ignored) {}
        }
    }

    // ==================== 工具 ====================

    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}

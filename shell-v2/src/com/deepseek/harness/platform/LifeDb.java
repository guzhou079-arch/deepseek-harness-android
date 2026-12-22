package com.deepseek.harness.platform;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.os.Environment;

import com.deepseek.harness.app.CoreService;
import com.deepseek.harness.app.EngineEnvironment;
import com.deepseek.harness.upgrade.PayloadLayout;

import java.io.File;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 生活助理（dsh-life）定时任务库的只读视图 + 取消写（/sdcard/DeepSeekHarness/life.db）。
 * 与旧壳 ScheduleBridge 同口径：读不到/正在写时返回 lifeError，不掩盖；取消 life 任务要打开
 * SQLite 写 enabled=0（life.db 里没有取消接口）。
 */
public final class LifeDb {

    public static final class Read {
        public final List<Map<String, Object>> rows = new ArrayList<Map<String, Object>>();
        public String error;
    }

    private LifeDb() {}

    public static File file() {
        return new File(Environment.getExternalStorageDirectory(), "DeepSeekHarness/life.db");
    }

    public static boolean lifeEnabled(Context ctx, String id) throws Exception {
        File f = file();
        if (!f.isFile()) return false;
        SQLiteDatabase db = SQLiteDatabase.openDatabase(f.getAbsolutePath(), null, SQLiteDatabase.OPEN_READONLY);
        try {
            Cursor c = db.rawQuery("SELECT enabled FROM scheduled_tasks WHERE id = ?", new String[]{id});
            try {
                return c.moveToNext() && c.getInt(0) == 1;
            } finally {
                c.close();
            }
        } finally {
            db.close();
        }
    }

    public static Read read(Context ctx) {
        Read out = new Read();
        File f = file();
        if (!f.isFile()) return out;
        SQLiteDatabase db = null;
        Cursor cursor = null;
        try {
            db = SQLiteDatabase.openDatabase(f.getAbsolutePath(), null, SQLiteDatabase.OPEN_READONLY);
            cursor = db.rawQuery(
                    "SELECT id,name,cron_expr,enabled,last_status,next_run_at FROM scheduled_tasks ORDER BY id", null);
            while (cursor.moveToNext()) {
                Map<String, Object> row = new LinkedHashMap<String, Object>();
                row.put("source", "life");
                row.put("id", cursor.getString(0));
                row.put("name", cursor.getString(1));
                row.put("cron_expr", cursor.getString(2) == null ? "" : cursor.getString(2));
                row.put("enabled", Boolean.valueOf(cursor.getInt(3) == 1));
                row.put("last_status", cursor.getString(4) == null ? "" : cursor.getString(4));
                row.put("next_run_at", Long.valueOf(cursor.isNull(5) ? 0L : cursor.getLong(5)));
                out.rows.add(row);
            }
        } catch (Throwable t) {
            out.error = String.valueOf(t);
        } finally {
            if (cursor != null) try { cursor.close(); } catch (Throwable ignored) {}
            if (db != null) try { db.close(); } catch (Throwable ignored) {}
        }
        return out;
    }

    /** 禁用 life 任务；返回受影响行数。 */
    public static int disable(String id) throws Exception {
        File f = file();
        if (!f.isFile()) throw new IllegalArgumentException("生活助理任务库不存在");
        SQLiteDatabase db = SQLiteDatabase.openDatabase(f.getAbsolutePath(), null, SQLiteDatabase.OPEN_READWRITE);
        try {
            ContentValues values = new ContentValues();
            values.put("enabled", 0);
            return db.update("scheduled_tasks", values, "id = ?", new String[]{id});
        } finally {
            db.close();
        }
    }

    /**
     * 到点的 life 唤醒：只跑随包的本地 cron tick 脚本，不提交 AI 提示（旧 ScheduleExecutor.tickLife 语义）。
     * 返回是否执行成功。
     */
    public static boolean tickLocal(Context ctx) {
        final Context app = ctx.getApplicationContext();
        try {
            // 运行时（node/runtime 库）跟引擎同源：优先当前 gen，指针缺失才退旧布局；
            // life.js 始终读共享 DSH_HOME（跨代用户数据），不能去 gen 里找用户态脚本。
            File payload = PayloadLayout.resolveRuntimeRoot(app.getFilesDir(), EngineEnvironment.payloadDir(app));
            File tool = new File(EngineEnvironment.dshHome(app), "skills/dsh-life/scripts/life.js");
            File node = new File(payload, "runtime/bin/node");
            if (!tool.isFile() || !node.isFile()) {
                ScheduleLog.log(app, "生活助理本地 tick 跳过：脚本或 node 缺失（node="
                        + node.getAbsolutePath() + ", tool=" + tool.getAbsolutePath() + "）");
                return false;
            }
            ProcessBuilder pb = new ProcessBuilder(node.getAbsolutePath(), tool.getAbsolutePath(), "tick");
            pb.environment().put("LD_LIBRARY_PATH", new File(payload, "runtime/lib").getAbsolutePath());
            pb.environment().put("PATH", new File(payload, "runtime/bin").getAbsolutePath() + ":/system/bin");
            pb.redirectErrorStream(true);
            Process p = pb.start();
            InputStream in = p.getInputStream();
            byte[] buf = new byte[1024];
            while (in.read(buf) != -1) {
                // drain to avoid blocking child pipes
            }
            in.close();
            int code = p.waitFor();
            ScheduleLog.log(app, "生活助理本地调度完成 exit=" + code);
            return code == 0;
        } catch (Throwable t) {
            ScheduleLog.log(app, "生活助理本地调度失败: " + t);
            return false;
        }
    }
}

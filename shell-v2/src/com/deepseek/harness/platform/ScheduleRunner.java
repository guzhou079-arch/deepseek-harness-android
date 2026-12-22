package com.deepseek.harness.platform;

import android.content.Context;

import com.deepseek.harness.app.CoreService;
import com.deepseek.harness.app.EngineSupervisor;

/**
 * 到点执行一条 app 定时任务：确保引擎在跑 → 等 Supervisor READY（条件轮询、最长 60s）→
 * 用内存当前 token 走引擎 RPC 建会话并提交任务文本 → 通知结果。
 * 不再自己拼 env 起 node（旧 ScheduleExecutor 的两份引擎启动逻辑已废）。
 */
public final class ScheduleRunner {

    private static final long READY_TIMEOUT_MS = 60_000L;

    private ScheduleRunner() {}

    public static void execute(final Context ctx, final String text) {
        if (text == null || text.isEmpty()) return;
        final Context app = ctx.getApplicationContext();
        new Thread(new Runnable() {
            public void run() {
                runTask(app, text);
            }
        }, "schedule-run").start();
    }

    private static void runTask(Context app, String text) {
        ScheduleLog.log(app, "开始执行任务: " + text);
        try {
            CoreService.ensureRunning(app, "schedule-task");
            EngineSupervisor sup = EngineSupervisor.get(app);
            long deadline = System.currentTimeMillis() + READY_TIMEOUT_MS;
            String tokenized = null;
            while (System.currentTimeMillis() < deadline) {
                if (sup.state() == EngineSupervisor.State.READY && sup.tokenizedUrl() != null) {
                    tokenized = sup.tokenizedUrl();
                    break;
                }
                if (sup.state() == EngineSupervisor.State.STOPPED || sup.state() == EngineSupervisor.State.FAILED) {
                    break;
                }
                try {
                    Thread.sleep(250);
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                    break;
                }
            }
            if (tokenized == null) {
                String msg = "引擎 60 秒内未就绪，放弃定时任务: " + text;
                ScheduleLog.log(app, msg);
                notifyResult(app, false, msg);
                return;
            }
            String token = EngineRpc.tokenFromUrl(tokenized);
            if (token == null) {
                String msg = "引擎 token 未公告，无法提交定时任务: " + text;
                ScheduleLog.log(app, msg);
                notifyResult(app, false, msg);
                return;
            }
            EngineRpc rpc = new EngineRpc(sup.enginePort(), token);
            String sessionId = rpc.createSession();
            rpc.prompt(sessionId, text);
            String msg = "任务已提交给 AI，执行结果请查看会话: " + text;
            ScheduleLog.log(app, msg);
            notifyResult(app, true, msg);
        } catch (Throwable t) {
            String msg = "执行异常: " + t;
            ScheduleLog.log(app, msg);
            notifyResult(app, false, msg);
        }
    }

    private static void notifyResult(Context app, boolean ok, String summary) {
        try {
            String title = ok ? "定时任务已提交" : "定时任务提交失败";
            String text = summary.length() > 200 ? summary.substring(0, 200) : summary;
            new AndroidNotifySender(app).send(title, text, "app");
        } catch (Throwable ignored) {
        }
    }
}

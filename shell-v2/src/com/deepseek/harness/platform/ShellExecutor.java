package com.deepseek.harness.platform;

/**
 * 特权命令执行抽象（/shell 路由与 Android 实现的接缝）。
 * 纯逻辑路由只依赖本接口；Android 侧实现负责选通道（Shizuku in-process → root su）
 * 与超时回收，桌面单测用假实现验证路由契约。
 */
public interface ShellExecutor {

    final class Outcome {
        /** 子进程是否正常退出且退出码为 0。 */
        public final boolean ok;
        public final int exitCode;
        public final String stdout;
        public final String stderr;
        public final boolean timedOut;
        /** 非 null 时展示给调用方（通道不可用、执行异常等）。 */
        public final String error;

        public Outcome(boolean ok, int exitCode, String stdout, String stderr, boolean timedOut, String error) {
            this.ok = ok;
            this.exitCode = exitCode;
            this.stdout = stdout == null ? "" : stdout;
            this.stderr = stderr == null ? "" : stderr;
            this.timedOut = timedOut;
            this.error = error;
        }
    }

    Outcome run(String command, int timeoutMs);
}

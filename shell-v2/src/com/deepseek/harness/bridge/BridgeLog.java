package com.deepseek.harness.bridge;

/** 桥日志落点（壳里写 files/diag/bridge.log；单测里回显）。实现必须脱敏：调用方不传 token/body。 */
public interface BridgeLog {
    void log(String line);
}

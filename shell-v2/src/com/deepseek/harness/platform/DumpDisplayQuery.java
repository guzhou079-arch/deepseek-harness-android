package com.deepseek.harness.platform;

/**
 * /dump-display 的 display 过滤参数解析（纯逻辑）。
 * 旧实现：(int) parseDoubleSafe(queryParam(path, "display"), -1)：缺省/非法 → -1（列出全部），
 * 数字可以是小数（截断取整）。
 */
public final class DumpDisplayQuery {

    private DumpDisplayQuery() {}

    /** 返回 -1 表示未指定（列全部 display），否则为目标 displayId。 */
    public static int displayFilter(String raw) {
        if (raw == null || raw.isEmpty()) return -1;
        try {
            return (int) Double.parseDouble(raw);
        } catch (Throwable bad) {
            return -1;
        }
    }
}

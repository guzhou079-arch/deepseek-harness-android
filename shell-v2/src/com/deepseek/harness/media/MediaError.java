package com.deepseek.harness.media;

/** 媒体路由失败：status 是 HTTP 状态；status==200 表示业务失败（{ok:false,code,error}）。 */
public final class MediaError extends Exception {

    public final int status;
    public final String code;

    public MediaError(int status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    public static MediaError invalid(String message) {
        return new MediaError(400, "INVALID", message);
    }

    public static MediaError unsupported(String message) {
        return new MediaError(415, "UNSUPPORTED_FORMAT", message);
    }

    public static MediaError decode(String message) {
        return new MediaError(422, "DECODE_FAILED", message);
    }

    public static MediaError tooLarge(String message) {
        return new MediaError(413, "TOO_LARGE", message);
    }

    /** 有界重试后仍压不进字节预算：业务失败（HTTP 200 + code），不再让上层死循环。 */
    public static MediaError budget(String message) {
        return new MediaError(200, "BUDGET_UNREACHABLE", message);
    }

    public static MediaError busy() {
        return new MediaError(503, "BUSY", "media service is busy; retry shortly");
    }
}

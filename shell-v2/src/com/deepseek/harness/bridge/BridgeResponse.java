package com.deepseek.harness.bridge;

import java.nio.charset.Charset;
import java.util.LinkedHashMap;
import java.util.Map;

/** 桥路由的响应：HTTP 状态 + 头 + 字节体。JSON 响应统一带上 ok/code/error。 */
public final class BridgeResponse {

    private static final Charset UTF8 = Charset.forName("UTF-8");

    public final int status;
    public final String contentType;
    public final Map<String, String> headers;
    public final byte[] body;

    public BridgeResponse(int status, String contentType, Map<String, String> headers, byte[] body) {
        this.status = status;
        this.contentType = contentType == null ? "application/json; charset=utf-8" : contentType;
        this.headers = headers == null ? new LinkedHashMap<String, String>() : headers;
        this.body = body == null ? new byte[0] : body;
    }

    public static BridgeResponse bytes(int status, String contentType, byte[] body, Map<String, String> headers) {
        return new BridgeResponse(status, contentType, headers, body);
    }

    public static BridgeResponse json(int status, String json) {
        return new BridgeResponse(status, "application/json; charset=utf-8", null, json.getBytes(UTF8));
    }

    public static BridgeResponse ok(String jsonBodyWithoutBraces) {
        return json(200, "{\"ok\":true" + (jsonBodyWithoutBraces == null || jsonBodyWithoutBraces.isEmpty() ? "" : "," + jsonBodyWithoutBraces) + "}");
    }

    /** 业务失败：HTTP 200 + {ok:false,code,error}（旧客户端按这个形状解析）。 */
    public static BridgeResponse failure(String code, String error) {
        return json(200, "{\"ok\":false,\"code\":" + q(code) + ",\"error\":" + q(error) + "}");
    }

    /** 传输/安全失败：4xx/5xx + 同样的 JSON 形状。 */
    public static BridgeResponse error(int status, String code, String error) {
        return json(status, "{\"ok\":false,\"code\":" + q(code) + ",\"error\":" + q(error) + "}");
    }

    public static String q(String s) {
        StringBuilder sb = new StringBuilder();
        MiniJson.quote(sb, s == null ? "" : s);
        return sb.toString();
    }
}

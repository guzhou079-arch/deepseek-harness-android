package com.deepseek.harness.app;

import com.deepseek.harness.bridge.BridgeResponse;

/**
 * /status 的响应组装（纯 Java，便于单测）。
 *
 * 免 token 公开视图只保留桥自身信息（协议/端口/路由）；无障碍运行态、当前前台包名、
 * 节点数等字段只对带有效 X-DSH-Token 的调用方返回——旧的无障碍工具/医生脚本/通知插件
 * 都已带 token，公开页面和同机任意 App 不再能顺手读到当前前台包名。
 */
public final class StatusView {

    private static final String ROUTES = "[\"/media\",\"/lock\",\"/pty\",\"/notify\",\"/notifications\","
            + "\"/notifications-wait\",\"/notifications-clear\",\"/notifications-status\",\"/clipboard\","
            + "\"/shell\",\"/schedule\",\"/voice\",\"/tts\",\"/localstt\",\"/nfc\",\"/share\",\"/usage\","
            + "\"/setting\",\"/changelog\",\"/open\",\"/open-file\",\"/overlay\",\"/dump\",\"/dump-display\","
            + "\"/screenshot\",\"/accessibility\",\"/vscreen\",\"/cua\"]";

    private StatusView() {}

    public static String body(boolean authorized, int enginePort, boolean running, String pkg,
                             int nodeCount, int apiLevel, long mediaCacheMaxBytes) {
        StringBuilder sb = new StringBuilder();
        sb.append("{\"ok\":true,\"bridge\":true,\"protocol\":1")
                .append(",\"enginePort\":").append(enginePort)
                .append(",\"bridgePort\":").append(enginePort + 1)
                .append(",\"aliasPort\":").append(enginePort + 101)
                .append(",\"vscreenPort\":8999")
                .append(",\"routes\":").append(ROUTES)
                .append(",\"mediaCacheMaxBytes\":").append(mediaCacheMaxBytes);
        if (authorized) {
            sb.append(",\"running\":").append(running)
                    .append(",\"package\":").append(BridgeResponse.q(pkg == null ? "" : pkg))
                    .append(",\"nodeCount\":").append(nodeCount)
                    .append(",\"canScreenshot\":").append(apiLevel >= 30)
                    .append(",\"apiLevel\":").append(apiLevel);
        }
        sb.append('}');
        return sb.toString();
    }
}

package com.deepseek.harness.platform;

import com.deepseek.harness.bridge.MiniJson;

import java.security.SecureRandom;

/**
 * dshinput（分享/听写）的一次性凭据：每次导航轮换，bootstrap 只设全局变量不轮换。
 * 旧壳 DraftInputBridge 同模型；抽成纯类便于单测「轮换 / 校验 / 未受信文档拒绝」。
 */
public final class DraftInputToken {

    private final SecureRandom random = new SecureRandom();
    private String token;

    public DraftInputToken() {
        rotate();
    }

    /** 生成新凭据（旧凭据立即失效），返回新值。 */
    public synchronized String rotate() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (int i = 0; i < bytes.length; i++) {
            int v = bytes[i] & 0xFF;
            if (v < 16) sb.append('0');
            sb.append(Integer.toHexString(v));
        }
        token = sb.toString();
        return token;
    }

    public synchronized String current() {
        return token;
    }

    /** 注入页面的脚本：幂等，只设全局变量。 */
    public synchronized String bootstrapJs() {
        StringBuilder sb = new StringBuilder("window.__DSH_INPUT_TOKEN=");
        MiniJson.quote(sb, token);
        sb.append(';');
        return sb.toString();
    }

    /** 凭据校验：必须同时满足「当前文档受信」与「凭据等于当前值」。 */
    public synchronized boolean admit(boolean trustedDocument, String credential) {
        return trustedDocument && credential != null && credential.equals(token);
    }
}

package com.deepseek.harness.platform;

import java.nio.charset.Charset;
import java.security.MessageDigest;

/**
 * CUA 应用身份与句柄的纯逻辑。
 *
 * 应用授权 id 必须稳定且 64 位十六进制，随签名证书变化而变化：同包名换了签名不应继承旧授权。
 * appHandle 由壳侧签发，dsh-cua 只把它当不透明字符串回传，格式在这里集中定义。
 */
public final class CuaIdentity {

    private static final Charset UTF8 = Charset.forName("UTF-8");
    private static final String HANDLE_PREFIX = "pkg:";

    private CuaIdentity() {}

    public static String hex(byte[] bytes) {
        if (bytes == null) return "";
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (int i = 0; i < bytes.length; i++) {
            int v = bytes[i] & 0xff;
            sb.append(Character.forDigit((v >> 4) & 0xf, 16));
            sb.append(Character.forDigit(v & 0xf, 16));
        }
        return sb.toString();
    }

    public static String sha256Hex(String text) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return hex(md.digest((text == null ? "" : text).getBytes(UTF8)));
        } catch (Throwable missing) {
            throw new IllegalStateException("SHA-256 unavailable", missing);
        }
    }

    /** authorization.id = sha256("android:" + package + ":" + signerSha256)；无签名信息时用 none 占位。 */
    public static String authorizationId(String pkg, String signerSha256Hex) {
        String signer = signerSha256Hex == null || signerSha256Hex.isEmpty() ? "none" : signerSha256Hex;
        return sha256Hex("android:" + (pkg == null ? "" : pkg) + ":" + signer);
    }

    public static String appHandle(String pkg) {
        return HANDLE_PREFIX + (pkg == null ? "" : pkg);
    }

    /** 从 pkg:&lt;package&gt; 取回包名；不是本壳签发的句柄返回 null。 */
    public static String packageFromHandle(String handle) {
        if (handle == null || !handle.startsWith(HANDLE_PREFIX)) return null;
        String pkg = handle.substring(HANDLE_PREFIX.length());
        return pkg.isEmpty() ? null : pkg;
    }
}

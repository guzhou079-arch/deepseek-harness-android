package com.deepseek.harness.platform;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;

/**
 * 虚拟屏特权 core 的随包清单（构建指纹 + jar sha256）。
 *
 * 运行时只有这一份期望值：VscreenCore 用它校验随包资产、App 私有副本和 8998 的 ping；
 * selfbuild/scripts/javac-vscreen-core.sh 也从这里读常量，构建产物与 assets 副本对不上就直接失败。
 * 改 core 源码时必须同时升 BUILD 指纹并重算 jar 哈希，不能只替换 asset。
 */
public final class VscreenCoreSpec {

    public static final String JAR_ASSET = "vscreen_shizuku.jar";
    public static final int CORE_PORT = 8998;

    /** 与 v118/.../vscreen/Main.java 的 BUILD 保持一致；8998 ping 必须回这个值。 */
    public static final String EXPECTED_BUILD = "vs-token-20261105";

    /** 可复现构建出的 vscreen_shizuku.jar 的 sha256（见 javac-vscreen-core.sh）。 */
    public static final String EXPECTED_JAR_SHA256 =
            "a55a5fd62118fbebdc945210f3eedbd8c51729aeb294a3409129ebe6418dc129";

    private VscreenCoreSpec() {}

    public static boolean isExpectedBuild(String build) {
        return EXPECTED_BUILD.equals(build);
    }

    /** 8998 /vscreen/ping：必须同时是 ok:true 且 build 等于期望指纹。 */
    public static boolean isExpectedPing(String body) {
        if (body == null) return false;
        return body.contains("\"ok\":true")
                && body.contains("\"build\":\"" + EXPECTED_BUILD + "\"");
    }

    /** 从 ping 响应里取 build 字段（仅用于日志/诊断，取不到返回空串）。 */
    public static String pingBuild(String body) {
        if (body == null) return "";
        String key = "\"build\":\"";
        int at = body.indexOf(key);
        if (at < 0) return "";
        int start = at + key.length();
        int end = body.indexOf('"', start);
        return end > start ? body.substring(start, end) : "";
    }

    public static boolean matchesJar(byte[] data) {
        if (data == null || data.length == 0) return false;
        return EXPECTED_JAR_SHA256.equals(sha256Hex(data));
    }

    public static boolean matchesJar(File file) {
        if (file == null || !file.isFile() || file.length() <= 0) return false;
        return EXPECTED_JAR_SHA256.equals(sha256Hex(file));
    }

    public static String sha256Hex(File file) {
        if (file == null || !file.isFile()) return "missing";
        InputStream in = null;
        try {
            in = new FileInputStream(file);
            return sha256Hex(in);
        } catch (Throwable ignored) {
            return "unreadable";
        } finally {
            if (in != null) try { in.close(); } catch (Throwable ignored) {}
        }
    }

    public static String sha256Hex(byte[] data) {
        if (data == null) return "";
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return hex(md.digest(data));
        } catch (Throwable ignored) {
            return "";
        }
    }

    public static String sha256Hex(InputStream in) throws IOException {
        MessageDigest md;
        try {
            md = MessageDigest.getInstance("SHA-256");
        } catch (Throwable missing) {
            throw new IOException("SHA-256 unavailable");
        }
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
        return hex(md.digest());
    }

    private static String hex(byte[] digest) {
        char[] digits = "0123456789abcdef".toCharArray();
        StringBuilder sb = new StringBuilder(digest.length * 2);
        for (int i = 0; i < digest.length; i++) {
            sb.append(digits[(digest[i] >>> 4) & 0xF]);
            sb.append(digits[digest[i] & 0xF]);
        }
        return sb.toString();
    }
}

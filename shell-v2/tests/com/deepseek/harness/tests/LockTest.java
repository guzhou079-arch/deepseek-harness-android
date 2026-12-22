package com.deepseek.harness.tests;

import com.deepseek.harness.bridge.SystemBridge;
import com.deepseek.harness.lock.LockRoute;
import com.deepseek.harness.lock.LockService;

import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * LockService + LockRoute 走真实 SystemBridge 的测试：
 * 同文件两租约互斥、共享租约、超时、真实 OS 锁（独立 JVM 拿不到）、两进程互斥、
 * 持有者进程被 kill -9 后自动放锁（陈旧锁）以及各种失败码。
 */
public final class LockTest {

    private static final String TOKEN = "lock-test-token-0123456789";
    private static final int ENGINE_PORT = 3080;

    private static int checks = 0;
    private static int failures = 0;
    private static int port;
    private static String javaBin;

    public static void main(String[] args) throws Exception {
        File base = Files.createTempDirectory("dsh-lock-test").toFile();
        javaBin = new File(new File(System.getProperty("java.home"), "bin"), "java").getAbsolutePath();
        File lockDir = new File(base, "locks");
        LockService service = new LockService(lockDir);
        List<SystemBridge.Registration> routes = new ArrayList<SystemBridge.Registration>();
        routes.add(new SystemBridge.Registration("/lock", new LockRoute(service, null), 64 * 1024, false));
        SystemBridge bridge = new SystemBridge(0, ENGINE_PORT, TOKEN, null, routes);
        port = bridge.start();
        try {
            long myPid = ProcessHandle.current().pid();
            File lockFile = new File(base, "session.lock");
            String path = lockFile.getAbsolutePath();
            File actualLockFile = new File(lockDir, LockService.lockFileName(lockFile.getCanonicalPath()));

            TestHttp.Res r = TestHttp.get(port, "/lock/status?path=" + enc(path), null);
            eq("lock route requires token (401)", 401, r.status);

            r = TestHttp.get(port, "/lock/acquire", TOKEN);
            eq("GET /lock/acquire -> 405", 405, r.status);

            r = acquire(path, "ex", myPid, 0, 0);
            eq("acquire ex ok", 200, r.status);
            check("acquire does not create the target file", !lockFile.exists());
            check("lock file lives in dedicated lock dir",
                    actualLockFile.getParentFile().equals(lockDir) && actualLockFile.getName().endsWith(".lock"));
            String lockId = field(r.text(), "lockId");
            check("acquire returns lockId", lockId != null && lockId.length() >= 16);
            check("acquire returns expiresAt > now", num(r.text(), "expiresAt") > System.currentTimeMillis());

            r = acquire(path, "ex", myPid, 0, 0);
            check("second acquire same owner -> EAGAIN business failure", r.status == 200 && r.text().contains("\"ok\":false") && r.text().contains("\"EAGAIN\""));

            long t0 = System.currentTimeMillis();
            r = acquire(path, "ex", myPid, 0, 300);
            long elapsed = System.currentTimeMillis() - t0;
            check("acquire with timeoutMs=300 -> TIMEOUT code", r.status == 200 && r.text().contains("\"TIMEOUT\""));
            check("timeout really waited (~300ms, got " + elapsed + "ms)", elapsed >= 250 && elapsed < 5000);

            r = TestHttp.get(port, "/lock/status?path=" + enc(path), TOKEN);
            eq("status locked", 200, r.status);
            check("status shows locked=true", r.text().contains("\"locked\":true"));
            check("status shows holder pid", r.text().contains("\"ownerPid\":" + myPid));
            check("status does not leak lockId", !r.text().contains("lockId"));

            r = TestHttp.get(port, "/lock/status?path=" + enc(path), TOKEN);
            check("status before release ok", r.text().contains("\"locked\":true"));

            // 真实 OS 锁：独立 JVM 对同一文件 tryLock 应该拿不到（BUSY）
            eq("external JVM sees real OS lock (BUSY)", "BUSY", probe(actualLockFile));
            r = renew(lockId);
            check("renew ok", r.status == 200 && r.text().contains("\"ok\":true"));
            r = release(lockId);
            check("release ok", r.status == 200 && r.text().contains("\"ok\":true"));
            eq("external JVM can lock after release (GOT)", "GOT", probe(actualLockFile));
            r = release(lockId);
            check("second release -> STALE", r.status == 200 && r.text().contains("\"STALE\""));

            // 共享租约：两个 sh 可并存；ex 不能插队
            String lockIdA = field(acquire(path, "sh", myPid, 0, 0).text(), "lockId");
            String lockIdB = field(acquire(path, "sh", myPid, 0, 0).text(), "lockId");
            check("two shared leases ok", lockIdA != null && lockIdB != null && !lockIdA.equals(lockIdB));
            r = acquire(path, "ex", myPid, 0, 0);
            check("ex while shared -> EAGAIN", r.status == 200 && r.text().contains("\"EAGAIN\""));
            r = TestHttp.get(port, "/lock/status?path=" + enc(path), TOKEN);
            check("status shows 2 holders", count(r.text(), "\"ownerPid\"") == 2);
            release(lockIdA);
            release(lockIdB);
            r = TestHttp.get(port, "/lock/status?path=" + enc(path), TOKEN);
            check("status unlocked after releasing shared", r.text().contains("\"locked\":false"));

            // 失败码
            r = acquire(new File(base, "missing-dir/x.lock").getAbsolutePath(), "ex", myPid, 0, 0);
            check("missing parent dir -> NOT_FOUND", r.text().contains("\"NOT_FOUND\""));
            r = acquire(path, "xx", myPid, 0, 0);
            eq("bad mode -> 400 INVALID", 400, r.status);
            r = acquireWithStart(path, myPid, 12345L);
            check("ownerStartTicks mismatch -> STALE", r.text().contains("\"STALE\""));
            r = acquire(path, "ex", 999999, 0, 0);
            check("dead ownerPid -> STALE", r.text().contains("\"STALE\""));
            r = TestHttp.json(port, "/lock/acquire", "{bad json", TOKEN);
            eq("malformed json -> 400", 400, r.status);

            // 两进程互斥 + 陈旧锁（kill -9 持有者后 ≤ 数秒自动放锁）
            File p2 = new File(base, "two-proc/session.lock");
            p2.getParentFile().mkdirs();
            Process holder = spawnHolder(port, p2.getAbsolutePath(), 30000);
            String line;
            long pid2 = -1;
            while ((line = readLine(holder)) != null) {
                if (line.startsWith("ACQUIRE_RESULT")) {
                    check("child JVM acquired lock", line.contains("\"ok\":true"));
                    break;
                }
            }
            pid2 = holder.pid();
            TestHttp.Res r2 = acquire(p2.getAbsolutePath(), "ex", myPid, 0, 0);
            check("parent blocked by child lease -> EAGAIN", r2.text().contains("\"EAGAIN\""));
            r = TestHttp.get(port, "/lock/status?path=" + enc(p2.getAbsolutePath()), TOKEN);
            check("status reports child pid", r.text().contains("\"ownerPid\":" + pid2));
            holder.destroyForcibly();
            holder.waitFor();
            long started = System.currentTimeMillis();
            boolean got = false;
            while (System.currentTimeMillis() - started < 8000) {
                TestHttp.Res retry = acquire(p2.getAbsolutePath(), "ex", myPid, 0, 0);
                if (retry.text().contains("\"ok\":true")) {
                    got = true;
                    release(field(retry.text(), "lockId"));
                    break;
                }
                Thread.sleep(100);
            }
            long took = System.currentTimeMillis() - started;
            check("stale lock auto-released after holder death (took " + took + "ms, target <=10s)", got);
        } finally {
            service.close();
            bridge.stop();
        }
        System.out.println(failures == 0 ? "LockTest ALL PASS (" + checks + " checks)" : "LockTest FAILED (" + failures + " of " + checks + ")");
        if (failures > 0) System.exit(1);
    }

    private static Process spawnHolder(int bridgePort, String path, int holdMs) throws Exception {
        ProcessBuilder pb = new ProcessBuilder(javaBin, "-cp", System.getProperty("java.class.path"),
                "com.deepseek.harness.tests.LockHolderMain", String.valueOf(bridgePort), TOKEN, path, String.valueOf(holdMs));
        pb.redirectErrorStream(true);
        return pb.start();
    }

    private static String readLine(Process p) {
        try {
            BufferedReader br = new BufferedReader(new InputStreamReader(p.getInputStream(), "UTF-8"));
            return br.readLine();
        } catch (Exception failed) {
            return null;
        }
    }

    private static String probe(File lockFile) throws Exception {
        ProcessBuilder pb = new ProcessBuilder(javaBin, "-cp", System.getProperty("java.class.path"),
                "com.deepseek.harness.tests.FlockProbeMain", lockFile.getAbsolutePath());
        pb.redirectErrorStream(true);
        Process p = pb.start();
        BufferedReader br = new BufferedReader(new InputStreamReader(p.getInputStream(), "UTF-8"));
        String line = br.readLine();
        p.waitFor();
        return line == null ? "" : line.trim();
    }

    private static TestHttp.Res acquire(String path, String mode, long ownerPid, long startTicks, long timeoutMs) throws Exception {
        String body = "{\"path\":" + q(path) + ",\"mode\":\"" + mode + "\",\"ownerPid\":" + ownerPid
                + ",\"ownerStartTicks\":" + startTicks + ",\"timeoutMs\":" + timeoutMs + "}";
        return send("/lock/acquire", body);
    }

    private static TestHttp.Res acquireWithStart(String path, long ownerPid, long startTicks) throws Exception {
        String body = "{\"path\":" + q(path) + ",\"mode\":\"ex\",\"ownerPid\":" + ownerPid
                + ",\"ownerStartTicks\":" + startTicks + ",\"timeoutMs\":0}";
        return send("/lock/acquire", body);
    }

    private static TestHttp.Res renew(String lockId) throws Exception {
        return send("/lock/renew", "{\"lockId\":" + q(lockId) + "}");
    }

    private static TestHttp.Res release(String lockId) throws Exception {
        return send("/lock/release", "{\"lockId\":" + q(lockId) + "}");
    }

    private static TestHttp.Res send(String path, String body) throws Exception {
        return TestHttp.json(port, path, body, TOKEN);
    }

    private static String q(String s) {
        return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
    }

    private static String enc(String s) {
        try {
            return java.net.URLEncoder.encode(s, "UTF-8");
        } catch (Exception impossible) {
            return s;
        }
    }

    private static String field(String json, String key) {
        String needle = "\"" + key + "\":\"";
        int at = json.indexOf(needle);
        if (at < 0) return null;
        int start = at + needle.length();
        int end = json.indexOf('"', start);
        return end < 0 ? null : json.substring(start, end);
    }

    private static long num(String json, String key) {
        String needle = "\"" + key + "\":";
        int at = json.indexOf(needle);
        if (at < 0) return -1;
        int start = at + needle.length();
        int end = start;
        while (end < json.length() && (Character.isDigit(json.charAt(end)) || json.charAt(end) == '-')) end++;
        try {
            return Long.parseLong(json.substring(start, end));
        } catch (NumberFormatException bad) {
            return -1;
        }
    }

    private static int count(String haystack, String needle) {
        int n = 0;
        int from = 0;
        while (true) {
            int at = haystack.indexOf(needle, from);
            if (at < 0) return n;
            n++;
            from = at + needle.length();
        }
    }

    private static void check(String name, boolean ok) {
        checks++;
        if (ok) System.out.println("ok   " + name);
        else {
            failures++;
            System.out.println("FAIL " + name);
        }
    }

    private static void eq(String name, Object expected, Object actual) {
        boolean ok = expected == null ? actual == null : expected.equals(actual);
        check(name + (ok ? "" : " (expected " + expected + ", got " + actual + ")"), ok);
    }
}

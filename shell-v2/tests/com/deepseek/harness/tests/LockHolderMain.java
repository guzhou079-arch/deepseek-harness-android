package com.deepseek.harness.tests;

import java.util.LinkedHashMap;
import java.util.Map;

/** LockTest 的子进程：通过真实桥拿一把排他锁并按自身 pid 持有。用法：<port> <token> <path> <holdMs> [ownerFd] */
public final class LockHolderMain {

    public static void main(String[] args) throws Exception {
        int port = Integer.parseInt(args[0]);
        String token = args[1];
        String path = args[2];
        int holdMs = Integer.parseInt(args[3]);
        int ownerFd = args.length > 4 ? Integer.parseInt(args[4]) : -1;
        long pid = ProcessHandle.current().pid();
        Map<String, String> h = new LinkedHashMap<String, String>();
        h.put("X-DSH-Token", token);
        h.put("Content-Type", "application/json");
        String body = "{\"path\":" + quote(path) + ",\"mode\":\"ex\",\"ownerPid\":" + pid
                + ",\"ownerFd\":" + ownerFd + ",\"timeoutMs\":0}";
        TestHttp.Res res = TestHttp.request(port, "POST", "/lock/acquire", h, body.getBytes(TestHttp.UTF8));
        System.out.println("ACQUIRE_RESULT " + res.status + " " + res.text());
        System.out.flush();
        if (holdMs > 0) Thread.sleep(holdMs);
        if (holdMs >= 0) System.exit(0);
        Thread.sleep(60000);
    }

    static String quote(String s) {
        return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
    }
}

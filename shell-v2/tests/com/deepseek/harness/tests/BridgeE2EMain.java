package com.deepseek.harness.tests;

import com.deepseek.harness.bridge.BridgeLog;
import com.deepseek.harness.bridge.SystemBridge;
import com.deepseek.harness.lock.LockRoute;
import com.deepseek.harness.lock.LockService;
import com.deepseek.harness.media.AndroidMediaEngine;
import com.deepseek.harness.media.MediaCache;
import com.deepseek.harness.media.MediaRoute;
import com.deepseek.harness.media.MediaService;
import com.deepseek.harness.pty.PtyRoute;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/**
 * 设备 E2E 的桥进程：在 ART（app_process）里起真实 SystemBridge + /media（AndroidMediaEngine
 * 真 BitmapFactory/compress）+ /lock（LockService）+ /pty（probe）。Node 侧测试从宿主机连
 * 127.0.0.1 打进来，验证 sharp / flock / pty 三个适配包与真实服务端到端的行为。
 *
 * 参数：dataDir token enginePort pythonPath brokerPath
 * 打印一行 BRIDGE_PORT=&lt;port&gt; 后常驻，由测试脚本 kill。
 */
public final class BridgeE2EMain {

    public static void main(String[] args) throws Exception {
        final File dataDir = new File(args[0]);
        dataDir.mkdirs();
        String token = args[1];
        int enginePort = Integer.parseInt(args[2]);
        File python = new File(args[3]);
        File broker = new File(args[4]);
        final File logFile = new File(dataDir, "bridge-e2e.log");
        BridgeLog log = new BridgeLog() {
            public synchronized void log(String line) {
                System.out.println("[" + line + "]");
                System.out.flush();
            }
        };

        LockService lockService = new LockService();
        MediaCache cache = new MediaCache(new File(dataDir, "media-cache"), 200L * 1024 * 1024);
        MediaService media = new MediaService(new AndroidMediaEngine(), cache);
        List<SystemBridge.Registration> routes = new ArrayList<SystemBridge.Registration>();
        routes.add(new SystemBridge.Registration("/media", new MediaRoute(media, log,
                android.os.Environment.getExternalStorageDirectory().getAbsolutePath(),
                dataDir.getAbsolutePath()), 32 * 1024 * 1024, false));
        routes.add(new SystemBridge.Registration("/lock", new LockRoute(lockService, log), 64 * 1024, false));
        routes.add(new SystemBridge.Registration("/pty", new PtyRoute(python, broker), 64 * 1024, false));
        SystemBridge bridge = new SystemBridge(0, enginePort, token, log, routes);
        int port = bridge.start();
        System.out.println("BRIDGE_PORT=" + port);
        System.out.flush();
        while (true) Thread.sleep(3600000L);
    }
}

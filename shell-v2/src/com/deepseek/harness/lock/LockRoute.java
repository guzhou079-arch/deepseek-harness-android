package com.deepseek.harness.lock;

import com.deepseek.harness.bridge.BridgeLog;
import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;

import java.util.List;
import java.util.Map;

/**
 * /lock/* 路由（JSON 契约）：
 *   POST /lock/acquire  {path, mode:"ex"|"sh", ownerPid, ownerStartTicks?, ownerFd?, timeoutMs?}
 *   POST /lock/renew    {lockId}
 *   POST /lock/release  {lockId}
 *   GET  /lock/status?path=
 *
 * 业务失败（EAGAIN/TIMEOUT/STALE/NOT_FOUND）按契约回 HTTP 200 + {ok:false,code,error}，
 * 让客户端按旧式 JSON 处理；参数/格式错才是 400，内部 IO 错 500。
 */
public final class LockRoute implements com.deepseek.harness.bridge.SystemBridge.Route {

    private final LockService service;
    private final BridgeLog log;

    public LockRoute(LockService service, BridgeLog log) {
        this.service = service;
        this.log = log;
    }

    public BridgeResponse handle(BridgeRequest req) {
        String path = req.path;
        try {
            if ("/lock/acquire".equals(path)) return acquire(req);
            if ("/lock/renew".equals(path)) return renew(req);
            if ("/lock/release".equals(path)) return release(req);
            if ("/lock/status".equals(path)) return status(req);
            return BridgeResponse.error(404, "NOT_FOUND", "unknown lock route");
        } catch (LockService.LockFailure failure) {
            return map(failure);
        } catch (IllegalArgumentException badJson) {
            return BridgeResponse.error(400, "INVALID", "bad json: " + badJson.getMessage());
        } catch (RuntimeException unexpected) {
            if (log != null) log.log("LOCK 500 " + path + ": " + unexpected);
            return BridgeResponse.error(500, "INTERNAL", "lock handler failed");
        }
    }

    private BridgeResponse acquire(BridgeRequest req) throws LockService.LockFailure {
        if (!"POST".equals(req.method)) return BridgeResponse.error(405, "METHOD_NOT_ALLOWED", "POST required");
        Map<String, Object> body = MiniJson.parseObject(req.bodyText());
        String path = MiniJson.str(body, "path");
        String mode = MiniJson.str(body, "mode");
        long ownerPidRaw = MiniJson.num(body, "ownerPid", -1);
        long startTicks = MiniJson.num(body, "ownerStartTicks", 0);
        long timeoutMs = MiniJson.num(body, "timeoutMs", 0);
        long ownerFd = MiniJson.num(body, "ownerFd", -1);
        if (ownerPidRaw > Integer.MAX_VALUE || ownerPidRaw < 0) throw new LockService.LockFailure(400, "INVALID", "bad ownerPid");
        if (timeoutMs < 0 || timeoutMs > LockService.MAX_TIMEOUT_MS) {
            throw new LockService.LockFailure(400, "INVALID", "timeoutMs out of range");
        }
        if (ownerFd > Integer.MAX_VALUE) throw new LockService.LockFailure(400, "INVALID", "bad ownerFd");
        LockService.AcquireResult result = service.acquire(path, mode, (int) ownerPidRaw, startTicks, (int) ownerFd, timeoutMs);
        return BridgeResponse.json(200, "{\"ok\":true,\"lockId\":" + BridgeResponse.q(result.lockId)
                + ",\"expiresAt\":" + result.expiresAt + ",\"path\":" + BridgeResponse.q(result.path) + "}");
    }

    private BridgeResponse renew(BridgeRequest req) throws LockService.LockFailure {
        if (!"POST".equals(req.method)) return BridgeResponse.error(405, "METHOD_NOT_ALLOWED", "POST required");
        Map<String, Object> body = MiniJson.parseObject(req.bodyText());
        long expiresAt = service.renew(MiniJson.str(body, "lockId"));
        return BridgeResponse.json(200, "{\"ok\":true,\"expiresAt\":" + expiresAt + "}");
    }

    private BridgeResponse release(BridgeRequest req) throws LockService.LockFailure {
        if (!"POST".equals(req.method)) return BridgeResponse.error(405, "METHOD_NOT_ALLOWED", "POST required");
        Map<String, Object> body = MiniJson.parseObject(req.bodyText());
        service.release(MiniJson.str(body, "lockId"));
        return BridgeResponse.json(200, "{\"ok\":true}");
    }

    private BridgeResponse status(BridgeRequest req) throws LockService.LockFailure {
        String path;
        if ("GET".equals(req.method)) {
            path = req.queryParam("path");
        } else if ("POST".equals(req.method)) {
            Map<String, Object> body = MiniJson.parseObject(req.bodyText());
            path = MiniJson.str(body, "path");
        } else {
            return BridgeResponse.error(405, "METHOD_NOT_ALLOWED", "GET required");
        }
        List<LockService.HolderView> holders = service.status(path);
        StringBuilder sb = new StringBuilder();
        sb.append("{\"ok\":true,\"locked\":").append(!holders.isEmpty()).append(",\"holders\":[");
        for (int i = 0; i < holders.size(); i++) {
            LockService.HolderView v = holders.get(i);
            if (i > 0) sb.append(',');
            sb.append("{\"ownerPid\":").append(v.ownerPid)
                    .append(",\"mode\":").append(BridgeResponse.q(v.mode))
                    .append(",\"acquiredAt\":").append(v.acquiredAt)
                    .append(",\"expiresAt\":").append(v.expiresAt).append('}');
        }
        sb.append("]}");
        return BridgeResponse.json(200, sb.toString());
    }

    private BridgeResponse map(LockService.LockFailure failure) {
        if (log != null) log.log("LOCK " + failure.status + " " + failure.code + ": " + failure.getMessage());
        if (failure.status == 200) return BridgeResponse.failure(failure.code, failure.getMessage());
        return BridgeResponse.error(failure.status, failure.code, failure.getMessage());
    }
}

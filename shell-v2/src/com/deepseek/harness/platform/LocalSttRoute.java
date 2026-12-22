package com.deepseek.harness.platform;

import com.deepseek.harness.bridge.BridgeRequest;
import com.deepseek.harness.bridge.BridgeResponse;
import com.deepseek.harness.bridge.MiniJson;
import com.deepseek.harness.bridge.SystemBridge;

import java.io.File;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * /localstt —— 本地 SenseVoice 转写（壳内 JNI 识别，宿主桥调用）。
 *
 * 路径边界：录音只从 dshhome/tmp、附件或 App 缓存目录读取；模型/词表只从
 * dshhome/voice-models 读取。callers 用 query 传 path/model/tokens，这里先过白名单再交给 LocalAsr。
 */
public final class LocalSttRoute implements SystemBridge.Route {
    public static final String PREFIX = "/localstt";

    private final RestrictedPathPolicy wavPolicy;
    private final RestrictedPathPolicy modelPolicy;

    public LocalSttRoute(File sharedRoot, File filesRoot, File cacheRoot) {
        this.wavPolicy = RestrictedPathPolicy.forLocalSttAudio(sharedRoot, filesRoot, cacheRoot);
        this.modelPolicy = RestrictedPathPolicy.forLocalSttModels(filesRoot);
    }

    @Override
    public BridgeResponse handle(BridgeRequest request) {
        if (request.body != null && request.body.length > 0) {
            // 只接受 query 参数；body 不走这条路由，避免把音频塞进 JSON 再解析。
        }
        String wavPath = request.queryParam("path");
        String modelPath = request.queryParam("model");
        String tokensPath = request.queryParam("tokens");
        if (wavPath == null || wavPath.isEmpty()) {
            return BridgeResponse.failure("LOCAL_STT_FAILED", "缺少录音文件");
        }
        String checkedWav = wavPolicy.check(wavPath);
        if (checkedWav == null) {
            return BridgeResponse.failure("LOCAL_STT_FAILED", "录音路径不在允许范围（附件/缓存）");
        }
        String checkedModel = modelPolicy.check(modelPath);
        if (checkedModel == null) {
            return BridgeResponse.failure("LOCAL_STT_FAILED", "本地识别模型不在 dshhome/voice-models 范围内或未准备");
        }
        String checkedTokens = modelPolicy.check(tokensPath);
        if (checkedTokens == null) {
            return BridgeResponse.failure("LOCAL_STT_FAILED", "本地识别词表不在 dshhome/voice-models 范围内或未准备");
        }
        LocalAsr.Result result = LocalAsr.transcribe(checkedWav, checkedModel, checkedTokens);
        if (!result.ok) return BridgeResponse.failure("LOCAL_STT_FAILED", result.error);
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.TRUE);
        out.put("text", result.text == null ? "" : result.text);
        out.put("elapsedMs", Long.valueOf(result.elapsedMs));
        return BridgeResponse.json(200, MiniJson.stringify(out));
    }
}

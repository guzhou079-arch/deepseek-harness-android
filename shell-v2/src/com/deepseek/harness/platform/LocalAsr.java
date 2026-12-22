package com.deepseek.harness.platform;

import android.util.Log;

import com.k2fsa.sherpa.onnx.FeatureConfig;
import com.k2fsa.sherpa.onnx.OfflineModelConfig;
import com.k2fsa.sherpa.onnx.OfflineRecognizer;
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig;
import com.k2fsa.sherpa.onnx.OfflineSenseVoiceModelConfig;
import com.k2fsa.sherpa.onnx.OfflineStream;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.EOFException;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;

/**
 * 本地 SenseVoice 语音识别（离线）。
 *
 * 为什么不让宿主 Node 直接跑：dsh 树里随包的 sherpa-onnx-node 只有桌面平台的
 * 本地扩展，Android 的 Node 跑不起来。壳里带一份官方 Android JNI 运行时，
 * 由桥路由调用，宿主只负责把录音落盘和取回文本。
 *
 * 推理是同步且耗时的，调用发生在桥的工作线程；实例按模型路径缓存，串行执行。
 */
public final class LocalAsr {
    private static final String TAG = "DSH-LocalAsr";
    private static final int SAMPLE_RATE = 16000;
    // 语音输入是秒级片段：16MB 与宿主 voice.js 的录音上限一致，180 秒再兜住低采样率的
    // 重采样放大（否则 64MB 8k WAV 会解出数千万 float，瞬时上百 MB）。
    private static final long MAX_WAV_BYTES = 16L * 1024 * 1024;
    private static final int MAX_SECONDS = 180;
    private static final Object LOCK = new Object();
    private static OfflineRecognizer recognizer;
    private static String recognizerKey = "";

    public static final class Result {
        public final boolean ok;
        public final String text;
        public final String error;
        public final long elapsedMs;

        Result(boolean ok, String text, String error, long elapsedMs) {
            this.ok = ok;
            this.text = text;
            this.error = error;
            this.elapsedMs = elapsedMs;
        }
    }

    private LocalAsr() {}

    public static Result transcribe(String wavPath, String modelPath, String tokensPath) {
        long started = System.currentTimeMillis();
        if (wavPath == null || wavPath.isEmpty()) return fail("缺少录音文件", started);
        File wav = new File(wavPath);
        if (!wav.isFile()) return fail("录音文件不存在", started);
        if (wav.length() <= 44 || wav.length() > MAX_WAV_BYTES) return fail("录音大小异常", started);
        File model = new File(modelPath == null ? "" : modelPath);
        File tokens = new File(tokensPath == null ? "" : tokensPath);
        if (!model.isFile() || model.length() == 0) return fail("本地识别模型未准备", started);
        if (!tokens.isFile() || tokens.length() == 0) return fail("本地识别词表未准备", started);
        try {
            float[] samples = readWav(wav);
            if (samples.length < SAMPLE_RATE / 4) return fail("录音太短", started);
            synchronized (LOCK) {
                OfflineRecognizer rec = ensureRecognizer(model.getAbsolutePath(), tokens.getAbsolutePath());
                OfflineStream stream = rec.createStream();
                try {
                    stream.acceptWaveform(samples, SAMPLE_RATE);
                    rec.decode(stream);
                    String text = rec.getResult(stream).getText();
                    if (text == null) text = "";
                    return new Result(true, text.trim(), "", System.currentTimeMillis() - started);
                } finally {
                    stream.release();
                }
            }
        } catch (Throwable t) {
            Log.e(TAG, "transcribe failed: " + t);
            return fail("本地识别失败：" + (t.getMessage() == null ? t.getClass().getSimpleName() : t.getMessage()), started);
        }
    }

    private static Result fail(String message, long started) {
        return new Result(false, "", message, System.currentTimeMillis() - started);
    }

    private static OfflineRecognizer ensureRecognizer(String model, String tokens) {
        String key = model + "|" + tokens;
        if (recognizer != null && key.equals(recognizerKey)) return recognizer;
        if (recognizer != null) {
            try { recognizer.release(); } catch (Throwable ignored) {}
            recognizer = null;
            recognizerKey = "";
        }
        FeatureConfig feat = new FeatureConfig();
        feat.setSampleRate(SAMPLE_RATE);
        feat.setFeatureDim(80);
        feat.setDither(0.0f);

        OfflineSenseVoiceModelConfig sense = new OfflineSenseVoiceModelConfig();
        sense.setModel(model);
        sense.setLanguage("auto");
        sense.setUseInverseTextNormalization(true);

        OfflineModelConfig mc = new OfflineModelConfig();
        mc.setSenseVoice(sense);
        mc.setTokens(tokens);
        mc.setNumThreads(2);
        mc.setProvider("cpu");
        mc.setDebug(false);

        OfflineRecognizerConfig rc = new OfflineRecognizerConfig();
        rc.setFeatConfig(feat);
        rc.setModelConfig(mc);
        rc.setDecodingMethod("greedy_search");

        recognizer = new OfflineRecognizer(null, rc);
        recognizerKey = key;
        return recognizer;
    }

    /** 读 PCM16 WAV，转 16k 单声道 float。支持任意采样率/声道的简单线性重采样与混单。 */
    private static float[] readWav(File file) throws IOException {
        DataInputStream in = new DataInputStream(new BufferedInputStream(new FileInputStream(file)));
        try {
            byte[] riff = new byte[12];
            in.readFully(riff);
            if (riff[0] != 'R' || riff[1] != 'I' || riff[2] != 'F' || riff[3] != 'F'
                    || riff[8] != 'W' || riff[9] != 'A' || riff[10] != 'V' || riff[11] != 'E') {
                throw new IOException("不是 WAV 文件");
            }
            int channels = 0, rate = 0, bits = 0, format = 0;
            byte[] data = null;
            while (true) {
                byte[] head = new byte[8];
                try { in.readFully(head); } catch (EOFException eof) { break; }
                String id = new String(head, 0, 4, "US-ASCII");
                long size = ((long) (head[4] & 0xff)) | ((long) (head[5] & 0xff) << 8)
                        | ((long) (head[6] & 0xff) << 16) | ((long) (head[7] & 0xff) << 24);
                if (size < 0 || size > MAX_WAV_BYTES) throw new IOException("WAV 块大小异常");
                if ("fmt ".equals(id)) {
                    byte[] fmt = new byte[(int) size];
                    in.readFully(fmt);
                    if (size < 16) throw new IOException("WAV fmt 太短");
                    format = u16(fmt, 0);
                    channels = u16(fmt, 2);
                    rate = (int) u32(fmt, 4);
                    bits = u16(fmt, 14);
                } else if ("data".equals(id)) {
                    ByteArrayOutputStream out = new ByteArrayOutputStream((int) Math.min(size, 8 * 1024 * 1024));
                    byte[] buf = new byte[8192];
                    long left = size;
                    while (left > 0) {
                        int n = in.read(buf, 0, (int) Math.min(buf.length, left));
                        if (n < 0) break;
                        out.write(buf, 0, n);
                        left -= n;
                    }
                    data = out.toByteArray();
                    break;
                } else {
                    long skipped = 0;
                    while (skipped < size) {
                        long n = in.skip(size - skipped);
                        if (n <= 0) break;
                        skipped += n;
                    }
                }
            }
            if (data == null) throw new IOException("WAV 没有 data 块");
            if (format != 1 || bits != 16) throw new IOException("只支持 PCM16 WAV");
            if (channels < 1 || channels > 2) throw new IOException("只支持单/双声道");
            if (rate < 8000 || rate > 192000) throw new IOException("采样率异常");
            int frames = data.length / (2 * channels);
            if (frames > (long) rate * MAX_SECONDS) throw new IOException("录音过长");
            float[] mono = new float[frames];
            for (int i = 0; i < frames; i++) {
                float sum = 0f;
                for (int c = 0; c < channels; c++) {
                    int off = (i * channels + c) * 2;
                    short s = (short) ((data[off] & 0xff) | (data[off + 1] << 8));
                    sum += s / 32768f;
                }
                mono[i] = sum / channels;
            }
            if (rate == SAMPLE_RATE) return mono;
            int outLen = (int) Math.round(frames * (double) SAMPLE_RATE / rate);
            if (outLen <= 0) return new float[0];
            float[] out = new float[outLen];
            for (int i = 0; i < outLen; i++) {
                double src = i * (double) rate / SAMPLE_RATE;
                int a = (int) src;
                int b = Math.min(a + 1, frames - 1);
                double t = src - a;
                if (a >= frames) a = frames - 1;
                out[i] = (float) (mono[a] * (1 - t) + mono[b] * t);
            }
            return out;
        } finally {
            try { in.close(); } catch (IOException ignored) {}
        }
    }

    private static int u16(byte[] b, int off) {
        return (b[off] & 0xff) | ((b[off + 1] & 0xff) << 8);
    }

    private static long u32(byte[] b, int off) {
        return ((long) (b[off] & 0xff)) | ((long) (b[off + 1] & 0xff) << 8)
                | ((long) (b[off + 2] & 0xff) << 16) | ((long) (b[off + 3] & 0xff) << 24);
    }
}

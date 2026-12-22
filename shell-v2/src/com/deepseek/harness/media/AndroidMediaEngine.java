package com.deepseek.harness.media;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;

import java.io.ByteArrayOutputStream;

/**
 * Android 侧真实编解码：BitmapFactory 解码（按目标尺寸预降采样省内存）→ EXIF 方向摆正
 * → createScaledBitmap → Bitmap.compress。
 *
 * 为什么用 BitmapFactory 而不是 ImageDecoder：设备上以 app_process 实测（无 Activity 的
 * ART 进程），ImageDecoder 对 JPEG 直接中止进程（PNG 可解），同一批样本 BitmapFactory
 * 190ms 解完 1240x2772；而方向可以自己按 EXIF 摆正，不需要 ImageDecoder 的自动旋转。
 * 代价只是一次 Matrix 变换，换来的是在整机任何进程形态下都不谜样崩。
 *
 * 只做内存内编解码：不落外部存储、不读用户目录（输入字节由路由给，缓存归 MediaCache）。
 */
public final class AndroidMediaEngine implements MediaEngine {

    @Override
    public Object decode(byte[] input, int maxEdgeHint) throws MediaError {
        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(input, 0, input.length, bounds);
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
                throw MediaError.decode("not a decodable image");
            }
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = sampleSize(bounds.outWidth, bounds.outHeight, maxEdgeHint);
            opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
            Bitmap decoded = BitmapFactory.decodeByteArray(input, 0, input.length, opts);
            if (decoded == null) throw MediaError.decode("bitmap decode failed");
            MediaSniff.Info sniff = MediaSniff.probe(input);
            int orientation = sniff == null ? 0 : sniff.orientation;
            Bitmap upright = orient(decoded, orientation);
            if (upright != decoded) decoded.recycle();
            return upright;
        } catch (MediaError failure) {
            throw failure;
        } catch (OutOfMemoryError oom) {
            throw MediaError.decode("out of memory decoding image");
        } catch (Throwable failure) {
            throw MediaError.decode("decode failed: " + failure);
        }
    }

    @Override
    public Object resize(Object decoded, int width, int height) throws MediaError {
        if (!(decoded instanceof Bitmap)) throw MediaError.decode("invalid decoded handle");
        Bitmap source = (Bitmap) decoded;
        if (source.getWidth() == width && source.getHeight() == height) return source;
        try {
            Bitmap scaled = Bitmap.createScaledBitmap(source, width, height, true);
            if (scaled == null) throw MediaError.decode("resize produced no bitmap");
            return scaled;
        } catch (OutOfMemoryError oom) {
            throw MediaError.decode("out of memory resizing image");
        }
    }

    @Override
    public byte[] encode(Object image, String format, int quality) throws MediaError {
        if (!(image instanceof Bitmap)) throw MediaError.decode("invalid encode handle");
        Bitmap bitmap = (Bitmap) image;
        Bitmap.CompressFormat compressFormat;
        if ("jpeg".equals(format)) compressFormat = Bitmap.CompressFormat.JPEG;
        else if ("png".equals(format)) compressFormat = Bitmap.CompressFormat.PNG;
        else if ("webp".equals(format)) compressFormat = Bitmap.CompressFormat.WEBP;
        else throw MediaError.unsupported("unsupported target format: " + format);
        ByteArrayOutputStream out = new ByteArrayOutputStream(Math.max(4096, bitmap.getWidth() * bitmap.getHeight() / 4));
        try {
            boolean ok = bitmap.compress(compressFormat, Math.max(1, Math.min(100, quality)), out);
            if (!ok) throw MediaError.decode("bitmap encoder rejected the image");
            return out.toByteArray();
        } catch (MediaError failure) {
            throw failure;
        } catch (Throwable failure) {
            throw MediaError.decode("encode failed: " + failure);
        }
    }

    @Override
    public void dispose(Object image) {
        if (image instanceof Bitmap) {
            try {
                Bitmap b = (Bitmap) image;
                if (!b.isRecycled()) b.recycle();
            } catch (Throwable ignored) {
                // 回收失败留给 GC，不影响响应
            }
        }
    }

    /** 预降采样：让解码后的长边不超过 maxEdgeHint*2；hint<=0 则原尺寸。 */
    static int sampleSize(int width, int height, int maxEdgeHint) {
        if (maxEdgeHint <= 0) return 1;
        int longEdge = Math.max(width, height);
        int sample = 1;
        while (longEdge / sample > maxEdgeHint * 2 && sample < 32) sample *= 2;
        return sample;
    }

    /** 按 EXIF 方向摆正（2..8）；无方向返回原对象。 */
    static Bitmap orient(Bitmap source, int orientation) {
        if (orientation < 2 || orientation > 8) return source;
        Matrix m = new Matrix();
        switch (orientation) {
            case 2: m.postScale(-1, 1); break;
            case 3: m.postRotate(180); break;
            case 4: m.postScale(1, -1); break;
            case 5: m.postRotate(90); m.postScale(-1, 1); break;
            case 6: m.postRotate(90); break;
            case 7: m.postRotate(-90); m.postScale(-1, 1); break;
            case 8: m.postRotate(-90); break;
            default: return source;
        }
        try {
            Bitmap result = Bitmap.createBitmap(source, 0, 0, source.getWidth(), source.getHeight(), m, true);
            return result == null ? source : result;
        } catch (Throwable failed) {
            // 方向变换失败时保留未旋转图，宁可方向不对也别整张失败
            return source;
        }
    }
}

package com.deepseek.harness.media;

/**
 * 真正的图像编解码由平台实现（Android 上是 BitmapFactory + Bitmap.compress；单测里可以是
 * 假的或 ffmpeg 代理）。MediaService 只管参数、预算、缓存与错误码，不碰 Bitmap。
 *
 * 约定：decode 返回的 handle 已按 EXIF 方向摆正（手机照片的常见坑在解码层解决，
 * 上层只看可视尺寸）；resize 返回的新 handle 若与旧的不同，调用方负责 dispose。
 */
public interface MediaEngine {

    /** 完整解码（不是只看头）。maxEdgeHint>0 时实现可降采样以省内存；0 表示按原尺寸完整解码。 */
    Object decode(byte[] input, int maxEdgeHint) throws MediaError;

    /** 缩放到恰好 width×height（调用方已算好，不放缩）。 */
    Object resize(Object decoded, int width, int height) throws MediaError;

    /** 按 format（jpeg|png|webp）与 quality（1..100）编码；png 忽略 quality。 */
    byte[] encode(Object image, String format, int quality) throws MediaError;

    void dispose(Object image);
}

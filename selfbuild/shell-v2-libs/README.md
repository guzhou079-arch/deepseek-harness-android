# shell-v2 本地语音识别运行库

语音对话（V1）的离线 STT 运行时。dsh 树里随包的 `sherpa-onnx-node` 只带桌面平台
的 Node 本地扩展，Android 的 Node（bionic）加载不了；所以壳里改用 Android JNI。

| 文件 | 来源 | 用途 |
|---|---|---|
| `sherpa-onnx-classes.jar` | `com.bihe0832.android:lib-sherpa-onnx:6.25.21` 的 `classes.jar` | `com.k2fsa.sherpa.onnx.*` Java API（SenseVoice 推理） |
| `kotlin-stdlib-1.7.22.jar` | `org.jetbrains.kotlin:kotlin-stdlib:1.7.22` | 上述 Kotlin 编译产物的运行时 |
| `native/arm64-v8a/libsherpa-onnx-jni.so` | 同上 AAR 的 `jni/arm64-v8a/` | 壳内 JNI 入口 |
| `native/arm64-v8a/libonnxruntime.so` | `com.bihe0832.android:lib-onnx:6.16.7` 的 `jni/arm64-v8a/` | ONNX Runtime（与上面 JNI 配套） |

SHA-256：

- `sherpa-onnx-classes.jar` `daf3d00f771b557d6f9556e09b242f7b80cfa6080edd1e676e16860226aa9b8c`
- `kotlin-stdlib-1.7.22.jar` `f98505f50a6a1c1dc002d6102e4b419af93d011d5a10696e75a38935a96ea92f`
- `libsherpa-onnx-jni.so` `3ccfe38fbf27ae937d7bdc7c77de4bfaa8a12d44d58ce32049e8cf297157679c`
- `libonnxruntime.so` `26cc1b284cc22f87a8d4c2c2424b091dce3a00d9d3b74113863405d603f048d3`

构建时 `selfbuild/scripts/build-shell-v2.sh` 把两个 jar 解进 dex，把两个 `.so`
以 STORE/16K 对齐放进 `lib/arm64-v8a/`；`selfbuild/lib/shell-v2-pack.js` 的
`--libs-dir` 负责这一步。模型（约 228MB）不进 APK，由宿主 `tools/voice.js`
首次使用时下载到 `$DSH_HOME/voice-models/sensevoice/` 并校验 sha256。

# shell-v2 本地语音识别运行库

语音对话（V1）的离线 STT 运行时。dsh 树里随包的 `sherpa-onnx-node` 只带桌面平台
的 Node 本地扩展，Android 的 Node（bionic）加载不了；所以壳里改用 Android JNI。

| 文件 | 来源 | 用途 |
|---|---|---|
| `sherpa-onnx-classes.jar` | `com.bihe0832.android:lib-sherpa-onnx:8.6.10` 的 `classes.jar` | `com.k2fsa.sherpa.onnx.*` Java API（SenseVoice 推理） |
| `kotlin-stdlib-1.9.22.jar` | `org.jetbrains.kotlin:kotlin-stdlib:1.9.22` | 上述 Kotlin 编译产物的运行时 |
| `native/arm64-v8a/libsherpa-onnx-jni.so` | 同上 AAR 的 `jni/arm64-v8a/` | 壳内 JNI 入口 |
| `native/arm64-v8a/libonnxruntime.so` | `com.bihe0832.android:lib-onnx:8.5.4` 的 `jni/arm64-v8a/` | ONNX Runtime（与上面 JNI 配套） |

SHA-256：

- `sherpa-onnx-classes.jar` `3041092d3b8570f2b8f7297404a026e2aa27e18bf0bf6cce0c39204315c96523`
- `kotlin-stdlib-1.9.22.jar` `6abe146c27864138b874ccccfe5f534e3eb923c99a1b7b5d45494ee5694f3e0a`
- `libsherpa-onnx-jni.so` `5741d009c1bd52b224324dadae62128fd001e54604edcbe6ce3407ed5ef1b90d`
- `libonnxruntime.so` `5cc388800bdd737e401f716b5e31f3fafab28bf9d2c2bee3f150ed043c368021`

构建时 `selfbuild/scripts/build-shell-v2.sh` 把两个 jar 解进 dex，把两个 `.so`
以 STORE/16K 对齐放进 `lib/arm64-v8a/`；`selfbuild/lib/shell-v2-pack.js` 的
`--libs-dir` 负责这一步。两个 `.so` 的 ELF PT_LOAD 也按 16KB 对齐（适配 16KB 页设备），
`selfbuild/lib/apk-align.js` 会同时检查 ZIP 与 ELF 两层对齐。模型（约 228MB）不进
APK，由宿主 `tools/voice.js` 首次使用时下载到 `$DSH_HOME/voice-models/sensevoice/`
并校验 sha256。

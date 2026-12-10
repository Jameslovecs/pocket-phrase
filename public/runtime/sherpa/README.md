Sherpa-ONNX 2.0.4, Apache-2.0, adapted for browser workers.

Source: https://www.npmjs.com/package/sherpa-onnx/v/2.0.4

Reproduce with `node scripts/vendor-speech-runtime.mjs` from the repo root.
The script verifies the pinned npm archive's SHA-512 integrity before use.
`sherpa-onnx.wasm` is the unmodified official binary. The matching ASR wrapper
exports OfflineRecognizer and OnlineRecognizer onto the worker global.

The Emscripten JS glue keeps its host-filesystem override conditional on Node,
so browsers use MEMFS. Node-only path helpers are replaced with Emscripten's
browser helpers from the maintainer's pinned browser build:
https://huggingface.co/spaces/k2-fsa/web-assembly-vad-asr-sherpa-onnx-zh-zipformer-ctc/tree/9d5fc71d88ab1222ed1af2274fb194592af48455
See `/licenses/Emscripten-LICENSE.txt` for the Emscripten runtime license.

The runtime loads no model or third-party URL. No speech data is uploaded.
Zipformer, Moonshine and SenseVoice models are separate, pinned, and downloaded only by user action.

The general-purpose upstream npm WASM also contains linked eSpeak NG code,
although this worker uses only recognition. That component is
GPL-3.0-or-later; see `/licenses/espeak-ng-GPL-3.0.txt`. The combined runtime
is not described as Apache-only. Corresponding source is freely available at
https://github.com/k2-fsa/sherpa-onnx/archive/refs/tags/v2.0.4.tar.gz ; pinned
dependency sources and compiler/build settings are recorded in that source's
`cmake/` directory and `build-wasm-simd-nodejs.sh`. Browser modifications are
fully reproduced by this repository's vendoring script.

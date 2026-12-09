# Offline audio runtime and corresponding source

This directory distributes sherpa-onnx 1.12.37 (Apache-2.0) with its linked
Piper phonemizer and eSpeak NG components. eSpeak NG and its pronunciation
data are GPL-3.0-or-later, not covered by the application MIT license.
See `/licenses/espeak-ng-GPL-3.0.txt`, `LICENSE`, and
`/licenses/Emscripten-LICENSE.txt`. No model weights are bundled here.

Reproduce the browser files with `node scripts/vendor-tts-runtime.mjs` from
https://github.com/Jameslovecs/pocket-phrase (Node 22+, Python 3 and tar).
It verifies the npm archive integrity, retains the unchanged WASM binary,
and adapts JS host-filesystem hooks to browser MEMFS. The wrapper exports
`PocketOfflineTts`. Emscripten browser path helpers come from the pinned
source URL recorded in that script. No audio or translation is sent out.

Corresponding source, dependencies, and build instructions (free downloads):

- sherpa-onnx: https://github.com/k2-fsa/sherpa-onnx/archive/refs/tags/v1.12.37.tar.gz
- Build entry point: https://github.com/k2-fsa/sherpa-onnx/blob/v1.12.37/build-wasm-simd-nodejs.sh
- Dependency versions, hashes and source URLs: https://github.com/k2-fsa/sherpa-onnx/tree/v1.12.37/cmake
- eSpeak NG including pronunciation rules and data sources: https://github.com/csukuangfj/espeak-ng/archive/f6fed6c58b5e0998b8e68c6610125e2d07d595a7.zip
- Piper phonemize: https://github.com/csukuangfj/piper-phonemize/archive/78a788e0b719013401572d70fef372e77bff8e43.zip
- Upstream build needs Emscripten (3.1.53 per build script), CMake and make. Its CMake files fetch the pinned dependencies above, ONNX Runtime and the remaining source dependencies. Use `build-wasm-simd-nodejs.sh`, then apply this repository's browser adaptation. A bit-identical compiler rebuild has not been verified.

`espeak-ng-data.tar.gz` is a lossless gzip repack of the sherpa-onnx public
`tts-models/espeak-ng-data.tar.bz2` asset; the vendoring script pins its SHA256.
The source archive above includes dictionaries, pronunciation rules and build
scripts. Hosts may transparently decompress `.gz`; the worker accepts both
compressed bytes and the expanded TAR. No files are extracted outside MEMFS.

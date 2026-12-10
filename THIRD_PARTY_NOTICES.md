# Third-party notices

Pocket Phrase code and authored phrase content are MIT licensed. Dependencies and model weights keep their own licenses.

## Translation models

The models are OPUS-MT models developed by the Helsinki-NLP team and distributed in ONNX format by Xenova for Transformers.js. We download the existing quantized encoder and merged decoder unchanged; we do not retrain or modify weights. Pinned revisions and expected file lengths are in `src/packs.ts`.

| Direction | Upstream | Conversion | Upstream license |
| --- | --- | --- | --- |
| Chinese → English | [Helsinki-NLP/opus-mt-zh-en](https://huggingface.co/Helsinki-NLP/opus-mt-zh-en) | [Xenova/opus-mt-zh-en](https://huggingface.co/Xenova/opus-mt-zh-en) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| English → Chinese | [Helsinki-NLP/opus-mt-en-zh](https://huggingface.co/Helsinki-NLP/opus-mt-en-zh) | [Xenova/opus-mt-en-zh](https://huggingface.co/Xenova/opus-mt-en-zh) | [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0) |
| English → Spanish | [Helsinki-NLP/opus-mt-en-es](https://huggingface.co/Helsinki-NLP/opus-mt-en-es) | [Xenova/opus-mt-en-es](https://huggingface.co/Xenova/opus-mt-en-es) | Apache 2.0 |
| Spanish → English | [Helsinki-NLP/opus-mt-es-en](https://huggingface.co/Helsinki-NLP/opus-mt-es-en) | [Xenova/opus-mt-es-en](https://huggingface.co/Xenova/opus-mt-es-en) | Apache 2.0 |

Attribution: Jörg Tiedemann and Santhosh Thottingal, *OPUS-MT — Building open translation services for the World*, EAMT 2020. [Paper](https://aclanthology.org/2020.eamt-1.61/). Model authors and converters do not endorse Pocket Phrase. Machine output may contain errors. Model weights are not bundled in the repository or site deployment archive.

## Software

- React: MIT.
- Vite and TypeScript: MIT and Apache 2.0 respectively.
- Transformers.js: Apache 2.0.
- ONNX Runtime Web: MIT. Its WASM/JavaScript runtime is served with the app for offline use; see the included runtime notices in `public/licenses/`.
- Lucide icons: ISC.
- Native iPhone app: system SwiftUI, Translation, and AVFoundation frameworks under Apple's terms.

The exact dependency tree is recorded in `package-lock.json`. Package license files remain available in each installed package. Development tools are not shipped as application services.

## Offline speech recognition

Voice input downloads the quantized encoder and merged decoder of [Xenova/whisper-base](https://huggingface.co/Xenova/whisper-base), revision `64da57285918e20ea79ea5c88eed7197933abaa8`. This is an ONNX conversion of [OpenAI Whisper base](https://huggingface.co/openai/whisper-base). The model distribution declares Apache 2.0; the upstream [Whisper implementation](https://github.com/openai/whisper) is MIT-licensed. We do not alter or redistribute the model weights in the source archive. The application downloads them unchanged from the pinned revision, uses them on-device, and attributes them in About & privacy.

### Recognition upgrades in 1.3

- **SenseVoice Small**, Alibaba Group / Tongyi Lab, converted unchanged to INT8 ONNX by the sherpa-onnx project. [Model and pinned conversion](https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17/tree/2365baeacb507f821a0c8120fcee3d484dba7a07). We use this model for Mandarin and English, not Spanish. Its weights use the [FunASR model license](https://github.com/modelscope/FunASR/blob/main/MODEL_LICENSE), reproduced in `public/licenses/FunASR-MODEL-LICENSE.txt`; this is a separate license from the application’s MIT license.
- **OpenAI Whisper Small**, ONNX Community conversion, revision `36050c46d777d46dc4b5f43f6d90574fc38f8732`. [ONNX model](https://huggingface.co/onnx-community/whisper-small), [upstream](https://huggingface.co/openai/whisper-small). The upstream model declares Apache 2.0. Model weights are downloaded separately, not bundled or modified.
- **sherpa-onnx**, Apache 2.0. The unmodified 2.0.4 WASM binary and matching ASR wrapper come from the official npm distribution, with integrity verified by `scripts/vendor-speech-runtime.mjs`. Limited JS glue changes enable Emscripten MEMFS and browser path helpers. Sources and licenses are recorded in `public/runtime/sherpa/README.md`, `LICENSE`, and `public/licenses/Emscripten-LICENSE.txt`. Pocket Phrase supplies explicitly downloaded local model files.

Model authors do not endorse this app. “Enhanced” describes the larger recognition option, not guaranteed accuracy. A newer conversion date is not a newer trained model.

## Recognition additions in 1.5

- **Icefall streaming Zipformer large Mandarin**, trained by the Icefall/k2-fsa project on multiple Chinese speech datasets; unchanged INT8 conversion by csukuangfj. [Pinned distribution](https://huggingface.co/csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30/tree/a65c41b60ff6b0a4da38b0e64eabf038861c2318), [upstream model and training recipe](https://huggingface.co/yuekai/icefall-asr-multi-zh-hans-zipformer-large). Distribution declares Apache 2.0. No weights are bundled in source or deployment archives.
- **Moonshine Tiny English**, Useful Sensors / Moonshine AI, quantized sherpa-onnx conversion by csukuangfj. [Pinned distribution](https://huggingface.co/csukuangfj2/sherpa-onnx-moonshine-tiny-en-quantized-2026-02-27/tree/d1e6c30921780b8508d04b492dfb3ce8a51605d4). English models use MIT under the [upstream license](https://github.com/moonshine-ai/moonshine/blob/main/LICENSE), copied to `public/licenses/Moonshine-MIT-LICENSE.txt` with its explanation of separate legacy non-English model terms. We download unchanged weights and do not use those restricted non-English models.
- Both run in the existing sherpa-onnx 2.0.4 binary. The wrapper now exports the online recognizer as well as the offline recognizer; `scripts/vendor-speech-runtime.mjs` reproduces that export. The combined runtime's linked GPL components and corresponding-source locations remain documented under `public/runtime/sherpa/README.md`.

## Offline spoken audio (1.4)

Downloaded weights are unchanged, pinned in `src/packs.ts`, and not committed.

| Voice | Attribution and upstream | License / model card |
| --- | --- | --- |
| English Amy low | Rhasspy/Piper; Mycroft AI Mimic 3 voice data; sherpa-onnx conversion by csukuangfj | [Piper Amy card](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/amy/low/MODEL_CARD), [Mycroft attribution and CC BY-SA 4.0](https://github.com/MycroftAI/mimic3-voices); license copied to `public/licenses/Amy-CC-BY-SA-4.0.txt` |
| Spanish Davefx medium | Davefx, Rhasspy/Piper, OHF Voice dataset; sherpa-onnx conversion by csukuangfj | [Piper Davefx card](https://huggingface.co/rhasspy/piper-voices/blob/main/es/es_ES/davefx/medium/MODEL_CARD); dataset and base voice declared CC0 |
| Chinese AISHELL-3 VITS low | Icefall/k2-fsa, AISHELL-3 corpus, sherpa-onnx conversion by csukuangfj | [Pinned distribution](https://huggingface.co/csukuangfj/icefall-tts-aishell3-vits-low-2024-04-06/tree/57345c004e13ed640e408c4c29ab56187b18f065), Apache 2.0 model card |

The audio WASM is the unmodified sherpa-onnx 1.12.37 npm binary, with browser
MEMFS glue adapted as recorded in `scripts/vendor-tts-runtime.mjs`. The
sherpa-onnx project is Apache 2.0, but this build also links **eSpeak NG,
GPL-3.0-or-later**, via Piper phonemize. eSpeak NG pronunciation data are
bundled as a losslessly repacked archive under the same GPL terms. These
components are not relicensed under the app's MIT license. The GPL license,
corresponding source links, pinned dependency sources, and build instructions
are alongside the runtime in [`public/runtime/tts/README.md`](public/runtime/tts/README.md)
and `public/licenses/espeak-ng-GPL-3.0.txt`. The open application source and
worker source are provided in this public repository. Emscripten and other
runtime dependency notices are in `public/licenses/` and the pinned upstream
source tree. Model/dataset creators do not endorse this application.

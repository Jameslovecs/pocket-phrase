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

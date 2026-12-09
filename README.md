# Pocket Phrase

**Words that travel with you.** A free offline travel companion for English, Simplified Chinese, and Spanish.

**[Open Pocket Phrase](https://pocket-phrase.jamesbonds520.chatgpt.site)** · [Install & travel guide](docs/TRAVEL-GUIDE.md) · [Verification](docs/TESTING.md) · [Privacy](docs/PRIVACY.md) · [Report a problem](https://github.com/Jameslovecs/pocket-phrase/issues)

This is a working installable web app, with an additional native iPhone source project. No account, subscription, API key, or translation server is required. The interface and documentation are in English; conversations can be in any of the three languages.

## Use it now

1. Open the [live app](https://pocket-phrase.jamesbonds520.chatgpt.site) while online.
2. Tap a suggested phrase or open **Phrasebook**. All **114 travel phrases** are included in three languages, covering flights, cruises, food, hotels, getting around, everyday conversation, and asking for help.
3. Select your languages, tap **Show card**, and hold up your screen. **Let them reply** switches the direction so the other person can type or speak.
4. For your own sentences, open **Offline kit** and download the needed language packs. Each direction is about **120 MB**; a two-way conversation needs both directions. All four packs take about **478 MB**. Chinese ↔ Spanish translates via English.
5. For voice input, download **Fast Chinese & English speech** (240 MB) for Mandarin/English, and **Enhanced Spanish speech** (252 MB) for Spanish. The optional **Offline voice input** pack is the compact 80 MB alternative. Choose **I SPEAK**, tap **Speak**, allow the microphone, say one short sentence, then tap **Translate & play**. That one tap finishes recording, translates, and reads the translation aloud. Both texts stay in **Recent conversations**. Recording ends and processes automatically at 20 seconds.
6. Wait for **App & phrasebook saved for offline**, then install on your home screen. Open the installed app while online and verify its offline kit. Before departure, enable airplane mode, disable Wi-Fi, reopen the app, and translate a new sentence.

The app shell and local inference runtime use about **40 MB uncompressed** in addition to language packs. Downloads are explicit and free; mobile data charges are determined by your connection.

If an older interface is stuck in the offline cache, open the [1.3 update link](https://pocket-phrase.jamesbonds520.chatgpt.site/?update=1.3.0). Downloads and saved conversations are preserved. The footer shows the installed version.

## What you can do

- Translate short sentences entirely on the device after language-pack download.
- Speak with language-appropriate offline models: SenseVoice Small for Mandarin/English, Whisper Small for Spanish, or the compact Whisper Base option. Audio is processed locally, never uploaded or saved, and discarded after use. Finish a recording with one tap to translate and hear the answer. Transcripts remain editable; translation still needs its own language packs.
- Search all 114 bundled phrases in any of the three languages; filter by situation.
- Voice output is on by default. Choose an installed voice and slower playback under **Voice & speed**, turn automatic speech off when needed, and use **Play translation** to replay any result. Missing voices or blocked audio show an actionable message while keeping the text.
- Show large conversation cards, copy text, and listen using installed local system voices.
- Bookmark phrases; save translations; revisit the last 50 conversations.
- Keep a destination address, hotel or ship, room, return time, and emergency contact on the device.
- Export and restore a JSON backup. Packs are downloaded separately.
- Pause language downloads, retry from completed files, repair missing offline app files, and remove complete or partial packs.

Built-in phrases, saved translations, and machine translations are explicitly labeled. Unrecognized text is never passed off as a dictionary translation. There is no silent cloud fallback.

![Pocket Phrase desktop interface](docs/desktop-product.png)

## Run locally

Use **Node.js 22.18+** and npm. The project skips unused ONNX Node/CUDA downloads via `.npmrc`; browser inference uses WebAssembly. If your package manager does not honor that project setting, set `ONNXRUNTIME_NODE_INSTALL_CUDA=skip` when installing.

```sh
git clone https://github.com/Jameslovecs/pocket-phrase.git
cd pocket-phrase
npm ci
npm run dev
```

For offline behavior, use the production build (the development server does not generate the service worker):

```sh
npm run build
npm run preview -- --port 4177
```

Open `http://127.0.0.1:4177`. Public deployment requires HTTPS; localhost is allowed for development. No `.env` file or server credentials are needed.

## Checks

```sh
npm test                  # Phrase coverage, routing, backup validation
npm run build             # TypeScript + static build + offline worker
npm run test:e2e           # Preview server must already be running
npm audit                 # Dependency advisory check
```

Browser tests use installed Chrome locally. CI installs Chromium and WebKit. To install the WebKit test engine locally, run `npx playwright install webkit`.

Real-model tests are opt-in and download about 478 MB into a separate test-browser profile:

```sh
npm run test:models
POCKET_BROWSER=webkit npm run test:models
# Test the live deployment:
npm run test:models -- https://pocket-phrase.jamesbonds520.chatgpt.site
```

These tests disable networking, reload the page to discard the worker, and translate new sentences in all six directions. Reports are stored in `docs/model-verification*.json`. They are functional checks, not a translation-quality benchmark.

To verify real offline microphone-to-text and speech-to-translation (about 558 MB for voice and all translation packs):

```sh
npm run test:voice:fixtures  # macOS system voices; generates local WAV fixtures
npm run test:voice
POCKET_BROWSER=webkit npm run test:voice
```

This feeds known audio through the real capture worklet and real speech model after an offline reload. It also checks real local speech-synthesis start/end events without an extra Translate or Play tap. It does not use a physical microphone or measure speaker audibility. See [verification limits](docs/TESTING.md).

## Native iPhone app

Open `PocketPhrase.xcodeproj` with Xcode 16 or later. Minimum OS: **iOS 18**. The native app uses **Apple Translation**, with Apple-managed language downloads, instead of the browser's OPUS-MT models. It includes the same 114 phrases, local saved cards, automatic speech output, microphone input with one-tap finish/translation, a voice selector, slower playback, and large-text presentation. Native voice input uses Apple Speech with `requiresOnDeviceRecognition = true`; it refuses recognition when the selected language does not support on-device processing. It never falls back to cloud recognition. Allow microphone and speech permissions when tapping Speak. Language readiness depends on the iPhone and its installed Apple resources.

```sh
npm run sync:ios
xcodebuild -project PocketPhrase.xcodeproj -scheme PocketPhrase \
  -sdk iphonesimulator -derivedDataPath .build CODE_SIGNING_ALLOWED=NO build
```

To install on a physical iPhone, select your Development Team in **Signing & Capabilities**, choose a unique bundle identifier if needed, connect the iPhone, and run. **There is no published App Store or TestFlight binary in this release.** Use the public web app for immediate access. The native app's language downloads, microphone, speech recognition, and airplane-mode inference still require physical-device verification.

## Deploy your own copy

`npm run build` creates a static `dist/` directory. Serve its contents at the root of an HTTPS origin. Serve `.wasm` as `application/wasm`, `.mjs` as JavaScript, and avoid aggressive caching of `sw.js`. No backend, database, account provider, paid API, or secret is required. See [deployment details](docs/DEPLOYMENT.md).

The live site uses ChatGPT Sites. `.openai/hosting.json` identifies this deployment; it is not a credential. Remove or replace that identity when forking. GitHub Actions runs checks; it does not automatically publish forks or create paid resources.

## Known limits

- Models are compact and can mistranslate, omit details, or produce awkward output. Chinese ↔ Spanish involves two translations. Use short sentences and confirm important details.
- Physical iPhone hardware and Android hardware have not been tested. Chrome and WebKit desktop engines have passed real offline inference tests; mobile viewport tests are layout/interaction checks, not mobile-hardware performance claims.
- Low-memory devices may not load the translation engine. The phrasebook and saved cards remain the dependable fallback.
- Browser storage can be evicted. Export a backup and test offline before a trip, especially after installing to the home screen or updating your browser.
- Read-aloud needs a local system voice. Microphone input needs HTTPS, browser microphone permission, the separate voice pack, and enough free memory. It transcribes a completed short recording; live simultaneous interpretation and camera translation are not included. Recognition can mishear words, especially with background noise, accents, or names. Chinese transcription may use simplified or traditional characters; review the editable text.
- There is no account sync or automatic background download after closing the app.
- This app cannot call emergency services or replace professional interpretation for critical decisions.

## Stack and attribution

React, TypeScript, Vite, a custom service worker, Cache Storage, Transformers.js, and ONNX Runtime Web. CPU WebAssembly inference runs in a Web Worker; no WebGPU requirement. The native app uses SwiftUI, Apple Translation, Apple Speech, and AVFoundation.

Application code and authored phrase content: **MIT**. Model weights retain upstream licenses: **CC BY 4.0 for Chinese → English**, **Apache 2.0 for the other three directions**. Models are by Helsinki-NLP/OPUS-MT, converted to ONNX by Xenova. Voice recognition uses SenseVoice Small under the upstream FunASR model license and ONNX distributions of OpenAI Whisper Base/Small. Weights are downloaded unchanged from pinned revisions and are not committed to this repository. See [third-party notices](THIRD_PARTY_NOTICES.md).

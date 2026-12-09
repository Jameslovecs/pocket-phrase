# Release verification

Verified on 2026-12-09. These results describe this build and test environment, not every device.

## Current release: 1.3.0

The public HTTPS deployment is Site version **6**, application commit
`4a29378f097b22e2e6d469bbbba5e19241f480ce`.

- **22 unit tests** passed. **72 browser product checks** passed locally and in
  the clean Linux [web CI job](https://github.com/Jameslovecs/pocket-phrase/actions/runs/48419966179/job/148718227408).
- **14 real offline speech flows** passed on the public site: seven each in
  Chrome and WebKit, including all six language directions and the exact
  reported Chinese price question. Each recognized the supplied synthetic
  recording, ran the actual translation model, and completed native local
  speech start/end events. Manual replay also completed in both browsers.
  See [Chrome results](voice-verification.json) and
  [WebKit results](voice-verification-webkit.json).
- The price question reached the native speech-start event in **1.51 seconds
  in Chrome** and **4.91 seconds in WebKit** on the development Mac, measured
  from the finish-recording tap. These are not physical iPhone timings or
  measurements of sound coming from a speaker.
- The [32-run recognition comparison](recognition-benchmark.json) records
  every transcript for 16 clean synthetic clips. Median warm Mandarin
  recognition was **4.16 seconds with Base versus 0.89 seconds with
  SenseVoice**, excluding model preparation, translation, and output.
- The [public recovery-link check](update-verification.json) upgraded a
  profile previously controlled by the real live 1.2.0 service worker.
  Local migration tests additionally verify model/history preservation and
  a fresh offline reload in three browser configurations.

The native source is identical to the previously successful 1.2.0 native
build. The 1.3.0 native CI job was still queued for a GitHub runner when these
web results were recorded. Physical iPhone microphone/speaker testing,
real-human accent/noise evaluation, and native distribution remain unfinished.


## Conversation audio update (1.2.0)

The recording finish button now runs speech recognition, translation, and target-language output without another Translate or Play tap. Voice output is enabled by default and may be disabled; transcripts and translated text remain in recent history.

- **17 unit tests** cover domain/audio behavior plus strict local-language voice selection, stored preferences, speech lifecycle, stale callbacks, cancellation while waiting for voices, missing voices, blocked autoplay, a silent gesture primer, output-start timeouts, and unexpected browser cancellation.
- **66 browser checks** cover the existing product plus the single-finish conversation flow, retained text, replay, output off, saved voice/speed preferences, remote-voice exclusion, cancellation during recognition, missing/blocked output recovery, and newly installed voices appearing without reload. These UI tests intentionally substitute recognition and speaker events; real-model checks are separate.
- The updated real-voice test exercises all six language directions and all three target-language voices after a fresh offline reload. It uses actual Whisper and OPUS-MT inference, calls the browser's native installed-voice synthesis, and checks real start/end events. Only microphone hardware is replaced with known WAV speech through the real AudioWorklet capture pipeline. See `voice-verification*.json` for exact results, browser, URL, timing, and output voice.
- The native iPhone source compiles for both device and simulator with the same automatic flow and installed voice selection; the updated initial simulator screen was inspected. Native phrase-data checks cover all 114 phrases and saved-card serialization.

Hosted WebKit testing exposed a shared speech-client problem when another document initializes speech synthesis. Each WebKit turn now uses a fresh, same-origin blank document for local speech; no resource or model is loaded by this frame. The speech client and observer behavior is visible in the [WebKit implementation](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/Modules/speech/SpeechSynthesis.cpp). Browser tests observe the actual utterances across those same-origin documents.

An empty, zero-volume utterance is invoked synchronously by the final recording tap, after microphone tracks stop, to authorize later asynchronous speech in Safari. This follows [WebKit's gesture handling](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/Modules/speech/SpeechSynthesis.cpp). If output is denied or fails to start, text stays available and a visible message offers replay. **No physical iPhone has validated delayed autoplay, speaker audibility, microphone acoustics, Bluetooth routing, or native speech/translation downloads.** Desktop WebKit event checks do not establish those hardware behaviors.

The final **live HTTPS deployment** passed all six recording → recognition → translation → local speech-output directions in both Chrome and WebKit after a fresh offline reload, at application commit `7dad442e5eeba40599c2c37e03cc9a9baca5f5b0` (Site version 5). The real reports record speech start and completion, with no extra Translate or Play tap. GitHub's clean Linux web job (17 unit tests and 66 browser checks) and native macOS build/data job passed in [run 48410338302](https://github.com/Jameslovecs/pocket-phrase/actions/runs/48410338302).

These checks verify the interaction and offline processing, not recognition accuracy. The live WebKit Spanish example recognized “Tiene” instead of “Quiero”; Chinese examples sometimes substitute 據 for 去. Exact outputs are retained in the reports. Both texts remain editable/reviewable; use short phrases and confirm details.

## Earlier voice update (1.1.0)

The voice update adds a real on-device Whisper base model, not the browser's network-backed SpeechRecognition service. The model and its revision are pinned in `src/packs.ts`.

- **10 unit tests** cover the existing phrase/routing/backup behavior plus microphone sample-rate conversion, silent/short/click-only recording rejection, and actionable permission errors.
- **45 browser checks** cover the existing product flow plus voice-pack setup/failure, denied permission, preservation of typed drafts, recording cancellation, microphone-track cleanup, navigation, silence, a late permission grant after cancellation, and the automatic 20-second limit.
- **Actual offline speech recognition** runs in Chrome and WebKit using three synthetic macOS speech fixtures. Only microphone hardware is substituted; the AudioWorklet, sample-rate conversion, model download/cache, real Whisper inference, and resulting translation are exercised. The network is disabled before a fresh page reload and all recording/inference. See `voice-verification*.json` for exact recognized words, translations, and timing.
- The native iPhone app builds with microphone and speech-recognition usage descriptions. It checks on-device support and requires on-device recognition; it does not fall back to Apple's network recognition.

The live HTTPS deployment passed the three-language recording → transcript → translation flow with networking disabled in both Chrome and WebKit, at application commit `f7920b9e5b98b38b279665882c644dcbefe03e28`. GitHub’s clean Linux web job (10 unit tests and 45 browser checks) and macOS native build/data job both passed in [run 48400943815](https://github.com/Jameslovecs/pocket-phrase/actions/runs/48400943815). An additional public-site capture/cancel check used Chromium’s virtual microphone through the unmodified browser `getUserMedia` API; no physical microphone was used.

The small voice model can mishear words, and Chinese results may use traditional characters. In the public synthetic Chinese example, it recognized 據 instead of 去; outputs are recorded verbatim. In 1.2.0, translation and playback happen automatically; correct the retained transcript and translate again if recognition was wrong. These are narrow functional checks with clean synthetic audio, not an accent/noise benchmark. Physical microphone hardware, background interruptions on an iPhone, and native Apple speech downloads still need device validation.

### Reproduce voice checks

```sh
npm run test:voice:fixtures   # macOS system voices, local files only
npm run test:voice
POCKET_BROWSER=webkit npm run test:voice
# Optional live URL:
npm run test:voice -- https://pocket-phrase.jamesbonds520.chatgpt.site
```

The fixtures helper creates mono PCM16 WAV files at 16 kHz in `/tmp/pocket-voice-fixtures`. On other systems, provide `en.wav`, `zh.wav`, `es.wav`, and `zh-price.wav` in `POCKET_AUDIO_FIXTURES` with the sentences in `tests/real-voice.mjs`. Test profiles are isolated under `/tmp`; `POCKET_TEST_PROFILE` overrides them. The current real-voice check downloads about 970 MB for both recommended speech packs and all four translation packs. The optional compact pack adds 80 MB.

Permission and cancellation tests use synthetic microphone streams, and test-only cache markers to isolate UI logic. Real-model tests use actual downloads and real inference. WebKit UI tests refresh cache status without reloading its ephemeral context; persistent-profile real-model tests explicitly reload offline. Microphone mocks patch the prototype so WebKit garbage collection cannot replace a modified DOM instance wrapper.

## Original 1.0.0 automated checks

- **7 domain tests passed**: 114 complete three-language phrases, stable unique IDs and categories, exact phrase matching without fabricated translations, multilingual search, all six routing directions, backup round trips, malformed input rejection, and text-only handling of markup.
- **24 browser checks passed** across Chrome desktop, a narrow Chrome touch viewport, and a narrow WebKit touch viewport. The checks cover bundled translation, direction swapping, full-screen cards, offline reload, saved-card persistence, phrase search/bookmarks, trip details, export, valid/invalid restore, missing-pack honesty, horizontal overflow, failed downloads, removal of partial files, and repairing an intentionally removed offline asset.
- **Real translation models passed all six directions with networking disabled after a fresh reload** in both Chrome and WebKit on the desktop test machine. Each direction used a new input and the UI verified the on-device model path, not a bundled phrase or cached translation. See the JSON reports for actual input, output, and timing.
- **Native iPhone simulator build passed**, plus Swift checks for all 114 bundled phrases × three languages and saved-card serialization in all six directions. An iPhone simulator screenshot is included in this directory.
- `npm audit` reported **0 vulnerabilities** in the installed dependency tree at verification time.

## Original 1.0.0 public deployment

The same **24 browser checks passed against the live HTTPS URL**, including fresh offline reloads and recovery flows. All six real-model translation directions also passed with networking disabled after fresh reloads in Chrome and WebKit against the public deployment. The JSON reports include the URL and tested application commit `ac963b288f4cab0b03eb787c1a84be9a7fa2c6ca`.

The initial hosted test exposed an `index.html` redirect that browsers rejected as a cached navigation response. The service worker now stores normalized non-redirect responses. Local preview deliberately reproduces that redirect, and the offline flow passed on all three browser configurations with it enabled.

Native compilation and phrase-data tests also passed on GitHub's clean macOS runner. Linux CI explicitly skips unused ONNX Node/CUDA downloads, because inference runs in the browser.

## Translation quality

The model test checks recognizable meaning for a small set of everyday requests. It is not a comprehensive translation benchmark or a human-reviewed certification. Reported outputs are kept verbatim, including awkward wording. In the Spanish → Chinese example, the output contains an unnecessary trailing word. The app should be used for simple conversations, with confirmation of important details.

Chinese ↔ Spanish uses an English intermediate, so errors can compound. The 114 bundled phrases are authored separately from machine output and are available without a model. Speech playback depends on installed local voices and was not verified on a physical handset.

## Coverage limits

- No physical iPhone or Android handset has been used for hardware/performance validation. A WebKit test is useful compatibility evidence; it does not prove that a low-memory iPhone can load the same model.
- Native Apple Translation language downloads and airplane-mode inference need a physical iPhone; only compilation, phrase data, serialization, and the initial simulator screen were verified.
- Browser storage eviction is simulated by deleting a cached app asset. No test can guarantee the operating system will retain browser data indefinitely.
- Native App Store/TestFlight signing and submission are not part of this release.

## Reproduce

```sh
npm ci
npm test
npm run build
npm run preview -- --port 4177
# In another terminal:
npm run test:e2e
npm run test:models
POCKET_BROWSER=webkit npm run test:models
```

Real-model checks download ~478 MB to separate browser profiles under `/tmp`, and have up to ten minutes per pack. `POCKET_TEST_PROFILE` overrides the test profile directory. Do not point it at your personal browser profile. `BASE_URL` redirects normal browser tests to a hosted deployment; an optional URL argument does the same for real-model tests.

## Speaker, update, and recognition work (1.3.0)

- `tests/updates.spec.ts` starts with a real legacy cache-first service worker, updates it, follows the public recovery-link flow, preserves a model-cache entry and conversation history, and then reloads offline. It also verifies that the update button preserves an unfinished text draft.
- Manual playback now sends the actual utterance directly from the tap, without enqueuing and immediately cancelling an empty primer. Automatic output still primes during the finish gesture. Native speech start/end events must complete; a timeout or interruption is never reported as success.
- `scripts/create-asr-fixtures.mjs` creates 16 synthetic speech fixtures (8 Chinese, 4 English, 4 Spanish). `node tests/recognition-benchmark.mjs [url]` compares real installed models after a fresh offline reload, reporting preparation and recognition separately. This is a small regression set, not a human accent/noise accuracy benchmark.
- Engine preparation overlaps the recording; one speech engine and one translation engine are reused during a conversation and released after 60 seconds idle or when leaving the app. Pack readiness enumerates cache keys instead of reopening every large model body before each turn.
- `npm run test:voice` exercises recommended speech packs through the real capture-to-translation-to-output flow. The physical microphone is substituted with known WAV audio. Physical iPhone speaker audibility and real-world accent/noise performance still require device testing.

Local checks for 1.3.0: 22 unit tests and 72 browser checks passed. The final
voice regression set was repeated after the lifecycle changes (39 checks).
Real downloads in WebKit exposed a large multipart-Blob failure; the download
buffer now has a fixed, verified size and is passed directly to Cache Storage.

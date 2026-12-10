# Version 1.5.1 — translate safely during startup

Typing immediately after reopening now waits for the initial downloaded-language scan, then translates automatically. Manual translation waits for that scan too. Installing a missing language pack retries an unchanged typed sentence automatically. This fixes a false “download language packs” error that could remain visible after readiness completed, without reintroducing a storage scan on every conversation turn.

---

# Version 1.5.0 — faster voice turns

- Mandarin recognition runs while recording with a 167 MB streaming Zipformer model. Finishing flushes the last half-second, with the original microphone sample rate preserved (including 48 kHz devices).
- A 44 MB Moonshine Tiny English model replaces SenseVoice as the default when installed. Compact Whisper Base remains the Spanish default; slower models stay available under advanced settings.
- One-button language setup selects the faster models and downloads only missing files. Existing downloads/history remain intact. The recommended three-language kit totals 928 MB of models plus about 63 MB of application files.
- Removed full model-cache enumeration from recording completion and translation. In the WebKit trace this storage check alone took 3.4 seconds after finishing. Readiness checks remain on startup/return and download changes; workers validate model files when loading.
- Offline readiness requires the cached shell to match the visible app version, preventing an older service worker from incorrectly marking an update ready.
- Keeps the simplified 1.4 translator and actual offline WAV output. Mandarin shows partial text while you speak; one **Translate & play** finish tap produces both text and speech.

These models can still mishear. The Spanish compact model is slower and can change words; the retained transcript remains editable. Desktop browser tests do not establish physical iPhone audibility or latency. See [TESTING.md](TESTING.md) for measured scope.

---

# Version 1.4.0 — simple conversation and local audio

- One compact translator screen: language pair, editable input, translation, speaker, microphone. History, phrasebook, saved cards and trip details move to the menu.
- Typed text translates after a 550 ms pause. Voice keeps the single **Translate & play** finish tap. One setup button prepares both conversation directions, recognition and audio.
- Selected translation models warm in advance; two recent directions are retained. Greedy decoding, quiet-edge trimming and a faster default Spanish recognition option reduce avoidable work. No fixed iPhone latency is promised.
- Downloaded neural models generate actual audio files for English, Chinese and Spanish. System speech synthesis and system voice installation are no longer required. Replay reuses generated audio. The microphone closes before playback, audio-route selection is explicit where supported, and errors stay visible.
- The TTS worker accepts both gzip and host-decompressed pronunciation archives, rejects silent/invalid output, normalizes output volume, and reads numeric Chinese amounts and times.
- Existing downloads, cards, trip details and history are preserved. Existing users need to download the new output audio packs once. Use the 1.4 recovery link if the old interface remains cached.

Current test details and limitations are in [TESTING.md](TESTING.md). In particular, desktop WebKit is not a physical iPhone, and the compact Spanish model can misrecognize words.

---

# Version 1.3.0 — Faster speech and reliable app updates

- Added **Fast Chinese & English speech** (SenseVoice Small, 240 MB) and **Enhanced Spanish speech** (Whisper Small, 252 MB). Recommended mode selects SenseVoice for Mandarin/English and the larger Whisper model for Spanish when installed. The existing compact 80 MB pack remains supported.
- Saves larger speech downloads using one bounded buffer, avoiding a WebKit failure when caching a Blob with many small parts.
- Prepares recognition during recording, reuses engines between turns, and checks pack presence without reopening every large model file. Engines release memory after one minute idle or when the page is left.
- Manual **Play translation** now sends the real text directly from the tap, avoiding immediate cancellation of a silent primer. Output still uses installed voices only and reports interruption/timeouts accurately.
- Fixed stale offline UI updates. Online navigation can fetch the current interface, existing users have a recovery link, and a visible version/update control preserves downloaded models, saved conversations, and an unfinished typed draft.
- Added real legacy-service-worker migration tests, a 16-phrase recognition comparison, and the reported Chinese price sentence with automatic output and manual replay.

The larger Spanish model is optional and slower (about 12 seconds versus 3.6 seconds in the clean Spanish benchmark); those four clips did not demonstrate an accuracy improvement over Base. The compact model remains available for faster Spanish turns. Model recency alone does not guarantee quality; reviewed candidates and exact revisions are documented in MODEL-SELECTION.md. Physical iPhone microphone/speaker behavior is still unverified. There is no signed App Store or TestFlight build.

---

# Version 1.2.0 — Speak, finish, hear the answer

- Replaced Done → review → Translate with **Speak → Translate & play**. Finishing a recording now automatically recognizes, translates, and plays the target-language answer. The 20-second cap also finishes the turn.
- Added a default-on **Voice output** toggle, installed-voice selection per language, slower playback, a voice test, and a prominent **Play translation** replay control. Turning output off produces text without automatic audio.
- Kept editable transcripts and translations in recent conversation history; a new recording starts a fresh turn instead of appending older words. Saved cards and manual text translation remain available.
- Released the microphone before starting output and added cancellation guards, playback status, and recovery for missing voices or blocked autoplay. Remote speech voices are never selected.
- Isolated WebKit speech playback from other embedded documents and kept interruption/error states distinct from completed audio.
- Updated the native iPhone source with the same finish-to-translation flow, automatic device speech, voice preferences, replay, and cancellation handling.

Physical iPhone audio routing, microphone quality, and Safari's delayed autoplay still need hardware validation. The public web app is available now; there is no signed App Store/TestFlight binary. Recognition and translation can make mistakes; the retained text can be corrected and translated again.

---

# Version 1.1.0 — Offline voice input

- Added microphone input for English, Chinese, and Spanish using a downloadable ~80 MB Whisper base model. Capture, processing, and review work on-device without a cloud service.
- Added a recording meter, a 20-second limit, stop/cancel controls, silence checks, permission recovery, and cleanup on navigation/interruption. Typed drafts are preserved and recognized words can be corrected before translation.
- Added an independently removable voice pack to Offline kit and the travel checklist.
- Added native iPhone microphone controls using Apple on-device speech recognition, with explicit microphone/speech permission descriptions and no cloud fallback.
- Added audio preparation tests, permission/cancellation tests, and opt-in real offline speech tests.

Hardware limitations still apply: physical iPhone microphone/performance testing and native App Store/TestFlight distribution remain unfinished. Speech models can mishear; always review the transcript.

---

# Pocket Phrase 1.0

Public app: https://pocket-phrase.jamesbonds520.chatgpt.site

This release delivers an immediately usable, installable travel website with 114 English/Chinese/Spanish phrases, six-direction on-device text translation, local voices, large conversation cards, bookmarks, saved translations, trip details, recent conversations, and JSON backup/restore.

Each free-text language direction uses an explicit ~120 MB download. Chinese/Spanish goes through English. The app has no account, paid API, cloud translation fallback, or analytics package.

Downloads can be paused/retried, partial files can be removed, and the offline shell can be repaired. Static-host index redirects are normalized before caching so offline reloads work in Chrome and WebKit.

The native iPhone source uses Apple Translation and the same phrasebook. It compiles on local Xcode and a clean GitHub macOS runner. No signed IPA, App Store release, or TestFlight build is provided. Physical iPhone/Android performance and native offline language downloads remain unverified.

Real offline browser inference and 24 browser product checks passed against the public site. See TESTING.md and the model-verification JSON files for details and verbatim sample outputs. Compact machine translation is imperfect; confirm important details.

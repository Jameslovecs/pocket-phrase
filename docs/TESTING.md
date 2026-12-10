# Release verification

Version 1.5.1, tested December 9–10, 2026. The public deployment was tested after publication: Sites version 9, application commit `22697aabfa5e17facbdbee95812bc64c620b5ccf`.

## Product checks

- 18 unit tests: language routes and phrase coverage, backup validation, microphone resampling/silence handling, recording trimming, recognition selection, persistent playback preferences, valid PCM16 WAV encoding, and Chinese numeric speech preparation.
- 87 browser checks across desktop Chrome, mobile Chrome, and mobile-sized desktop WebKit: automatic typed translation, streaming partial words, cancelled streaming completion, one-finish recording flow, replay, audio off, slow settings, missing packs, blocked autoplay, cancellation and stale output, microphone cleanup, pause/retry download, offline reload, saved cards, history, backup safety, and old-service-worker upgrade/data retention.
- UI tests substitute speech-model results and media events. They verify state/interaction, not acoustic accuracy. The separate real-model tests below do not mock inference or output media.
- Production dependency audit: zero reported advisories at the time of this check.

## Real offline inference and playback

`voice-verification.json` and `voice-verification-webkit.json` record seven complete turns per browser: all six directions plus “这个东西多少钱？”, and replay of that final result. Known WAV recordings are fed through the real microphone AudioWorklet pipeline. Network access is disabled before a fresh reload. Zipformer/Moonshine/Whisper recognition, OPUS-MT translation, VITS/Piper synthesis, and native HTML media playback run locally. The tests disable browser system speech synthesis, inspect actual non-silent PCM samples, require advancing media time, and require a new completed output for every turn. They check microphone cleanup before playback. A silent primer or an earlier turn's event cannot satisfy those output assertions.

These are synthetic-speech tests on an 8 GB Mac. They do not measure a physical iPhone microphone, sound coming from an iPhone speaker, Bluetooth routing, Silent Mode, or real-world accents/noise. The compact Spanish model can substitute “Tiene” for “Quiero”; exact transcripts are retained. Success of a playback test does not certify semantic accuracy. Recognized text remains editable; both texts remain in local history. Cold loads and slower phones can still take several seconds; no fixed iPhone latency is promised.

`model-verification*.json` cover actual typed translation after an offline reload. `translation-benchmark.json` compares 18 sentences using four beams and greedy decoding, 36 inference runs; all paired outputs matched in that set. Cold-load/run-order effects are included, so those raw times do not establish an isolated speedup. `recognition-benchmark.json` retains the earlier 32-run acoustic-model comparison, not a new 1.4 phone benchmark.

## Published performance and update check

In the final seven-turn WebKit run, English/Mandarin turns began real translated audio **0.93–1.48 seconds** after the finish click. The matching 1.4 cases took about **6.36–13.94 seconds**. Spanish began audio in **4.52–4.70 seconds** and still has recognition errors in some runs. See `voice-performance-comparison.json` for every paired observation, dates, and source commits. These are sequential synthetic-speech runs on a development Mac, not controlled iPhone benchmarks.

The final typed WebKit test took 5.94 seconds for its first cold translation immediately after reload, then 1.30–2.33 seconds for the remaining five directions. Chrome took about 0.8–1.8 seconds. Cold starts can still be slower; the app prepares engines while the person types or speaks.

A final real test exposed the startup race fixed in 1.5.1: entering text before the installed-language scan finished could leave a false missing-pack error. The product now waits for readiness and automatically retries when language availability changes. The regression test delays that scan deliberately; the real WebKit test enters text immediately after an offline reload. Both pass.

`update-verification.json` confirms the live 1.5 → 1.5.1 upgrade, saved-history retention, full browser restart with networking disabled, and immediate automatic typed phrase translation. The same test profile previously passed the 1.3 → 1.4 → 1.5 migrations. [GitHub browser checks](https://github.com/Jameslovecs/pocket-phrase/actions/runs/48440855738) also passed for the published application commit.

## Reproduce

```sh
npm ci
npm test
npm run build
npm run preview -- --port 4177
# In another terminal:
npm run test:e2e
npm run test:voice:fixtures  # macOS synthetic speech, local files
npm run test:voice
POCKET_BROWSER=webkit npm run test:voice
npm run test:models
POCKET_BROWSER=webkit npm run test:models
# Use the public deployment:
npm run test:voice -- https://pocket-phrase.jamesbonds520.chatgpt.site
POCKET_BROWSER=webkit npm run test:voice -- https://pocket-phrase.jamesbonds520.chatgpt.site
```

Real tests download about 928 MB of recommended models. Run heavy model suites sequentially for meaningful timings. UI tests need Playwright Chrome/Chromium and WebKit. Linux CI substitutes only media/recognition in UI tests; it does not download and benchmark all models.

## Release boundaries

The native iPhone source is unchanged by the 1.4/1.5 web updates. There is no App Store/TestFlight binary. Physical iPhone validation and real-human accuracy evaluation remain unfinished. The live web app is the immediately available product.

Old 1.2/1.3 audio reports observed system speech events, which did not establish audibility on the user's phone. Version 1.4 removes that output path entirely and generates audio files with separately downloaded voices. Source/runtime licenses are in THIRD_PARTY_NOTICES.md.

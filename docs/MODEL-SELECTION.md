# Speech model selection — reviewed December 9, 2026

The 114-entry travel phrasebook is not a recognition dictionary. Microphone
audio is decoded by an acoustic/language model; the resulting text is then
translated by a separate OPUS-MT model. Expanding the phrasebook cannot correct
misheard Chinese. Version 1.5 adds streaming Mandarin and compact English recognition; version 1.4 simplifies conversation and replaces system voice output.

| Option | Actual model | Download | Intended use |
| --- | --- | --- | --- |
| Streaming Mandarin speech | Icefall streaming Zipformer large, INT8 | 167 MB | Default Mandarin; processes frames while recording |
| Fast English speech | Moonshine Tiny English, quantized ORT | 44 MB | Default English; short turns |
| Offline voice input | OpenAI Whisper Base, quantized ONNX | 80 MB | Default Spanish; also supports English/Chinese |
| Fast Chinese & English speech | Alibaba / Tongyi SenseVoice Small, INT8 | 240 MB | Optional alternative retained for existing users |
| Enhanced Spanish speech | OpenAI Whisper Small, quantized ONNX | 252 MB | Optional slower Spanish model |

An explicit advanced selection is respected. All recommended recognition packs total 291 MB; four translation directions add 478 MB and three audio models add 159 MB. The full recommended kit is **927,862,584 bytes of models**, plus about 63 MB of app assets (about 945 MiB total). Existing optional models remain until removed explicitly; an upgraded device with old and new packs can use more than 1 GB. A pair can be prepared with one button; downloads still require an explicit tap.

## Faster candidates evaluated for 1.5

- [Streaming Mandarin Zipformer](https://huggingface.co/csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30), revision `a65c41b60ff6b0a4da38b0e64eabf038861c2318`, is converted from Icefall's multi-Chinese streaming model. It processes audio during capture, instead of waiting for the entire turn. Eight clean synthetic clips took about 0.63–1.07 seconds each when decoded as whole clips in the desktop Chrome probe. Real conversation tests separately exercise chunked 48 kHz capture and completion.
- [Moonshine Tiny English](https://huggingface.co/csukuangfj2/sherpa-onnx-moonshine-tiny-en-quantized-2026-02-27), revision `d1e6c30921780b8508d04b492dfb3ce8a51605d4`, took about 0.11–0.21 seconds per clean English clip after model preparation in desktop Chrome/WebKit probes. This is the non-streaming English model executed by sherpa-onnx, not the newer official Moonshine streaming WASM SDK.
- These small probes do not prove higher general accuracy. Zipformer misheard 最晚 as 最顽 in the cruise-boarding sample; Moonshine changed “at two” to “a two” in one English sample. Alternative models and transcript correction remain available.
- The faster Kroko Spanish streaming candidate changed “Quiero” to “Tire” in the water request, so it was rejected. The selected Whisper Base can also mishear this phrase in full capture; it is not claimed to solve Spanish accuracy.
- [Moonshine's current license matrix](https://github.com/moonshine-ai/moonshine/blob/main/docs/models/available-models.md) now lists streaming models in all available languages under MIT. Legacy non-English non-streaming models retain noncommercial terms. Its newer streaming browser SDK requires a different runtime and cross-origin isolation; it has not been enabled in this deployment. English Tiny's MIT terms are included in the repository.

## Why not just use the newest model?

A recent upload/conversion does not mean a new training run, and recency does
not guarantee accuracy on a phone. This release pins exact revisions rather
than silently changing weights underneath an offline installation.

We reviewed these alternatives:

- [SenseVoice Small](https://huggingface.co/FunAudioLLM/SenseVoiceSmall) and the
  [sherpa-onnx conversions](https://k2-fsa.github.io/sherpa/onnx/sense-voice/pretrained.html).
  The 2025-09-09 revision adds Cantonese training; it degraded the English
  synthetic sample in our comparison. We selected the original multilingual
  model for the current Mandarin/English scope. This is deliberately not
  advertised as the newest trained model.
- [Fun-ASR Nano conversion](https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-funasr-nano-int8-2025-12-17).
  It was fast in the local WASM probe but produced worse transcripts for our
  Spanish sample and misheard 巴士 as 巴市. It was not selected.
- [Whisper Small](https://huggingface.co/onnx-community/whisper-small) corrected the earlier full-capture Spanish sample that Base misheard in WebKit.
  Both models recognized all four clean Spanish benchmark clips correctly.
  Small took about 12 seconds per clip versus 3.6 seconds for Base, so this
  small set does not demonstrate a general accuracy improvement. The compact
  option remains available for faster Spanish turns. The larger model timed out on a Chinese probe in this browser setup, so the
  shipped option is restricted to Spanish. It is a larger model, not a
  claim of universal accuracy or a new 2026 model.
- [Whisper large-v3-turbo](https://huggingface.co/onnx-community/whisper-large-v3-turbo/tree/main/onnx)
  has substantially larger memory/download requirements (the q8 encoder and
  decoder together exceed 1 GB). It was not shipped in the iPhone-oriented
  browser build.
- [Moonshine Chinese](https://huggingface.co/moonshine-ai/moonshine-base-zh)
  has separate noncommercial legacy-model terms; it was not selected for
  this openly reusable product.
- Direct WebGPU execution of the current quantized Whisper Small graphs was
  experimentally tested. It loaded but produced invalid text in the sample,
  so this release keeps the verified WASM path. A successful model load is
  insufficient evidence to enable acceleration.

## What was measured

`recognition-benchmark.json` contains verbatim results for 16 synthetic speech
samples: eight Chinese, four English, and four Spanish. The compact model covers all 16; SenseVoice covers 12 Mandarin/English samples;
the larger Whisper option covers the four Spanish samples.
Model preparation and warm recognition are timed separately. Runtime timing
on a shared 8 GB development Mac varies with other work and is not an iPhone
latency claim. These clean synthetic samples do not establish accuracy for
human accents, background noise, names, or every travel situation.

`voice-verification*.json` separately tests the microphone capture pipeline,
recognition, translation, non-silent generated waveforms, and native HTML audio playback with the
network disabled. The reported Chinese price sentence and manual replay are
included. Physical iPhone microphone/speaker behavior remains unverified.

## Performance changes independent of model quality

Mandarin recognition starts with the Speak action and consumes captured frames while the person records. English and Spanish recognition prepare while recording. A completed turn no longer destroys the engine. Engines
are reused between turns and released after 60 seconds idle or when leaving
the page. Readiness checks enumerate cache keys on app open/return and download changes. They no longer run for each recording completion or translation: a WebKit trace measured 3.4 seconds in this check alone. Workers still require local files when loading models. Translation uses greedy decoding instead of four beams. In `translation-benchmark.json`, all 18 sample outputs were identical under both settings. This small regression set does not prove equal quality for arbitrary sentences; beam search can differ elsewhere. That report includes cold-start costs and run-order effects, so its overall timing ratio is not an isolated decoding speedup. The app warms a selected translation direction and keeps two recently used directions loaded to avoid repeated loading during replies. It trims leading/trailing quiet recording edges, retaining padding and internal pauses.

Recognition is not guaranteed. Names, amounts, negations, and times should be
checked in the retained transcript. Correcting text and translating again
remains available without discarding the conversation.

## Measured recognition latency

In the recorded Chrome-on-macOS comparison, median warm Mandarin recognition
was 4.16 seconds with Whisper Base and 0.89 seconds with SenseVoice Small
(about 4.7× faster). SenseVoice corrected the no-ice request, room number
1208, and cruise-boarding question. Homophones such as 邮轮/游轮 and 预订/预定
still differ. These are recognition-only timings for eight clean synthetic
clips, excluding translation and spoken output; they are not iPhone timings.

## Offline audio in 1.4

The web app no longer uses SpeechSynthesis. Piper Amy (English), Piper Davefx (Spanish), and Icefall AISHELL-3 VITS low (Chinese) generate real WAV samples with a pinned sherpa-onnx runtime. Output uses the same audio element authorized by the recording-finish/replay tap; the microphone is closed first. Short generated files are retained in memory for replay. The Chinese model is an 8 kHz voice selected for fast synthesis; it sounds less natural than larger voices. Numeric amounts/times are expanded to Chinese characters before the lexicon consumes them. Model sources and licenses are in THIRD_PARTY_NOTICES.md.

The full-capture Spanish Base sample still sometimes substitutes “Tiene” for “Quiero”. That is a recognition error, not a successful exact transcript. The test checks expected topic words, waveform validity, offline execution and completed playback; it is not a semantic-accuracy certification. Users can edit the transcript or select the larger Spanish model. No model is advertised as universally accurate or “the latest dictionary”.

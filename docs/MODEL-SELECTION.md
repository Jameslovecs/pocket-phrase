# Speech model selection — reviewed December 9, 2026

The 114-entry travel phrasebook is not a recognition dictionary. Microphone
audio is decoded by an acoustic/language model; the resulting text is then
translated by a separate OPUS-MT model. Expanding the phrasebook cannot correct
misheard Chinese. Version 1.3 upgraded speech recognition; version 1.4 simplifies conversation and replaces system voice output.

| Option | Actual model | Download | Intended use |
| --- | --- | --- | --- |
| Fast Chinese & English speech | Alibaba / Tongyi SenseVoice Small, INT8 ONNX | 240 MB | Recommended for Mandarin and English; non-autoregressive recognition |
| Enhanced Spanish speech | OpenAI Whisper Small, quantized ONNX | 252 MB | Spanish recognition option |
| Offline voice input | OpenAI Whisper Base, quantized ONNX | 80 MB | Compact alternative retained for existing users and smaller devices |

Recommended mode prefers SenseVoice for Mandarin/English and compact Whisper Base for faster Spanish turns. An explicit advanced selection is respected. Whisper Small remains an optional slower Spanish model. The two recommended recognition packs total 319 MB; all translation directions add 478 MB, and the three audio models add 159 MB. The full recommended kit is 956 MB plus 63 MB of app assets (about 972 MiB total). A pair can be prepared with one button; downloads still require an explicit tap.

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

Recognition starts preparing after microphone permission is granted, while
the person records. A completed turn no longer destroys the engine. Engines
are reused between turns and released after 60 seconds idle or when leaving
the page. Readiness checks enumerate cache keys rather than reopening every
large model response. Translation uses greedy decoding instead of four beams. In `translation-benchmark.json`, all 18 sample outputs were identical under both settings. This small regression set does not prove equal quality for arbitrary sentences; beam search can differ elsewhere. That report includes cold-start costs and run-order effects, so its overall timing ratio is not an isolated decoding speedup. The app warms a selected translation direction and keeps two recently used directions loaded to avoid repeated loading during replies. It trims leading/trailing quiet recording edges, retaining padding and internal pauses.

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

# Speech model selection — reviewed December 9, 2026

The 114-entry travel phrasebook is not a recognition dictionary. Microphone
audio is decoded by an acoustic/language model; the resulting text is then
translated by a separate OPUS-MT model. Expanding the phrasebook cannot correct
misheard Chinese. Version 1.3 upgrades speech recognition directly.

| Option | Actual model | Download | Intended use |
| --- | --- | --- | --- |
| Fast Chinese & English speech | Alibaba / Tongyi SenseVoice Small, INT8 ONNX | 240 MB | Recommended for Mandarin and English; non-autoregressive recognition |
| Enhanced Spanish speech | OpenAI Whisper Small, quantized ONNX | 252 MB | Spanish recognition option |
| Offline voice input | OpenAI Whisper Base, quantized ONNX | 80 MB | Compact alternative retained for existing users and smaller devices |

Recommended mode uses the best available installed option for the selected
language. SenseVoice is never selected for Spanish. A deliberate compact-model
choice is respected. The two recommended speech downloads total about 492 MB;
all four translation directions add about 478 MB. Existing compact downloads
can be removed separately if storage is tight. Nothing downloads automatically.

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
recognition, translation, and real native speech start/end events with the
network disabled. The reported Chinese price sentence and manual replay are
included. Physical iPhone microphone/speaker behavior remains unverified.

## Performance changes independent of model quality

Recognition starts preparing after microphone permission is granted, while
the person records. A completed turn no longer destroys the engine. Engines
are reused between turns and released after 60 seconds idle or when leaving
the page. Readiness checks enumerate cache keys rather than reopening every
large model response. Translation still uses the existing four-beam decoding
configuration; we did not trade away translation quality by reducing it.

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

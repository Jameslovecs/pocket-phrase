# Privacy

Pocket Phrase does not have accounts, analytics, ads, a translation server, or a cloud-text fallback.

## Local data

The web app stores bookmarks, saved translations, the last 50 conversations, selected languages, and optional trip details in `localStorage` under `pocket-phrase-v1`. Voice-output preferences (enabled, speed, and per-language voice identifiers) use `pocket-phrase-voice-output-v1`; they stay on the device and are not included in conversation backups. App assets and model files use Cache Storage. There is no app-managed cloud sync. Clearing site data or uninstalling may remove local data. Exported backups are ordinary JSON files containing your entered details; keep them private if they contain personal information.

Translation runs in a local Web Worker. Model input and output are not transmitted by the application. Copy sends text to the device clipboard. Downloading a backup saves a file locally; restoring reads only the file you choose.

## Network access

The hosting provider receives ordinary HTTPS requests for the app and its resources. It may keep its own infrastructure logs. Explicit model downloads request files from Hugging Face and its CDN, which receive network metadata such as IP address and requested model path. No user-entered translation text is part of those URLs. External links open only when selected.

Browser, operating-system, extension, keyboard, and device backup behavior is outside the app's control. The app does not claim to disable their telemetry or syncing.

## Speech and native app

The web app generates WAV audio locally with downloaded Piper/VITS models and plays it through an HTML audio element. It does not call system speech synthesis or a remote voice API. The last six generated utterances may be kept in memory for fast replay; leaving the page clears them. Missing audio packs are downloaded explicitly in Offline kit. Microphone access is requested only after you tap **Speak** with the voice pack installed. The app records at most 20 seconds in memory, processes it locally with the selected Zipformer, Moonshine, SenseVoice or Whisper model, and discards the recording after transcription or cancellation. Streaming Mandarin processes microphone chunks locally as they arrive and shows partial words; these chunks are never sent across the network. It does not send audio to a speech service, store recordings, or use the browser’s potentially network-backed SpeechRecognition API. Leaving the page or cancelling stops capture. Finishing a recording automatically replaces the current input with the recognized words, translates, and, when Voice output is enabled, plays locally generated translation audio. The editable transcript and translated text follow the normal local-history behavior described above.

The native iPhone source uses Apple Translation, Apple Speech, and AVFoundation. It checks `supportsOnDeviceRecognition` and sets `requiresOnDeviceRecognition = true`; unsupported offline speech languages produce a message rather than a network fallback. Microphone and speech authorization are requested when starting voice input. No audio files are written. Apple manages language/voice downloads and may collect its own framework diagnostics under Apple's policies. The native app stores saved cards in UserDefaults and has no app-managed server.

## Removal

Remove individual saved cards/bookmarks in the app. Clear recent conversations with the history control. Language and voice packs can be removed in Offline kit. To remove all app data, use your browser's site-data settings. Export first if you want to keep a copy.

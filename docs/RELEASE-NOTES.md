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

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

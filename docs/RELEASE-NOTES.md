# Pocket Phrase 1.0

Public app: https://pocket-phrase.jamesbonds520.chatgpt.site

This release delivers an immediately usable, installable travel website with 114 English/Chinese/Spanish phrases, six-direction on-device text translation, local voices, large conversation cards, bookmarks, saved translations, trip details, recent conversations, and JSON backup/restore.

Each free-text language direction uses an explicit ~120 MB download. Chinese/Spanish goes through English. The app has no account, paid API, cloud translation fallback, or analytics package.

Downloads can be paused/retried, partial files can be removed, and the offline shell can be repaired. Static-host index redirects are normalized before caching so offline reloads work in Chrome and WebKit.

The native iPhone source uses Apple Translation and the same phrasebook. It compiles on local Xcode and a clean GitHub macOS runner. No signed IPA, App Store release, or TestFlight build is provided. Physical iPhone/Android performance and native offline language downloads remain unverified.

Real offline browser inference and 24 browser product checks passed against the public site. See TESTING.md and the model-verification JSON files for details and verbatim sample outputs. Compact machine translation is imperfect; confirm important details.

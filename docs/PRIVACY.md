# Privacy

Pocket Phrase does not have accounts, analytics, ads, a translation server, or a cloud-text fallback.

## Local data

The web app stores bookmarks, saved translations, the last 50 conversations, selected languages, and optional trip details in `localStorage` under `pocket-phrase-v1`. App assets and model files use Cache Storage. There is no app-managed cloud sync. Clearing site data or uninstalling may remove local data. Exported backups are ordinary JSON files containing your entered details; keep them private if they contain personal information.

Translation runs in a local Web Worker. Model input and output are not transmitted by the application. Copy sends text to the device clipboard. Downloading a backup saves a file locally; restoring reads only the file you choose.

## Network access

The hosting provider receives ordinary HTTPS requests for the app and its resources. It may keep its own infrastructure logs. Explicit model downloads request files from Hugging Face and its CDN, which receive network metadata such as IP address and requested model path. No user-entered translation text is part of those URLs. External links open only when selected.

Browser, operating-system, extension, keyboard, and device backup behavior is outside the app's control. The app does not claim to disable their telemetry or syncing.

## Speech and native app

The web app selects only speech voices marked local by the browser. If no local voice is available, it asks the user to use a large-text card or install a system voice. It never requests microphone access.

The native iPhone source uses Apple Translation and AVFoundation. Apple manages language/voice downloads and may collect its own framework diagnostics under Apple's policies. The native app stores saved cards in UserDefaults and has no app-managed server.

## Removal

Remove individual saved cards/bookmarks in the app. Clear recent conversations with the history control. Language packs can be removed in Offline kit. To remove all app data, use your browser's site-data settings. Export first if you want to keep a copy.

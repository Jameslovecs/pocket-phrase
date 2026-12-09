# Deployment

## Static hosting

Build using Node 22.18+ and `npm ci && npm run build`. Publish **only `dist/`** at the root of an HTTPS origin. Serve `/index.html` for the root (redirecting `/index.html` to `/` is also supported); the app uses in-page navigation. Do not serve source files, `.git`, caches, or development tooling.

- `sw.js`: JavaScript, revalidate on each visit.
- `assets/*`: hashed assets; immutable caching is fine.
- `runtime/*.wasm`: `application/wasm`.
- `runtime/*.mjs`: `text/javascript` or `application/javascript`.
- `manifest.webmanifest`: `application/manifest+json`.

The service worker caches local app resources, the microphone AudioWorklet, and the inference runtime (about 63 MB total). Model weights are explicitly downloaded from `https://huggingface.co` and its signed CDN URLs to a separate versioned Cache Storage namespace. No server proxy is needed. Hugging Face CORS must be reachable during download; inference itself does not connect to Hugging Face.

The app uses one WASM thread, so cross-origin isolation headers are not required. If you add a CSP, allow same-origin scripts/workers and WASM compilation (`wasm-unsafe-eval`); allow download connections to the Hugging Face CDN. Do not disable the model worker, AudioWorklet, or service worker. Microphone input requires HTTPS and a Permissions-Policy that allows microphone access on the app origin; embedded frames must explicitly allow the microphone. No cloud speech endpoint is required.

## Current public deployment

ChatGPT Sites project: `appgprj_6b19a5dcb8208191ad357fff84089c17`.
Public URL: https://pocket-phrase.jamesbonds520.chatgpt.site
Source: https://github.com/Jameslovecs/pocket-phrase

This repository contains no hosting tokens or API credentials. The tracked project ID is an identifier, not a secret. The Sites source repository is synchronized through short-lived credentials supplied outside source control. GitHub and Sites remotes are independent.

## Updating

Build, run tests, publish the new static output. The generated service-worker cache name is a digest of the build. A successfully installed worker retains one previous app-shell cache and deletes older shells, while retaining model caches and user data. Reload after an update if a previously open tab cannot load the new engine. Backups remain compatible within schema version 1.

Model files are pinned to specific commits in `src/packs.ts`. If updating a model, update the revision and exact expected byte sizes together and repeat real offline inference tests. Existing old-revision files can be removed with the all-downloads cleanup control.

## Native distribution

The iPhone target builds without third-party Swift packages. Personal device installation needs Apple signing in Xcode. App Store/TestFlight distribution additionally needs an Apple developer account, signing/provisioning, privacy disclosures, screenshots, and review. No enrollment or paid Apple service has been activated by this project.


## App updates and recovery

Keep the service worker URL at `/sw.js`. Releases use a content-hashed app
cache and an explicit semantic version in `package.json`. Navigation tries
the network with a short timeout and falls back to the complete offline shell.
New code is precached atomically, while one previous shell is retained for
worker imports in an already-open tab. Model-cache entries are separate.

Use `/?update=1.3.0` for recovery from releases that did not listen for update
messages. The newly activated worker navigates only clients with this explicit
recovery parameter, without awaiting navigation inside its activation event.
Normal open tabs get an update prompt and do not reload automatically. The
update button preserves the unfinished typed draft in session storage.

Run `npm run test:e2e -- tests/updates.spec.ts` against a built preview to test
a real legacy cache-first worker, migration, preservation, and offline reload.

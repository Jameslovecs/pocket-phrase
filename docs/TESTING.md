# Release verification

Verified on 2026-12-09. These results describe this build and test environment, not every device.

## Automated checks

- **7 domain tests passed**: 114 complete three-language phrases, stable unique IDs and categories, exact phrase matching without fabricated translations, multilingual search, all six routing directions, backup round trips, malformed input rejection, and text-only handling of markup.
- **24 browser checks passed** across Chrome desktop, a narrow Chrome touch viewport, and a narrow WebKit touch viewport. The checks cover bundled translation, direction swapping, full-screen cards, offline reload, saved-card persistence, phrase search/bookmarks, trip details, export, valid/invalid restore, missing-pack honesty, horizontal overflow, failed downloads, removal of partial files, and repairing an intentionally removed offline asset.
- **Real translation models passed all six directions with networking disabled after a fresh reload** in both Chrome and WebKit on the desktop test machine. Each direction used a new input and the UI verified the on-device model path, not a bundled phrase or cached translation. See the JSON reports for actual input, output, and timing.
- **Native iPhone simulator build passed**, plus Swift checks for all 114 bundled phrases × three languages and saved-card serialization in all six directions. An iPhone simulator screenshot is included in this directory.
- `npm audit` reported **0 vulnerabilities** in the installed dependency tree at verification time.

## Public deployment

The same **24 browser checks passed against the live HTTPS URL**, including fresh offline reloads and recovery flows. All six real-model translation directions also passed with networking disabled after fresh reloads in Chrome and WebKit against the public deployment. The JSON reports include the URL and tested application commit `ac963b288f4cab0b03eb787c1a84be9a7fa2c6ca`.

The initial hosted test exposed an `index.html` redirect that browsers rejected as a cached navigation response. The service worker now stores normalized non-redirect responses. Local preview deliberately reproduces that redirect, and the offline flow passed on all three browser configurations with it enabled.

Native compilation and phrase-data tests also passed on GitHub's clean macOS runner. Linux CI explicitly skips unused ONNX Node/CUDA downloads, because inference runs in the browser.

## Translation quality

The model test checks recognizable meaning for a small set of everyday requests. It is not a comprehensive translation benchmark or a human-reviewed certification. Reported outputs are kept verbatim, including awkward wording. In the Spanish → Chinese example, the output contains an unnecessary trailing word. The app should be used for simple conversations, with confirmation of important details.

Chinese ↔ Spanish uses an English intermediate, so errors can compound. The 114 bundled phrases are authored separately from machine output and are available without a model. Speech playback depends on installed local voices and was not verified on a physical handset.

## Coverage limits

- No physical iPhone or Android handset has been used for hardware/performance validation. A WebKit test is useful compatibility evidence; it does not prove that a low-memory iPhone can load the same model.
- Native Apple Translation language downloads and airplane-mode inference need a physical iPhone; only compilation, phrase data, serialization, and the initial simulator screen were verified.
- Browser storage eviction is simulated by deleting a cached app asset. No test can guarantee the operating system will retain browser data indefinitely.
- Native App Store/TestFlight signing and submission are not part of this release.

## Reproduce

```sh
npm ci
npm test
npm run build
npm run preview -- --port 4177
# In another terminal:
npm run test:e2e
npm run test:models
POCKET_BROWSER=webkit npm run test:models
```

Real-model checks download ~478 MB to separate browser profiles under `/tmp`, and have up to ten minutes per pack. `POCKET_TEST_PROFILE` overrides the test profile directory. Do not point it at your personal browser profile. `BASE_URL` redirects normal browser tests to a hosted deployment; an optional URL argument does the same for real-model tests.

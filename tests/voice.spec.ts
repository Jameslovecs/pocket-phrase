import { test, expect, type Page } from "@playwright/test";
import { voicePack } from "../src/packs";

// These isolate UI/permission/cleanup paths. Model-state markers are test-only;
// real-voice.mjs separately downloads and exercises the actual speech model offline.
test.use({ serviceWorkers: "block" });
async function ready(page: Page) {
  await page.goto("/");
  await page.evaluate(async (pack) => {
    const cache = await caches.open("pocket-phrase-models-v1");
    for (const file of pack.files) await cache.put(`${location.origin}/models/${pack.id}/${pack.revision}/${file.name}`, new Response("UI test marker; not an inference model", { headers: { "x-pocket-bytes": String(file.size) } }));
  }, voicePack);
  // Non-persistent WebKit contexts discard in-memory Cache Storage on reload.
  // Refresh the app's installed-state check without a navigation in these UI tests.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.locator(".voice-caption")).toContainText("Offline voice ready");
}
async function fakeMicrophone(page: Page, pending = false, audible = false) {
  await page.addInitScript(({ pending, audible }) => {
    const w = window as any;
    w.__streams = [];
    w.__tracks = [];
    w.__contexts = [];
    Object.getPrototypeOf(navigator.mediaDevices).getUserMedia = async () => {
      const context = new AudioContext();
      await context.resume();
      const source = context.createConstantSource();
      source.offset.value = audible ? 0.1 : 0;
      const destination = context.createMediaStreamDestination();
      source.connect(destination); source.start();
      const track = destination.stream.getTracks()[0];
      w.__tracks.push(track); // Retain WebKit's JS wrapper and its cleanup override.
      const stop = track.stop.bind(track);
      track.stop = () => { stop(); source.stop(); void context.close(); };
      w.__streams.push(destination.stream); w.__contexts.push(context);
      if (pending) await new Promise(resolve => { w.__allowMicrophone = resolve; });
      return destination.stream;
    };
  }, { pending, audible });
}
async function microphoneStopped(page: Page) {
  await expect.poll(() => page.evaluate(() => (window as any).__streams.length > 0 && (window as any).__streams.every((s: MediaStream) => s.getTracks().every(t => t.readyState === "ended")) && (window as any).__contexts.every((c: AudioContext) => c.state === "closed"))).toBe(true);
}
test("voice setup is explicit and download errors keep text usable", async ({ page }) => {
  await page.addInitScript(() => { Object.getPrototypeOf(navigator.mediaDevices).getUserMedia = async () => { throw new Error("Microphone must not be requested before the pack exists"); }; });
  await page.route("https://huggingface.co/**", route => route.fulfill({ status: 503, body: "Unavailable" }));
  await page.goto("/");
  await page.getByRole("button", { name: "Speak in English", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Speak your own words");
  await page.getByRole("button", { name: "Download Offline voice input", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Download failed");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.getByLabel("Text to translate")).toBeEnabled();
});
test("denied permission preserves the draft and explains recovery", async ({ page }) => {
  await page.addInitScript(() => { Object.getPrototypeOf(navigator.mediaDevices).getUserMedia = async () => { throw new DOMException("User denied microphone", "NotAllowedError"); }; });
  await ready(page);
  await page.getByLabel("Text to translate").fill("Keep these words");
  await page.getByRole("button", { name: "Speak in English", exact: true }).click();
  await expect(page.locator(".voice-message")).toContainText("browser settings");
  await expect(page.getByLabel("Text to translate")).toHaveValue("Keep these words");
  await expect(page.getByLabel("Text to translate")).toBeEnabled();
});
test("cancel and navigation release the microphone without losing a draft", async ({ page }) => {
  await fakeMicrophone(page); await ready(page);
  await page.getByLabel("Text to translate").fill("My room is 305.");
  await page.getByRole("button", { name: "Speak in English", exact: true }).click();
  await expect(page.getByRole("button", { name: "Translate & play" })).toBeVisible();
  await expect(page.getByLabel("Source language")).toBeDisabled();
  await expect(page.getByLabel("Text to translate")).toBeDisabled();
  await page.getByRole("button", { name: "Cancel voice input" }).click();
  await microphoneStopped(page);
  await expect(page.getByLabel("Text to translate")).toHaveValue("My room is 305.");
  await page.getByRole("button", { name: "Speak in English", exact: true }).click();
  await expect(page.getByRole("button", { name: "Translate & play" })).toBeVisible();
  await page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("button", { name: "Phrasebook", exact: true }).isVisible().then(async visible => {
    await page.getByRole("navigation", { name: visible ? "Mobile navigation" : "Main navigation" }).getByRole("button", { name: "Phrasebook", exact: true }).click();
  });
  await microphoneStopped(page);
});
test("silence is rejected before inference and all microphone tracks stop", async ({ page }) => {
  await fakeMicrophone(page); await ready(page);
  await page.getByRole("button", { name: "Speak in English", exact: true }).click();
  await expect(page.locator(".voice-time")).toContainText("1 /", { timeout: 10000 });
  await page.getByRole("button", { name: "Translate & play" }).click();
  await expect(page.locator(".voice-message")).toContainText("No clear speech");
  await microphoneStopped(page);
  await expect(page.getByLabel("Text to translate")).toHaveValue("");
  await expect(page.getByLabel("Text to translate")).toBeEnabled();
});
test("cancelling a pending permission request closes a microphone granted later", async ({ page }) => {
  await fakeMicrophone(page, true); await ready(page);
  await page.getByRole("button", { name: "Speak in English", exact: true }).click();
  await expect(page.getByText("Opening microphone", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Cancel voice input" }).click();
  await page.evaluate(() => (window as any).__allowMicrophone());
  await microphoneStopped(page);
  await expect(page.getByRole("button", { name: "Translate & play" })).toHaveCount(0);
  await expect(page.getByLabel("Text to translate")).toBeEnabled();
});
test("the recording time limit stops capture automatically", async ({ page }) => {
  await fakeMicrophone(page); await ready(page);
  await page.clock.install();
  await page.getByRole("button", { name: "Speak in English", exact: true }).click();
  await expect(page.getByRole("button", { name: "Translate & play" })).toBeVisible();
  await page.clock.fastForward(21000);
  await expect(page.getByRole("button", { name: "Translate & play" })).toHaveCount(0);
  await microphoneStopped(page);
  await expect(page.locator(".voice-message")).toContainText("No clear speech");
});

// These tests isolate the conversation UI. ASR is stubbed here; test:voice uses
// the real model. Speech events are simulated so Linux CI needs no OS speakers.
async function outputDevice(page: Page, missing = false, blocked = false) {
  await page.addInitScript(({ missing, blocked }) => {
    const w = window as any;
    w.__spoken = []; w.__speechBlocked = blocked;
    const voices = [
      { name: "Local English", voiceURI: "local-en", lang: "en-US", localService: true },
      { name: "Local Spanish", voiceURI: "local-es", lang: "es-ES", localService: true },
      { name: "Local Mexican", voiceURI: "local-mx", lang: "es-MX", localService: true },
      { name: "Remote Spanish", voiceURI: "remote-es", lang: "es-ES", localService: false },
    ];
    const speech = Object.assign(new EventTarget(), {
      getVoices: () => w.__voiceListOverride ?? (missing ? voices.filter(v => v.lang === "en-US" || !v.localService) : voices),
      cancel: () => {},
      speak: (u: any) => {
        if (!u.text) return;
        if (w.__speechBlocked) { setTimeout(() => u.onerror?.({ error: "not-allowed" }), 20); return; }
        w.__spoken.push({ text: u.text, lang: u.lang, local: u.voice.localService, rate: u.rate, micStopped: (w.__streams || []).every((s: MediaStream) => s.getTracks().every(t => t.readyState === "ended")) });
        setTimeout(() => u.onstart?.(), 20); setTimeout(() => u.onend?.(), 100);
      },
    });
    Object.defineProperty(window, "speechSynthesis", { value: speech });
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: class { text: string; constructor(text: string) { this.text = text; } } });
  }, { missing, blocked });
}
async function conversation(page: Page, delay = 40) {
  await fakeMicrophone(page, false, true);
  await page.route(/\/assets\/voice\.worker-[^/]+\.js/, route => route.fulfill({ contentType: "text/javascript", body: `self.onmessage = ({ data }) => { if (data.type === "prepare") { self.postMessage({ id: data.id, type: "ready" }); return; } setTimeout(() => self.postMessage({ id: data.id, type: "result", text: "Where is the restroom?" }), ${delay}); };` }));
  await ready(page);
}
async function recordTurn(page: Page, label = "Translate & play") {
  await page.getByRole("button", { name: "Speak in English", exact: true }).click();
  await expect(page.locator(".voice-time")).toContainText("1 /", { timeout: 10000 });
  await page.getByRole("button", { name: label, exact: true }).click();
}
test("one finish tap translates, speaks the target language, retains text, and replays", async ({ page }) => {
  await outputDevice(page); await conversation(page);
  await page.getByLabel("Text to translate").fill("An older turn must not be appended.");
  await recordTurn(page);
  await expect(page.locator(".translated-text")).toHaveText("¿Dónde está el baño?");
  await expect(page.getByLabel("Text to translate")).toHaveValue("Where is the restroom?");
  await expect.poll(() => page.evaluate(() => (window as any).__spoken)).toEqual([{ text: "¿Dónde está el baño?", lang: "es-ES", local: true, rate: 0.9, micStopped: true }]);
  await expect(page.getByRole("button", { name: "Play translation", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Play translation", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__spoken.length)).toBe(2);
  await microphoneStopped(page);
  await page.getByRole("button", { name: "Save translation", exact: true }).click();
  await expect(page.getByRole("button", { name: "Unsave translation", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recent conversations" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test("voice output can be disabled and replay still works without losing text", async ({ page }) => {
  await outputDevice(page); await conversation(page);
  await page.getByRole("switch", { name: "Voice output" }).uncheck();
  await recordTurn(page, "Translate recording");
  await expect(page.locator(".translated-text")).toHaveText("¿Dónde está el baño?");
  expect(await page.evaluate(() => (window as any).__spoken)).toEqual([]);
  await page.getByRole("button", { name: "Play translation", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__spoken.length)).toBe(1);
  await page.reload();
  await expect(page.getByRole("switch", { name: "Voice output" })).not.toBeChecked();
});
test("local voice and speed preferences persist and remote voices stay excluded", async ({ page }) => {
  await outputDevice(page); await page.goto("/");
  await page.getByText("Voice & speed", { exact: false }).first().click();
  await expect(page.getByLabel("Output voice").locator("option")).toHaveCount(3);
  await page.getByLabel("Output voice").selectOption("local-mx");
  await page.getByLabel("Slower speech", { exact: true }).first().check();
  await page.getByRole("button", { name: "Test voice", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__spoken.at(-1)?.lang)).toBe("es-MX");
  expect(await page.evaluate(() => (window as any).__spoken.at(-1).rate)).toBe(0.72);
  await page.reload();
  await page.getByText("Voice & speed", { exact: false }).first().click();
  await expect(page.getByLabel("Output voice")).toHaveValue("local-mx");
  await expect(page.getByLabel("Slower speech", { exact: true }).first()).toBeChecked();
});
test("cancel during recognition cannot publish or speak a late result", async ({ page }) => {
  await outputDevice(page); await conversation(page, 2500);
  await page.getByLabel("Text to translate").fill("Keep this draft");
  await recordTurn(page);
  await expect(page.getByText("Recognizing speech", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Cancel voice input" }).click();
  await microphoneStopped(page);
  await page.waitForTimeout(3000);
  await expect(page.getByLabel("Text to translate")).toHaveValue("Keep this draft");
  await expect(page.locator(".translated-text")).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__spoken)).toEqual([]);
});
test("missing local voices retain text and explain setup", async ({ page }) => {
  await outputDevice(page, true); await conversation(page); await recordTurn(page);
  await expect(page.locator(".translated-text")).toHaveText("¿Dónde está el baño?");
  await expect(page.locator(".audio-notice")).toContainText("No offline Spanish voice");
  expect(await page.evaluate(() => (window as any).__spoken)).toEqual([]);
});
test("blocked autoplay offers an immediate replay with the retained translation", async ({ page }) => {
  await outputDevice(page, false, true); await conversation(page); await recordTurn(page);
  await expect(page.locator(".audio-notice")).toContainText("Tap Play translation");
  await page.evaluate(() => { (window as any).__speechBlocked = false; });
  await page.getByRole("button", { name: "Play translation", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__spoken.length)).toBe(1);
});
test("newly installed voices become available without reloading the conversation", async ({ page }) => {
  await outputDevice(page, true); await page.goto("/");
  await page.locator(".voice-options summary").click();
  await expect(page.getByRole("button", { name: "Test voice", exact: true })).toBeDisabled();
  await page.evaluate(() => {
    (window as any).__voiceListOverride = [{ name: "Installed Spanish", voiceURI: "new-es", lang: "es-ES", localService: true }];
    speechSynthesis.dispatchEvent(new Event("voiceschanged"));
  });
  await expect(page.getByRole("button", { name: "Test voice", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Test voice", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__spoken.at(-1)?.lang)).toBe("es-ES");
});

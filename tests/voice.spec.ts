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
async function fakeMicrophone(page: Page, pending = false) {
  await page.addInitScript(({ pending }) => {
    const w = window as any;
    w.__streams = [];
    w.__tracks = [];
    w.__contexts = [];
    Object.getPrototypeOf(navigator.mediaDevices).getUserMedia = async () => {
      const context = new AudioContext();
      await context.resume();
      const source = context.createConstantSource();
      source.offset.value = 0;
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
  }, { pending });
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
  await expect(page.getByRole("button", { name: "Finish recording" })).toBeVisible();
  await expect(page.getByLabel("Source language")).toBeDisabled();
  await expect(page.getByLabel("Text to translate")).toBeDisabled();
  await page.getByRole("button", { name: "Cancel voice input" }).click();
  await microphoneStopped(page);
  await expect(page.getByLabel("Text to translate")).toHaveValue("My room is 305.");
  await page.getByRole("button", { name: "Speak in English", exact: true }).click();
  await expect(page.getByRole("button", { name: "Finish recording" })).toBeVisible();
  await page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("button", { name: "Phrasebook", exact: true }).isVisible().then(async visible => {
    await page.getByRole("navigation", { name: visible ? "Mobile navigation" : "Main navigation" }).getByRole("button", { name: "Phrasebook", exact: true }).click();
  });
  await microphoneStopped(page);
});
test("silence is rejected before inference and all microphone tracks stop", async ({ page }) => {
  await fakeMicrophone(page); await ready(page);
  await page.getByRole("button", { name: "Speak in English", exact: true }).click();
  await expect(page.locator(".voice-time")).toContainText("1 /", { timeout: 10000 });
  await page.getByRole("button", { name: "Finish recording" }).click();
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
  await expect(page.getByRole("button", { name: "Finish recording" })).toHaveCount(0);
  await expect(page.getByLabel("Text to translate")).toBeEnabled();
});
test("the recording time limit stops capture automatically", async ({ page }) => {
  await fakeMicrophone(page); await ready(page);
  await page.clock.install();
  await page.getByRole("button", { name: "Speak in English", exact: true }).click();
  await expect(page.getByRole("button", { name: "Finish recording" })).toBeVisible();
  await page.clock.fastForward(21000);
  await expect(page.getByRole("button", { name: "Finish recording" })).toHaveCount(0);
  await microphoneStopped(page);
  await expect(page.locator(".voice-message")).toContainText("No clear speech");
});

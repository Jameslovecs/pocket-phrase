// Real Whisper inference from reproducible synthetic speech, via the capture UI.
// Only microphone hardware is substituted; worklet, resampling, cache, worker,
// models, and translation are real. A physical-phone/noisy-room test is separate.
import { chromium, webkit, expect } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
const base = process.argv[2] || "http://127.0.0.1:4177";
const safari = process.env.POCKET_BROWSER === "webkit";
const directory = process.env.POCKET_AUDIO_FIXTURES || "/tmp/pocket-voice-fixtures";
const cases = [
  { lang: "en", spoken: "Could you bring me a bottle of water please?", meaning: /bottle.*water/i },
  { lang: "zh", spoken: "请问，去机场的巴士在哪里？", meaning: /[机機][场場].*巴士/ },
  { lang: "es", spoken: "Quiero una botella de agua por favor.", meaning: /botella.*agua/i },
];
function readPCM(wav) {
  let data, rate, bits, channels;
  for (let offset = 12; offset < wav.length; ) {
    const type = wav.toString("ascii", offset, offset + 4);
    const size = wav.readUInt32LE(offset + 4);
    if (type === "fmt ") { channels = wav.readUInt16LE(offset + 10); rate = wav.readUInt32LE(offset + 12); bits = wav.readUInt16LE(offset + 22); }
    if (type === "data") data = wav.subarray(offset + 8, offset + 8 + size);
    offset += 8 + size + (size % 2);
  }
  if (!data || bits !== 16 || channels !== 1 || rate !== 16000) throw new Error("Fixtures must be mono PCM16 WAV at 16000 Hz.");
  return Array.from({ length: data.length / 2 }, (_, i) => data.readInt16LE(i * 2) / 32768);
}
for (const item of cases) item.samples = readPCM(await readFile(`${directory}/${item.lang}.wav`));
const context = await (safari ? webkit : chromium).launchPersistentContext(
  process.env.POCKET_TEST_PROFILE || `/tmp/pocket-voice-${safari ? "webkit" : "chrome"}`,
  { ...(safari ? {} : { channel: "chrome" }), headless: true, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
);
await context.addInitScript(() => {
  window.__captureContexts = [];
  window.__captureTracks = [];
  // Patch the prototype: WebKit may collect and recreate a DOM instance wrapper.
  Object.getPrototypeOf(navigator.mediaDevices).getUserMedia = async () => {
    const context = new AudioContext();
    await context.resume();
    const source = context.createBufferSource();
    const audio = context.createBuffer(1, window.__voiceSamples.length, 16000);
    audio.copyToChannel(new Float32Array(window.__voiceSamples), 0);
    source.buffer = audio;
    window.__voiceFixtureEnded = false;
    source.onended = () => { window.__voiceFixtureEnded = true; };
    const target = context.createMediaStreamDestination();
    source.connect(target);
    window.__playVoiceFixture = () => source.start(context.currentTime + 0.1);
    window.__captureContexts.push(context);
    const track = target.stream.getTracks()[0];
    window.__captureTracks.push(track);
    const stop = track.stop.bind(track);
    track.stop = () => { stop(); source.stop(); void context.close(); };
    return target.stream;
  };
});
const page = context.pages()[0];
page.on("pageerror", e => console.log("PAGE ERROR", e.message));
page.on("console", m => { if (m.type() === "error") console.log("BROWSER", m.text().slice(0, 300)); });
const report = [];
try {
  await page.goto(base);
  await page.evaluate(async () => {
    const r = await navigator.serviceWorker.ready;
    await r.update();
    const w = r.installing || r.waiting;
    if (w && w.state !== "activated") await new Promise(resolve => w.addEventListener("statechange", () => { if (w.state === "activated") resolve(); }));
  });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Phrasebook packed." })).toBeVisible({ timeout: 120000 });
  await page.getByRole("button", { name: "Offline kit", exact: true }).click();
  for (const name of ["Offline voice input", "English to Spanish", "Chinese to English", "Spanish to English"]) {
    const download = page.getByRole("button", { name: `Download ${name}`, exact: true });
    if (await download.count()) { console.log("Downloading", name); await download.click(); }
    await expect(page.getByRole("button", { name: `Remove ${name}`, exact: true })).toBeVisible({ timeout: 600000 });
  }
  await page.getByRole("button", { name: "Close dialog" }).click();
  if (await page.getByRole("button", { name: "Clear history", exact: true }).count()) {
    page.once("dialog", d => d.accept());
    await page.getByRole("button", { name: "Clear history", exact: true }).click();
  }
  await context.setOffline(true);
  await page.reload();
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  await expect(page.locator(".voice-caption")).toContainText("Offline voice ready", { timeout: 120000 });
  for (const item of cases) {
    await page.getByLabel("Source language").selectOption(item.lang);
    await page.getByLabel("Target language").selectOption(item.lang === "en" ? "es" : "en");
    await page.getByLabel("Text to translate").fill("");
    await page.evaluate(samples => { window.__voiceSamples = samples; }, item.samples);
    await page.getByRole("button", { name: /^Speak in / }).click();
    await expect(page.getByRole("button", { name: "Finish recording" })).toBeVisible();
    await expect(page.getByLabel("Text to translate")).toBeDisabled();
    await page.evaluate(() => window.__playVoiceFixture());
    await page.waitForFunction(() => window.__voiceFixtureEnded, { timeout: 30000 });
    const start = Date.now();
    await page.getByRole("button", { name: "Finish recording" }).click();
    await expect(page.getByLabel("Text to translate")).not.toHaveValue("", { timeout: 120000 });
    const text = await page.getByLabel("Text to translate").inputValue();
    const result = { lang: item.lang, spoken: item.spoken, transcript: text, secondsAfterRecording: (Date.now() - start) / 1000, offline: true };
    console.log(JSON.stringify(result)); report.push(result);
    expect(text).toMatch(item.meaning);
    expect(await page.evaluate(() => window.__captureContexts.every(c => c.state === "closed"))).toBe(true);
    {
      // A new sentence must really pass from speech into the translation model.
      // No cached phrase or earlier speech test can satisfy this assertion.
      const model = page.locator(".translator-panel .small-badge");
      await page.getByRole("region", { name: "Translator", exact: true }).getByRole("button", { name: "Translate", exact: true }).click();
      await expect(page.locator(".translated-text")).toContainText(item.lang === "en" ? /agua/i : item.lang === "zh" ? /airport/i : /water/i, { timeout: 120000 });
      result.translation = await page.locator(".translated-text").innerText();
      await expect(model).toHaveText(/^On-device translation$/);
    }
  }
  await page.screenshot({ path: `/tmp/pocket-voice-${safari ? "webkit" : "chrome"}.png`, fullPage: true });
  await writeFile(`docs/voice-verification${safari ? "-webkit" : ""}.json`, JSON.stringify({ date: new Date().toISOString(), url: base, browser: safari ? "WebKit" : "Chrome", audio: "Synthetic macOS speech fed through a real AudioWorklet microphone pipeline; no inference mocking", network: "Disabled before fresh reload, capture, and inference", cases: report }, null, 2));
  console.log("PASS: all three voice languages and their translated results work after a fresh offline reload.");
} finally { await context.close(); }

// Real Whisper inference from reproducible synthetic speech, via the capture UI.
// Only microphone hardware is substituted; worklet, resampling, cache, worker,
// models, translation, and installed-voice speech synthesis are real. Physical
// microphone/speaker hardware and iPhone Safari still need separate validation.
import { chromium, webkit, expect } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
const base = process.argv[2] || "http://127.0.0.1:4177";
const safari = process.env.POCKET_BROWSER === "webkit";
const directory = process.env.POCKET_AUDIO_FIXTURES || "/tmp/pocket-voice-fixtures";
const recordings = [
  { lang: "en", spoken: "Could you bring me a bottle of water please?", meaning: /bottle.*water/i },
  { lang: "zh", spoken: "请问，去机场的巴士在哪里？", meaning: /[机機][场場].*巴士/ },
  { lang: "es", spoken: "Quiero una botella de agua por favor.", meaning: /botella.*agua/i },
];
const cases = recordings.flatMap(item => ["en", "zh", "es"].filter(to => to !== item.lang).map(to => ({ ...item, to })));
cases.push({ lang: "zh", to: "en", fixture: "zh-price", spoken: "这个东西多少钱？", meaning: /[东東]西多少[钱錢]/, expectedTranslation: /how much/i });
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
for (const item of cases) item.samples = readPCM(await readFile(`${directory}/${item.fixture || item.lang}.wav`));
const context = await (safari ? webkit : chromium).launchPersistentContext(
  process.env.POCKET_TEST_PROFILE || `/tmp/pocket-voice-${safari ? "webkit" : "chrome"}`,
  { ...(safari ? {} : { channel: "chrome" }), headless: true, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
);
await context.addInitScript(() => {
  // Same-origin speech frames have their own native constructors in WebKit.
  // Observe every real engine and retain its wrappers in the top document.
  let outputRoot;
  try { outputRoot = window.top; void outputRoot.location.href; } catch { return; }
  outputRoot.__spokenOutput ||= [];
  outputRoot.__retainedUtterances ||= [];
  const speechPrototype = Object.getPrototypeOf(speechSynthesis);
  const nativeSpeak = speechPrototype.speak;
  speechPrototype.speak = function (utterance) {
    outputRoot.__retainedUtterances.push(utterance);
    if (utterance.text) {
      const record = { text: utterance.text, language: utterance.lang, local: utterance.voice?.localService, voice: utterance.voice?.name, started: false, ended: false, startedAt: null, error: null };
      outputRoot.__spokenOutput.push(record);
      utterance.addEventListener("start", () => { record.started = true; record.startedAt = Date.now(); });
      utterance.addEventListener("end", () => { record.ended = true; });
      utterance.addEventListener("error", event => { record.error = event.error; });
    }
    return nativeSpeak.call(this, utterance);
  };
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
  for (const name of ["Fast Chinese & English speech", "Enhanced Spanish speech", "English to Spanish", "Chinese to English", "Spanish to English", "English to Chinese"]) {
    const download = page.getByRole("button", { name: `Download ${name}`, exact: true });
    if (await download.count()) { console.log("Downloading", name); await download.click(); }
    await expect.poll(async () => {
      const failure = page.locator('.error-text').filter({ hasText: /download|buffer|quota|storage|file/i });
      if (await failure.count()) throw new Error(await failure.first().innerText());
      return await page.getByRole("button", { name: `Remove ${name}`, exact: true }).isVisible();
    }, { timeout: 600000 }).toBe(true);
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
    await page.getByLabel("Target language").selectOption(item.to);
    await page.getByLabel("Text to translate").fill("");
    await page.evaluate(samples => { window.__voiceSamples = samples; }, item.samples);
    await page.getByRole("button", { name: /^Speak in / }).click();
    await expect(page.getByRole("button", { name: "Translate & play" })).toBeVisible();
    await expect(page.getByLabel("Text to translate")).toBeDisabled();
    await page.evaluate(() => window.__playVoiceFixture());
    await page.waitForFunction(() => window.__voiceFixtureEnded, { timeout: 30000 });
    const start = Date.now();
    await page.getByRole("button", { name: "Translate & play" }).click();
    await expect(page.getByLabel("Text to translate")).not.toHaveValue("", { timeout: 120000 });
    const text = await page.getByLabel("Text to translate").inputValue();
    const result = { lang: item.lang, target: item.to, spoken: item.spoken, transcript: text, secondsAfterRecording: (Date.now() - start) / 1000, offline: true };
    console.log(JSON.stringify(result)); report.push(result);
    expect(text).toMatch(item.meaning);
    expect(await page.evaluate(() => window.__captureContexts.every(c => c.state === "closed"))).toBe(true);
    {
      // A new sentence must really pass from speech into the translation model.
      // No cached phrase or earlier speech test can satisfy this assertion.
      const model = page.locator(".translator-panel .small-badge");
      await expect(page.locator(".translated-text")).toContainText(item.expectedTranslation || (item.to === "zh" ? /水/ : item.lang === "zh" ? /airport|aeropuerto/i : /water|agua/i), { timeout: 120000 });
      result.translation = await page.locator(".translated-text").innerText();
      await expect(model).toHaveText(/^On-device translation$/);
      await page.waitForFunction(() => window.__spokenOutput.at(-1)?.ended || window.__spokenOutput.at(-1)?.error, { timeout: 30000 });
      result.voiceOutput = await page.evaluate(() => window.__spokenOutput.at(-1));
      expect(result.voiceOutput).toMatchObject({ text: result.translation, local: true, started: true, ended: true, error: null });
      expect(result.voiceOutput.language).toMatch(new RegExp(`^${item.to}`));
      result.secondsUntilAudioComplete = (Date.now() - start) / 1000;
      result.secondsUntilAudioStarted = (result.voiceOutput.startedAt - start) / 1000;
      if (item.fixture) {
        const count = await page.evaluate(() => window.__spokenOutput.length);
        await page.getByRole("button", { name: "Play translation", exact: true }).click();
        await page.waitForFunction(count => window.__spokenOutput.length > count && window.__spokenOutput.at(-1)?.ended, count, { timeout: 30000 });
        result.manualReplay = await page.evaluate(() => window.__spokenOutput.at(-1));
        expect(result.manualReplay).toMatchObject({ text: result.translation, started: true, ended: true, error: null });
      }
      console.log("SPOKEN OUTPUT", JSON.stringify(result.voiceOutput));
    }
  }
  await page.screenshot({ path: `/tmp/pocket-voice-${safari ? "webkit" : "chrome"}.png`, fullPage: true });
  await writeFile(`docs/voice-verification${safari ? "-webkit" : ""}.json`, JSON.stringify({ date: new Date().toISOString(), url: base, browser: safari ? "WebKit" : "Chrome", audio: "Synthetic macOS speech fed through a real AudioWorklet microphone pipeline; no inference mocking. Native browser speech synthesis start/end events verified, speaker audibility not measured.", interaction: "Speak → Translate & play; no separate Translate or Play tap", network: "Disabled before fresh reload, capture, and inference", cases: report }, null, 2));
  console.log("PASS: all six directions plus the reported Chinese price sentence automatically translate and complete native local speech output offline; manual replay also completes.");
} finally { await context.close(); }

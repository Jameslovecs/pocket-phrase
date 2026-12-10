// Real SenseVoice/Whisper inference from reproducible synthetic speech, via the capture UI.
// Only microphone hardware is substituted; worklet, resampling, cache, worker,
// models, translation, and local waveform synthesis and media playback are real. Physical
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
  // Observe actual PCM media output. System speech is forbidden in this test.
  window.__spokenOutput = [];
  speechSynthesis.speak = () => { throw Error("System speech synthesis must not be used"); };
  const nativePlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    if (this.dataset.pocketOutput && this.dataset.text) {
      const element = this;
      const record = { text: this.dataset.text, language: this.dataset.language, engine: "local-wav", volume: this.volume, muted: this.muted, started: false, ended: false, startedAt: null, error: null, pcm: null };
      window.__spokenOutput.push(record);
      element.addEventListener("playing", () => { record.started = true; record.startedAt = Date.now(); }, { once: true });
      element.addEventListener("ended", () => { record.ended = true; record.endPosition = element.currentTime; }, { once: true });
      element.addEventListener("error", () => { record.error = element.error?.message || "media error"; }, { once: true });
      fetch(element.src).then(r => r.arrayBuffer()).then(buffer => {
        const view = new DataView(buffer), samples = (buffer.byteLength - 44) / 2, rate = view.getUint32(24, true);
        let peak = 0, energy = 0;
        for (let i = 0; i < samples; i++) { const v = view.getInt16(44 + i * 2, true) / 32768; peak = Math.max(peak, Math.abs(v)); energy += v * v; }
        record.pcm = { samples, sampleRate: rate, duration: samples / rate, peak, rms: Math.sqrt(energy / samples) };
      });
    }
    return nativePlay.call(this);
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
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.evaluate(async () => {
    const r = await navigator.serviceWorker.ready;
    await r.update();
    const w = r.installing || r.waiting;
    if (w && w.state !== "activated") await new Promise(resolve => w.addEventListener("statechange", () => { if (w.state === "activated") resolve(); }));
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByText(`Version ${JSON.parse(await readFile('package.json', 'utf8')).version}`, { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Offline kit", exact: true })).toHaveAttribute("data-offline-ready", "true", { timeout: 120000 });
  await page.getByRole("button", { name: "Offline kit", exact: true }).click();
  await page.getByText("Manage individual downloads", { exact: true }).click();
  for (const name of ["Streaming Mandarin speech", "Fast English speech", "Offline voice input", "English audio", "Spanish audio", "Chinese audio", "English to Spanish", "Chinese to English", "Spanish to English", "English to Chinese"]) {
    const download = page.getByRole("button", { name: `Download ${name}`, exact: true });
    if (await download.count()) { console.log("Downloading", name); await download.click(); }
    await expect.poll(async () => {
      const failure = page.locator('.error-text').filter({ hasText: /download|buffer|quota|storage|file/i });
      if (await failure.count()) throw new Error(await failure.first().innerText());
      return await page.getByRole("button", { name: `Remove ${name}`, exact: true }).isVisible();
    }, { timeout: 600000 }).toBe(true);
  }
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("pocket-phrase-v1")); data.history = []; data.cards = []; localStorage.setItem("pocket-phrase-v1", JSON.stringify(data));
    localStorage.setItem("pocket-input-model", "auto"); localStorage.setItem("pocket-phrase-voice-output-v1", JSON.stringify({ enabled: true, slow: false, voices: { en: "", es: "", zh: "" } }));
  });
  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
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
    const outputCount = await page.evaluate(() => window.__spokenOutput.length);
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
      await page.waitForFunction(count => window.__spokenOutput.length > count && (window.__spokenOutput.at(-1)?.ended || window.__spokenOutput.at(-1)?.error), outputCount, { timeout: 45000 });
      result.voiceOutput = await page.evaluate(() => window.__spokenOutput.at(-1));
      expect(result.voiceOutput).toMatchObject({ text: result.translation, engine: "local-wav", volume: 1, muted: false, started: true, ended: true, error: null });
      expect(result.voiceOutput.language).toMatch(new RegExp(`^${item.to}`));
      expect(result.voiceOutput.pcm.peak).toBeGreaterThan(0.01);
      expect(result.voiceOutput.pcm.rms).toBeGreaterThan(0.001);
      expect(result.voiceOutput.endPosition).toBeGreaterThan(0.1);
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
  await writeFile(`docs/voice-verification${safari ? "-webkit" : ""}.json`, JSON.stringify({ date: new Date().toISOString(), url: base, browser: safari ? "WebKit" : "Chrome", audio: "Synthetic macOS speech fed through a real AudioWorklet microphone pipeline; no inference mocking. Actual non-silent WAV samples, native media playback, advancing playback time, and completion verified. System speech synthesis disabled. Physical speaker audibility not measured.", interaction: "Speak → Translate & play; no separate Translate or Play tap", network: "Disabled before fresh reload, capture, and inference", cases: report }, null, 2));
  console.log("PASS: all six directions plus the reported Chinese price sentence automatically translate and complete real locally generated WAV playback offline; manual replay also completes.");
} catch (error) {
  console.log('FAILED STATE', JSON.stringify(await page.evaluate(() => ({ text: document.body.innerText, output: window.__spokenOutput, media: [...document.querySelectorAll('audio')].map(a => ({ ready: a.readyState, paused: a.paused, time: a.currentTime, ended: a.ended, text: a.dataset.text, error: a.error?.message })) }))));
  await page.screenshot({ path: '/tmp/pocket-voice-failure.png', fullPage: true });
  throw error;
} finally { await context.close(); }

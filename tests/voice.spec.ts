import { test, expect, type Page } from "@playwright/test";
import { voicePack, streamingChinesePack, outputPacks, packs, packFiles } from "../src/packs";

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
  await page.getByText("Manage individual downloads", { exact: true }).click();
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
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Phrasebook", exact: true }).click();
  await microphoneStopped(page);
});
test("silence is rejected before inference and all microphone tracks stop", async ({ page }) => {
  await fakeMicrophone(page); await ready(page);
  await page.getByRole("button", { name: "Speak in English", exact: true }).click();
  await expect(page.locator(".voice-time")).toContainText("1 /", { timeout: 10000 });
  await page.getByRole("button", { name: "Translate & play" }).click();
  await expect(page.locator(".voice-message")).toContainText("No clear speech");
  expect(await page.evaluate(() => [...document.querySelectorAll('audio[data-pocket-output]')].every(a => (a as HTMLAudioElement).paused))).toBe(true);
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

// These isolate UI state and permission failures. Real waveform generation and
// native playback are separately exercised by real-voice.mjs with network off.
async function outputDevice(page: Page, blocked = false, delay = 40) {
  await page.addInitScript(blocked => {
    const w = window as any; w.__spoken = []; w.__speechBlocked = blocked;
    speechSynthesis.speak = () => { throw Error("Must use generated audio"); };
    HTMLMediaElement.prototype.play = function () {
      if (!this.dataset.text) return Promise.resolve();
      if (w.__speechBlocked) return Promise.reject(new DOMException("Blocked", "NotAllowedError"));
      const audio = this;
      w.__spoken.push({ text: this.dataset.text, lang: this.dataset.language, volume: this.volume, micStopped: (w.__streams || []).every((s: MediaStream) => s.getTracks().every(t => t.readyState === "ended")) });
      setTimeout(() => { audio.dispatchEvent(new Event("playing")); }, 10);
      setTimeout(() => { Object.defineProperty(audio, "currentTime", { configurable: true, value: 1 }); audio.dispatchEvent(new Event("timeupdate")); audio.dispatchEvent(new Event("ended")); }, 60);
      return Promise.resolve();
    };
  }, blocked);
  await page.route('**/audio/tts-worker.js', route => route.fulfill({ contentType: 'text/javascript', body: `self.onmessage = ({data}) => { if (data.type === 'prepare') return; setTimeout(() => { const samples = Float32Array.from({length: 16000}, (_, i) => .1 * Math.sin(i)); self.postMessage({ id: data.id, type: 'audio', samples, sampleRate: 16000 }); }, ${delay}); };` }));
}
async function conversation(page: Page, delay = 40, audioInstalled = true) {
  await fakeMicrophone(page, false, true);
  await page.route(/\/assets\/voice\.worker-[^/]+\.js/, route => route.fulfill({ contentType: "text/javascript", body: `self.onmessage = ({ data }) => { if (data.type === "prepare") { self.postMessage({ id: data.id, type: "ready" }); return; } setTimeout(() => self.postMessage({ id: data.id, type: "result", text: "Where is the restroom?" }), ${delay}); };` }));
  await ready(page);
  if (audioInstalled) {
    await page.evaluate(async packs => {
      const cache = await caches.open('pocket-phrase-models-v1');
      for (const pack of packs) for (const file of pack.files) await cache.put(`${location.origin}/models/${pack.id}/${pack.revision}/${file.name}`, new Response('Test marker'));
      document.dispatchEvent(new Event('visibilitychange'));
    }, outputPacks);
  }
}
async function recordTurn(page: Page, label = "Translate & play") {
  await page.getByRole("button", { name: "Speak in English", exact: true }).click();
  await expect(page.locator(".voice-time")).toContainText("1 /", { timeout: 10000 });
  await page.getByRole("button", { name: label, exact: true }).click();
}
async function settings(page: Page) { await page.getByRole('button', { name: 'Translation settings' }).click(); }
async function streamingConversation(page: Page, delay = 40) {
  await outputDevice(page); await fakeMicrophone(page, false, true);
  await page.route('**/audio/fast-worker.js', route => route.fulfill({ contentType: 'text/javascript', body: `self.onmessage = ({data}) => {
    if (data.type === 'audio') self.postMessage({ id: data.id, type: 'partial', text: '洗手间在哪里' });
    if (data.type === 'finish') setTimeout(() => self.postMessage({ id: data.id, type: 'result', text: '洗手间在哪里？' }), ${delay});
  };` }));
  await page.goto('/');
  await page.evaluate(async packs => {
    const cache = await caches.open('pocket-phrase-models-v1');
    for (const pack of packs) for (const file of pack.files) await cache.put(`/models/${pack.id}/${pack.revision}/${file.name}`, new Response('UI test marker'));
    document.dispatchEvent(new Event('visibilitychange'));
  }, [streamingChinesePack, ...outputPacks]);
  await page.getByLabel('Source language').selectOption('zh');
  await page.getByLabel('Target language').selectOption('en');
  await expect(page.locator('.voice-caption')).toContainText('Offline voice ready');
}
test('streaming Mandarin shows partial words before one finish tap translates and plays', async ({ page }) => {
  await streamingConversation(page);
  await page.getByRole('button', { name: 'Speak in Chinese', exact: true }).click();
  await expect(page.locator('.voice-message')).toHaveText('洗手间在哪里');
  await expect(page.locator('.voice-time')).toContainText('1 /');
  expect(await page.evaluate(() => (window as any).__tracks[0].readyState)).toBe('live');
  await page.evaluate(() => { Cache.prototype.keys = () => { throw Error('A conversation turn must not enumerate every downloaded model file'); }; });
  await page.getByRole('button', { name: 'Translate & play' }).click();
  await expect(page.getByLabel('Text to translate')).toHaveValue('洗手间在哪里？');
  await expect(page.locator('.translated-text')).toHaveText('Where is the restroom?');
  await expect.poll(() => page.evaluate(() => (window as any).__spoken)).toEqual([{ text: 'Where is the restroom?', lang: 'en', volume: 1, micStopped: true }]);
  await microphoneStopped(page);
});
test('cancelling a finishing stream preserves the draft and prevents late speech', async ({ page }) => {
  await streamingConversation(page, 2500);
  await page.getByLabel('Text to translate').fill('保留原来的文字');
  await page.getByRole('button', { name: 'Speak in Chinese', exact: true }).click();
  await expect(page.locator('.voice-time')).toContainText('1 /');
  await page.getByRole('button', { name: 'Translate & play' }).click();
  await expect(page.getByText('Recognizing speech', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel voice input' }).click();
  await page.waitForTimeout(3000);
  await expect(page.getByLabel('Text to translate')).toHaveValue('保留原来的文字');
  expect(await page.evaluate(() => (window as any).__spoken)).toEqual([]);
  await microphoneStopped(page);
});
test("one finish tap translates, plays local audio, retains text, and replays", async ({ page }) => {
  await outputDevice(page); await conversation(page);
  await page.getByLabel("Text to translate").fill("An older turn must not be appended.");
  await recordTurn(page);
  await expect(page.locator(".translated-text")).toHaveText("¿Dónde está el baño?");
  await expect(page.getByLabel("Text to translate")).toHaveValue("Where is the restroom?");
  await expect.poll(() => page.evaluate(() => (window as any).__spoken)).toEqual([{ text: "¿Dónde está el baño?", lang: "es", volume: 1, micStopped: true }]);
  await expect(page.getByRole("button", { name: "Play translation", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Play translation", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__spoken.length)).toBe(2);
  await microphoneStopped(page);
  await page.getByRole("button", { name: "Save translation", exact: true }).click();
  await expect(page.getByRole("button", { name: "Unsave translation", exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('button', { name: 'History', exact: true }).click();
  await expect(page.getByText('¿Dónde está el baño?', { exact: true })).toBeVisible();
});
test("voice output can be disabled and replay still works without losing text", async ({ page }) => {
  await outputDevice(page); await conversation(page);
  await settings(page); await page.getByRole("switch", { name: "Voice output" }).uncheck();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await recordTurn(page, "Translate recording");
  await expect(page.locator(".translated-text")).toHaveText("¿Dónde está el baño?");
  expect(await page.evaluate(() => (window as any).__spoken)).toEqual([]);
  await page.getByRole("button", { name: "Play translation", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__spoken.length)).toBe(1);
  await page.reload(); await settings(page);
  await expect(page.getByRole("switch", { name: "Voice output" })).not.toBeChecked();
});
test("slower playback persists in the simplified settings", async ({ page }) => {
  await outputDevice(page); await conversation(page); await settings(page);
  await page.getByLabel("Slower audio", { exact: true }).check();
  await page.getByRole('button', { name: 'Test Spanish audio', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__spoken.at(-1)?.lang)).toBe('es');
  await page.reload(); await settings(page);
  await expect(page.getByLabel("Slower audio", { exact: true })).toBeChecked();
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
test("missing audio download keeps translation and opens setup on replay", async ({ page }) => {
  await conversation(page, 40, false); await recordTurn(page);
  await expect(page.locator(".translated-text")).toHaveText("¿Dónde está el baño?");
  await expect(page.locator(".audio-status")).toContainText("Download this audio language");
  await page.getByRole('button', { name: 'Play translation', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Prepare both sides');
});
test("blocked autoplay offers an immediate replay with the retained translation", async ({ page }) => {
  await outputDevice(page, true); await conversation(page); await recordTurn(page);
  await expect(page.locator(".audio-status")).toContainText("Tap the speaker");
  await page.evaluate(() => { (window as any).__speechBlocked = false; });
  await page.getByRole("button", { name: "Play translation", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__spoken.length)).toBe(1);
});
test("leaving during audio generation prevents late playback", async ({ page }) => {
  await outputDevice(page, false, 2500); await conversation(page); await recordTurn(page);
  await expect(page.locator('.audio-status')).toContainText('Preparing audio');
  await settings(page);
  await page.waitForTimeout(3000);
  expect(await page.evaluate(() => (window as any).__spoken)).toEqual([]);
});
test("typing translates automatically once and primary controls fit the screen", async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Text to translate').fill('Where is the restroom?');
  await expect(page.locator('.translated-text')).toHaveText('¿Dónde está el baño?');
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-phrase-v1')!).history.length)).toBe(1);
  const box = await page.getByRole('button', { name: 'Speak in English', exact: true }).boundingBox();
  expect(box!.y + box!.height).toBeLessThan(page.viewportSize()!.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('typing stays editable during inference and cancels the obsolete translation', async ({ page }) => {
  await page.route(/\/assets\/translator\.worker-[^/]+\.js/, route => route.fulfill({ contentType: 'text/javascript', body: `self.onmessage = ({data}) => { if (data.type === 'prepare') return; setTimeout(() => self.postMessage({ id: data.id, type: 'result', text: 'Translated: ' + data.text }), 1800); };` }));
  await page.goto('/');
  await page.evaluate(async items => {
    const cache = await caches.open('pocket-phrase-models-v1');
    for (const item of items) for (const file of item.files) await cache.put('/models/' + item.id + '/' + item.revision + '/' + file.name, new Response('Test marker'));
    document.dispatchEvent(new Event('visibilitychange'));
  }, packs.map(p => ({ id: p.id, revision: p.revision, files: packFiles(p) })));
  const input = page.getByLabel('Text to translate');
  await input.fill('Meet at the old bridge.');
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
  await expect(input).toBeEnabled();
  await input.fill('Meet at the new bridge.');
  await expect(page.locator('.translated-text')).toHaveText('Translated: Meet at the new bridge.');
  const history = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-phrase-v1')!).history);
  expect(history).toHaveLength(1);
  expect(history[0].original).toBe('Meet at the new bridge.');
});

test('text entered during a slow startup scan translates when downloaded languages become ready', async ({ page }) => {
  const pack = packs.find(p => p.id === 'en-es')!;
  await page.addInitScript(async pack => {
    const original = Cache.prototype.keys;
    Cache.prototype.keys = async function(request, options) {
      await new Promise(resolve => setTimeout(resolve, 1500));
      return original.call(this, request, options);
    };
    const cache = await caches.open('pocket-phrase-models-v1');
    for (const file of pack.files) await cache.put(`/models/${pack.id}/${pack.revision}/${file.name}`, new Response('UI test marker'));
  }, { ...pack, files: packFiles(pack) });
  await page.route(/\/assets\/translator\.worker-[^/]+\.js/, route => route.fulfill({ contentType: 'text/javascript', body: `self.onmessage=({data})=>{if(data.type==='prepare')return;self.postMessage({id:data.id,type:'result',text:'Desayuno para la habitación 208.'});};` }));
  await page.goto('/');
  await page.getByLabel('Text to translate').fill('Please bring breakfast to room 208.');
  await expect(page.getByRole('button', { name: 'Translate', exact: true })).toBeDisabled();
  await expect(page.locator('.translated-text')).toHaveText('Desayuno para la habitación 208.');
  await expect(page.locator('.translator-panel [role="alert"]')).toHaveCount(0);
});

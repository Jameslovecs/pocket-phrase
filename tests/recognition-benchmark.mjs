// Opt-in real browser ASR comparison. All input samples are synthetic, so this
// is a regression sample set, not a population/accent accuracy measurement.
import { chromium, webkit, expect } from '@playwright/test';
import { readFile, readdir, writeFile } from 'node:fs/promises';
const base = process.argv[2] || 'http://127.0.0.1:4177';
const safari = process.env.POCKET_BROWSER === 'webkit';
const cases = JSON.parse(await readFile('tests/asr-fixtures.json', 'utf8'));
const workerFile = (await readdir('dist/assets')).find(f => /^voice\.worker-.*\.js$/.test(f));
const packs = [
  { id: 'voice', name: 'Offline voice input', revision: '64da57285918e20ea79ea5c88eed7197933abaa8', langs: ['en', 'zh', 'es'] },
  { id: 'voice-zh-en', name: 'Fast Chinese & English speech', revision: '2365baeacb507f821a0c8120fcee3d484dba7a07', langs: ['en', 'zh'] },
  { id: 'voice-accurate', name: 'Enhanced Spanish speech', revision: '36050c46d777d46dc4b5f43f6d90574fc38f8732', langs: ['es'] },
];
const context = await (safari ? webkit : chromium).launchPersistentContext(`/tmp/pocket-voice-${safari ? 'webkit' : 'chrome'}`, { ...(safari ? {} : { channel: 'chrome' }), headless: true });
const page = context.pages()[0];
page.on('pageerror', e => console.log('PAGE ERROR', e.message));
const report = [];
try {
  await page.goto(base);
  await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; await r.update(); const w = r.installing || r.waiting; if (w && w.state !== 'activated') await new Promise(resolve => w.addEventListener('statechange', () => { if (w.state === 'activated') resolve(); })); });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Phrasebook packed.' })).toBeVisible({ timeout: 120000 });
  await page.getByRole('button', { name: 'Offline kit', exact: true }).click();
  for (const pack of packs) {
    const download = page.getByRole('button', { name: `Download ${pack.name}`, exact: true });
    if (await download.count()) { console.log('Downloading', pack.name); await download.click(); }
    await expect(page.getByRole('button', { name: `Remove ${pack.name}`, exact: true })).toBeVisible({ timeout: 600000 });
  }
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await context.setOffline(true); await page.reload();
  for (const pack of packs) {
    console.log('Benchmarking', pack.name);
    const loadMs = await page.evaluate(async ({ pack, workerFile }) => {
      window.__asrWorker?.terminate();
      const worker = window.__asrWorker = pack.id === 'voice-zh-en' ? new Worker('/audio/sense-worker.js') : new Worker(`/assets/${workerFile}`, { type: 'module' });
      window.__asrOptions = { packId: pack.id, modelKey: `${location.origin}/models/${pack.id}/${pack.revision}/model.int8.onnx`, tokensKey: `${location.origin}/models/${pack.id}/${pack.revision}/tokens.txt` };
      const start = performance.now();
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Model preparation timed out')), 180000);
        worker.onerror = e => { clearTimeout(timer); reject(new Error(e.message)); };
        worker.onmessage = ({ data }) => { if (data.type === 'ready' || data.type === 'error') { clearTimeout(timer); data.type === 'error' ? reject(new Error(data.message)) : resolve(); } };
        worker.postMessage({ type: 'prepare', id: 0, ...window.__asrOptions });
      });
      return performance.now() - start;
    }, { pack, workerFile });
    for (const item of cases.filter(item => pack.langs.includes(item.lang))) {
      const wav = await readFile(`/tmp/pocket-asr-fixtures/${item.id}.wav`);
      let samples;
      for (let o = 12; o < wav.length;) { const size = wav.readUInt32LE(o + 4); if (wav.toString('ascii', o, o + 4) === 'data') samples = Array.from({ length: size / 2 }, (_, i) => wav.readInt16LE(o + 8 + i * 2) / 32768); o += 8 + size + size % 2; }
      const result = await page.evaluate(async ({ samples, lang }) => {
        const start = performance.now();
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('Recognition timed out')), 120000);
          const worker = window.__asrWorker;
          worker.onmessage = ({ data }) => { if (data.type === 'result' || data.type === 'error') { clearTimeout(timer); data.type === 'error' ? reject(new Error(data.message)) : resolve({ text: data.text, ms: performance.now() - start }); } };
          const audio = new Float32Array(samples); worker.postMessage({ type: 'transcribe', id: 1, audio, lang, ...window.__asrOptions }, [audio.buffer]);
        });
      }, { samples, lang: item.lang });
      const row = { model: pack.id, id: item.id, lang: item.lang, expected: item.text, ...result, loadMs, offline: true };
      report.push(row); console.log(JSON.stringify(row));
    }
    await page.evaluate(() => { window.__asrWorker.terminate(); window.__asrWorker = null; });
  }
  await writeFile(`docs/recognition-benchmark${safari ? '-webkit' : ''}.json`, JSON.stringify({ date: new Date().toISOString(), url: base, browser: safari ? 'WebKit on macOS' : 'Chrome on macOS', conditions: 'Network disabled before fresh reload. Native WASM inference. Synthetic speech, not human microphones or an accent benchmark. Loading reported separately from warm recognition.', cases: report }, null, 2));
} finally { await context.close(); }

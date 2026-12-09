import { test, expect } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { readFileSync } from 'node:fs';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));

test('a legacy offline tab reaches the new speaker UI without losing downloads or history', async ({ page, context }) => {
  test.setTimeout(120000);
  let upgraded = false;
  const legacy = `<!doctype html><h1>Legacy Pocket Phrase</h1><p>Words added below. Review them, then tap Translate.</p><script>navigator.serviceWorker.register('/sw.js')</script>`;
  const oldWorker = `self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open('pocket-app-legacy');await c.put('/index.html',new Response(${JSON.stringify(legacy)},{headers:{'content-type':'text/html'}}));await self.skipWaiting()})()));self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>{if(e.request.mode==='navigate')e.respondWith(caches.open('pocket-app-legacy').then(c=>c.match('/index.html')))});`;
  const server: Server = createServer(async (request, response) => {
    const path = new URL(request.url!, 'http://localhost').pathname;
    response.setHeader('Cache-Control', 'no-store');
    if (!upgraded) { response.setHeader('Content-Type', path === '/sw.js' ? 'application/javascript' : 'text/html'); response.end(path === '/sw.js' ? oldWorker : legacy); return; }
    const file = resolve('dist', path === '/' ? 'index.html' : path.slice(1));
    if (!file.startsWith(resolve('dist') + '/')) { response.writeHead(404).end(); return; }
    try {
      const type = ({ '.js': 'application/javascript', '.html': 'text/html', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json' } as Record<string, string>)[extname(file)] || 'application/octet-stream';
      response.setHeader('Content-Type', type); response.end(await readFile(file));
    } catch { response.writeHead(404).end(); }
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try {
    await page.goto(origin);
    console.log('Legacy page opened', origin);
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.reload();
    console.log('Legacy worker active');
    await expect(page.getByRole('heading', { name: 'Legacy Pocket Phrase' })).toBeVisible();
    await page.evaluate(async () => {
      localStorage.setItem('pocket-phrase-v1', JSON.stringify({ version: 1, from: 'zh', to: 'en', bookmarks: [], cards: [], history: [{ id: 'kept', original: '你好', translated: 'Hello', from: 'zh', to: 'en', method: 'phrase', createdAt: Date.now() }], trip: { name: '', destination: 'Barcelona', ship: '', cabin: '', returnTime: '', contact: '' } }));
      const cache = await caches.open('pocket-phrase-models-v1');
      await cache.put('/models/retention-check', new Response('Existing download stays'));
    });
    upgraded = true;
    await page.goto(`${origin}/?update=${version}`);
    console.log('Recovery link opened');
    await expect(page.getByText(`Version ${version}`, { exact: true })).toBeVisible({ timeout: 90000 });
    await expect(page.getByLabel('Source language')).toHaveValue('zh');
    await page.getByRole('button', { name: 'Open menu' }).click();
    await page.getByRole('button', { name: 'History', exact: true }).click();
    await expect(page.getByText('Hello', { exact: true })).toBeVisible();
    expect(await page.evaluate(async () => (await (await caches.open('pocket-phrase-models-v1')).match('/models/retention-check'))?.text())).toBe('Existing download stays');
    await expect(page.getByRole('button', { name: 'Offline kit', exact: true })).toHaveAttribute('data-offline-ready', 'true');
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByText(`Version ${version}`, { exact: true })).toBeVisible();
    await expect(page.getByLabel('Source language')).toHaveValue('zh');
  } finally { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); }
});

test('an update prompt preserves a typed draft and never reloads it automatically', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Text to translate').fill('Please keep this draft.');
  await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'APP_UPDATED', appVersion: '99.0.0' } })));
  await expect(page.getByRole('button', { name: 'Update app', exact: true })).toBeVisible();
  await expect(page.getByLabel('Text to translate')).toHaveValue('Please keep this draft.');
  await page.getByRole('button', { name: 'Update app', exact: true }).click();
  await expect(page.getByLabel('Text to translate')).toHaveValue('Please keep this draft.');
});

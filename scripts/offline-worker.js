// Replaced with the exact build's values by build-offline.mjs.
const CACHE = 'pocket-app-__BUILD__';
const VERSION = '__BUILD__';
const RELEASE = '__RELEASE__';
const ASSETS = __ASSETS__;

async function cleanResponse(response) {
  const headers = new Headers(response.headers);
  headers.delete('content-encoding');
  headers.delete('content-length');
  return new Response(await response.arrayBuffer(), { status: 200, headers });
}
async function storeAsset(cache, url) {
  const response = await fetch(new Request(url, { cache: 'reload' }));
  if (!response.ok) throw new Error('Offline asset failed: ' + url);
  await cache.put(url, await cleanResponse(response));
}
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  for (const url of ASSETS) await storeAsset(cache, url);
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  // Retain one previous shell for an open tab's lazy worker imports. Never
  // touch downloaded models, saved conversations, or local preferences.
  const old = (await caches.keys()).filter(name => name.startsWith('pocket-app-') && name !== CACHE);
  for (const name of old.slice(0, -1)) await caches.delete(name);
  await self.clients.claim();
  for (const client of await self.clients.matchAll({ type: 'window' })) {
    client.postMessage({ type: 'APP_UPDATED', appVersion: RELEASE });
    const url = new URL(client.url);
    // Recovery links also work in releases that did not listen for updates.
    // Only a deliberately opened update link navigates an existing document.
    if (url.searchParams.has('update')) {
      url.searchParams.delete('update');
      url.searchParams.set('updated', RELEASE);
      // Navigation waits for activation. Awaiting it inside activate would
      // deadlock the very recovery this link is meant to perform.
      void client.navigate(url.href).catch(() => {});
    }
  }
})()));
self.addEventListener('message', event => {
  if (event.data !== 'CHECK_READY' && event.data !== 'REPAIR') return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    if (event.data === 'REPAIR') {
      try { for (const url of ASSETS) if (!await cache.match(url, { ignoreVary: true })) await storeAsset(cache, url); } catch { /* Report incomplete below. */ }
    }
    const present = await Promise.all(ASSETS.map(url => cache.match(url, { ignoreVary: true })));
    event.ports[0]?.postMessage({ ready: present.every(Boolean), version: VERSION, appVersion: RELEASE });
  })());
});
async function navigate(request) {
  const cache = await caches.open(CACHE);
  const offline = await cache.match('/index.html');
  // An online navigation must be able to reach a newly published UI. The
  // complete offline shell changes atomically when its worker installs.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(new Request(request, { cache: 'no-store', signal: controller.signal }));
    if (response.ok) return await cleanResponse(response);
  } catch { /* Airplane mode or a slow captive portal: use the complete shell. */ }
  finally { clearTimeout(timer); }
  if (offline) return cleanResponse(offline);
  return new Response('Reconnect once to prepare Pocket Phrase for offline use.', { status: 503 });
}
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/models/')) {
    event.respondWith(Promise.resolve(new Response('Download this language pack first.', { status: 404 }))); return;
  }
  if (event.request.mode === 'navigate') { event.respondWith(navigate(event.request)); return; }
  event.respondWith((async () => {
    const current = await (await caches.open(CACHE)).match(event.request, { ignoreVary: true });
    if (current) return current;
    if (url.pathname.startsWith('/assets/')) {
      const old = await caches.match(event.request, { ignoreVary: true });
      if (old) return old;
    }
    return fetch(event.request);
  })());
});

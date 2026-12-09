import {
  readdir,
  readFile,
  writeFile,
  copyFile,
  mkdir,
  unlink,
} from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
await mkdir("dist/runtime", { recursive: true });
for (const name of [
  "ort-wasm-simd-threaded.jsep.mjs",
  "ort-wasm-simd-threaded.jsep.wasm",
])
  await copyFile(
    `node_modules/onnxruntime-web/dist/${name}`,
    `dist/runtime/${name}`,
  );
async function files(dir) {
  const found = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) found.push(...(await files(p)));
    else if (e.name !== "sw.js") found.push(p.replace(/^dist/, ""));
  }
  return found;
}
// The worker uses /runtime explicitly; drop Vite's unused duplicate WASM asset.
for (const file of await readdir("dist/assets"))
  if (file.endsWith(".wasm")) await unlink("dist/assets/" + file);
const assets = await files("dist");
const hash = createHash("sha256");
for (const name of assets) hash.update(await readFile("dist" + name));
hash.update(await readFile("scripts/build-offline.mjs"));
const version = hash.digest("hex").slice(0, 12);
const sw = `const CACHE='pocket-app-${version}';const ASSETS=${JSON.stringify(assets)};
async function storeAsset(cache,url){const response=await fetch(new Request(url,{cache:'reload'}));if(!response.ok)throw new Error('Offline asset failed: '+url);const headers=new Headers(response.headers);headers.delete('content-encoding');headers.delete('content-length');await cache.put(url,new Response(await response.arrayBuffer(),{status:200,headers}));}
self.addEventListener('install',event=>{event.waitUntil((async()=>{const cache=await caches.open(CACHE);for(const url of ASSETS)await storeAsset(cache,url);await self.skipWaiting();})());});
self.addEventListener('activate',event=>{event.waitUntil((async()=>{for(const name of await caches.keys())if(name.startsWith('pocket-app-')&&name!==CACHE)await caches.delete(name);await self.clients.claim();})());});
self.addEventListener('message',event=>{if(event.data==='CHECK_READY'||event.data==='REPAIR')event.waitUntil((async()=>{const cache=await caches.open(CACHE);if(event.data==='REPAIR'){try{for(const url of ASSETS)if(!await cache.match(url,{ignoreVary:true}))await storeAsset(cache,url);}catch{}}const present=await Promise.all(ASSETS.map(url=>cache.match(url,{ignoreVary:true})));event.ports[0]?.postMessage({ready:present.every(Boolean),version:'${version}'});})());});
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin)return;
if(url.pathname.startsWith('/models/')){event.respondWith(Promise.resolve(new Response('Download this language pack first.',{status:404})));return;}
if(event.request.mode==='navigate'){event.respondWith(caches.open(CACHE).then(c=>c.match('/index.html')).then(r=>{if(!r)return fetch(event.request);const headers=new Headers(r.headers);headers.delete('content-encoding');headers.delete('content-length');return new Response(r.body,{status:200,headers});}));return;}
event.respondWith(caches.open(CACHE).then(c=>c.match(event.request,{ignoreVary:true})).then(r=>r||fetch(event.request)));});`;
await writeFile("dist/sw.js", sw);
console.log(
  `Offline shell ${version}: ${assets.length} assets cached, including local inference runtime.`,
);

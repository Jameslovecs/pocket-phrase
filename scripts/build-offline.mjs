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
const template = await readFile("scripts/offline-worker.js", "utf8");
hash.update(template);
const version = hash.digest("hex").slice(0, 12);
const release = JSON.parse(await readFile("package.json", "utf8")).version;
const sw = template.replaceAll("__BUILD__", version).replaceAll("__RELEASE__", release).replace("__ASSETS__", JSON.stringify(assets));
await writeFile("dist/sw.js", sw);
console.log(
  `Offline shell ${version}: ${assets.length} assets cached, including local inference runtime.`,
);

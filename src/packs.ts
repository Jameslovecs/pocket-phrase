import { route } from "./domain";
import type { Lang } from "./phrases";
export const MODEL_CACHE = "pocket-phrase-models-v1";
export const packs = [
  {
    id: "en-es",
    name: "English to Spanish",
    revision: "4b002a4c7edd54a7ced58877258b87f7efd3f892",
    tokenizer: 6262682,
    config: 1468,
  },
  {
    id: "es-en",
    name: "Spanish to English",
    revision: "eadfd7c658a9d8929ac3b8e996b68a68e2c7d480",
    tokenizer: 6262682,
    config: 1433,
  },
  {
    id: "en-zh",
    name: "English to Chinese",
    revision: "046f55aec303cdee3e0318604406d4df20f1e8ea",
    tokenizer: 6380952,
    config: 1503,
  },
  {
    id: "zh-en",
    name: "Chinese to English",
    revision: "39d480d52a9ea3065a1f117adfe4dbc55de10e6f",
    tokenizer: 6381339,
    config: 1389,
  },
];
export type Pack = (typeof packs)[number];
export const voicePack = {
  id: "voice",
  name: "Offline voice input",
  revision: "64da57285918e20ea79ea5c88eed7197933abaa8",
  files: [
    { name: "config.json", size: 2248 },
    { name: "generation_config.json", size: 3776 },
    { name: "preprocessor_config.json", size: 339 },
    { name: "tokenizer_config.json", size: 282683 },
    { name: "tokenizer.json", size: 2480466 },
    { name: "onnx/encoder_model_quantized.onnx", size: 23200850 },
    { name: "onnx/decoder_model_merged_quantized.onnx", size: 53707539 },
  ],
};
export const allPacks = [...packs, voicePack];
export function packFiles(p: Pack | typeof voicePack) {
  if ("files" in p) return p.files;
  return [
    { name: "config.json", size: p.config },
    { name: "generation_config.json", size: 293 },
    { name: "tokenizer_config.json", size: 282 },
    { name: "tokenizer.json", size: p.tokenizer },
    { name: "onnx/encoder_model_quantized.onnx", size: 52899742 },
    { name: "onnx/decoder_model_merged_quantized.onnx", size: 60212804 },
  ];
}
export function fileKey(p: Pack | typeof voicePack, name: string) {
  return `${location.origin}/models/${p.id}/${p.revision}/${name}`;
}
export async function installedPacks() {
  const found: string[] = [];
  if (!("caches" in globalThis)) return found;
  const cache = await caches.open(MODEL_CACHE);
  for (const p of allPacks) {
    let complete = true;
    for (const f of packFiles(p)) {
      const response = await cache.match(fileKey(p, f.name));
      if (
        !response ||
        Number(response.headers.get("x-pocket-bytes")) !== f.size
      ) {
        complete = false;
        break;
      }
    }
    if (complete) found.push(p.id);
  }
  return found;
}
export interface DownloadProgress {
  id: string;
  loaded: number;
  total: number;
  file: string;
}
export async function downloadPack(
  id: string,
  onProgress: (p: DownloadProgress) => void,
  signal: AbortSignal,
) {
  const pack = allPacks.find((p) => p.id === id);
  if (!pack) throw new Error("Unknown language pack.");
  if (!("caches" in globalThis))
    throw new Error(
      "This browser cannot store offline language packs. Please use a regular Safari, Chrome, Edge, or Firefox tab.",
    );
  const cache = await caches.open(MODEL_CACHE);
  const files = packFiles(pack);
  const total = files.reduce((n, f) => n + f.size, 0);
  let completed = 0;
  for (const f of files) {
    signal.throwIfAborted();
    const key = fileKey(pack, f.name);
    const existing = await cache.match(key);
    if (existing && Number(existing.headers.get("x-pocket-bytes")) === f.size) {
      completed += f.size;
      onProgress({ id, loaded: completed, total, file: f.name });
      continue;
    }
    const response = await fetch(
      `https://huggingface.co/Xenova/${id === voicePack.id ? "whisper-base" : `opus-mt-${id}`}/resolve/${pack.revision}/${f.name}`,
      { signal },
    );
    if (!response.ok || !response.body)
      throw new Error(
        `Download failed (${response.status}). Reconnect and retry; completed files are kept.`,
      );
    const reader = response.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      onProgress({ id, loaded: completed + loaded, total, file: f.name });
    }
    if (loaded !== f.size)
      throw new Error("The downloaded file was incomplete. Please retry.");
    const blob = new Blob(chunks, {
      type: f.name.endsWith(".json")
        ? "application/json"
        : "application/octet-stream",
    });
    await cache.put(
      key,
      new Response(blob, {
        headers: {
          "content-type": blob.type,
          "x-pocket-bytes": String(loaded),
        },
      }),
    );
    completed += loaded;
    onProgress({ id, loaded: completed, total, file: f.name });
  }
  return installedPacks();
}
export async function removePack(id: string) {
  const p = allPacks.find((p) => p.id === id);
  if (!p) return;
  const c = await caches.open(MODEL_CACHE);
  for (const f of packFiles(p)) await c.delete(fileKey(p, f.name));
}
export function readyFor(from: Lang, to: Lang, installed: string[]) {
  return route(from, to).every((id) => installed.includes(id));
}

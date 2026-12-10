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
  repository: "Xenova/whisper-base",
  description: "Compact · Whisper Base · English, Chinese & Spanish",
  languages: ["en", "zh", "es"] as Lang[],
  engine: "whisper" as const,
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
export const senseVoicePack = {
  id: "voice-zh-en",
  name: "Fast Chinese & English speech",
  revision: "2365baeacb507f821a0c8120fcee3d484dba7a07",
  repository: "csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17",
  description: "Alternative Mandarin & English model · SenseVoice Small · 240 MB",
  languages: ["zh", "en"] as Lang[],
  engine: "sense" as const,
  files: [
    { name: "model.int8.onnx", size: 239233841 },
    { name: "tokens.txt", size: 315894 },
  ],
};
export const accurateVoicePack = {
  id: "voice-accurate",
  name: "Enhanced Spanish speech",
  revision: "36050c46d777d46dc4b5f43f6d90574fc38f8732",
  repository: "onnx-community/whisper-small",
  description: "Whisper Small · larger model · slower than the compact option",
  languages: ["es"] as Lang[],
  engine: "whisper" as const,
  files: [
    { name: "config.json", size: 2227 },
    { name: "generation_config.json", size: 3893 },
    { name: "preprocessor_config.json", size: 339 },
    { name: "tokenizer_config.json", size: 282683 },
    { name: "tokenizer.json", size: 2480466 },
    { name: "onnx/encoder_model_quantized.onnx", size: 92326160 },
    { name: "onnx/decoder_model_merged_quantized.onnx", size: 156750845 },
  ],
};
export const streamingChinesePack = {
  id: "voice-stream-zh", name: "Streaming Mandarin speech", engine: "stream" as const,
  description: "Fast conversation · recognizes while you speak · Zipformer",
  languages: ["zh"] as Lang[], repository: "csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30",
  revision: "a65c41b60ff6b0a4da38b0e64eabf038861c2318",
  files: [{ name: "encoder.int8.onnx", size: 161141793 }, { name: "decoder.onnx", size: 5165083 }, { name: "joiner.int8.onnx", size: 1033416 }, { name: "tokens.txt", size: 20628 }],
};
export const fastEnglishPack = {
  id: "voice-fast-en", name: "Fast English speech", engine: "moonshine" as const,
  description: "Fast short turns · Moonshine Tiny · 44 MB",
  languages: ["en"] as Lang[], repository: "csukuangfj2/sherpa-onnx-moonshine-tiny-en-quantized-2026-02-27",
  revision: "d1e6c30921780b8508d04b492dfb3ce8a51605d4",
  files: [{ name: "encoder_model.ort", size: 13281600 }, { name: "decoder_model_merged.ort", size: 30412256 }, { name: "tokens.txt", size: 549350 }],
};
export const voicePacks = [streamingChinesePack, fastEnglishPack, senseVoicePack, voicePack, accurateVoicePack];
export type VoicePack = (typeof voicePacks)[number];
export function chooseInputPack(lang: Lang, installed: string[], preferred = "auto"): VoicePack | undefined {
  const available = voicePacks.filter(p => installed.includes(p.id) && p.languages.includes(lang));
  return available.find(p => p.id === preferred) || available[0];
}
export const outputPacks = [
  { id: "output-en", name: "English audio", lang: "en" as Lang, revision: "76da6ca287517a49f58b943c4c4fdb0c1e94d61f", repository: "csukuangfj/vits-piper-en_US-amy-low", model: "en_US-amy-low.onnx", files: [{ name: "en_US-amy-low.onnx", size: 63104657 }, { name: "tokens.txt", size: 763 }] },
  { id: "output-es", name: "Spanish audio", lang: "es" as Lang, revision: "d5cddb304d484989611c1684db8878d4ef2fc506", repository: "csukuangfj/vits-piper-es_ES-davefx-medium", model: "es_ES-davefx-medium.onnx", files: [{ name: "es_ES-davefx-medium.onnx", size: 63201422 }, { name: "tokens.txt", size: 907 }] },
  { id: "output-zh", name: "Chinese audio", lang: "zh" as Lang, revision: "57345c004e13ed640e408c4c29ab56187b18f065", repository: "csukuangfj/icefall-tts-aishell3-vits-low-2024-04-06", model: "exp/vits-epoch-960.onnx", files: [{ name: "exp/vits-epoch-960.onnx", size: 30482262 }, { name: "data/lexicon.txt", size: 2042943 }, { name: "data/tokens.txt", size: 1671 }] },
];
export type OutputPack = (typeof outputPacks)[number];
export const allPacks = [...packs, ...voicePacks, ...outputPacks];
export function conversationPacks(from: Lang, to: Lang) {
  return [...new Set([...route(from, to), ...route(to, from), ...[from, to].map(lang => lang === "es" ? voicePack.id : lang === "zh" ? streamingChinesePack.id : fastEnglishPack.id), ...[from, to].map(lang => `output-${lang}`)])];
}
export function packFiles(p: Pack | VoicePack | OutputPack) {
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
export function fileKey(p: Pack | VoicePack | OutputPack, name: string) {
  return `${location.origin}/models/${p.id}/${p.revision}/${name}`;
}
export async function installedPacks() {
  const found: string[] = [];
  if (!("caches" in globalThis)) return found;
  const cache = await caches.open(MODEL_CACHE);
  // Model entries are written only after the download's exact size was
  // verified. Enumerating keys avoids reading hundreds of MB just to inspect
  // response headers before each recording. Missing/evicted files still make
  // a pack unavailable, including a partially completed download.
  const present = new Set((await cache.keys()).map(request => request.url));
  for (const p of allPacks) {
    if (packFiles(p).every(f => present.has(fileKey(p, f.name)))) found.push(p.id);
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
      `https://huggingface.co/${"repository" in pack ? pack.repository : `Xenova/opus-mt-${id}`}/resolve/${pack.revision}/${f.name}`,
      { signal },
    );
    if (!response.ok || !response.body)
      throw new Error(
        `Download failed (${response.status}). Reconnect and retry; completed files are kept.`,
      );
    const reader = response.body.getReader();
    // One bounded buffer avoids WebKit serializing thousands of Blob parts
    // when saving larger speech models to Cache Storage.
    const bytes = new Uint8Array(f.size);
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (loaded + value.byteLength > f.size) {
        await reader.cancel();
        throw new Error("The downloaded file did not match the expected size. Please retry.");
      }
      bytes.set(value, loaded);
      loaded += value.byteLength;
      onProgress({ id, loaded: completed + loaded, total, file: f.name });
    }
    if (loaded !== f.size)
      throw new Error("The downloaded file was incomplete. Please retry.");
    const type = f.name.endsWith(".json") ? "application/json" : "application/octet-stream";
    await cache.put(
      key,
      new Response(bytes, {
        headers: {
          "content-type": type,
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

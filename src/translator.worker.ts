import {
  env,
  pipeline,
  type TranslationPipeline,
} from "@huggingface/transformers";
import { packs, MODEL_CACHE, fileKey } from "./packs";
import { route } from "./domain";
import type { Lang } from "./phrases";
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = "/models/";
env.useBrowserCache = false;
env.useFSCache = false;
env.useCustomCache = true;
env.customCache = {
  async match(request: string) {
    const cache = await caches.open(MODEL_CACHE);
    const url = new URL(request, location.origin);
    const parts = url.pathname.split("/").filter(Boolean);
    const id = parts[0] === "models" ? parts[1] : parts[0];
    const pack = packs.find((p) => p.id === id);
    if (!pack) return undefined;
    const file = parts.slice(parts[0] === "models" ? 2 : 1).join("/");
    return cache.match(fileKey(pack, file));
  },
  async put() {
    /* Packs are downloaded and verified explicitly, never during translation. */
  },
};
if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.numThreads = 1;
  env.backends.onnx.wasm.wasmPaths = "/runtime/";
  env.backends.onnx.wasm.proxy = false;
}
// Retain the two most recent directions, so a reply does not reload the same
// models every turn. The cap bounds memory; evicted sessions are disposed.
const loaded = new Map<string, TranslationPipeline>();
let queue = Promise.resolve();
async function open(id: string) {
  const cached = loaded.get(id);
  if (cached) { loaded.delete(id); loaded.set(id, cached); return cached; }
  if (loaded.size >= 2) {
    const oldest = loaded.keys().next().value!;
    await loaded.get(oldest)!.dispose(); loaded.delete(oldest);
  }
  const pipe = await pipeline("translation", id, { dtype: "q8", device: "wasm", local_files_only: true });
  loaded.set(id, pipe);
  return pipe;
}
self.onmessage = (event: MessageEvent<{ type?: string; id: number; text: string; from: Lang; to: Lang; beams?: number }>) => {
  const job = event.data;
  queue = queue.catch(() => {}).then(async () => {
    try {
      const path = route(job.from, job.to);
      if (job.type === "prepare") {
        if (path[0]) await open(path[0]);
        self.postMessage({ id: job.id, type: "ready" }); return;
      }
      let text = job.text;
      for (const id of path) {
        self.postMessage({ id: job.id, type: "progress", message: "Translating…" });
        const pipe = await open(id);
        const output = await pipe(text, {
          max_new_tokens: 192,
          num_beams: job.beams === 4 ? 4 : 1,
          no_repeat_ngram_size: 3,
          repetition_penalty: 1.1,
        } as Parameters<TranslationPipeline>[1]);
        const first = Array.isArray(output) ? output[0] : output;
        if (!first || !("translation_text" in first) || typeof first.translation_text !== "string" || !first.translation_text.trim()) throw Error("Try a shorter sentence.");
        text = first.translation_text;
      }
      self.postMessage({ id: job.id, type: "result", text });
    } catch (error) {
      self.postMessage({ id: job.id, type: "error", message: error instanceof Error ? error.message : String(error) });
    }
  });
};

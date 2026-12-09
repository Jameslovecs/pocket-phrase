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
let active: { id: string; pipe: TranslationPipeline } | null = null;
let busy = false;
self.onmessage = async (
  event: MessageEvent<{ id: number; text: string; from: Lang; to: Lang }>,
) => {
  const job = event.data;
  if (busy) return;
  busy = true;
  try {
    let text = job.text;
    for (const id of route(job.from, job.to)) {
      self.postMessage({
        id: job.id,
        type: "progress",
        message:
          active?.id === id
            ? "Translating on your device…"
            : `Opening ${packs.find((p) => p.id === id)?.name}…`,
      });
      if (active?.id !== id) {
        if (active) {
          await active.pipe.dispose();
          active = null;
        }
        const pipe = await pipeline("translation", id, {
          dtype: "q8",
          device: "wasm",
          local_files_only: true,
        });
        active = { id, pipe };
      }
      const output = await active.pipe(text, {
        max_new_tokens: 192,
        num_beams: 4,
        no_repeat_ngram_size: 3,
        repetition_penalty: 1.1,
      } as Parameters<TranslationPipeline>[1]);
      const first = Array.isArray(output) ? output[0] : output;
      if (
        !first ||
        !("translation_text" in first) ||
        typeof first.translation_text !== "string" ||
        !first.translation_text.trim()
      )
        throw new Error(
          "The model returned no translation. Try a shorter sentence.",
        );
      text = first.translation_text;
    }
    self.postMessage({ id: job.id, type: "result", text });
  } catch (error) {
    self.postMessage({
      id: job.id,
      type: "error",
      message: error instanceof Error ? error.message : String(error),
    });
  } finally {
    busy = false;
  }
};

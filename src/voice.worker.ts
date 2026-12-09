import { env, pipeline } from "@huggingface/transformers";
import { MODEL_CACHE, fileKey, voicePack } from "./packs";
import type { Lang } from "./phrases";

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = "/models/";
env.useBrowserCache = false;
env.useFSCache = false;
env.useCustomCache = true;
env.customCache = {
  async match(request: string) {
    const url = new URL(request, location.origin);
    const path = url.pathname.replace(/^\/models\/voice\//, "");
    return (await caches.open(MODEL_CACHE)).match(fileKey(voicePack, path));
  },
  async put() { /* Explicit, size-verified downloads only. */ },
};
if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.numThreads = 1;
  env.backends.onnx.wasm.wasmPaths = "/runtime/";
  env.backends.onnx.wasm.proxy = false;
}
const language = { en: "english", zh: "chinese", es: "spanish" };
self.onmessage = async (event: MessageEvent<{ audio: Float32Array; lang: Lang }>) => {
  try {
    self.postMessage({ type: "progress", message: "Opening offline voice input…" });
    const transcriber = await pipeline("automatic-speech-recognition", "voice", {
      dtype: "q8", device: "wasm", local_files_only: true,
    });
    self.postMessage({ type: "progress", message: "Turning your speech into words on this device…" });
    const output = await transcriber(event.data.audio, {
      language: language[event.data.lang],
      task: "transcribe",
      return_timestamps: false,
      max_new_tokens: 128,
      num_beams: 1,
      no_repeat_ngram_size: 3,
    });
    const result = Array.isArray(output) ? output[0] : output;
    self.postMessage({ type: "result", text: result.text.trim() });
  } catch (error) {
    self.postMessage({ type: "error", message: error instanceof Error ? error.message : String(error) });
  }
};

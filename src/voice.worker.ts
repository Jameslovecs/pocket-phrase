import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";
import { MODEL_CACHE, fileKey, voicePacks } from "./packs";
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
    const [, , id, ...file] = url.pathname.split("/");
    const pack = voicePacks.find(p => p.id === id);
    if (!pack) return;
    return (await caches.open(MODEL_CACHE)).match(fileKey(pack, file.join("/")));
  },
  async put() { /* Explicit, size-verified downloads only. */ },
};
if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.numThreads = 1;
  env.backends.onnx.wasm.wasmPaths = "/runtime/";
  env.backends.onnx.wasm.proxy = false;
}
const language = { en: "english", zh: "chinese", es: "spanish" };
let loading: Promise<AutomaticSpeechRecognitionPipeline> | undefined;
// Narrow the generic factory here; its union of every pipeline exceeds TS's
// contextual type expansion when assigned to a cached Promise.
const createTranscriber = pipeline as (task: "automatic-speech-recognition", model: string, options: { dtype: "q8"; device: "wasm"; local_files_only: true }) => Promise<AutomaticSpeechRecognitionPipeline>;
self.onmessage = async (event: MessageEvent<{ type: string; id: number; audio: Float32Array; lang: Lang; packId: string }>) => {
  const job = event.data;
  try {
    if (!loading) self.postMessage({ id: job.id, type: "progress", message: "Preparing speech recognition…" });
    loading ||= createTranscriber("automatic-speech-recognition", job.packId, {
      dtype: "q8", device: "wasm", local_files_only: true,
    });
    const transcriber = await loading;
    if (job.type === "prepare") { self.postMessage({ id: job.id, type: "ready" }); return; }
    self.postMessage({ id: job.id, type: "progress", message: "Recognizing your words on this device…" });
    const output = await transcriber(job.audio, {
      language: language[job.lang],
      task: "transcribe",
      return_timestamps: false,
      max_new_tokens: 128,
      num_beams: 1,
      no_repeat_ngram_size: 3,
    });
    const result = Array.isArray(output) ? output[0] : output;
    self.postMessage({ id: job.id, type: "result", text: result.text.trim() });
  } catch (error) {
    loading = undefined;
    self.postMessage({ id: job.id, type: "error", message: error instanceof Error ? error.message : String(error) });
  }
};

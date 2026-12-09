import type { Lang } from "./phrases";
import { voicePacks, voicePack, fileKey } from "./packs";
let worker: Worker | undefined;
let selected = "";
let sequence = 0;
let rejectActive: ((error: Error) => void) | undefined;
let idleTimer: ReturnType<typeof setTimeout> | undefined;

export function stopTranscription() {
  clearTimeout(idleTimer);
  const reject = rejectActive;
  rejectActive = undefined;
  worker?.terminate(); worker = undefined; selected = "";
  reject?.(new Error("Voice input cancelled."));
}
function keepWarm() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(stopTranscription, 60000);
}
function engine(packId: string) {
  clearTimeout(idleTimer);
  if (worker && selected === packId) return worker;
  stopTranscription();
  const pack = voicePacks.find(p => p.id === packId) || voicePack;
  selected = pack.id;
  worker = pack.engine === "sense"
    ? new Worker("/audio/sense-worker.js")
    : new Worker(new URL("./voice.worker.ts", import.meta.url), { type: "module" });
  worker.onerror = () => stopTranscription();
  return worker;
}
function modelOptions(packId: string) {
  const pack = voicePacks.find(p => p.id === packId) || voicePack;
  return { packId: pack.id, modelKey: fileKey(pack, "model.int8.onnx"), tokensKey: fileKey(pack, "tokens.txt") };
}
/** Prepare while the person is speaking; subsequent turns reuse the engine. */
export function warmTranscription(packId: string) {
  if (rejectActive) return;
  const current = engine(packId);
  current.postMessage({ type: "prepare", id: 0, ...modelOptions(packId) });
  keepWarm();
}
export function transcribe(audio: Float32Array<ArrayBuffer>, lang: Lang, progress: (message: string) => void, packId = voicePack.id): Promise<string> {
  if (rejectActive) stopTranscription();
  const current = engine(packId);
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      finish(false); stopTranscription();
      reject(new Error("Voice input took too long on this device. Try a shorter recording, close other tabs, or choose a smaller speech pack."));
    }, 120000);
    const finish = (retain: boolean) => { clearTimeout(timeout); rejectActive = undefined; if (retain) keepWarm(); };
    rejectActive = error => { finish(false); reject(error); };
    current.onerror = () => {
      if (worker !== current) return;
      finish(false); stopTranscription();
      reject(new Error("The voice engine could not start. Close other tabs and retry, or choose the compact speech pack."));
    };
    current.onmessage = ({ data }) => {
      if (worker !== current || data.id !== id) return;
      if (data.type === "progress") { progress(data.message); return; }
      if (data.type === "result" && data.text) { finish(true); resolve(data.text); }
      else {
        finish(false);
        stopTranscription();
        reject(new Error("No words could be recognized. Try a short sentence in a quieter place, or choose another speech pack."));
      }
    };
    current.postMessage({ type: "transcribe", id, audio, lang, ...modelOptions(packId) }, [audio.buffer]);
  });
}

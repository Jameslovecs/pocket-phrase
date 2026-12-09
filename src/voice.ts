import type { Lang } from "./phrases";
let worker: Worker | undefined;
let rejectActive: ((error: Error) => void) | undefined;

export function stopTranscription() {
  worker?.terminate();
  worker = undefined;
  rejectActive?.(new Error("Voice input cancelled."));
  rejectActive = undefined;
}

export function transcribe(audio: Float32Array<ArrayBuffer>, lang: Lang, progress: (message: string) => void): Promise<string> {
  stopTranscription();
  worker = new Worker(new URL("./voice.worker.ts", import.meta.url), { type: "module" });
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      finish();
      reject(new Error("Voice input took too long on this device. Try a shorter recording, close other tabs, or type your sentence."));
    }, 120000);
    const finish = () => {
      clearTimeout(timeout);
      rejectActive = undefined;
      worker?.terminate();
      worker = undefined;
    };
    rejectActive = (error) => { finish(); reject(error); };
    worker!.onerror = () => {
      finish();
      reject(new Error("The voice engine could not start. Close other tabs and retry, or type your sentence."));
    };
    worker!.onmessage = ({ data }) => {
      if (data.type === "progress") { progress(data.message); return; }
      finish();
      if (data.type === "result" && data.text) resolve(data.text);
      else reject(new Error("No words could be recognized. Try a short sentence in a quieter place, or type instead."));
    };
    worker!.postMessage({ audio, lang }, [audio.buffer]);
  });
}

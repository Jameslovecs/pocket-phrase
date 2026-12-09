import type { Lang } from "./phrases";
let worker: Worker | undefined;
let sequence = 0;
let rejectActive: ((e: Error) => void) | undefined;
export function stopTranslation() {
  worker?.terminate();
  worker = undefined;
  rejectActive?.(new Error("Translation stopped."));
  rejectActive = undefined;
}
export function translate(
  text: string,
  from: Lang,
  to: Lang,
  progress: (message: string) => void,
): Promise<string> {
  if (!worker)
    worker = new Worker(new URL("./translator.worker.ts", import.meta.url), {
      type: "module",
    });
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    rejectActive = reject;
    const timeout = setTimeout(() => {
      stopTranslation();
    }, 120000);
    const finish = () => {
      clearTimeout(timeout);
      rejectActive = undefined;
    };
    worker!.onerror = () => {
      finish();
      worker?.terminate();
      worker = undefined;
      reject(
        new Error(
          "The translation engine could not start on this device. Try reloading, closing other tabs, or using the offline phrasebook.",
        ),
      );
    };
    worker!.onmessage = (e) => {
      if (e.data.id !== id) return;
      if (e.data.type === "progress") progress(e.data.message);
      else if (e.data.type === "result") {
        finish();
        resolve(e.data.text);
      } else {
        finish();
        reject(
          new Error(
            "Translation could not finish. Try a shorter sentence or re-download this language pack.",
          ),
        );
      }
    };
    rejectActive = (error) => {
      finish();
      reject(error);
    };
    worker!.postMessage({ id, text, from, to });
  });
}

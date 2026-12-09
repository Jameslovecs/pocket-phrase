import type { Lang } from "./phrases";
let worker: Worker | undefined;
let sequence = 0;
let rejectActive: ((e: Error) => void) | undefined;
let idleTimer: ReturnType<typeof setTimeout> | undefined;
export function cancelTranslation() { if (rejectActive) stopTranslation(); }
export function stopTranslation() {
  clearTimeout(idleTimer);
  worker?.terminate();
  worker = undefined;
  const reject = rejectActive;
  rejectActive = undefined;
  reject?.(new Error("Translation stopped."));
}
function engine() {
  clearTimeout(idleTimer);
  if (!worker) worker = new Worker(new URL("./translator.worker.ts", import.meta.url), { type: "module" });
  return worker;
}
export function warmTranslation(from: Lang, to: Lang) {
  if (rejectActive) return;
  engine().postMessage({ type: "prepare", id: 0, from, to });
  idleTimer = setTimeout(stopTranslation, 120000);
}
export function translate(
  text: string,
  from: Lang,
  to: Lang,
  progress: (message: string) => void,
): Promise<string> {
  clearTimeout(idleTimer);
  if (rejectActive) stopTranslation();
  engine();
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    rejectActive = reject;
    const timeout = setTimeout(() => {
      stopTranslation();
    }, 120000);
    const finish = (retain = false) => {
      clearTimeout(timeout);
      rejectActive = undefined;
      if (retain) idleTimer = setTimeout(stopTranslation, 60000);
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
        finish(true);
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

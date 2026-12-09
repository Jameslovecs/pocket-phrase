import { version } from '../package.json';
export const APP_VERSION = version;
export const UPDATE_DRAFT = 'pocket-phrase-update-draft';
export function newerVersion(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d+\.\d+\.\d+$/.test(value)) return false;
  const incoming = value.split('.').map(Number), current = APP_VERSION.split('.').map(Number);
  for (let i = 0; i < 3; i++) { if (incoming[i] !== current[i]) return incoming[i] > current[i]; }
  return false;
}

export function savedDraft(): string {
  try {
    const draft = JSON.parse(sessionStorage.getItem(UPDATE_DRAFT) || 'null');
    return draft && typeof draft.text === 'string' && draft.text.length <= 300 && Date.now() - draft.at < 300000 ? draft.text : '';
  } catch { return ''; }
}
export function reloadWithDraft(text: string) {
  try { sessionStorage.setItem(UPDATE_DRAFT, JSON.stringify({ text, at: Date.now() })); } catch { /* Conversation history is already saved separately. */ }
  location.reload();
}
export function shellStatus(worker: ServiceWorker | null): Promise<{ ready: boolean; appVersion?: string }> {
  return new Promise((resolve, reject) => {
    if (!worker) { reject(new Error('The offline app is still being prepared.')); return; }
    const channel = new MessageChannel();
    const timer = setTimeout(() => { channel.port1.close(); reject(new Error('Checking the app update timed out.')); }, 15000);
    channel.port1.onmessage = event => { clearTimeout(timer); channel.port1.close(); resolve(event.data); };
    worker.postMessage('CHECK_READY', [channel.port2]);
  });
}

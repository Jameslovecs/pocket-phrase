import type { Lang } from './phrases';
import { fileKey, outputPacks } from './packs';
import { idlePlayback, type PlaybackState } from './speech';

/** Switch the iPhone audio route explicitly when moving between mic and media. */
export function audioSession(type: 'playback' | 'play-and-record' | 'auto') {
  try { const n = navigator as Navigator & { audioSession?: { type: string } }; if (n.audioSession) n.audioSession.type = type; } catch { /* Not supported by every browser. */ }
}
export function wavBytes(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2), view = new DataView(buffer);
  const word = (offset: number, text: string) => { for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i)); };
  word(0, 'RIFF'); view.setUint32(4, buffer.byteLength - 8, true); word(8, 'WAVE'); word(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  word(36, 'data'); view.setUint32(40, samples.length * 2, true);
  samples.forEach((value, i) => view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, value)) * 32767), true));
  return buffer;
}
let worker: Worker | undefined, workerLang = '', jobSequence = 0;
let rejectActive: ((error: Error) => void) | undefined;
let idle: ReturnType<typeof setTimeout> | undefined;
function stopEngine() { clearTimeout(idle); worker?.terminate(); worker = undefined; workerLang = ''; const reject = rejectActive; rejectActive = undefined; reject?.(new Error('Audio cancelled.')); }
function modelOptions(lang: Lang) {
  const p = outputPacks.find(p => p.lang === lang)!;
  return { lang, modelKey: fileKey(p, p.model), tokensKey: fileKey(p, lang === 'zh' ? 'data/tokens.txt' : 'tokens.txt'), lexiconKey: lang === 'zh' ? fileKey(p, 'data/lexicon.txt') : '' };
}
function engine(lang: Lang) {
  clearTimeout(idle);
  if (worker && workerLang === lang) return worker;
  stopEngine(); workerLang = lang; worker = new Worker('/audio/tts-worker.js');
  return worker;
}
function synthesize(text: string, lang: Lang, slow: boolean): Promise<Blob> {
  const current = engine(lang), id = ++jobSequence;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { stopEngine(); reject(new Error('Audio preparation took too long. Try a shorter sentence.')); }, 45000);
    const finish = () => { clearTimeout(timer); rejectActive = undefined; idle = setTimeout(stopEngine, 60000); };
    rejectActive = error => { clearTimeout(timer); rejectActive = undefined; reject(error); };
    current.onerror = () => { if (current !== worker) return; stopEngine(); };
    current.onmessage = ({ data }) => {
      if (current !== worker || data.id !== id) return;
      if (data.type === 'audio') { finish(); resolve(new Blob([wavBytes(data.samples, data.sampleRate)], { type: 'audio/wav' })); }
      else if (data.type === 'error') { finish(); stopEngine(); reject(new Error(data.message)); }
    };
    current.postMessage({ type: 'generate', id, text: lang === 'zh' ? chineseSpeechText(text) : text, slow, ...modelOptions(lang) });
  });
}
const names = { en: 'English', zh: 'Chinese', es: 'Spanish' };

/** The Chinese lexicon needs spoken characters for amounts, times and digits. */
export function chineseSpeechText(text: string): string {
  const digits = '零一二三四五六七八九';
  const integer = (value: string): string => {
    if (value.length > 5 || (value.length > 1 && value[0] === '0')) return [...value].map(d => digits[Number(d)]).join('');
    const n = Number(value); if (!n) return digits[0];
    if (n >= 10000) return integer(String(Math.floor(n / 10000))) + '万' + (n % 10000 ? (n % 10000 < 1000 ? '零' : '') + integer(String(n % 10000)) : '');
    let result = '', zero = false;
    for (let power = 3; power >= 0; power--) {
      const d = Math.floor(n / 10 ** power) % 10;
      if (d) { if (zero) result += '零'; result += digits[d] + ['', '十', '百', '千'][power]; zero = false; }
      else if (result) zero = true;
    }
    return result.replace(/^一十/, '十');
  };
  return text.replace(/\d{1,3}(?:,\d{3})+(?:\.\d+)?/g, value => value.replaceAll(',', ''))
    .replace(/([$€£])\s*(\d+(?:\.\d+)?)/g, (_, currency: string, n: string) => n + ({ '$': '美元', '€': '欧元', '£': '英镑' }[currency] || ''))
    .replace(/(\d+(?:\.\d+)?)%/g, '百分之$1')
    .replace(/(\d{1,2}):(\d{2})/g, '$1点$2分')
    .replace(/\d+(?:\.\d+)?/g, value => { const [whole, decimal] = value.split('.'); return integer(whole) + (decimal ? '点' + [...decimal].map(d => digits[Number(d)]).join('') : ''); });
}

/** Real WAV audio through one persistent media element, independent of system TTS. */
export class LocalAudioPlayer {
  private audio?: HTMLAudioElement;
  private generation = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private objectURL = '';
  private silentURL = '';
  private cache = new Map<string, Blob>();
  constructor(private update: (state: PlaybackState) => void) {}
  private element() {
    if (!this.audio) {
      this.audio = new Audio(); this.audio.preload = 'auto'; this.audio.setAttribute('playsinline', '');
      this.audio.dataset.pocketOutput = 'true'; this.audio.setAttribute('aria-hidden', 'true'); this.audio.hidden = true;
      document.body.appendChild(this.audio);
    }
    return this.audio;
  }
  prepare(lang: Lang) {
    if (rejectActive) return;
    try { engine(lang).postMessage({ type: 'prepare', id: 0, ...modelOptions(lang) }); idle = setTimeout(stopEngine, 60000); } catch { /* Surface missing downloads only when playing. */ }
  }
  /** Unlock this same media element within the finish/replay tap. */
  prime(_lang?: Lang, _preferred?: string) {
    this.stop(); audioSession('playback');
    const audio = this.element();
    this.silentURL ||= URL.createObjectURL(new Blob([wavBytes(new Float32Array(1600), 16000)], { type: 'audio/wav' }));
    delete audio.dataset.text; delete audio.dataset.language;
    audio.src = this.silentURL; audio.loop = true; audio.muted = false; audio.volume = 1;
    void audio.play().catch(() => {});
  }
  playFromTap(text: string, lang: Lang, id: string, preferred = '', slow = false) {
    this.prime(lang, preferred); return this.play(text, lang, id, preferred, slow);
  }
  async play(text: string, lang: Lang, id: string, _preferred = '', slow = false) {
    const generation = ++this.generation;
    clearTimeout(this.timer);
    const current = () => generation === this.generation;
    const audio = this.element();
    const fail = (message: string) => {
      if (!current()) return;
      this.stop(); this.update({ phase: 'error', id, message });
    };
    this.update({ phase: 'starting', id, message: 'Preparing audio…' });
    try {
      const key = `${lang}:${slow}:${text}`;
      const blob = this.cache.get(key) || await synthesize(text, lang, slow);
      if (!current()) return;
      this.cache.set(key, blob); if (this.cache.size > 6) this.cache.delete(this.cache.keys().next().value!);
      audioSession('playback');
      if (this.objectURL) URL.revokeObjectURL(this.objectURL);
      this.objectURL = URL.createObjectURL(blob);
      let started = false, advanced = false;
      audio.onplaying = () => { if (!current()) return; started = true; clearTimeout(this.timer); this.timer = setTimeout(() => fail('Playback stopped. Tap the speaker to retry.'), 90000); this.update({ phase: 'playing', id, message: `Playing ${names[lang]}…` }); };
      audio.ontimeupdate = () => { if (audio.currentTime > 0.03) advanced = true; };
      audio.onended = () => {
        if (!current()) return;
        clearTimeout(this.timer);
        if (!started || (!advanced && audio.currentTime < 0.03)) { fail('Audio did not play. Tap the speaker to retry.'); return; }
        this.update({ phase: 'idle', id, message: 'Played' });
      };
      audio.onerror = () => fail('Audio could not play. Tap the speaker to retry.');
      audio.loop = false; audio.muted = false; audio.volume = 1;
      audio.dataset.language = lang; audio.dataset.text = text; audio.src = this.objectURL;
      this.timer = setTimeout(() => fail('Tap the speaker to start audio.'), 8000);
      await audio.play();
    } catch (error) {
      if (!current()) return;
      fail(error instanceof DOMException && error.name === 'NotAllowedError' ? 'Tap the speaker to start audio.' : error instanceof Error ? error.message.replace(/^Error: /, '') : 'Audio could not start. Tap the speaker to retry.');
    }
  }
  stop() {
    this.generation++; clearTimeout(this.timer);
    if (rejectActive) stopEngine();
    if (this.audio) { this.audio.onplaying = this.audio.onended = this.audio.onerror = this.audio.ontimeupdate = null; this.audio.pause(); this.audio.loop = false; }
    this.update(idlePlayback);
  }
  release() { this.stop(); stopEngine(); this.audio?.remove(); this.audio = undefined; if (this.objectURL) URL.revokeObjectURL(this.objectURL); if (this.silentURL) URL.revokeObjectURL(this.silentURL); this.objectURL = this.silentURL = ''; this.cache.clear(); }
}

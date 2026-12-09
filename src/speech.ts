import type { Lang } from "./phrases";

export const OUTPUT_PREFERENCES_KEY = "pocket-phrase-voice-output-v1";
export interface OutputPreferences { enabled: boolean; slow: boolean; voices: Record<Lang, string> }
export function outputPreferences(value?: unknown): OutputPreferences {
  const defaults: OutputPreferences = { enabled: true, slow: false, voices: { en: "", zh: "", es: "" } };
  if (!value || typeof value !== "object") return defaults;
  const input = value as Partial<OutputPreferences>;
  defaults.enabled = typeof input.enabled === "boolean" ? input.enabled : true;
  defaults.slow = input.slow === true;
  for (const lang of ["en", "zh", "es"] as const) {
    const uri = input.voices?.[lang];
    if (typeof uri === "string" && uri.length < 1000) defaults.voices[lang] = uri;
  }
  return defaults;
}
export function loadOutputPreferences(): OutputPreferences {
  try { return outputPreferences(JSON.parse(localStorage.getItem(OUTPUT_PREFERENCES_KEY) || "null")); }
  catch { return outputPreferences(); }
}
export function localVoices(lang: Lang, voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  return voices.filter((voice) => voice.localService && voice.lang.toLowerCase().replaceAll("_", "-").split("-")[0] === lang);
}
export function chooseVoice(lang: Lang, voices: SpeechSynthesisVoice[], preferred = ""): SpeechSynthesisVoice | undefined {
  const local = localVoices(lang, voices);
  const locale = { en: "en-us", zh: "zh-cn", es: "es-es" }[lang];
  return local.find((voice) => preferred && voice.voiceURI === preferred)
    || local.find((voice) => voice.default)
    || local.find((voice) => voice.lang.toLowerCase() === locale)
    || local[0];
}
export const VOICES_CHANGED = "pocket-voices-changed";
interface SpeechChannel {
  synthesis: SpeechSynthesis;
  Utterance: typeof SpeechSynthesisUtterance;
  frame?: HTMLIFrameElement;
}
let channel: SpeechChannel | undefined;
let directChannel: SpeechChannel | undefined;
function speechChannel(fresh = false): SpeechChannel | undefined {
  if (!globalThis.speechSynthesis || typeof globalThis.SpeechSynthesisUtterance !== "function") return;
  const webkit = typeof navigator !== "undefined" && /AppleWebKit/.test(navigator.userAgent)
    && (!/Chrome|Chromium|Edg|OPR/.test(navigator.userAgent) || /iPhone|iPad|iPod/.test(navigator.userAgent));
  // Keep custom/polyfilled implementations in their original document.
  const native = Object.prototype.toString.call(globalThis.speechSynthesis) === "[object SpeechSynthesis]";
  if (!webkit || !native || typeof document === "undefined") {
    if (directChannel?.synthesis !== globalThis.speechSynthesis) {
      directChannel = { synthesis: globalThis.speechSynthesis, Utterance: globalThis.SpeechSynthesisUtterance };
      if (typeof window !== "undefined") directChannel.synthesis.addEventListener("voiceschanged", () => window.dispatchEvent(new Event(VOICES_CHANGED)));
    }
    return directChannel;
  }
  if (channel && !fresh && channel.frame?.isConnected) return channel;
  // WebKit shares a speech client between a page's documents. Another iframe
  // can replace its observer, leaving the main document without voice/events.
  // A fresh same-origin document owns playback for this turn. It loads no URL,
  // script, model or remote voice, and is created inside the final user tap.
  channel?.synthesis.cancel();
  channel?.frame?.remove();
  const frame = document.createElement("iframe");
  frame.hidden = true; frame.title = "Local voice playback"; frame.tabIndex = -1;
  frame.setAttribute("aria-hidden", "true");
  document.body.appendChild(frame);
  const scope = frame.contentWindow as (Window & typeof globalThis) | null;
  if (!scope?.speechSynthesis) { frame.remove(); return; }
  channel = { synthesis: scope.speechSynthesis, Utterance: scope.SpeechSynthesisUtterance, frame };
  channel.synthesis.addEventListener("voiceschanged", () => window.dispatchEvent(new Event(VOICES_CHANGED)));
  return channel;
}
export function getSpeechVoices(refresh = false): SpeechSynthesisVoice[] {
  try { return speechChannel(refresh)?.synthesis.getVoices() || []; } catch { return []; }
}
const languageName = { en: "English", zh: "Chinese", es: "Spanish" };
export interface PlaybackState { phase: "idle" | "starting" | "playing" | "error"; id: string; message: string }
export const idlePlayback: PlaybackState = { phase: "idle", id: "", message: "" };

/** One local utterance at a time; stale callbacks cannot affect a newer turn. */
export class LocalSpeechPlayer {
  private generation = 0;
  private channel: SpeechChannel | undefined;
  private utterance: SpeechSynthesisUtterance | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  constructor(private update: (state: PlaybackState) => void) {}

  stop() {
    this.generation++;
    clearTimeout(this.timer);
    const ownedUtterance = this.utterance;
    if (ownedUtterance) ownedUtterance.onstart = ownedUtterance.onend = ownedUtterance.onerror = null;
    this.utterance = null;
    if (ownedUtterance) this.channel?.synthesis.cancel();
    this.update(idlePlayback);
  }

  /** Replay already has the final text and a user gesture. Do not queue and
   * immediately cancel a silent primer: iOS may cancel the following speech. */
  playFromTap(text: string, lang: Lang, id: string, preferred = "", slow = false) {
    this.stop();
    try { this.channel = speechChannel(true); } catch { this.channel = undefined; }
    return this.play(text, lang, id, preferred, slow);
  }

  /** Called directly by the user's final tap, after microphone tracks stop.
   * Safari grants subsequent async speech for the session after a gesture speak.
   * Empty text + zero volume authorizes output without speaking filler words.
   */
  prime(lang: Lang, preferred = "") {
    this.stop();
    try {
      this.channel = speechChannel(true);
      if (typeof window !== "undefined") window.dispatchEvent(new Event(VOICES_CHANGED));
      const voice = chooseVoice(lang, this.channel?.synthesis.getVoices() || [], preferred);
      if (!voice || !this.channel) return;
      const primer = new this.channel.Utterance("");
      primer.voice = voice; primer.lang = voice.lang; primer.volume = 0;
      this.utterance = primer;
      primer.onend = () => { if (this.utterance === primer) { this.utterance = null; clearTimeout(this.timer); } };
      this.channel.synthesis.speak(primer);
      this.timer = setTimeout(() => { if (this.utterance === primer) this.stop(); }, 500);
    } catch { this.stop(); }
  }

  async play(text: string, lang: Lang, id: string, preferred = "", slow = false) {
    this.stop();
    const generation = this.generation;
    let engine: SpeechChannel | undefined;
    try { engine = this.channel || speechChannel(); } catch { /* Report unavailable output below. */ }
    this.channel = engine;
    const current = () => generation === this.generation;
    const fail = (message: string) => {
      if (!current()) return;
      this.stop();
      this.update({ phase: "error", id, message });
    };
    if (!engine) {
      fail("Voice output is unavailable in this browser. Open in Safari or Chrome, or use Show card."); return;
    }
    let voice = chooseVoice(lang, engine.synthesis.getVoices(), preferred);
    if (!voice) {
      // Some browsers expose voices asynchronously after the first request.
      await new Promise<void>((resolve) => {
        const ready = () => { clearTimeout(timer); engine.synthesis.removeEventListener("voiceschanged", ready); resolve(); };
        const timer = setTimeout(ready, 1200);
        engine.synthesis.addEventListener("voiceschanged", ready, { once: true });
      });
      if (!current()) return;
      voice = chooseVoice(lang, engine.synthesis.getVoices(), preferred);
    }
    if (!voice) {
      fail(`No offline ${languageName[lang]} voice is available. Add one in your device's speech settings, then refresh voices. Your translation is kept.`); return;
    }
    const utterance = new engine.Utterance(text);
    this.utterance = utterance; // Retain the JS wrapper until playback completes.
    utterance.voice = voice; utterance.lang = voice.lang;
    utterance.rate = slow ? 0.72 : 0.9; utterance.volume = 1;
    const finish = () => {
      if (!current()) return;
      clearTimeout(this.timer);
      this.utterance = null;
      this.update({ phase: "idle", id, message: "Played. Tap replay to hear it again." });
    };
    utterance.onstart = () => {
      if (!current()) return;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => fail("Playback did not finish. Tap replay to try again."), 120000);
      this.update({ phase: "playing", id, message: `Playing in ${languageName[lang]} on this device…` });
    };
    utterance.onend = finish;
    utterance.onerror = (event) => {
      if (!current()) return;
      if (event.error === "canceled" || event.error === "interrupted") {
        fail("Audio was interrupted before it finished. Tap Play translation to hear it again."); return;
      }
      fail(event.error === "not-allowed"
        ? "Your browser needs a tap to start audio. Tap Play translation below."
        : "Audio could not play. Check your device volume and local voice, then tap Play translation.");
    };
    this.update({ phase: "starting", id, message: `Starting ${languageName[lang]} audio…` });
    this.timer = setTimeout(() => fail("Audio did not start. Tap Play translation to retry, and check your volume."), 8000);
    try { engine.synthesis.speak(utterance); }
    catch { fail("Audio could not start. Tap Play translation to retry."); }
  }
}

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
export interface PlaybackState { phase: "idle" | "starting" | "playing" | "error"; id: string; message: string }
export const idlePlayback: PlaybackState = { phase: "idle", id: "", message: "" };

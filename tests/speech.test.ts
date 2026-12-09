import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chooseVoice, localVoices, LocalSpeechPlayer, outputPreferences } from "../src/speech";
const voice = (lang: string, uri: string, localService = true) => ({ lang, voiceURI: uri, name: uri, localService, default: false }) as SpeechSynthesisVoice;
const voices = [voice("en-US", "en"), voice("es-ES", "es"), voice("es-MX", "mx"), voice("zh-CN", "zh"), voice("es-ES", "cloud", false)];
describe("local speech output", () => {
  let synthesis: EventTarget & { getVoices: ReturnType<typeof vi.fn>; speak: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn> };
  beforeEach(() => {
    vi.useFakeTimers();
    synthesis = Object.assign(new EventTarget(), { getVoices: vi.fn(() => voices), speak: vi.fn(), cancel: vi.fn() });
    vi.stubGlobal("speechSynthesis", synthesis);
    vi.stubGlobal("SpeechSynthesisUtterance", class { text: string; constructor(text: string) { this.text = text; } });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  it("never chooses a remote or wrong-language voice, even when preferred", () => {
    expect(localVoices("es", voices).map(v => v.voiceURI)).toEqual(["es", "mx"]);
    expect(chooseVoice("es", voices, "cloud")?.voiceURI).toBe("es");
    expect(chooseVoice("es", voices, "mx")?.voiceURI).toBe("mx");
    expect(chooseVoice("zh", [voices[0], voices[4]])).toBeUndefined();
    expect(outputPreferences({ enabled: false, voices: { en: "en", es: 9 } })).toEqual({ enabled: false, slow: false, voices: { en: "en", es: "", zh: "" } });
  });
  it("uses the requested local voice and rate and tracks real playback events", async () => {
    const update = vi.fn(); const player = new LocalSpeechPlayer(update);
    await player.play("Hola", "es", "turn", "mx", true);
    const utterance = synthesis.speak.mock.calls.at(-1)![0];
    expect(utterance).toMatchObject({ text: "Hola", voice: voices[2], lang: "es-MX", rate: 0.72 });
    utterance.onstart(); expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ phase: "playing", id: "turn" }));
    utterance.onend(); expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ phase: "idle", id: "turn" }));
    expect(vi.getTimerCount()).toBe(0);
  });
  it("ignores an old turn's callbacks after cancellation or replacement", async () => {
    const update = vi.fn(); const player = new LocalSpeechPlayer(update);
    await player.play("Hello", "en", "first");
    const old = synthesis.speak.mock.calls.at(-1)![0]; const staleStart = old.onstart;
    await player.play("Hola", "es", "second"); staleStart();
    expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ phase: "starting", id: "second" }));
    player.stop(); expect(old.onstart).toBeNull(); expect(vi.getTimerCount()).toBe(0);
  });
  it("cancels speech that is still waiting for voices to load", async () => {
    synthesis.getVoices.mockReturnValue([]);
    const update = vi.fn(); const player = new LocalSpeechPlayer(update);
    const pending = player.play("Hola", "es", "old"); player.stop();
    synthesis.getVoices.mockReturnValue(voices); synthesis.dispatchEvent(new Event("voiceschanged")); await pending;
    expect(synthesis.speak).not.toHaveBeenCalled();
  });
  it("keeps missing-voice and blocked-autoplay failures actionable", async () => {
    synthesis.getVoices.mockReturnValue([voices[0], voices[4]]);
    const update = vi.fn(); const player = new LocalSpeechPlayer(update);
    const missing = player.play("Hola", "es", "turn"); await vi.advanceTimersByTimeAsync(1200); await missing;
    expect(synthesis.speak).not.toHaveBeenCalled();
    expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ phase: "error", message: expect.stringContaining("No offline Spanish voice") }));
    synthesis.getVoices.mockReturnValue(voices); await player.play("Hola", "es", "turn");
    synthesis.speak.mock.calls.at(-1)![0].onerror({ error: "not-allowed" });
    expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ phase: "error", message: expect.stringContaining("Tap Play translation") }));
  });
  it("primes silently and reports playback that never starts", async () => {
    const update = vi.fn(); const player = new LocalSpeechPlayer(update);
    player.prime("es"); expect(synthesis.speak.mock.calls[0][0]).toMatchObject({ text: "", volume: 0, voice: voices[1] });
    await player.play("Hola", "es", "turn"); await vi.advanceTimersByTimeAsync(8000);
    expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ phase: "error", message: expect.stringContaining("did not start") }));
  });
  it("never reports an unexpected browser cancellation as successful playback", async () => {
    const update = vi.fn(); const player = new LocalSpeechPlayer(update);
    await player.play("Hola", "es", "turn");
    synthesis.speak.mock.calls.at(-1)![0].onerror({ error: "canceled" });
    expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ phase: "error", message: expect.stringContaining("interrupted") }));
  });
  it("manual replay speaks the actual text without cancelling a silent primer", async () => {
    const player = new LocalSpeechPlayer(vi.fn());
    await player.playFromTap("How much is this thing?", "en", "replay");
    expect(synthesis.speak).toHaveBeenCalledTimes(1);
    expect(synthesis.speak.mock.calls[0][0].text).toBe("How much is this thing?");
    expect(synthesis.cancel).not.toHaveBeenCalled();
  });
});

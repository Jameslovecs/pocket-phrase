import { useEffect, useRef, useState } from "react";
import { Download, LoaderCircle, Mic, Volume2, Languages, X } from "lucide-react";
import { languages, type Lang } from "./phrases";
import { MicrophoneRecorder, MAX_RECORDING_SECONDS, canRecordAudio, hasAudibleSpeech, microphoneError } from "./audio";
import { voicePacks } from "./packs";
import { transcribe, stopTranscription, warmTranscription, beginRecognition, type LiveRecognition } from "./voice";

type Phase = "idle" | "requesting" | "recording" | "transcribing" | "translating";
export function VoiceInput({ lang, installed, packId, checking, disabled, active, voiceOutput, onGetPack, onBusy, onStart, onFinishTap, onTranslate, onCancel }: {
  lang: Lang; installed: boolean; checking: boolean; disabled: boolean; active: boolean; voiceOutput: boolean;
  packId?: string;
  onGetPack: () => void; onBusy: (busy: boolean) => void; onStart: () => void; onFinishTap: () => void;
  onTranslate: (text: string, signal: AbortSignal) => Promise<boolean>; onCancel: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const recorder = useRef<MicrophoneRecorder | null>(null);
  const live = useRef<LiveRecognition | undefined>(undefined);
  const operation = useRef<AbortController | null>(null);
  const job = useRef(0);
  const phaseRef = useRef<Phase>("idle");
  const finishRef = useRef<() => void>(() => {});
  const callbacks = useRef({ onStart, onFinishTap, onTranslate, onCancel });
  callbacks.current = { onStart, onFinishTap, onTranslate, onCancel };
  const busy = phase !== "idle";
  const language = languages.find((l) => l.id === lang)!.name;
  const finishLabel = voiceOutput ? "Translate & play" : "Translate recording";

  function updatePhase(next: Phase) { phaseRef.current = next; setPhase(next); onBusy(next !== "idle"); }
  function cancel(note = "Voice input cancelled. Your previous text was kept.") {
    job.current++;
    operation.current?.abort(); operation.current = null;
    recorder.current?.cancel(); recorder.current = null;
    stopTranscription(); callbacks.current.onCancel();
    live.current = undefined;
    updatePhase("idle"); setMessage(note);
  }
  useEffect(() => {
    return () => {
      job.current++;
      operation.current?.abort();
      recorder.current?.cancel(); recorder.current = null;
      if (phaseRef.current !== "idle") { stopTranscription(); callbacks.current.onCancel(); }
      phaseRef.current = "idle"; onBusy(false);
    };
  }, [onBusy]);
  useEffect(() => {
    if (!active && phaseRef.current !== "idle") cancel();
  }, [active]);
  useEffect(() => {
    const visibility = () => {
      if (document.hidden && phaseRef.current !== "idle") cancel("Voice input stopped when you left the app. Tap Speak to try again.");
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && phaseRef.current !== "idle") { event.preventDefault(); cancel(); }
    };
    const leave = () => { if (phaseRef.current !== "idle") cancel(); };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("keydown", escape);
    window.addEventListener("pagehide", leave);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("keydown", escape);
      window.removeEventListener("pagehide", leave);
    };
  }, []);

  async function finish(manualTap = false) {
    if (phaseRef.current !== "recording" || !recorder.current || !operation.current) return;
    const id = job.current;
    const signal = operation.current.signal;
    updatePhase("transcribing"); setMessage("Recognizing your words on this device…");
    try {
      // stop() closes microphone tracks synchronously; only the final buffer flush awaits.
      const audioReady = recorder.current.stop();
      if (manualTap) callbacks.current.onFinishTap();
      const audio = await audioReady;
      recorder.current = null;
      if (job.current !== id) return;
      if (!hasAudibleSpeech(audio)) throw new Error("No clear speech was heard. Speak closer to the microphone for at least a second, then try again.");
      // Readiness is checked on open, visibility changes and download changes.
      // Enumerating a large Cache Storage here stalls WebKit for several seconds.
      // Workers verify every required model file when loading it.
      if (!packId || !installed) throw new Error("The offline voice pack is missing. Open Offline kit and download it again.");
      if (job.current !== id) return;
      const transcript = live.current ? await live.current.finish() : await transcribe(audio, lang, (text) => { if (job.current === id) setMessage(text); }, packId);
      live.current = undefined;
      if (job.current !== id) return;
      updatePhase("translating"); setMessage("Translating your words on this device…");
      const translated = await callbacks.current.onTranslate(transcript, signal);
      if (job.current === id) setMessage(translated ? "" : "Your recognized words are kept above.");
    } catch (e) {
      if (job.current === id) { stopTranscription(); live.current = undefined; callbacks.current.onCancel(); setError(microphoneError(e)); setMessage(""); }
    } finally {
      if (job.current === id) { operation.current = null; updatePhase("idle"); }
    }
  }
  finishRef.current = () => { void finish(); };

  async function start() {
    if (disabled || phaseRef.current !== "idle") return;
    if (!installed) { onGetPack(); return; }
    const id = ++job.current;
    operation.current = new AbortController();
    setError(""); setMessage("Allow microphone access to start. Nothing is uploaded."); setSeconds(0); setLevel(0);
    updatePhase("requesting"); callbacks.current.onStart();
    live.current = packId ? beginRecognition(packId, text => { if (job.current === id && phaseRef.current === "recording") setMessage(text); }) : undefined;
    const capture = new MicrophoneRecorder(
      (elapsed, volume) => { if (job.current === id) { setSeconds(elapsed); setLevel(volume); } },
      () => finishRef.current(),
      () => { if (job.current === id) cancel("The microphone was interrupted. Tap Speak to try again."); },
      (samples, rate) => live.current?.push(samples, rate),
    );
    recorder.current = capture;
    try {
      await capture.start();
      if (job.current !== id) return;
      if (packId && !live.current) warmTranscription(packId);
      updatePhase("recording");
      setMessage("Listening…");
    } catch (e) {
      if (job.current !== id) return;
      stopTranscription(); live.current = undefined;
      recorder.current = null; operation.current = null;
      setError(microphoneError(e)); setMessage(""); updatePhase("idle");
    }
  }

  return (
    <div className={`voice-input ${phase === "recording" ? "is-recording" : ""}`} role="group" aria-label="Voice input">
      <div className="voice-controls">
        {phase === "recording" ? (
          <button className="voice-button recording" onClick={() => void finish(true)} aria-label={finishLabel}>
            {voiceOutput ? <Volume2 size={18} /> : <Languages size={18} />} {finishLabel}
          </button>
        ) : busy ? (
          <span className="voice-working"><LoaderCircle className="spin" size={18} />{phase === "requesting" ? "Opening microphone" : phase === "translating" ? "Translating" : "Recognizing speech"}</span>
        ) : (
          <button className="voice-button" onClick={() => void start()} disabled={disabled || !canRecordAudio()} aria-label={`Speak in ${language}`}>
            <Mic size={18} /> Speak
          </button>
        )}
        {!busy && <span className="voice-caption">{checking ? "Checking offline voice…" : !canRecordAudio() ? "Open in Safari or Chrome to use the microphone" : installed ? `Offline voice ready · ${language}` : "Download speech recognition before your trip"}</span>}
        {phase === "recording" && <span className="voice-time">{Math.floor(seconds)} / {MAX_RECORDING_SECONDS}s</span>}
        {busy && <button className="icon-button" onClick={() => cancel()} aria-label="Cancel voice input"><X size={18} /></button>}
      </div>
      {phase === "recording" && <div className="voice-meter" aria-label="Microphone level"><span style={{ width: `${Math.max(3, level * 100)}%` }} /></div>}
      {(message || error) && <p className={`voice-message ${error ? "error-text" : ""}`} role={error ? "alert" : "status"}>{error || message}</p>}
      {installed && !busy && <p className="fineprint input-model-label">{voicePacks.find(p => p.id === packId)?.name} · prepares while you speak</p>}
      {!checking && !installed && !busy && canRecordAudio() && <button className="text-button voice-download" disabled={disabled} onClick={onGetPack}><Download size={14} /> Get voice pack</button>}
    </div>
  );
}

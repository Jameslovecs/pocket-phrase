import { useEffect, useRef, useState } from "react";
import { Download, LoaderCircle, Mic, Square, X } from "lucide-react";
import { languages, type Lang } from "./phrases";
import { MicrophoneRecorder, MAX_RECORDING_SECONDS, canRecordAudio, hasAudibleSpeech, microphoneError } from "./audio";
import { installedPacks, voicePack } from "./packs";
import { stopTranslation } from "./translator";
import { transcribe, stopTranscription } from "./voice";

type Phase = "idle" | "requesting" | "recording" | "processing";
export function VoiceInput({ lang, installed, checking, disabled, active, onGetPack, onBusy, onTranscript }: {
  lang: Lang; installed: boolean; checking: boolean; disabled: boolean; active: boolean;
  onGetPack: () => void; onBusy: (busy: boolean) => void; onTranscript: (text: string) => void;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const recorder = useRef<MicrophoneRecorder | null>(null);
  const job = useRef(0);
  const phaseRef = useRef<Phase>("idle");
  const finishRef = useRef<() => void>(() => {});
  const busy = phase !== "idle";
  const language = languages.find((l) => l.id === lang)!.name;

  function updatePhase(next: Phase) { phaseRef.current = next; setPhase(next); onBusy(next !== "idle"); }
  function cancel(note = "Voice input cancelled. Your typed text was kept.") {
    job.current++;
    recorder.current?.cancel();
    recorder.current = null;
    stopTranscription();
    updatePhase("idle");
    setMessage(note);
  }
  useEffect(() => {
    setPhase("idle"); setMessage(""); setError("");
    return () => {
      job.current++;
      recorder.current?.cancel();
      recorder.current = null;
      stopTranscription();
      phaseRef.current = "idle";
      onBusy(false);
    };
  }, [lang, onBusy]);
  useEffect(() => {
    if (!active && phaseRef.current !== "idle") cancel();
  }, [active]);
  useEffect(() => {
    const visibility = () => {
      if (document.hidden && phaseRef.current !== "idle") cancel("Voice input stopped when you left the app. Tap the microphone to try again.");
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && phaseRef.current !== "idle") { event.preventDefault(); cancel(); }
    };
    const leave = () => { recorder.current?.cancel(); stopTranscription(); };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("keydown", escape);
    window.addEventListener("pagehide", leave);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("keydown", escape);
      window.removeEventListener("pagehide", leave);
    };
  }, []);

  async function finish() {
    if (phaseRef.current !== "recording" || !recorder.current) return;
    const id = job.current;
    updatePhase("processing");
    setMessage("Finishing your recording…");
    try {
      const audio = await recorder.current.stop();
      recorder.current = null;
      if (job.current !== id) return;
      if (!hasAudibleSpeech(audio)) throw new Error("No clear speech was heard. Speak closer to the microphone for at least a second, then try again.");
      if (!(await installedPacks()).includes(voicePack.id)) throw new Error("The offline voice pack is missing. Open Offline kit and download it again.");
      if (job.current !== id) return;
      const transcript = await transcribe(audio, lang, (text) => { if (job.current === id) setMessage(text); });
      if (job.current !== id) return;
      onTranscript(transcript);
      setMessage("Words added below. Review them, then tap Translate.");
    } catch (e) {
      if (job.current === id) { setError(microphoneError(e)); setMessage(""); }
    } finally {
      if (job.current === id) updatePhase("idle");
    }
  }
  finishRef.current = () => { void finish(); };

  async function start() {
    if (disabled || phaseRef.current !== "idle") return;
    if (!installed) { onGetPack(); return; }
    const id = ++job.current;
    setError(""); setMessage("Allow microphone access to start. Nothing is uploaded."); setSeconds(0); setLevel(0);
    updatePhase("requesting");
    window.speechSynthesis?.cancel();
    // Keep only one inference engine in memory on phones.
    stopTranslation();
    const capture = new MicrophoneRecorder(
      (elapsed, volume) => { if (job.current === id) { setSeconds(elapsed); setLevel(volume); } },
      () => finishRef.current(),
      () => { if (job.current === id) cancel("The microphone was interrupted. Your typed text was kept. Tap to try again."); },
    );
    recorder.current = capture;
    try {
      await capture.start();
      if (job.current !== id) return;
      updatePhase("recording");
      setMessage(`Speak in ${language}, then tap Done. Keep it to one short sentence.`);
    } catch (e) {
      if (job.current !== id) return;
      recorder.current = null;
      setError(microphoneError(e)); setMessage(""); updatePhase("idle");
    }
  }

  return (
    <div className={`voice-input ${phase === "recording" ? "is-recording" : ""}`} role="group" aria-label="Voice input">
      <div className="voice-controls">
        {phase === "recording" ? (
          <button className="voice-button recording" onClick={() => void finish()} aria-label="Finish recording">
            <Square size={16} fill="currentColor" /> Done
          </button>
        ) : busy ? (
          <span className="voice-working"><LoaderCircle className="spin" size={18} />{phase === "requesting" ? "Opening microphone" : "Transcribing"}</span>
        ) : (
          <button className="voice-button" onClick={() => void start()} disabled={disabled || !canRecordAudio()} aria-label={`Speak in ${language}`}>
            <Mic size={18} /> Speak
          </button>
        )}
        {phase === "recording" ? (
          <div className="voice-meter" aria-label="Microphone level">
            <span style={{ width: `${Math.max(3, level * 100)}%` }} />
          </div>
        ) : !busy ? (
          <span className="voice-caption">{checking ? "Checking offline voice…" : !canRecordAudio() ? "Open in Safari or Chrome to use the microphone" : installed ? `Offline voice ready · ${language}` : "Offline voice · one free 80 MB download"}</span>
        ) : null}
        {phase === "recording" && <span className="voice-time">{Math.floor(seconds)} / {MAX_RECORDING_SECONDS}s</span>}
        {busy && <button className="icon-button" onClick={() => cancel()} aria-label="Cancel voice input"><X size={18} /></button>}
      </div>
      {(message || error) && <p className={`voice-message ${error ? "error-text" : ""}`} role={error ? "alert" : "status"}>{error || message}</p>}
      {!checking && !installed && !busy && canRecordAudio() && <button className="text-button voice-download" disabled={disabled} onClick={onGetPack}><Download size={14} /> Get voice pack</button>}
    </div>
  );
}

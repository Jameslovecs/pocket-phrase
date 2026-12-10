import { audioSession } from "./localAudio";
export const VOICE_SAMPLE_RATE = 16000;
export const MAX_RECORDING_SECONDS = 20;

/** Linear interpolation also handles devices that ignore a requested sample rate. */
export function resampleAudio(input: Float32Array, sampleRate: number): Float32Array<ArrayBuffer> {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) throw new Error("Invalid microphone sample rate.");
  if (sampleRate === VOICE_SAMPLE_RATE) return new Float32Array(input);
  const output = new Float32Array(Math.floor(input.length * VOICE_SAMPLE_RATE / sampleRate));
  const ratio = sampleRate / VOICE_SAMPLE_RATE;
  for (let i = 0; i < output.length; i++) {
    const position = i * ratio;
    const left = Math.floor(position);
    const fraction = position - left;
    output[i] = input[left] * (1 - fraction) + input[Math.min(left + 1, input.length - 1)] * fraction;
  }
  return output;
}

/** Reject very short/silent clips before Whisper can invent text from silence. */
export function hasAudibleSpeech(audio: Float32Array): boolean {
  if (audio.length < VOICE_SAMPLE_RATE * 0.35) return false;
  let activeFrames = 0;
  const frameSize = VOICE_SAMPLE_RATE / 50;
  for (let start = 0; start < audio.length; start += frameSize) {
    let energy = 0;
    const end = Math.min(audio.length, start + frameSize);
    for (let i = start; i < end; i++) energy += audio[i] * audio[i];
    if (Math.sqrt(energy / (end - start)) > 0.003) activeFrames++;
  }
  return activeFrames >= 10;
}

/** Remove waiting time around speech while keeping quiet consonants and pauses. */
export function trimQuietEdges(audio: Float32Array): Float32Array<ArrayBuffer> {
  const frame = 320;
  let first = -1, last = -1;
  for (let start = 0; start < audio.length; start += frame) {
    const end = Math.min(audio.length, start + frame);
    let energy = 0;
    for (let i = start; i < end; i++) energy += audio[i] * audio[i];
    if (Math.sqrt(energy / (end - start)) >= 0.002) { if (first < 0) first = start; last = end; }
  }
  if (first < 0) return new Float32Array();
  return audio.slice(Math.max(0, first - 3200), Math.min(audio.length, last + 4800));
}

export function microphoneError(error: unknown): string {
  const code = error instanceof Error ? error.name : "";
  if (code === "NotAllowedError" || code === "SecurityError")
    return "Microphone access was not allowed. Enable it in this site's browser settings, then try again. You can still type.";
  if (code === "NotFoundError" || code === "DevicesNotFoundError")
    return "No microphone was found. Connect one, or type your sentence.";
  if (code === "NotReadableError" || code === "TrackStartError")
    return "The microphone is busy or unavailable. Close other recording apps and try again.";
  return error instanceof Error ? error.message : "The microphone could not start. Try Safari or Chrome, or type your sentence.";
}

export function canRecordAudio() {
  return !!(globalThis.isSecureContext && typeof navigator.mediaDevices?.getUserMedia === "function" && typeof globalThis.AudioContext === "function" && typeof globalThis.AudioWorkletNode === "function");
}

export class MicrophoneRecorder {
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private node: AudioWorkletNode | null = null;
  private sink: GainNode | null = null;
  private chunks: Float32Array[] = [];
  private samples = 0;
  private closed = false;
  private limitReached = false;
  private timeout: ReturnType<typeof setTimeout> | undefined;
  private flush: (() => void) | undefined;

  constructor(
    private onMeter: (seconds: number, level: number) => void,
    private onLimit: () => void,
    private onInterrupted: () => void,
    private onSamples?: (samples: Float32Array, sampleRate: number) => void,
  ) {}

  async start() {
    if (!canRecordAudio()) throw new Error("Voice input needs a microphone-enabled Safari or Chrome tab. Open this page directly in your browser, or type your sentence.");
    // Create/resume inside the tap's user activation, before waiting for permission.
    audioSession("play-and-record");
    const context = new AudioContext();
    this.context = context;
    const resumed = context.resume();
    void resumed.catch(() => {});
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (this.closed) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.stream = stream;
      await resumed;
      await context.audioWorklet.addModule("/audio/recorder-worklet.js");
      if (this.closed) return;
      const node = new AudioWorkletNode(context, "pocket-recorder");
      this.node = node;
      node.port.onmessage = ({ data }) => {
        if (data.type === "flushed") { this.flush?.(); return; }
        if (this.closed || !(data.samples instanceof Float32Array)) return;
        const remaining = Math.max(0, Math.floor(MAX_RECORDING_SECONDS * context.sampleRate) - this.samples);
        const samples = data.samples.subarray(0, remaining);
        this.chunks.push(samples);
        this.samples += samples.length;
        if (samples.length) this.onSamples?.(samples, context.sampleRate);
        let energy = 0;
        for (const sample of samples) energy += sample * sample;
        this.onMeter(this.samples / context.sampleRate, Math.min(1, Math.sqrt(energy / (samples.length || 1)) * 10));
        if (this.samples >= MAX_RECORDING_SECONDS * context.sampleRate && !this.limitReached) {
          this.limitReached = true;
          this.onLimit();
        }
      };
      this.source = context.createMediaStreamSource(stream);
      this.sink = context.createGain();
      this.sink.gain.value = 0;
      this.source.connect(node);
      node.connect(this.sink).connect(context.destination);
      for (const track of stream.getTracks()) track.onended = () => { if (!this.closed) this.onInterrupted(); };
      context.onstatechange = () => {
        if (!this.closed && context.state !== "running") this.onInterrupted();
      };
      this.timeout = setTimeout(() => {
        if (!this.closed && !this.limitReached) { this.limitReached = true; this.onLimit(); }
      }, MAX_RECORDING_SECONDS * 1000);
    } catch (error) {
      this.cancel();
      throw error;
    }
  }

  async stop(): Promise<Float32Array<ArrayBuffer>> {
    const rate = this.context?.sampleRate || VOICE_SAMPLE_RATE;
    // Release hardware synchronously so the same tap may authorize speech output.
    // Keep the worklet alive just long enough to flush its final buffered samples.
    clearTimeout(this.timeout);
    if (this.context) this.context.onstatechange = null;
    this.source?.disconnect();
    this.stream?.getTracks().forEach((track) => { track.onended = null; track.stop(); });
    this.stream = null;
    audioSession("playback");
    // Flush the final worklet buffer before closing the microphone.
    if (this.node && !this.closed) {
      await new Promise<void>((resolve) => {
        const timeout = setTimeout(resolve, 250);
        this.flush = () => { clearTimeout(timeout); resolve(); };
        this.node!.port.postMessage("flush");
      });
    }
    const audio = new Float32Array(this.samples);
    let offset = 0;
    for (const chunk of this.chunks) { audio.set(chunk, offset); offset += chunk.length; }
    this.cancel();
    return trimQuietEdges(resampleAudio(audio, rate));
  }

  cancel() {
    this.closed = true;
    clearTimeout(this.timeout);
    this.flush?.();
    this.stream?.getTracks().forEach((track) => { track.onended = null; track.stop(); });
    this.source?.disconnect();
    this.node?.disconnect();
    this.node?.port.close();
    this.sink?.disconnect();
    if (this.context) {
      this.context.onstatechange = null;
      void this.context.close().catch(() => {});
    }
    this.context = null;
    this.stream = null;
    this.node = null;
    this.chunks = [];
    this.samples = 0;
  }
}

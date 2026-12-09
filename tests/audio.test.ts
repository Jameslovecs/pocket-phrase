import { describe, expect, it } from "vitest";
import { hasAudibleSpeech, microphoneError, resampleAudio } from "../src/audio";

describe("microphone audio preparation", () => {
  it("normalizes real device rates to a 16 kHz mono waveform without changing duration", () => {
    for (const rate of [16000, 44100, 48000]) {
      const input = Float32Array.from({ length: rate * 2 }, (_, i) => 0.2 * Math.sin(2 * Math.PI * 440 * i / rate));
      const output = resampleAudio(input, rate);
      expect(output).toHaveLength(32000);
      expect(output[16009]).toBeCloseTo(0.2 * Math.sin(2 * Math.PI * 440 * 16009 / 16000), 3);
      expect(output).not.toBe(input);
      expect(hasAudibleSpeech(output)).toBe(true);
    }
  });
  it("rejects empty, very short, silent, and isolated-click recordings", () => {
    expect(hasAudibleSpeech(new Float32Array())).toBe(false);
    expect(hasAudibleSpeech(new Float32Array(1600).fill(0.3))).toBe(false);
    expect(hasAudibleSpeech(new Float32Array(16000))).toBe(false);
    const click = new Float32Array(16000); click[500] = 1;
    expect(hasAudibleSpeech(click)).toBe(false);
    expect(hasAudibleSpeech(new Float32Array(16000).fill(0.001))).toBe(false);
  });
  it("reports actionable microphone failures and rejects invalid rates", () => {
    expect(microphoneError(new DOMException("Denied", "NotAllowedError"))).toContain("browser settings");
    expect(microphoneError(new DOMException("Missing", "NotFoundError"))).toContain("No microphone");
    expect(microphoneError(new DOMException("Busy", "NotReadableError"))).toContain("busy");
    expect(() => resampleAudio(new Float32Array(10), 0)).toThrow();
  });
});

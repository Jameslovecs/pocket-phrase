// Reproducible synthetic audio for the opt-in real speech tests on macOS.
// These fixtures are generated locally, not bundled with the product.
import { mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
const directory = process.env.POCKET_AUDIO_FIXTURES || "/tmp/pocket-voice-fixtures";
if (process.platform !== "darwin") throw new Error("Generate PCM16 mono 16 kHz en.wav, zh.wav and es.wav as described in docs/TESTING.md, or run this helper on macOS.");
await mkdir(directory, { recursive: true });
for (const [lang, voice, text] of [
  ["en", "Samantha", "Could you bring me a bottle of water please?"],
  ["zh", "Tingting", "请问，去机场的巴士在哪里？"],
  ["es", "Mónica", "Quiero una botella de agua por favor."],
  ["zh-price", "Tingting", "这个东西多少钱？"],
]) execFileSync("say", ["-v", voice, "-r", "150", "-o", `${directory}/${lang}.wav`, "--data-format=LEI16@16000", text]);
console.log(`Created four local speech fixtures in ${directory}`);

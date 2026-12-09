// Offline VITS/Piper synthesis. Models come only from the verified local cache.
let loading;
function unpack(bytes, M) {
  const decoder = new TextDecoder();
  for (let offset = 0; offset + 512 <= bytes.length;) {
    const name = decoder.decode(bytes.subarray(offset, offset + 100)).replace(/\0.*$/, '');
    if (!name) break;
    const size = parseInt(decoder.decode(bytes.subarray(offset + 124, offset + 136)).replace(/\0.*$/, ''), 8) || 0;
    if (size < 0 || offset + 512 + size > bytes.length) throw Error('Invalid voice data archive.');
    const type = bytes[offset + 156];
    if (name.startsWith('espeak-ng-data/') && !name.includes('..')) {
      const parts = name.split('/').filter(Boolean);
      for (let i = 1; i < parts.length; i++) M.FS_createPath('/', parts.slice(0, i).join('/'), true, true);
      if (type === 48 || type === 0) M.FS_createDataFile('/' + parts.slice(0, -1).join('/'), parts.at(-1), bytes.slice(offset + 512, offset + 512 + size), true, false, true);
    }
    offset += 512 + Math.ceil(size / 512) * 512;
  }
}
async function prepare(job) {
  const cache = await caches.open('pocket-phrase-models-v1');
  const model = await cache.match(job.modelKey), tokens = await cache.match(job.tokensKey);
  if (!model || !tokens) throw Error('Download this audio language in Offline kit first.');
  const wasm = await fetch('/runtime/tts/sherpa-onnx.wasm');
  if (!wasm.ok) throw Error('Voice files are missing. Reconnect and repair offline files.');
  importScripts('/runtime/tts/sherpa-onnx.js');
  const factory = self.Module;
  self.Module = await factory({ wasmBinary: await wasm.arrayBuffer(), noInitialRun: true, print: () => {}, printErr: () => {} });
  importScripts('/runtime/tts/sherpa-onnx-tts.js');
  if (job.lang !== 'zh') {
    const response = await fetch('/runtime/tts/espeak-ng-data.tar.gz');
    if (!response.ok || !response.body) throw Error('Voice pronunciation data is missing.');
    // Some static hosts add Content-Encoding: gzip to .gz files; fetch then
    // returns the already expanded TAR. Detect the bytes, never decode twice.
    const bytes = new Uint8Array(await response.arrayBuffer());
    const tar = bytes[0] === 0x1f && bytes[1] === 0x8b
      ? new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
      : bytes;
    unpack(tar, Module);
  }
  Module.FS_createDataFile('/', 'model.onnx', new Uint8Array(await model.arrayBuffer()), true, false, true);
  Module.FS_createDataFile('/', 'tokens.txt', new Uint8Array(await tokens.arrayBuffer()), true, false, true);
  if (job.lexiconKey) {
    const lexicon = await cache.match(job.lexiconKey);
    if (!lexicon) throw Error('Chinese pronunciation data is missing.');
    Module.FS_createDataFile('/', 'lexicon.txt', new Uint8Array(await lexicon.arrayBuffer()), true, false, true);
  }
  const tts = new self.PocketOfflineTts({ offlineTtsModelConfig: { offlineTtsVitsModelConfig: { model: '/model.onnx', tokens: '/tokens.txt', lexicon: job.lang === 'zh' ? '/lexicon.txt' : '', dataDir: job.lang === 'zh' ? '' : '/espeak-ng-data' }, numThreads: 1, debug: 0 }, maxNumSentences: 1 }, Module);
  if (!tts.handle) throw Error('The offline voice could not start.');
  Module.FS_unlink('/model.onnx');
  return tts;
}
self.onmessage = async ({ data: job }) => {
  try {
    loading ||= prepare(job);
    const tts = await loading;
    if (job.type === 'prepare') { self.postMessage({ id: job.id, type: 'ready' }); return; }
    const audio = tts.generate({ text: job.text, sid: 0, speed: job.slow ? 0.8 : 1 });
    let peak = 0;
    for (const value of audio.samples) peak = Math.max(peak, Math.abs(value));
    if (!Number.isFinite(peak) || peak < 0.0001 || audio.samples.length < audio.sampleRate * 0.1) throw Error('No usable audio was generated. Try a shorter sentence.');
    // Bring quieter voices to a usable media level without clipping.
    const gain = Math.min(3, 0.85 / peak);
    for (let i = 0; i < audio.samples.length; i++) audio.samples[i] *= gain;
    self.postMessage({ id: job.id, type: 'audio', samples: audio.samples, sampleRate: audio.sampleRate }, [audio.samples.buffer]);
  } catch (error) { self.postMessage({ id: job.id, type: 'error', message: String(error) }); }
};

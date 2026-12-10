// Real-time Mandarin and short-turn English recognition, entirely local.
let loading, recognizer, stream, streamId, lastPartial = '', engine, inputRate = 16000;
let queue = Promise.resolve();
async function prepare(job) {
  engine = job.engine;
  const cache = await caches.open('pocket-phrase-models-v1');
  const wasm = await fetch('/runtime/sherpa/sherpa-onnx.wasm');
  if (!wasm.ok) throw Error('Offline speech files are missing. Repair offline files.');
  importScripts('/runtime/sherpa/sherpa-onnx.js');
  const factory = self.Module;
  self.Module = await factory({ wasmBinary: await wasm.arrayBuffer(), noInitialRun: true, print: () => {}, printErr: () => {} });
  importScripts('/runtime/sherpa/sherpa-onnx-asr.js');
  for (const file of job.files) {
    const response = await cache.match(file.key);
    if (!response) throw Error('Download this speech language first.');
    Module.FS_createDataFile('/', file.name, new Uint8Array(await response.arrayBuffer()), true, false, true);
  }
  const common = { tokens: '/tokens.txt', numThreads: 1, debug: 0 };
  const result = engine === 'moonshine'
    ? new self.PocketOfflineRecognizer({ modelConfig: { ...common, moonshine: { encoder: '/encoder_model.ort', mergedDecoder: '/decoder_model_merged.ort' } } }, Module)
    : new self.PocketOnlineRecognizer({ modelConfig: { ...common, modelType: 'zipformer2', transducer: { encoder: '/encoder.int8.onnx', decoder: '/decoder.onnx', joiner: '/joiner.int8.onnx' } }, decodingMethod: 'modified_beam_search', maxActivePaths: 4, enableEndpoint: 0 }, Module);
  for (const file of job.files) Module.FS_unlink('/' + file.name);
  return result;
}
function decode() { while (recognizer.isReady(stream)) recognizer.decode(stream); }
function releaseStream() { stream?.free(); stream = undefined; streamId = undefined; lastPartial = ''; }
self.onmessage = ({ data: job }) => {
  queue = queue.catch(() => {}).then(async () => {
    try {
      loading ||= prepare(job); recognizer = await loading;
      if (job.type === 'prepare') { self.postMessage({ id: job.id, type: 'ready' }); return; }
      if (job.type === 'begin') { releaseStream(); stream = recognizer.createStream(); streamId = job.id; inputRate = 16000; return; }
      if (job.type === 'audio') {
        if (!stream || streamId !== job.id) return;
        inputRate = job.sampleRate;
        stream.acceptWaveform(inputRate, job.audio); decode();
        const text = recognizer.getResult(stream).text.trim();
        if (text && text !== lastPartial) { lastPartial = text; self.postMessage({ id: job.id, type: 'partial', text }); }
        return;
      }
      if (job.type === 'finish') {
        if (!stream || streamId !== job.id) throw Error('Recording was interrupted. Please try again.');
        // The recognizer's resampler must see one consistent microphone rate.
        // iPhone/WebKit commonly captures at 48 kHz despite 16 kHz model features.
        stream.acceptWaveform(inputRate, new Float32Array(Math.round(inputRate / 2))); stream.inputFinished(); decode();
        const text = recognizer.getResult(stream).text.trim(); releaseStream();
        self.postMessage({ id: job.id, type: 'result', text }); return;
      }
      const single = recognizer.createStream();
      try {
        single.acceptWaveform(16000, job.audio);
        if (engine === 'moonshine') recognizer.decode(single);
        else { single.acceptWaveform(16000, new Float32Array(8000)); single.inputFinished(); while (recognizer.isReady(single)) recognizer.decode(single); }
        self.postMessage({ id: job.id, type: 'result', text: recognizer.getResult(single).text.trim() });
      } finally { single.free(); }
    } catch (error) { releaseStream(); self.postMessage({ id: job.id, type: 'error', message: String(error) }); }
  });
};

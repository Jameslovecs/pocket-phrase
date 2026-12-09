// Classic worker: the pinned Emscripten runtime uses importScripts.
// All inference files come from the installed app and local Cache Storage.
let loading;
async function prepare(job) {
  const cache = await caches.open('pocket-phrase-models-v1');
  const model = await cache.match(job.modelKey);
  const tokens = await cache.match(job.tokensKey);
  if (!model || !tokens) throw new Error('Download the speech pack first.');
  const wasm = await fetch('/runtime/sherpa/sherpa-onnx.wasm');
  if (!wasm.ok) throw new Error('Offline speech runtime is missing. Repair offline files.');
  const wasmBinary = await wasm.arrayBuffer();
  importScripts('/runtime/sherpa/sherpa-onnx.js');
  const createModule = self.Module;
  self.Module = await createModule({
    wasmBinary, noInitialRun: true,
    locateFile: name => '/runtime/sherpa/' + name,
    print: () => {}, printErr: () => {},
  });
  importScripts('/runtime/sherpa/sherpa-onnx-asr.js');
  Module.FS_createDataFile('/', 'model.onnx', new Uint8Array(await model.arrayBuffer()), true, false, true);
  Module.FS_createDataFile('/', 'tokens.txt', new Uint8Array(await tokens.arrayBuffer()), true, false, true);
  const recognizer = new self.PocketOfflineRecognizer({
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: { senseVoice: { model: '/model.onnx', language: '', useInverseTextNormalization: 1 }, tokens: '/tokens.txt', numThreads: 1, debug: 0 },
  }, Module);
  if (!recognizer.handle) throw new Error('Could not open the speech model.');
  Module.FS_unlink('/model.onnx'); Module.FS_unlink('/tokens.txt');
  return recognizer;
}
self.onmessage = async ({ data: job }) => {
  try {
    if (!loading) self.postMessage({ id: job.id, type: 'progress', message: 'Preparing fast speech recognition…' });
    loading ||= prepare(job);
    const recognizer = await loading;
    if (job.type === 'prepare') { self.postMessage({ id: job.id, type: 'ready' }); return; }
    const stream = recognizer.createStream();
    try {
      stream.acceptWaveform(16000, job.audio);
      recognizer.decode(stream);
      const text = recognizer.getResult(stream).text.trim();
      self.postMessage({ id: job.id, type: 'result', text });
    } finally { stream.free(); }
  } catch (error) {
    self.postMessage({ id: job.id, type: 'error', message: String(error) });
  }
};

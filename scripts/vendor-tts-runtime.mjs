// Reproduce the pinned browser adaptation. Normal builds use committed files
// and do not need network access or run this script.
import { mkdtemp, readFile, writeFile, copyFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const temporary = await mkdtemp(join(tmpdir(), 'pocket-sherpa-'));
const destination = 'public/runtime/tts';
async function download(url) { const response = await fetch(url); if (!response.ok) throw Error(`Download failed: ${response.status}`); return Buffer.from(await response.arrayBuffer()); }
function replaceExactly(text, before, after) {
  if (text.split(before).length !== 2) throw Error('Unexpected upstream runtime structure');
  return text.replace(before, after);
}
try {
  const archive = await download('https://registry.npmjs.org/sherpa-onnx/-/sherpa-onnx-1.12.37.tgz');
  const expected = '3luwSdHwR8BtJiiFwqHfb15FE2FX0KsN4aOBbfq9Ma23r3w9C3bprFc/WBusXk56nUbzcEN5YczN7t9w1JwdtQ==';
  if (createHash('sha512').update(archive).digest('base64') !== expected) throw Error('Runtime archive integrity mismatch');
  await writeFile(join(temporary, 'package.tgz'), archive);
  execFileSync('tar', ['-xzf', join(temporary, 'package.tgz'), '-C', temporary]);
  const standard = (await download('https://huggingface.co/spaces/k2-fsa/web-assembly-vad-asr-sherpa-onnx-zh-zipformer-ctc/raw/9d5fc71d88ab1222ed1af2274fb194592af48455/sherpa-onnx-wasm-main-vad-asr.js')).toString();
  let code = await readFile(join(temporary, 'package/sherpa-onnx-wasm-nodejs.js'), 'utf8');
  // The npm WASM binary also works with Emscripten's in-memory filesystem.
  // Keep Node's host-filesystem override conditional; browsers stay in MEMFS.
  code = replaceExactly(code, 'else{throw new Error("NODERAWFS is currently only supported on Node.js environment.")}', '');
  const pathStart = code.indexOf('var PATH='), pathEnd = code.indexOf('var initRandomFill=', pathStart);
  const browserPath = standard.slice(standard.indexOf('var PATH='), standard.indexOf('var initRandomFill='));
  if (pathStart < 0 || pathEnd < pathStart || !browserPath) throw Error('Missing path helpers');
  code = code.slice(0, pathStart) + browserPath + code.slice(pathEnd);
  const fsStart = code.indexOf('var PATH_FS='), fsEnd = code.indexOf('var UTF8Decoder=', fsStart);
  const browserFS = standard.slice(standard.indexOf('var PATH_FS='), standard.indexOf('var UTF8Decoder='));
  if (fsStart < 0 || fsEnd < fsStart || !browserFS) throw Error('Missing filesystem path helpers');
  code = code.slice(0, fsStart) + browserFS + code.slice(fsEnd);
  await mkdir(destination, { recursive: true });
  await writeFile(join(destination, 'sherpa-onnx.js'), '// sherpa-onnx 1.12.37, Apache-2.0; browser MEMFS adaptation. See README.md.\n' + code);
  await writeFile(join(destination, 'sherpa-onnx-tts.js'), await readFile(join(temporary, 'package/sherpa-onnx-tts.js'), 'utf8') + '\nglobalThis.PocketOfflineTts = OfflineTts;\n');
  await copyFile(join(temporary, 'package/sherpa-onnx-wasm-nodejs.wasm'), join(destination, 'sherpa-onnx.wasm'));
  const pronunciation = await download('https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/espeak-ng-data.tar.bz2');
  if (createHash('sha256').update(pronunciation).digest('hex') !== '4135ccf82e1f40613491c0874d4945ae9e9c7840933d8e25a6f9e003d9ebf533') throw Error('Pronunciation data integrity mismatch');
  await writeFile(join(temporary, 'pronunciation.bz2'), pronunciation);
  execFileSync('python3', ['-c', 'import bz2,gzip,sys;open(sys.argv[2],"wb").write(gzip.compress(bz2.open(sys.argv[1],"rb").read(),mtime=0))', join(temporary, 'pronunciation.bz2'), join(destination, 'espeak-ng-data.tar.gz')]);
  console.log('Vendored sherpa-onnx 1.12.37 for local audio. Model weights are not included.');
} finally { await rm(temporary, { recursive: true, force: true }); }

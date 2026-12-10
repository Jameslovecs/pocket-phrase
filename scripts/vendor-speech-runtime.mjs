// Reproduce the pinned browser adaptation. Normal builds use committed files
// and do not need network access or run this script.
import { mkdtemp, readFile, writeFile, copyFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const temporary = await mkdtemp(join(tmpdir(), 'pocket-sherpa-'));
const destination = 'public/runtime/sherpa';
async function download(url) { const response = await fetch(url); if (!response.ok) throw Error(`Download failed: ${response.status}`); return Buffer.from(await response.arrayBuffer()); }
function replaceExactly(text, before, after) {
  if (text.split(before).length !== 2) throw Error('Unexpected upstream runtime structure');
  return text.replace(before, after);
}
try {
  const archive = await download('https://registry.npmjs.org/sherpa-onnx/-/sherpa-onnx-2.0.4.tgz');
  const expected = 'BapG+dmsmJRL8x6xVCneXZa1IL70GaYTNOZApSdrqnubA35y2ysb92vzcvxbKqtHfaoVKq5WgBr+EEBWqSNakQ==';
  if (createHash('sha512').update(archive).digest('base64') !== expected) throw Error('Runtime archive integrity mismatch');
  await writeFile(join(temporary, 'package.tgz'), archive);
  execFileSync('tar', ['-xzf', join(temporary, 'package.tgz'), '-C', temporary]);
  const standard = (await download('https://huggingface.co/spaces/k2-fsa/web-assembly-vad-asr-sherpa-onnx-zh-zipformer-ctc/raw/9d5fc71d88ab1222ed1af2274fb194592af48455/sherpa-onnx-wasm-main-vad-asr.js')).toString();
  let code = await readFile(join(temporary, 'package/sherpa-onnx-wasm-nodejs.js'), 'utf8');
  // The npm WASM binary also works with Emscripten's in-memory filesystem.
  // Keep Node's host-filesystem override conditional; browsers stay in MEMFS.
  code = replaceExactly(code, 'if(!ENVIRONMENT_IS_NODE){throw new Error("NODERAWFS is currently only supported on Node.js environment.")}', '');
  code = replaceExactly(code, 'for(var _key in NODERAWFS){FS[_key]=_wrapNodeError(NODERAWFS[_key])}', 'if(ENVIRONMENT_IS_NODE){for(var _key in NODERAWFS){FS[_key]=_wrapNodeError(NODERAWFS[_key])}}');
  const pathStart = code.indexOf('var nodePath=require("path");'), pathEnd = code.indexOf('var initRandomFill=', pathStart);
  const browserPath = standard.slice(standard.indexOf('var PATH='), standard.indexOf('var initRandomFill='));
  if (pathStart < 0 || pathEnd < pathStart || !browserPath) throw Error('Missing path helpers');
  code = code.slice(0, pathStart) + browserPath + code.slice(pathEnd);
  const fsStart = code.indexOf('var PATH_FS='), fsEnd = code.indexOf('var UTF8Decoder=', fsStart);
  const browserFS = standard.slice(standard.indexOf('var PATH_FS='), standard.indexOf('var UTF8Decoder='));
  if (fsStart < 0 || fsEnd < fsStart || !browserFS) throw Error('Missing filesystem path helpers');
  code = code.slice(0, fsStart) + browserFS + code.slice(fsEnd);
  await mkdir(destination, { recursive: true });
  await writeFile(join(destination, 'sherpa-onnx.js'), '// sherpa-onnx 2.0.4, Apache-2.0; browser MEMFS adaptation. See README.md.\n' + code);
  await writeFile(join(destination, 'sherpa-onnx-asr.js'), await readFile(join(temporary, 'package/sherpa-onnx-asr.js'), 'utf8') + '\nglobalThis.PocketOfflineRecognizer = OfflineRecognizer;\nglobalThis.PocketOnlineRecognizer = OnlineRecognizer;\n');
  await copyFile(join(temporary, 'package/sherpa-onnx-wasm-nodejs.wasm'), join(destination, 'sherpa-onnx.wasm'));
  console.log('Vendored sherpa-onnx 2.0.4. Model weights are not included.');
} finally { await rm(temporary, { recursive: true, force: true }); }

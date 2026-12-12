// Puts the files behind the hold editor's "tap a hold to get its shape" into apps/web/public/hold-model/ (ignored by git):
// onnxruntime-web (MIT) from the npm registry and SlimSAM-77 (Apache-2.0) from Hugging Face. Every file is checked against a
// fixed SHA-256; files already there and matching are not downloaded again.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../apps/web/public/hold-model/', import.meta.url));
const RUNTIME = {
  url: 'https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.31.1.tgz',
  sha256: 'bdccdb9fbb9ab537247c0c734e9b1d2b1b338b4f2a09faa58f0dc1cfa27c312c',
};
const MODELS = 'https://huggingface.co/Xenova/slimsam-77-uniform/resolve/5850ab45f587c112167512ffef949107115e26a0/onnx/';
const FILES = {
  'vision_encoder_quantized.onnx': 'cce23c7b2e5d4f330932738fb67ba518e04b0d99ccdd1cccd22a7da4e01f2971',
  'prompt_encoder_mask_decoder_quantized.onnx': 'cb90b279f549d2cab7fd6e20c38522438c65d84bdcca3d2a764cff7d857fdce2',
};
const RUNTIME_FILES = ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'];

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const exists = (path) => readFile(path).then(() => true, () => false);

async function download(url, want) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (sha256(bytes) !== want) throw new Error(`${url}: checksum ${sha256(bytes)}, expected ${want}`);
  return bytes;
}

await mkdir(OUT, { recursive: true });

for (const [name, want] of Object.entries(FILES)) {
  const have = await readFile(join(OUT, name)).catch(() => null);
  if (have && sha256(have) === want) continue;
  console.log(`hold model: downloading ${name}`);
  await writeFile(join(OUT, name), await download(MODELS + name, want));
}

// The runtime comes as one tarball; a marker records which one the three files are from.
const marker = join(OUT, 'runtime.sha256');
const current = (await readFile(marker, 'utf8').catch(() => '')) === RUNTIME.sha256;
if (!current || !(await Promise.all(RUNTIME_FILES.map((f) => exists(join(OUT, f))))).every(Boolean)) {
  console.log('hold model: downloading onnxruntime-web');
  const dir = await mkdtemp(join(tmpdir(), 'hold-runtime-'));
  try {
    const tarball = join(dir, 'runtime.tgz');
    await writeFile(tarball, await download(RUNTIME.url, RUNTIME.sha256));
    execFileSync('tar', ['-xzf', tarball, '-C', dir, ...RUNTIME_FILES.map((f) => `package/dist/${f}`)]);
    for (const f of RUNTIME_FILES) await copyFile(join(dir, 'package', 'dist', f), join(OUT, f));
    await writeFile(marker, RUNTIME.sha256);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
await writeFile(join(OUT, 'NOTICE.txt'), 'onnxruntime-web 1.31.1, MIT, Microsoft Corporation. SlimSAM-77 uniform (ONNX by Xenova), Apache-2.0.\n');
console.log('hold model: ready');

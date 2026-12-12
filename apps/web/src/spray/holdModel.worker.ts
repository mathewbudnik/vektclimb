// Runs the two SlimSAM model files off the screen's thread. The runtime and the models are plain files under /hold-model/
// (tools/fetch-hold-model.mjs), loaded on the first tap. Nothing about the photo leaves the phone.
import { MODEL_SIDE } from './holdModelSize';

export type ModelAsk = {
  id: number;
  /** Where the runtime and model files are. */
  base: string;
  /** Names the piece of the photo, so a second tap in it skips the slow read. */
  key: string;
  /** RGBA of the MODEL_SIDE square; the piece fills `width` × `height` of it from the top left. */
  pixels: ArrayBuffer;
  width: number;
  height: number;
  /** The tap, in the square's pixels. */
  point: [number, number];
};
export type ModelAnswer = { id: number; logits: Float32Array; scores: number[] } | { id: number; failed: 'load' | 'run' };

const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];
/** Each kept piece is about 8 MB. */
const KEPT = 4;

type Tensor = { data: unknown };
type Session = { run: (feeds: Record<string, Tensor>) => Promise<Record<string, Tensor>> };
/** The part of onnxruntime-web used here; it is loaded as a file, not installed. */
type Ort = {
  env: { wasm: { wasmPaths: string; numThreads: number } };
  Tensor: new (type: string, data: Float32Array | BigInt64Array, dims: number[]) => Tensor;
  InferenceSession: { create: (url: string, options: { executionProviders: string[] }) => Promise<Session> };
};

const scope = self as unknown as { onmessage: (e: { data: ModelAsk }) => void; postMessage: (a: ModelAnswer, transfer?: ArrayBuffer[]) => void };

type Model = { ort: Ort; encoder: Session; decoder: Session };
let model: Promise<Model> | null = null;
const read = new Map<string, Record<string, Tensor>>();

async function load(base: string): Promise<Model> {
  const ort = (await import(/* @vite-ignore */ `${base}ort.wasm.min.mjs`)) as Ort;
  ort.env.wasm.wasmPaths = base;
  // More threads need cross-origin isolation, which the app does not have.
  ort.env.wasm.numThreads = 1;
  const open = (name: string) => ort.InferenceSession.create(`${base}${name}`, { executionProviders: ['wasm'] });
  return { ort, encoder: await open('vision_encoder_quantized.onnx'), decoder: await open('prompt_encoder_mask_decoder_quantized.onnx') };
}

function input({ pixels, width, height }: ModelAsk): Float32Array {
  const rgba = new Uint8ClampedArray(pixels);
  const out = new Float32Array(3 * MODEL_SIDE * MODEL_SIDE);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * MODEL_SIDE + x;
      for (let c = 0; c < 3; c++) out[c * MODEL_SIDE * MODEL_SIDE + i] = (rgba[i * 4 + c]! / 255 - MEAN[c]!) / STD[c]!;
    }
  return out;
}

async function answer(ask: ModelAsk): Promise<ModelAnswer> {
  let m: Model;
  try {
    m = await (model ??= load(ask.base));
  } catch {
    return { id: ask.id, failed: 'load' };
  }
  try {
    const { ort, encoder, decoder } = m;
    let seen = read.get(ask.key);
    if (seen) read.delete(ask.key);
    else seen = await encoder.run({ pixel_values: new ort.Tensor('float32', input(ask), [1, 3, MODEL_SIDE, MODEL_SIDE]) });
    read.set(ask.key, seen);
    if (read.size > KEPT) read.delete(read.keys().next().value!);
    const out = await decoder.run({
      input_points: new ort.Tensor('float32', new Float32Array(ask.point), [1, 1, 1, 2]),
      input_labels: new ort.Tensor('int64', new BigInt64Array([1n]), [1, 1, 1]),
      image_embeddings: seen.image_embeddings!,
      image_positional_embeddings: seen.image_positional_embeddings!,
    });
    return { id: ask.id, logits: new Float32Array(out.pred_masks!.data as Float32Array), scores: Array.from(out.iou_scores!.data as Float32Array) };
  } catch {
    return { id: ask.id, failed: 'run' };
  }
}

// One at a time: the runtime takes one job per session.
let last: Promise<unknown> = Promise.resolve();
scope.onmessage = (e) => {
  last = last.then(async () => {
    const a = await answer(e.data);
    scope.postMessage(a, 'logits' in a ? [a.logits.buffer as ArrayBuffer] : []);
  });
};

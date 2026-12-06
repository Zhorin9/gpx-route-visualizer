/// <reference lib="webworker" />
import { AutoModel, AutoProcessor, RawImage, env, type PreTrainedModel, type Processor } from '@huggingface/transformers'
// The runtime's WebAssembly from our own bundle; by default transformers.js would fetch it from a CDN. The package
// doesn't export these files, hence the path; package.json pins onnxruntime-web to the exact version transformers
// asks for, so there is one copy, at the top of node_modules, and these files match the runtime.
import asyncifyWasm from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm?url'
import plainWasm from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url'
import plainMjs from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url'
import type { CutoutQuality } from './quality'

// Everything runs on this device: the photo never leaves the worker. Only the model is fetched, once, and the browser keeps it.
env.allowLocalModels = false

// Safari before 26 without WebGPU cannot run the asyncify build (the same rule transformers.js applies).
const safari = /Version\/(\d+)[^ ]* .*Safari/.exec(navigator.userAgent)
const oldSafari = !!safari && !/Chrome|Chromium|Edg/.test(navigator.userAgent) && Number(safari[1]) < 26 && !('gpu' in navigator)
const onnx = env.backends.onnx
if (onnx.wasm) onnx.wasm.wasmPaths = oldSafari ? { wasm: plainWasm, mjs: plainMjs } : { wasm: asyncifyWasm }

interface ModelSpec {
  quality: CutoutQuality
  id: string
  dtype: 'fp32' | 'uint8'
}

// MODNet, Apache-2.0, portrait matting: people only. It runs on the CPU (WASM) everywhere: the larger
// general models (BiRefNet) need WebGPU limits many GPUs do not have, and weigh over 100 MB.
const MODEL_ID = 'Xenova/modnet'
const SPECS: Record<CutoutQuality, ModelSpec> = {
  fast: { quality: 'fast', id: MODEL_ID, dtype: 'uint8' },
  better: { quality: 'better', id: MODEL_ID, dtype: 'fp32' },
}

export type CutoutRequest = { id: number; quality: CutoutQuality; width: number; height: number; rgba: Uint8ClampedArray<ArrayBuffer> }
export type CutoutReply =
  | { id: number; type: 'progress'; value: number }
  | { id: number; type: 'done'; width: number; height: number; alpha: Uint8Array<ArrayBuffer>; quality: CutoutQuality }
  | { id: number; type: 'error'; message: string }

interface Loaded {
  spec: ModelSpec
  model: PreTrainedModel
  processor: Processor
}

// One model in memory at a time: switching the level lets the previous one go.
let current: { quality: CutoutQuality; loaded: Promise<Loaded> } | null = null

async function load(spec: ModelSpec, report: (value: number) => void): Promise<Loaded> {
  const files = new Map<string, { loaded: number; total: number }>()
  const progress_callback = (e: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (e.status !== 'progress' || !e.file || !e.total) return
    files.set(e.file, { loaded: e.loaded ?? 0, total: e.total })
    const all = [...files.values()]
    report(all.reduce((a, f) => a + f.loaded, 0) / all.reduce((a, f) => a + f.total, 0))
  }
  const [model, processor] = await Promise.all([
    AutoModel.from_pretrained(spec.id, { device: 'wasm', dtype: spec.dtype, progress_callback }),
    AutoProcessor.from_pretrained(spec.id, { progress_callback }),
  ])
  return { spec, model, processor }
}

function ready(quality: CutoutQuality, report: (value: number) => void): Promise<Loaded> {
  if (current?.quality === quality) return current.loaded
  const previous = current?.loaded
  const loaded = (async () => {
    await previous?.then((p) => p.model.dispose(), () => undefined)
    return load(SPECS[quality], report)
  })()
  current = { quality, loaded }
  loaded.catch(() => {
    if (current?.loaded === loaded) current = null
  })
  return loaded
}

async function infer({ model, processor }: Loaded, image: RawImage) {
  const { pixel_values } = await processor(image)
  const { output } = await model({ input: pixel_values })
  const bytes = output[0].mul(255).to('uint8')
  const [height, width] = bytes.dims.slice(-2)
  return { width, height, alpha: new Uint8Array(bytes.data as Uint8Array) }
}

async function run({ id, quality, width, height, rgba }: CutoutRequest) {
  const post = (reply: CutoutReply, transfer: Transferable[] = []) => self.postMessage(reply, { transfer })
  try {
    const model = await ready(quality, (value) => post({ id, type: 'progress', value }))
    const mask = await infer(model, new RawImage(rgba, width, height, 4))
    post({ id, type: 'done', ...mask, quality }, [mask.alpha.buffer])
  } catch (e) {
    post({ id, type: 'error', message: e instanceof Error ? e.message : String(e) })
  }
}

self.onmessage = (e: MessageEvent<CutoutRequest>) => void run(e.data)

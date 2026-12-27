import type { InferenceSession } from 'onnxruntime-web'
import { engineUrl, getEngineFiles } from '../../../lib/engines.ts'
import { serve } from '../../../lib/worker-host.ts'
import { decode, squareOf } from '../lib/decode.ts'
import { cutOut, MASK_SIDE } from '../lib/matte.ts'
import type { Cutout, CutoutTask } from '../lib/tasks.ts'

const PIXELS = MASK_SIDE ** 2
const MODELS = {
  gpu: { url: engineUrl('models/background-gpu.onnx'), size: 88_117_930, engine: 'ort/ort-wasm-simd-threaded.asyncify' },
  cpu: { url: engineUrl('models/background-cpu.onnx'), size: 44_315_205, engine: 'ort/ort-wasm-simd-threaded' },
}
type Mode = keyof typeof MODELS
interface Model {
  find: (picture: ImageData) => Promise<Uint8Array<ArrayBuffer>>
}

let model: Promise<Model> | undefined

serve<CutoutTask, Cutout | undefined>(async ({ picture, gpu }, onProgress) => {
  model ??= loadModel(gpu, onProgress)
  const { find } = await model.catch((error: unknown) => {
    model = undefined
    throw error
  })
  if (!picture) return undefined
  const { bitmap } = await decode(picture.source)
  const mask = await find(squareOf(bitmap, MASK_SIDE))
  bitmap.close()
  return { mask, preview: await cutPreview(picture.preview, mask) }
})

async function cutPreview(preview: Blob, mask: Uint8Array): Promise<Blob> {
  const bitmap = await createImageBitmap(preview)
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.drawImage(bitmap, 0, 0)
  const picture = context.getImageData(0, 0, bitmap.width, bitmap.height)
  cutOut(picture, squareOf(bitmap, MASK_SIDE), mask)
  context.putImageData(picture, 0, 0)
  bitmap.close()
  return canvas.convertToBlob()
}

async function loadModel(gpu: boolean, onProgress: (progress: number) => void): Promise<Model> {
  if (gpu && (await hasGpu())) {
    try {
      const fast = await startModel('gpu', onProgress)
      // A driver may load the model and fail later, so it is tried once here.
      await fast.find(new ImageData(MASK_SIDE, MASK_SIDE))
      return fast
    } catch (error) {
      console.error(error)
    }
  }
  return startModel('cpu', onProgress)
}

async function hasGpu(): Promise<boolean> {
  const adapter = await navigator.gpu?.requestAdapter().catch(() => null)
  return adapter?.features.has('shader-f16') ?? false
}

async function startModel(mode: Mode, onProgress: (progress: number) => void): Promise<Model> {
  const { engine, ...file } = MODELS[mode]
  const [[data], ort] = await Promise.all([
    getEngineFiles([file], onProgress),
    mode === 'gpu' ? import('onnxruntime-web/webgpu') : import('onnxruntime-web/wasm'),
  ])
  ort.env.wasm.wasmPaths = { mjs: engineUrl(`${engine}.mjs`), wasm: engineUrl(`${engine}.wasm`) }
  ort.env.logLevel = 'error'
  const session: InferenceSession = await ort.InferenceSession.create(new Uint8Array(await data!.arrayBuffer()), { executionProviders: [mode === 'gpu' ? 'webgpu' : 'wasm'] })

  const find = async ({ data: pixels }: ImageData) => {
    // The model wants all the reds first, then the greens and then the blues.
    const input = new Float32Array(PIXELS * 3)
    for (let i = 0; i < PIXELS; i++) {
      input[i] = pixels[i * 4]! / 255
      input[PIXELS + i] = pixels[i * 4 + 1]! / 255
      input[PIXELS * 2 + i] = pixels[i * 4 + 2]! / 255
    }
    const tensor = new ort.Tensor('float32', input, [1, 3, MASK_SIDE, MASK_SIDE])
    const output = (await session.run({ [session.inputNames[0]!]: tensor }))[session.outputNames[0]!]!
    const alpha = (await output.getData()) as Float32Array
    const mask = Uint8Array.from(alpha, (value) => Math.min(Math.max(value, 0), 1) * 255)
    output.dispose()
    return mask
  }
  return { find }
}

import { aiCache, aiFiles } from './background-assets'

// The image worker is terminated after each file, releasing its WASM heap.
export async function removeBackground(
  bitmap: ImageBitmap,
  output: OffscreenCanvasRenderingContext2D,
) {
  const cache = await caches.open(aiCache)
  async function asset(key: keyof typeof aiFiles) {
    const response = await cache.match(aiFiles[key])
    if (!response) throw Error('Model belum lengkap. Unduh kembali aset AI.')
    return response.arrayBuffer()
  }
  const moduleUrl = async (key: 'runtime' | 'loader') =>
    URL.createObjectURL(
      new Blob([await asset(key)], { type: 'text/javascript' }),
    )
  const runtime = await moduleUrl('runtime')
  const ort = await import(/* @vite-ignore */ runtime)
  ort.env.wasm.numThreads = 1
  ort.env.wasm.proxy = false
  ort.env.wasm.wasmPaths = {
    mjs: await moduleUrl('loader'),
    wasm: URL.createObjectURL(
      new Blob([await asset('wasm')], { type: 'application/wasm' }),
    ),
  }
  const weights = await asset('model')
  const cpuSession = () =>
    ort.InferenceSession.create(weights, { executionProviders: ['wasm'] })
  const session =
    'gpu' in navigator
      ? await ort.InferenceSession.create(weights, {
          executionProviders: ['webgpu', 'wasm'],
        }).catch(cpuSession)
      : await cpuSession()
  const size = 320,
    plane = size * size
  const small = new OffscreenCanvas(size, size)
  const ctx = small.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0, size, size)
  const image = ctx.getImageData(0, 0, size, size)
  const tensor = new Float32Array(3 * plane)
  const mean = [0.485, 0.456, 0.406],
    std = [0.229, 0.224, 0.225]
  let peak = 1
  for (let i = 0; i < plane; i++)
    peak = Math.max(peak, ...image.data.subarray(4 * i, 4 * i + 3))
  for (let i = 0; i < plane; i++)
    for (let c = 0; c < 3; c++)
      tensor[c * plane + i] = (image.data[4 * i + c] / peak - mean[c]) / std[c]
  const feeds = {
    [session.inputNames[0]]: new ort.Tensor('float32', tensor, [
      1,
      3,
      size,
      size,
    ]),
  }
  let activeSession = session
  let result
  try {
    result = await activeSession.run(feeds, [activeSession.outputNames[0]])
  } catch (error) {
    if (!('gpu' in navigator)) throw error
    await activeSession.release()
    activeSession = await cpuSession()
    result = await activeSession.run(feeds, [activeSession.outputNames[0]])
  } finally {
    await activeSession.release()
  }
  const mask: Float32Array = result[session.outputNames[0]].data
  let low = Infinity,
    high = -Infinity
  for (const value of mask) {
    low = Math.min(low, value)
    high = Math.max(high, value)
  }
  for (let i = 0; i < plane; i++)
    image.data[4 * i + 3] = (255 * (mask[i] - low)) / (high - low || 1)
  ctx.putImageData(image, 0, 0)
  output.drawImage(bitmap, 0, 0)
  output.globalCompositeOperation = 'destination-in'
  output.drawImage(small, 0, 0, bitmap.width, bitmap.height)
}

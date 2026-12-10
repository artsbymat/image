const dist = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/'
export const aiFiles = {
  runtime: dist + 'ort.webgpu.min.mjs',
  loader: dist + 'ort-wasm-simd-threaded.jsep.mjs',
  wasm: dist + 'ort-wasm-simd-threaded.jsep.wasm',
  model: 'https://huggingface.co/tomjackson2023/rembg/resolve/main/u2netp.onnx',
}
export const aiCache = 'kisi-u2netp-ort122-v1'
export async function modelReady() {
  const cache = await caches.open(aiCache)
  return (
    await Promise.all(Object.values(aiFiles).map((url) => cache.match(url)))
  ).every(Boolean)
}
export async function downloadModel(progress: (message: string) => void) {
  const cache = await caches.open(aiCache)
  for (const [key, url] of Object.entries(aiFiles)) {
    if (await cache.match(url)) continue
    progress('Mengunduh ' + key + '…')
    const response = await fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    if (!response.ok)
      throw Error('Unduhan gagal. Periksa koneksi lalu coba lagi.')
    const bytes = await response.arrayBuffer()
    if (key === 'model') {
      const digest = Array.from(
        new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
        (b) => b.toString(16).padStart(2, '0'),
      ).join('')
      if (
        digest !==
        '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8'
      )
        throw Error('Versi model tidak sesuai.')
    }
    await cache.put(url, new Response(bytes))
  }
}

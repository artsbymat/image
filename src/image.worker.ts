import { geometry, type Settings, type Tool } from './engine'

self.onmessage = async ({
  data,
}: {
  data: { file: File; tool: Tool; s: Settings; type: string }
}) => {
  let bitmap: ImageBitmap | undefined
  try {
    const { file, tool, s, type } = data
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const { x, y, sw, sh, dw, dh } = geometry(
      tool,
      s,
      bitmap.width,
      bitmap.height,
    )
    const canvas = new OffscreenCanvas(dw, dh)
    const context = canvas.getContext('2d')
    if (!context) throw Error('Kanvas tidak tersedia di browser ini.')

    const mime = tool === 'convert' ? s.format : type
    if (mime === 'image/jpeg') {
      context.fillStyle = s.background
      context.fillRect(0, 0, dw, dh)
    }
    context.imageSmoothingQuality = 'high'
    if (tool === 'rotate') {
      context.translate(dw / 2, dh / 2)
      context.rotate((s.angle * Math.PI) / 180)
      context.drawImage(bitmap, -sw / 2, -sh / 2)
    } else {
      context.drawImage(bitmap, x, y, sw, sh, 0, 0, dw, dh)
    }

    const blob = await canvas.convertToBlob({
      type: mime,
      quality:
        tool === 'compress' || tool === 'convert' ? s.quality / 100 : 0.95,
    })
    if (blob.type !== mime)
      throw Error('Browser ini tidak mendukung format keluaran tersebut.')
    const original = tool === 'compress' && blob.size >= file.size
    self.postMessage({ blob: original ? file : blob, dw, dh, original })
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : 'Gagal memproses gambar.',
    })
  } finally {
    bitmap?.close()
  }
}

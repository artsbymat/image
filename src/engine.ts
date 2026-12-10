export const tools = {
  'remove-background': [
    'Remove Background',
    'Hapus latar gambar dengan AI lokal.',
    'Hapus latar',
  ],
  resize: ['Resize', 'Ubah lebar dan tinggi gambar.', 'Ubah ukuran'],
  crop: ['Crop', 'Potong area gambar yang Anda pilih.', 'Terapkan potongan'],
  compress: ['Compress', 'Perkecil ukuran file gambar.', 'Kompres gambar'],
  convert: ['Convert', 'Simpan gambar dalam format lain.', 'Konversi gambar'],
  rotate: [
    'Rotate',
    'Putar gambar sesuai orientasi yang diinginkan.',
    'Simpan gambar',
  ],
} as const
export type Tool = keyof typeof tools
export const defaults = {
  width: 600,
  height: 400,
  lock: true,
  axis: 'width',
  x: 0,
  y: 0,
  cw: 100,
  ch: 100,
  quality: 82,
  format: 'image/webp',
  background: '#ffffff',
  transparent: true,
  angle: 90,
}
export type Settings = typeof defaults
export function validateArea(width: number, height: number) {
  const limit = 100
  if (width * height > limit * 1_000_000)
    throw Error(
      `Gambar ${width} × ${height} px melebihi batas ${limit} megapiksel.`,
    )
}
export function geometry(t: Tool, s: Settings, w: number, h: number) {
  let x = 0,
    y = 0,
    sw = w,
    sh = h,
    dw = w,
    dh = h
  if (t === 'crop') {
    if (
      ![s.x, s.y, s.cw, s.ch].every(Number.isFinite) ||
      s.x < 0 ||
      s.y < 0 ||
      s.cw <= 0 ||
      s.ch <= 0 ||
      s.x + s.cw > 100.001 ||
      s.y + s.ch > 100.001
    )
      throw Error('Area potong harus berada di dalam gambar.')
    x = Math.min(w - 1, Math.round((w * s.x) / 100))
    y = Math.min(h - 1, Math.round((h * s.y) / 100))
    sw = dw = Math.max(1, Math.round((w * (s.x + s.cw)) / 100) - x)
    sh = dh = Math.max(1, Math.round((h * (s.y + s.ch)) / 100) - y)
  }
  if (t === 'resize') {
    dw =
      s.lock && s.axis === 'height'
        ? Math.max(1, Math.round((s.height * w) / h))
        : s.width
    dh =
      s.lock && s.axis === 'width'
        ? Math.max(1, Math.round((s.width * h) / w))
        : s.height
  }
  if (t === 'rotate' && s.angle % 180 !== 0) {
    dw = h
    dh = w
  }
  validateArea(dw, dh)
  if (![dw, dh].every((v) => Number.isInteger(v) && v > 0 && v <= 32767))
    throw Error('Gunakan dimensi positif dan maksimal 32767 px per sisi.')
  return { x, y, sw, sh, dw, dh }
}

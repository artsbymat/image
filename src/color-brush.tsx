import { useRef, useState, type PointerEvent } from 'react'

type Point = { x: number; y: number }
type Stroke = {
  color: string
  radius: number
  tolerance: number
  points: Point[]
}
type Props = {
  url: string
  mime: string
  quality: number
  background: string | null
  onSave: (blob: Blob) => void
}

function rgb(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
}

export function ColorBrush({ url, mime, quality, background, onSave }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const stroke = useRef<{ id: number; point: Point } | null>(null)
  const original = useRef<HTMLImageElement>(null)
  const history = useRef<Stroke[]>([])
  const [editing, edit] = useState(false)
  const [ready, setReady] = useState(false)
  const [sample, setSample] = useState('')
  const [locked, lock] = useState(false)
  const [radius, size] = useState(16)
  const [tolerance, toleranceTo] = useState(0)
  const [dirty, changed] = useState(false)
  const [saving, save] = useState(false)
  const [error, report] = useState('')

  function close() {
    stroke.current = null
    edit(false)
    setReady(false)
    setSample('')
    lock(false)
    history.current = []
    changed(false)
    report('')
  }
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const c = e.currentTarget,
      box = c.getBoundingClientRect()
    return {
      x: ((e.clientX - box.left) * c.width) / box.width,
      y: ((e.clientY - box.top) * c.height) / box.height,
    }
  }
  function paint(from: Point, to: Point, brush: Stroke) {
    const c = canvas.current!,
      ctx = c.getContext('2d')!
    const r = brush.radius
    const source = rgb(brush.color),
      target = background ? rgb(background) : [0, 0, 0]
    const steps = Math.max(
      1,
      Math.ceil((Math.hypot(to.x - from.x, to.y - from.y) / r) * 2),
    )
    let modified = false
    for (let j = 1; j <= steps; j++) {
      const x = from.x + ((to.x - from.x) * j) / steps,
        y = from.y + ((to.y - from.y) * j) / steps
      const left = Math.max(0, Math.floor(x - r)),
        top = Math.max(0, Math.floor(y - r))
      const w = Math.min(c.width, Math.ceil(x + r)) - left,
        h = Math.min(c.height, Math.ceil(y + r)) - top
      if (w <= 0 || h <= 0) continue
      const patch = ctx.getImageData(left, top, w, h),
        pixels = patch.data
      let touched = false
      for (let k = 0; k < pixels.length; k += 4) {
        if (
          !pixels[k + 3] ||
          (left + ((k / 4) % w) + 0.5 - x) ** 2 +
            (top + Math.floor(k / 4 / w) + 0.5 - y) ** 2 >
            r * r
        )
          continue
        if (
          source.some(
            (channel, n) => Math.abs(pixels[k + n] - channel) > brush.tolerance,
          )
        )
          continue
        pixels[k] = target[0]
        pixels[k + 1] = target[1]
        pixels[k + 2] = target[2]
        pixels[k + 3] = background ? 255 : 0
        touched = true
      }
      if (touched) {
        ctx.putImageData(patch, left, top)
        modified = true
      }
    }
    if (modified) changed(true)
  }
  function undo() {
    if (!history.current.length || !original.current || !canvas.current) return
    history.current.pop()
    const c = canvas.current,
      ctx = c.getContext('2d')!
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.drawImage(original.current, 0, 0)
    changed(false)
    for (const brush of history.current) {
      brush.points.forEach((point, index) =>
        paint(brush.points[Math.max(0, index - 1)], point, brush),
      )
    }
  }
  async function commit() {
    save(true)
    report('')
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.current!.toBlob(resolve, mime, quality / 100),
      )
      if (!blob || blob.type !== mime)
        throw Error('Browser gagal menyimpan format gambar ini.')
      onSave(blob)
      close()
    } catch (e) {
      report((e as Error).message)
    } finally {
      save(false)
    }
  }
  if (!editing)
    return <button onClick={() => edit(true)}>Bersihkan sisa latar</button>
  return (
    <section className="brush-editor">
      <h2>Kuas warna</h2>
      <p>
        {locked
          ? 'Sapukan kuas untuk menghapus warna yang dikunci.'
          : 'Sentuh sisa latar, lalu geser. Kuas hanya menghapus warna yang pertama disentuh dalam sapuan itu.'}
      </p>
      <img
        ref={original}
        hidden
        src={url}
        alt=""
        onError={() => report('Gambar gagal dimuat.')}
        onLoad={(e) => {
          const c = canvas.current
          if (!c) return
          const img = e.currentTarget
          c.width = img.naturalWidth
          c.height = img.naturalHeight
          const ctx = c.getContext('2d', { willReadFrequently: true })
          if (!ctx) {
            report('Kanvas tidak tersedia.')
            return
          }
          ctx.drawImage(img, 0, 0)
          setReady(true)
        }}
      />
      <canvas
        ref={canvas}
        aria-label="Area pipet dan kuas warna"
        onPointerDown={(e) => {
          if (!ready || saving || stroke.current || e.button !== 0) return
          const p = point(e),
            c = e.currentTarget
          let color = sample
          if (!locked || !sample) {
            const pixel = c
              .getContext('2d')!
              .getImageData(
                Math.min(c.width - 1, Math.max(0, Math.floor(p.x))),
                Math.min(c.height - 1, Math.max(0, Math.floor(p.y))),
                1,
                1,
              ).data
            if (!pixel[3]) {
              report('Pilih piksel yang masih berwarna.')
              return
            }
            report('')
            color =
              '#' +
              Array.from(pixel.slice(0, 3), (n) =>
                n.toString(16).padStart(2, '0'),
              ).join('')
            setSample(color)
          }
          c.setPointerCapture(e.pointerId)
          stroke.current = { id: e.pointerId, point: p }
          const brush = {
            color,
            radius: Math.max(
              1,
              (radius * c.width) / c.getBoundingClientRect().width,
            ),
            tolerance,
            points: [p],
          }
          history.current.push(brush)
          paint(p, p, brush)
        }}
        onPointerMove={(e) => {
          if (stroke.current?.id !== e.pointerId) return
          const p = point(e)
          const brush = history.current[history.current.length - 1]
          brush.points.push(p)
          paint(stroke.current.point, p, brush)
          stroke.current.point = p
        }}
        onLostPointerCapture={() => {
          stroke.current = null
        }}
      />
      <fieldset disabled={saving}>
        <button disabled={!dirty} onClick={undo}>
          Urungkan sapuan terakhir
        </button>
        <details>
          <summary>Pengaturan kuas</summary>
          <label>
            <input
              type="checkbox"
              checked={locked}
              disabled={!sample}
              onChange={(e) => lock(e.target.checked)}
            />{' '}
            Kunci warna untuk sapuan berikutnya
          </label>
          <label>
            Warna kuas
            <input
              type="color"
              value={sample || '#ffffff'}
              onChange={(e) => {
                setSample(e.target.value)
                lock(true)
              }}
            />
          </label>
          <label>
            Diameter kuas · {radius * 2} px
            <input
              type="range"
              min="2"
              max="48"
              value={radius}
              onChange={(e) => size(Number(e.target.value))}
            />
          </label>
          <label>
            Toleransi warna · {tolerance}
            <input
              type="range"
              min="0"
              max="80"
              value={tolerance}
              onChange={(e) => toleranceTo(Number(e.target.value))}
            />
          </label>
        </details>
        <button className="primary" disabled={!dirty} onClick={commit}>
          Simpan hasil
        </button>
        <button onClick={close}>Batalkan edit</button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </section>
  )
}

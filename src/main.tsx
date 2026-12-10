import { ColorBrush } from './color-brush'
import { modelReady, downloadModel } from './background-assets'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { zip } from 'fflate'
import { CropFrame } from './crop-frame'
import { defaults, geometry, validateArea, tools, type Tool } from './engine'
import './styles.css'
const root = import.meta.env.BASE_URL,
  logo = (name: string) => import.meta.env.BASE_URL + 'logos/' + name + '.svg'
const bytes = (n: number) =>
  n < 1000
    ? n + ' B'
    : n < 1e6
      ? (n / 1000).toFixed(1) + ' KB'
      : (n / 1e6).toFixed(2) + ' MB'
type Result = {
  url: string
  blob: Blob
  name: string
  dw: number
  dh: number
  original: boolean
}
type Item = {
  id: string
  file: File
  url: string
  w: number
  h: number
  type: string
  error?: string
  result?: Result
}
function BackgroundComparison({
  before,
  after,
  name,
}: {
  before: string
  after: string
  name: string
}) {
  const [split, setSplit] = useState(50)
  return (
    <figure>
      <div className="picture diff-picture">
        <img src={after} alt={'Sesudah: ' + name} />
        <img
          className="diff-before"
          src={before}
          alt={'Sebelum: ' + name}
          style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
        />
        <div
          aria-hidden="true"
          className="diff-line"
          style={{ left: split + '%' }}
        >
          <span>↔</span>
        </div>
        <input
          className="diff-control"
          aria-label="Bandingkan sebelum dan sesudah"
          aria-valuetext={split + '% gambar sebelum'}
          type="range"
          min="0"
          max="100"
          value={split}
          onChange={(e) => setSplit(Number(e.target.value))}
        />
      </div>
      <figcaption>Sebelum · Geser untuk membandingkan · Sesudah</figcaption>
    </figure>
  )
}

function Home() {
  return (
    <main>
      <h1>
        <img src={logo('image')} alt="" />
        Alat Gambar
      </h1>
      <p>File diproses di perangkat Anda.</p>
      <section className="cards">
        {Object.entries(tools).map(([key, [name, desc]]) => (
          <a className="card" key={key} href={root + key + '/'}>
            <h2>
              <img src={logo(key)} alt="" />
              {name} ↗
            </h2>
            {desc}
          </a>
        ))}
      </section>
    </main>
  )
}
function Editor({ tool }: { tool: Tool }) {
  const [items, list] = useState<Item[]>([]),
    [id, select] = useState(''),
    [s, settings] = useState(defaults),
    [busy, status] = useState(''),
    [msg, message] = useState('')
  const [aiReady, setAiReady] = useState(false)
  useEffect(() => {
    if (tool === 'remove-background')
      modelReady()
        .then(setAiReady)
        .catch(() =>
          message('Penyimpanan model memerlukan HTTPS dan cache browser.'),
        )
  }, [tool])
  async function prepareAI() {
    status('Menyiapkan model…')
    try {
      await downloadModel(status)
      setAiReady(await modelReady())
      message('')
    } catch (e) {
      message(e instanceof Error ? e.message : 'Unduhan gagal. Coba lagi.')
    } finally {
      status('')
    }
  }
  const worker = useRef<Worker | null>(null),
    generation = useRef(0),
    input = useRef<HTMLInputElement>(null)
  const active =
      items.find((i) => i.id === id) || items.find((i) => i.w) || items[0],
    results = items.flatMap((i) => (i.result ? [i.result] : []))
  const update = (patch: Partial<typeof defaults>) => {
    settings({ ...s, ...patch })
    list(
      items.map((i) => {
        if (i.result) URL.revokeObjectURL(i.result.url)
        return { ...i, result: undefined, error: i.w ? undefined : i.error }
      }),
    )
    message('')
  }
  async function add(files: File[]) {
    if (busy || !files.length) return
    status('Memeriksa gambar…')
    message('')
    for (const file of files) {
      const item: Item = {
        file,
        id: crypto.randomUUID(),
        url: URL.createObjectURL(file),
        w: 0,
        h: 0,
        type: '',
      }
      try {
        const b = new Uint8Array(await file.slice(0, 12).arrayBuffer()),
          sig = String.fromCharCode(...b)
        item.type =
          b[0] === 255 && b[1] === 216
            ? 'image/jpeg'
            : sig.slice(1, 4) === 'PNG'
              ? 'image/png'
              : sig.startsWith('RIFF') && sig.endsWith('WEBP')
                ? 'image/webp'
                : ''
        if (!item.type) throw Error('Pilih JPEG, PNG, atau WebP.')
        const img = new Image()
        img.src = item.url
        await img.decode()
        validateArea(img.naturalWidth, img.naturalHeight)
        item.w = img.naturalWidth
        item.h = img.naturalHeight
      } catch (e) {
        item.error =
          e instanceof DOMException
            ? 'Gambar tidak dapat dibaca.'
            : String((e as Error).message)
      }
      list((old) => [...old, item])
    }
    status('')
  }
  function cancel() {
    generation.current++
    worker.current?.terminate()
    worker.current = null
    status('')
    message('Proses dibatalkan. Hasil yang selesai tetap tersedia.')
  }
  useEffect(
    () => () => {
      worker.current?.terminate()
    },
    [],
  )
  async function run(batch: Item[]) {
    const token = ++generation.current
    message('')
    for (const [idx, i] of batch.entries()) {
      if (token !== generation.current) break
      status('Memproses ' + (idx + 1) + ' dari ' + batch.length + ' gambar…')
      try {
        const res = await new Promise<Omit<Result, 'url' | 'name'>>(
          (resolve, reject) => {
            const w = new Worker(
              new URL('./image.worker.ts', import.meta.url),
              {
                type: 'module',
              },
            )
            worker.current = w
            w.onmessage = (e) =>
              e.data.error ? reject(Error(e.data.error)) : resolve(e.data)
            w.onerror = () =>
              reject(
                Error('Pemrosesan gagal. Periksa memori dan dukungan browser.'),
              )
            w.postMessage({ file: i.file, tool, s, type: i.type })
          },
        )
        const name = res.original
          ? i.file.name
          : i.file.name.replace(/\.[^.]*$/, '') +
            '-' +
            tool +
            '.' +
            { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[
              res.blob.type as 'image/png' | 'image/jpeg' | 'image/webp'
            ]
        list((old) =>
          old.map((a) =>
            a.id === i.id
              ? {
                  ...a,
                  error: undefined,
                  result: { ...res, name, url: URL.createObjectURL(res.blob) },
                }
              : a,
          ),
        )
      } catch (e) {
        list((old) =>
          old.map((a) =>
            a.id === i.id ? { ...a, error: (e as Error).message } : a,
          ),
        )
      } finally {
        worker.current?.terminate()
        worker.current = null
      }
    }
    if (token === generation.current) status('')
  }
  async function archive() {
    status('Menyiapkan ZIP…')
    try {
      const files: Record<string, Uint8Array> = Object.create(null)
      for (const r of results) {
        let name = r.name.replace(/[/\\]/g, '_'),
          n = 1
        while (name in files) name = ++n + '-' + r.name.replace(/[/\\]/g, '_')
        files[name] = new Uint8Array(await r.blob.arrayBuffer())
      }
      const data = await new Promise<Uint8Array>((ok, fail) =>
        zip(files, { level: 0 }, (e, b) => (e ? fail(e) : ok(b))),
      )
      const url = URL.createObjectURL(
        new Blob([new Uint8Array(data)], { type: 'application/zip' }),
      )
      const a = document.createElement('a')
      a.href = url
      a.download = 'gambar-hasil.zip'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch {
      message('ZIP gagal dibuat. Unduh hasil secara individual.')
    } finally {
      status('')
    }
  }
  let invalid = '',
    dims: ReturnType<typeof geometry> | undefined
  if (active?.w)
    try {
      dims = geometry(tool, s, active.w, active.h)
    } catch (e) {
      invalid = (e as Error).message
    }
  const pending = items.filter((i) => i.w && !i.result)
  function number(
    k: 'width' | 'height' | 'x' | 'y' | 'cw' | 'ch',
    label: string,
  ) {
    return (
      <label>
        {label}
        <input
          type="number"
          value={
            k === 'width' && s.lock && s.axis === 'height'
              ? (dims?.dw ?? s.width)
              : k === 'height' && s.lock && s.axis === 'width'
                ? (dims?.dh ?? s.height)
                : s[k]
          }
          onChange={(e) =>
            update({
              [k]: Number(e.target.value),
              ...(['width', 'height'].includes(k) ? { axis: k } : {}),
            })
          }
        />
      </label>
    )
  }
  return (
    <main>
      <a href={root}>← Semua alat gambar</a>
      <h1>
        <img src={logo(tool)} alt="" />
        {tools[tool][0]}
      </h1>
      <p>{tools[tool][1]}</p>
      {tool === 'remove-background' && (
        <section>
          <h2>Model penghapus latar</h2>
          <p>
            {aiReady
              ? 'Model siap digunakan offline.'
              : 'Unduh model dan mesin AI satu kali saat online.'}
          </p>
          {!aiReady && (
            <button disabled={!!busy} onClick={prepareAI}>
              Unduh model
            </button>
          )}
        </section>
      )}
      <div
        className="drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          void add(Array.from(e.dataTransfer.files))
        }}
      >
        Seret gambar JPEG, PNG, atau WebP ke sini.{' '}
        <button disabled={!!busy} onClick={() => input.current?.click()}>
          {items.length ? 'Tambah gambar' : 'Pilih gambar'}
        </button>
        <input
          hidden
          multiple
          accept="image/jpeg,image/png,image/webp"
          type="file"
          ref={input}
          onChange={(e) => {
            void add(Array.from(e.target.files || []))
            e.target.value = ''
          }}
        />
      </div>
      {items.length > 0 && (
        <div className="workspace">
          <section>
            <h2>Pratinjau</h2>
            {active?.w ? (
              <div className="stage">
                {tool === 'remove-background' && active.result ? (
                  <BackgroundComparison
                    key={active.id}
                    before={active.url}
                    after={active.result.url}
                    name={active.file.name}
                  />
                ) : tool === 'crop' ? (
                  <CropFrame
                    key={active.id}
                    src={active.url}
                    name={active.file.name}
                    area={s}
                    disabled={!!busy}
                    onChange={update}
                  />
                ) : (
                  <div
                    className="picture"
                    style={{
                      backgroundColor:
                        tool === 'convert' && s.format === 'image/jpeg'
                          ? s.background
                          : undefined,
                    }}
                  >
                    <img
                      draggable={false}
                      src={active.result?.url || active.url}
                      alt={active.file.name}
                      style={{
                        transform:
                          tool === 'rotate' && !active.result
                            ? 'rotate(' + s.angle + 'deg)'
                            : undefined,
                      }}
                    />
                  </div>
                )}
              </div>
            ) : (
              <p>Pratinjau tidak tersedia.</p>
            )}
            {tool === 'remove-background' && active?.result && !busy && (
              <ColorBrush
                key={active.result.url}
                url={active.result.url}
                mime={active.result.blob.type}
                quality={s.quality}
                background={s.transparent ? null : s.background}
                onSave={(blob) => {
                  const previous = active.result!
                  const result = {
                    ...previous,
                    blob,
                    url: URL.createObjectURL(blob),
                  }
                  list((old) =>
                    old.map((item) =>
                      item.id === active.id && item.result === previous
                        ? { ...item, result }
                        : item,
                    ),
                  )
                  URL.revokeObjectURL(previous.url)
                }}
              />
            )}
            <h2>Antrean gambar ({items.length})</h2>
            {items.map((i) => (
              <div className="row" key={i.id}>
                <button
                  aria-pressed={active === i}
                  onClick={() => select(i.id)}
                >
                  {i.file.name}
                </button>
                <small>
                  {i.w ? i.w + ' × ' + i.h + ' px · ' : ''}
                  {bytes(i.file.size)} ·{' '}
                  {i.error || (i.result ? 'Selesai' : 'Siap')}
                </small>
                <button
                  disabled={!!busy}
                  onClick={() => {
                    URL.revokeObjectURL(i.url)
                    if (i.result) URL.revokeObjectURL(i.result.url)
                    list(items.filter((a) => a !== i))
                  }}
                >
                  Hapus
                </button>
                {i.error && i.w > 0 && (
                  <button disabled={!!busy} onClick={() => run([i])}>
                    Coba lagi
                  </button>
                )}
              </div>
            ))}
          </section>
          <aside>
            <fieldset disabled={!!busy}>
              <legend>Pengaturan</legend>
              {tool === 'resize' && (
                <>
                  {number('width', 'Lebar (px)')}
                  {number('height', 'Tinggi (px)')}
                  <label>
                    <input
                      type="checkbox"
                      checked={s.lock}
                      onChange={(e) => update({ lock: e.target.checked })}
                    />{' '}
                    Kunci rasio aspek
                  </label>
                </>
              )}
              {tool === 'crop' && (
                <>
                  <p>
                    Geser bagian tengah untuk memindahkan bingkai. Tarik sudut
                    untuk mengubah ukurannya.
                  </p>
                  <label>
                    Rasio{' '}
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const ratio = Number(e.target.value)
                        if (ratio && active?.w) {
                          const cw = Math.min(
                            100,
                            (100 * ratio * active.h) / active.w,
                          )
                          update({
                            x: 0,
                            y: 0,
                            cw,
                            ch: (cw * active.w) / active.h / ratio,
                          })
                        }
                        e.target.value = ''
                      }}
                    >
                      <option value="">Bebas</option>
                      {[
                        ['1:1', 1],
                        ['4:3', 4 / 3],
                        ['16:9', 16 / 9],
                      ].map(([a, b]) => (
                        <option key={a} value={b}>
                          {a}
                        </option>
                      ))}
                    </select>
                  </label>
                  {number('x', 'Kiri (%)')}
                  {number('y', 'Atas (%)')}
                  {number('cw', 'Lebar (%)')}
                  {number('ch', 'Tinggi (%)')}
                  <button
                    onClick={() => update({ x: 0, y: 0, cw: 100, ch: 100 })}
                  >
                    Atur ulang
                  </button>
                </>
              )}
              {tool === 'rotate' && (
                <>
                  <p>Rotasi {s.angle}°</p>
                  {[-90, 90, 180].map((a) => (
                    <button
                      key={a}
                      onClick={() =>
                        update({ angle: (s.angle + a + 360) % 360 })
                      }
                    >
                      {a === -90
                        ? 'Kiri 90°'
                        : a === 90
                          ? 'Kanan 90°'
                          : 'Putar 180°'}
                    </button>
                  ))}
                </>
              )}
              {tool === 'remove-background' && (
                <>
                  <label>
                    Latar hasil
                    <select
                      value={s.transparent ? 'transparent' : 'solid'}
                      onChange={(e) =>
                        update({
                          transparent: e.target.value === 'transparent',
                        })
                      }
                    >
                      <option value="transparent">Transparan</option>
                      <option value="solid">Warna solid</option>
                    </select>
                  </label>
                  {!s.transparent && (
                    <label>
                      Warna latar
                      <input
                        type="color"
                        value={s.background}
                        onChange={(e) => update({ background: e.target.value })}
                      />
                    </label>
                  )}
                  <label>
                    Format keluaran
                    <select
                      value={s.format}
                      onChange={(e) => update({ format: e.target.value })}
                    >
                      <option value="image/webp">WebP</option>
                      <option value="image/png">PNG (lossless)</option>
                    </select>
                  </label>
                </>
              )}
              {tool === 'convert' && (
                <>
                  <label>
                    Format keluaran
                    <select
                      value={s.format}
                      onChange={(e) => update({ format: e.target.value })}
                    >
                      {['jpeg', 'png', 'webp'].map((f) => (
                        <option key={f} value={'image/' + f}>
                          {f.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </label>
                  {s.format === 'image/jpeg' && (
                    <label>
                      Warna pengganti transparansi
                      <input
                        type="color"
                        value={s.background}
                        onChange={(e) => update({ background: e.target.value })}
                      />
                    </label>
                  )}
                </>
              )}
              {((tool === 'compress' &&
                items.some(
                  (item) =>
                    item.type === 'image/jpeg' || item.type === 'image/webp',
                )) ||
                ((tool === 'convert' || tool === 'remove-background') &&
                  s.format !== 'image/png')) && (
                <label>
                  {tool === 'remove-background'
                    ? 'Kualitas WebP'
                    : 'Kualitas JPEG / WebP'}{' '}
                  · {s.quality}%
                  <input
                    type="range"
                    min="1"
                    max="100"
                    value={s.quality}
                    onChange={(e) =>
                      update({ quality: Number(e.target.value) })
                    }
                  />
                </label>
              )}
              {invalid ? (
                <p role="alert">{invalid}</p>
              ) : (
                dims && (
                  <p>
                    {dims.dw} × {dims.dh} px
                  </p>
                )
              )}
              <small>Pengaturan berlaku untuk semua gambar.</small>
              <button
                className="primary"
                disabled={
                  !pending.length ||
                  !!invalid ||
                  (tool === 'remove-background' && !aiReady)
                }
                onClick={() => run(pending)}
              >
                {tools[tool][2]}
              </button>
            </fieldset>
          </aside>
        </div>
      )}
      <p role="status">{busy || msg}</p>
      {busy.startsWith('Memproses') && (
        <button onClick={cancel}>Batalkan</button>
      )}
      {results.length > 0 && (
        <section>
          <h2>
            Hasil · {results.length} berhasil ·{' '}
            {items.filter((i) => i.error).length} gagal
          </h2>
          {items.map(
            (i) =>
              i.result && (
                <div className="row" key={i.id}>
                  <strong>{i.result.name}</strong>
                  <small>
                    {i.result.dw} × {i.result.dh} px · {bytes(i.file.size)} →{' '}
                    {bytes(i.result.blob.size)}{' '}
                    {tool === 'compress' &&
                      (i.result.original
                        ? '· Ukuran tidak berkurang'
                        : '· Hemat ' +
                          Math.round(
                            100 * (1 - i.result.blob.size / i.file.size),
                          ) +
                          '%')}
                  </small>
                  <a download={i.result.name} href={i.result.url}>
                    {i.result.original ? 'Unduh file asli' : 'Unduh gambar'}
                  </a>
                </div>
              ),
          )}
          <button disabled={!!busy} className="primary" onClick={archive}>
            Unduh semua (ZIP)
          </button>
        </section>
      )}
    </main>
  )
}
const slug = location.pathname.split('/').filter(Boolean).pop() || ''
createRoot(document.getElementById('root')!).render(
  Object.hasOwn(tools, slug) ? <Editor tool={slug as Tool} /> : <Home />,
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker
    .register(root + 'sw.js')
    .catch((error: unknown) => {
      console.warn('Cache offline Alat Gambar tidak dapat disiapkan.', error)
    })
}

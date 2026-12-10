import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { relative, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tools } from '../src/engine.ts'

const output = new URL('../dist/', import.meta.url)
const base = '/image/'
const template = await readFile(new URL('index.html', output), 'utf8')
const origin = process.env.SITE_ORIGIN ? new URL(process.env.SITE_ORIGIN) : null
if (
  origin &&
  (origin.protocol !== 'https:' || origin.href !== origin.origin + '/')
) {
  throw Error('SITE_ORIGIN harus berupa origin HTTPS tanpa path.')
}
const escape = (value) =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char],
  )
const pages = [
  {
    slug: '',
    name: 'Alat Gambar',
    description:
      'Ubah ukuran, potong, kompres, konversi, dan putar gambar JPEG, PNG, dan WebP langsung di browser.',
  },
  ...Object.entries(tools).map(([slug, [name, description]]) => ({
    slug: slug + '/',
    name: name + ' Gambar',
    description: description + ' Proses JPEG, PNG, dan WebP di perangkat Anda.',
  })),
]
const links = pages
  .map(
    ({ slug, name }) => `<li><a href="${base + slug}">${escape(name)}</a></li>`,
  )
  .join('')
for (const { slug, name, description } of pages) {
  const title = escape(
    slug ? name + ' | Alat Gambar' : 'Alat Gambar Online | JPEG, PNG, dan WebP',
  )
  const detail = escape(description)
  const url = origin ? escape(new URL(base + slug, origin).href) : null
  const metadata = [
    `<title>${title}</title>`,
    `<meta name="description" content="${detail}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${detail}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:locale" content="id_ID">',
    '<meta name="twitter:card" content="summary">',
    ...(url
      ? [
          `<link rel="canonical" href="${url}">`,
          `<meta property="og:url" content="${url}">`,
          `<meta property="og:image" content="${escape(new URL(base + 'icons/icon-512.png', origin).href)}">`,
        ]
      : []),
  ].join('\n    ')
  const html = template
    .replace(/<title>.*?<\/title>/, () => metadata)
    .replace(
      '<div id="root"></div>',
      () =>
        `<div id="root"><main><h1>${escape(name)}</h1><p>${detail}</p><nav><ul>${links}</ul></nav></main></div>`,
    )
  const dir = new URL(slug, output)
  await mkdir(dir, { recursive: true })
  await writeFile(new URL('index.html', dir), html)
}

if (origin) {
  const urls = pages
    .map(
      ({ slug }) =>
        `<url><loc>${escape(new URL(base + slug, origin).href)}</loc></url>`,
    )
    .join('\n')
  await writeFile(
    new URL('sitemap.xml', output),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
  )
}

const files = (await readdir(output, { recursive: true, withFileTypes: true }))
  .filter(
    (file) => file.isFile() && !['sitemap.xml', 'sw.js'].includes(file.name),
  )
  .map((file) =>
    relative(
      fileURLToPath(output),
      join(file.parentPath, file.name),
    ).replaceAll('\\', '/'),
  )
  .sort()
const worker = await readFile(
  new URL('sw-template.js', import.meta.url),
  'utf8',
)
const version = createHash('sha256').update(worker)
for (const file of files)
  version.update(file).update(await readFile(new URL(file, output)))
await writeFile(
  new URL('sw.js', output),
  worker
    .replace(
      "'__CACHE__'",
      JSON.stringify('alat-gambar-' + version.digest('hex').slice(0, 16)),
    )
    .replace("'__ASSETS__'", JSON.stringify(files.map((file) => base + file))),
)

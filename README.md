# Alat Gambar

Jalankan dari folder ini dengan Node.js 22.18+ (seri 22) atau 24+.

```sh
npm ci
npm run dev
```

- `npm run check` menjalankan ESLint, pemeriksaan format, TypeScript, dan build.
- `npm run format` merapikan file dengan Prettier.
- `npm run preview` membuka hasil build.

Konfigurasi shadcn memakai registry Neobrutalism, dengan token teal di
`src/styles.css`. Lihat [PRD](../PRD-image.md) dan [desain](../DESIGN.md).

Rute utama adalah `/`. Kelima alat memakai `OffscreenCanvas` di Web Worker.
JPEG, PNG, dan WebP diproses di perangkat. Browser harus mendukung format
keluaran yang dipilih. Pengaturan kualitas berlaku untuk JPEG dan WebP.
Arsip ZIP dibuat di perangkat dengan `fflate`.

## Publikasi

```sh
SITE_ORIGIN=https://domain-anda.example npm run build
```

Sajikan isi `dist/` di root domain melalui HTTPS. Di Vercel, gunakan
`frontend/image` sebagai Root Directory dan `dist` sebagai Output Directory. Aktifkan penyajian
`index.html` untuk direktori agar setiap URL alat membuka halaman HTML yang
sesuai. `SITE_ORIGIN` berisi origin produksi tanpa path. Jika variabel
dikosongkan, build tidak menambahkan canonical dan sitemap.

Tambahkan `Sitemap: https://domain-anda.example/sitemap.xml` ke
`robots.txt` di root domain. Jika aplikasi PDF berbagi domain, tambahkan baris
ini ke file yang sudah ada.

Gunakan `Cache-Control: no-cache` untuk `sw.js` dan HTML agar rilis baru
terdeteksi. File dengan hash di `assets/` bisa memakai cache jangka panjang.
Service worker menyimpan halaman, ikon, dan aset build untuk akses offline
setelah cache selesai disiapkan. File gambar pengguna tidak disimpan dalam
cache service worker.

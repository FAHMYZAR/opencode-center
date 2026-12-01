# OpenCode Center

Dashboard web untuk mengelola [OpenCode](https://opencode.ai) v2 dari browser, terutama dari HP: pantau status server di halaman **Status**, lalu bekerja dengan agent-nya di halaman **Work**. Semua panggilan ke OpenCode lewat proxy di server dashboard, jadi browser tidak pernah bicara langsung ke server OpenCode dan kredensial OpenCode tidak pernah sampai ke browser.

## Tampilan

- **Status**: monitoring gaya uptime monitor. Versi OpenCode, jumlah sesi tersimpan (Saved), latensi pengecekan terakhir (Last Respons), dan status kesehatan server. Data asli dari server, disegarkan otomatis tiap 10 detik.
- **Work**: chat dengan agent OpenCode. Percakapan streaming lengkap dengan timeline tool, daftar sesi di sidebar yang bisa diseret, pencarian sesi, dan tombol sesi baru melayang.
- **Settings**: kelola remote OpenCode (lihat bagian Multi-Remote).
- **Login**: proteksi password dengan cookie bertanda tangan HMAC (httpOnly), rate limit percobaan login, dan security header.

Di bawah composer Work tertulis **OpenCode-Center V1.0.0**.

## Fitur Work

- **Sesi baru wajib pilih folder.** Membuat sesi baru membuka pemilih folder (FolderPicker): jelajahi subfolder, buat folder baru, dan sesi langsung dibuat di folder itu. Path proyek sesi tampil di header Work dan di daftar sesi. Mengirim pesan pertama tanpa sesi aktif juga membuka pemilih folder dulu.
- **RequestDock.** Kalau agent berhenti menunggu jawaban, kartu permintaan muncul di atas composer: form dari tool `question` diisi per field seperti wizard, dan kartu permission menyediakan pilihan Sekali / Selalu / Tolak lengkap dengan pratinjau diff. Selama putaran berjalan, tombol kirim berubah menjadi tombol Stop (interrupt).
- **Real-time.** Event dari OpenCode diteruskan ke browser lewat relay SSE, jadi status putaran dan kartu form/permission muncul seketika. Polling berkala tetap jalan sebagai cadangan, dan sinkronisasi penuh terjadi setiap stream tersambung.
- **Paginasi pesan.** Riwayat sesi dimuat 30 pesan pertama; pesan lama dimuat per halaman (80 pesan) lewat tombol muat pesan lama. Pesan `compaction` tampil sebagai pemisah "Konteks diringkas".
- **Slash command.** Mengetik `/` di composer membuka daftar command dari server OpenCode (antara lain `/init`, `/review`, `/goal`, `/automation`), ditambah `/compact` lokal untuk meringkas konteks sesi.
- **Lampiran.** ocku tidak membatasi jumlah lampiran. Batasnya ada di server OpenCode sendiri: lampiran inline maksimal 20 MiB per file (20.971.520 byte). File yang lebih besar diunggah ke folder sesi di disk server (`<folder sesi>/.ocku-uploads/`) dan dirujuk lewat path-nya di dalam prompt, jadi agent membacanya langsung dari disk. Unggahan ke disk hanya untuk remote lokal.

## Multi-Remote

Satu dashboard bisa mengendalikan beberapa server OpenCode:

- Remote bawaan bernama **local** (server OpenCode di mesin yang sama dengan dashboard) dan tidak bisa dihapus.
- Tambah remote dengan tiga cara: **scan QR** pairing dari kamera, **tempel link pairing**, atau **manual** (URL + password, dites dulu sebelum disimpan).
- Pairing mengikuti kontrak OpenCode: jalankan `opencode pair --url <origin>` di mesin target, dapatkan link `<origin>/auth/connect/<kode>` yang sekali pakai, dan token dari link itu dipakai sebagai password Basic dengan format `opencode:<token>` (bukan Bearer).
- Registry remote disimpan di server (`data/remotes.json`, izin file 0600). Kredensial tidak pernah dikirim ke browser.
- Remote aktif dipilih per browser (cookie httpOnly), dan sesi Work yang terbuka diingat per remote.

## Prasyarat

- [Node.js](https://nodejs.org) 22+
- [OpenCode](https://opencode.ai) v2.x, dijalankan sebagai server:

```bash
OPENCODE_PASSWORD=<password-server> opencode serve --port 4096
```

Kalau `OPENCODE_PASSWORD` tidak diatur, server membuat password sendiri dan mencetaknya ke log startup (`server password ...`). Password itu yang dipakai dashboard untuk auth Basic ke API OpenCode.

## Instalasi

```bash
git clone <url-repo> opencode-center
cd opencode-center
npm install
cp .env.example .env   # lalu isi nilainya
npm run build
npm start
```

Buka [http://localhost:3000](http://localhost:3000) di browser. Port bisa diganti lewat env `PORT`.

## Konfigurasi

Semua konfigurasi via env vars (lihat `.env.example`):

| Variabel | Fungsi | Default |
|---|---|---|
| `OPENCODE_BASE_URL` | URL server OpenCode | `http://127.0.0.1:4096` |
| `OPENCODE_PASSWORD` | Password server OpenCode untuk auth API | (kosong) |
| `ADMIN_PASSWORD` | Password login dashboard | wajib diatur di production |
| `AUTH_SECRET` | Secret penanda tangan cookie auth | wajib diatur di production |

**Fail-closed:** di production (`NODE_ENV=production`), aplikasi menolak jalan kalau `ADMIN_PASSWORD` atau `AUTH_SECRET` belum diatur atau masih sama dengan default yang terbit di repo ini. Tidak ada kredensial bawaan yang bisa dipakai masuk.

## Penggunaan

### 1. Login

Buka dashboard, masukkan `ADMIN_PASSWORD`. Setelah 5 kali gagal dari satu IP, percobaan berikutnya diblokir selama 5 menit.

### 2. Status

Tab **Status** menampilkan data asli dari server OpenCode: versi, latensi pengecekan terakhir, jumlah sesi tersimpan, dan status kesehatan. Kalau OpenCode mati atau password API salah, panel menampilkan pesan errornya, bukan status palsu.

### 3. Work

Tab **Work**: pilih sesi di sidebar atau buat sesi baru (wajib pilih folder dulu), lalu kirim pesan ke agent. Jawaban agent, pemakaian tool, kartu form dan permission, semuanya tampil langsung di thread. File bisa dilampirkan lewat tombol klip; file besar otomatis diunggah ke folder sesi.

## Struktur Proyek

```
opencode-center/
├── src/
│   ├── app/
│   │   ├── page.tsx              # Dashboard (Status, Work, Settings)
│   │   ├── login/page.tsx        # Halaman login
│   │   ├── layout.tsx            # Root layout + font (next/font)
│   │   ├── globals.css           # Tailwind v4
│   │   └── api/
│   │       ├── login/route.ts    # POST /api/login (rate limited)
│   │       ├── logout/route.ts   # POST /api/logout
│   │       ├── remotes/          # Registry remote + pairing + remote aktif
│   │       └── opencode/
│   │           ├── health/route.ts    # GET laporan kesehatan OpenCode
│   │           ├── sessions/route.ts  # Daftar, buat, dan hapus sesi
│   │           ├── messages/route.ts  # Riwayat pesan (paginasi cursor)
│   │           ├── prompt/route.ts    # Kirim prompt + lampiran
│   │           ├── upload/route.ts    # Unggah file besar ke folder sesi
│   │           ├── commands/route.ts  # Daftar slash command
│   │           ├── requests/route.ts  # Form (question) + permission
│   │           ├── interrupt/route.ts # Stop putaran berjalan
│   │           ├── folders/route.ts   # Jelajah + buat folder sesi
│   │           └── events/route.ts    # Relay SSE event OpenCode
│   ├── components/
│   │   ├── layout/               # NavHeader (pill Status | Work)
│   │   ├── status/               # Kartu monitoring
│   │   ├── work/                 # Thread, composer, sidebar sesi, RequestDock, FolderPicker
│   │   └── settings/             # Kelola remote
│   ├── hooks/                    # useHealth, polling, SSE
│   ├── lib/
│   │   ├── env.ts                # Akses env terpusat, fail-closed
│   │   └── auth.ts               # HMAC sign/verify cookie, cek password
│   ├── server/
│   │   ├── opencode/OpenCodeClient.ts  # Client API OpenCode v2
│   │   ├── remotes/RemoteStore.ts      # Registry remote (data/remotes.json)
│   │   └── security/rate-limit.ts      # Rate limiter login
│   └── proxy.ts                  # Auth guard halaman
├── data/                         # Registry remote (0600, tidak ikut git)
├── next.config.ts                # Termasuk security headers
└── package.json
```

## Deploy

### Self-hosted

```bash
npm run build
npm start
```

Atau pakai PM2 dengan `ecosystem.config.cjs` sebagai titik awal (sesuaikan `cwd` dengan lokasi clone kamu). Dashboard dan `opencode serve` idealnya di mesin yang sama atau satu jaringan privat. Jalur ini yang didukung penuh: registry remote dan file unggahan butuh filesystem persisten di server.

### Cloudflare Tunnel (opsional)

Arahkan tunnel ke port dashboard (3000), **bukan** ke port OpenCode:

```yaml
ingress:
  - hostname: <domain-mu>
    service: http://127.0.0.1:3000
  - service: http_status:404
```

Jangan pernah mengekspos port OpenCode (4096) langsung ke internet. API OpenCode bisa menjalankan perintah di mesinnya; satu-satunya pintu masuk publik harus dashboard yang sudah ber-login ini.

## Dependencies

| Package | Fungsi |
|---|---|
| `next` 16.4.6 | Framework web (App Router) |
| `react` 19.3.0 | Library UI |
| `tailwindcss` 4.3.3 | Styling utility |
| `lucide-react` 1.84 | Ikon SVG |

## Lisensi

MIT

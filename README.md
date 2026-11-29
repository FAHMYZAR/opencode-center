# OpenCode Center

Dashboard web untuk mengelola [OpenCode](https://opencode.ai) MCP dari browser. Pantau server, jalankan perintah, dan periksa website untuk masalah AI look — semuanya dalam satu dashboard.

## Tampilan

- **Status** — monitoring real-time 3 MCP server (Playwright, NightMarquee, A11y)
- **Terminal** — jalankan perintah OpenCode langsung dari browser
- **AI Check** — deteksi website yang terlihat seperti hasil AI generatif
- **Accessibility** — test WCAG Level AA
- **3D Background** — partikel Three.js interaktif
- **Login** — proteksi password (httpOnly signed cookie)

## Prerequisites

- [Node.js](https://nodejs.org) 22+
- [OpenCode](https://opencode.ai) v2.x (diinstal dan jalan di server)

## Instalasi

```bash
# Clone
git clone <url-repo> opencode-center
cd opencode-center

# Install dependencies
npm install

# Jalankan
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000) di browser.

## Konfigurasi

### URL OpenCode Server

Edit `src/lib/config.ts`:

```ts
export const OPENCODE_BASE_URL = 'https://bexx.my.id:49374';
```

Ganti dengan URL server OpenCode kamu. Default: `https://bexx.my.id:49374`.

### Password Login

Password default: `koriyahmantep`.

Ganti via env var:

```bash
# .env
ADMIN_PASSWORD=secret-password-anda
```

### Auth Secret

Secret untuk sign cookie auth di `src/lib/auth.ts`. Ganti di produksi:

```bash
# .env
AUTH_SECRET=secret-acak-yang-panjang
```

### Cloudflare Tunnel

Untuk akses via domain (bukan localhost), setup:

```yaml
# /root/.cloudflared/config.yml
tunnel: 2feba8e5-3fa7-41f3-b686-08ac96a983e6
credentials-file: /root/.cloudflared/2feba8e5-3fa7-41f3-b686-08ac96a983e6.json

ingress:
  - hostname: bexx.my.id
    service: http://127.0.0.1:49374
  - service: http_status:404
```

```bash
cloudflared tunnel run bexx-web
```

## Penggunaan

### 1. Login

Buka `https://bexx.my.id` (atau localhost) → masukkan password → masuk.

### 2. Status

Tab **Status** menampilkan:
- 3 MCP server (Playwright, NightMarquee, A11y) — status connected/pending
- 4 feature cards (Monitoring, Terminal, Cek AI Look, A11y)
- Stats bar (3 MCP servers, 40+ tools, 3 browsers, Live)

### 3. Terminal

Tab **Terminal** — ketik perintah OpenCode, execute, lihat output:

```
$ opencode run "refactor this function"
> Output dari OpenCode...
```

### 4. Cek AI Look

Tab **AI Check** → masukkan URL website → klik "Cek Sekarang":
- Hijau = tidak ada indikasi AI
- Merah = list masalah AI look terdeteksi

### 5. Accessibility

Tab **AI Check** → bagian A11y → masukkan URL → "Test WCAG":
- Hijau = lolos WCAG 2.1 AA
- Kuning/merah = list violations

## Struktur Proyek

```
opencode-center/
├── src/
│   ├── app/
│   │   ├── page.tsx          # Dashboard utama (Status, Terminal, AI Check)
│   │   ├── login/page.tsx    # Halaman login
│   │   ├── layout.tsx        # Root layout + font
│   │   ├── globals.css       # Tailwind + 3D CSS animations
│   │   ├── NavHeader.tsx     # Navbar sticky + tab + logout
│   │   ├── ThreeBackground.tsx # 3D particle background (Three.js)
│   │   ├── StatsBar.tsx      # Stats row (MCP servers, tools, browsers, status)
│   │   ├── FeatureCard.tsx   # Feature card (Monitoring, Terminal, AI, A11y)
│   │   ├── ServerCard.tsx    # Server status card (Playwright, NightMarquee, A11y)
│   │   ├── TerminalPanel.tsx # Terminal interaktif (input + output)
│   │   ├── AIChecker.tsx     # Cek AI look (URL form + hasil)
│   │   ├── A11yTester.tsx    # Test a11y WCAG (URL form + violations)
│   │   └── api/
│   │       ├── login/route.ts   # POST /api/login (verifikasi password, set cookie)
│   │       └── logout/route.ts  # POST /api/logout (clear cookie)
│   │   └── proxy.ts            # Auth guard (redirect / → /login kalau belum login)
│   └── lib/
│       ├── config.ts         # OPENCODE_BASE_URL, opencodeUrl()
│       └── auth.ts           # HMAC sign/verify cookie, AUTH_SECRET
├── next.config.ts
├── package.json
└── tsconfig.json
```

## Deploy

### Vercel

```bash
npm run build
npx vercel
```

Set env vars di Vercel:
- `OPENCODE_BASE_URL` = URL server OpenCode kamu
- `ADMIN_PASSWORD` = password login
- `AUTH_SECRET` = secret acak

### Self-hosted

```bash
npm run build
npm start
```

## Dependencies

| Package | Fungsi |
|---|---|
| `next` 16.4.6 | Framework web (App Router) |
| `three` 0.187 | 3D particle background |
| `framer-motion` 14.14 | Animasi transisi |
| `lucide-react` 1.84 | Ikon SVG |
| `tailwindcss` 4.3.3 | Styling utility |
| `playwright` 1.65 | MCP server (bukan untuk web, tapi di dependencies) |

## Catatan

- OpenCode server harus berjalan di port `49374` (atau set `OPENCODE_BASE_URL` sesuai).
- OpenCode butuh auth: `opencode auth list` untuk cek, atau `opencode service status`.
- Kalau pakai Cloudflare tunnel, pastikan tunnel register ke Cloudflare (QUIC protocol).

## Lisensi

MIT

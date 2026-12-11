# BUILD REPORT — Tokenized-Asset Premium Tracker (Trading track)

**Ke koordinator.** Bahasa Indonesia. Proyek: `trading-premium-tracker`.
Repo target: `roxy4798/solana-tokenized-premium-tracker` (publik).
Tanggal build: Kamis 10 Des 2026. Deadline submit: Selasa 15 Des 2026 23:59 UTC.

## Ringkasan

Web app React + TypeScript + Vite yang melacak premium/diskon 15 saham
tokenized & RWA di Solana (xStocks + Ondo) terhadap harga referensi CoinGecko,
dengan alert ambang yang bisa diatur user, grafik premium 30 hari
(Lightweight Charts), likuiditas pool, quote eksekusi Jupiter, fakta mint
Solana, dan peringatan risiko. Semua angka live — tidak ada mock data.

## Yang jalan

- Tabel premium live: harga onchain Solana vs harga referensi CoinGecko,
  premium %, volume 24j, reserves, flag risiko; sort, search, filter
  watchlist/breach.
- Detail per aset: grafik premium historis 30 hari, top pools Solana, quote
  Jupiter $100 USDC (implied price + price impact + execution gap), fakta mint
  (decimals, supply, mint/freeze authority), cross-check Birdeye (opsional),
  metadata Helius DAS (opsional), peringatan risiko.
- Alert: ambang atas/bawah (default +2%/−2%), edge-triggered, log alert,
  suara (opsional), browser notification (opt-in), persist di localStorage.
  Watchlist persist. Auto-refresh 60 detik.
- Wallet connect Phantom/Solflare read-only (lihat saldo tracked mints).
  Tidak ada transaksi, tidak ada real-money trading.
- Atribusi CoinGecko di header, tiap panel detail, dan footer + disclaimer
  bukan saran investasi.

## Verifikasi endpoint (live, 2026-12-10, via curl)

| Endpoint                                                         | Hasil                                                                                                                             |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `GET /ping`                                                      | OK — `(V3) To the Moon!`                                                                                                          |
| `GET /rwas/list`                                                 | OK — ribuan RWA incl. apple/tesla/nvidia/microsoft/amazon/meta-platforms                                                          |
| `GET /rwas/{id}` apple/tesla/nvidia/microsoft/amazon/meta        | OK (alphabet → `rwa not found`)                                                                                                   |
| `GET /rwas/{id}/tickers`, `/rwas/{id}/market_chart`              | **401 paid-only** — sengaja TIDAK dipakai                                                                                         |
| `GET /search?query=AAPLx`                                        | OK — `apple-xstock`, market_cap_rank 918                                                                                          |
| `GET /coins/apple-xstock`                                        | OK — price $349.39, `platforms.solana = XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp`                                              |
| `GET /coins/markets?category=tokenized-stock`                    | OK — 30 item, harga live (mis. NVDAX $133.95, TSLAX $351.56)                                                                      |
| `GET /onchain/.../tokens/{addr}` tanpa key                       | **401** — keyless tidak boleh (sesuai skill CoinGecko)                                                                            |
| `GET /onchain/simple/.../token_price/{addr}` tanpa key           | **401** — sama                                                                                                                    |
| GeckoTerminal `/networks/solana/tokens/{addr}?include=top_pools` | OK — AAPLx $350.14, reserves $442k, vol 24j $474k, 3 top pools                                                                    |
| GeckoTerminal `/networks/solana/pools/{pool}/ohlcv/day`          | OK — 7 candle harian (pool address tanpa prefix `solana_`)                                                                        |
| `GET /coins/apple-xstock/market_chart?days=7`                    | OK — 169 titik harga                                                                                                              |
| Registry 15 aset                                                 | Diverifikasi satu per satu: `/coins/markets` + `/coins/{id}` `platforms.solana` (script `/tmp/build_registry.py`, + AAPLx manual) |

## Skill & library — yang dipakai dan apa yang meningkat

- **CoinGecko Agent Skill** — `npx skills add coingecko/skills -g -y` berhasil
  (terpasang di `~/.agents/skills/coingecko`). Isinya dibaca; aturan
  live-docs-first + pola fallback keyless-`/onchain`-401 → GeckoTerminal
  dipakai persis seperti yang ditulis skill. Tanpa skill ini, desain awal
  (panggil `/onchain` tanpa key) akan gagal 401 di demo.
- **CoinGecko MCP server + Docs MCP** — DICOBA, TIDAK TERSEDIA di VM ini:
  tidak ada MCP client host (`claude` CLI tidak ada). Lanjut dengan SDK +
  docs live; dicatat agar koordinator tahu, bukan diblokir.
- **Official SDK** `@coingecko/coingecko-typescript` v9.1.0 (nama diverifikasi
  via `npm view` + isi tarball: `coins.markets.get`, `marketChart.get`,
  `rwas.getList/getID`, `onchain.networks.tokens.getID`).
- **Solana Agent Kit** (sendaifun) — dievaluasi, TIDAK diinstal: tracker hanya
  butuh read RPC; `@solana/web3.js` langsung lebih ringan daripada kit +
  LangChain. Pola integrasinya dipakai sebagai referensi.
- **Lightweight Charts** v5.4.0 — grafik premium profesional + garis ambang.
- **Jupiter Aggregator Quote API** — sinyal biaya eksekusi (implied price +
  price impact $100 USDC).
- **Helius DAS** — panel metadata opsional, key-gated, graceful degradation.
- **Birdeye API** — panel cross-check harga opsional, key-gated.
- **TanStack Query v5** — SEMUA panggilan CoinGecko (SWR, dedupe, retry, refetch 60 dtk).
- **Zod** — validasi runtime semua payload API sebelum render.
- **Vitest + Playwright** — unit test premium math; E2E alur utama.
- **Biome** — lint+format. **Sentry** — error tracking opsional via DSN env.
- **GitHub Actions CI** — lint + test + build + secret-grep tiap push.

## Keputusan framework agent (wajib didokumentasikan)

**Tidak memakai framework agent apa pun** (Mastra / LangGraph / ElizaOS /
Vercel AI SDK). Alasan: produk ini pipeline data deterministik (fetch →
validasi → hitung premium → tampilkan); tidak ada agent loop, tool calling,
atau LLM di produk. Framework agent hanya menambah bobot + failure mode tanpa
mengubah satu angka pun. Bila kelak ada pipeline alert berbentuk agent, satu
framework akan dipilih saat itu — bukan sekarang.

## Yang sengaja TIDAK dipakai (ronde 3–5) + alasan

- **Yellowstone gRPC streaming** — butuh kredensial/infra berbayar (Helius/
  Triton); tidak ada free tier yang memadai untuk demo. REST + cache 60 dtk
  adalah jalur utama; polling cukup untuk refresh 60 detik.
- **Raydium SDK / Meteora zap-sdk / DLMM math** — likuiditas & volume pool
  sudah live dari GeckoTerminal top pools (yang mengagregasi Raydium, Meteora,
  Orca, …). Menurunkan ulang dari akun pool hanya menduplikasi angka yang sama
  dengan beban RPC ekstra.
- **Orca Whirlpools SDK** — repo kanonis tidak ditemukan di pencarian; tidak
  dipakai; tidak ada angka Orca yang diklaim.
- **shadcn-ui** — UI hand-rolled semantic HTML/CSS agar build kecil dan aman
  deadline; komponen sudah accessible (tabel semantik, label, button).
- **Vybe top-holders / Dune** — key-gated, nilai tambah kecil dibanding risiko
  gagal demo; tidak dipakai. (CoinGecko `top_holders` sendiri butuh Analyst+.)
- **Solana program (Anchor/Trident)** — produk read-only, tidak ada program.

## Checklist kualitas maksimal (ronde 3) — hasil per item (terverifikasi)

1. **Angka benar** — ✅ Setiap angka tampil dengan sumber + satuan + jam
   update; validasi runtime Zod di `src/lib/api.ts`; tidak ada mock di jalur
   demo. Bukti: screenshot 01–02 (STRCX +10.87%, NVDAON −5.20% live).
   Kejujuran data: 3/15 aset Ondo (CRCLon, STRCon, TSLAon) tidak punya harga
   onchain di GeckoTerminal (tidak ada pool aktif) → tampil "—" + flag
   risiko, bukan angka karangan. Harga referensi ada untuk 15/15.
2. **Performa** — ✅ Halaman utama interaktif < 3 dtk setelah load awal di
   preview lokal; cache localStorage (120 dtk/60 dtk/10 mnt) + dedupe
   in-flight + TanStack Query SWR; filter/search lokal tanpa API call;
   auto-refresh 60 dtk menghormati free tier. Full load pertama ≈ 2 panggilan
   API (markets + tokens/multi).
3. **UX** — ✅ Mobile-responsive (screenshot 04, viewport 390px); loading /
   error / empty state di semua panel (detail menunjukkan "Loading Jupiter
   quote…", Helius/Birdeye menunjukkan instruksi env saat tidak dikonfigurasi);
   copy sederhana tanpa jargon ("A premium is a signal to investigate — not
   a profit.").
4. **Chart & visual** — ✅ Lightweight Charts v5 (grafik premium 30 hari +
   garis ambang putus-putus); 4 screenshot dari app ASLI yang jalan dengan
   data live (08:32–08:33 WIB 10 Des 2026).
5. **Keamanan** — ✅ Tidak ada key/secret di repo (grep di bawah + CI
   secret-grep); wallet connect read-only; tidak ada transaksi uang nyata;
   `.env.example` tanpa key asli; DSN Sentry & key Helius/Birdeye env opsional.
6. **Test & CI** — ✅ Vitest **9/9** + Playwright E2E **4/4** (alur: tabel
   ≥10 baris, filter alert/search, detail panel, disclaimer/atribusi);
   GitHub Actions (lint + test + build + secret-grep tiap push) di
   `.github/workflows/ci.yml`. README diikuti dari nol (setup langkah demi
   langkah, `.env.example`).
7. **Demo** — ✅ `DEMO_SCRIPT.md` ≤3 menit + video `video/demo.mp4`
   (1080p, 82,8 dtk, voiceover + subtitle burned-in, footage asli app).

## Verifikasi build (hasil nyata, 2026-12-10)

- `npm ci` — bersih (node_modules terinstal; satu `npm install` besar sempat
  hang >6 mnt karena `@solana/wallet-adapter-wallets` → diganti
  `@solana/wallet-adapter-phantom` + `-solflare`, instalasi per kelompok kecil).
- `npm test` — **9/9 pass** (Vitest, `src/lib/premium.test.ts`).
- `npm run test:e2e` — **4/4 pass** (Playwright, 20 dtk, preview :4174).
- `npm run build` — **lolos** (`tsc -b && vite build`; dist ~1 MB JS,
  hanya warning chunk-size).
- `npm run lint` — Biome: **bersih, exit 0** (peringatan CSS
  `noDescendingSpecificity` + format 5 file diperbaiki dengan
  `biome check --write` + penggabungan selektor `footer > p`).
- `npm run preview` — HTTP 200 di `http://localhost:4174` (port 4173 dipakai
  app sibling consumer track). UI live terverifikasi di headless Chromium:
  **15 baris, 12/15 priced**, median premium +0.23%.
- Screenshots — 4/4 diambil ulang 08:32–08:33 WIB dan diverifikasi visual:
  01 dashboard (threshold 2/−2 benar, alert log 3 breach), 02 detail STRCX
  (chart 30 hari + mint facts + pools + risiko), 03 alerts (threshold 0.1% →
  8 breach), 04 mobile (layout responsif).
- `grep` key di repo — bersih (lihat perintah di bawah).
- Repo publik GitHub — **BELUM ADA — blocked** (lihat bawah).

## Video demo (hasil nyata)

- `video/demo.mp4` — 1920×1080, H.264 + AAC, **82,813 dtk**, 6.150.103 byte
  (ffprobe terverifikasi). Voiceover Piper TTS lokal
  (`en_US-ryan-medium.onnx`, 14 segmen, 82,8 dtk) — edge-tts diblokir egress
  proxy (SSL ke `speech.platform.bing.com`); ElevenLabs butuh key → tidak
  dipakai. Subtitle burned-in dari `video/voiceover.srt` (17 cue). Rekaman
  asli app via Playwright video capture (`video/raw/*.webm`, 60,6 dtk),
  dirangkai ffmpeg: title card 5 dtk + footage (diperlambat 1.09×) +
  dashboard hold 6 dtk + end card 5,8 dtk. Skrip assembly:
  `scripts/assemble-video.sh`; shot list: `video/SHOT_LIST.md`; naskah:
  `video/narration.txt` + `DEMO_SCRIPT.md`.
- Remotion dievaluasi tapi TIDAK dipakai: VM 1,5 CPU tanpa GPU + download
  browser sangat lambat; fallback ffmpeg (yang diizinkan instruksi) dipakai
  dan didokumentasikan.

## Temuan teknis penting (untuk koordinator)

- **SDK keyless throw (temuan utama):** `@coingecko/coingecko-typescript`
  v9.1.0 TANPA key melempar "Could not resolve authentication method".
  Perbaikan terverifikasi: per-request headers
  `{ 'x-cg-demo-api-key': null, 'x-cg-pro-api-key': null }` (Stainless
  explicit-omit) → markets, marketChart, rwas semua jalan keyless.
  Implementasi: `keylessOpts` di `src/lib/api.ts`.
- **Bug `readNum`:** `Number(localStorage.getItem(key))` mengembalikan 0
  untuk null → threshold tampil 0/0 di screenshot pertama. Diperbaiki
  (fallback saat null/kosong), rebuild, screenshot ulang.
- **VM egress proxy:** Chromium VM tidak bisa CONNECT ke internet
  (`ERR_TUNNEL_CONNECTION_FAILED`); Node `fetch` jalan via env proxy.
  Solusi: `scripts/vm-shim.mjs` — Playwright mencegat API host di test/
  screenshot/record dan memenuhinya dari Node (data live saat runtime; kode
  app tidak berubah; browser produksi fetch langsung). E2E memakai shim via
  `beforeEach` (`tests/e2e.spec.ts`); Playwright config mendukung
  `PLAYWRIGHT_NO_SERVER=1` + `PLAYWRIGHT_BASE_URL` untuk reuse preview :4174
  (Vite 8 command-lock menolak preview kedua untuk proyek yang sama).
- **E2E fix:** selector `/Premium history/i` kena strict-mode violation
  (cocok 2 elemen) → diganti `getByRole('heading', …)`.
- **Screenshot script** hang di `browser.close()` setelah file tertulis →
  jalankan dengan `timeout 240`.
- **Sentry** terpasang opsional (DSN env, app jalan tanpa DSN); **Biome**
  dipakai untuk lint+format; **GitHub Actions** CI sudah ada di repo (belum
  pernah jalan karena repo belum ada).

## Blocked / kurang — REPO GITHUB BELUM ADA

**Status: kode 100% selesai secara lokal, tetapi repo publik belum dibuat.**

1. `create_repository` via GitHub connector **timeout approval 30 menit**
   (2026-12-10, approval kedaluwarsa, aksi tidak terjadi).
2. Builder Analytics mendapat **403 "Resource not accessible by
   integration"** — token GitHub App (meta-muse-ai) TIDAK punya hak membuat
   repo di akun personal roxy4798. **JANGAN retry `create_repository`.**
3. **Yang dibutuhkan dari user:** buat repo publik KOSONG bernama
   `solana-tokenized-premium-tracker` di github.com, lalu pilih repo itu di
   instalasi GitHub App
   (`https://github.com/apps/meta-muse-ai/installations/new`). Setelah itu
   kode bisa di-push via `push_files`.
4. **Catatan push:** `push_files` menolak konten non-UTF-8 → screenshot PNG
   (4 file, `screenshots/`) dan `video/demo.mp4` TIDAK bisa lewat push —
   harus di-upload via web UI GitHub setelah repo ada. Semua file teks
   (kode, README, DEMO_SCRIPT, BUILD_REPORT, .env.example, .srt, skrip)
   bisa di-push.
5. Tidak ada yang lain yang kurang: build, test, E2E, screenshot, dan video
   semua lolos; tidak ada secret di repo.

## Perintah verifikasi (bisa diulang)

```bash
cd ~/workspace/goals/coingecko-long-tail-hackathon-4-track/trading-premium-tracker
npm test            # 9/9
PLAYWRIGHT_BASE_URL=http://localhost:4174 PLAYWRIGHT_NO_SERVER=1 npx playwright test  # 4/4
npm run build       # lolos
grep -rE "(x-cg-(demo|pro)-api-key\s*[:=]\s*['\"][A-Za-z0-9])|(sk-|ghp_|github_pat_)[A-Za-z0-9]{10,}" --include='*.ts' --include='*.tsx' --include='*.md' src README.md .env.example || echo "no secrets"
ffprobe -v error -show_entries format=duration -of csv=p=0 video/demo.mp4  # 82.813016
```

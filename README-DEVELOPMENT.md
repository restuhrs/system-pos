# Goat Barber POS — Catatan Pengembangan (`30e0a8a` – `c607bd3`)

## 1. Yang Diperbaiki

| Kode | Target | File Terdampak | Perbaikan | Commit |
| :--- | :--- | :--- | :--- | :--- |
| `C-01` | Skema Diskon | `supabase/schema.sql` | Selaraskan kolom `discount_id` & `discount_amount`. | `30e0a8a` |
| `C-02` | Sesi JWT & Fetch | `supabase/functions/authenticate/index.ts`, `src/hooks/useAuth.ts`, `src/App.tsx`, `src/hooks/useDashboardData.ts` | Return `refresh_token`, set sesi auth saat login/restore, dan tunda fetch hingga `isLoggedIn`. | `c26aaed` |
| `C-03` | Qty & Checkout Online | `src/components/POSTerminalView.tsx`, `src/hooks/useDashboardData.ts`, `src/utils/syncEngine.js`, `src/sw.js` | Sertakan `quantity` saat checkout, sync offline, dan agregasi dashboard. | `774e976` |
| `C-06` | Shadow & Kontras Gelap | `src/App.tsx`, `src/utils/dashboardSelectors.ts`, `src/components/**` | Hapus *hint shadow* biru, netralkan latar/border, dan perbaiki kontras mode gelap. | `b06ff85` |
| `C-07` | Glitch Transisi Tema | `src/hooks/useTheme.ts`, `src/index.css` | Nonaktifkan transisi per-elemen saat snapshot agar pergantian tema serempak. | `a92252c` |
| `C-08` | Layout & Scroll Tablet | `src/App.tsx`, `src/components/POSTerminalView.tsx`, `src/components/AppointmentsView.tsx`, `src/components/ServiceCatalogView.tsx`, `src/components/pos/CartPanel.tsx` | Atur breakpoint kompak `1024px`, Cart *stay* di samping katalog tablet (`>= 600px`), & scroll horizontal jadwal. | `c607bd3` |

## 2. Yang Ditambahkan & Diubah

| Kode | Target | File Terdampak | Penambahan / Perubahan | Commit |
| :--- | :--- | :--- | :--- | :--- |
| `C-01` | Kolom Shift Kasir | `supabase/migrations/20260611000006_add_operator_name_to_cash_shifts.sql`, `supabase/schema.sql` | Tambah kolom `operator_name` di `cash_shifts`. | `30e0a8a` |
| `C-03` | Kolom Qty Item | `supabase/migrations/20260611000007_add_quantity_to_transaction_items.sql`, `supabase/schema.sql` | Tambah kolom `quantity` di `transaction_items` & update trigger total. | `774e976` |
| `C-04` | Palet Warna | `src/index.css`, `vite.config.ts`, `src/App.tsx`, `src/utils/**`, `src/components/**` | Ubah palet utama ke `#0089CB` dan sekunder `#B9E7FE`. | `53e98fa` |
| `C-05` | Rebrand Goat Barber | `src/assets/*`, `index.html`, `metadata.json`, `vite.config.ts`, `src/utils/typography.ts`, `LoginView.tsx`, `Sidebar.tsx`, `ReceiptModal.tsx` | Ganti nama ke Goat Barber, pasang logo/gambar login, dan tambah `<meta color-scheme>`. | `d1f54c7` |
| `C-06` | Toggle Tema | `src/App.tsx`, `src/components/**` | Tambah tombol toggle gelap–terang di header & terapkan token adaptif UI. | `b06ff85` |
| `C-07` | Engine & Animasi Tema | `src/hooks/useTheme.ts`, `src/index.css` | Tambah `useTheme`, token `light-dark()`, View Transitions API, & fallback CSS. | `a92252c` |
| `C-08` | Responsif Tablet & `>=48px` | `src/index.css`, `src/components/pos/ProductCatalog.tsx`, `src/components/pos/**`, `src/components/*.tsx` | Terapkan kontrol minimal `48px`, `touch-action: manipulation`, katalog 1 kolom di tablet, & grid KPI responsif. | `c607bd3` |

## 3. Pengujian Hitungan Uang (`src/utils/posCalculations.test.ts`)

| Tahap | Ringkasan | Bukti |
| :--- | :--- | :--- |
| **1. Hitungan Manual** | 2 layanan × Rp50.000 = Rp100.000; diskon 10% = Rp10.000; **total = Rp90.000**. | ![Hitungan manual 2 layanan diskon 10%](docs/images/pos-manual.png) |
| **2. Tes Vitest Lolos (6/6)** | Kasus 2 layanan diskon 10%, diskon > total (`0`), tunai kurang, kembalian, komisi `0%`, & komisi `40%`. | ![Hasil 6/6 tes Vitest lolos](docs/images/pos-test-pass.png) |
| **3. Tes Gagal Saat Rumus Diubah** | Rumus `grandTotal` diubah sementara (`+` ganti `-`) → 2 tes langsung gagal sebagai bukti tes aktif menjaga rumus. | ![Hasil 2 tes gagal saat rumus diubah](docs/images/pos-test-fail.png) |

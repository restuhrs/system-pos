# Goat Barber POS — Catatan Pengembangan

## 1. Yang Diperbaiki

| Kode | Target | File Terdampak | Perbaikan | Commit |
| :--- | :--- | :--- | :--- | :--- |
| `C-01` | Skema Diskon | `supabase/schema.sql` | Selaraskan kolom `discount_id` & `discount_amount`. | `30e0a8a` |
| `C-02` | Sesi JWT & Fetch | `supabase/functions/authenticate/index.ts`, `src/hooks/useAuth.ts`, `src/App.tsx`, `src/hooks/useDashboardData.ts` | Return `refresh_token`, set sesi auth saat login/restore, dan tunda fetch hingga `isLoggedIn`. | `c26aaed` |
| `C-03` | Qty & Checkout Online | `src/components/POSTerminalView.tsx`, `src/hooks/useDashboardData.ts`, `src/utils/syncEngine.js`, `src/sw.js` | Sertakan `quantity` saat checkout, sync offline, dan agregasi dashboard. | `774e976` |
| `C-06` | Shadow & Kontras Gelap | `src/App.tsx`, `src/utils/dashboardSelectors.ts`, `src/components/**` | Hapus *hint shadow* biru, netralkan latar/border, dan perbaiki kontras mode gelap. | `b06ff85` |
| `C-07` | Glitch Transisi Tema | `src/hooks/useTheme.ts`, `src/index.css` | Nonaktifkan transisi per-elemen saat snapshot agar pergantian tema serempak. | `a92252c` |
| `C-08` | Layout & Scroll Tablet | `src/App.tsx`, `src/components/POSTerminalView.tsx`, `src/components/AppointmentsView.tsx`, `src/components/ServiceCatalogView.tsx`, `src/components/pos/CartPanel.tsx` | Atur breakpoint kompak `1024px`, Cart *stay* di samping katalog tablet (`>= 600px`), & scroll horizontal jadwal. | `c607bd3` |
| `C-09` | Kas Shift & Uang Laci | `src/components/POSTerminalView.tsx`, `src/components/DashboardView.tsx`, `src/components/CloseShiftModal.tsx`, `src/utils/dashboardSelectors.ts`, `src/utils/posCalculations.ts` | Satukan hitung `expected_cash` per `shift_id`, cegah dobel hitung, & pakai modal tutup shift bersama. | `3b12673` |
| `C-10` | Total Belanja & Sync | `src/utils/posCalculations.ts`, `src/utils/transactionPayload.ts`, `src/utils/syncEngine.js`, `src/sw.js`, `supabase/migrations/20260611000008_*.sql` | Batasi diskon <= subtotal, validasi total via trigger DB, & samakan payload sync offline. | `827417b` |
| `C-11` | Nota & Validasi Tunai | `src/components/pos/ReceiptModal.tsx`, `src/utils/posCalculations.ts` | Rapikan nomor nota, format Rupiah, validasi uang tunai kurang, & label metode bayar. | `ea3e06a` |
| `C-12` | Jadwal & Persist Kapster | `src/components/AppointmentsView.tsx`, `src/App.tsx`, `src/utils/syncEngine.js`, `src/sw.js` | Cegah jadwal di tanggal lewat, samakan data harian/mingguan, & jaga data kapster saat refresh. | `62044b3` |
| `C-16` | Reset Cart & Anti-Bentrok | `src/components/POSTerminalView.tsx`, `src/components/pos/CartPanel.tsx`, `src/components/WalkinQueueView.tsx`, `src/utils/walkinQueue.ts` | Perbaiki reset `sessionStorage` keranjang POS, blokir kapster bentrok, & seragamkan kartu kursi. | `e13e470` |
| `C-17` | Stacking Drawer & Header | `src/App.tsx`, `src/components/AppointmentsView.tsx`, `src/components/POSTerminalView.tsx`, `src/components/Sidebar.tsx` | Hapus `z-0` `<main>` agar drawer cart di atas bottom nav, hapus tombol toggle ganda, & rapikan header jadwal. | `7faf52d` |
| `C-18` | Alur & Kartu Produk POS | `src/components/pos/CartPanel.tsx`, `src/components/pos/ProductCatalog.tsx`, `src/components/ServiceCatalogView.tsx` | Sembunyikan tombol antrean untuk keranjang produk ritel saja, hapus filter ganda, & rapikan ukuran/badge kartu POS. | `08ccff2` |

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
| `C-12` | Kapster & Komisi Dasar | `supabase/migrations/20260611000009_add_kapster_commission.sql`, `src/components/DashboardView.tsx`, `src/components/UserManagementView.tsx`, `src/components/pos/CartPanel.tsx` | Tambah pilih kapster per layanan, hitung komisi otomatis di dashboard, & istilah konsisten Kapster. | `62044b3` |
| `C-13` | Papan Antrean Walk-in | `supabase/migrations/20260611000010_add_walkin_queue.sql`, `src/components/WalkinQueueView.tsx`, `src/utils/walkinQueue.ts` | Tambah papan antrean walk-in, status kursi kapster, & sinkronisasi jadwal janji temu. | `43ca7ea` |
| `C-14` | Riwayat & Void PIN Owner | `supabase/migrations/20260611000011_add_owner_void_pin.sql`, `src/components/TodayTransactionsView.tsx`, `src/components/OwnerPinSettingsCard.tsx`, `src/utils/transactionHistory.ts` | Tambah menu Riwayat Hari Ini, cetak ulang nota thermal, pengaturan PIN Owner, & RPC void ber-PIN. | `277d0b2` |
| `C-15` | Unit Test Hitungan Uang | `src/utils/posCalculations.test.ts`, `docs/images/pos-*.png`, `README-DEVELOPMENT.md` | Tambah 6 unit test Vitest (diskon, tunai kurang, kembalian, komisi) & dokumentasi bukti uji. | `a8df0f7` |
| `C-16` | Alur Terpadu & Pagination | `supabase/migrations/20260611000012..14_*.sql`, `src/components/Pagination.tsx`, `src/components/AppointmentsView.tsx`, `src/components/WalkinQueueView.tsx`, `src/components/TodayTransactionsView.tsx` | Multi-layanan (`service_ids`), booking bayar di depan, walk-in bayar di depan/belakang dari POS, auto-buka slot saat void, riwayat terpadu, & pagination maks 10/halaman. | `e13e470` |
| `C-17` | Sidebar Adaptif & Toggle | `src/components/Sidebar.tsx`, `src/App.tsx`, `src/components/pos/ProductCatalog.tsx` | Tablet landscape pakai menu ikon tipis (`76px`), tablet portrait & mobile sembunyikan sidebar, & toggle buka/tutup geser konten. | `7faf52d` |
| `C-18` | Produk Ritel, Stok & Edit | `supabase/migrations/20260611000015_retail_products_and_stock.sql`, `supabase/schema.sql`, `src/types.ts`, `src/utils/transactionPayload.ts`, `src/utils/syncEngine.js`, `src/sw.js`, `src/App.tsx`, `src/components/ServiceCatalogView.tsx`, `src/components/POSTerminalView.tsx`, `src/components/pos/ProductCatalog.tsx` | Tambah produk ritel (`item_type`, `stock_qty`, `low_stock_threshold`), trigger potong/restock otomatis saat `Done`/`Voided`, tombol edit layanan/produk, & filter produk di katalog/POS. | `08ccff2` |

## 3. Pengujian Hitungan Uang (`src/utils/posCalculations.test.ts`)

| Tahap | Ringkasan | Bukti |
| :--- | :--- | :--- |
| **1. Hitungan Manual** | 2 layanan × Rp50.000 = Rp100.000; diskon 10% = Rp10.000; **total = Rp90.000**. | ![Hitungan manual 2 layanan diskon 10%](docs/images/pos-manual.png) |
| **2. Tes Vitest Lolos (6/6)** | Kasus 2 layanan diskon 10%, diskon > total (`0`), tunai kurang, kembalian, komisi `0%`, & komisi `40%`. | ![Hasil 6/6 tes Vitest lolos](docs/images/pos-test-pass.png) |
| **3. Tes Gagal Saat Rumus Diubah** | Rumus `grandTotal` diubah sementara (`+` ganti `-`) → 2 tes langsung gagal sebagai bukti tes aktif menjaga rumus. | ![Hasil 2 tes gagal saat rumus diubah](docs/images/pos-test-fail.png) |

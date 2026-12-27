# Goat Barber POS — Panduan Menjalankan & Demo

Prasyarat: **Node.js 18+** dan project **Supabase** aktif.

## 1. Instalasi & Environment

```bash
git clone https://github.com/restuhrs/system-pos.git
cd system-pos
git checkout develop
npm install
```

Buat `.env.local`:

```env
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<supabase-anon-key>
VITE_AUTH_SESSION_SECRET=<generate via: openssl rand -hex 32>
```

## 2. Setup Supabase (Hanya Untuk Project Baru)

1. Jalankan migrasi `supabase/migrations/`, lalu seed [seed.sql](supabase/seed.sql) dan [seed_services.sql](supabase/seed_services.sql).
2. Deploy Edge Functions [authenticate](supabase/functions/authenticate/index.ts) & [sync_transactions](supabase/functions/sync_transactions/index.ts).
3. Buat user Auth `cashier-terminal@fenina.com` & `owner-terminal@fenina.com`, lalu set secret:
   ```bash
   npx supabase secrets set TERMINAL_PASSWORD=<password-terminal>
   ```

## 3. Menjalankan Aplikasi

- **Development** (akses lokal `http://localhost:3000` atau IP LAN untuk tablet/HP):
  ```bash
  npm run dev
  ```
- **Produksi / Uji PWA Offline**:
  ```bash
  npm run build && npm run preview
  ```

## 4. Akun Demo Default

| Role | Username | Password | Akses |
| :--- | :--- | :--- | :--- |
| **Owner/Manager** | `owner` | `ownerpassword` | Semua menu (Dashboard, POS, Janji Temu, Pelanggan, Katalog, Staf, Pengaturan) |
| **Kasir/Front Desk** | `kasir` | `kasirpassword` | Terminal POS, Janji Temu, Pelanggan, Katalog, Pengaturan |

## 5. Uji Fitur & Pengujian

- **Uji Alur POS**: Buka Shift kasir -> pilih layanan -> Checkout -> lihat struk thermal.
- **Uji Offline**: Matikan internet saat mode preview/PWA -> lakukan transaksi (masuk antrean IndexedDB) -> nyalakan internet untuk auto-sync.
- **Pengujian**:
  ```bash
  npm run lint      # Type check
  npx vitest run    # Unit tests
  npm run test:e2e  # Playwright E2E
  ```

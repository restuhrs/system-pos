-- Simpan nominal uang tunai diterima agar cetak ulang nota di Riwayat Hari Ini menampilkan Tunai & Kembalian akurat
BEGIN;

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS cash_received NUMERIC(12,2) NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_transactions_cash_received_non_negative'
  ) THEN
    ALTER TABLE public.transactions
      ADD CONSTRAINT chk_transactions_cash_received_non_negative
      CHECK (cash_received IS NULL OR cash_received >= 0);
  END IF;
END $$;

COMMIT;

BEGIN;

ALTER TABLE public.cash_shifts
  ADD COLUMN IF NOT EXISTS operator_name TEXT NULL;

COMMIT;

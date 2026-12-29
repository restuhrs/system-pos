-- Catatan tip kapster (terpisah dari omset) dan kas keluar / petty cash shift
BEGIN;

CREATE TABLE IF NOT EXISTS public.barber_tips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  therapist_id UUID NOT NULL REFERENCES public.therapists(id) ON DELETE RESTRICT,
  shift_id UUID NULL REFERENCES public.cash_shifts(id) ON DELETE SET NULL,
  amount NUMERIC(12,2) NOT NULL CONSTRAINT chk_barber_tips_amount_positive CHECK (amount > 0),
  payment_method VARCHAR(30) NOT NULL DEFAULT 'Cash'
    CONSTRAINT chk_barber_tips_payment_method CHECK (payment_method IN ('Cash', 'QRIS', 'Bank Transfer')),
  notes TEXT NULL,
  recorded_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  operator_name TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_barber_tips_created_at
  ON public.barber_tips (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_barber_tips_therapist_created
  ON public.barber_tips (therapist_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_barber_tips_shift_id
  ON public.barber_tips (shift_id)
  WHERE shift_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.petty_cash_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id UUID NOT NULL REFERENCES public.cash_shifts(id) ON DELETE RESTRICT,
  category VARCHAR(60) NOT NULL
    CONSTRAINT chk_petty_cash_category CHECK (
      category IN ('Perlengkapan Cukur', 'Kebersihan', 'Konsumsi/Air', 'Operasional', 'Lainnya')
    ),
  amount NUMERIC(12,2) NOT NULL CONSTRAINT chk_petty_cash_amount_positive CHECK (amount > 0),
  description TEXT NOT NULL CONSTRAINT chk_petty_cash_description_non_empty CHECK (BTRIM(description) <> ''),
  recorded_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  operator_name TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_petty_cash_created_at
  ON public.petty_cash_expenses (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_petty_cash_shift_created
  ON public.petty_cash_expenses (shift_id, created_at DESC);

ALTER TABLE public.barber_tips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.petty_cash_expenses ENABLE ROW LEVEL SECURITY;

-- RLS barber_tips: Owner & Kasir boleh baca/catat, hanya Owner boleh ubah/hapus
DROP POLICY IF EXISTS "Staff can read barber tips" ON public.barber_tips;
CREATE POLICY "Staff can read barber tips"
ON public.barber_tips FOR SELECT
TO authenticated
USING ((SELECT public.get_current_user_role()) IN ('Owner/Manager', 'Kasir/Front Desk'));

DROP POLICY IF EXISTS "Staff can insert barber tips" ON public.barber_tips;
CREATE POLICY "Staff can insert barber tips"
ON public.barber_tips FOR INSERT
TO authenticated
WITH CHECK ((SELECT public.get_current_user_role()) IN ('Owner/Manager', 'Kasir/Front Desk'));

DROP POLICY IF EXISTS "Owner can update barber tips" ON public.barber_tips;
CREATE POLICY "Owner can update barber tips"
ON public.barber_tips FOR UPDATE
TO authenticated
USING ((SELECT public.get_current_user_role()) = 'Owner/Manager')
WITH CHECK ((SELECT public.get_current_user_role()) = 'Owner/Manager');

DROP POLICY IF EXISTS "Owner can delete barber tips" ON public.barber_tips;
CREATE POLICY "Owner can delete barber tips"
ON public.barber_tips FOR DELETE
TO authenticated
USING ((SELECT public.get_current_user_role()) = 'Owner/Manager');

-- RLS petty_cash_expenses: Owner & Kasir boleh baca/catat, hanya Owner boleh ubah/hapus
DROP POLICY IF EXISTS "Staff can read petty cash expenses" ON public.petty_cash_expenses;
CREATE POLICY "Staff can read petty cash expenses"
ON public.petty_cash_expenses FOR SELECT
TO authenticated
USING ((SELECT public.get_current_user_role()) IN ('Owner/Manager', 'Kasir/Front Desk'));

DROP POLICY IF EXISTS "Staff can insert petty cash expenses" ON public.petty_cash_expenses;
CREATE POLICY "Staff can insert petty cash expenses"
ON public.petty_cash_expenses FOR INSERT
TO authenticated
WITH CHECK ((SELECT public.get_current_user_role()) IN ('Owner/Manager', 'Kasir/Front Desk'));

DROP POLICY IF EXISTS "Owner can update petty cash expenses" ON public.petty_cash_expenses;
CREATE POLICY "Owner can update petty cash expenses"
ON public.petty_cash_expenses FOR UPDATE
TO authenticated
USING ((SELECT public.get_current_user_role()) = 'Owner/Manager')
WITH CHECK ((SELECT public.get_current_user_role()) = 'Owner/Manager');

DROP POLICY IF EXISTS "Owner can delete petty cash expenses" ON public.petty_cash_expenses;
CREATE POLICY "Owner can delete petty cash expenses"
ON public.petty_cash_expenses FOR DELETE
TO authenticated
USING ((SELECT public.get_current_user_role()) = 'Owner/Manager');

-- Audit trail otomatis
DROP TRIGGER IF EXISTS trg_audit_barber_tips ON public.barber_tips;
CREATE TRIGGER trg_audit_barber_tips
AFTER INSERT OR UPDATE OR DELETE ON public.barber_tips
FOR EACH ROW EXECUTE FUNCTION public.fn_log_table_activity();

DROP TRIGGER IF EXISTS trg_audit_petty_cash_expenses ON public.petty_cash_expenses;
CREATE TRIGGER trg_audit_petty_cash_expenses
AFTER INSERT OR UPDATE OR DELETE ON public.petty_cash_expenses
FOR EACH ROW EXECUTE FUNCTION public.fn_log_table_activity();

COMMIT;

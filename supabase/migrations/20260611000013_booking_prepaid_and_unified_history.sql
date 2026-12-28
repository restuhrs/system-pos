-- Booking bayar di depan (appointments.is_paid), tautan walkin_id di transactions, dan auto-cancel booking saat void
BEGIN;

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS is_paid BOOLEAN NOT NULL DEFAULT FALSE;

-- Tandai booking lama yang sudah Done atau sudah memiliki transaksi Done sebagai lunas
UPDATE public.appointments a
SET is_paid = TRUE
WHERE a.status = 'Done'
   OR EXISTS (
     SELECT 1 FROM public.transactions t
     WHERE t.appointment_id = a.id AND t.status = 'Done'
   );

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS walkin_id UUID NULL REFERENCES public.walkin_queue(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_walkin_id
  ON public.transactions (walkin_id)
  WHERE walkin_id IS NOT NULL;

-- Perbarui RPC void_transaction_with_pin: bila transaksi booking di-void, otomatis batalkan booking agar slot terbuka
CREATE OR REPLACE FUNCTION public.void_transaction_with_pin(
  p_transaction_id UUID,
  p_reason TEXT,
  p_pin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_role TEXT;
  v_actor_id UUID;
  v_pin_hash TEXT;
  v_clean_reason TEXT := BTRIM(COALESCE(p_reason, ''));
  v_clean_pin TEXT := BTRIM(COALESCE(p_pin, ''));
  v_tx RECORD;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan.';
  END IF;

  v_role := public.get_current_user_role();
  IF v_role NOT IN ('Owner/Manager', 'Kasir/Front Desk') THEN
    RAISE EXCEPTION 'Akses ditolak untuk void transaksi.';
  END IF;

  IF v_clean_reason = '' THEN
    RAISE EXCEPTION 'Alasan void wajib diisi.';
  END IF;

  IF v_clean_pin = '' THEN
    RAISE EXCEPTION 'PIN Owner wajib diisi.';
  END IF;

  SELECT void_pin_hash INTO v_pin_hash
  FROM public.store_security_settings
  WHERE id = 'default';

  IF v_pin_hash IS NULL THEN
    RAISE EXCEPTION 'PIN Owner belum diatur oleh Owner di menu Pengaturan.';
  END IF;

  IF extensions.crypt(v_clean_pin, v_pin_hash) <> v_pin_hash THEN
    RAISE EXCEPTION 'PIN Owner tidak valid.';
  END IF;

  SELECT id, status INTO v_tx
  FROM public.transactions
  WHERE id = p_transaction_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaksi tidak ditemukan.';
  END IF;

  IF v_tx.status = 'Voided' THEN
    RAISE EXCEPTION 'Transaksi sudah di-void sebelumnya.';
  END IF;

  IF v_tx.status <> 'Done' THEN
    RAISE EXCEPTION 'Hanya transaksi berstatus selesai yang dapat di-void.';
  END IF;

  SELECT id INTO v_actor_id FROM public.users WHERE id = auth.uid();

  PERFORM set_config('app.void_pin_verified', 'true', TRUE);

  UPDATE public.transactions
  SET status = 'Voided',
      voided_by = v_actor_id,
      voided_at = NOW(),
      void_reason = v_clean_reason
  WHERE id = p_transaction_id
  RETURNING id, payment_method, total_amount, shift_id, appointment_id, walkin_id, voided_at, void_reason
  INTO v_tx;

  IF v_tx.appointment_id IS NOT NULL THEN
    UPDATE public.appointments
    SET status = 'Cancelled',
        is_paid = FALSE
    WHERE id = v_tx.appointment_id
      AND status <> 'Cancelled';
  END IF;

  RETURN jsonb_build_object(
    'id', v_tx.id,
    'payment_method', v_tx.payment_method,
    'total_amount', v_tx.total_amount,
    'shift_id', v_tx.shift_id,
    'appointment_id', v_tx.appointment_id,
    'walkin_id', v_tx.walkin_id,
    'voided_at', v_tx.voided_at,
    'void_reason', v_tx.void_reason
  );
END;
$$;

COMMIT;

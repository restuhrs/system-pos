-- Dukungan walk-in bayar di depan (walkin_queue.is_paid) & auto-cancel kursi walk-in saat transaksi di-void
BEGIN;

ALTER TABLE public.walkin_queue
  ADD COLUMN IF NOT EXISTS is_paid BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE public.walkin_queue
SET is_paid = TRUE
WHERE status = 'Done' AND is_paid = FALSE;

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

  IF v_tx.walkin_id IS NOT NULL THEN
    UPDATE public.walkin_queue
    SET status = 'Cancelled',
        is_paid = FALSE,
        completed_at = COALESCE(completed_at, NOW())
    WHERE id = v_tx.walkin_id
      AND status IN ('Waiting', 'In Chair');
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

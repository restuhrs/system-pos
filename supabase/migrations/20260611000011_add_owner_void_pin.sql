-- PIN Owner terenkripsi untuk otorisasi Void transaksi + proteksi trigger server
BEGIN;

CREATE TABLE IF NOT EXISTS public.store_security_settings (
  id TEXT PRIMARY KEY DEFAULT 'default' CONSTRAINT chk_single_security_row CHECK (id = 'default'),
  void_pin_hash TEXT NULL,
  updated_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.store_security_settings ENABLE ROW LEVEL SECURITY;

-- Tidak ada policy direct client pada store_security_settings agar hash PIN tidak pernah terekspos ke browser

CREATE OR REPLACE FUNCTION public.get_owner_void_pin_status()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
  v_has_pin BOOLEAN := FALSE;
  v_updated_at TIMESTAMPTZ := NULL;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan.';
  END IF;

  v_role := public.get_current_user_role();
  IF v_role NOT IN ('Owner/Manager', 'Kasir/Front Desk') THEN
    RAISE EXCEPTION 'Akses ditolak.';
  END IF;

  SELECT (void_pin_hash IS NOT NULL), updated_at
  INTO v_has_pin, v_updated_at
  FROM public.store_security_settings
  WHERE id = 'default';

  RETURN jsonb_build_object(
    'is_configured', COALESCE(v_has_pin, FALSE),
    'updated_at', v_updated_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.set_owner_void_pin(p_pin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_role TEXT;
  v_actor_id UUID;
  v_clean_pin TEXT := BTRIM(COALESCE(p_pin, ''));
  v_now TIMESTAMPTZ := NOW();
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan.';
  END IF;

  v_role := public.get_current_user_role();
  IF v_role <> 'Owner/Manager' THEN
    RAISE EXCEPTION 'Hanya Owner/Manager yang dapat mengatur PIN Void.';
  END IF;

  IF v_clean_pin !~ '^[0-9]{4,6}$' THEN
    RAISE EXCEPTION 'PIN Owner harus terdiri dari 4 sampai 6 digit angka.';
  END IF;

  SELECT id INTO v_actor_id FROM public.users WHERE id = auth.uid();

  INSERT INTO public.store_security_settings (id, void_pin_hash, updated_by, updated_at)
  VALUES ('default', extensions.crypt(v_clean_pin, extensions.gen_salt('bf')), v_actor_id, v_now)
  ON CONFLICT (id) DO UPDATE
  SET void_pin_hash = EXCLUDED.void_pin_hash,
      updated_by = EXCLUDED.updated_by,
      updated_at = EXCLUDED.updated_at;

  RETURN jsonb_build_object('success', TRUE, 'updated_at', v_now);
END;
$$;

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
  RETURNING id, payment_method, total_amount, shift_id, voided_at, void_reason
  INTO v_tx;

  RETURN jsonb_build_object(
    'id', v_tx.id,
    'payment_method', v_tx.payment_method,
    'total_amount', v_tx.total_amount,
    'shift_id', v_tx.shift_id,
    'voided_at', v_tx.voided_at,
    'void_reason', v_tx.void_reason
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_enforce_void_pin_on_transactions()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'Voided' AND OLD.status IS DISTINCT FROM 'Voided' THEN
    IF COALESCE(current_setting('app.void_pin_verified', TRUE), '') <> 'true' THEN
      RAISE EXCEPTION 'Void transaksi wajib melalui verifikasi PIN Owner.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_void_pin_on_transactions ON public.transactions;
CREATE TRIGGER trg_enforce_void_pin_on_transactions
BEFORE UPDATE ON public.transactions
FOR EACH ROW
EXECUTE FUNCTION public.fn_enforce_void_pin_on_transactions();

REVOKE ALL ON FUNCTION public.get_owner_void_pin_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_owner_void_pin_status() TO authenticated;

REVOKE ALL ON FUNCTION public.set_owner_void_pin(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_owner_void_pin(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.void_transaction_with_pin(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.void_transaction_with_pin(UUID, TEXT, TEXT) TO authenticated;

COMMIT;

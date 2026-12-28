-- Antrean walk-in harian & status kursi kapster
BEGIN;

CREATE TABLE IF NOT EXISTS public.walkin_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  queue_date DATE NOT NULL DEFAULT ((NOW() AT TIME ZONE 'Asia/Jakarta')::date),
  queue_number INTEGER NOT NULL CONSTRAINT chk_walkin_queue_number_positive CHECK (queue_number > 0),
  customer_id UUID NULL REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_name VARCHAR(150) NOT NULL,
  service_id UUID NULL REFERENCES public.services(id) ON DELETE SET NULL,
  preferred_therapist_id UUID NULL REFERENCES public.therapists(id) ON DELETE SET NULL,
  assigned_therapist_id UUID NULL REFERENCES public.therapists(id) ON DELETE SET NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Waiting'
    CONSTRAINT chk_walkin_status CHECK (status IN ('Waiting', 'In Chair', 'Done', 'Cancelled')),
  notes TEXT NULL,
  started_at TIMESTAMPTZ NULL,
  completed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_walkin_queue_date_status
  ON public.walkin_queue (queue_date, status, queue_number);

CREATE UNIQUE INDEX IF NOT EXISTS uq_walkin_one_in_chair_per_therapist
  ON public.walkin_queue (assigned_therapist_id)
  WHERE status = 'In Chair' AND assigned_therapist_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_walkin_queue_customer_id
  ON public.walkin_queue (customer_id) WHERE customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_walkin_queue_service_id
  ON public.walkin_queue (service_id) WHERE service_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_walkin_queue_preferred_therapist_id
  ON public.walkin_queue (preferred_therapist_id) WHERE preferred_therapist_id IS NOT NULL;

ALTER TABLE public.walkin_queue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owner full control on Walkin Queue" ON public.walkin_queue;
DROP POLICY IF EXISTS "Kasir can manage Walkin Queue" ON public.walkin_queue;
DROP POLICY IF EXISTS "Staff can manage Walkin Queue" ON public.walkin_queue;
CREATE POLICY "Staff can manage Walkin Queue"
ON public.walkin_queue FOR ALL
TO authenticated
USING ((SELECT public.get_current_user_role()) IN ('Owner/Manager', 'Kasir/Front Desk'))
WITH CHECK ((SELECT public.get_current_user_role()) IN ('Owner/Manager', 'Kasir/Front Desk'));

DROP TRIGGER IF EXISTS trg_audit_walkin_queue ON public.walkin_queue;
CREATE TRIGGER trg_audit_walkin_queue
AFTER INSERT OR UPDATE OR DELETE ON public.walkin_queue
FOR EACH ROW EXECUTE FUNCTION public.fn_log_table_activity();

COMMIT;

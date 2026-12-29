-- Batasi unique index kursi aktif walk-in per hari (queue_date) & tutup sisa antrean hari sebelumnya
BEGIN;

UPDATE public.walkin_queue
SET status = 'Cancelled',
    completed_at = COALESCE(completed_at, NOW())
WHERE queue_date < (NOW() AT TIME ZONE 'Asia/Jakarta')::date
  AND status IN ('Waiting', 'In Chair');

DROP INDEX IF EXISTS public.uq_walkin_one_in_chair_per_therapist;

CREATE UNIQUE INDEX uq_walkin_one_in_chair_per_therapist
  ON public.walkin_queue (queue_date, assigned_therapist_id)
  WHERE status = 'In Chair' AND assigned_therapist_id IS NOT NULL;

COMMIT;

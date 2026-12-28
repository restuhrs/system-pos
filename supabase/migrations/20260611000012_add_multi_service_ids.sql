-- Dukungan multi-layanan (service_ids) pada appointments & walkin_queue
BEGIN;

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS service_ids UUID[] NOT NULL DEFAULT '{}'::uuid[];

UPDATE public.appointments
SET service_ids = ARRAY[service_id]
WHERE COALESCE(array_length(service_ids, 1), 0) = 0
  AND service_id IS NOT NULL;

ALTER TABLE public.walkin_queue
  ADD COLUMN IF NOT EXISTS service_ids UUID[] NOT NULL DEFAULT '{}'::uuid[];

UPDATE public.walkin_queue
SET service_ids = ARRAY[service_id]
WHERE COALESCE(array_length(service_ids, 1), 0) = 0
  AND service_id IS NOT NULL;

-- Hitung total durasi seluruh layanan yang dipilih saat validasi overlap booking
CREATE OR REPLACE FUNCTION public.fn_prevent_appointment_overlap()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_new_duration INT;
  v_overlap_exists BOOLEAN;
  v_therapist_name VARCHAR(150);
BEGIN
  IF COALESCE(array_length(NEW.service_ids, 1), 0) > 0 THEN
    SELECT COALESCE(SUM(s.duration_minutes), 60)
    INTO v_new_duration
    FROM unnest(NEW.service_ids) AS sid
    JOIN public.services s ON s.id = sid;
  ELSE
    SELECT duration_minutes INTO v_new_duration FROM public.services WHERE id = NEW.service_id;
  END IF;

  IF v_new_duration IS NULL OR v_new_duration <= 0 THEN
    v_new_duration := 60;
  END IF;

  SELECT nama INTO v_therapist_name FROM public.therapists WHERE id = NEW.therapist_id;

  SELECT EXISTS (
    SELECT 1
    FROM public.appointments a
    LEFT JOIN LATERAL (
      SELECT COALESCE(
        CASE
          WHEN COALESCE(array_length(a.service_ids, 1), 0) > 0 THEN (
            SELECT SUM(s2.duration_minutes)
            FROM unnest(a.service_ids) AS sid2
            JOIN public.services s2 ON s2.id = sid2
          )
          ELSE (SELECT s1.duration_minutes FROM public.services s1 WHERE s1.id = a.service_id)
        END,
        60
      ) AS total_minutes
    ) dur ON TRUE
    WHERE a.therapist_id = NEW.therapist_id
      AND a.id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
      AND a.status <> 'Cancelled'
      AND NEW.status <> 'Cancelled'
      AND NEW.appointment_ts < a.appointment_ts + (GREATEST(dur.total_minutes, 1) * INTERVAL '1 minute')
      AND a.appointment_ts < NEW.appointment_ts + (v_new_duration * INTERVAL '1 minute')
  ) INTO v_overlap_exists;

  IF v_overlap_exists THEN
    RAISE EXCEPTION 'Database Overlap Constraint: Kapster % sudah memiliki agenda aktif pada jam tersebut!', COALESCE(v_therapist_name, NEW.therapist_id::text);
  END IF;

  RETURN NEW;
END;
$$;

COMMIT;

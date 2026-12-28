BEGIN;

ALTER TABLE public.therapists
    ADD COLUMN IF NOT EXISTS commission_rate NUMERIC(5,2) NOT NULL DEFAULT 0.00;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_therapists_commission_rate_range'
          AND conrelid = 'public.therapists'::regclass
    ) THEN
        ALTER TABLE public.therapists
            ADD CONSTRAINT chk_therapists_commission_rate_range
            CHECK (commission_rate >= 0 AND commission_rate <= 100);
    END IF;
END $$;

ALTER TABLE public.transaction_items
    ADD COLUMN IF NOT EXISTS therapist_id UUID NULL REFERENCES public.therapists(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS commission_rate NUMERIC(5,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS commission_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_transaction_items_commission_non_negative'
          AND conrelid = 'public.transaction_items'::regclass
    ) THEN
        ALTER TABLE public.transaction_items
            ADD CONSTRAINT chk_transaction_items_commission_non_negative
            CHECK (commission_rate >= 0 AND commission_rate <= 100 AND commission_amount >= 0);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_transaction_items_therapist_id
    ON public.transaction_items (therapist_id)
    WHERE therapist_id IS NOT NULL;

COMMIT;

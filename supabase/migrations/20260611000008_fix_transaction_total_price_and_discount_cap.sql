BEGIN;

CREATE OR REPLACE FUNCTION public.fn_recalculate_and_validate_transaction_total()
RETURNS TRIGGER AS $$
DECLARE
    v_items_subtotal NUMERIC(12,2);
    v_discount_val NUMERIC(12,2) := 0.00;
    v_discount_type VARCHAR(20) := 'percentage';
    v_discount_amount NUMERIC(12,2) := 0.00;
    v_has_items BOOLEAN;
BEGIN
    -- Hitung ulang hanya saat transaksi baru/berubah menjadi Done
    IF NEW.status = 'Done' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'Done') THEN
        SELECT EXISTS (
            SELECT 1 FROM public.transaction_items WHERE transaction_id = NEW.id
        ) INTO v_has_items;

        IF v_has_items THEN
            SELECT COALESCE(
                SUM(
                    GREATEST(0, COALESCE(NULLIF(ti.price_at_sale, 0), s.harga_jual))
                    * COALESCE(ti.quantity, 1)
                ),
                0.00
            )
            INTO v_items_subtotal
            FROM public.transaction_items ti
            JOIN public.services s ON ti.service_id = s.id
            WHERE ti.transaction_id = NEW.id;

            IF NEW.discount_id IS NOT NULL THEN
                SELECT nilai, tipe INTO v_discount_val, v_discount_type
                FROM public.discounts
                WHERE id = NEW.discount_id AND is_active = TRUE;

                IF FOUND THEN
                    IF v_discount_type = 'percentage' THEN
                        v_discount_amount := ROUND(v_items_subtotal * LEAST(100, GREATEST(0, v_discount_val)) / 100);
                    ELSE
                        v_discount_amount := ROUND(GREATEST(0, v_discount_val));
                    END IF;
                END IF;
            END IF;

            v_discount_amount := LEAST(ROUND(v_items_subtotal), GREATEST(0, v_discount_amount));
            NEW.discount_amount := v_discount_amount;
            NEW.total_amount := GREATEST(0, ROUND(v_items_subtotal - v_discount_amount));
        ELSE
            NEW.discount_amount := GREATEST(0, ROUND(COALESCE(NEW.discount_amount, 0)));
            NEW.total_amount := GREATEST(0, ROUND(COALESCE(NEW.total_amount, 0)));
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_transactions_total_non_negative'
          AND conrelid = 'public.transactions'::regclass
    ) THEN
        ALTER TABLE public.transactions
            ADD CONSTRAINT chk_transactions_total_non_negative
            CHECK (total_amount >= 0) NOT VALID;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_transactions_discount_non_negative'
          AND conrelid = 'public.transactions'::regclass
    ) THEN
        ALTER TABLE public.transactions
            ADD CONSTRAINT chk_transactions_discount_non_negative
            CHECK (discount_amount >= 0) NOT VALID;
    END IF;
END $$;

COMMIT;

-- Produk ritel, stok barang, batas stok menipis, dan trigger potong/kembalikan stok otomatis
BEGIN;

ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS item_type VARCHAR(20) NOT NULL DEFAULT 'service',
  ADD COLUMN IF NOT EXISTS stock_qty INTEGER NULL,
  ADD COLUMN IF NOT EXISTS low_stock_threshold INTEGER NOT NULL DEFAULT 5;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_service_item_type'
  ) THEN
    ALTER TABLE public.services
      ADD CONSTRAINT chk_service_item_type CHECK (item_type IN ('service', 'product'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_service_stock_non_negative'
  ) THEN
    ALTER TABLE public.services
      ADD CONSTRAINT chk_service_stock_non_negative CHECK (stock_qty IS NULL OR stock_qty >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_service_low_stock_non_negative'
  ) THEN
    ALTER TABLE public.services
      ADD CONSTRAINT chk_service_low_stock_non_negative CHECK (low_stock_threshold >= 0);
  END IF;
END $$;

-- Potong stok produk ritel saat transaksi menjadi Done, dan kembalikan stok saat transaksi di-Void
CREATE OR REPLACE FUNCTION public.fn_sync_retail_stock_on_transaction()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'Done' AND OLD.status <> 'Done' THEN
    UPDATE public.services s
    SET stock_qty = GREATEST(0, COALESCE(s.stock_qty, 0) - agg.qty)
    FROM (
      SELECT ti.service_id, SUM(ti.quantity)::INTEGER AS qty
      FROM public.transaction_items ti
      WHERE ti.transaction_id = NEW.id
      GROUP BY ti.service_id
    ) agg
    WHERE s.id = agg.service_id
      AND s.item_type = 'product'
      AND s.stock_qty IS NOT NULL;
  ELSIF NEW.status = 'Voided' AND OLD.status = 'Done' THEN
    UPDATE public.services s
    SET stock_qty = COALESCE(s.stock_qty, 0) + agg.qty
    FROM (
      SELECT ti.service_id, SUM(ti.quantity)::INTEGER AS qty
      FROM public.transaction_items ti
      WHERE ti.transaction_id = NEW.id
      GROUP BY ti.service_id
    ) agg
    WHERE s.id = agg.service_id
      AND s.item_type = 'product'
      AND s.stock_qty IS NOT NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_retail_stock_on_transaction ON public.transactions;
CREATE TRIGGER trg_sync_retail_stock_on_transaction
AFTER UPDATE OF status ON public.transactions
FOR EACH ROW
WHEN (NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('Done', 'Voided'))
EXECUTE FUNCTION public.fn_sync_retail_stock_on_transaction();

COMMIT;

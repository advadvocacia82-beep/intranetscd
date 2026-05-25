
ALTER TABLE public.asaas_charges
  ADD COLUMN IF NOT EXISTS last_sync_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_synced_status text,
  ADD COLUMN IF NOT EXISTS pdf_storage_path text,
  ADD COLUMN IF NOT EXISTS payment_date date;

CREATE INDEX IF NOT EXISTS asaas_charges_status_due_idx
  ON public.asaas_charges (status, due_date);

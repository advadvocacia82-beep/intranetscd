ALTER TABLE public.ai_training_documents
  ADD COLUMN IF NOT EXISTS ocr_text TEXT,
  ADD COLUMN IF NOT EXISTS ocr_status TEXT NOT NULL DEFAULT 'pending';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_training_documents_ocr_status_chk'
  ) THEN
    ALTER TABLE public.ai_training_documents
      ADD CONSTRAINT ai_training_documents_ocr_status_chk
      CHECK (ocr_status IN ('pending','done','failed','skipped'));
  END IF;
END$$;

CREATE INDEX IF NOT EXISTS idx_ai_training_documents_ocr_status
  ON public.ai_training_documents(ocr_status);
-- ============================================================
-- FASE 6 — whatsapp_conversation_summaries
-- ============================================================

-- 1) Tabela de resumos por conversa
CREATE TABLE IF NOT EXISTS public.whatsapp_conversation_summaries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id uuid NOT NULL UNIQUE REFERENCES public.whatsapp_conversations(id) ON DELETE CASCADE,
    summary text NOT NULL,
    message_count_at_generation int NOT NULL DEFAULT 0,
    model_used text,
    token_count_input int,
    token_count_output int,
    generated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    generated_at timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2) Permissões (Data API)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_conversation_summaries TO authenticated;
GRANT ALL ON public.whatsapp_conversation_summaries TO service_role;

-- 3) RLS
ALTER TABLE public.whatsapp_conversation_summaries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS conv_summaries_select ON public.whatsapp_conversation_summaries;
CREATE POLICY conv_summaries_select
  ON public.whatsapp_conversation_summaries
  FOR SELECT
  USING (public.is_approved(auth.uid()));

DROP POLICY IF EXISTS conv_summaries_insert ON public.whatsapp_conversation_summaries;
CREATE POLICY conv_summaries_insert
  ON public.whatsapp_conversation_summaries
  FOR INSERT
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS conv_summaries_update ON public.whatsapp_conversation_summaries;
CREATE POLICY conv_summaries_update
  ON public.whatsapp_conversation_summaries
  FOR UPDATE
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS conv_summaries_delete ON public.whatsapp_conversation_summaries;
CREATE POLICY conv_summaries_delete
  ON public.whatsapp_conversation_summaries
  FOR DELETE
  USING (public.has_role(auth.uid(), 'admin'::app_role));

-- 4) Índice
CREATE INDEX IF NOT EXISTS idx_wa_conv_summaries_generated
  ON public.whatsapp_conversation_summaries(generated_at DESC);

-- 5) Trigger updated_at (reaproveita função existente)
DROP TRIGGER IF EXISTS trg_conv_summaries_updated_at
  ON public.whatsapp_conversation_summaries;
CREATE TRIGGER trg_conv_summaries_updated_at
  BEFORE UPDATE ON public.whatsapp_conversation_summaries
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
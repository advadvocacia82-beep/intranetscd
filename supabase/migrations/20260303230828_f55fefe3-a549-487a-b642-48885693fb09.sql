
ALTER TABLE public.whatsapp_conversations
  ADD COLUMN IF NOT EXISTS lead_status text DEFAULT 'novo';
-- valores: novo, lead, qualificado, em_negociacao, cliente, fechado, perdido

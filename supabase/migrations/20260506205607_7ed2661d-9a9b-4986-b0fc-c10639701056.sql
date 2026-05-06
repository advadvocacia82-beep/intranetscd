CREATE TABLE public.asaas_collection_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  charge_id UUID REFERENCES public.asaas_charges(id) ON DELETE CASCADE,
  asaas_id TEXT NOT NULL,
  message_type TEXT NOT NULL CHECK (message_type IN ('INITIAL','REMINDER_D1','REMINDER_D3','REMINDER_D7','MANUAL')),
  status TEXT NOT NULL DEFAULT 'sent',
  phone TEXT,
  message_preview TEXT,
  error_detail TEXT,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uq_asaas_collection_messages_charge_type
  ON public.asaas_collection_messages (asaas_id, message_type)
  WHERE message_type <> 'MANUAL';

CREATE INDEX idx_asaas_collection_messages_charge ON public.asaas_collection_messages(charge_id);
CREATE INDEX idx_asaas_collection_messages_sent_at ON public.asaas_collection_messages(sent_at DESC);

ALTER TABLE public.asaas_collection_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Financial users can view collection messages"
ON public.asaas_collection_messages
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin') OR public.has_financial_access(auth.uid()));

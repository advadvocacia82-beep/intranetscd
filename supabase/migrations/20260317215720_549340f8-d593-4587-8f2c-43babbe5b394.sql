
CREATE TABLE public.collection_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_name TEXT NOT NULL,
  client_phone TEXT NOT NULL,
  amount NUMERIC NOT NULL DEFAULT 0,
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'sent',
  error_message TEXT,
  sent_by TEXT,
  sent_type TEXT NOT NULL DEFAULT 'manual',
  transaction_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.collection_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view collection logs"
  ON public.collection_logs FOR SELECT TO authenticated USING (true);

CREATE POLICY "Authenticated users can insert collection logs"
  ON public.collection_logs FOR INSERT TO authenticated WITH CHECK (true);

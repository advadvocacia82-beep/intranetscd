
CREATE TABLE public.advbox_tarefas_cache (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  advbox_task_id TEXT,
  lawsuit_id INTEGER NOT NULL,
  process_number TEXT,
  task TEXT,
  comments TEXT,
  local TEXT,
  start TEXT,
  date_deadline TEXT,
  created_at_advbox TEXT,
  author TEXT,
  responsible TEXT,
  customers_display TEXT,
  status TEXT DEFAULT 'pending',
  synced_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(lawsuit_id, advbox_task_id)
);

ALTER TABLE public.advbox_tarefas_cache ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read cached tasks"
ON public.advbox_tarefas_cache
FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Service role can manage cached tasks"
ON public.advbox_tarefas_cache
FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

CREATE INDEX idx_advbox_tarefas_responsible ON public.advbox_tarefas_cache (responsible);
CREATE INDEX idx_advbox_tarefas_status ON public.advbox_tarefas_cache (status);
CREATE INDEX idx_advbox_tarefas_deadline ON public.advbox_tarefas_cache (date_deadline);
CREATE INDEX idx_advbox_tarefas_lawsuit ON public.advbox_tarefas_cache (lawsuit_id);

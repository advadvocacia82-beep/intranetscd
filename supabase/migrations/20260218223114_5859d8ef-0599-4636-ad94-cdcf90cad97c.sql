
-- Tabela para histórico de análises de contratos
CREATE TABLE IF NOT EXISTS public.analises_contratos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  file_name TEXT NOT NULL,
  file_size INTEGER,
  status TEXT NOT NULL DEFAULT 'pendente',
  resultado TEXT,
  nivel_risco TEXT,
  clausulas_risco INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.analises_contratos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own analyses"
  ON public.analises_contratos FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own analyses"
  ON public.analises_contratos FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own analyses"
  ON public.analises_contratos FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own analyses"
  ON public.analises_contratos FOR DELETE
  USING (auth.uid() = user_id);

CREATE TRIGGER update_analises_contratos_updated_at
  BEFORE UPDATE ON public.analises_contratos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

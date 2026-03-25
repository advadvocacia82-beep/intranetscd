
-- Tabela de histórico de andamentos processuais
CREATE TABLE public.processo_andamentos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  processo_id UUID REFERENCES public.processos(id) ON DELETE CASCADE,
  numero_processo TEXT NOT NULL,
  tribunal TEXT,
  data_movimentacao TIMESTAMPTZ,
  descricao TEXT NOT NULL,
  tipo TEXT,
  complemento TEXT,
  fonte TEXT DEFAULT 'datajud',
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.processo_andamentos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view andamentos"
  ON public.processo_andamentos FOR SELECT TO authenticated USING (true);

CREATE POLICY "Authenticated users can insert andamentos"
  ON public.processo_andamentos FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "Authenticated users can delete andamentos"
  ON public.processo_andamentos FOR DELETE TO authenticated USING (true);

-- Adicionar colunas de controle na tabela processos
ALTER TABLE public.processos
  ADD COLUMN IF NOT EXISTS ultima_consulta_tribunal TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS status_consulta TEXT DEFAULT 'nunca_consultado';

-- Publicar para realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.processo_andamentos;

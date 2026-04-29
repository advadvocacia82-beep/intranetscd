CREATE TABLE IF NOT EXISTS public.publicacoes_dje (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  numero_processo TEXT,
  tribunal TEXT,
  siglatribunal TEXT,
  tipo_comunicacao TEXT CHECK (tipo_comunicacao IN ('CI','IN','NT')),
  data_disponibilizacao DATE,
  data_publicacao DATE,
  conteudo TEXT,
  destinatario TEXT,
  meio TEXT NOT NULL CHECK (meio IN ('DataJud','ComunicaPJe')),
  nome_advogado TEXT,
  numero_comunicacao TEXT,
  hash TEXT NOT NULL UNIQUE,
  raw_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pub_dje_numero ON public.publicacoes_dje (numero_processo);
CREATE INDEX IF NOT EXISTS idx_pub_dje_tribunal ON public.publicacoes_dje (tribunal);
CREATE INDEX IF NOT EXISTS idx_pub_dje_meio ON public.publicacoes_dje (meio);
CREATE INDEX IF NOT EXISTS idx_pub_dje_data_disp ON public.publicacoes_dje (data_disponibilizacao DESC);
CREATE INDEX IF NOT EXISTS idx_pub_dje_advogado ON public.publicacoes_dje (nome_advogado);

ALTER TABLE public.publicacoes_dje ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated read publicacoes_dje"
  ON public.publicacoes_dje FOR SELECT
  TO authenticated USING (true);

CREATE POLICY "Admin manage publicacoes_dje"
  ON public.publicacoes_dje FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_pub_dje_updated
  BEFORE UPDATE ON public.publicacoes_dje
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.publicacoes_dje_reads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  publicacao_id UUID NOT NULL REFERENCES public.publicacoes_dje(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (publicacao_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_pub_dje_reads_user ON public.publicacoes_dje_reads (user_id);
CREATE INDEX IF NOT EXISTS idx_pub_dje_reads_pub ON public.publicacoes_dje_reads (publicacao_id);

ALTER TABLE public.publicacoes_dje_reads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "User select own reads"
  ON public.publicacoes_dje_reads FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "User insert own reads"
  ON public.publicacoes_dje_reads FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "User delete own reads"
  ON public.publicacoes_dje_reads FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

INSERT INTO public.system_modules (module_key, label, enabled)
VALUES ('publicacoes_dje', 'Publicações DJE', true)
ON CONFLICT (module_key) DO NOTHING;
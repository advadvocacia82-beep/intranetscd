-- 1) Identidade visual / papel timbrado
CREATE TABLE IF NOT EXISTS public.escritorio_identidade_visual (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome_escritorio text NOT NULL DEFAULT '',
  logo_url text,
  cabecalho_html text NOT NULL DEFAULT '',
  rodape_html text NOT NULL DEFAULT '',
  endereco text,
  telefone text,
  email text,
  oab_responsavel text,
  cidade_uf text,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.escritorio_identidade_visual TO authenticated;
GRANT ALL ON public.escritorio_identidade_visual TO service_role;
ALTER TABLE public.escritorio_identidade_visual ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "identidade_select" ON public.escritorio_identidade_visual;
CREATE POLICY "identidade_select" ON public.escritorio_identidade_visual
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "identidade_write" ON public.escritorio_identidade_visual;
CREATE POLICY "identidade_write" ON public.escritorio_identidade_visual
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TRIGGER trg_identidade_updated_at
  BEFORE UPDATE ON public.escritorio_identidade_visual
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.escritorio_identidade_visual
  (nome_escritorio, cabecalho_html, rodape_html, oab_responsavel, cidade_uf, ativo)
SELECT
  'SUELI PEREIRA DIAS - Advocacia',
  '<div style="text-align:center"><strong>SUELI PEREIRA DIAS</strong><br/>ADVOGADA - OAB/MA nº 6.834<br/>Carutapera/MA</div>',
  '<div style="text-align:center">Nestes termos,<br/>Pede deferimento.<br/><br/>Carutapera/MA, [DATA POR EXTENSO].<br/><br/><strong>SUELI PEREIRA DIAS</strong><br/>OAB/MA nº 6.834</div>',
  'OAB/MA nº 6.834',
  'Carutapera/MA',
  true
WHERE NOT EXISTS (SELECT 1 FROM public.escritorio_identidade_visual WHERE ativo = true);

-- 2) Agentes de IA: papel timbrado + modelo de petição
ALTER TABLE public.intranet_agents
  ADD COLUMN IF NOT EXISTS usar_papel_timbrado boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS modelo_peticao_url text,
  ADD COLUMN IF NOT EXISTS modelo_peticao_nome text;

UPDATE public.intranet_agents SET usar_papel_timbrado = true WHERE usar_papel_timbrado IS DISTINCT FROM true;

-- 3) Atas de reunião
CREATE TABLE IF NOT EXISTS public.atas_reuniao (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL,
  data_reuniao date,
  participantes jsonb NOT NULL DEFAULT '[]'::jsonb,
  conteudo_markdown text NOT NULL DEFAULT '',
  conteudo_html text,
  transcricao_original text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.atas_reuniao TO authenticated;
GRANT ALL ON public.atas_reuniao TO service_role;
ALTER TABLE public.atas_reuniao ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "atas_select" ON public.atas_reuniao;
CREATE POLICY "atas_select" ON public.atas_reuniao FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "atas_insert" ON public.atas_reuniao;
CREATE POLICY "atas_insert" ON public.atas_reuniao FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);
DROP POLICY IF EXISTS "atas_update" ON public.atas_reuniao;
CREATE POLICY "atas_update" ON public.atas_reuniao FOR UPDATE TO authenticated USING (auth.uid() = created_by OR public.has_role(auth.uid(),'admin')) WITH CHECK (true);
DROP POLICY IF EXISTS "atas_delete" ON public.atas_reuniao;
CREATE POLICY "atas_delete" ON public.atas_reuniao FOR DELETE TO authenticated USING (auth.uid() = created_by OR public.has_role(auth.uid(),'admin'));

CREATE TRIGGER trg_atas_updated_at
  BEFORE UPDATE ON public.atas_reuniao
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX IF NOT EXISTS idx_atas_reuniao_data ON public.atas_reuniao (data_reuniao DESC);
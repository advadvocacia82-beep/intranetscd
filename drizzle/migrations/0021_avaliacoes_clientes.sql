CREATE TABLE public.avaliacao_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  nome_empresa text NOT NULL DEFAULT 'SCD Advocacia',
  logo_url text,
  google_review_url text,
  mensagem_agradecimento text NOT NULL DEFAULT 'Obrigado por compartilhar sua experiência! Sua opinião nos ajuda a melhorar continuamente.',
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.avaliacao_config TO authenticated;
GRANT ALL ON public.avaliacao_config TO service_role;
ALTER TABLE public.avaliacao_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "avaliacao_config_aprovados" ON public.avaliacao_config
  FOR ALL TO authenticated
  USING (public.is_approved(auth.uid())) WITH CHECK (public.is_approved(auth.uid()));

CREATE TABLE public.avaliacao_formularios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_publico text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  titulo text NOT NULL,
  descricao text,
  cor_primaria text NOT NULL DEFAULT '#1e40af',
  ativo boolean NOT NULL DEFAULT true,
  publicado boolean NOT NULL DEFAULT false,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.avaliacao_formularios TO authenticated;
GRANT ALL ON public.avaliacao_formularios TO service_role;
ALTER TABLE public.avaliacao_formularios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "avaliacao_formularios_aprovados" ON public.avaliacao_formularios
  FOR ALL TO authenticated
  USING (public.is_approved(auth.uid())) WITH CHECK (public.is_approved(auth.uid()));

CREATE TABLE public.avaliacao_perguntas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  formulario_id uuid NOT NULL REFERENCES public.avaliacao_formularios(id) ON DELETE CASCADE,
  ordem integer NOT NULL DEFAULT 0,
  tipo text NOT NULL DEFAULT 'estrelas' CHECK (tipo IN ('estrelas','sim_nao','multipla','texto')),
  titulo text NOT NULL,
  obrigatoria boolean NOT NULL DEFAULT false,
  opcoes jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX avaliacao_perguntas_form_idx ON public.avaliacao_perguntas (formulario_id, ordem);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.avaliacao_perguntas TO authenticated;
GRANT ALL ON public.avaliacao_perguntas TO service_role;
ALTER TABLE public.avaliacao_perguntas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "avaliacao_perguntas_aprovadas" ON public.avaliacao_perguntas
  FOR ALL TO authenticated
  USING (public.is_approved(auth.uid())) WITH CHECK (public.is_approved(auth.uid()));

CREATE TABLE public.avaliacao_respostas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  formulario_id uuid NOT NULL REFERENCES public.avaliacao_formularios(id) ON DELETE CASCADE,
  nota_media numeric(3,2),
  respostas jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX avaliacao_respostas_form_idx ON public.avaliacao_respostas (formulario_id, created_at DESC);
GRANT SELECT, DELETE ON public.avaliacao_respostas TO authenticated;
GRANT ALL ON public.avaliacao_respostas TO service_role;
ALTER TABLE public.avaliacao_respostas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "avaliacao_respostas_aprovados" ON public.avaliacao_respostas
  FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));
CREATE POLICY "avaliacao_respostas_excluir_aprovados" ON public.avaliacao_respostas
  FOR DELETE TO authenticated
  USING (public.is_approved(auth.uid()));

CREATE TABLE public.avaliacao_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  formulario_id uuid NOT NULL REFERENCES public.avaliacao_formularios(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('visualizacao','google_click')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX avaliacao_eventos_form_idx ON public.avaliacao_eventos (formulario_id, tipo, created_at DESC);
GRANT SELECT ON public.avaliacao_eventos TO authenticated;
GRANT ALL ON public.avaliacao_eventos TO service_role;
ALTER TABLE public.avaliacao_eventos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "avaliacao_eventos_aprovados" ON public.avaliacao_eventos
  FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));

CREATE TABLE public.ob_setores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  nome text NOT NULL,
  cor_hex text NOT NULL DEFAULT 'DEDEDE',
  descricao text,
  ordem int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'confirmado',
  pendencias text,
  sistemas text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.ob_setores TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ob_setores TO authenticated;
GRANT ALL ON public.ob_setores TO service_role;
ALTER TABLE public.ob_setores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ob_setores_read" ON public.ob_setores FOR SELECT TO authenticated USING (true);
CREATE POLICY "ob_setores_admin" ON public.ob_setores FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.ob_modulos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  titulo text NOT NULL,
  descricao text,
  setor_id uuid REFERENCES public.ob_setores(id) ON DELETE SET NULL,
  ordem int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'confirmado',
  publicado boolean NOT NULL DEFAULT true,
  pendencias text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ob_modulos TO authenticated;
GRANT ALL ON public.ob_modulos TO service_role;
ALTER TABLE public.ob_modulos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ob_modulos_read" ON public.ob_modulos FOR SELECT TO authenticated USING (true);
CREATE POLICY "ob_modulos_admin" ON public.ob_modulos FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.ob_aulas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  modulo_id uuid NOT NULL REFERENCES public.ob_modulos(id) ON DELETE CASCADE,
  slug text NOT NULL UNIQUE,
  titulo text NOT NULL,
  resumo text,
  ordem int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'confirmado',
  publicado boolean NOT NULL DEFAULT true,
  pendencias text,
  fluxo_anterior_slug text,
  fluxo_proxima_slug text,
  fluxo_anterior_label text,
  fluxo_proxima_label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ob_aulas TO authenticated;
GRANT ALL ON public.ob_aulas TO service_role;
ALTER TABLE public.ob_aulas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ob_aulas_read" ON public.ob_aulas FOR SELECT TO authenticated USING (true);
CREATE POLICY "ob_aulas_admin" ON public.ob_aulas FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.ob_aula_blocos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aula_id uuid NOT NULL REFERENCES public.ob_aulas(id) ON DELETE CASCADE,
  tipo text NOT NULL,
  titulo text,
  conteudo text,
  itens jsonb NOT NULL DEFAULT '[]'::jsonb,
  ordem int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'confirmado',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ob_aula_blocos TO authenticated;
GRANT ALL ON public.ob_aula_blocos TO service_role;
ALTER TABLE public.ob_aula_blocos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ob_blocos_read" ON public.ob_aula_blocos FOR SELECT TO authenticated USING (true);
CREATE POLICY "ob_blocos_admin" ON public.ob_aula_blocos FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.ob_passagens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  de_setor text NOT NULL,
  entrega text NOT NULL,
  para_setor text NOT NULL,
  ordem int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ob_passagens TO authenticated;
GRANT ALL ON public.ob_passagens TO service_role;
ALTER TABLE public.ob_passagens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ob_passagens_read" ON public.ob_passagens FOR SELECT TO authenticated USING (true);
CREATE POLICY "ob_passagens_admin" ON public.ob_passagens FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.ob_decisoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  setor_id uuid REFERENCES public.ob_setores(id) ON DELETE CASCADE,
  aula_id uuid REFERENCES public.ob_aulas(id) ON DELETE SET NULL,
  pergunta text NOT NULL,
  caminhos jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'confirmado',
  pendencias text,
  ordem int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ob_decisoes TO authenticated;
GRANT ALL ON public.ob_decisoes TO service_role;
ALTER TABLE public.ob_decisoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ob_decisoes_read" ON public.ob_decisoes FOR SELECT TO authenticated USING (true);
CREATE POLICY "ob_decisoes_admin" ON public.ob_decisoes FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.ob_exercicios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aula_id uuid NOT NULL REFERENCES public.ob_aulas(id) ON DELETE CASCADE,
  enunciado text NOT NULL,
  opcoes jsonb NOT NULL DEFAULT '[]'::jsonb,
  correta int NOT NULL DEFAULT 0,
  explicacao text,
  ordem int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ob_exercicios TO authenticated;
GRANT ALL ON public.ob_exercicios TO service_role;
ALTER TABLE public.ob_exercicios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ob_exercicios_read" ON public.ob_exercicios FOR SELECT TO authenticated USING (true);
CREATE POLICY "ob_exercicios_admin" ON public.ob_exercicios FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.ob_quiz_perguntas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  modulo_id uuid NOT NULL REFERENCES public.ob_modulos(id) ON DELETE CASCADE,
  pergunta text NOT NULL,
  opcoes jsonb NOT NULL DEFAULT '[]'::jsonb,
  correta int NOT NULL DEFAULT 0,
  explicacao text,
  ordem int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ob_quiz_perguntas TO authenticated;
GRANT ALL ON public.ob_quiz_perguntas TO service_role;
ALTER TABLE public.ob_quiz_perguntas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ob_quiz_read" ON public.ob_quiz_perguntas FOR SELECT TO authenticated USING (true);
CREATE POLICY "ob_quiz_admin" ON public.ob_quiz_perguntas FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.ob_trilhas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  nome text NOT NULL,
  descricao text,
  cargo text,
  nucleo_comum boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'confirmado',
  ordem int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ob_trilhas TO authenticated;
GRANT ALL ON public.ob_trilhas TO service_role;
ALTER TABLE public.ob_trilhas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ob_trilhas_read" ON public.ob_trilhas FOR SELECT TO authenticated USING (true);
CREATE POLICY "ob_trilhas_admin" ON public.ob_trilhas FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.ob_trilha_modulos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trilha_id uuid NOT NULL REFERENCES public.ob_trilhas(id) ON DELETE CASCADE,
  modulo_id uuid NOT NULL REFERENCES public.ob_modulos(id) ON DELETE CASCADE,
  ordem int NOT NULL DEFAULT 0,
  UNIQUE (trilha_id, modulo_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ob_trilha_modulos TO authenticated;
GRANT ALL ON public.ob_trilha_modulos TO service_role;
ALTER TABLE public.ob_trilha_modulos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ob_tm_read" ON public.ob_trilha_modulos FOR SELECT TO authenticated USING (true);
CREATE POLICY "ob_tm_admin" ON public.ob_trilha_modulos FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.ob_atribuicoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  trilha_id uuid NOT NULL REFERENCES public.ob_trilhas(id) ON DELETE CASCADE,
  atribuido_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, trilha_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ob_atribuicoes TO authenticated;
GRANT ALL ON public.ob_atribuicoes TO service_role;
ALTER TABLE public.ob_atribuicoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ob_atrib_own_read" ON public.ob_atribuicoes FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "ob_atrib_admin" ON public.ob_atribuicoes FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.ob_progresso (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  aula_id uuid NOT NULL REFERENCES public.ob_aulas(id) ON DELETE CASCADE,
  concluida boolean NOT NULL DEFAULT true,
  checklist jsonb NOT NULL DEFAULT '[]'::jsonb,
  concluida_em timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, aula_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ob_progresso TO authenticated;
GRANT ALL ON public.ob_progresso TO service_role;
ALTER TABLE public.ob_progresso ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ob_prog_read" ON public.ob_progresso FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "ob_prog_insert" ON public.ob_progresso FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "ob_prog_update" ON public.ob_progresso FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "ob_prog_delete" ON public.ob_progresso FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.ob_quiz_tentativas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  modulo_id uuid NOT NULL REFERENCES public.ob_modulos(id) ON DELETE CASCADE,
  nota int NOT NULL DEFAULT 0,
  aprovado boolean NOT NULL DEFAULT false,
  respostas jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ob_quiz_tentativas TO authenticated;
GRANT ALL ON public.ob_quiz_tentativas TO service_role;
ALTER TABLE public.ob_quiz_tentativas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ob_tent_read" ON public.ob_quiz_tentativas FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "ob_tent_insert" ON public.ob_quiz_tentativas FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

CREATE INDEX ob_aulas_modulo_idx ON public.ob_aulas(modulo_id, ordem);
CREATE INDEX ob_blocos_aula_idx ON public.ob_aula_blocos(aula_id, ordem);
CREATE INDEX ob_prog_user_idx ON public.ob_progresso(user_id);
CREATE INDEX ob_tent_user_idx ON public.ob_quiz_tentativas(user_id, modulo_id);

CREATE TRIGGER ob_setores_updated BEFORE UPDATE ON public.ob_setores FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER ob_modulos_updated BEFORE UPDATE ON public.ob_modulos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER ob_aulas_updated BEFORE UPDATE ON public.ob_aulas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER ob_blocos_updated BEFORE UPDATE ON public.ob_aula_blocos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

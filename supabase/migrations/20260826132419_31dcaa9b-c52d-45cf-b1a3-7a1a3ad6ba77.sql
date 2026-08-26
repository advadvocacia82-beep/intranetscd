-- 1. Catálogos
CREATE TABLE public.doc_tipos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  ordem integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.doc_tipos TO authenticated;
GRANT ALL ON public.doc_tipos TO service_role;
ALTER TABLE public.doc_tipos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "doc_tipos_select" ON public.doc_tipos FOR SELECT TO authenticated USING (true);
CREATE POLICY "doc_tipos_write" ON public.doc_tipos FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.doc_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  ordem integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.doc_areas TO authenticated;
GRANT ALL ON public.doc_areas TO service_role;
ALTER TABLE public.doc_areas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "doc_areas_select" ON public.doc_areas FOR SELECT TO authenticated USING (true);
CREATE POLICY "doc_areas_write" ON public.doc_areas FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 2. Catálogo de variáveis
CREATE TABLE public.doc_variaveis (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grupo text NOT NULL,
  chave text NOT NULL UNIQUE,
  rotulo text NOT NULL,
  rotulo_norm text NOT NULL,
  formato text NOT NULL DEFAULT 'texto',
  automatica boolean NOT NULL DEFAULT true,
  origem_tabela text,
  origem_coluna text,
  origem_expressao text,
  ordem integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT doc_variaveis_formato_chk CHECK (formato IN ('texto','bloco','numero','data','data_extenso','moeda','moeda_extenso','documento','telefone','email','url','processo'))
);
CREATE UNIQUE INDEX doc_variaveis_rotulo_norm_idx ON public.doc_variaveis (rotulo_norm);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.doc_variaveis TO authenticated;
GRANT ALL ON public.doc_variaveis TO service_role;
ALTER TABLE public.doc_variaveis ENABLE ROW LEVEL SECURITY;
CREATE POLICY "doc_variaveis_select" ON public.doc_variaveis FOR SELECT TO authenticated USING (true);
CREATE POLICY "doc_variaveis_write" ON public.doc_variaveis FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.doc_variavel_aliases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variavel_id uuid NOT NULL REFERENCES public.doc_variaveis(id) ON DELETE CASCADE,
  rotulo text NOT NULL,
  rotulo_norm text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX doc_variavel_aliases_rotulo_norm_idx ON public.doc_variavel_aliases (rotulo_norm);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.doc_variavel_aliases TO authenticated;
GRANT ALL ON public.doc_variavel_aliases TO service_role;
ALTER TABLE public.doc_variavel_aliases ENABLE ROW LEVEL SECURITY;
CREATE POLICY "doc_variavel_aliases_select" ON public.doc_variavel_aliases FOR SELECT TO authenticated USING (true);
CREATE POLICY "doc_variavel_aliases_write" ON public.doc_variavel_aliases FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Normalização automática do rótulo (sem acento, minúsculas, espaços colapsados)
CREATE OR REPLACE FUNCTION public.doc_rotulo_norm(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT lower(btrim(regexp_replace(public.unaccent(coalesce(p, '')), '\s+', ' ', 'g')))
$$;

CREATE OR REPLACE FUNCTION public.trg_doc_rotulo_norm()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.rotulo_norm := public.doc_rotulo_norm(NEW.rotulo);
  RETURN NEW;
END;
$$;

CREATE TRIGGER doc_variaveis_rotulo_norm BEFORE INSERT OR UPDATE ON public.doc_variaveis
  FOR EACH ROW EXECUTE FUNCTION public.trg_doc_rotulo_norm();
CREATE TRIGGER doc_variavel_aliases_rotulo_norm BEFORE INSERT OR UPDATE ON public.doc_variavel_aliases
  FOR EACH ROW EXECUTE FUNCTION public.trg_doc_rotulo_norm();

-- 3. Modelos
CREATE TABLE public.doc_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL DEFAULT 'Modelo sem título',
  slug text NOT NULL UNIQUE,
  tipo_id uuid REFERENCES public.doc_tipos(id) ON DELETE SET NULL,
  area_id uuid REFERENCES public.doc_areas(id) ON DELETE SET NULL,
  conteudo text NOT NULL DEFAULT '',
  papel_timbrado boolean NOT NULL DEFAULT false,
  publico boolean NOT NULL DEFAULT false,
  margens jsonb NOT NULL DEFAULT '{"top":2.5,"right":2,"bottom":2.5,"left":3}'::jsonb,
  marca_dagua text,
  orientacao text NOT NULL DEFAULT 'retrato',
  origem text NOT NULL DEFAULT 'interno',
  versao integer NOT NULL DEFAULT 1,
  created_by uuid,
  updated_by uuid,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT doc_templates_orientacao_chk CHECK (orientacao IN ('retrato','paisagem'))
);
CREATE INDEX doc_templates_tipo_idx ON public.doc_templates (tipo_id);
CREATE INDEX doc_templates_area_idx ON public.doc_templates (area_id);
CREATE INDEX doc_templates_deleted_idx ON public.doc_templates (deleted_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.doc_templates TO authenticated;
GRANT ALL ON public.doc_templates TO service_role;
ALTER TABLE public.doc_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "doc_templates_select" ON public.doc_templates FOR SELECT TO authenticated USING (true);
CREATE POLICY "doc_templates_write" ON public.doc_templates FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.doc_template_versoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES public.doc_templates(id) ON DELETE CASCADE,
  versao integer NOT NULL,
  nome text,
  conteudo text,
  margens jsonb,
  autor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX doc_template_versoes_template_idx ON public.doc_template_versoes (template_id, versao DESC);
GRANT SELECT, INSERT ON public.doc_template_versoes TO authenticated;
GRANT ALL ON public.doc_template_versoes TO service_role;
ALTER TABLE public.doc_template_versoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "doc_template_versoes_select" ON public.doc_template_versoes FOR SELECT TO authenticated USING (true);
CREATE POLICY "doc_template_versoes_insert" ON public.doc_template_versoes FOR INSERT TO authenticated WITH CHECK (true);

CREATE TABLE public.doc_template_favoritos (
  user_id uuid NOT NULL,
  template_id uuid NOT NULL REFERENCES public.doc_templates(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, template_id)
);
GRANT SELECT, INSERT, DELETE ON public.doc_template_favoritos TO authenticated;
GRANT ALL ON public.doc_template_favoritos TO service_role;
ALTER TABLE public.doc_template_favoritos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "doc_template_favoritos_own" ON public.doc_template_favoritos FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- 4. Documentos gerados
CREATE TABLE public.doc_documentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  template_id uuid REFERENCES public.doc_templates(id) ON DELETE SET NULL,
  template_nome text,
  cliente_id text,
  cliente_nome text,
  processo_id text,
  processo_numero text,
  conteudo_final text NOT NULL DEFAULT '',
  valores_manuais jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'rascunho',
  created_by uuid,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT doc_documentos_status_chk CHECK (status IN ('rascunho','finalizado','assinado'))
);
CREATE INDEX doc_documentos_created_idx ON public.doc_documentos (created_at DESC);
CREATE INDEX doc_documentos_cliente_idx ON public.doc_documentos (cliente_id);
CREATE INDEX doc_documentos_processo_idx ON public.doc_documentos (processo_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.doc_documentos TO authenticated;
GRANT ALL ON public.doc_documentos TO service_role;
ALTER TABLE public.doc_documentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "doc_documentos_select" ON public.doc_documentos FOR SELECT TO authenticated USING (true);
CREATE POLICY "doc_documentos_insert" ON public.doc_documentos FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());
CREATE POLICY "doc_documentos_update" ON public.doc_documentos FOR UPDATE TO authenticated USING (created_by = auth.uid() OR public.has_role(auth.uid(), 'admin')) WITH CHECK (created_by = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "doc_documentos_delete" ON public.doc_documentos FOR DELETE TO authenticated USING (created_by = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- 5. Triggers: updated_at + versionamento automático
CREATE TRIGGER doc_templates_updated_at BEFORE UPDATE ON public.doc_templates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER doc_variaveis_updated_at BEFORE UPDATE ON public.doc_variaveis
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER doc_documentos_updated_at BEFORE UPDATE ON public.doc_documentos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.trg_doc_templates_versionar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (OLD.conteudo IS DISTINCT FROM NEW.conteudo) OR (OLD.nome IS DISTINCT FROM NEW.nome) THEN
    INSERT INTO public.doc_template_versoes (template_id, versao, nome, conteudo, margens, autor_id)
    VALUES (OLD.id, OLD.versao, OLD.nome, OLD.conteudo, OLD.margens, COALESCE(NEW.updated_by, auth.uid()));
    NEW.versao := OLD.versao + 1;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER doc_templates_versionar BEFORE UPDATE ON public.doc_templates
  FOR EACH ROW EXECUTE FUNCTION public.trg_doc_templates_versionar();
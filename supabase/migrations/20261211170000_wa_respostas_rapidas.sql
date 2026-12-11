-- Respostas rápidas do WhatsApp ("/" no chat): texto, áudio e arquivos, organizados em etapas (funil).
-- Cada setor (comercial / atendimento = Escritório) tem a sua biblioteca.

CREATE TABLE IF NOT EXISTS public.wa_respostas_etapas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  setor text NOT NULL CHECK (setor IN ('comercial', 'atendimento')),
  nome text NOT NULL CHECK (char_length(nome) BETWEEN 1 AND 80),
  ordem integer NOT NULL DEFAULT 0,
  criado_em timestamptz NOT NULL DEFAULT now(),
  criado_por uuid
);
CREATE INDEX IF NOT EXISTS idx_wa_respostas_etapas_setor ON public.wa_respostas_etapas (setor, ordem);

CREATE TABLE IF NOT EXISTS public.wa_respostas_rapidas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  setor text NOT NULL CHECK (setor IN ('comercial', 'atendimento')),
  etapa_id uuid REFERENCES public.wa_respostas_etapas(id) ON DELETE SET NULL,
  codigo text NOT NULL CHECK (codigo ~ '^[A-Za-z0-9._-]{1,40}$'),
  titulo text,
  tipo text NOT NULL DEFAULT 'texto' CHECK (tipo IN ('texto', 'audio', 'imagem', 'arquivo')),
  conteudo text NOT NULL DEFAULT '',        -- texto da mensagem (ou legenda do arquivo)
  arquivo_path text,                        -- caminho no bucket privado wa-respostas
  arquivo_nome text,
  arquivo_mime text,
  ordem integer NOT NULL DEFAULT 0,
  ativo boolean NOT NULL DEFAULT true,
  usos integer NOT NULL DEFAULT 0,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  criado_por uuid,
  CHECK (tipo = 'texto' AND char_length(conteudo) BETWEEN 1 AND 4000 OR tipo <> 'texto' AND arquivo_path IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_wa_respostas_rapidas_codigo ON public.wa_respostas_rapidas (setor, lower(codigo));
CREATE INDEX IF NOT EXISTS idx_wa_respostas_rapidas_setor ON public.wa_respostas_rapidas (setor, etapa_id, ordem);

ALTER TABLE public.wa_respostas_etapas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wa_respostas_rapidas ENABLE ROW LEVEL SECURITY;

-- Toda a equipe aprovada usa e mantém a biblioteca; apagar é do administrador ou de quem criou.
DROP POLICY IF EXISTS "Respostas etapas: aprovados leem" ON public.wa_respostas_etapas;
CREATE POLICY "Respostas etapas: aprovados leem" ON public.wa_respostas_etapas
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Respostas etapas: aprovados criam" ON public.wa_respostas_etapas;
CREATE POLICY "Respostas etapas: aprovados criam" ON public.wa_respostas_etapas
  FOR INSERT TO authenticated WITH CHECK (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Respostas etapas: aprovados alteram" ON public.wa_respostas_etapas;
CREATE POLICY "Respostas etapas: aprovados alteram" ON public.wa_respostas_etapas
  FOR UPDATE TO authenticated USING (public.is_approved(auth.uid())) WITH CHECK (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Respostas etapas: admin ou autor apaga" ON public.wa_respostas_etapas;
CREATE POLICY "Respostas etapas: admin ou autor apaga" ON public.wa_respostas_etapas
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin') OR criado_por = auth.uid());

DROP POLICY IF EXISTS "Respostas rapidas: aprovados leem" ON public.wa_respostas_rapidas;
CREATE POLICY "Respostas rapidas: aprovados leem" ON public.wa_respostas_rapidas
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Respostas rapidas: aprovados criam" ON public.wa_respostas_rapidas;
CREATE POLICY "Respostas rapidas: aprovados criam" ON public.wa_respostas_rapidas
  FOR INSERT TO authenticated WITH CHECK (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Respostas rapidas: aprovados alteram" ON public.wa_respostas_rapidas;
CREATE POLICY "Respostas rapidas: aprovados alteram" ON public.wa_respostas_rapidas
  FOR UPDATE TO authenticated USING (public.is_approved(auth.uid())) WITH CHECK (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Respostas rapidas: admin ou autor apaga" ON public.wa_respostas_rapidas;
CREATE POLICY "Respostas rapidas: admin ou autor apaga" ON public.wa_respostas_rapidas
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin') OR criado_por = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.wa_respostas_etapas, public.wa_respostas_rapidas TO authenticated;
GRANT ALL ON public.wa_respostas_etapas, public.wa_respostas_rapidas TO service_role;

-- Contador de uso (para ordenar as mais usadas no futuro) sem abrir UPDATE de outros campos.
CREATE OR REPLACE FUNCTION public.wa_resposta_rapida_usada(p_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.wa_respostas_rapidas SET usos = usos + 1
   WHERE id = p_id AND public.is_approved(auth.uid());
$$;
REVOKE EXECUTE ON FUNCTION public.wa_resposta_rapida_usada(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wa_resposta_rapida_usada(uuid) TO authenticated;

-- Arquivos (áudios, PDFs, imagens) em bucket PRIVADO: só a equipe aprovada lê/grava.
INSERT INTO storage.buckets (id, name, public)
VALUES ('wa-respostas', 'wa-respostas', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "wa-respostas: aprovados leem" ON storage.objects;
CREATE POLICY "wa-respostas: aprovados leem" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'wa-respostas' AND public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "wa-respostas: aprovados enviam" ON storage.objects;
CREATE POLICY "wa-respostas: aprovados enviam" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'wa-respostas' AND public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "wa-respostas: admin ou autor apaga" ON storage.objects;
CREATE POLICY "wa-respostas: admin ou autor apaga" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'wa-respostas' AND (public.has_role(auth.uid(), 'admin') OR owner = auth.uid()));

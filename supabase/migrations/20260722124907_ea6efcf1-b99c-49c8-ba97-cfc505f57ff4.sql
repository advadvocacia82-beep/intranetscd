
-- ============ djen_monitoramentos ============
CREATE TABLE public.djen_monitoramentos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo TEXT NOT NULL CHECK (tipo IN ('oab','nome','processo')),
  numero_oab TEXT,
  uf_oab TEXT,
  nome_advogado TEXT,
  numero_processo TEXT,
  apelido TEXT,
  ativo BOOLEAN NOT NULL DEFAULT true,
  ultima_sincronizacao TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.djen_monitoramentos TO authenticated;
GRANT ALL ON public.djen_monitoramentos TO service_role;
ALTER TABLE public.djen_monitoramentos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "djen_mon_select_approved" ON public.djen_monitoramentos
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE POLICY "djen_mon_insert_approved" ON public.djen_monitoramentos
  FOR INSERT TO authenticated WITH CHECK (public.is_approved(auth.uid()));
CREATE POLICY "djen_mon_update_approved" ON public.djen_monitoramentos
  FOR UPDATE TO authenticated USING (public.is_approved(auth.uid())) WITH CHECK (public.is_approved(auth.uid()));
CREATE POLICY "djen_mon_delete_admin" ON public.djen_monitoramentos
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

-- ============ djen_publicacoes ============
CREATE TABLE public.djen_publicacoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_djen TEXT NOT NULL UNIQUE,
  hash TEXT,
  monitoramento_id UUID REFERENCES public.djen_monitoramentos(id) ON DELETE SET NULL,
  data_disponibilizacao DATE NOT NULL,
  sigla_tribunal TEXT,
  nome_orgao TEXT,
  tipo_comunicacao TEXT,
  tipo_documento TEXT,
  nome_classe TEXT,
  numero_processo TEXT,
  numero_processo_mascara TEXT,
  texto_html TEXT,
  texto_limpo TEXT,
  link TEXT,
  destinatarios JSONB,
  advogados JSONB,
  area_direito TEXT,
  status TEXT NOT NULL DEFAULT 'nova' CHECK (status IN ('nova','lida','prazo_gerado','sem_prazo','arquivada')),
  processo_id UUID,
  prazo_id UUID,
  responsavel_id UUID,
  observacao TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_djen_pub_data ON public.djen_publicacoes (data_disponibilizacao DESC);
CREATE INDEX idx_djen_pub_processo ON public.djen_publicacoes (numero_processo);
CREATE INDEX idx_djen_pub_status ON public.djen_publicacoes (status);
CREATE INDEX idx_djen_pub_area ON public.djen_publicacoes (area_direito);

GRANT SELECT, UPDATE ON public.djen_publicacoes TO authenticated;
GRANT ALL ON public.djen_publicacoes TO service_role;
ALTER TABLE public.djen_publicacoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "djen_pub_select_approved" ON public.djen_publicacoes
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
-- Atualização apenas de campos de triagem: enforced no client + edge; RLS libera update para aprovados
CREATE POLICY "djen_pub_update_triagem" ON public.djen_publicacoes
  FOR UPDATE TO authenticated USING (public.is_approved(auth.uid())) WITH CHECK (public.is_approved(auth.uid()));

-- ============ djen_sync_logs ============
CREATE TABLE public.djen_sync_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  executado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  origem TEXT NOT NULL CHECK (origem IN ('manual','cron')),
  monitoramentos_processados INT DEFAULT 0,
  total_encontradas INT DEFAULT 0,
  total_novas INT DEFAULT 0,
  duracao_ms INT DEFAULT 0,
  erros JSONB
);

GRANT SELECT ON public.djen_sync_logs TO authenticated;
GRANT ALL ON public.djen_sync_logs TO service_role;
ALTER TABLE public.djen_sync_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "djen_logs_select_approved" ON public.djen_sync_logs
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

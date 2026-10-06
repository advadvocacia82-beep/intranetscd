CREATE OR REPLACE FUNCTION public.inss_judicial_pode(_u uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT has_role(_u,'admin') OR has_role(_u,'advogado') OR has_role(_u,'assistente_juridico') OR has_role(_u,'administrativo')
$$;

CREATE TABLE public.inss_judicial_processos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_advbox_id bigint,
  cliente_nome text NOT NULL,
  cpf text,
  data_nascimento date,
  telefone text,
  whatsapp text,
  endereco text,
  numero_processo text NOT NULL,
  tipo_beneficio text,
  nb text,
  der date, dib date, dip date,
  rmi numeric, valor_causa numeric,
  data_requerimento_adm date, data_indeferimento date, motivo_indeferimento text,
  tribunal text, vara text, comarca text, magistrado text,
  data_ajuizamento date,
  justica_gratuita boolean DEFAULT false,
  segredo_justica boolean DEFAULT false,
  sistema text,
  fase text NOT NULL DEFAULT 'Análise inicial',
  responsavel text,
  arquivado boolean NOT NULL DEFAULT false,
  pericias jsonb NOT NULL DEFAULT '[]'::jsonb,
  audiencias jsonb NOT NULL DEFAULT '[]'::jsonb,
  decisao jsonb NOT NULL DEFAULT '{}'::jsonb,
  recursos jsonb NOT NULL DEFAULT '[]'::jsonb,
  cumprimento jsonb NOT NULL DEFAULT '{}'::jsonb,
  rpv jsonb NOT NULL DEFAULT '{}'::jsonb,
  implantacao jsonb NOT NULL DEFAULT '{}'::jsonb,
  ultima_analise_ia text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX inss_judicial_proc_num_uq ON public.inss_judicial_processos (regexp_replace(numero_processo,'\D','','g'));
CREATE INDEX inss_judicial_proc_cliente_idx ON public.inss_judicial_processos (cliente_advbox_id);

CREATE TABLE public.inss_judicial_movimentacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  processo_id uuid NOT NULL REFERENCES public.inss_judicial_processos(id) ON DELETE CASCADE,
  data date NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Fortaleza')::date),
  tipo text NOT NULL,
  descricao text,
  documento text,
  responsavel text,
  origem text NOT NULL DEFAULT 'manual',
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inss_judicial_mov_proc_idx ON public.inss_judicial_movimentacoes (processo_id, data DESC);

CREATE TABLE public.inss_judicial_prazos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  processo_id uuid NOT NULL REFERENCES public.inss_judicial_processos(id) ON DELETE CASCADE,
  tipo text NOT NULL,
  data_intimacao date, data_ciencia date,
  dias integer,
  dias_uteis boolean NOT NULL DEFAULT true,
  data_final date NOT NULL,
  responsavel text,
  providencia text,
  status text NOT NULL DEFAULT 'aberto',
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inss_judicial_prazo_proc_idx ON public.inss_judicial_prazos (processo_id, data_final);

CREATE TABLE public.inss_judicial_documentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  processo_id uuid NOT NULL REFERENCES public.inss_judicial_processos(id) ON DELETE CASCADE,
  categoria text NOT NULL,
  nome text NOT NULL,
  storage_path text,
  link text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.inss_judicial_processos, public.inss_judicial_movimentacoes, public.inss_judicial_prazos, public.inss_judicial_documentos TO authenticated;
GRANT ALL ON public.inss_judicial_processos, public.inss_judicial_movimentacoes, public.inss_judicial_prazos, public.inss_judicial_documentos TO service_role;

ALTER TABLE public.inss_judicial_processos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inss_judicial_movimentacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inss_judicial_prazos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inss_judicial_documentos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "inssj_proc_all" ON public.inss_judicial_processos FOR ALL TO authenticated USING (public.inss_judicial_pode(auth.uid())) WITH CHECK (public.inss_judicial_pode(auth.uid()));
CREATE POLICY "inssj_mov_all" ON public.inss_judicial_movimentacoes FOR ALL TO authenticated USING (public.inss_judicial_pode(auth.uid())) WITH CHECK (public.inss_judicial_pode(auth.uid()));
CREATE POLICY "inssj_prazo_all" ON public.inss_judicial_prazos FOR ALL TO authenticated USING (public.inss_judicial_pode(auth.uid())) WITH CHECK (public.inss_judicial_pode(auth.uid()));
CREATE POLICY "inssj_doc_all" ON public.inss_judicial_documentos FOR ALL TO authenticated USING (public.inss_judicial_pode(auth.uid())) WITH CHECK (public.inss_judicial_pode(auth.uid()));

CREATE TRIGGER inssj_proc_upd BEFORE UPDATE ON public.inss_judicial_processos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER inssj_prazo_upd BEFORE UPDATE ON public.inss_judicial_prazos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "inssj_storage_all" ON storage.objects FOR ALL TO authenticated USING (bucket_id='inss-judicial' AND public.inss_judicial_pode(auth.uid())) WITH CHECK (bucket_id='inss-judicial' AND public.inss_judicial_pode(auth.uid()));
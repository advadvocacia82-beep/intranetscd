CREATE TABLE public.base_clientes (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  codigo_origem text,
  nome text NOT NULL,
  nome_normalizado text NOT NULL,
  cpf text,
  outras_grafias text[] NOT NULL DEFAULT '{}',
  observacoes text,
  pendente_conferencia boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX base_clientes_nome_norm_uk ON public.base_clientes (nome_normalizado);
CREATE UNIQUE INDEX base_clientes_cpf_uk ON public.base_clientes (regexp_replace(coalesce(cpf,''), '\D', '', 'g'))
  WHERE regexp_replace(coalesce(cpf,''), '\D', '', 'g') <> '';

GRANT SELECT, INSERT, UPDATE, DELETE ON public.base_clientes TO authenticated;
GRANT ALL ON public.base_clientes TO service_role;
ALTER TABLE public.base_clientes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "base_clientes_select" ON public.base_clientes FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE POLICY "base_clientes_write" ON public.base_clientes FOR ALL TO authenticated
  USING (public.has_financial_access(auth.uid())) WITH CHECK (public.has_financial_access(auth.uid()));

CREATE TABLE public.base_processos (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  cliente_id uuid REFERENCES public.base_clientes(id) ON DELETE SET NULL,
  cnj_digitos text NOT NULL,
  numero_processo text,
  data_autuacao date,
  ano_autuacao integer,
  comarca text,
  expediente text,
  categorias text[] NOT NULL DEFAULT '{}',
  tipo_beneficio text,
  status_providencia text,
  pendencias text,
  prazo date,
  datas_sem_ano text,
  situacao text,
  quarentena boolean NOT NULL DEFAULT false,
  motivo_quarentena text,
  secao text,
  observacoes text,
  raw jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX base_processos_cnj_uk ON public.base_processos (cnj_digitos);
CREATE INDEX base_processos_cliente_idx ON public.base_processos (cliente_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.base_processos TO authenticated;
GRANT ALL ON public.base_processos TO service_role;
ALTER TABLE public.base_processos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "base_processos_select" ON public.base_processos FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE POLICY "base_processos_write" ON public.base_processos FOR ALL TO authenticated
  USING (public.has_financial_access(auth.uid())) WITH CHECK (public.has_financial_access(auth.uid()));

CREATE TABLE public.base_import_log (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  run_id uuid NOT NULL,
  entidade text NOT NULL,
  acao text NOT NULL,
  origem_id text,
  destino_id text,
  detalhe text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX base_import_log_run_idx ON public.base_import_log (run_id, created_at DESC);

GRANT SELECT ON public.base_import_log TO authenticated;
GRANT ALL ON public.base_import_log TO service_role;
ALTER TABLE public.base_import_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "base_import_log_select" ON public.base_import_log FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

CREATE TRIGGER base_clientes_updated_at BEFORE UPDATE ON public.base_clientes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER base_processos_updated_at BEFORE UPDATE ON public.base_processos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
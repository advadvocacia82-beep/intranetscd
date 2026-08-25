CREATE TABLE public.precat_sheet_registros (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  categoria text NOT NULL CHECK (categoria IN ('PRECATORIO','RPV','ALVARA')),
  aba text NOT NULL,
  linha integer,
  numero_processo text,
  beneficiario text,
  cliente text,
  numero_documento text,
  orgao_julgador text,
  cpf text,
  tipo_beneficio text,
  dados_bancarios text,
  chave_pix text,
  valor_bruto numeric,
  honorarios numeric,
  valor_liquido numeric,
  data_vencimento date,
  data_pagamento date,
  data_pagamento_texto text,
  status text NOT NULL DEFAULT 'pendente',
  situacao text,
  observacoes text,
  raw jsonb,
  dedupe_key text NOT NULL UNIQUE,
  sync_id uuid,
  synced_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_precat_sheet_categoria ON public.precat_sheet_registros (categoria);
CREATE INDEX idx_precat_sheet_processo ON public.precat_sheet_registros (numero_processo);

GRANT SELECT ON public.precat_sheet_registros TO authenticated;
GRANT ALL ON public.precat_sheet_registros TO service_role;
ALTER TABLE public.precat_sheet_registros ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuarios com acesso financeiro podem ver registros da planilha"
ON public.precat_sheet_registros FOR SELECT TO authenticated
USING (public.has_financial_access(auth.uid()));

CREATE TRIGGER trg_precat_sheet_registros_updated_at
BEFORE UPDATE ON public.precat_sheet_registros
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.precat_sheet_sync_state (
  id boolean NOT NULL DEFAULT true PRIMARY KEY CHECK (id),
  file_id text,
  file_name text,
  file_modified_time timestamptz,
  last_sync_at timestamptz,
  total_registros integer NOT NULL DEFAULT 0,
  por_categoria jsonb NOT NULL DEFAULT '{}'::jsonb,
  ultimo_erro text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.precat_sheet_sync_state TO authenticated;
GRANT ALL ON public.precat_sheet_sync_state TO service_role;
ALTER TABLE public.precat_sheet_sync_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuarios com acesso financeiro podem ver estado da sincronizacao"
ON public.precat_sheet_sync_state FOR SELECT TO authenticated
USING (public.has_financial_access(auth.uid()));

CREATE TRIGGER trg_precat_sheet_sync_state_updated_at
BEFORE UPDATE ON public.precat_sheet_sync_state
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.precat_sheet_sync_state (id) VALUES (true) ON CONFLICT (id) DO NOTHING;
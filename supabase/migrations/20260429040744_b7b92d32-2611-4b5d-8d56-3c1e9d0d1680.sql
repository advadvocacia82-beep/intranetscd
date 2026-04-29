-- ============ FIN_CONTAS ============
CREATE TABLE IF NOT EXISTS public.fin_contas (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  advbox_account_id BIGINT UNIQUE,
  saldo_inicial NUMERIC(14,2) NOT NULL DEFAULT 0,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.fin_contas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Financial users can view contas"
  ON public.fin_contas FOR SELECT
  USING (public.has_financial_access(auth.uid()));

CREATE POLICY "Managers can manage contas"
  ON public.fin_contas FOR ALL
  USING (public.has_role(auth.uid(),'admin') OR public.get_financial_role(auth.uid()) = 'manager')
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.get_financial_role(auth.uid()) = 'manager');

CREATE TRIGGER update_fin_contas_updated_at
  BEFORE UPDATE ON public.fin_contas
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ FIN_CATEGORIAS ============
CREATE TABLE IF NOT EXISTS public.fin_categorias (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE,
  tipo TEXT NOT NULL CHECK (tipo IN ('receita','despesa')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.fin_categorias ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Financial users can view categorias"
  ON public.fin_categorias FOR SELECT
  USING (public.has_financial_access(auth.uid()));

CREATE POLICY "Managers can manage categorias"
  ON public.fin_categorias FOR ALL
  USING (public.has_role(auth.uid(),'admin') OR public.get_financial_role(auth.uid()) = 'manager')
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.get_financial_role(auth.uid()) = 'manager');

-- ============ FIN_LANCAMENTOS ============
CREATE TABLE IF NOT EXISTS public.fin_lancamentos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('receita','despesa')),
  valor NUMERIC(14,2) NOT NULL DEFAULT 0,
  data_vencimento DATE,
  data_pagamento DATE,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pago','pendente','atrasado','cancelado')),
  categoria TEXT,
  cliente_nome TEXT,
  processo_id TEXT,
  conta_origem_id UUID REFERENCES public.fin_contas(id) ON DELETE SET NULL,
  advbox_transaction_id TEXT UNIQUE,
  descricao TEXT,
  origem TEXT NOT NULL DEFAULT 'manual' CHECK (origem IN ('manual','advbox','asaas')),
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fin_lanc_data_pgto ON public.fin_lancamentos(data_pagamento);
CREATE INDEX IF NOT EXISTS idx_fin_lanc_data_venc ON public.fin_lancamentos(data_vencimento);
CREATE INDEX IF NOT EXISTS idx_fin_lanc_tipo_status ON public.fin_lancamentos(tipo,status);
CREATE INDEX IF NOT EXISTS idx_fin_lanc_advbox ON public.fin_lancamentos(advbox_transaction_id);

ALTER TABLE public.fin_lancamentos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Financial users can view lancamentos"
  ON public.fin_lancamentos FOR SELECT
  USING (public.has_financial_access(auth.uid()));

CREATE POLICY "Managers can manage lancamentos"
  ON public.fin_lancamentos FOR ALL
  USING (public.has_role(auth.uid(),'admin') OR public.get_financial_role(auth.uid()) = 'manager')
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.get_financial_role(auth.uid()) = 'manager');

CREATE TRIGGER update_fin_lancamentos_updated_at
  BEFORE UPDATE ON public.fin_lancamentos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ ADVBOX_FINANCIAL_SYNC ============
CREATE TABLE IF NOT EXISTS public.advbox_financial_sync (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  advbox_transaction_id TEXT NOT NULL UNIQUE,
  advbox_data JSONB NOT NULL,
  lancamento_id UUID REFERENCES public.fin_lancamentos(id) ON DELETE SET NULL,
  last_updated TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_advbox_sync_lancamento ON public.advbox_financial_sync(lancamento_id);

ALTER TABLE public.advbox_financial_sync ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Financial users can view advbox sync"
  ON public.advbox_financial_sync FOR SELECT
  USING (public.has_financial_access(auth.uid()));

CREATE POLICY "Managers can manage advbox sync"
  ON public.advbox_financial_sync FOR ALL
  USING (public.has_role(auth.uid(),'admin') OR public.get_financial_role(auth.uid()) = 'manager')
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.get_financial_role(auth.uid()) = 'manager');

-- ============ ADVBOX_SYNC_STATUS ============
CREATE TABLE IF NOT EXISTS public.advbox_sync_status (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'idle' CHECK (status IN ('idle','running','completed','error')),
  last_offset INTEGER NOT NULL DEFAULT 0,
  total_processed INTEGER NOT NULL DEFAULT 0,
  total_created INTEGER NOT NULL DEFAULT 0,
  total_updated INTEGER NOT NULL DEFAULT 0,
  total_skipped INTEGER NOT NULL DEFAULT 0,
  months INTEGER NOT NULL DEFAULT 12,
  start_date DATE,
  end_date DATE,
  error_message TEXT,
  last_run_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.advbox_sync_status ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Financial users can view sync status"
  ON public.advbox_sync_status FOR SELECT
  USING (public.has_financial_access(auth.uid()));

CREATE POLICY "Managers can manage sync status"
  ON public.advbox_sync_status FOR ALL
  USING (public.has_role(auth.uid(),'admin') OR public.get_financial_role(auth.uid()) = 'manager')
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.get_financial_role(auth.uid()) = 'manager');

CREATE TRIGGER update_advbox_sync_status_updated_at
  BEFORE UPDATE ON public.advbox_sync_status
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ NORMALIZE BANK NAME ============
CREATE OR REPLACE FUNCTION public.fin_normalize_bank_name(p_name TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT lower(regexp_replace(
    translate(coalesce(p_name,''),
      'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ',
      'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC'),
    '[^a-z0-9]+', '', 'g'
  ))
$$;
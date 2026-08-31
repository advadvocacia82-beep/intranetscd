CREATE TABLE IF NOT EXISTS public.fin_asaas_sync_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  modo text NOT NULL DEFAULT 'incremental',
  situacao text NOT NULL DEFAULT 'executando',
  origem text,
  tentativa integer NOT NULL DEFAULT 1,
  janela_inicio timestamptz,
  janela_fim timestamptz,
  iniciado_em timestamptz NOT NULL DEFAULT now(),
  finalizado_em timestamptz,
  duracao_ms integer,
  cobrancas_consultadas integer NOT NULL DEFAULT 0,
  cobrancas_novas integer NOT NULL DEFAULT 0,
  cobrancas_atualizadas integer NOT NULL DEFAULT 0,
  pagamentos_conciliados integer NOT NULL DEFAULT 0,
  clientes_sincronizados integer NOT NULL DEFAULT 0,
  duplicidades integer NOT NULL DEFAULT 0,
  inconsistencias_resolvidas integer NOT NULL DEFAULT 0,
  inconsistencias_abertas integer NOT NULL DEFAULT 0,
  erros integer NOT NULL DEFAULT 0,
  erro_detalhe text,
  detalhes jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.fin_asaas_sync_runs TO authenticated;
GRANT ALL ON public.fin_asaas_sync_runs TO service_role;
ALTER TABLE public.fin_asaas_sync_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Aprovados leem execucoes de sync"
  ON public.fin_asaas_sync_runs FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));

CREATE INDEX IF NOT EXISTS fin_asaas_sync_runs_iniciado_idx
  ON public.fin_asaas_sync_runs (iniciado_em DESC);

CREATE TABLE IF NOT EXISTS public.fin_asaas_sync_state (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  last_sync_at timestamptz,
  last_successful_sync_at timestamptz,
  last_status text,
  last_run_id uuid REFERENCES public.fin_asaas_sync_runs(id) ON DELETE SET NULL,
  running_run_id uuid REFERENCES public.fin_asaas_sync_runs(id) ON DELETE SET NULL,
  running_since timestamptz,
  consecutive_failures integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.fin_asaas_sync_state TO authenticated;
GRANT ALL ON public.fin_asaas_sync_state TO service_role;
ALTER TABLE public.fin_asaas_sync_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Aprovados leem estado de sync"
  ON public.fin_asaas_sync_state FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));

INSERT INTO public.fin_asaas_sync_state (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

CREATE TRIGGER trg_fin_asaas_sync_runs_updated_at
  BEFORE UPDATE ON public.fin_asaas_sync_runs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_fin_asaas_sync_state_updated_at
  BEFORE UPDATE ON public.fin_asaas_sync_state
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX IF NOT EXISTS asaas_charges_updated_at_idx ON public.asaas_charges (updated_at DESC);
CREATE INDEX IF NOT EXISTS asaas_charges_cpf_valor_venc_idx
  ON public.asaas_charges (customer_cpf_cnpj, value, due_date);
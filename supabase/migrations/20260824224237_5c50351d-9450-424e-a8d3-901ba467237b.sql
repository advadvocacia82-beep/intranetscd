-- Etapa 4: classificação por IA, cache, auditoria e aprendizado (aditivo)

ALTER TABLE public.flow_engine_config
  ADD COLUMN IF NOT EXISTS limiar_confianca numeric NOT NULL DEFAULT 0.75,
  ADD COLUMN IF NOT EXISTS max_classificacoes_por_tick integer NOT NULL DEFAULT 20,
  ADD COLUMN IF NOT EXISTS modelo_ia text,
  ADD COLUMN IF NOT EXISTS ia_timeout_ms integer NOT NULL DEFAULT 20000;

ALTER TABLE public.flow_run_tasks
  ADD COLUMN IF NOT EXISTS outcome_justificativa text,
  ADD COLUMN IF NOT EXISTS outcome_modelo text,
  ADD COLUMN IF NOT EXISTS outcome_decidido_em timestamptz;

-- Auditoria de toda classificação (entrada resumida, saída, modelo, confiança, latência)
CREATE TABLE IF NOT EXISTS public.flow_classifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid REFERENCES public.flow_runs(id) ON DELETE CASCADE,
  run_task_id uuid REFERENCES public.flow_run_tasks(id) ON DELETE CASCADE,
  step_id uuid,
  step_key text,
  texto_hash text,
  entrada_resumo text,
  outcomes_permitidos text[] NOT NULL DEFAULT '{}',
  outcome_key text,
  confianca numeric,
  justificativa text,
  modelo text,
  provedor text,
  origem text NOT NULL DEFAULT 'ia',
  cache_hit boolean NOT NULL DEFAULT false,
  tentativas integer NOT NULL DEFAULT 1,
  latencia_ms integer,
  tokens_entrada integer,
  tokens_saida integer,
  custo_estimado numeric,
  erro text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_flow_classifications_task ON public.flow_classifications(run_task_id);
CREATE INDEX IF NOT EXISTS idx_flow_classifications_created ON public.flow_classifications(created_at DESC);

GRANT SELECT ON public.flow_classifications TO authenticated;
GRANT ALL ON public.flow_classifications TO service_role;
ALTER TABLE public.flow_classifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY flow_classifications_read ON public.flow_classifications FOR SELECT TO authenticated
  USING (is_approved(auth.uid()) OR has_role(auth.uid(), 'admin'::app_role));

-- Cache de classificação por (etapa + hash do texto)
CREATE TABLE IF NOT EXISTS public.flow_ia_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chave text NOT NULL UNIQUE,
  step_key text,
  texto_hash text NOT NULL,
  outcomes_hash text,
  outcome_key text NOT NULL,
  confianca numeric NOT NULL DEFAULT 0,
  justificativa text,
  modelo text,
  hits integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.flow_ia_cache TO authenticated;
GRANT ALL ON public.flow_ia_cache TO service_role;
ALTER TABLE public.flow_ia_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY flow_ia_cache_read ON public.flow_ia_cache FOR SELECT TO authenticated
  USING (is_approved(auth.uid()) OR has_role(auth.uid(), 'admin'::app_role));

-- Consumo diário de IA (contador de custo)
CREATE TABLE IF NOT EXISTS public.flow_ia_usage (
  dia date PRIMARY KEY DEFAULT CURRENT_DATE,
  chamadas integer NOT NULL DEFAULT 0,
  cache_hits integer NOT NULL DEFAULT 0,
  tokens_entrada integer NOT NULL DEFAULT 0,
  tokens_saida integer NOT NULL DEFAULT 0,
  custo_estimado numeric NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.flow_ia_usage TO authenticated;
GRANT ALL ON public.flow_ia_usage TO service_role;
ALTER TABLE public.flow_ia_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY flow_ia_usage_read ON public.flow_ia_usage FOR SELECT TO authenticated
  USING (is_approved(auth.uid()) OR has_role(auth.uid(), 'admin'::app_role));

CREATE OR REPLACE FUNCTION public.flow_ia_registrar_uso(
  p_chamadas integer,
  p_cache_hits integer,
  p_tokens_entrada integer,
  p_tokens_saida integer,
  p_custo numeric
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.flow_ia_usage AS u (dia, chamadas, cache_hits, tokens_entrada, tokens_saida, custo_estimado)
  VALUES (CURRENT_DATE, COALESCE(p_chamadas,0), COALESCE(p_cache_hits,0), COALESCE(p_tokens_entrada,0), COALESCE(p_tokens_saida,0), COALESCE(p_custo,0))
  ON CONFLICT (dia) DO UPDATE SET
    chamadas = u.chamadas + COALESCE(p_chamadas,0),
    cache_hits = u.cache_hits + COALESCE(p_cache_hits,0),
    tokens_entrada = u.tokens_entrada + COALESCE(p_tokens_entrada,0),
    tokens_saida = u.tokens_saida + COALESCE(p_tokens_saida,0),
    custo_estimado = u.custo_estimado + COALESCE(p_custo,0),
    updated_at = now();
END;
$$;
REVOKE ALL ON FUNCTION public.flow_ia_registrar_uso(integer,integer,integer,integer,numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.flow_ia_registrar_uso(integer,integer,integer,integer,numeric) TO service_role;

-- Aprendizado: pares (texto original -> resultado correto) vindos de correções humanas
CREATE TABLE IF NOT EXISTS public.flow_learning_examples (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  step_id uuid,
  step_key text,
  version_id uuid,
  outcome_key text NOT NULL,
  texto text NOT NULL,
  origem text NOT NULL DEFAULT 'correcao_humana',
  run_task_id uuid,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_flow_learning_unico
  ON public.flow_learning_examples(COALESCE(step_id, '00000000-0000-0000-0000-000000000000'::uuid), outcome_key, md5(texto));
CREATE INDEX IF NOT EXISTS idx_flow_learning_step ON public.flow_learning_examples(step_key);

GRANT SELECT, INSERT, DELETE ON public.flow_learning_examples TO authenticated;
GRANT ALL ON public.flow_learning_examples TO service_role;
ALTER TABLE public.flow_learning_examples ENABLE ROW LEVEL SECURITY;
CREATE POLICY flow_learning_read ON public.flow_learning_examples FOR SELECT TO authenticated
  USING (is_approved(auth.uid()) OR has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY flow_learning_admin ON public.flow_learning_examples FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
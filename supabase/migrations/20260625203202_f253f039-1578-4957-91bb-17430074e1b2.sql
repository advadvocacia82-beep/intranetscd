-- Comercial: automações
CREATE TABLE IF NOT EXISTS public.comercial_automacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  descricao text,
  ativo boolean NOT NULL DEFAULT true,
  gatilho text NOT NULL CHECK (gatilho IN ('lead_parado','oportunidade_ganha','estagio_mudou','sem_resposta_dias')),
  condicoes jsonb NOT NULL DEFAULT '{}'::jsonb,
  acoes jsonb NOT NULL DEFAULT '[]'::jsonb,
  ultima_execucao timestamptz,
  total_execucoes int NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.comercial_automacoes TO authenticated;
GRANT ALL ON public.comercial_automacoes TO service_role;
ALTER TABLE public.comercial_automacoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "comercial_automacoes_select_approved" ON public.comercial_automacoes
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE POLICY "comercial_automacoes_insert_approved" ON public.comercial_automacoes
  FOR INSERT TO authenticated WITH CHECK (public.is_approved(auth.uid()) AND created_by = auth.uid());
CREATE POLICY "comercial_automacoes_update_owner_admin" ON public.comercial_automacoes
  FOR UPDATE TO authenticated USING (created_by = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "comercial_automacoes_delete_owner_admin" ON public.comercial_automacoes
  FOR DELETE TO authenticated USING (created_by = auth.uid() OR public.has_role(auth.uid(),'admin'));

CREATE TRIGGER trg_comercial_automacoes_updated
  BEFORE UPDATE ON public.comercial_automacoes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.comercial_automacoes_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  automacao_id uuid REFERENCES public.comercial_automacoes(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('success','error','skipped')),
  detalhes jsonb,
  alvo_tipo text,
  alvo_id text,
  erro text,
  executed_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.comercial_automacoes_logs TO authenticated;
GRANT ALL ON public.comercial_automacoes_logs TO service_role;
ALTER TABLE public.comercial_automacoes_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "comercial_automacoes_logs_select" ON public.comercial_automacoes_logs
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE POLICY "comercial_automacoes_logs_insert" ON public.comercial_automacoes_logs
  FOR INSERT TO authenticated WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_comercial_automacoes_logs_automacao ON public.comercial_automacoes_logs(automacao_id, executed_at DESC);
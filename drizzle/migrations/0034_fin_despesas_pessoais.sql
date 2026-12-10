-- Despesas pessoais: controle PRIVADO de cada usuário (casa, carro, cartão, saúde...).
-- Cada linha pertence a quem a criou e SÓ essa pessoa lê/edita/exclui (nem o admin vê).
-- Não entra em nenhum número do escritório (tabela separada de fin_lancamentos).
CREATE TABLE IF NOT EXISTS public.fin_despesas_pessoais (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  descricao text NOT NULL CHECK (length(btrim(descricao)) > 0),
  valor numeric(12,2) NOT NULL CHECK (valor > 0),
  data date NOT NULL,
  categoria text NOT NULL DEFAULT 'Outros',
  forma_pagamento text,
  pago boolean NOT NULL DEFAULT true,
  observacao text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS fin_despesas_pessoais_user_data_idx
  ON public.fin_despesas_pessoais (user_id, data DESC);

ALTER TABLE public.fin_despesas_pessoais ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Despesa pessoal: dono le" ON public.fin_despesas_pessoais;
DROP POLICY IF EXISTS "Despesa pessoal: dono cria" ON public.fin_despesas_pessoais;
DROP POLICY IF EXISTS "Despesa pessoal: dono edita" ON public.fin_despesas_pessoais;
DROP POLICY IF EXISTS "Despesa pessoal: dono exclui" ON public.fin_despesas_pessoais;

CREATE POLICY "Despesa pessoal: dono le" ON public.fin_despesas_pessoais
  FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE POLICY "Despesa pessoal: dono cria" ON public.fin_despesas_pessoais
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND public.is_approved(auth.uid()));

CREATE POLICY "Despesa pessoal: dono edita" ON public.fin_despesas_pessoais
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Despesa pessoal: dono exclui" ON public.fin_despesas_pessoais
  FOR DELETE TO authenticated USING (user_id = auth.uid());

DROP TRIGGER IF EXISTS fin_despesas_pessoais_updated_at ON public.fin_despesas_pessoais;
CREATE TRIGGER fin_despesas_pessoais_updated_at
  BEFORE UPDATE ON public.fin_despesas_pessoais
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

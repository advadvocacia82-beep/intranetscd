-- Financeiro → Acordos Judiciais: CONTROLE de acordos homologados e das parcelas.
-- Tabelas próprias, de propósito FORA de fin_lancamentos: nada aqui entra em Transações,
-- faturamento, relatórios ou ADVBox. O cliente vem de advbox_clients (nunca é criado aqui).

CREATE TABLE IF NOT EXISTS public.fin_acordos_judiciais (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_nome text NOT NULL CHECK (length(btrim(cliente_nome)) > 0),
  cliente_advbox_id bigint,
  cliente_documento text,
  lawsuit_advbox_id bigint,
  numero_processo text,
  parte_contraria text,
  vara text,
  data_acordo date,
  valor_total numeric(14,2) NOT NULL CHECK (valor_total >= 0),
  honorarios_percentual numeric(6,2) CHECK (honorarios_percentual IS NULL OR (honorarios_percentual >= 0 AND honorarios_percentual <= 100)),
  honorarios_valor numeric(14,2) CHECK (honorarios_valor IS NULL OR honorarios_valor >= 0),
  forma_pagamento text,
  status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'quitado', 'descumprido', 'cancelado')),
  observacoes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  deleted_by uuid
);

CREATE INDEX IF NOT EXISTS fin_acordos_judiciais_cliente_idx
  ON public.fin_acordos_judiciais (cliente_advbox_id) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS public.fin_acordos_judiciais_parcelas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  acordo_id uuid NOT NULL REFERENCES public.fin_acordos_judiciais(id) ON DELETE CASCADE,
  numero integer NOT NULL CHECK (numero > 0),
  data_vencimento date NOT NULL,
  valor numeric(14,2) NOT NULL CHECK (valor >= 0),
  data_pagamento date,
  valor_pago numeric(14,2) CHECK (valor_pago IS NULL OR valor_pago >= 0),
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fin_acordos_judiciais_parcelas_numero_uniq UNIQUE (acordo_id, numero)
);

CREATE INDEX IF NOT EXISTS fin_acordos_judiciais_parcelas_venc_idx
  ON public.fin_acordos_judiciais_parcelas (data_vencimento);

-- updated_at + regra "só gestor exclui" (a exclusão do acordo é lógica: deleted_at)
CREATE OR REPLACE FUNCTION public.fin_acordos_judiciais_antes_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  IF TG_TABLE_NAME = 'fin_acordos_judiciais' AND NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN
    IF auth.uid() IS NOT NULL AND public.get_financial_role(auth.uid()) <> 'manager' THEN
      RAISE EXCEPTION 'Somente o gestor do financeiro pode excluir ou restaurar um acordo.';
    END IF;
    NEW.deleted_by := CASE WHEN NEW.deleted_at IS NULL THEN NULL ELSE auth.uid() END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_fin_acordos_judiciais_upd ON public.fin_acordos_judiciais;
CREATE TRIGGER trg_fin_acordos_judiciais_upd
  BEFORE UPDATE ON public.fin_acordos_judiciais
  FOR EACH ROW EXECUTE FUNCTION public.fin_acordos_judiciais_antes_update();

DROP TRIGGER IF EXISTS trg_fin_acordos_judiciais_parcelas_upd ON public.fin_acordos_judiciais_parcelas;
CREATE TRIGGER trg_fin_acordos_judiciais_parcelas_upd
  BEFORE UPDATE ON public.fin_acordos_judiciais_parcelas
  FOR EACH ROW EXECUTE FUNCTION public.fin_acordos_judiciais_antes_update();

-- Permissões: quem tem acesso ao financeiro lê; operador e gestor lançam e editam; só gestor apaga.
ALTER TABLE public.fin_acordos_judiciais ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fin_acordos_judiciais_parcelas ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.fin_acordos_judiciais TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fin_acordos_judiciais_parcelas TO authenticated;
GRANT ALL ON public.fin_acordos_judiciais TO service_role;
GRANT ALL ON public.fin_acordos_judiciais_parcelas TO service_role;

DROP POLICY IF EXISTS "Acordos judiciais: financeiro le" ON public.fin_acordos_judiciais;
CREATE POLICY "Acordos judiciais: financeiro le" ON public.fin_acordos_judiciais
  FOR SELECT TO authenticated USING (public.has_financial_access(auth.uid()));

DROP POLICY IF EXISTS "Acordos judiciais: operador cria" ON public.fin_acordos_judiciais;
CREATE POLICY "Acordos judiciais: operador cria" ON public.fin_acordos_judiciais
  FOR INSERT TO authenticated
  WITH CHECK (public.get_financial_role(auth.uid()) IN ('operator', 'manager'));

DROP POLICY IF EXISTS "Acordos judiciais: operador edita" ON public.fin_acordos_judiciais;
CREATE POLICY "Acordos judiciais: operador edita" ON public.fin_acordos_judiciais
  FOR UPDATE TO authenticated
  USING (public.get_financial_role(auth.uid()) IN ('operator', 'manager'))
  WITH CHECK (public.get_financial_role(auth.uid()) IN ('operator', 'manager'));

DROP POLICY IF EXISTS "Acordos judiciais: gestor apaga" ON public.fin_acordos_judiciais;
CREATE POLICY "Acordos judiciais: gestor apaga" ON public.fin_acordos_judiciais
  FOR DELETE TO authenticated USING (public.get_financial_role(auth.uid()) = 'manager');

DROP POLICY IF EXISTS "Parcelas de acordo: financeiro le" ON public.fin_acordos_judiciais_parcelas;
CREATE POLICY "Parcelas de acordo: financeiro le" ON public.fin_acordos_judiciais_parcelas
  FOR SELECT TO authenticated USING (public.has_financial_access(auth.uid()));

DROP POLICY IF EXISTS "Parcelas de acordo: operador cria" ON public.fin_acordos_judiciais_parcelas;
CREATE POLICY "Parcelas de acordo: operador cria" ON public.fin_acordos_judiciais_parcelas
  FOR INSERT TO authenticated
  WITH CHECK (public.get_financial_role(auth.uid()) IN ('operator', 'manager'));

DROP POLICY IF EXISTS "Parcelas de acordo: operador edita" ON public.fin_acordos_judiciais_parcelas;
CREATE POLICY "Parcelas de acordo: operador edita" ON public.fin_acordos_judiciais_parcelas
  FOR UPDATE TO authenticated
  USING (public.get_financial_role(auth.uid()) IN ('operator', 'manager'))
  WITH CHECK (public.get_financial_role(auth.uid()) IN ('operator', 'manager'));

DROP POLICY IF EXISTS "Parcelas de acordo: operador remove" ON public.fin_acordos_judiciais_parcelas;
CREATE POLICY "Parcelas de acordo: operador remove" ON public.fin_acordos_judiciais_parcelas
  FOR DELETE TO authenticated
  USING (public.get_financial_role(auth.uid()) IN ('operator', 'manager'));

-- Cria o acordo e as parcelas de uma vez (tudo ou nada). Roda com as permissões de quem chama.
CREATE OR REPLACE FUNCTION public.fin_acordo_judicial_criar(p_acordo jsonb, p_parcelas jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF p_parcelas IS NULL OR jsonb_typeof(p_parcelas) <> 'array' OR jsonb_array_length(p_parcelas) = 0 THEN
    RAISE EXCEPTION 'Informe ao menos uma parcela.';
  END IF;

  INSERT INTO public.fin_acordos_judiciais (
    cliente_nome, cliente_advbox_id, cliente_documento, lawsuit_advbox_id, numero_processo,
    parte_contraria, vara, data_acordo, valor_total, honorarios_percentual, honorarios_valor,
    forma_pagamento, status, observacoes
  ) VALUES (
    btrim(p_acordo->>'cliente_nome'),
    NULLIF(p_acordo->>'cliente_advbox_id', '')::bigint,
    NULLIF(p_acordo->>'cliente_documento', ''),
    NULLIF(p_acordo->>'lawsuit_advbox_id', '')::bigint,
    NULLIF(p_acordo->>'numero_processo', ''),
    NULLIF(p_acordo->>'parte_contraria', ''),
    NULLIF(p_acordo->>'vara', ''),
    NULLIF(p_acordo->>'data_acordo', '')::date,
    (p_acordo->>'valor_total')::numeric,
    NULLIF(p_acordo->>'honorarios_percentual', '')::numeric,
    NULLIF(p_acordo->>'honorarios_valor', '')::numeric,
    NULLIF(p_acordo->>'forma_pagamento', ''),
    COALESCE(NULLIF(p_acordo->>'status', ''), 'ativo'),
    NULLIF(p_acordo->>'observacoes', '')
  )
  RETURNING id INTO v_id;

  INSERT INTO public.fin_acordos_judiciais_parcelas (acordo_id, numero, data_vencimento, valor)
  SELECT v_id, (p->>'numero')::integer, (p->>'data_vencimento')::date, (p->>'valor')::numeric
    FROM jsonb_array_elements(p_parcelas) p;

  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.fin_acordo_judicial_criar(jsonb, jsonb) TO authenticated;

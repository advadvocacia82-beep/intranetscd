-- 1. Tabela de supressão (exclusões persistentes de registros vindos de sistemas externos)
CREATE TABLE IF NOT EXISTS public.fin_sync_exclusions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL,
  external_id text NOT NULL,
  reason text,
  cliente_nome text,
  valor numeric(14,2),
  data_referencia date,
  lancamento_id uuid,
  deleted_by uuid,
  deleted_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fin_sync_exclusions_unique UNIQUE (source, external_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.fin_sync_exclusions TO authenticated;
GRANT ALL ON public.fin_sync_exclusions TO service_role;

ALTER TABLE public.fin_sync_exclusions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "fin_sync_exclusions_select" ON public.fin_sync_exclusions;
CREATE POLICY "fin_sync_exclusions_select" ON public.fin_sync_exclusions
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "fin_sync_exclusions_insert" ON public.fin_sync_exclusions;
CREATE POLICY "fin_sync_exclusions_insert" ON public.fin_sync_exclusions
  FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "fin_sync_exclusions_delete" ON public.fin_sync_exclusions;
CREATE POLICY "fin_sync_exclusions_delete" ON public.fin_sync_exclusions
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- 2. Campos de suporte em fin_lancamentos
ALTER TABLE public.fin_lancamentos
  ADD COLUMN IF NOT EXISTS deleted_reason text,
  ADD COLUMN IF NOT EXISTS cliente_nome_manual boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS fin_lancamentos_deleted_at_idx
  ON public.fin_lancamentos (deleted_at) WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS fin_lancamentos_asaas_charge_id_uniq
  ON public.fin_lancamentos (asaas_charge_id) WHERE asaas_charge_id IS NOT NULL;

-- 3. Helper de supressão
CREATE OR REPLACE FUNCTION public.fin_is_suppressed(_source text, _external_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN _external_id IS NULL OR _external_id = '' THEN false
    ELSE EXISTS (
      SELECT 1 FROM public.fin_sync_exclusions
      WHERE source = _source AND external_id = _external_id
    )
  END
$$;

-- 4. Bloqueia recriação de lançamentos excluídos
CREATE OR REPLACE FUNCTION public.fin_lancamentos_block_suppressed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.advbox_transaction_id IS NOT NULL
     AND public.fin_is_suppressed('advbox', NEW.advbox_transaction_id) THEN
    RETURN NULL;
  END IF;
  IF NEW.asaas_charge_id IS NOT NULL
     AND public.fin_is_suppressed('asaas', NEW.asaas_charge_id) THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_fin_lancamentos_block_suppressed ON public.fin_lancamentos;
CREATE TRIGGER trg_fin_lancamentos_block_suppressed
  BEFORE INSERT ON public.fin_lancamentos
  FOR EACH ROW EXECUTE FUNCTION public.fin_lancamentos_block_suppressed();

-- 5. Protege nome de cliente corrigido manualmente e a marcação de exclusão
CREATE OR REPLACE FUNCTION public.fin_lancamentos_protect_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- nome corrigido manualmente nunca é sobrescrito por sincronização
  IF COALESCE(OLD.cliente_nome_manual, false)
     AND NEW.cliente_nome IS DISTINCT FROM OLD.cliente_nome
     AND COALESCE(NEW.cliente_nome_manual, false) = COALESCE(OLD.cliente_nome_manual, false) THEN
    NEW.cliente_nome := OLD.cliente_nome;
  END IF;

  -- registro excluído permanece excluído (sync não "revive")
  IF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL THEN
    NEW.deleted_at := OLD.deleted_at;
    NEW.deleted_by := OLD.deleted_by;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_fin_lancamentos_protect_fields ON public.fin_lancamentos;
CREATE TRIGGER trg_fin_lancamentos_protect_fields
  BEFORE UPDATE ON public.fin_lancamentos
  FOR EACH ROW EXECUTE FUNCTION public.fin_lancamentos_protect_fields();

-- 6. Bloqueia recriação de cobranças Asaas excluídas na Intranet
CREATE OR REPLACE FUNCTION public.asaas_charges_block_suppressed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.asaas_id IS NOT NULL AND public.fin_is_suppressed('asaas', NEW.asaas_id) THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_asaas_charges_block_suppressed ON public.asaas_charges;
CREATE TRIGGER trg_asaas_charges_block_suppressed
  BEFORE INSERT ON public.asaas_charges
  FOR EACH ROW EXECUTE FUNCTION public.asaas_charges_block_suppressed();

-- 7. View unificada: oculta excluídos e prioriza o nome real do cliente Asaas
CREATE OR REPLACE VIEW public.fin_view_unificada AS
 SELECT l.id,
    l.tipo,
    l.valor,
    l.data_vencimento,
    l.data_pagamento,
    l.status,
    l.categoria,
    CASE
      WHEN COALESCE(l.cliente_nome_manual, false) THEN l.cliente_nome
      WHEN l.asaas_charge_id IS NOT NULL THEN COALESCE(
        NULLIF(btrim(COALESCE(acx.customer_name, '')), ''),
        NULLIF(btrim(COALESCE(acu.name, '')), ''),
        l.cliente_nome
      )
      ELSE l.cliente_nome
    END AS cliente_nome,
    l.processo_id,
    l.conta_origem_id,
    l.advbox_transaction_id,
    l.descricao,
    l.origem,
    l.created_by,
    l.created_at,
    l.updated_at,
    l.competencia,
    l.forma_pagamento,
    l.juros_percent,
    l.multa_percent,
    l.valor_juros,
    l.repetir_meses,
    l.pendente_sync_advbox,
    l.asaas_charge_id,
    l.centro_custo_id,
    l.parent_lancamento_id,
    l.observacoes,
    l.sync_error,
    l.sync_attempted_at,
    l.advbox_customer_id,
    l.advbox_cost_center_id,
    l.advbox_category_id,
    l.subtipo_receita,
    l.subtipo_despesa,
    l.reembolsavel,
    l.cliente_advbox_id,
    l.lawsuit_advbox_id,
    l.anexo_urls,
    l.sigilo,
    l.reembolsado_em,
    l.funcionario_nome,
    CASE
      WHEN (l.origem = 'asaas'::text) THEN 'cobranca_pagamento'::text
      WHEN (l.origem = ANY (ARRAY['advbox'::text, 'import_planilha_2026_04'::text, 'import_planilha_2026_04_completo'::text])) THEN 'transacao_advbox'::text
      ELSE 'lancamento'::text
    END AS fonte,
    COALESCE(l.data_pagamento, l.data_vencimento) AS data
   FROM fin_lancamentos l
   LEFT JOIN asaas_charges acx ON acx.asaas_id = l.asaas_charge_id
   LEFT JOIN asaas_customers acu ON acu.asaas_id = acx.asaas_customer_id
  WHERE l.deleted_at IS NULL
UNION ALL
 SELECT ac.id,
    'receita'::text AS tipo,
    (ac.value)::numeric(14,2) AS valor,
    ac.due_date AS data_vencimento,
    ac.payment_date AS data_pagamento,
    CASE
      WHEN (ac.status = ANY (ARRAY['RECEIVED'::text, 'CONFIRMED'::text])) THEN 'pago'::text
      WHEN (ac.status = ANY (ARRAY['REFUNDED'::text, 'CANCELLED'::text, 'DELETED'::text])) THEN 'cancelado'::text
      ELSE 'pendente'::text
    END AS status,
    NULL::text AS categoria,
    COALESCE(NULLIF(btrim(COALESCE(ac.customer_name, '')), ''), NULLIF(btrim(COALESCE(cu.name, '')), '')) AS cliente_nome,
    NULL::text AS processo_id,
    NULL::uuid AS conta_origem_id,
    NULL::text AS advbox_transaction_id,
    COALESCE(ac.description, ('Cobrança Asaas '::text || ac.asaas_id)) AS descricao,
    'asaas'::text AS origem,
    NULL::uuid AS created_by,
    ac.created_at,
    ac.updated_at,
    (date_trunc('month'::text, (COALESCE(ac.payment_date, ac.due_date))::timestamp with time zone))::date AS competencia,
    ac.billing_type AS forma_pagamento,
    NULL::numeric AS juros_percent,
    NULL::numeric AS multa_percent,
    NULL::numeric AS valor_juros,
    NULL::integer AS repetir_meses,
    false AS pendente_sync_advbox,
    ac.asaas_id AS asaas_charge_id,
    NULL::uuid AS centro_custo_id,
    NULL::uuid AS parent_lancamento_id,
    NULL::text AS observacoes,
    NULL::text AS sync_error,
    NULL::timestamp with time zone AS sync_attempted_at,
    NULL::bigint AS advbox_customer_id,
    NULL::bigint AS advbox_cost_center_id,
    NULL::bigint AS advbox_category_id,
    NULL::text AS subtipo_receita,
    NULL::text AS subtipo_despesa,
    false AS reembolsavel,
    NULL::integer AS cliente_advbox_id,
    NULL::integer AS lawsuit_advbox_id,
    NULL::text[] AS anexo_urls,
    false AS sigilo,
    NULL::timestamp with time zone AS reembolsado_em,
    NULL::text AS funcionario_nome,
    'cobranca_pagamento'::text AS fonte,
    COALESCE(ac.payment_date, ac.due_date) AS data
   FROM asaas_charges ac
   LEFT JOIN asaas_customers cu ON cu.asaas_id = ac.asaas_customer_id
  WHERE NOT EXISTS (
      SELECT 1 FROM fin_lancamentos l
       WHERE l.asaas_charge_id = ac.asaas_id
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.fin_sync_exclusions e
       WHERE e.source = 'asaas' AND e.external_id = ac.asaas_id
    );
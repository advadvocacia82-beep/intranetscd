
ALTER TABLE public.portal_clientes
  ADD COLUMN IF NOT EXISTS cpf_digits text
  GENERATED ALWAYS AS (regexp_replace(coalesce(cpf,''), '\D', '', 'g')) STORED;
CREATE INDEX IF NOT EXISTS idx_portal_clientes_cpf_digits ON public.portal_clientes(cpf_digits) WHERE cpf_digits <> '';

ALTER TABLE public.advbox_clients
  ADD COLUMN IF NOT EXISTS cpf_digits text
  GENERATED ALWAYS AS (regexp_replace(coalesce(cpf, document, ''), '\D', '', 'g')) STORED;
CREATE INDEX IF NOT EXISTS idx_advbox_clients_cpf_digits ON public.advbox_clients(cpf_digits) WHERE cpf_digits <> '';

ALTER TABLE public.crm_clientes
  ADD COLUMN IF NOT EXISTS cpf_digits text
  GENERATED ALWAYS AS (regexp_replace(coalesce(cpf_cnpj,''), '\D', '', 'g')) STORED;
CREATE INDEX IF NOT EXISTS idx_crm_clientes_cpf_digits ON public.crm_clientes(cpf_digits) WHERE cpf_digits <> '';

CREATE TABLE IF NOT EXISTS public.portal_vinculo_falhas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portal_cliente_id uuid REFERENCES public.portal_clientes(id) ON DELETE CASCADE,
  cliente_nome text,
  cpf_digits text,
  motivo text NOT NULL,
  detalhes jsonb DEFAULT '{}'::jsonb,
  resolvido boolean NOT NULL DEFAULT false,
  resolvido_at timestamptz,
  resolvido_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_portal_vinculo_falhas_cliente ON public.portal_vinculo_falhas(portal_cliente_id);
CREATE INDEX IF NOT EXISTS idx_portal_vinculo_falhas_open ON public.portal_vinculo_falhas(resolvido, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.portal_vinculo_falhas TO authenticated;
GRANT ALL ON public.portal_vinculo_falhas TO service_role;

ALTER TABLE public.portal_vinculo_falhas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Aprovados leem falhas" ON public.portal_vinculo_falhas;
CREATE POLICY "Aprovados leem falhas" ON public.portal_vinculo_falhas
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

DROP POLICY IF EXISTS "Aprovados gerenciam falhas" ON public.portal_vinculo_falhas;
CREATE POLICY "Aprovados gerenciam falhas" ON public.portal_vinculo_falhas
  FOR ALL TO authenticated
  USING (public.is_approved(auth.uid()))
  WITH CHECK (public.is_approved(auth.uid()));

DROP TRIGGER IF EXISTS trg_portal_vinculo_falhas_updated ON public.portal_vinculo_falhas;
CREATE TRIGGER trg_portal_vinculo_falhas_updated
  BEFORE UPDATE ON public.portal_vinculo_falhas
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP VIEW IF EXISTS public.v_portal_diagnostico;
CREATE VIEW public.v_portal_diagnostico
WITH (security_invoker = on) AS
SELECT
  pc.id AS portal_cliente_id,
  pc.nome,
  pc.cpf,
  pc.cpf_digits,
  pc.status,
  pc.status_sincronizacao,
  pc.ultima_sincronizacao_advbox,
  ac.advbox_id AS advbox_client_id,
  ac.name AS advbox_client_name,
  (SELECT count(*) FROM public.portal_processos_vinculados v WHERE v.portal_cliente_id = pc.id) AS processos_vinculados,
  (SELECT count(*) FROM public.advbox_lawsuits l WHERE l.customer_id::text = ac.advbox_id::text) AS processos_advbox,
  CASE
    WHEN pc.cpf_digits IS NULL OR length(pc.cpf_digits) <> 11 THEN 'cpf_invalido'
    WHEN ac.advbox_id IS NULL THEN 'cliente_nao_encontrado_advbox'
    WHEN NOT EXISTS (SELECT 1 FROM public.advbox_lawsuits l WHERE l.customer_id::text = ac.advbox_id::text) THEN 'sem_processos_no_advbox'
    WHEN NOT EXISTS (SELECT 1 FROM public.portal_processos_vinculados v WHERE v.portal_cliente_id = pc.id) THEN 'sync_pendente'
    ELSE 'ok'
  END AS motivo_provavel
FROM public.portal_clientes pc
LEFT JOIN LATERAL (
  SELECT * FROM public.advbox_clients ac2
  WHERE ac2.cpf_digits = pc.cpf_digits AND coalesce(pc.cpf_digits,'') <> ''
  ORDER BY ac2.updated_at DESC NULLS LAST LIMIT 1
) ac ON true;

GRANT SELECT ON public.v_portal_diagnostico TO authenticated;

CREATE OR REPLACE FUNCTION public.trg_portal_cliente_auto_sync()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_url text := 'https://txopfbocqaznnirfvbvh.supabase.co';
BEGIN
  IF TG_OP = 'INSERT'
     OR (TG_OP = 'UPDATE' AND (
          NEW.cpf IS DISTINCT FROM OLD.cpf
          OR NEW.status IS DISTINCT FROM OLD.status
     )) THEN
    PERFORM net.http_post(
      url := v_url || '/functions/v1/portal-sync-processos',
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := jsonb_build_object('portal_cliente_id', NEW.id)
    );
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_portal_cliente_auto_sync ON public.portal_clientes;
CREATE TRIGGER trg_portal_cliente_auto_sync
  AFTER INSERT OR UPDATE OF cpf, status ON public.portal_clientes
  FOR EACH ROW EXECUTE FUNCTION public.trg_portal_cliente_auto_sync();

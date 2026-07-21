
-- Portal do Cliente — reestruturação
-- 1) portal_clientes: campos adicionais
ALTER TABLE public.portal_clientes
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS bloqueado boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS bloqueado_motivo text,
  ADD COLUMN IF NOT EXISTS ultimo_acesso timestamptz,
  ADD COLUMN IF NOT EXISTS observacoes text,
  ADD COLUMN IF NOT EXISTS whatsapp_verificado boolean NOT NULL DEFAULT false;

-- 2) portal_convites: garantir token e novos status
ALTER TABLE public.portal_convites
  ADD COLUMN IF NOT EXISTS token uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'enviado',
  ADD COLUMN IF NOT EXISTS visualizado_at timestamptz,
  ADD COLUMN IF NOT EXISTS iniciado_at timestamptz,
  ADD COLUMN IF NOT EXISTS concluido_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancelado_at timestamptz,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days');

CREATE UNIQUE INDEX IF NOT EXISTS portal_convites_token_key ON public.portal_convites(token);

-- 3) Trigger updated_at para portal_clientes (idempotente)
DROP TRIGGER IF EXISTS trg_portal_clientes_updated_at ON public.portal_clientes;
CREATE TRIGGER trg_portal_clientes_updated_at
  BEFORE UPDATE ON public.portal_clientes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4) View agregada para o admin
CREATE OR REPLACE VIEW public.v_portal_clientes_admin AS
SELECT
  c.*,
  (SELECT count(*) FROM public.portal_processos_vinculados p WHERE p.portal_cliente_id = c.id) AS total_processos,
  (SELECT max(created_at) FROM public.portal_logs l WHERE l.portal_cliente_id = c.id AND l.acao = 'login') AS ultimo_login_at
FROM public.portal_clientes c;

GRANT SELECT ON public.v_portal_clientes_admin TO authenticated;
GRANT SELECT ON public.v_portal_clientes_admin TO service_role;

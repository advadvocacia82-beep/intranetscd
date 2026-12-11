-- Potenciais leads do WhatsApp Comercial: quem chegou no dia e mandou muitas mensagens (interesse alto).
-- Painel no CRM + relatório diário para um grupo de WhatsApp (remarketing).

-- ─────────── Configuração (linha única) ───────────
CREATE TABLE IF NOT EXISTS public.crm_potenciais_config (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  min_mensagens integer NOT NULL DEFAULT 7 CHECK (min_mensagens BETWEEN 1 AND 200),
  relatorio_ativo boolean NOT NULL DEFAULT false,    -- nada é enviado até um administrador ligar
  hora_envio text NOT NULL DEFAULT '18:00' CHECK (hora_envio ~ '^[0-2][0-9]:[0-5][0-9]$'),
  grupo_id text,
  grupo_nome text,
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.crm_potenciais_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.crm_potenciais_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Potenciais config: aprovados leem" ON public.crm_potenciais_config;
CREATE POLICY "Potenciais config: aprovados leem" ON public.crm_potenciais_config
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Potenciais config: admin altera" ON public.crm_potenciais_config;
CREATE POLICY "Potenciais config: admin altera" ON public.crm_potenciais_config
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
REVOKE INSERT, DELETE ON public.crm_potenciais_config FROM authenticated, anon;
GRANT SELECT, UPDATE ON public.crm_potenciais_config TO authenticated;
GRANT ALL ON public.crm_potenciais_config TO service_role;

-- ─────────── Registro dos envios (um por dia: nunca duplica) ───────────
CREATE TABLE IF NOT EXISTS public.crm_potenciais_envios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  data date NOT NULL,
  chave text NOT NULL UNIQUE,              -- 'auto:AAAA-MM-DD' (automático) ou 'manual:<uuid>'
  grupo_id text,
  grupo_nome text,
  total integer NOT NULL DEFAULT 0,
  mensagem text,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'enviado', 'erro', 'vazio')),
  erro text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  enviado_em timestamptz,
  criado_por uuid
);
CREATE INDEX IF NOT EXISTS idx_crm_potenciais_envios_data ON public.crm_potenciais_envios (data DESC);
ALTER TABLE public.crm_potenciais_envios ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Potenciais envios: aprovados leem" ON public.crm_potenciais_envios;
CREATE POLICY "Potenciais envios: aprovados leem" ON public.crm_potenciais_envios
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
REVOKE INSERT, UPDATE, DELETE ON public.crm_potenciais_envios FROM authenticated, anon;
GRANT SELECT ON public.crm_potenciais_envios TO authenticated;
GRANT ALL ON public.crm_potenciais_envios TO service_role;

-- ─────────── Consulta dos potenciais leads ───────────
-- Conversa do WhatsApp Comercial (não grupo) que ENTROU no período (dia de Fortaleza) e em que o
-- cliente mandou pelo menos p_min mensagens no dia em que entrou. Fica de fora quem já fechou
-- contrato, protocolou ou foi desqualificado.
CREATE OR REPLACE FUNCTION public.crm_potenciais_leads(p_de date, p_ate date, p_min integer DEFAULT NULL)
RETURNS TABLE (
  conversation_id uuid,
  lead_id uuid,
  nome text,
  telefone text,
  dia_entrada date,
  entrou_em timestamptz,
  msgs_cliente_dia integer,
  msgs_cliente_total integer,
  msgs_nossas integer,
  ultima_msg_em timestamptz,
  ultima_msg text,
  ultima_msg_do_cliente boolean,
  etapa text,
  origem text,
  campanha text,
  responsavel_id uuid
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_min integer;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' AND NOT public.is_approved(auth.uid()) THEN
    RAISE EXCEPTION 'sem permissao';
  END IF;
  IF p_de IS NULL OR p_ate IS NULL OR p_ate < p_de OR p_ate - p_de > 366 THEN
    RAISE EXCEPTION 'periodo invalido';
  END IF;
  SELECT coalesce(p_min, c.min_mensagens, 7) INTO v_min FROM public.crm_potenciais_config c WHERE c.id = 1;
  v_min := coalesce(v_min, p_min, 7);

  RETURN QUERY
  WITH conv AS (
    SELECT c.id, c.contact_name, c.contact_phone, c.created_at,
           (c.created_at AT TIME ZONE 'America/Fortaleza')::date AS dia
      FROM public.whatsapp_conversations c
     WHERE c.sector = 'comercial'
       AND coalesce(c.is_group, false) = false
       AND coalesce(c.hidden_due_to_merge, false) = false
       AND c.merged_into_id IS NULL
       AND c.created_at >= (p_de::timestamp AT TIME ZONE 'America/Fortaleza')
       AND c.created_at <  ((p_ate + 1)::timestamp AT TIME ZONE 'America/Fortaleza')
  ), cont AS (
    SELECT m.conversation_id,
           count(*) FILTER (WHERE m.is_from_contact AND (m.created_at AT TIME ZONE 'America/Fortaleza')::date = conv.dia)::int AS cli_dia,
           count(*) FILTER (WHERE m.is_from_contact)::int AS cli_total,
           count(*) FILTER (WHERE NOT m.is_from_contact)::int AS nossas,
           max(m.created_at) AS ultima
      FROM public.whatsapp_messages m
      JOIN conv ON conv.id = m.conversation_id
     GROUP BY m.conversation_id
  )
  SELECT conv.id,
         l.id,
         coalesce(nullif(btrim(l.nome), ''), conv.contact_name),
         coalesce(nullif(btrim(l.telefone), ''), conv.contact_phone),
         conv.dia,
         conv.created_at,
         cont.cli_dia,
         cont.cli_total,
         cont.nossas,
         cont.ultima,
         left(um.content, 160),
         um.is_from_contact,
         l.etapa,
         l.origem,
         l.meta_ads_campaign,
         l.responsavel_id
    FROM conv
    JOIN cont ON cont.conversation_id = conv.id
    LEFT JOIN LATERAL (
      SELECT x.id, x.nome, x.telefone, x.etapa, x.origem, x.meta_ads_campaign, x.responsavel_id
        FROM public.crm_leads x WHERE x.whatsapp_conversation_id = conv.id
       ORDER BY x.created_at LIMIT 1
    ) l ON true
    LEFT JOIN LATERAL (
      SELECT m.content, m.is_from_contact FROM public.whatsapp_messages m
       WHERE m.conversation_id = conv.id ORDER BY m.created_at DESC LIMIT 1
    ) um ON true
   WHERE cont.cli_dia >= v_min
     AND coalesce(l.etapa, '') NOT IN ('contrato_assinado', 'protocolado_inss', 'desqualificado')
   ORDER BY conv.dia DESC, cont.cli_dia DESC;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.crm_potenciais_leads(date, date, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crm_potenciais_leads(date, date, integer) TO authenticated, service_role;

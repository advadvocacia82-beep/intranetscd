-- lovable-cron-fallback-reviewed: Required five-minute time-based CRM transitions and reminders; 288 runs/day per job and recurring cost explained to the owner.
-- CRM Comercial: funil do BPC/LOAS, automação de follow-up por tempo sem resposta e follow-ups (lembretes).
--
-- Caminho principal: 1 Novo lead → … → 10 Protocolado no INSS.
-- Leads que param de responder: Follow-up 1 (24h) → Follow-up 2 (+3 dias) → Follow-up 3 (+7 dias)
-- → Sem retorno – reativação. Se o lead volta a responder em qualquer follow-up, volta para
-- "Em atendimento – qualificação". Tudo configurável em crm_funil_config.

-- ─────────── 1. Etapas do funil ───────────
-- Slugs antigos são reaproveitados (novo_lead, em_qualificacao, qualificado), assim a sincronização
-- do WhatsApp (que cria leads em "novo_lead") continua funcionando.
INSERT INTO public.crm_pipeline_stages (name, slug, color, emoji, position, is_active) VALUES
  ('Novo lead - mandou oi',                   'novo_lead',               '#facc15', '🟡', 1,  true),
  ('Não atendeu / não respondeu',             'nao_respondeu',           '#fb923c', '📵', 2,  true),
  ('Em atendimento - qualificação',           'em_qualificacao',         '#f97316', '💬', 3,  true),
  ('Qualificado - tem perfil',                'qualificado',             '#3b82f6', '🔵', 4,  true),
  ('CadÚnico pendente',                       'cadunico_pendente',       '#8b5cf6', '🏛️', 5,  true),
  ('Aguardando documentação',                 'aguardando_documentacao', '#a855f7', '📂', 6,  true),
  ('Documentação em análise',                 'documentacao_analise',    '#0ea5e9', '🔎', 7,  true),
  ('Contrato enviado',                        'contrato_enviado',        '#f59e0b', '📝', 8,  true),
  ('Contrato assinado',                       'contrato_assinado',       '#10b981', '✍️', 9,  true),
  ('Protocolado no INSS',                     'protocolado_inss',        '#059669', '✅', 10, true),
  ('Follow-up 1 - parou de responder (24h)',  'followup_1',              '#eab308', '⏰', 11, true),
  ('Follow-up 2 (3 dias)',                    'followup_2',              '#ea580c', '⏰', 12, true),
  ('Follow-up 3 - última tentativa (7 dias)', 'followup_3',              '#dc2626', '⏰', 13, true),
  ('Sem retorno - reativação',                'reativacao',              '#64748b', '♻️', 14, true),
  ('Desqualificado - sem perfil',             'desqualificado',          '#3f3f46', '⛔', 15, true)
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name, color = EXCLUDED.color, emoji = EXCLUDED.emoji,
      position = EXCLUDED.position, is_active = true, updated_at = now();

-- Leads nas etapas antigas vão para a equivalente do funil novo (registrado no histórico como "migracao_funil").
ALTER TABLE public.crm_leads DISABLE TRIGGER crm_leads_stage_guard;
WITH mapa(antigo, novo) AS (VALUES
  ('primeiro_contato',    'em_qualificacao'),
  ('encaminhado_humano',  'em_qualificacao'),
  ('em_atendimento',      'em_qualificacao'),
  ('agendamento_marcado', 'em_qualificacao'),
  ('proposta_enviada',    'contrato_enviado'),
  ('cliente_fechado',     'contrato_assinado'),
  ('perdido',             'reativacao')
), movidos AS (
  UPDATE public.crm_leads l
     SET etapa = m.novo, stage_change_source = 'migracao_funil', stage_updated_at = now(), updated_at = now()
    FROM mapa m
   WHERE l.etapa = m.antigo
  RETURNING l.id, m.antigo, m.novo
)
INSERT INTO public.crm_pipeline_events (lead_id, tipo, from_stage, to_stage, is_manual, payload)
SELECT id, 'migracao_funil', antigo, novo, false, jsonb_build_object('motivo', 'Novo funil BPC/LOAS')
  FROM movidos;
ALTER TABLE public.crm_leads ENABLE TRIGGER crm_leads_stage_guard;

UPDATE public.crm_pipeline_stages SET is_active = false, updated_at = now()
 WHERE slug IN ('primeiro_contato', 'encaminhado_humano', 'em_atendimento', 'agendamento_marcado',
                'proposta_enviada', 'cliente_fechado', 'perdido');

-- A trava de etapa bloqueia automações em leads movidos à mão. A automação do funil (regras
-- definidas pelo escritório: tempo sem resposta / lead respondeu) passa por ela, como pedido.
CREATE OR REPLACE FUNCTION public.trg_crm_leads_stage_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_source text;
  v_exists boolean;
BEGIN
  IF NEW.etapa IS NOT DISTINCT FROM OLD.etapa THEN
    RETURN NEW;
  END IF;

  IF lower(COALESCE(NEW.stage_change_source, '')) = 'manual' THEN
    v_source := 'manual';
  ELSIF NEW.stage_change_source IS DISTINCT FROM OLD.stage_change_source
        AND NEW.stage_change_source IS NOT NULL THEN
    v_source := NEW.stage_change_source;
  ELSE
    v_source := 'automation';
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.crm_pipeline_stages WHERE slug = NEW.etapa)
    INTO v_exists;

  IF NOT v_exists THEN
    IF v_source = 'manual' THEN
      RAISE EXCEPTION 'Etapa "%" não existe no funil', NEW.etapa;
    END IF;
    NEW.etapa := OLD.etapa;
    NEW.stage_change_source := OLD.stage_change_source;
    RETURN NEW;
  END IF;

  IF v_source NOT IN ('manual', 'funil_auto') AND COALESCE(OLD.manual_stage_override, false) THEN
    NEW.etapa := OLD.etapa;
    NEW.stage_change_source := OLD.stage_change_source;
    NEW.stage_updated_at := OLD.stage_updated_at;
    NEW.stage_updated_by := OLD.stage_updated_by;
    RETURN NEW;
  END IF;

  NEW.stage_change_source := v_source;
  NEW.stage_updated_at := now();
  NEW.manual_stage_override := (v_source = 'manual') OR COALESCE(OLD.manual_stage_override, false);
  IF v_source = 'manual' THEN
    NEW.stage_updated_by := COALESCE(NEW.stage_updated_by, auth.uid());
    NEW.manual_override_at := now();
  END IF;
  RETURN NEW;
END;
$$;

-- ─────────── 2. Configuração da automação (linha única) ───────────
CREATE TABLE IF NOT EXISTS public.crm_funil_config (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  ativo boolean NOT NULL DEFAULT true,
  horas_followup_1 integer NOT NULL DEFAULT 24 CHECK (horas_followup_1 BETWEEN 1 AND 720),
  dias_followup_2 integer NOT NULL DEFAULT 3 CHECK (dias_followup_2 BETWEEN 1 AND 90),
  dias_followup_3 integer NOT NULL DEFAULT 7 CHECK (dias_followup_3 BETWEEN 1 AND 90),
  dias_reativacao integer NOT NULL DEFAULT 7 CHECK (dias_reativacao BETWEEN 1 AND 180),
  -- fases de atendimento: ficar sem resposta nelas leva ao Follow-up 1
  etapas_monitoradas text[] NOT NULL DEFAULT ARRAY[
    'novo_lead', 'nao_respondeu', 'em_qualificacao', 'qualificado', 'cadunico_pendente',
    'aguardando_documentacao', 'contrato_enviado']::text[],
  etapa_retorno text NOT NULL DEFAULT 'em_qualificacao',
  -- mensagem de cada follow-up (resposta rápida do Comercial) e se sai sozinha ou com 1 clique
  resposta_followup_1 uuid REFERENCES public.wa_respostas_rapidas(id) ON DELETE SET NULL,
  resposta_followup_2 uuid REFERENCES public.wa_respostas_rapidas(id) ON DELETE SET NULL,
  resposta_followup_3 uuid REFERENCES public.wa_respostas_rapidas(id) ON DELETE SET NULL,
  envio_automatico boolean NOT NULL DEFAULT false,   -- começa com lembrete + 1 clique
  hora_envio_inicio text NOT NULL DEFAULT '08:00' CHECK (hora_envio_inicio ~ '^[0-2][0-9]:[0-5][0-9]$'),
  hora_envio_fim text NOT NULL DEFAULT '19:00' CHECK (hora_envio_fim ~ '^[0-2][0-9]:[0-5][0-9]$'),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_por uuid
);
INSERT INTO public.crm_funil_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.crm_funil_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Funil config: aprovados leem" ON public.crm_funil_config;
CREATE POLICY "Funil config: aprovados leem" ON public.crm_funil_config
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Funil config: admin altera" ON public.crm_funil_config;
CREATE POLICY "Funil config: admin altera" ON public.crm_funil_config
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
REVOKE INSERT, DELETE ON public.crm_funil_config FROM authenticated, anon;
GRANT SELECT, UPDATE ON public.crm_funil_config TO authenticated;
GRANT ALL ON public.crm_funil_config TO service_role;

-- ─────────── 3. Follow-ups ───────────
CREATE TABLE IF NOT EXISTS public.crm_followups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.crm_leads(id) ON DELETE CASCADE,
  agendado_para timestamptz NOT NULL,
  resposta_id uuid REFERENCES public.wa_respostas_rapidas(id) ON DELETE SET NULL,
  mensagem text,                         -- texto livre (quando não usa resposta rápida)
  observacao text,
  status text NOT NULL DEFAULT 'pendente'
    CHECK (status IN ('pendente', 'enviando', 'enviado', 'feito', 'cancelado', 'pulado')),
  motivo text,
  origem text NOT NULL DEFAULT 'manual' CHECK (origem IN ('manual', 'funil')),
  etapa text,                            -- followup_1/2/3 quando criado pela automação
  automatico boolean NOT NULL DEFAULT false,
  tentativas integer NOT NULL DEFAULT 0,
  responsavel_id uuid,
  lembrete_em timestamptz,
  criado_em timestamptz NOT NULL DEFAULT now(),
  criado_por uuid,
  concluido_em timestamptz,
  concluido_por uuid
);
CREATE INDEX IF NOT EXISTS idx_crm_followups_pendentes ON public.crm_followups (agendado_para) WHERE status = 'pendente';
CREATE INDEX IF NOT EXISTS idx_crm_followups_lead ON public.crm_followups (lead_id, agendado_para);
-- um follow-up automático por lead e etapa (a automação nunca duplica)
CREATE UNIQUE INDEX IF NOT EXISTS ux_crm_followups_funil_pendente
  ON public.crm_followups (lead_id, etapa) WHERE origem = 'funil' AND status IN ('pendente', 'enviando');

ALTER TABLE public.crm_followups ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Followups: aprovados leem" ON public.crm_followups;
CREATE POLICY "Followups: aprovados leem" ON public.crm_followups
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Followups: aprovados criam" ON public.crm_followups;
CREATE POLICY "Followups: aprovados criam" ON public.crm_followups
  FOR INSERT TO authenticated WITH CHECK (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Followups: aprovados alteram" ON public.crm_followups;
CREATE POLICY "Followups: aprovados alteram" ON public.crm_followups
  FOR UPDATE TO authenticated USING (public.is_approved(auth.uid())) WITH CHECK (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Followups: admin apaga" ON public.crm_followups;
CREATE POLICY "Followups: admin apaga" ON public.crm_followups
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_followups TO authenticated;
GRANT ALL ON public.crm_followups TO service_role;

-- ─────────── 4. Lead voltou a responder ───────────
-- Mensagem do cliente numa conversa ligada a um lead em follow-up/reativação/"não respondeu":
-- volta para "Em atendimento – qualificação" e encerra os follow-ups automáticos pendentes.
CREATE OR REPLACE FUNCTION public.crm_funil_lead_respondeu()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cfg public.crm_funil_config%ROWTYPE;
  r record;
BEGIN
  IF NEW.is_from_contact IS NOT TRUE OR NEW.conversation_id IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO v_cfg FROM public.crm_funil_config WHERE id = 1;
  IF NOT FOUND OR NOT v_cfg.ativo THEN RETURN NULL; END IF;

  FOR r IN
    SELECT id, etapa FROM public.crm_leads
     WHERE whatsapp_conversation_id = NEW.conversation_id
       AND etapa IN ('followup_1', 'followup_2', 'followup_3', 'reativacao', 'nao_respondeu')
  LOOP
    UPDATE public.crm_leads
       SET etapa = v_cfg.etapa_retorno, stage_change_source = 'funil_auto', updated_at = now()
     WHERE id = r.id;
    INSERT INTO public.crm_pipeline_events (lead_id, tipo, from_stage, to_stage, is_manual, payload)
    VALUES (r.id, 'funil_lead_respondeu', r.etapa, v_cfg.etapa_retorno, false,
            jsonb_build_object('mensagem_id', NEW.id));
    UPDATE public.crm_followups
       SET status = 'pulado', motivo = 'Lead respondeu', concluido_em = now()
     WHERE lead_id = r.id AND origem = 'funil' AND status = 'pendente';
  END LOOP;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_crm_funil_lead_respondeu ON public.whatsapp_messages;
CREATE TRIGGER trg_crm_funil_lead_respondeu
  AFTER INSERT ON public.whatsapp_messages
  FOR EACH ROW EXECUTE FUNCTION public.crm_funil_lead_respondeu();

-- ─────────── 5. Tempo sem resposta → próxima fase de follow-up ───────────
-- índice para achar rápido a última mensagem de cada lado da conversa
CREATE INDEX IF NOT EXISTS idx_wa_messages_conv_lado_data
  ON public.whatsapp_messages (conversation_id, is_from_contact, created_at DESC);

-- Roda a cada 5 minutos. "Sem resposta" = a última mensagem da conversa foi NOSSA e o cliente
-- não respondeu depois dela. Cada mudança gera o follow-up da fase (lembrete ou envio automático).
CREATE OR REPLACE FUNCTION public.crm_funil_avancar()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cfg public.crm_funil_config%ROWTYPE;
  v_n integer := 0;
  r record;
  v_destino text;
  v_resp uuid;
BEGIN
  SELECT * INTO v_cfg FROM public.crm_funil_config WHERE id = 1;
  IF NOT FOUND OR NOT v_cfg.ativo THEN RETURN 0; END IF;

  FOR r IN
    WITH ult AS (
      SELECT l.id, l.etapa, l.responsavel_id, coalesce(l.stage_updated_at, l.updated_at, l.created_at) AS na_etapa_desde,
             (SELECT max(m.created_at) FROM public.whatsapp_messages m
               WHERE m.conversation_id = l.whatsapp_conversation_id AND m.is_from_contact) AS ult_cliente,
             (SELECT max(m.created_at) FROM public.whatsapp_messages m
               WHERE m.conversation_id = l.whatsapp_conversation_id AND NOT m.is_from_contact) AS ult_nossa
        FROM public.crm_leads l
       WHERE l.whatsapp_conversation_id IS NOT NULL
         AND (l.etapa = ANY (v_cfg.etapas_monitoradas) OR l.etapa IN ('followup_1', 'followup_2', 'followup_3'))
    )
    SELECT * FROM ult
     WHERE ult_nossa IS NOT NULL AND (ult_cliente IS NULL OR ult_nossa > ult_cliente)
  LOOP
    v_destino := NULL; v_resp := NULL;
    IF r.etapa = ANY (v_cfg.etapas_monitoradas)
       AND r.ult_nossa <= now() - make_interval(hours => v_cfg.horas_followup_1) THEN
      v_destino := 'followup_1'; v_resp := v_cfg.resposta_followup_1;
    ELSIF r.etapa = 'followup_1' AND r.na_etapa_desde <= now() - make_interval(days => v_cfg.dias_followup_2) THEN
      v_destino := 'followup_2'; v_resp := v_cfg.resposta_followup_2;
    ELSIF r.etapa = 'followup_2' AND r.na_etapa_desde <= now() - make_interval(days => v_cfg.dias_followup_3) THEN
      v_destino := 'followup_3'; v_resp := v_cfg.resposta_followup_3;
    ELSIF r.etapa = 'followup_3' AND r.na_etapa_desde <= now() - make_interval(days => v_cfg.dias_reativacao) THEN
      v_destino := 'reativacao';
    END IF;
    CONTINUE WHEN v_destino IS NULL;

    UPDATE public.crm_leads
       SET etapa = v_destino, stage_change_source = 'funil_auto', updated_at = now()
     WHERE id = r.id;
    INSERT INTO public.crm_pipeline_events (lead_id, tipo, from_stage, to_stage, is_manual, payload)
    VALUES (r.id, 'funil_sem_resposta', r.etapa, v_destino, false,
            jsonb_build_object('ultima_nossa', r.ult_nossa, 'ultima_cliente', r.ult_cliente));
    -- follow-ups pendentes da fase anterior perdem a vez
    UPDATE public.crm_followups SET status = 'pulado', motivo = 'Lead passou para ' || v_destino, concluido_em = now()
     WHERE lead_id = r.id AND origem = 'funil' AND status = 'pendente';
    IF v_destino <> 'reativacao' THEN
      INSERT INTO public.crm_followups (lead_id, agendado_para, resposta_id, origem, etapa, automatico, responsavel_id)
      VALUES (r.id, now(), v_resp, 'funil', v_destino, v_cfg.envio_automatico AND v_resp IS NOT NULL, r.responsavel_id)
      ON CONFLICT DO NOTHING;
    END IF;
    v_n := v_n + 1;
  END LOOP;
  RETURN v_n;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.crm_funil_avancar() FROM PUBLIC, anon, authenticated;

-- ─────────── 6. Lembretes na intranet (sino) ───────────
CREATE OR REPLACE FUNCTION public.crm_followups_gerar_lembretes()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE n integer := 0;
BEGIN
  WITH vencidos AS (
    UPDATE public.crm_followups f
       SET lembrete_em = now()
     WHERE f.status = 'pendente' AND NOT f.automatico AND f.lembrete_em IS NULL AND f.agendado_para <= now()
     RETURNING f.id, f.lead_id, f.responsavel_id, f.criado_por
  ), alvo AS (
    SELECT v.id, coalesce(v.responsavel_id, l.responsavel_id, v.criado_por) AS user_id, l.nome
      FROM vencidos v JOIN public.crm_leads l ON l.id = v.lead_id
  ), ins AS (
    INSERT INTO public.notifications (user_id, type, title, body, link, metadata)
    SELECT a.user_id, 'crm_followup', 'Follow-up: ' || coalesce(a.nome, 'lead'),
           'Hora de falar com ' || coalesce(a.nome, 'o lead') || '. Envie com 1 clique no CRM.',
           '/comercial/crm?aba=followups', jsonb_build_object('followup_id', a.id)
      FROM alvo a WHERE a.user_id IS NOT NULL
    RETURNING 1
  )
  SELECT count(*) INTO n FROM ins;
  RETURN n;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.crm_followups_gerar_lembretes() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  PERFORM cron.unschedule('crm-funil-followups');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;
SELECT cron.schedule('crm-funil-followups', '*/5 * * * *',
  $cron$SELECT public.crm_funil_avancar(); SELECT public.crm_followups_gerar_lembretes();$cron$);

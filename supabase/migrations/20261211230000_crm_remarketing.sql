-- Remarketing do CRM Comercial: campanhas para listas de leads com envio em lotes pelo WhatsApp Comercial.
-- Segurança anti-bloqueio do número: aprovação humana obrigatória, limite diário, horário comercial,
-- intervalo aleatório entre mensagens, opt-out ("SAIR"/"PARAR") permanente e nunca para clientes.

-- ─────────── Opt-out (quem pediu para não receber) ───────────
CREATE TABLE IF NOT EXISTS public.crm_remarketing_optout (
  telefone_chave text PRIMARY KEY,          -- DDD + 8 últimos dígitos (pega com e sem o nono dígito)
  conversation_id uuid,
  motivo text,
  criado_em timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.crm_telefone_chave(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE WHEN length(d) >= 10 THEN left(d, 2) || right(d, 8) ELSE NULL END
    FROM (SELECT CASE WHEN length(x) >= 12 AND left(x, 2) = '55' THEN substr(x, 3) ELSE x END AS d
            FROM (SELECT regexp_replace(coalesce(p, ''), '\D', '', 'g') AS x) a) b;
$$;

-- ─────────── Campanhas ───────────
CREATE TABLE IF NOT EXISTS public.crm_remarketing_campanhas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL CHECK (char_length(nome) BETWEEN 1 AND 120),
  publico jsonb NOT NULL,                   -- {tipo, de, ate, min_mensagens, etapas[], dias_sem_resposta}
  resposta_id uuid REFERENCES public.wa_respostas_rapidas(id) ON DELETE RESTRICT,
  incluir_saida boolean NOT NULL DEFAULT true,   -- rodapé "Para não receber mais, responda SAIR."
  status text NOT NULL DEFAULT 'rascunho'
    CHECK (status IN ('rascunho', 'aprovada', 'pausada', 'concluida', 'cancelada')),
  limite_diario integer NOT NULL DEFAULT 40 CHECK (limite_diario BETWEEN 1 AND 300),
  intervalo_min_seg integer NOT NULL DEFAULT 25 CHECK (intervalo_min_seg BETWEEN 10 AND 600),
  intervalo_max_seg integer NOT NULL DEFAULT 60 CHECK (intervalo_max_seg BETWEEN 10 AND 900),
  hora_inicio text NOT NULL DEFAULT '09:00' CHECK (hora_inicio ~ '^[0-2][0-9]:[0-5][0-9]$'),
  hora_fim text NOT NULL DEFAULT '18:00' CHECK (hora_fim ~ '^[0-2][0-9]:[0-5][0-9]$'),
  total integer NOT NULL DEFAULT 0,
  criado_em timestamptz NOT NULL DEFAULT now(),
  criado_por uuid,
  aprovado_em timestamptz,
  aprovado_por uuid,
  concluido_em timestamptz,
  ultimo_envio_em timestamptz,
  CHECK (intervalo_max_seg >= intervalo_min_seg)
);

CREATE TABLE IF NOT EXISTS public.crm_remarketing_destinatarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campanha_id uuid NOT NULL REFERENCES public.crm_remarketing_campanhas(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL,
  lead_id uuid,
  nome text,
  telefone text,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'enviando', 'enviado', 'erro', 'pulado')),
  motivo text,
  enviado_em timestamptz,
  travado_em timestamptz,                   -- quando entrou em "enviando"
  respondeu_em timestamptz,
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campanha_id, conversation_id)
);
CREATE INDEX IF NOT EXISTS idx_crm_rmk_dest_fila ON public.crm_remarketing_destinatarios (campanha_id, status);
CREATE INDEX IF NOT EXISTS idx_crm_rmk_dest_conv ON public.crm_remarketing_destinatarios (conversation_id, enviado_em DESC);

ALTER TABLE public.crm_remarketing_optout ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_remarketing_campanhas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_remarketing_destinatarios ENABLE ROW LEVEL SECURITY;

-- leitura para a equipe aprovada; criar/alterar campanha só administrador; destinatários só pelo servidor
DROP POLICY IF EXISTS "Rmk optout: aprovados leem" ON public.crm_remarketing_optout;
CREATE POLICY "Rmk optout: aprovados leem" ON public.crm_remarketing_optout
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Rmk optout: admin gerencia" ON public.crm_remarketing_optout;
CREATE POLICY "Rmk optout: admin gerencia" ON public.crm_remarketing_optout
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Rmk campanhas: aprovados leem" ON public.crm_remarketing_campanhas;
CREATE POLICY "Rmk campanhas: aprovados leem" ON public.crm_remarketing_campanhas
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
DROP POLICY IF EXISTS "Rmk campanhas: admin cria" ON public.crm_remarketing_campanhas;
CREATE POLICY "Rmk campanhas: admin cria" ON public.crm_remarketing_campanhas
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin') AND status = 'rascunho');
DROP POLICY IF EXISTS "Rmk campanhas: admin altera" ON public.crm_remarketing_campanhas;
CREATE POLICY "Rmk campanhas: admin altera" ON public.crm_remarketing_campanhas
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Rmk campanhas: admin apaga rascunho" ON public.crm_remarketing_campanhas;
CREATE POLICY "Rmk campanhas: admin apaga rascunho" ON public.crm_remarketing_campanhas
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin') AND status = 'rascunho');
DROP POLICY IF EXISTS "Rmk destinatarios: aprovados leem" ON public.crm_remarketing_destinatarios;
CREATE POLICY "Rmk destinatarios: aprovados leem" ON public.crm_remarketing_destinatarios
  FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_remarketing_optout, public.crm_remarketing_campanhas TO authenticated;
GRANT SELECT ON public.crm_remarketing_destinatarios TO authenticated;
GRANT ALL ON public.crm_remarketing_optout, public.crm_remarketing_campanhas, public.crm_remarketing_destinatarios TO service_role;

-- Aprovar não pode ser feito com UPDATE direto: só pela função crm_remarketing_aprovar (monta a lista).
CREATE OR REPLACE FUNCTION public.crm_remarketing_guarda_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'aprovada' AND OLD.status = 'rascunho' AND current_setting('app.rmk_aprovando', true) IS DISTINCT FROM 'sim' THEN
      RAISE EXCEPTION 'Use "Aprovar e iniciar" para aprovar a campanha';
    END IF;
    IF OLD.status IN ('concluida', 'cancelada') THEN
      RAISE EXCEPTION 'Campanha encerrada não pode mudar de situação';
    END IF;
  END IF;
  -- público e mensagem ficam congelados depois da aprovação
  IF OLD.status <> 'rascunho' AND (NEW.publico IS DISTINCT FROM OLD.publico OR NEW.resposta_id IS DISTINCT FROM OLD.resposta_id) THEN
    RAISE EXCEPTION 'Público e mensagem não podem mudar depois da aprovação';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_crm_remarketing_guarda_status ON public.crm_remarketing_campanhas;
CREATE TRIGGER trg_crm_remarketing_guarda_status
  BEFORE UPDATE ON public.crm_remarketing_campanhas
  FOR EACH ROW EXECUTE FUNCTION public.crm_remarketing_guarda_status();

-- ─────────── Público ───────────
-- tipo = 'potenciais': potenciais leads do período (mesma regra da aba Potenciais)
-- tipo = 'etapas': leads nas etapas escolhidas (ex.: reativacao, followup_3)
-- tipo = 'sem_resposta': última mensagem foi nossa há pelo menos N dias
-- Sempre fora: grupos, quem pediu SAIR, clientes (contrato assinado / protocolado), desqualificados,
-- quem recebeu remarketing nos últimos 7 dias e quem já está nesta campanha.
CREATE OR REPLACE FUNCTION public.crm_remarketing_publico(p_publico jsonb, p_campanha uuid DEFAULT NULL)
RETURNS TABLE (conversation_id uuid, lead_id uuid, nome text, telefone text, etapa text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tipo text := coalesce(p_publico->>'tipo', '');
  v_de date := nullif(p_publico->>'de', '')::date;
  v_ate date := nullif(p_publico->>'ate', '')::date;
  v_min int := coalesce(nullif(p_publico->>'min_mensagens', '')::int, 7);
  v_dias int := greatest(coalesce(nullif(p_publico->>'dias_sem_resposta', '')::int, 3), 1);
  v_etapas text[] := coalesce(ARRAY(SELECT jsonb_array_elements_text(p_publico->'etapas')), ARRAY[]::text[]);
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'apenas administradores';
  END IF;

  RETURN QUERY
  WITH base AS (
    SELECT p.conversation_id AS conv_id, p.lead_id AS l_id, p.nome AS n, p.telefone AS t, p.etapa AS e
      FROM public.crm_potenciais_leads(coalesce(v_de, current_date), coalesce(v_ate, current_date), v_min) p
     WHERE v_tipo = 'potenciais'
    UNION ALL
    SELECT l.whatsapp_conversation_id, l.id, l.nome, l.telefone, l.etapa
      FROM public.crm_leads l
     WHERE v_tipo = 'etapas' AND l.etapa = ANY (v_etapas) AND l.whatsapp_conversation_id IS NOT NULL
    UNION ALL
    SELECT l.whatsapp_conversation_id, l.id, l.nome, l.telefone, l.etapa
      FROM public.crm_leads l
     WHERE v_tipo = 'sem_resposta' AND l.whatsapp_conversation_id IS NOT NULL
       AND (SELECT max(m.created_at) FROM public.whatsapp_messages m
             WHERE m.conversation_id = l.whatsapp_conversation_id AND NOT m.is_from_contact)
           <= now() - make_interval(days => v_dias)
       AND coalesce((SELECT max(m.created_at) FROM public.whatsapp_messages m
             WHERE m.conversation_id = l.whatsapp_conversation_id AND m.is_from_contact), 'epoch'::timestamptz)
           < (SELECT max(m.created_at) FROM public.whatsapp_messages m
             WHERE m.conversation_id = l.whatsapp_conversation_id AND NOT m.is_from_contact)
  ), uniq AS (
    SELECT DISTINCT ON (b.conv_id) b.* FROM base b WHERE b.conv_id IS NOT NULL ORDER BY b.conv_id
  )
  SELECT u.conv_id, u.l_id, coalesce(nullif(btrim(u.n), ''), c.contact_name), coalesce(nullif(btrim(u.t), ''), c.contact_phone), u.e
    FROM uniq u
    JOIN public.whatsapp_conversations c ON c.id = u.conv_id
   WHERE c.sector = 'comercial'
     AND coalesce(c.is_group, false) = false
     AND c.merged_into_id IS NULL
     AND coalesce(u.e, '') NOT IN ('contrato_assinado', 'protocolado_inss', 'desqualificado')
     AND NOT EXISTS (SELECT 1 FROM public.crm_remarketing_optout o
                      WHERE o.telefone_chave = public.crm_telefone_chave(c.contact_phone)
                         OR o.conversation_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM public.crm_remarketing_destinatarios d
                      WHERE d.conversation_id = c.id
                        AND (d.campanha_id = p_campanha
                             OR (d.status = 'enviado' AND d.enviado_em > now() - interval '7 days')))
   ORDER BY 3;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.crm_remarketing_publico(jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crm_remarketing_publico(jsonb, uuid) TO authenticated, service_role;

-- ─────────── Aprovar e iniciar (administrador) ───────────
CREATE OR REPLACE FUNCTION public.crm_remarketing_aprovar(p_campanha uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_c public.crm_remarketing_campanhas%ROWTYPE;
  v_n integer;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'apenas administradores';
  END IF;
  SELECT * INTO v_c FROM public.crm_remarketing_campanhas WHERE id = p_campanha FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'campanha não encontrada'; END IF;
  IF v_c.status <> 'rascunho' THEN RAISE EXCEPTION 'campanha já aprovada ou encerrada'; END IF;
  IF v_c.resposta_id IS NULL THEN RAISE EXCEPTION 'escolha a mensagem da campanha'; END IF;

  INSERT INTO public.crm_remarketing_destinatarios (campanha_id, conversation_id, lead_id, nome, telefone)
  SELECT p_campanha, p.conversation_id, p.lead_id, p.nome, p.telefone
    FROM public.crm_remarketing_publico(v_c.publico, p_campanha) p
  ON CONFLICT (campanha_id, conversation_id) DO NOTHING;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n = 0 THEN RAISE EXCEPTION 'o público da campanha está vazio'; END IF;

  PERFORM set_config('app.rmk_aprovando', 'sim', true);
  UPDATE public.crm_remarketing_campanhas
     SET status = 'aprovada', total = v_n, aprovado_em = now(), aprovado_por = auth.uid()
   WHERE id = p_campanha;
  RETURN v_n;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.crm_remarketing_aprovar(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crm_remarketing_aprovar(uuid) TO authenticated;

-- ─────────── Mensagem do cliente: opt-out e resposta à campanha ───────────
CREATE OR REPLACE FUNCTION public.crm_remarketing_mensagem_recebida()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_txt text;
  v_tel text;
BEGIN
  IF NEW.is_from_contact IS NOT TRUE OR NEW.conversation_id IS NULL THEN RETURN NULL; END IF;

  -- respondeu a uma campanha (primeira resposta depois do envio)
  UPDATE public.crm_remarketing_destinatarios
     SET respondeu_em = NEW.created_at
   WHERE conversation_id = NEW.conversation_id AND status = 'enviado'
     AND respondeu_em IS NULL AND enviado_em <= NEW.created_at;

  -- "SAIR", "PARAR", "STOP"… → nunca mais recebe remarketing
  v_txt := lower(btrim(regexp_replace(translate(coalesce(NEW.content, ''), 'ÁÀÂÃáàâãÉÊéêÍíÓÔÕóôõÚúÇç', 'AAAAaaaaEEeeIiOOOoooUuCc'), '[^a-zA-Z ]', '', 'g')));
  IF v_txt IN ('sair', 'parar', 'stop', 'pare', 'cancelar', 'remover', 'nao quero', 'nao quero mais', 'nao tenho interesse') THEN
    SELECT contact_phone INTO v_tel FROM public.whatsapp_conversations WHERE id = NEW.conversation_id;
    INSERT INTO public.crm_remarketing_optout (telefone_chave, conversation_id, motivo)
    VALUES (coalesce(public.crm_telefone_chave(v_tel), 'conv:' || NEW.conversation_id::text), NEW.conversation_id,
            'Cliente respondeu: ' || left(NEW.content, 60))
    ON CONFLICT (telefone_chave) DO NOTHING;
    UPDATE public.crm_remarketing_destinatarios
       SET status = 'pulado', motivo = 'Pediu para não receber'
     WHERE conversation_id = NEW.conversation_id AND status = 'pendente';
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_crm_remarketing_mensagem_recebida ON public.whatsapp_messages;
CREATE TRIGGER trg_crm_remarketing_mensagem_recebida
  AFTER INSERT ON public.whatsapp_messages
  FOR EACH ROW EXECUTE FUNCTION public.crm_remarketing_mensagem_recebida();

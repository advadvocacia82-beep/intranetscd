
-- 1) Dicionário de CLASSE
CREATE OR REPLACE FUNCTION public.portal_explicacao_classe(p_tipo_acao text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE t text;
BEGIN
  IF p_tipo_acao IS NULL OR btrim(p_tipo_acao) = '' THEN RETURN NULL; END IF;
  t := lower(public.unaccent(p_tipo_acao));

  IF t ~ 'cumprimento de sentenc|execuc' AND t !~ 'penal' THEN
    RETURN 'Seu processo já foi julgado e agora está na fase de fazer valer o que o juiz decidiu — é quando se busca receber ou cumprir o que foi determinado.';
  ELSIF t ~ 'execuc.*penal' THEN
    RETURN 'É a fase em que se acompanha o cumprimento da pena já definida.';
  ELSIF t ~ 'acao penal|acao criminal|criminal' THEN
    RETURN 'É um processo criminal, em que se apura a responsabilidade por um fato.';
  ELSIF t ~ 'procedimento comum|conhecimento|ordinario|sumario' THEN
    RETURN 'Seu processo está na fase em que o juiz analisa os argumentos e as provas das duas partes antes de decidir.';
  ELSIF t ~ 'divorcio|familia|alimentos|guarda' THEN
    RETURN 'É um processo de família, que trata da separação e das questões ligadas a ela.';
  ELSIF t ~ 'inventario|arrolamento' THEN
    RETURN 'É o processo que organiza a partilha dos bens deixados por uma pessoa falecida.';
  ELSIF t ~ 'reclamac.*trabalh|trabalhist' THEN
    RETURN 'É um processo em que se discutem direitos ligados a uma relação de trabalho.';
  ELSIF t ~ 'previdenc|benefic|aposentad|auxilio|bpc|loas' THEN
    RETURN 'É um processo que discute a concessão ou revisão de um benefício do INSS.';
  ELSIF t ~ 'busca e apreens' THEN
    RETURN 'É um processo em que se pede a retomada de um bem.';
  ELSIF t ~ 'usucapi' THEN
    RETURN 'É um processo para reconhecer a propriedade de um imóvel pelo tempo de posse.';
  ELSIF t ~ 'consumidor|consumo' THEN
    RETURN 'É um processo que discute uma relação de consumo, entre cliente e empresa.';
  ELSE
    RETURN NULL;
  END IF;
END $$;

-- 2) Dicionário de SITUAÇÃO ATUAL
CREATE OR REPLACE FUNCTION public.portal_explicacao_situacao(p_status text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE t text;
BEGIN
  IF p_status IS NULL OR btrim(p_status) = '' THEN RETURN NULL; END IF;
  t := lower(public.unaccent(p_status));

  IF t ~ 'transito em julgado' THEN
    RETURN 'A decisão virou definitiva; não cabe mais recurso.';
  ELSIF t ~ 'arquivad|arquivament' THEN
    RETURN 'O processo foi encerrado e guardado.';
  ELSIF t ~ 'penhora|bloqueio' THEN
    RETURN 'Está em curso uma medida sobre bens ou valores da outra parte.';
  ELSIF t ~ 'audienci' THEN
    RETURN 'Há audiência marcada ou já realizada nesta fase.';
  ELSIF t ~ 'pericia|perito' THEN
    RETURN 'Um especialista foi nomeado para examinar algo e apresentar um laudo.';
  ELSIF t ~ 'cita' THEN
    RETURN 'A outra parte está sendo oficialmente comunicada da ação.';
  ELSIF t ~ 'recurso|apelac|segunda instanc|2. instanc|instancia superior' THEN
    RETURN 'A decisão está sendo reanalisada por um tribunal superior.';
  ELSIF t ~ 'conclus|com o juiz' THEN
    RETURN 'O processo está na mesa do juiz, aguardando uma decisão.';
  ELSIF t ~ 'sentenc' THEN
    RETURN 'O juiz já proferiu a decisão nesta instância.';
  ELSE
    RETURN NULL;
  END IF;
END $$;

-- 3) Composição fase + classe
CREATE OR REPLACE FUNCTION public.portal_explicacao_fase_classe(p_tipo_acao text, p_status text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE v_sit text; v_cla text; v_body text;
BEGIN
  v_sit := public.portal_explicacao_situacao(p_status);
  v_cla := public.portal_explicacao_classe(p_tipo_acao);
  IF v_sit IS NULL AND v_cla IS NULL THEN
    RETURN NULL;
  END IF;
  v_body := 'O que sabemos até aqui';
  IF v_sit IS NOT NULL THEN v_body := v_body || E'\n' || v_sit; END IF;
  IF v_cla IS NOT NULL THEN v_body := v_body || E'\n' || v_cla; END IF;
  RETURN v_body;
END $$;

-- 4) Atualiza trigger para usar fase+classe como fallback quando não há texto
CREATE OR REPLACE FUNCTION public.trg_portal_mov_glossario()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_base text;
  v_tipo_acao text;
  v_status text;
  v_fase text;
BEGIN
  v_base := COALESCE(NULLIF(btrim(NEW.texto_original), ''), NULLIF(btrim(NEW.tipo_movimentacao), ''));

  IF v_base IS NOT NULL AND (NEW.explicacao_cliente IS NULL OR btrim(NEW.explicacao_cliente) = '') THEN
    NEW.explicacao_cliente := public.portal_glossario_explicacao(v_base);
    IF NEW.explicacao_status IS NULL OR NEW.explicacao_status IN ('pendente','erro','sem_conteudo') THEN
      NEW.explicacao_status := 'glossario';
    END IF;
    NEW.explicacao_gerada_em := COALESCE(NEW.explicacao_gerada_em, now());
  END IF;

  -- Fallback: sem texto do andamento -> usa fase (situação) + classe (tipo de ação) do processo
  IF (NEW.explicacao_cliente IS NULL OR btrim(NEW.explicacao_cliente) = '') AND NEW.processo_id IS NOT NULL THEN
    SELECT COALESCE(NULLIF(btrim(p.tipo_acao),''), NULL),
           COALESCE(NULLIF(btrim(p.status_amigavel),''), NULLIF(btrim(p.status),''))
      INTO v_tipo_acao, v_status
    FROM public.portal_processos_vinculados p
    WHERE p.id = NEW.processo_id;

    v_fase := public.portal_explicacao_fase_classe(v_tipo_acao, v_status);
    IF v_fase IS NOT NULL THEN
      NEW.explicacao_cliente := v_fase;
      NEW.explicacao_status := 'fase_classe';
      NEW.explicacao_gerada_em := COALESCE(NEW.explicacao_gerada_em, now());
    END IF;
  END IF;

  RETURN NEW;
END $$;

-- 5) Backfill de todas as movimentações que estão sem explicação útil
WITH atualizadas AS (
  UPDATE public.portal_movimentacoes m
     SET explicacao_cliente = public.portal_explicacao_fase_classe(p.tipo_acao, COALESCE(p.status_amigavel, p.status)),
         explicacao_status = 'fase_classe',
         explicacao_gerada_em = COALESCE(m.explicacao_gerada_em, now())
    FROM public.portal_processos_vinculados p
   WHERE m.processo_id = p.id
     AND (m.explicacao_cliente IS NULL OR btrim(m.explicacao_cliente) = '' OR m.explicacao_status = 'sem_conteudo')
     AND public.portal_explicacao_fase_classe(p.tipo_acao, COALESCE(p.status_amigavel, p.status)) IS NOT NULL
  RETURNING m.id
)
SELECT count(*) AS movimentacoes_preenchidas FROM atualizadas;

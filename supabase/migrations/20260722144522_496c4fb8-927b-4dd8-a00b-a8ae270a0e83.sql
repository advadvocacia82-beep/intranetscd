
-- Frente 2 + 4: Glossário síncrono como fonte principal da explicação
CREATE OR REPLACE FUNCTION public.portal_glossario_explicacao(p_texto text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE t text;
BEGIN
  IF p_texto IS NULL OR btrim(p_texto) = '' THEN RETURN NULL; END IF;
  t := lower(public.unaccent(p_texto));

  IF t ~ 'transito em julgado' THEN
    RETURN 'A decisão virou definitiva; não cabe mais recurso.';
  ELSIF t ~ 'cumprimento de sentenc' THEN
    RETURN 'Começou a fase de fazer valer o que foi decidido.';
  ELSIF t ~ 'penhora|bloqueio' THEN
    RETURN 'Foi determinada uma medida sobre bens ou valores da outra parte.';
  ELSIF t ~ 'apelac|recurso' THEN
    RETURN 'A decisão foi questionada e será reanalisada por outro tribunal.';
  ELSIF t ~ 'sentenc' THEN
    RETURN 'O juiz decidiu o caso nesta instância.';
  ELSIF t ~ 'audienci' THEN
    RETURN 'Foi marcada uma audiência.';
  ELSIF t ~ 'intimac|intimad' THEN
    RETURN 'O tribunal enviou um aviso oficial às partes.';
  ELSIF t ~ 'citac|citad' THEN
    RETURN 'A outra parte foi oficialmente comunicada da ação.';
  ELSIF t ~ 'juntad|juntada' THEN
    RETURN 'Um documento novo foi anexado ao processo.';
  ELSIF t ~ 'conclus' THEN
    RETURN 'O processo está com o juiz, aguardando uma decisão.';
  ELSIF t ~ 'remess|remetid' THEN
    RETURN 'O processo foi enviado para outro órgão do Judiciário.';
  ELSIF t ~ 'arquivament|arquivad' THEN
    RETURN 'O processo foi encerrado e guardado.';
  ELSIF t ~ 'despacho' THEN
    RETURN 'O juiz deu uma orientação sobre o andamento do processo.';
  ELSE
    RETURN 'Houve uma movimentação no processo. A equipe do escritório pode explicar o detalhe.';
  END IF;
END $$;

-- Trigger: preenche explicação por glossário assim que a linha entra
CREATE OR REPLACE FUNCTION public.trg_portal_mov_glossario()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_base text;
BEGIN
  v_base := COALESCE(NULLIF(btrim(NEW.texto_original), ''), NULLIF(btrim(NEW.tipo_movimentacao), ''));
  IF v_base IS NOT NULL AND (NEW.explicacao_cliente IS NULL OR btrim(NEW.explicacao_cliente) = '') THEN
    NEW.explicacao_cliente := public.portal_glossario_explicacao(v_base);
    NEW.explicacao_status := COALESCE(NEW.explicacao_status, 'glossario');
    IF NEW.explicacao_status = 'pendente' OR NEW.explicacao_status = 'erro' THEN
      NEW.explicacao_status := 'glossario';
    END IF;
    NEW.explicacao_gerada_em := COALESCE(NEW.explicacao_gerada_em, now());
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_portal_mov_glossario_biu ON public.portal_movimentacoes;
CREATE TRIGGER trg_portal_mov_glossario_biu
BEFORE INSERT OR UPDATE OF texto_original, tipo_movimentacao
ON public.portal_movimentacoes
FOR EACH ROW EXECUTE FUNCTION public.trg_portal_mov_glossario();

-- Frente 4: backfill de todas as movimentações existentes
UPDATE public.portal_movimentacoes
SET explicacao_cliente = public.portal_glossario_explicacao(
      COALESCE(NULLIF(btrim(texto_original), ''), NULLIF(btrim(tipo_movimentacao), ''))
    ),
    explicacao_status = CASE
      WHEN explicacao_status = 'ok' THEN 'ok'
      ELSE 'glossario'
    END,
    explicacao_gerada_em = COALESCE(explicacao_gerada_em, now()),
    traducao_erro = NULL
WHERE (explicacao_cliente IS NULL OR btrim(explicacao_cliente) = '')
  AND (
    (texto_original IS NOT NULL AND btrim(texto_original) <> '')
    OR (tipo_movimentacao IS NOT NULL AND btrim(tipo_movimentacao) <> '')
  );

-- Para movimentações que não têm nem texto nem tipo: marca como sem_conteudo (não é erro; é o que o tribunal enviou)
UPDATE public.portal_movimentacoes
SET explicacao_status = 'sem_conteudo',
    traducao_erro = NULL
WHERE (explicacao_cliente IS NULL OR btrim(explicacao_cliente) = '')
  AND (texto_original IS NULL OR btrim(texto_original) = '')
  AND (tipo_movimentacao IS NULL OR btrim(tipo_movimentacao) = '');

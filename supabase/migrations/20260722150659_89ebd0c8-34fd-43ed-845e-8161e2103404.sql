
-- ============================================================
-- Novos padrões didáticos de explicação (Portal do Cliente)
-- ============================================================

-- 1) Glossário reescrito com os padrões pedidos pelo cliente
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
    RETURN 'A decisão virou definitiva.

O prazo para recorrer acabou e ninguém mais pode pedir para mudar essa decisão. O que foi decidido agora vale de vez.

O que acontece agora: o processo passa para a fase de cumprir o que foi decidido, ou é encerrado, se já não houver mais nada a fazer.';

  ELSIF t ~ 'cumprimento de sentenc|execuc' AND t !~ 'penal' THEN
    RETURN 'Agora é a hora de fazer valer a decisão.

O seu processo já foi julgado. O juiz já disse quem tem razão. Agora começa a parte em que se cobra da outra parte aquilo que o juiz mandou. Nessa fase o juiz pode determinar que se procure dinheiro na conta ou bens no nome de quem deve.

O que acontece agora: essa fase costuma demorar, porque depende de encontrar dinheiro ou bens. O escritório acompanha e avisa aqui quando houver novidade.';

  ELSIF t ~ 'penhora|bloqueio|bacenjud|sisbajud' THEN
    RETURN 'A justiça buscou dinheiro ou bens.

O juiz determinou que se procurasse dinheiro em conta ou bens no nome de quem deve, para pagar o que foi decidido. Nem sempre se encontra alguma coisa na primeira tentativa. Quando não encontra, a busca é feita de novo mais adiante.

O que acontece agora: o escritório acompanha o resultado dessa busca e avisa aqui no portal.';

  ELSIF t ~ 'pericia|perito|laudo pericial' THEN
    RETURN 'Um especialista vai examinar o seu caso.

O juiz escolheu uma pessoa de fora, chamada perito, para examinar alguma coisa do processo e escrever um relatório. Quando o assunto é saúde, esse perito é um médico.

O que acontece agora: se for preciso que você vá a algum exame, o escritório te avisa com o dia e o lugar. Depois que o relatório ficar pronto, o juiz volta a analisar o processo.';

  ELSIF t ~ 'apelac|recurso|agravo|embargos de declarac' THEN
    RETURN 'A decisão vai ser olhada por outros juízes.

Alguém não concordou com a decisão e pediu que ela fosse revista. O processo sobe para um tribunal, onde um grupo de juízes olha o caso de novo e decide se mantém ou muda o que foi decidido.

O que acontece agora: essa etapa costuma demorar mais que as outras. O escritório acompanha e avisa quando sair a decisão.';

  ELSIF t ~ 'audienci' THEN
    RETURN 'Foi marcada uma audiência.

Audiência é o dia em que as pessoas do processo se encontram com o juiz para tratar do caso. Nesse dia pode haver acordo, ou podem ser ouvidas testemunhas.

O que acontece agora: se for preciso que você compareça, o escritório vai te avisar antes, dizendo o dia, a hora e o lugar.';

  ELSIF t ~ 'sentenc' THEN
    RETURN 'O juiz decidiu o seu caso.

Ele leu tudo o que os dois lados apresentaram e tomou a decisão. Essa decisão se chama sentença. A decisão já existe, mas ainda pode mudar. A outra parte tem um prazo para recorrer, ou seja, para pedir que outros juízes olhem o caso de novo.

O que acontece agora: o escritório vai ler a sentença com atenção e te explicar o que ela diz sobre o seu caso. Se ninguém recorrer, o processo passa para a fase de fazer o que o juiz mandou.';

  ELSIF t ~ 'cita' THEN
    RETURN 'A outra parte foi avisada do processo.

A justiça mandou um aviso oficial para a outra parte, dizendo que existe um processo contra ela. A partir desse aviso, ela tem um prazo para se defender e contar a versão dela.

O que acontece agora: depois que ela responder, ou depois que o prazo acabar sem resposta, o processo segue para a próxima etapa.';

  ELSIF t ~ 'conclus|com o juiz' THEN
    RETURN 'O processo está na mesa do juiz.

Tudo o que precisava ser enviado já foi enviado. Agora o processo espera o juiz olhar e decidir. Nessa fase não há nada a fazer. É hora de esperar. Esse tempo varia bastante, dependendo da quantidade de processos naquela vara.

O que acontece agora: assim que o juiz decidir, você recebe o aviso aqui no portal.';

  ELSIF t ~ 'arquivament|arquivad' THEN
    RETURN 'O processo foi encerrado e guardado.

Por enquanto não há mais nada acontecendo nele. Um processo pode ser arquivado por vários motivos: porque terminou, porque foi resolvido, ou porque falta alguma coisa para continuar.

O que acontece agora: se algo mudar e for preciso reabrir, o escritório avisa aqui no portal.';

  ELSIF t ~ 'intimac|intimad' THEN
    RETURN 'O tribunal enviou um aviso oficial.

O aviso é para que alguma parte fique sabendo de um passo do processo e cumpra o que for pedido no prazo.

O que acontece agora: o escritório analisa o aviso e cuida do que for preciso. Você não precisa fazer nada agora.';

  ELSIF t ~ 'juntad|juntada|peticao' THEN
    RETURN 'Um documento novo foi anexado ao processo.

É apenas um passo de organização dos papéis do processo. Não muda a decisão nem cria obrigação para você.

O que acontece agora: o escritório segue acompanhando os próximos passos e avisa quando houver decisão do juiz.';

  ELSIF t ~ 'despacho' THEN
    RETURN 'O juiz deu uma orientação de andamento.

Não é a decisão final: é um passo para o processo continuar caminhando.

O que acontece agora: o escritório cumpre o que foi pedido e segue acompanhando o processo.';

  ELSIF t ~ 'remess|remetid' THEN
    RETURN 'O processo foi enviado para outro órgão do Judiciário.

Isso costuma acontecer quando o caso muda de vara, de tribunal ou de instância.

O que acontece agora: assim que o processo chegar ao novo destino, o escritório continua acompanhando por lá.';

  ELSE
    RETURN 'Houve uma movimentação no seu processo.

O escritório está acompanhando e vai te explicar o detalhe assim que analisar.

O que acontece agora: você não precisa fazer nada agora. Se algo depender de você, avisamos aqui no portal.';
  END IF;
END $$;

-- 2) Explicação por situação (fase) — mesmos padrões, para quando não há texto na movimentação
CREATE OR REPLACE FUNCTION public.portal_explicacao_situacao(p_status text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
BEGIN
  IF p_status IS NULL OR btrim(p_status) = '' THEN RETURN NULL; END IF;
  RETURN public.portal_glossario_explicacao(p_status);
END $$;

-- 3) Composição fase + classe (mantém a assinatura anterior, agora devolve o texto didático completo)
CREATE OR REPLACE FUNCTION public.portal_explicacao_fase_classe(p_tipo_acao text, p_status text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE v_sit text; v_cla text;
BEGIN
  v_sit := public.portal_explicacao_situacao(p_status);
  v_cla := public.portal_explicacao_classe(p_tipo_acao);
  IF v_sit IS NOT NULL THEN
    RETURN v_sit;
  END IF;
  IF v_cla IS NOT NULL THEN
    RETURN v_cla;
  END IF;
  RETURN NULL;
END $$;

-- 4) Backfill: reprocessa TODAS as movimentações que hoje têm explicação vinda de glossário/fase_classe
--    (não mexe nas que já foram tratadas pela IA)
UPDATE public.portal_movimentacoes m
SET explicacao_cliente = public.portal_glossario_explicacao(
      COALESCE(NULLIF(btrim(m.texto_original), ''), NULLIF(btrim(m.tipo_movimentacao), ''))
    ),
    explicacao_gerada_em = now()
WHERE explicacao_status IN ('glossario', 'sem_conteudo')
  AND (
    (m.texto_original IS NOT NULL AND btrim(m.texto_original) <> '')
    OR (m.tipo_movimentacao IS NOT NULL AND btrim(m.tipo_movimentacao) <> '')
  );

-- Backfill fase+classe para as que ainda não têm texto do andamento
UPDATE public.portal_movimentacoes m
SET explicacao_cliente = public.portal_explicacao_fase_classe(p.tipo_acao, COALESCE(p.status_amigavel, p.status)),
    explicacao_status = 'fase_classe',
    explicacao_gerada_em = now()
FROM public.portal_processos_vinculados p
WHERE m.processo_id = p.id
  AND (m.texto_original IS NULL OR btrim(m.texto_original) = '')
  AND (m.tipo_movimentacao IS NULL OR btrim(m.tipo_movimentacao) = '')
  AND public.portal_explicacao_fase_classe(p.tipo_acao, COALESCE(p.status_amigavel, p.status)) IS NOT NULL;

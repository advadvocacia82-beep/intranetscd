/**
 * Montagem dos templates de fluxo.
 *
 * Regras respeitadas aqui:
 * - Nenhum nome de pessoa: os blocos usam PAPÉIS (`papel_template`).
 * - Nenhum vínculo inventado: o vínculo é apenas SUGERIDO e conferido no ADVBOX na instalação.
 * - Toda etapa que faz o fluxo voltar atrás tem `limite_ciclos`.
 * - Todo resultado aponta para uma próxima etapa (sem ponta solta).
 */

export const PAPEIS = {
  TRIAGEM: "TRIAGEM_DOCUMENTOS",
  REDATOR: "REDATOR_PETICOES",
  REVISORA: "ADVOGADA_REVISORA",
  PROTOCOLO: "PROTOCOLO",
  CONTROLADORIA: "CONTROLADORIA",
  ATENDIMENTO: "ATENDIMENTO_CLIENTE",
};

export const LIMITE_PADRAO = 3;

/** Resultado esperado de uma etapa. */
export function o(outcome_key, rotulo, proximo_step_key, sinonimos, exemplos) {
  return {
    outcome_key,
    rotulo,
    sinonimos: sinonimos ?? [],
    exemplos: exemplos ?? [],
    proximo_step_key,
    ordem: 0,
  };
}

export function tarefa({
  key,
  titulo,
  papel,
  prazo,
  prioridade = "normal",
  descricao,
  limite = null,
  outcomes,
}) {
  return {
    step_key: key,
    tipo: "criar_tarefa",
    titulo,
    ordem: 0,
    proximo_step_key: null,
    config: {
      advbox_task_type_id: null,
      advbox_task_nome: null,
      responsavel_modo: "colaborador",
      responsavel_advbox_user_id: null,
      responsavel_nome: null,
      papel_template: papel,
      prazo_interno_dias: prazo[0],
      prazo_final_dias: prazo[1],
      prioridade,
      descricao,
      limite_ciclos: limite,
    },
    outcomes,
  };
}

export function ramificacao({ key, titulo, outcomes }) {
  return {
    step_key: key,
    tipo: "ramificacao",
    titulo,
    ordem: 0,
    proximo_step_key: null,
    config: {},
    outcomes,
  };
}

export function encerrar({ key, titulo, motivo }) {
  return {
    step_key: key,
    tipo: "encerrar",
    titulo,
    ordem: 0,
    proximo_step_key: null,
    config: { motivo },
    outcomes: [],
  };
}

export function gatilho(proximo) {
  return {
    step_key: "gatilho_1",
    tipo: "gatilho",
    titulo: "Processo ADVBOX criado",
    ordem: 0,
    proximo_step_key: proximo,
    config: { evento: "processo_criado" },
    outcomes: [],
  };
}

/** Fecha o grafo: ordena os blocos e define o passo inicial. As arestas são derivadas na tela. */
export function montarGraph(nodes) {
  const lista = nodes.map((n, i) => ({
    ...n,
    ordem: i,
    outcomes: (n.outcomes ?? []).map((out, j) => ({ ...out, ordem: j })),
  }));
  return {
    versao_formato: 1,
    step_inicial: lista.find((n) => n.tipo === "gatilho")?.step_key ?? null,
    nodes: lista,
    edges: [],
  };
}

// ─────────────────────────────────────────────────────────────
// Peças reutilizáveis do esqueleto comum
// ─────────────────────────────────────────────────────────────

const FIM = (t) => `Ao concluir, escreva ${t}`;

/** Conferência de documentação — porta de entrada de quase todos os fluxos. */
export function blocoConferirDocumentacao(EX, { titulo, oQueConferir, completaNext, extras = [] }) {
  return tarefa({
    key: "tarefa_conferir",
    titulo: titulo ?? "Conferir documentação do cliente",
    papel: PAPEIS.TRIAGEM,
    prazo: [1, 2],
    descricao:
      `Conferir a documentação de {{cliente.nome}} para o processo {{processo.numero}} ({{processo.tipo}}). ` +
      `${oQueConferir} ` +
      FIM(
        "se a documentação está completa, exatamente o que está faltando, ou se o caso precisa de análise da advogada.",
      ),
    outcomes: [
      o(
        "DOCUMENTACAO_COMPLETA",
        "Documentação completa",
        completaNext,
        ["completa", "ok", "tudo certo", "conferido"],
        EX.DOCUMENTACAO_COMPLETA,
      ),
      o(
        "DOCUMENTACAO_INCOMPLETA",
        "Documentação incompleta",
        "tarefa_solicitar_documento",
        ["incompleta", "faltando", "pendente"],
        EX.DOCUMENTACAO_INCOMPLETA,
      ),
      o(
        "ANALISE_ADVOGADA",
        "Precisa de análise da advogada",
        "tarefa_analise_advogada",
        ["dúvida", "análise", "advogada", "doutora"],
        EX.ANALISE_ADVOGADA,
      ),
      ...extras,
    ],
  });
}

/** Pedido de documento ao cliente — laço controlado por limite de ciclos. */
export function blocoSolicitarDocumento(EX, { voltaPara = "tarefa_conferir" } = {}) {
  return tarefa({
    key: "tarefa_solicitar_documento",
    titulo: "Solicitar documento que falta ao cliente",
    papel: PAPEIS.ATENDIMENTO,
    prazo: [2, 5],
    limite: LIMITE_PADRAO,
    descricao:
      `Entrar em contato com {{cliente.nome}} e pedir os documentos que faltam para o processo {{processo.numero}}. ` +
      `Registrar a data do contato e o que foi pedido. ` +
      FIM("se o cliente enviou o que faltava ou se não houve retorno."),
    outcomes: [
      o(
        "DOCUMENTO_RECEBIDO",
        "Cliente enviou o documento",
        voltaPara,
        ["recebido", "enviou", "chegou"],
        EX.DOCUMENTO_RECEBIDO,
      ),
      o(
        "CLIENTE_NAO_ENVIOU",
        "Cliente não enviou",
        "encerrar_sem_documentos",
        ["não enviou", "sem retorno", "não responde"],
        EX.CLIENTE_NAO_ENVIOU,
      ),
    ],
  });
}

/** Análise jurídica da advogada quando a triagem tem dúvida. */
export function blocoAnaliseAdvogada(EX, { viavelNext }) {
  return tarefa({
    key: "tarefa_analise_advogada",
    titulo: "Analisar viabilidade do caso",
    papel: PAPEIS.REVISORA,
    prazo: [2, 4],
    limite: LIMITE_PADRAO,
    descricao:
      `Analisar o caso de {{cliente.nome}} ({{processo.tipo}}) e decidir se seguimos. ` +
      FIM("se o caso é viável, se falta documento, ou se é inviável e por quê."),
    outcomes: [
      o(
        "CASO_VIAVEL",
        "Caso viável",
        viavelNext,
        ["viável", "seguir", "pode entrar"],
        EX.CASO_VIAVEL,
      ),
      o(
        "FALTAM_DOCUMENTOS",
        "Faltam documentos",
        "tarefa_solicitar_documento",
        ["falta documento", "pendência"],
        EX.DOCUMENTACAO_INCOMPLETA,
      ),
      o(
        "CASO_INVIAVEL",
        "Caso inviável",
        "encerrar_inviavel",
        ["inviável", "sem êxito", "arquivar"],
        EX.CASO_INVIAVEL,
      ),
    ],
  });
}

/**
 * Núcleo judicial comum: elaborar → revisar → (ajustar) → protocolar →
 * controladoria → comunicar cliente → encerrar. Inclui os três encerramentos.
 */
export function nucleoJudicial(EX, { peca = "petição inicial", oQueEscrever = "", posProtocolo } = {}) {
  return [
    tarefa({
      key: "tarefa_elaborar",
      titulo: `Elaborar ${peca}`,
      papel: PAPEIS.REDATOR,
      prazo: [3, 5],
      descricao:
        `Elaborar a ${peca} de {{cliente.nome}} — processo {{processo.numero}} ({{processo.tipo}}). ` +
        `${oQueEscrever} ` +
        "Padrão do escritório: partir do modelo do núcleo na biblioteca de Modelos (timbrado da ScD), fatos em texto corrido sem subtópicos, todo valor em reais também por extenso, defesas com item próprio de tempestividade e contagem do prazo, e salvar em Word (.docx). " +
        FIM("se a peça está concluída e anexada, ou o que impediu de concluir."),
      outcomes: [
        o(
          "PETICAO_CONCLUIDA",
          "Peça concluída",
          "tarefa_revisar",
          ["concluída", "pronta", "feita"],
          EX.PETICAO_CONCLUIDA,
        ),
        o(
          "PETICAO_PENDENCIA",
          "Pendência para concluir",
          "tarefa_solicitar_documento",
          ["pendência", "falta documento", "travei"],
          EX.PETICAO_PENDENCIA,
        ),
      ],
    }),
    tarefa({
      key: "tarefa_revisar",
      titulo: `Revisar ${peca}`,
      papel: PAPEIS.REVISORA,
      prazo: [2, 3],
      descricao:
        `Revisar a ${peca} de {{cliente.nome}} — processo {{processo.numero}}. ` +
        FIM("se aprovou para protocolo, quais ajustes precisa fazer, ou se o caso ficou inviável."),
      outcomes: [
        o(
          "REVISAO_APROVADA",
          "Aprovada para protocolo",
          "tarefa_protocolar",
          ["aprovada", "ok", "liberada"],
          EX.REVISAO_APROVADA,
        ),
        o(
          "REVISAO_AJUSTES",
          "Precisa de ajustes",
          "tarefa_ajustar",
          ["ajustes", "corrigir", "alterar"],
          EX.REVISAO_AJUSTES,
        ),
        o(
          "CASO_INVIAVEL",
          "Caso inviável",
          "encerrar_inviavel",
          ["inviável", "arquivar"],
          EX.CASO_INVIAVEL,
        ),
      ],
    }),
    tarefa({
      key: "tarefa_ajustar",
      titulo: `Ajustar ${peca} conforme a revisão`,
      papel: PAPEIS.REDATOR,
      prazo: [2, 3],
      limite: LIMITE_PADRAO,
      descricao:
        `Fazer os ajustes apontados na revisão da ${peca} de {{cliente.nome}} — processo {{processo.numero}}. ` +
        FIM("se os ajustes foram feitos ou o que impediu de ajustar."),
      outcomes: [
        o(
          "AJUSTES_FEITOS",
          "Ajustes feitos",
          "tarefa_revisar",
          ["ajustado", "corrigido", "refeito"],
          EX.AJUSTES_FEITOS,
        ),
        o(
          "AJUSTE_IMPOSSIVEL",
          "Não foi possível ajustar",
          "tarefa_analise_advogada",
          ["não consegui", "não entendi"],
          EX.AJUSTE_IMPOSSIVEL,
        ),
      ],
    }),
    tarefa({
      key: "tarefa_protocolar",
      titulo: "Protocolar no sistema do tribunal",
      papel: PAPEIS.PROTOCOLO,
      prazo: [1, 2],
      prioridade: "importante",
      limite: LIMITE_PADRAO,
      descricao:
        `Protocolar a ${peca} de {{cliente.nome}} e anexar o comprovante ao processo {{processo.numero}}. ` +
        FIM("se protocolou (informando o número gerado) ou qual erro impediu o protocolo."),
      outcomes: [
        o(
          "PROTOCOLADO",
          "Protocolado",
          posProtocolo ?? "tarefa_controladoria",
          ["protocolado", "distribuído", "deu entrada"],
          EX.PROTOCOLADO,
        ),
        o(
          "ERRO_NO_PROTOCOLO",
          "Erro no protocolo",
          "tarefa_protocolar",
          ["erro", "recusado", "fora do ar"],
          EX.ERRO_NO_PROTOCOLO,
        ),
      ],
    }),
    tarefa({
      key: "tarefa_controladoria",
      titulo: "Cadastrar na controladoria",
      papel: PAPEIS.CONTROLADORIA,
      prazo: [1, 2],
      limite: LIMITE_PADRAO,
      descricao:
        `Cadastrar o processo {{processo.numero}} de {{cliente.nome}} na controladoria: número, fase, responsável e prazos. ` +
        FIM("se o cadastro foi concluído ou qual dado está divergente."),
      outcomes: [
        o(
          "CADASTRO_CONCLUIDO",
          "Cadastro concluído",
          "tarefa_comunicar",
          ["cadastrado", "lançado", "registrado"],
          EX.CADASTRO_CONCLUIDO,
        ),
        o(
          "DADOS_DIVERGENTES",
          "Dados divergentes",
          "tarefa_controladoria",
          ["divergente", "não bate", "errado"],
          EX.DADOS_DIVERGENTES,
        ),
      ],
    }),
    tarefa({
      key: "tarefa_comunicar",
      titulo: "Comunicar o cliente",
      papel: PAPEIS.ATENDIMENTO,
      prazo: [1, 2],
      limite: LIMITE_PADRAO,
      descricao:
        `Avisar {{cliente.nome}} de que o processo {{processo.numero}} foi protocolado, explicando em linguagem simples o próximo passo e o tempo esperado. ` +
        FIM("se conseguiu falar com o cliente ou por que não conseguiu."),
      outcomes: [
        o(
          "CLIENTE_COMUNICADO",
          "Cliente comunicado",
          "encerrar_concluido",
          ["avisado", "comunicado", "ciente"],
          EX.CLIENTE_COMUNICADO,
        ),
        o(
          "CLIENTE_NAO_LOCALIZADO",
          "Cliente não localizado",
          "tarefa_comunicar",
          ["não atende", "não localizei"],
          EX.CLIENTE_NAO_LOCALIZADO,
        ),
      ],
    }),
    encerrar({
      key: "encerrar_concluido",
      titulo: "Encerrar fluxo",
      motivo: "Ação protocolada, cadastrada na controladoria e cliente comunicado.",
    }),
    encerrar({
      key: "encerrar_inviavel",
      titulo: "Encerrar — caso inviável",
      motivo: "Caso considerado inviável pela advogada. Cliente deve ser orientado.",
    }),
    encerrar({
      key: "encerrar_sem_documentos",
      titulo: "Encerrar — sem documentos do cliente",
      motivo: "Cliente não enviou a documentação necessária após as tentativas de contato.",
    }),
  ];
}

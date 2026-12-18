/**
 * Os 16 fluxos padrão do escritório.
 *
 * Cada modelo descreve o caminho real do caso, do documento ao protocolo,
 * usando PAPÉIS (nunca nomes de pessoas) e sempre com um caminho até o fim.
 */

import { EX } from "./frases.mjs";
import {
  PAPEIS,
  LIMITE_PADRAO,
  o,
  tarefa,
  encerrar,
  gatilho,
  montarGraph,
  blocoConferirDocumentacao,
  blocoSolicitarDocumento,
  blocoAnaliseAdvogada,
  nucleoJudicial,
} from "./build.mjs";

const PAPEIS_USADOS = [
  PAPEIS.TRIAGEM,
  PAPEIS.REDATOR,
  PAPEIS.REVISORA,
  PAPEIS.PROTOCOLO,
  PAPEIS.CONTROLADORIA,
  PAPEIS.ATENDIMENTO,
];

// ─────────────────────────────────────────────────────────────
// Tronco previdenciário: administrativo primeiro, judicial se negar
// ─────────────────────────────────────────────────────────────

function troncoPrevidenciario({ beneficio, requisitos, oQueConferir, especificas = [], depoisDaTriagem }) {
  const proximaDaTriagem = depoisDaTriagem ?? "tarefa_analisar_direito";
  return [
    gatilho("tarefa_conferir"),
    blocoConferirDocumentacao(EX, {
      titulo: `Conferir documentação — ${beneficio}`,
      oQueConferir,
      completaNext: proximaDaTriagem,
    }),
    blocoSolicitarDocumento(EX),
    blocoAnaliseAdvogada(EX, { viavelNext: proximaDaTriagem }),
    ...especificas,
    tarefa({
      key: "tarefa_analisar_direito",
      titulo: `Analisar direito ao benefício (${beneficio})`,
      papel: PAPEIS.REVISORA,
      prazo: [2, 4],
      descricao:
        `Analisar se {{cliente.nome}} preenche os requisitos de ${beneficio}: ${requisitos ?? "carência, qualidade de segurado e demais exigências"}. ` +
        "Ao concluir, escreva se o direito está confirmado, se falta cumprir algum requisito (e qual), ou se não há direito.",
      outcomes: [
        o("DIREITO_CONFIRMADO", "Direito confirmado", "tarefa_requerimento_adm", ["tem direito", "preenche"], EX.DIREITO_CONFIRMADO),
        o("AGUARDAR_REQUISITO", "Falta cumprir requisito", "encerrar_aguardar_requisito", ["falta carência", "aguardar"], EX.AGUARDAR_REQUISITO),
        o("SEM_DIREITO", "Não tem direito", "encerrar_inviavel", ["sem direito", "não preenche"], EX.SEM_DIREITO),
      ],
    }),
    tarefa({
      key: "tarefa_requerimento_adm",
      titulo: "Protocolar requerimento administrativo no INSS",
      papel: PAPEIS.PROTOCOLO,
      prazo: [1, 3],
      prioridade: "importante",
      limite: LIMITE_PADRAO,
      descricao:
        `Dar entrada no requerimento de ${beneficio} de {{cliente.nome}} pelo Meu INSS e anexar o protocolo ao processo {{processo.numero}}. ` +
        "Ao concluir, escreva o número do protocolo ou o erro que impediu.",
      outcomes: [
        o("REQUERIMENTO_PROTOCOLADO", "Requerimento protocolado", "tarefa_acompanhar_inss", ["protocolado", "der gerada"], EX.REQUERIMENTO_PROTOCOLADO),
        o("ERRO_NO_REQUERIMENTO", "Erro no requerimento", "tarefa_requerimento_adm", ["erro", "sistema fora"], EX.ERRO_NO_REQUERIMENTO),
      ],
    }),
    tarefa({
      key: "tarefa_acompanhar_inss",
      titulo: "Acompanhar a análise do INSS",
      papel: PAPEIS.CONTROLADORIA,
      prazo: [15, 30],
      limite: 6,
      descricao:
        "Consultar o andamento do requerimento de {{cliente.nome}} no Meu INSS e registrar a situação atual. " +
        "Ao concluir, escreva se o benefício foi concedido, se foi negado (com o motivo), se há exigência a cumprir ou se está aguardando perícia.",
      outcomes: [
        o("BENEFICIO_DEFERIDO", "Benefício concedido", "tarefa_comunicar_deferimento", ["concedido", "deferido"], EX.BENEFICIO_DEFERIDO),
        o("EXIGENCIA", "Exigência a cumprir", "tarefa_cumprir_exigencia", ["exigência", "pendência inss"], EX.EXIGENCIA),
        o("AGUARDANDO_PERICIA", "Aguardando perícia", "tarefa_acompanhar_pericia", ["perícia marcada", "avaliação"], EX.AGUARDANDO_PERICIA),
        o("BENEFICIO_INDEFERIDO", "Benefício negado", "tarefa_elaborar", ["indeferido", "negado"], EX.BENEFICIO_INDEFERIDO),
      ],
    }),
    tarefa({
      key: "tarefa_cumprir_exigencia",
      titulo: "Cumprir exigência do INSS",
      papel: PAPEIS.TRIAGEM,
      prazo: [3, 5],
      prioridade: "importante",
      limite: LIMITE_PADRAO,
      descricao:
        "Levantar com {{cliente.nome}} o documento pedido pelo INSS e anexar na exigência dentro do prazo. " +
        "Ao concluir, escreva se a exigência foi cumprida ou se o cliente não enviou o que faltava.",
      outcomes: [
        o("EXIGENCIA_CUMPRIDA", "Exigência cumprida", "tarefa_acompanhar_inss", ["cumprida", "anexado"], EX.EXIGENCIA_CUMPRIDA),
        o("CLIENTE_NAO_ENVIOU", "Cliente não enviou", "encerrar_sem_documentos", ["não enviou", "sem retorno"], EX.CLIENTE_NAO_ENVIOU),
      ],
    }),
    tarefa({
      key: "tarefa_acompanhar_pericia",
      titulo: "Acompanhar a perícia / avaliação",
      papel: PAPEIS.ATENDIMENTO,
      prazo: [5, 10],
      limite: LIMITE_PADRAO,
      descricao:
        "Avisar {{cliente.nome}} da data da perícia, orientar o que levar e confirmar o comparecimento. " +
        "Ao concluir, escreva se a perícia foi realizada ou se o cliente não compareceu.",
      outcomes: [
        o("PERICIA_REALIZADA", "Perícia realizada", "tarefa_acompanhar_inss", ["realizada", "compareceu"], EX.PERICIA_REALIZADA),
        o("PERICIA_NAO_COMPARECEU", "Cliente não compareceu", "tarefa_acompanhar_pericia", ["faltou", "não foi"], EX.PERICIA_NAO_COMPARECEU),
      ],
    }),
    tarefa({
      key: "tarefa_comunicar_deferimento",
      titulo: "Comunicar a concessão ao cliente",
      papel: PAPEIS.ATENDIMENTO,
      prazo: [1, 2],
      limite: LIMITE_PADRAO,
      descricao:
        "Avisar {{cliente.nome}} de que o benefício foi concedido, explicar o valor, a data de início e os próximos passos. " +
        "Ao concluir, escreva se conseguiu falar com o cliente.",
      outcomes: [
        o("CLIENTE_COMUNICADO", "Cliente comunicado", "encerrar_deferido", ["avisado", "ciente"], EX.CLIENTE_COMUNICADO),
        o("CLIENTE_NAO_LOCALIZADO", "Cliente não localizado", "tarefa_comunicar_deferimento", ["não atende"], EX.CLIENTE_NAO_LOCALIZADO),
      ],
    }),
    encerrar({
      key: "encerrar_deferido",
      titulo: "Encerrar — benefício concedido",
      motivo: "Benefício concedido na via administrativa e cliente comunicado.",
    }),
    encerrar({
      key: "encerrar_aguardar_requisito",
      titulo: "Encerrar — aguardar requisito",
      motivo: "Cliente ainda não preenche um requisito. Reavaliar quando a condição mudar.",
    }),
    ...nucleoJudicial(EX, {
      peca: "ação judicial previdenciária",
      oQueEscrever:
        "Rebater o motivo do indeferimento administrativo e instruir com os documentos já reunidos.",
    }),
  ];
}

/** Tronco judicial direto (sem via administrativa). */
function troncoJudicial({ peca, oQueConferir, oQueEscrever, especificas = [], depoisDaTriagem }) {
  const proximaDaTriagem = depoisDaTriagem ?? "tarefa_elaborar";
  return [
    gatilho("tarefa_conferir"),
    blocoConferirDocumentacao(EX, { oQueConferir, completaNext: proximaDaTriagem }),
    blocoSolicitarDocumento(EX),
    blocoAnaliseAdvogada(EX, { viavelNext: proximaDaTriagem }),
    ...especificas,
    ...nucleoJudicial(EX, { peca, oQueEscrever }),
  ];
}

const T = (t) => ({
  ...t,
  papeis: PAPEIS_USADOS,
  graph: montarGraph(t.nodes),
  nodes: undefined,
});

export const TEMPLATES = [
  // ── Previdenciário ──────────────────────────────────────────
  T({
    id: "prev-aposentadoria-idade-urbana",
    nome: "Aposentadoria por idade urbana",
    area: "Previdenciário",
    descricao:
      "Do pedido administrativo até a ação judicial, caso o INSS negue a aposentadoria por idade urbana.",
    quando_usar:
      "Cliente urbano que já tem a idade mínima e quer entrar com o pedido de aposentadoria.",
    vinculo_sugerido: { grupo_acao: "Aposentadoria por idade", tipo_processo: "previdenciario" },
    nodes: troncoPrevidenciario({
      beneficio: "aposentadoria por idade urbana",
      requisitos: "idade mínima (após a EC 103/2019: 62 anos mulher, 65 homem; conferir regra de transição para quem se filiou antes de 13/11/2019), tempo de contribuição mínimo (15 anos mulher; homem 20 anos, ou 15 anos se filiado antes da EC 103) e carência de 180 contribuições — a perda da qualidade de segurado não impede a concessão (Lei 10.666/2003, art. 3º, § 1º)",
      oQueConferir:
        "Verificar documento com foto, CPF, comprovante de residência, CNIS atualizado e carteira de trabalho.",
    }),
  }),
  T({
    id: "prev-aposentadoria-rural",
    nome: "Aposentadoria rural (segurada especial)",
    area: "Previdenciário",
    descricao:
      "Fluxo do trabalhador rural, com conferência do início de prova material e testemunhas antes do requerimento.",
    quando_usar: "Cliente que trabalhou na roça em regime de economia familiar.",
    vinculo_sugerido: { grupo_acao: "Aposentadoria rural", tipo_processo: "previdenciario" },
    nodes: troncoPrevidenciario({
      beneficio: "aposentadoria rural por idade",
      requisitos: "idade (55 anos mulher, 60 homem), 180 meses de atividade rural como segurado especial no período imediatamente anterior ao requerimento ou ao implemento da idade (art. 48, §§ 1º e 2º, e art. 143 da Lei 8.213/91), com início de prova material contemporâneo corroborado por prova testemunhal (Súmula 149 do STJ)",
      oQueConferir:
        "Verificar documentos pessoais, CNIS, autodeclaração rural, sindicato, notas de produtor e documentos em nome do cônjuge ou dos pais.",
      depoisDaTriagem: "tarefa_prova_rural",
      especificas: [
        tarefa({
          key: "tarefa_prova_rural",
          titulo: "Levantar prova material e testemunhas do trabalho rural",
          papel: PAPEIS.TRIAGEM,
          prazo: [3, 7],
          descricao:
            "Reunir a prova material do período rural de {{cliente.nome}} (documentos em nome próprio ou da família) e qualificar duas testemunhas. " +
            "Ao concluir, escreva se a segurada é especial rural, se na verdade é urbana, ou se não há qualidade de segurada.",
          outcomes: [
            o("SEGURADA_ESPECIAL_RURAL", "Segurada especial rural", "tarefa_analisar_direito", ["rural", "roça", "economia familiar"], EX.SEGURADA_ESPECIAL_RURAL),
            o("SEGURADA_URBANA", "Na verdade é urbana", "tarefa_analisar_direito", ["urbana", "carteira assinada"], EX.SEGURADA_URBANA),
            o("QUALIDADE_SEGURADO_NAO", "Sem qualidade de segurada", "encerrar_inviavel", ["perdeu qualidade", "sem prova"], EX.QUALIDADE_SEGURADO_NAO),
          ],
        }),
      ],
    }),
  }),
  T({
    id: "prev-bpc-loas-deficiencia",
    nome: "BPC/LOAS — pessoa com deficiência",
    area: "Previdenciário",
    descricao:
      "Benefício assistencial para pessoa com deficiência, com conferência de renda familiar, CadÚnico e documentação médica.",
    quando_usar: "Famílias de baixa renda com pessoa com deficiência (inclui autismo).",
    vinculo_sugerido: { grupo_acao: "BPC LOAS deficiência", tipo_processo: "previdenciario" },
    nodes: troncoPrevidenciario({
      beneficio: "BPC/LOAS por deficiência",
      requisitos: "benefício assistencial, SEM carência e SEM qualidade de segurado — impedimento de longo prazo (mínimo de 2 anos) de natureza física, mental, intelectual ou sensorial, apurado por avaliação médica e social do INSS; renda familiar por pessoa de até 1/4 do salário mínimo, admitida a flexibilização por outros meios de prova da miserabilidade (art. 20, §§ 2º, 3º e 11, da Lei 8.742/93); CadÚnico atualizado (até 2 anos) e inscrição no CPF de todos do grupo familiar",
      oQueConferir:
        "Verificar documentos de todos os moradores da casa, CadÚnico atualizado, comprovantes de renda e laudos médicos com CID.",
      depoisDaTriagem: "tarefa_renda_cadunico",
      especificas: [
        tarefa({
          key: "tarefa_renda_cadunico",
          titulo: "Conferir renda familiar e CadÚnico",
          papel: PAPEIS.TRIAGEM,
          prazo: [2, 4],
          descricao:
            "Calcular a renda por pessoa da família de {{cliente.nome}} e conferir se o CadÚnico está atualizado. " +
            "Ao concluir, escreva a renda encontrada e se ela está dentro do limite, acima do limite, ou se o CadÚnico está desatualizado.",
          outcomes: [
            o("RENDA_DENTRO_DO_LIMITE", "Renda dentro do limite", "tarefa_doc_medica", ["dentro do limite", "baixa renda"], EX.RENDA_DENTRO_DO_LIMITE),
            o("CADUNICO_PENDENTE", "CadÚnico desatualizado", "tarefa_solicitar_documento", ["cadúnico", "desatualizado"], EX.CADUNICO_PENDENTE),
            o("RENDA_ACIMA_DO_LIMITE", "Renda acima do limite", "tarefa_analise_advogada", ["renda alta", "ultrapassa"], EX.RENDA_ACIMA_DO_LIMITE),
          ],
        }),
        tarefa({
          key: "tarefa_doc_medica",
          titulo: "Conferir documentação médica da deficiência",
          papel: PAPEIS.TRIAGEM,
          prazo: [2, 4],
          descricao:
            "Conferir laudos, relatórios, exames e receituários de {{cliente.nome}}, verificando CID, data e assinatura do profissional. " +
            "Ao concluir, escreva se a documentação médica está suficiente ou o que precisa ser complementado.",
          outcomes: [
            o("DOC_MEDICA_OK", "Documentação médica suficiente", "tarefa_analisar_direito", ["laudo ok", "suficiente"], EX.DOC_MEDICA_OK),
            o("DOC_MEDICA_INSUFICIENTE", "Documentação médica insuficiente", "tarefa_solicitar_documento", ["laudo antigo", "sem cid"], EX.DOC_MEDICA_INSUFICIENTE),
          ],
        }),
      ],
    }),
  }),
  T({
    id: "prev-bpc-loas-idoso",
    nome: "BPC/LOAS — idoso 65+",
    area: "Previdenciário",
    descricao: "Benefício assistencial ao idoso, com foco na renda familiar e no CadÚnico.",
    quando_usar: "Pessoa com 65 anos ou mais, de baixa renda, sem outro benefício.",
    vinculo_sugerido: { grupo_acao: "BPC LOAS idoso", tipo_processo: "previdenciario" },
    nodes: troncoPrevidenciario({
      beneficio: "BPC/LOAS ao idoso",
      requisitos: "benefício assistencial, SEM carência e SEM qualidade de segurado — idade de 65 anos ou mais; renda familiar por pessoa de até 1/4 do salário mínimo, admitida a flexibilização por outros meios de prova (art. 20, §§ 3º e 11, da Lei 8.742/93), excluído do cálculo o benefício de até 1 salário mínimo de outro idoso ou pessoa com deficiência do grupo (art. 20, § 14); CadÚnico atualizado (até 2 anos)",
      oQueConferir:
        "Verificar documentos do idoso e dos moradores da casa, CadÚnico atualizado e comprovantes de renda.",
      depoisDaTriagem: "tarefa_renda_cadunico",
      especificas: [
        tarefa({
          key: "tarefa_renda_cadunico",
          titulo: "Conferir renda familiar e CadÚnico",
          papel: PAPEIS.TRIAGEM,
          prazo: [2, 4],
          descricao:
            "Calcular a renda por pessoa da família de {{cliente.nome}} e conferir o CadÚnico. " +
            "Ao concluir, escreva a renda encontrada e se está dentro do limite, acima do limite ou se o CadÚnico está desatualizado.",
          outcomes: [
            o("RENDA_DENTRO_DO_LIMITE", "Renda dentro do limite", "tarefa_avaliacao_social", ["dentro do limite"], EX.RENDA_DENTRO_DO_LIMITE),
            o("CADUNICO_PENDENTE", "CadÚnico desatualizado", "tarefa_solicitar_documento", ["cadúnico"], EX.CADUNICO_PENDENTE),
            o("RENDA_ACIMA_DO_LIMITE", "Renda acima do limite", "tarefa_analise_advogada", ["renda alta"], EX.RENDA_ACIMA_DO_LIMITE),
          ],
        }),
        tarefa({
          key: "tarefa_avaliacao_social",
          titulo: "Preparar a avaliação social",
          papel: PAPEIS.ATENDIMENTO,
          prazo: [2, 4],
          descricao:
            "Orientar {{cliente.nome}} sobre a visita/avaliação social e reunir comprovantes de despesas da casa. " +
            "Ao concluir, escreva se a família está preparada para a avaliação social.",
          outcomes: [
            o("AVALIACAO_SOCIAL_OK", "Pronto para a avaliação social", "tarefa_analisar_direito", ["preparado", "orientado"], EX.AVALIACAO_SOCIAL_OK),
            o("DOCUMENTACAO_INCOMPLETA", "Faltam comprovantes", "tarefa_solicitar_documento", ["faltam comprovantes"], EX.DOCUMENTACAO_INCOMPLETA),
          ],
        }),
      ],
    }),
  }),
  T({
    id: "prev-auxilio-incapacidade",
    nome: "Auxílio por incapacidade temporária",
    area: "Previdenciário",
    descricao:
      "Antigo auxílio-doença: conferência médica, requerimento, perícia e ação judicial em caso de negativa.",
    quando_usar: "Cliente afastado do trabalho por doença ou acidente.",
    vinculo_sugerido: { grupo_acao: "Auxílio-doença", tipo_processo: "previdenciario" },
    nodes: troncoPrevidenciario({
      beneficio: "auxílio por incapacidade temporária",
      requisitos: "qualidade de segurado na data de início da incapacidade, carência de 12 contribuições (dispensada em acidente de qualquer natureza e nas doenças do art. 151 da Lei 8.213/91) e incapacidade temporária para o trabalho habitual por mais de 15 dias comprovada por documentação médica",
      oQueConferir:
        "Verificar documentos pessoais, CNIS, atestados, laudos e exames recentes e comprovante de afastamento.",
      depoisDaTriagem: "tarefa_doc_medica",
      especificas: [
        tarefa({
          key: "tarefa_doc_medica",
          titulo: "Conferir documentação médica e período de afastamento",
          papel: PAPEIS.TRIAGEM,
          prazo: [1, 3],
          descricao:
            "Conferir se os laudos de {{cliente.nome}} são recentes, têm CID e indicam o período de incapacidade. " +
            "Ao concluir, escreva se a documentação médica está suficiente ou o que falta.",
          outcomes: [
            o("DOC_MEDICA_OK", "Documentação médica suficiente", "tarefa_analisar_direito", ["laudo ok"], EX.DOC_MEDICA_OK),
            o("DOC_MEDICA_INSUFICIENTE", "Documentação médica insuficiente", "tarefa_solicitar_documento", ["laudo antigo"], EX.DOC_MEDICA_INSUFICIENTE),
          ],
        }),
      ],
    }),
  }),
  T({
    id: "prev-pensao-por-morte",
    nome: "Pensão por morte",
    area: "Previdenciário",
    descricao:
      "Pensão por morte com conferência da qualidade de segurado do falecido e da dependência do requerente.",
    quando_usar: "Viúvo(a), companheiro(a) ou filhos que buscam a pensão.",
    vinculo_sugerido: { grupo_acao: "Pensão por morte", tipo_processo: "previdenciario" },
    nodes: troncoPrevidenciario({
      beneficio: "pensão por morte",
      requisitos: "pensão por morte NÃO exige carência (art. 26, I, da Lei 8.213/91) — conferir óbito, qualidade de segurado do falecido na data do óbito (ou direito adquirido a aposentadoria), condição de dependente do requerente e, para cônjuge/companheiro(a), a duração conforme 18 contribuições, 2 anos de união e idade do dependente (art. 77, § 2º, V)",
      oQueConferir:
        "Verificar certidão de óbito, documentos do falecido e do requerente, CNIS do falecido e provas de união/dependência.",
      depoisDaTriagem: "tarefa_dependencia",
      especificas: [
        tarefa({
          key: "tarefa_dependencia",
          titulo: "Conferir dependência e qualidade de segurado do falecido",
          papel: PAPEIS.TRIAGEM,
          prazo: [2, 5],
          descricao:
            "Conferir se {{cliente.nome}} comprova a dependência (casamento, união estável ou filiação) e se o falecido mantinha a qualidade de segurado. " +
            "Ao concluir, escreva se a dependência está comprovada, se a prova está frágil, ou se o falecido não tinha qualidade de segurado.",
          outcomes: [
            o("DEPENDENCIA_COMPROVADA", "Dependência comprovada", "tarefa_analisar_direito", ["comprovada", "união estável"], EX.DEPENDENCIA_COMPROVADA),
            o("DEPENDENCIA_FRAGIL", "Prova de dependência frágil", "tarefa_solicitar_documento", ["frágil", "poucas provas"], EX.DEPENDENCIA_FRAGIL),
            o("QUALIDADE_SEGURADO_NAO", "Falecido sem qualidade de segurado", "tarefa_analise_advogada", ["perdeu qualidade"], EX.QUALIDADE_SEGURADO_NAO),
          ],
        }),
      ],
    }),
  }),

  // ── Bancário ────────────────────────────────────────────────
  T({
    id: "banc-revisional-contrato",
    nome: "Revisional de contrato bancário",
    area: "Bancário",
    descricao:
      "Revisão de juros e encargos: reunião de contratos e extratos, cálculo, tentativa administrativa e ação judicial.",
    quando_usar: "Cliente com contrato bancário com juros abusivos ou encargos indevidos.",
    vinculo_sugerido: { grupo_acao: "Revisional bancária", tipo_processo: "civel" },
    nodes: troncoJudicial({
      peca: "ação revisional",
      oQueConferir:
        "Verificar contrato assinado, extratos, comprovantes de pagamento e documentos pessoais.",
      oQueEscrever: "Apontar os encargos questionados e juntar a planilha de cálculo.",
      depoisDaTriagem: "tarefa_extratos",
      especificas: [
        tarefa({
          key: "tarefa_extratos",
          titulo: "Obter contratos e extratos junto ao banco",
          papel: PAPEIS.TRIAGEM,
          prazo: [3, 7],
          limite: LIMITE_PADRAO,
          descricao:
            "Solicitar ao banco os contratos e extratos de {{cliente.nome}} necessários ao cálculo. " +
            "Ao concluir, escreva se conseguiu todos os documentos ou o que ainda falta.",
          outcomes: [
            o("EXTRATOS_OBTIDOS", "Extratos obtidos", "tarefa_calculo", ["consegui", "banco enviou"], EX.EXTRATOS_OBTIDOS),
            o("EXTRATOS_PARCIAIS", "Extratos parciais", "tarefa_extratos", ["faltou período", "parcial"], EX.EXTRATOS_PARCIAIS),
          ],
        }),
        tarefa({
          key: "tarefa_calculo",
          titulo: "Elaborar cálculo revisional",
          papel: PAPEIS.CONTROLADORIA,
          prazo: [3, 5],
          limite: LIMITE_PADRAO,
          descricao:
            "Calcular a diferença devida no contrato de {{cliente.nome}} e anexar a planilha. " +
            "Ao concluir, escreva o valor encontrado, se faltam extratos, ou se o valor é irrisório e não compensa a ação.",
          outcomes: [
            o("CALCULO_CONCLUIDO", "Cálculo concluído", "tarefa_tentativa_adm", ["cálculo pronto", "planilha"], EX.CALCULO_CONCLUIDO),
            o("FALTAM_EXTRATOS", "Faltam extratos", "tarefa_extratos", ["faltam extratos"], EX.FALTAM_EXTRATOS),
            o("VALOR_IRRISORIO_NAO_COMPENSA", "Valor não compensa", "encerrar_inviavel", ["irrisório", "não compensa"], EX.VALOR_IRRISORIO_NAO_COMPENSA),
          ],
        }),
        tarefa({
          key: "tarefa_tentativa_adm",
          titulo: "Tentar solução administrativa com o banco",
          papel: PAPEIS.ATENDIMENTO,
          prazo: [5, 10],
          limite: LIMITE_PADRAO,
          descricao:
            "Registrar reclamação junto ao banco/Bacen/consumidor.gov em nome de {{cliente.nome}} e acompanhar a resposta. " +
            "Ao concluir, escreva se o banco resolveu ou negou.",
          outcomes: [
            o("ADM_RESOLVIDO", "Resolvido administrativamente", "tarefa_comunicar", ["acordo", "banco devolveu"], EX.ADM_RESOLVIDO),
            o("ADM_NEGADO", "Banco negou", "tarefa_elaborar", ["negou", "sem acordo"], EX.ADM_NEGADO),
          ],
        }),
      ],
    }),
  }),
  T({
    id: "banc-superendividamento",
    nome: "Superendividamento",
    area: "Bancário",
    descricao:
      "Repactuação de dívidas do consumidor superendividado, com tentativa de acordo antes da ação.",
    quando_usar: "Cliente com várias dívidas que comprometem o mínimo existencial.",
    vinculo_sugerido: { grupo_acao: "Superendividamento", tipo_processo: "consumidor" },
    nodes: troncoJudicial({
      peca: "ação de repactuação de dívidas",
      oQueConferir:
        "Verificar documentos pessoais, comprovante de renda, contratos, faturas e lista completa das dívidas.",
      oQueEscrever: "Demonstrar o comprometimento da renda e apresentar o plano de pagamento.",
      depoisDaTriagem: "tarefa_mapa_dividas",
      especificas: [
        tarefa({
          key: "tarefa_mapa_dividas",
          titulo: "Levantar todas as dívidas e a renda do cliente",
          papel: PAPEIS.CONTROLADORIA,
          prazo: [3, 5],
          descricao:
            "Montar o mapa das dívidas de {{cliente.nome}}, com credores, valores e parcelas, e calcular o quanto compromete a renda. " +
            "Ao concluir, escreva o total das dívidas, o percentual da renda comprometida e se ainda faltam documentos.",
          outcomes: [
            o("CALCULO_CONCLUIDO", "Mapa de dívidas concluído", "tarefa_proposta_acordo", ["mapa pronto"], EX.CALCULO_CONCLUIDO),
            o("DOCUMENTACAO_INCOMPLETA", "Faltam contratos ou faturas", "tarefa_solicitar_documento", ["faltam faturas"], EX.DOCUMENTACAO_INCOMPLETA),
          ],
        }),
        tarefa({
          key: "tarefa_proposta_acordo",
          titulo: "Apresentar proposta de repactuação aos credores",
          papel: PAPEIS.ATENDIMENTO,
          prazo: [5, 10],
          limite: LIMITE_PADRAO,
          descricao:
            "Enviar a proposta de pagamento de {{cliente.nome}} aos credores e registrar as respostas. " +
            "Ao concluir, escreva se houve acordo com os credores ou se a via administrativa se esgotou.",
          outcomes: [
            o("ACORDO_POSSIVEL", "Acordo aceito", "tarefa_comunicar", ["aceitaram", "acordo fechado"], EX.ACORDO_POSSIVEL),
            o("ACORDO_INVIAVEL", "Sem acordo", "tarefa_elaborar", ["recusaram", "sem acordo"], EX.ACORDO_INVIAVEL),
          ],
        }),
      ],
    }),
  }),
  T({
    id: "banc-descontos-indevidos-beneficio",
    nome: "Descontos indevidos no benefício (consignado)",
    area: "Bancário",
    descricao:
      "Empréstimo ou associação descontada do benefício sem autorização: extrato do INSS, cálculo e ação.",
    quando_usar: "Aposentado ou pensionista com desconto que não reconhece.",
    vinculo_sugerido: { grupo_acao: "Descontos indevidos", tipo_processo: "consumidor" },
    nodes: troncoJudicial({
      peca: "ação declaratória com pedido de devolução e danos morais",
      oQueConferir:
        "Verificar documentos pessoais, extrato de pagamento de benefício e histórico de consignações do Meu INSS.",
      oQueEscrever: "Detalhar os descontos não autorizados, o valor a devolver em dobro e o dano moral.",
      depoisDaTriagem: "tarefa_extratos",
      especificas: [
        tarefa({
          key: "tarefa_extratos",
          titulo: "Obter extrato de consignações do INSS",
          papel: PAPEIS.TRIAGEM,
          prazo: [2, 4],
          limite: LIMITE_PADRAO,
          descricao:
            "Baixar o histórico de consignações e os extratos de pagamento de {{cliente.nome}} e identificar cada desconto contestado. " +
            "Ao concluir, escreva quais descontos foram identificados ou o que ainda falta obter.",
          outcomes: [
            o("EXTRATOS_OBTIDOS", "Extratos obtidos", "tarefa_calculo", ["extrato ok"], EX.EXTRATOS_OBTIDOS),
            o("EXTRATOS_PARCIAIS", "Extratos incompletos", "tarefa_extratos", ["parcial"], EX.EXTRATOS_PARCIAIS),
          ],
        }),
        tarefa({
          key: "tarefa_calculo",
          titulo: "Calcular o valor descontado indevidamente",
          papel: PAPEIS.CONTROLADORIA,
          prazo: [2, 4],
          descricao:
            "Somar os descontos indevidos sofridos por {{cliente.nome}}, com atualização e devolução em dobro quando cabível. " +
            "Ao concluir, escreva o valor encontrado ou se o valor não compensa a ação.",
          outcomes: [
            o("CALCULO_CONCLUIDO", "Cálculo concluído", "tarefa_tentativa_adm", ["cálculo pronto"], EX.CALCULO_CONCLUIDO),
            o("VALOR_IRRISORIO_NAO_COMPENSA", "Valor não compensa", "encerrar_inviavel", ["irrisório"], EX.VALOR_IRRISORIO_NAO_COMPENSA),
          ],
        }),
        tarefa({
          key: "tarefa_tentativa_adm",
          titulo: "Pedir o cancelamento e a devolução ao banco",
          papel: PAPEIS.ATENDIMENTO,
          prazo: [5, 10],
          limite: LIMITE_PADRAO,
          descricao:
            "Registrar o pedido de cancelamento do desconto e devolução em nome de {{cliente.nome}} e acompanhar a resposta. " +
            "Ao concluir, escreva se o banco resolveu ou negou.",
          outcomes: [
            o("ADM_RESOLVIDO", "Banco resolveu", "tarefa_comunicar", ["cancelou", "devolveu"], EX.ADM_RESOLVIDO),
            o("ADM_NEGADO", "Banco negou", "tarefa_elaborar", ["negou"], EX.ADM_NEGADO),
          ],
        }),
      ],
    }),
  }),
  T({
    id: "banc-negativacao-indevida",
    nome: "Negativação indevida",
    area: "Bancário",
    descricao:
      "Nome negativado sem dívida legítima: extrato dos órgãos de proteção, tentativa de baixa e ação com danos morais.",
    quando_usar: "Cliente negativado por dívida que não reconhece ou já paga.",
    vinculo_sugerido: { grupo_acao: "Negativação indevida", tipo_processo: "consumidor" },
    nodes: troncoJudicial({
      peca: "ação declaratória de inexistência de débito com danos morais",
      oQueConferir:
        "Verificar documentos pessoais, extrato de SPC/Serasa e comprovantes de pagamento, se houver.",
      oQueEscrever: "Demonstrar a inexistência da dívida, pedir a baixa da negativação e o dano moral.",
      depoisDaTriagem: "tarefa_extratos",
      especificas: [
        tarefa({
          key: "tarefa_extratos",
          titulo: "Obter extratos dos órgãos de proteção ao crédito",
          papel: PAPEIS.TRIAGEM,
          prazo: [1, 3],
          limite: LIMITE_PADRAO,
          descricao:
            "Emitir os extratos de SPC, Serasa e Boa Vista de {{cliente.nome}} e identificar cada anotação contestada. " +
            "Ao concluir, escreva as negativações encontradas ou o que faltou consultar.",
          outcomes: [
            o("EXTRATOS_OBTIDOS", "Extratos obtidos", "tarefa_tentativa_adm", ["extrato ok"], EX.EXTRATOS_OBTIDOS),
            o("EXTRATOS_PARCIAIS", "Consulta incompleta", "tarefa_extratos", ["faltou consultar"], EX.EXTRATOS_PARCIAIS),
          ],
        }),
        tarefa({
          key: "tarefa_tentativa_adm",
          titulo: "Pedir a baixa da negativação ao credor",
          papel: PAPEIS.ATENDIMENTO,
          prazo: [5, 10],
          limite: LIMITE_PADRAO,
          descricao:
            "Notificar o credor pedindo a baixa da anotação em nome de {{cliente.nome}} e registrar o protocolo. " +
            "Ao concluir, escreva se a negativação foi retirada ou se o credor negou.",
          outcomes: [
            o("ADM_RESOLVIDO", "Negativação retirada", "tarefa_comunicar", ["retirou", "baixou"], EX.ADM_RESOLVIDO),
            o("ADM_NEGADO", "Credor negou", "tarefa_elaborar", ["negou", "manteve"], EX.ADM_NEGADO),
          ],
        }),
      ],
    }),
  }),

  // ── Família ─────────────────────────────────────────────────
  T({
    id: "fam-divorcio",
    nome: "Divórcio",
    area: "Família",
    descricao:
      "Divórcio consensual ou litigioso, com separação do caminho conforme o acordo entre as partes.",
    quando_usar: "Cliente que quer se divorciar, com ou sem acordo.",
    vinculo_sugerido: { grupo_acao: "Divórcio", tipo_processo: "familia" },
    nodes: troncoJudicial({
      peca: "petição de divórcio",
      oQueConferir:
        "Verificar certidão de casamento atualizada, documentos do casal, certidões dos filhos e relação de bens.",
      oQueEscrever: "Descrever partilha, guarda, visitas e alimentos conforme o combinado.",
      depoisDaTriagem: "tarefa_verificar_acordo",
      especificas: [
        tarefa({
          key: "tarefa_verificar_acordo",
          titulo: "Verificar se há acordo entre as partes",
          papel: PAPEIS.ATENDIMENTO,
          prazo: [2, 5],
          limite: LIMITE_PADRAO,
          descricao:
            "Confirmar com {{cliente.nome}} se a outra parte concorda com o divórcio, a partilha, a guarda e os alimentos. " +
            "Ao concluir, escreva se é consensual ou litigioso.",
          outcomes: [
            o("DIVORCIO_CONSENSUAL", "Consensual", "tarefa_elaborar", ["consensual", "acordo"], EX.DIVORCIO_CONSENSUAL),
            o("DIVORCIO_LITIGIOSO", "Litigioso", "tarefa_elaborar", ["litigioso", "sem acordo"], EX.DIVORCIO_LITIGIOSO),
          ],
        }),
      ],
    }),
  }),
  T({
    id: "fam-investigacao-paternidade",
    nome: "Investigação de paternidade",
    area: "Família",
    descricao:
      "Reconhecimento de paternidade com acompanhamento do exame de DNA e desfecho conforme o resultado.",
    quando_usar: "Criança ou adulto que busca reconhecimento de paternidade.",
    vinculo_sugerido: { grupo_acao: "Investigação de paternidade", tipo_processo: "familia" },
    nodes: [
      gatilho("tarefa_conferir"),
      blocoConferirDocumentacao(EX, {
        oQueConferir:
          "Verificar certidão de nascimento, documentos da mãe e do filho e dados de qualificação do suposto pai.",
        completaNext: "tarefa_elaborar",
      }),
      blocoSolicitarDocumento(EX),
      blocoAnaliseAdvogada(EX, { viavelNext: "tarefa_elaborar" }),
      ...nucleoJudicial(EX, {
        peca: "ação de investigação de paternidade",
        oQueEscrever: "Pedir o exame de DNA e, se cabível, alimentos provisórios.",
        posProtocolo: "tarefa_acompanhar_dna",
      }),
      tarefa({
        key: "tarefa_acompanhar_dna",
        titulo: "Acompanhar o exame de DNA",
        papel: PAPEIS.ATENDIMENTO,
        prazo: [10, 30],
        limite: LIMITE_PADRAO,
        descricao:
          "Avisar {{cliente.nome}} da data da coleta, confirmar o comparecimento e juntar o laudo no processo {{processo.numero}}. " +
          "Ao concluir, escreva o resultado do exame ou se houve recusa.",
        outcomes: [
          o("DNA_POSITIVO", "DNA positivo", "tarefa_controladoria", ["positivo", "confirmou paternidade"], EX.DNA_POSITIVO),
          o("DNA_NEGATIVO", "DNA negativo", "tarefa_comunicar", ["negativo", "excluiu"], EX.DNA_NEGATIVO),
          o("DNA_RECUSA", "Recusa em fazer o exame", "tarefa_controladoria", ["recusou", "não compareceu"], EX.DNA_RECUSA),
        ],
      }),
    ],
  }),
  T({
    id: "fam-alimentos",
    nome: "Alimentos (fixação ou revisão)",
    area: "Família",
    descricao:
      "Pedido de pensão alimentícia com tentativa de acordo prévio e pedido de urgência quando necessário.",
    quando_usar: "Cliente que precisa fixar, aumentar ou revisar a pensão alimentícia.",
    vinculo_sugerido: { grupo_acao: "Alimentos", tipo_processo: "familia" },
    nodes: troncoJudicial({
      peca: "ação de alimentos",
      oQueConferir:
        "Verificar certidão de nascimento, documentos das partes, comprovantes de despesas da criança e indícios da renda do alimentante.",
      oQueEscrever: "Demonstrar a necessidade, a possibilidade e pedir alimentos provisórios.",
      depoisDaTriagem: "tarefa_tentar_acordo",
      especificas: [
        tarefa({
          key: "tarefa_tentar_acordo",
          titulo: "Tentar acordo sobre o valor da pensão",
          papel: PAPEIS.ATENDIMENTO,
          prazo: [3, 7],
          limite: LIMITE_PADRAO,
          descricao:
            "Conversar com a outra parte sobre o valor da pensão para {{cliente.nome}} e registrar o que foi proposto. " +
            "Ao concluir, escreva se há acordo possível, se o caso é urgente ou se segue pelo rito comum.",
          outcomes: [
            o("ACORDO_POSSIVEL", "Acordo possível", "tarefa_elaborar", ["aceitou", "acordo"], EX.ACORDO_POSSIVEL),
            o("PEDIDO_URGENTE", "Caso urgente", "tarefa_elaborar", ["urgente", "sem nada para comer"], EX.PEDIDO_URGENTE),
            o("RITO_COMUM", "Segue pelo rito comum", "tarefa_elaborar", ["sem acordo", "normal"], EX.RITO_COMUM),
          ],
        }),
      ],
    }),
  }),

  // ── Trabalhista ─────────────────────────────────────────────
  T({
    id: "trab-reclamatoria-verbas",
    nome: "Reclamatória trabalhista (verbas rescisórias)",
    area: "Trabalhista",
    descricao:
      "Cobrança de verbas rescisórias, com análise de prescrição, cálculo e acompanhamento da audiência.",
    quando_usar: "Cliente demitido sem receber corretamente as verbas.",
    vinculo_sugerido: { grupo_acao: "Reclamatória trabalhista", tipo_processo: "trabalhista" },
    nodes: troncoJudicial({
      peca: "reclamatória trabalhista",
      oQueConferir:
        "Verificar CTPS, contrato, TRCT, holerites, extrato do FGTS e comprovantes de jornada.",
      oQueEscrever: "Listar as verbas devidas com o cálculo anexo e os pedidos correspondentes.",
      depoisDaTriagem: "tarefa_prescricao",
      especificas: [
        tarefa({
          key: "tarefa_prescricao",
          titulo: "Conferir prescrição do período",
          papel: PAPEIS.REVISORA,
          prazo: [1, 3],
          descricao:
            "Verificar a data da rescisão de {{cliente.nome}} e definir o período ainda exigível. " +
            "Ao concluir, escreva se está tudo dentro do prazo, se há prescrição parcial ou se já prescreveu.",
          outcomes: [
            o("SEM_PRESCRICAO", "Dentro do prazo", "tarefa_calculo", ["dentro do prazo"], EX.SEM_PRESCRICAO),
            o("PRESCRICAO_PARCIAL", "Prescrição parcial", "tarefa_calculo", ["parcial", "últimos cinco anos"], EX.PRESCRICAO_PARCIAL),
            o("PRESCRITO", "Prescrito", "encerrar_inviavel", ["prescrito", "passou do prazo"], EX.PRESCRITO),
          ],
        }),
        tarefa({
          key: "tarefa_calculo",
          titulo: "Elaborar cálculo trabalhista",
          papel: PAPEIS.CONTROLADORIA,
          prazo: [3, 5],
          descricao:
            "Calcular as verbas devidas a {{cliente.nome}} e anexar a planilha ao processo {{processo.numero}}. " +
            "Ao concluir, escreva o valor apurado, se faltam documentos, ou se o valor não compensa.",
          outcomes: [
            o("CALCULO_TRABALHISTA_OK", "Cálculo concluído", "tarefa_elaborar", ["cálculo pronto"], EX.CALCULO_TRABALHISTA_OK),
            o("DOCUMENTACAO_INCOMPLETA", "Faltam documentos", "tarefa_solicitar_documento", ["faltam holerites"], EX.DOCUMENTACAO_INCOMPLETA),
            o("VALOR_IRRISORIO_NAO_COMPENSA", "Valor não compensa", "encerrar_inviavel", ["irrisório"], EX.VALOR_IRRISORIO_NAO_COMPENSA),
          ],
        }),
      ],
    }),
  }),
  T({
    id: "trab-reconhecimento-vinculo",
    nome: "Reconhecimento de vínculo empregatício",
    area: "Trabalhista",
    descricao:
      "Reconhecimento de vínculo sem registro, com levantamento de provas e testemunhas antes da ação.",
    quando_usar: "Cliente que trabalhou sem carteira assinada.",
    vinculo_sugerido: { grupo_acao: "Reconhecimento de vínculo", tipo_processo: "trabalhista" },
    nodes: troncoJudicial({
      peca: "reclamatória de reconhecimento de vínculo",
      oQueConferir:
        "Verificar documentos pessoais, comprovantes de pagamento, conversas, fotos, crachá e dados do empregador.",
      oQueEscrever: "Demonstrar pessoalidade, habitualidade, onerosidade e subordinação.",
      depoisDaTriagem: "tarefa_provas_vinculo",
      especificas: [
        tarefa({
          key: "tarefa_provas_vinculo",
          titulo: "Levantar provas do vínculo e testemunhas",
          papel: PAPEIS.TRIAGEM,
          prazo: [3, 7],
          descricao:
            "Reunir as provas do trabalho de {{cliente.nome}} (pix, conversas, uniforme, escala) e qualificar duas testemunhas. " +
            "Ao concluir, escreva quais provas existem ou se não há prova nenhuma do vínculo.",
          outcomes: [
            o("VINCULO_COM_PROVA", "Há provas do vínculo", "tarefa_elaborar", ["tem prova", "testemunhas"], EX.VINCULO_COM_PROVA),
            o("VINCULO_SEM_PROVA", "Sem provas suficientes", "tarefa_analise_advogada", ["sem prova", "só a palavra"], EX.VINCULO_SEM_PROVA),
          ],
        }),
      ],
    }),
  }),
  T({
    id: "trab-acidente-insalubridade",
    nome: "Acidente de trabalho / insalubridade",
    area: "Trabalhista",
    descricao:
      "Ação por acidente de trabalho, doença ocupacional ou adicional de insalubridade, com prova médica e pericial.",
    quando_usar: "Cliente que sofreu acidente, adoeceu no trabalho ou trabalha em ambiente insalubre.",
    vinculo_sugerido: { grupo_acao: "Acidente de trabalho", tipo_processo: "trabalhista" },
    nodes: troncoJudicial({
      peca: "reclamatória com pedido de indenização e adicionais",
      oQueConferir:
        "Verificar CAT, laudos e exames, atestados, PPP, holerites e descrição das atividades.",
      oQueEscrever:
        "Descrever o ambiente de trabalho, o dano sofrido e pedir a perícia técnica e os adicionais.",
      depoisDaTriagem: "tarefa_doc_medica",
      especificas: [
        tarefa({
          key: "tarefa_doc_medica",
          titulo: "Conferir documentação médica e técnica",
          papel: PAPEIS.TRIAGEM,
          prazo: [2, 5],
          descricao:
            "Conferir CAT, laudos, PPP e exames de {{cliente.nome}}, verificando nexo com o trabalho. " +
            "Ao concluir, escreva se a documentação está suficiente ou o que precisa ser complementado.",
          outcomes: [
            o("DOC_MEDICA_OK", "Documentação suficiente", "tarefa_elaborar", ["laudo ok", "cat emitida"], EX.DOC_MEDICA_OK),
            o("DOC_MEDICA_INSUFICIENTE", "Documentação insuficiente", "tarefa_solicitar_documento", ["falta cat", "sem laudo"], EX.DOC_MEDICA_INSUFICIENTE),
          ],
        }),
      ],
    }),
  }),
];

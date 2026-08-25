/**
 * Catálogo das exceções da automação: rótulo em português, explicação e as ações de resolução
 * possíveis para cada tipo. É a fonte única usada pela tela `/automacao/excecoes`.
 *
 * Alguns tipos nasceram na Etapa 3 com nome técnico; os nomes consolidados da Etapa 4 estão
 * primeiro e os antigos aparecem como equivalentes para não esconder registros já gravados.
 */

export type AcaoResolucao =
  | "escolher_resultado"
  | "repetir"
  | "trocar_responsavel"
  | "pular_etapa"
  | "encerrar"
  | "ignorar";

export const ACOES_ROTULO: Record<AcaoResolucao, string> = {
  escolher_resultado: "Escolher o resultado correto",
  repetir: "Repetir a operação",
  trocar_responsavel: "Trocar o responsável",
  pular_etapa: "Pular a etapa",
  encerrar: "Encerrar a execução",
  ignorar: "Ignorar",
};

export interface TipoExcecaoInfo {
  rotulo: string;
  explicacao: string;
  severidade: "baixa" | "media" | "alta";
  acoes: AcaoResolucao[];
  /** Nome antigo (Etapa 3) que descreve a mesma situação. */
  equivalente?: string;
}

export const CATALOGO_EXCECOES: Record<string, TipoExcecaoInfo> = {
  ERRO_API: {
    rotulo: "Erro ao falar com o ADVBOX",
    explicacao: "A chamada ao ADVBOX falhou mesmo depois das tentativas automáticas.",
    severidade: "alta",
    acoes: ["repetir", "pular_etapa", "encerrar", "ignorar"],
  },
  FALHA_API_ADVBOX: {
    rotulo: "Erro ao falar com o ADVBOX",
    explicacao: "A chamada ao ADVBOX falhou mesmo depois das tentativas automáticas.",
    severidade: "alta",
    acoes: ["repetir", "pular_etapa", "encerrar", "ignorar"],
    equivalente: "ERRO_API",
  },
  FALHA_CRIACAO_TAREFA: {
    rotulo: "O ADVBOX recusou a criação da tarefa",
    explicacao: "O ADVBOX respondeu que o pedido está inválido — confira responsável e tipo de tarefa.",
    severidade: "alta",
    acoes: ["trocar_responsavel", "repetir", "pular_etapa", "encerrar", "ignorar"],
  },
  USUARIO_NAO_ENCONTRADO: {
    rotulo: "Responsável não existe mais no ADVBOX",
    explicacao: "O colaborador configurado na etapa não aparece mais na lista de usuários do ADVBOX.",
    severidade: "alta",
    acoes: ["trocar_responsavel", "pular_etapa", "encerrar", "ignorar"],
  },
  PROCESSO_SEM_FLUXO: {
    rotulo: "Processo sem fluxo vinculado",
    explicacao: "Havia vínculo esperado com um fluxo e ele não foi encontrado.",
    severidade: "media",
    acoes: ["ignorar", "encerrar"],
  },
  MULTIPLOS_FLUXOS: {
    rotulo: "Mais de um fluxo casou com o processo",
    explicacao: "Dois ou mais fluxos atendem às condições deste processo — decida qual vale.",
    severidade: "media",
    acoes: ["ignorar", "encerrar"],
  },
  BAIXA_CONFIANCA: {
    rotulo: "A IA não teve certeza",
    explicacao:
      "A IA escolheu um resultado, mas com confiança abaixo do limiar configurado. Confirme em um clique.",
    severidade: "media",
    acoes: ["escolher_resultado", "pular_etapa", "encerrar", "ignorar"],
  },
  NAO_CLASSIFICADO: {
    rotulo: "A IA não conseguiu classificar",
    explicacao: "O texto escrito na conclusão não permitiu decidir entre os resultados da etapa.",
    severidade: "media",
    acoes: ["escolher_resultado", "pular_etapa", "encerrar", "ignorar"],
  },
  AGUARDANDO_CLASSIFICACAO: {
    rotulo: "Desfecho pendente de classificação",
    explicacao: "Registro anterior à classificação automática — escolha o resultado correto.",
    severidade: "media",
    acoes: ["escolher_resultado", "pular_etapa", "encerrar", "ignorar"],
    equivalente: "NAO_CLASSIFICADO",
  },
  CONCLUSAO_SEM_TEXTO: {
    rotulo: "Tarefa concluída sem texto",
    explicacao: "A pessoa concluiu a tarefa no ADVBOX sem escrever nada, então não há o que interpretar.",
    severidade: "media",
    acoes: ["escolher_resultado", "pular_etapa", "encerrar", "ignorar"],
  },
  IA_INDISPONIVEL: {
    rotulo: "IA indisponível",
    explicacao: "O provedor de IA não respondeu no tempo esperado. A execução não ficou presa.",
    severidade: "alta",
    acoes: ["repetir", "escolher_resultado", "ignorar"],
  },
  TAREFA_REMOVIDA: {
    rotulo: "Tarefa apagada no ADVBOX",
    explicacao: "A tarefa criada pelo fluxo foi excluída manualmente no ADVBOX.",
    severidade: "alta",
    acoes: ["repetir", "pular_etapa", "encerrar", "ignorar"],
  },
  TAREFA_CRIADA_SEM_VINCULO: {
    rotulo: "Tarefa criada sem vínculo",
    explicacao:
      "A tarefa foi criada no ADVBOX, mas o vínculo local falhou. NÃO repita a criação — reconcilie manualmente.",
    severidade: "alta",
    acoes: ["escolher_resultado", "pular_etapa", "encerrar", "ignorar"],
  },
  FLUXO_QUEBRADO: {
    rotulo: "Fluxo com destino inexistente",
    explicacao: "Uma etapa aponta para um destino que não existe na versão publicada do fluxo.",
    severidade: "alta",
    acoes: ["pular_etapa", "encerrar", "ignorar"],
  },
  DESTINO_INEXISTENTE: {
    rotulo: "Fluxo com destino inexistente",
    explicacao: "Uma etapa aponta para um destino que não existe na versão publicada do fluxo.",
    severidade: "alta",
    acoes: ["pular_etapa", "encerrar", "ignorar"],
    equivalente: "FLUXO_QUEBRADO",
  },
  DADOS_INCONSISTENTES: {
    rotulo: "Divergência entre Intranet e ADVBOX",
    explicacao: "Os dados do processo/tarefa não batem entre os dois sistemas.",
    severidade: "media",
    acoes: ["repetir", "escolher_resultado", "encerrar", "ignorar"],
  },
  CONFIG_INVALIDA: {
    rotulo: "Configuração da etapa incompleta",
    explicacao: "Falta algo obrigatório na etapa (por exemplo, o responsável da tarefa).",
    severidade: "alta",
    acoes: ["trocar_responsavel", "repetir", "pular_etapa", "encerrar", "ignorar"],
  },
  PRAZO_ESTOURADO: {
    rotulo: "Prazo final estourou",
    explicacao: "A tarefa da etapa passou do prazo final registrado na Intranet.",
    severidade: "alta",
    acoes: ["repetir", "pular_etapa", "encerrar", "ignorar"],
  },
  LIMITE_DE_CICLOS_ATINGIDO: {
    rotulo: "Limite de repetições atingido",
    explicacao:
      "Esta etapa já se repetiu o número de vezes permitido no fluxo (por exemplo, pedir o mesmo documento ao cliente). O fluxo parou aqui de propósito, para alguém decidir o que fazer.",
    severidade: "media",
    acoes: ["escolher_resultado", "pular_etapa", "encerrar", "ignorar"],
  },
};

const PADRAO: TipoExcecaoInfo = {
  rotulo: "Ocorrência da automação",
  explicacao: "Situação registrada pelo motor.",
  severidade: "media",
  acoes: ["repetir", "pular_etapa", "encerrar", "ignorar"],
};

export function infoExcecao(tipo: string): TipoExcecaoInfo {
  return CATALOGO_EXCECOES[tipo] ?? PADRAO;
}

/** Tipos em que a resolução natural é escolher o desfecho da etapa. */
export function pedeResultado(tipo: string): boolean {
  return infoExcecao(tipo).acoes.includes("escolher_resultado");
}

export const SEVERIDADE_ORDEM: Record<string, number> = { alta: 0, media: 1, baixa: 2 };

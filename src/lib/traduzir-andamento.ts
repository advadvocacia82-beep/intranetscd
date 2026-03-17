const DICIONARIO: [RegExp, string][] = [
  [/conclusos?\s*(para|ao)\s*sentença/i, "O processo está com o juiz para decisão final."],
  [/conclusos?\s*(para|ao)\s*despacho/i, "O processo está com o juiz para análise."],
  [/conclusos?\s*(para|ao)\s*julgamento/i, "O processo está aguardando julgamento."],
  [/despacho\s*proferido/i, "O juiz analisou o processo e tomou uma decisão intermediária."],
  [/despacho/i, "O juiz emitiu uma decisão intermediária sobre o caso."],
  [/sentença\s*proferida/i, "O juiz proferiu a decisão final sobre o caso."],
  [/sentença/i, "Uma decisão judicial foi emitida."],
  [/intima[çc][ãa]o/i, "Uma das partes foi notificada oficialmente sobre uma decisão ou prazo."],
  [/cita[çc][ãa]o/i, "A parte contrária foi oficialmente comunicada sobre o processo."],
  [/audi[eê]ncia\s*designada/i, "Foi marcada uma audiência para o processo."],
  [/audi[eê]ncia\s*realizada/i, "A audiência foi realizada com sucesso."],
  [/audi[eê]ncia/i, "Há uma audiência agendada ou realizada no processo."],
  [/distribui[çc][ãa]o/i, "O processo foi distribuído a uma vara ou juiz."],
  [/redistribui[çc][ãa]o/i, "O processo foi transferido para outro juiz ou vara."],
  [/juntada\s*de\s*peti[çc][ãa]o/i, "Um documento ou pedido foi anexado ao processo."],
  [/juntada/i, "Um documento foi anexado ao processo."],
  [/peti[çc][ãa]o\s*inicial/i, "A petição que deu início ao processo foi registrada."],
  [/peti[çc][ãa]o/i, "Foi apresentado um pedido ou requerimento ao juiz."],
  [/recurso\s*interposto/i, "Foi apresentado um recurso contra a decisão."],
  [/recurso/i, "Há um recurso em andamento no processo."],
  [/embargos?\s*de\s*declara[çc][ãa]o/i, "Foi pedido esclarecimento sobre pontos da decisão."],
  [/embargos/i, "Foi apresentada uma contestação ou recurso específico."],
  [/tr[âa]nsito\s*em\s*julgado/i, "A decisão é definitiva e não cabe mais recurso."],
  [/arquivamento/i, "O processo foi arquivado."],
  [/desarquivamento/i, "O processo foi retirado do arquivo para nova análise."],
  [/suspens[ãa]o/i, "O andamento do processo foi temporariamente suspenso."],
  [/baixa/i, "O processo foi encerrado ou devolvido à instância anterior."],
  [/remessa/i, "O processo foi enviado a outro órgão ou instância."],
  [/publica[çc][ãa]o/i, "Uma decisão ou despacho foi publicado oficialmente."],
  [/vista\s*(ao|à)\s*parte/i, "As partes podem consultar documentos do processo."],
  [/cumprimento\s*de\s*sentença/i, "A sentença está sendo executada para garantir seu cumprimento."],
  [/mandado\s*expedido/i, "Foi emitida uma ordem judicial para cumprimento."],
  [/penhora/i, "Bens foram bloqueados para garantir pagamento de dívida judicial."],
  [/levantamento\s*de\s*alvar[áa]/i, "Foi autorizado o saque de valores depositados em juízo."],
  [/per[íi]cia/i, "Foi solicitada ou realizada uma análise técnica especializada."],
  [/acordo\s*homologado/i, "O acordo entre as partes foi aprovado pelo juiz."],
  [/concilia[çc][ãa]o/i, "Houve uma tentativa ou sessão de conciliação entre as partes."],
];

export function traduzirAndamento(termo: string): string {
  if (!termo) return "Atualização recente no processo.";
  for (const [regex, traducao] of DICIONARIO) {
    if (regex.test(termo)) return traducao;
  }
  return "O processo teve uma atualização recente e está em andamento.";
}

// Registro centralizado de conteúdo didático por rota.
// Adicione/edite aqui para atualizar guias e tutoriais sem mexer em cada página.

export interface HelpEntry {
  title: string;
  short: string;          // 1-2 frases — vai no PageGuide e no Sheet
  steps?: string[];       // Bullets de "passo a passo" — opcional
  tips?: string[];        // Dicas extras
}

// Match por prefixo: a rota mais específica vence.
export const HELP_CONTENT: Record<string, HelpEntry> = {
  // ─── FINANCEIRO ──────────────────────────────────────────────
  "/financeiro/lancamentos": {
    title: "Lançamentos Financeiros",
    short:
      "Lista de TODAS as movimentações financeiras (receitas e despesas). Use os filtros pra encontrar o que procura. Clique em um item pra ver detalhes ou editar.",
    steps: [
      "Use os filtros do topo pra escolher período, tipo, categoria ou cliente.",
      "Clique em '+ Novo lançamento' pra adicionar uma receita ou despesa manual.",
      "Clique em qualquer linha pra editar ou excluir.",
      "Marque 'Sigilo' se for um lançamento que só o admin deve ver.",
    ],
    tips: [
      "Se a lista estiver vazia, clique em '+' pra criar o primeiro.",
      "Os lançamentos vindos do ADVBox aparecem com a etiqueta 'advbox'.",
    ],
  },
  "/financeiro/importar": {
    title: "Importar PDF Financeiro",
    short:
      "Tem uma planilha em PDF do sistema antigo (ou extrato bancário)? Carregue aqui. A IA lê tudo e mostra um preview antes de adicionar.",
    steps: [
      "Clique em 'Carregar PDF' e escolha o arquivo (até 50MB).",
      "Aguarde a IA processar (Itaú, Nubank, Bradesco, planilhas Excel exportadas — tudo funciona).",
      "Revise o preview: cada linha pode ser editada ou descartada antes de salvar.",
      "Confirme. Os lançamentos entram com origem 'import_pdf' pra você reconhecer depois.",
    ],
    tips: [
      "Nada é salvo até você confirmar — pode testar à vontade.",
      "Lançamentos duplicados são automaticamente filtrados.",
    ],
  },
  "/financeiro/relatorio-clientes": {
    title: "Relatório por Cliente",
    short:
      "Quanto você ganhou de cada cliente, quanto gastou e qual o saldo líquido. Útil pra saber quais clientes são mais rentáveis.",
    steps: [
      "Filtre por período (padrão é 'Mês Atual').",
      "A tabela mostra Receita, Despesa e Saldo de cada cliente.",
      "Clique no nome de um cliente pra abrir os detalhes.",
    ],
  },
  "/financeiro/projecao": {
    title: "Projeção de Fluxo de Caixa",
    short:
      "Estimativa do seu saldo nos próximos 90 dias com base em receitas e despesas recorrentes. Se ficar negativo, o app avisa em vermelho.",
    steps: [
      "O gráfico mostra dia a dia o saldo previsto.",
      "Linhas vermelhas = dias com saldo negativo. Atenção!",
      "A projeção considera lançamentos com 'data_vencimento' futura.",
    ],
  },
  "/financeiro/fluxo-caixa": {
    title: "Fluxo de Caixa",
    short:
      "Visão temporal de receitas e despesas. Útil pra planejamento e pra entender de onde vem (e pra onde vai) o dinheiro.",
    steps: [
      "Escolha o período no topo.",
      "Veja receitas (verde) e despesas (vermelho) lado a lado.",
      "O saldo de cada mês aparece embaixo.",
    ],
  },
  "/financeiro/pagar": {
    title: "Contas a Pagar",
    short: "Tudo que você precisa pagar. Use pra não esquecer prazos.",
    steps: [
      "Lançamentos vencidos aparecem em vermelho no topo.",
      "Clique em 'Marcar como pago' quando quitar.",
      "Use os filtros pra ver só de um período ou categoria.",
    ],
  },
  "/financeiro/receber": {
    title: "Contas a Receber",
    short: "Tudo que está pra entrar. Cobre clientes que estão atrasados.",
    steps: [
      "Lançamentos vencidos sem pagamento ficam destacados.",
      "Clique em 'Gerar cobrança Asaas' pra cobrar automaticamente.",
      "Marque como recebido quando o dinheiro entrar.",
    ],
  },
  "/financeiro": {
    title: "Painel Financeiro",
    short:
      "Painel principal das finanças do escritório. Aqui você vê quanto entrou, saiu e seu saldo. Use os filtros pra ver períodos diferentes.",
    steps: [
      "O filtro padrão é 'Mês Atual'. Mude no topo se quiser ver outro período.",
      "KPIs: Receitas (verde), Despesas (vermelho), Saldo (azul).",
      "Os gráficos mostram a evolução ao longo do tempo.",
      "Use o menu lateral pra ir pra Lançamentos, Importar, Projeção, etc.",
    ],
  },

  // ─── JURÍDICO (preview Onda 2) ───────────────────────────────
  "/juridico/processos": {
    title: "Processos",
    short:
      "Lista de processos sincronizados do ADVBox. Clique em qualquer linha pra ver detalhes, partes, andamentos e prazos.",
  },
  "/juridico/clientes": {
    title: "Clientes",
    short:
      "Lista de clientes vindos do ADVBox. Você não precisa cadastrar aqui — sincroniza automaticamente. Clique pra ver processos do cliente.",
  },
  "/juridico/tarefas": {
    title: "Tarefas",
    short:
      "Tarefas do ADVBox. Atrasadas em vermelho, do dia em amarelo. Marque como concluída quando terminar.",
  },
  "/juridico/movimentacoes": {
    title: "Movimentações",
    short: "Movimentações dos seus processos. Atualiza automaticamente do ADVBox.",
  },
  "/juridico/prazos": {
    title: "Prazos",
    short: "Seus prazos processuais. Os mais próximos aparecem primeiro.",
  },
  "/viabilidade": {
    title: "Viabilidade Jurídica",
    short:
      "Análise de viabilidade feita pela IA. Coloque os dados do caso e ela retorna um parecer em ~30 segundos.",
  },

  // ─── COMUNICAÇÃO ─────────────────────────────────────────────
  "/comunicacao/mensagens": {
    title: "Mensagens Internas",
    short:
      "Chat interno do escritório. Substitui o Microsoft Teams. Use áudio, anexe arquivos e gere mensagens com a IA.",
    steps: [
      "Clique em '+' pra criar conversa nova ou grupo.",
      "Use o microfone pra mandar áudio.",
      "Use o botão IA pra gerar texto a partir de instruções.",
    ],
  },

  // ─── IA ──────────────────────────────────────────────────────
  "/ia/agentes": {
    title: "Agentes de IA",
    short:
      "Agentes personalizados, cada um com uma especialidade. Clique em um agente pra começar a conversar.",
  },
  "/ia/pesquisa-jurisprudencial": {
    title: "Pesquisa Jurisprudencial",
    short:
      "Pesquise jurisprudência por tema, tribunal ou palavra-chave. A IA traz casos similares.",
  },

  // ─── ARQUIVOS ────────────────────────────────────────────────
  "/arquivos": {
    title: "Arquivos do Escritório",
    short:
      "Pasta do Google Drive 'Escritório SCD' integrada aqui. Suba arquivos novos direto pelo app.",
  },
};

/** Retorna a entrada mais específica que casa com a rota atual. */
export function getHelpForRoute(pathname: string): HelpEntry | null {
  const keys = Object.keys(HELP_CONTENT).sort((a, b) => b.length - a.length);
  for (const k of keys) {
    if (pathname === k || pathname.startsWith(k + "/")) return HELP_CONTENT[k];
  }
  return null;
}

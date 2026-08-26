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
  // ─── DASHBOARD ───────────────────────────────────────────────
  "/": {
    title: "Painel Principal",
    short:
      "Sua casa dentro da intranet. Mostra de relance: processos ativos, clientes, prazos do dia, tarefas, publicações DJE e audiências.",
    steps: [
      "Os 6 cards no topo são KPIs — clique em qualquer um pra ir direto pra área.",
      "À direita, 'Atividade recente' mostra o que aconteceu no escritório nas últimas horas.",
      "Use o menu lateral pra navegar entre os módulos.",
      "Clique no botão 'Manual' (no topo) ou no '?' (canto inferior direito) sempre que tiver dúvida.",
    ],
    tips: [
      "Sueli: este é seu ponto de partida. Comece o dia aqui pra ver o que precisa de atenção.",
    ],
  },

  // ─── FINANCEIRO ──────────────────────────────────────────────
  "/financeiro/painel-advbox": {
    title: "Painel ADVBOX (Financeiro)",
    short:
      "Réplica da tela financeira do ADVBOX, com cards, gráfico e tabela de lançamentos. Lança no ADVBOX + replica local; gera boleto/carnê via Asaas no mesmo modal.",
    steps: [
      "Use 'Adicionar → Nova receita/despesa' para abrir o modal completo.",
      "Selecione Conta = ASAAS + Tipo = Receita para liberar a seção de boleto.",
      "Em parcelado + boleto, ative 'Gerar carnê' para receber um PDF único com todas as parcelas.",
      "Datas em vermelho na tabela = vencidas. Ícone 💳 = lançamento com cobrança Asaas.",
    ],
  },
  "/financeiro/lancamentos-legado": {
    title: "Lançamentos (simples)",
    short:
      "Versão enxuta dia-a-dia. Lista limpa estilo ADVBox com filtros rápidos.",
    steps: [
      "Filtros de período já no topo: Mês Atual / 3 Meses / 6 Meses / Personalizado.",
      "Use a busca para achar por cliente, descrição ou categoria.",
      "Os valores sincronizam automaticamente do ADVBox.",
    ],
  },
  "/financeiro/lancamentos": {
    title: "Lançamentos (completa)",
    short:
      "Lista de TODAS as movimentações (receitas e despesas) com filtros avançados.",
    steps: [
      "Clique em '+ Nova Receita' ou '+ Nova Despesa' para registrar manual.",
      "Clique em qualquer linha para editar ou excluir.",
      "Use 'Sigilo' se o lançamento só puder ser visto pelo admin.",
      "Ao digitar valor, use vírgula (2500,00 = R$ 2.500,00) ou só números (250000 = R$ 2.500,00).",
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
  "/financeiro/asaas": {
    title: "Cobranças Asaas",
    short:
      "Cobranças geradas no Asaas — quem pagou, quem está atrasado, gerar novo boleto/PIX.",
    steps: [
      "Filtre por status: pendente, pago, atrasado.",
      "Clique numa cobrança para ver detalhes e link de pagamento.",
      "Use 'Reenviar cobrança' para mandar de novo pelo WhatsApp.",
    ],
  },
  "/financeiro/cobrancas": {
    title: "Recebíveis & Inadimplência",
    short: "Quem está devendo, sincronizado com a ADVBox. Use para cobrar.",
    steps: [
      "Filtre por período (mês, trimestre, ano) e veja vencidos.",
      "Verde = em dia, amarelo = a vencer, vermelho = inadimplente.",
      "Clique no cliente para histórico de contatos e propostas.",
    ],
  },
  "/financeiro/rpv": {
    title: "RPV (Requisição de Pequeno Valor)",
    short: "Cadastro e acompanhamento de RPVs federais.",
    steps: [
      "Veja todas as RPVs com situação e fase.",
      "Filtre por Situação (não expedida, expedida, paga, pendência) e Fase.",
      "Use '+ Nova RPV' para incluir manualmente.",
    ],
  },
  "/financeiro/precatorios": {
    title: "Precatório",
    short: "Cadastro e acompanhamento de precatórios federais.",
    steps: [
      "Veja todos os precatórios com ano de inscrição.",
      "Filtre por Situação e Fase.",
      "Use '+ Novo Precatório' para incluir manualmente.",
    ],
  },
  "/financeiro/relatorios": {
    title: "Relatórios Financeiros",
    short: "Indicadores executivos: receita, despesa, margem, evolução mensal.",
    steps: [
      "Use as abas para alternar entre DRE, fluxo, por cliente, por categoria.",
      "Exporte qualquer tabela em CSV ou PDF pelo botão 'Exportar'.",
      "Os números respeitam o filtro de período no topo.",
    ],
  },
  "/financeiro/centros-custo": {
    title: "Centros de Custo",
    short: "Agrupamento dos lançamentos por centro de custo da ADVBox.",
    steps: [
      "Use os filtros rápidos de período para ver evolução.",
      "Distribuição por Centro mostra peso de cada um.",
      "Lançamentos sem centro aparecem como 'GERAL'.",
    ],
  },
  "/financeiro": {
    title: "Painel Financeiro",
    short:
      "Visão geral das finanças do escritório. Aqui você vê quanto entrou, saiu e o saldo.",
    steps: [
      "O filtro padrão é 'Mês Atual'. Mude no topo se quiser outro período.",
      "Cards verdes (Receitas), vermelhos (Despesas) e azul (Saldo).",
      "Use o menu lateral para abrir Lançamentos, Cobranças ou Relatórios.",
    ],
  },

  // ─── JURÍDICO ────────────────────────────────────────────────
  "/juridico/processos": {
    title: "Processos",
    short:
      "Lista de processos sincronizados do ADVBox. Você não cadastra aqui — vem automático. Clique em qualquer linha pra ver partes, andamentos, prazos e documentos.",
    steps: [
      "Use a busca do topo pra achar pelo número CNJ, nome do cliente ou réu.",
      "Filtros laterais: por status (ativo/arquivado), por advogado responsável, por área.",
      "Clique numa linha pra abrir o detalhe completo do processo.",
      "Botão 'Atualizar' força nova sincronização com o ADVBox.",
    ],
    tips: [
      "Sueli: pra encontrar um processo rápido, cole o número CNJ na busca.",
      "Sigilo de processos é controlado no ADVBox — aqui só reflete.",
    ],
  },
  "/juridico/processos/": {
    title: "Detalhe do Processo",
    short:
      "Tudo sobre um processo: partes, andamentos, prazos, tarefas, documentos e timeline DataJud (tribunal oficial).",
    steps: [
      "Aba 'Partes': autor, réu, advogados, valor da causa.",
      "Aba 'Andamentos': movimentações do tribunal traduzidas pra linguagem simples.",
      "Aba 'Prazos': próximos vencimentos. Marcar como cumprido aqui.",
      "Aba 'DataJud': consulta direta no CNJ — útil pra confirmar última publicação.",
    ],
    tips: ["A última movimentação fica no topo da lista de andamentos."],
  },
  "/juridico/clientes": {
    title: "Clientes",
    short:
      "Lista de clientes vindos do ADVBox. Você não precisa cadastrar aqui — sincroniza automaticamente. Clique pra ver processos do cliente.",
    steps: [
      "Busca por nome, CPF/CNPJ ou telefone.",
      "Clique no cliente pra abrir ficha completa: processos, contatos, financeiro.",
      "Pra cadastrar um cliente NOVO, faça pelo ADVBox — ele aparece aqui em poucos minutos.",
    ],
  },
  "/juridico/clientes/": {
    title: "Detalhe do Cliente",
    short:
      "Ficha completa do cliente: dados pessoais, processos vinculados, histórico financeiro e contatos.",
    steps: [
      "Aba 'Processos': todos os processos onde este cliente é parte.",
      "Aba 'Financeiro': honorários, cobranças e pagamentos.",
      "Botão 'Mensagem' abre conversa de WhatsApp direto.",
    ],
  },
  "/juridico/audiencias": {
    title: "Audiências",
    short:
      "Audiências marcadas. Veja por dia, semana ou mês. Cada audiência mostra processo, tribunal e advogado responsável.",
    steps: [
      "Filtre pelo período (hoje, semana, mês).",
      "Clique numa audiência pra ver o processo associado.",
      "As audiências chegam automaticamente do ADVBox.",
    ],
  },
  "/juridico/prazos": {
    title: "Prazos",
    short:
      "Seus prazos processuais. Os mais próximos aparecem primeiro. Vencidos ficam em vermelho.",
    steps: [
      "Verde = em dia. Amarelo = vence hoje/amanhã. Vermelho = vencido.",
      "Clique no prazo pra abrir o processo associado.",
      "Marque 'Cumprido' quando finalizar a peça.",
    ],
    tips: [
      "Sueli: comece o dia conferindo aqui — evita perder prazo.",
    ],
  },
  "/juridico/movimentacoes": {
    title: "Movimentações",
    short:
      "Movimentações dos seus processos. Atualiza automaticamente do ADVBox e do DataJud (tribunais).",
    steps: [
      "Filtros por processo, tribunal, data e tipo.",
      "Cada movimentação tem tradução em linguagem simples (sem juridiquês).",
      "Clique pra ver o processo completo.",
    ],
  },
  "/publicacoes-dje": {
    title: "Publicações DJE",
    short:
      "Publicações dos diários oficiais (DJE) capturadas automaticamente para os advogados monitorados.",
    steps: [
      "Filtre por advogado, data ou tribunal.",
      "Clique numa publicação pra ler o texto completo e baixar PDF.",
      "Botão 'Marcar como lida' tira da lista de pendentes.",
    ],
    tips: ["A captura é diária. Se faltar algo, peça reprocessamento ao admin."],
  },
  "/juridico/tarefas": {
    title: "Tarefas",
    short:
      "Tarefas operacionais do ADVBox: protocolar petição, juntar documento, contatar cliente, etc. Atrasadas em vermelho.",
    steps: [
      "Filtre por responsável, status ou prazo.",
      "Clique pra ver detalhes e adicionar comentários.",
      "Botão 'Concluir' marca como feita e devolve ao ADVBox.",
    ],
    tips: [
      "Tarefa ≠ Prazo. Prazo é processual; Tarefa é atividade interna.",
    ],
  },
  "/viabilidade": {
    title: "Viabilidade Jurídica",
    short:
      "Análise de viabilidade feita pela IA. Coloque os dados do caso e ela retorna um parecer em ~30 segundos.",
    steps: [
      "Clique em 'Nova análise'.",
      "Selecione o cliente e descreva o caso (quanto mais detalhe, melhor o parecer).",
      "Aguarde ~30s. A IA retorna chance de êxito, fundamentos e jurisprudência.",
      "Salve no histórico ou exporte em PDF.",
    ],
  },

  // ─── INTELIGÊNCIA ARTIFICIAL ─────────────────────────────────
  "/ia": {
    title: "Inteligência Artificial",
    short:
      "Central de ferramentas de IA do escritório. Agentes especializados, transcrição de áudio, extração de PDF, corretor de português e mais.",
    steps: [
      "Cada ferramenta resolve uma necessidade diferente — escolha pelo nome.",
      "Todas usam IA nativa (Lovable AI), sem precisar de API key.",
      "Gemini Flash pra perguntas rápidas, Gemini Pro pra análises profundas.",
    ],
    tips: ["Sueli: pra começar, abra 'Agentes de IA' e escolha o de Pesquisa Jurisprudencial."],
  },
  "/ia/agentes": {
    title: "Agentes de IA",
    short:
      "Agentes personalizados, cada um com uma especialidade (jurisprudência, redação, análise de contrato, etc.). Clique pra começar a conversar.",
    steps: [
      "Cada agente tem uma 'persona' e instruções fixas — ele responde no estilo certo.",
      "Clique no agente pra abrir o chat.",
      "Use 'Novo agente' pra criar um do zero (Admin).",
    ],
  },
  "/ia/agentes/novo": {
    title: "Criar Agente de IA",
    short:
      "Crie um agente personalizado: dê nome, escolha modelo, escreva instruções (system prompt) e teste.",
    steps: [
      "Nome: claro, ex.: 'Análise de Contrato'.",
      "Modelo: Gemini Flash pra rapidez, Gemini Pro pra análise profunda.",
      "System prompt: explique exatamente como o agente deve responder.",
      "Anexe arquivos de treinamento (PDFs, textos) pra dar contexto fixo.",
    ],
  },
  "/ia/correto-portugues": {
    title: "Corretor de Português",
    short:
      "Cole um texto e a IA corrige gramática, ortografia e estilo. Ideal pra petições e e-mails formais.",
    steps: [
      "Cole ou digite o texto.",
      "Clique em 'Corrigir'.",
      "Compare original vs corrigido lado a lado.",
      "Copie o resultado.",
    ],
  },
  "/ia/transcricao": {
    title: "Transcrição de Áudio",
    short:
      "Suba um áudio (reunião, depoimento, ligação) e a IA transcreve em texto. Suporta português brasileiro nativamente.",
    steps: [
      "Carregue o arquivo de áudio (MP3, WAV, M4A — até 25MB).",
      "Aguarde o processamento (~1 min por 10 min de áudio).",
      "Receba o texto corrido. Edite se quiser.",
      "Exporte em TXT ou copie pro clipboard.",
    ],
    tips: ["Áudios com boa qualidade dão transcrição muito precisa."],
  },
  "/ia/extracao-documentos": {
    title: "Extração de Dados de PDF",
    short:
      "Suba um PDF (contrato, sentença, CNH, comprovante) e a IA extrai os dados estruturados — nomes, datas, valores, CPFs.",
    steps: [
      "Carregue o PDF.",
      "Escolha o tipo do documento pra a IA saber o que procurar.",
      "Aguarde a extração (~10-30s).",
      "Os dados aparecem em campos editáveis. Confira e salve.",
    ],
  },
  "/ia/auto-crop": {
    title: "RotaDoc — Auto-Crop de Documentos",
    short:
      "Tira foto torta de um documento (RG, CNH, contrato) e a IA endireita, recorta e melhora a qualidade automaticamente.",
    steps: [
      "Tire foto ou carregue imagem.",
      "A IA detecta as bordas e endireita.",
      "Ajuste o crop manualmente se precisar.",
      "Baixe o PDF/imagem final.",
    ],
  },
  "/ia/analise-viabilidade": {
    title: "Análise de Viabilidade (IA)",
    short:
      "Descreva o caso e a IA dá um parecer fundamentado: chances de êxito, fundamentos legais e jurisprudência.",
    steps: [
      "Descreva o caso com detalhes (cliente, fatos, pretensão).",
      "Anexe documentos relevantes (opcional).",
      "Aguarde o parecer (~30s).",
      "Salve no cliente ou exporte em PDF.",
    ],
    tips: [
      "Quanto mais contexto você der, mais útil o parecer.",
      "Limite de uso diário: 2.000 análises (não vai estourar).",
    ],
  },
  "/ia/pesquisa-jurisprudencial": {
    title: "Pesquisa Jurisprudencial",
    short:
      "Pesquise jurisprudência por tema, tribunal ou palavra-chave. A IA traz casos similares com ementa e link.",
    steps: [
      "Digite o tema ou cole trecho do caso.",
      "Filtre por tribunal (STF, STJ, TJs, TRTs).",
      "Receba lista com ementa, relator e link.",
      "Salve os mais relevantes em 'Decisões Favoráveis'.",
    ],
  },

  // ─── COMUNICAÇÃO ─────────────────────────────────────────────
  "/comunicacao": {
    title: "Comunicação",
    short:
      "Central de comunicação: mensagens internas, WhatsApp, mural de avisos e portal do cliente.",
    steps: [
      "Mensagens: chat interno (substitui o Teams).",
      "WhatsApp: atendimento de clientes via Z-API.",
      "Mural: avisos pra todo o escritório.",
      "Portal do Cliente: área externa do cliente.",
    ],
  },
  "/comunicacao/mensagens": {
    title: "Mensagens Internas",
    short:
      "Chat interno do escritório. Substitui o Microsoft Teams. Use áudio, anexe arquivos e gere mensagens com a IA.",
    steps: [
      "Clique em '+' pra criar conversa nova ou grupo.",
      "Use o microfone pra mandar áudio.",
      "Use o botão IA pra gerar texto a partir de instruções.",
      "Clique no nome de um colega pra ver perfil completo.",
    ],
    tips: ["Mensagens não lidas aparecem com badge azul no menu."],
  },
  "/whatsapp": {
    title: "WhatsApp (Central de Atendimento)",
    short:
      "Central oficial do número (98) 97022-7644 via Z-API. Multi-atendente, com IA opcional pra responder automático.",
    steps: [
      "Coluna esquerda: lista de conversas. Não lidas em verde.",
      "Coluna do meio: chat ativo. Áudio, foto, PDF, contato — tudo suportado.",
      "Coluna direita: dados do contato e respostas rápidas.",
      "Botão 'IA' liga/desliga o assistente automático por conversa.",
    ],
    tips: [
      "Sueli: pra responder cliente, basta clicar na conversa e digitar.",
      "Pra mandar contrato: botão de anexo → 'Contrato em PDF'.",
    ],
  },
  "/comunicacao/whatsapp": {
    title: "WhatsApp",
    short:
      "Atalho pra Central de Atendimento WhatsApp. Veja conversas, responda clientes e configure agentes IA.",
  },
  "/comunicacao/aniversariantes": {
    title: "Aniversariantes",
    short:
      "Aniversariantes do dia (clientes e colaboradores). Mensagens automáticas via WhatsApp com vídeo personalizado.",
    steps: [
      "Lista mostra quem faz aniversário hoje, amanhã e na semana.",
      "Mensagem de feliz aniversário é enviada automaticamente às 9h.",
      "Botão 'Enviar agora' permite reenvio manual em caso de falha.",
    ],
  },
  "/comunicacao/templates": {
    title: "Templates de Mensagens",
    short:
      "Modelos de mensagens prontas pra WhatsApp e e-mail. Use variáveis como {{nome}} e {{processo}}.",
    steps: [
      "Clique em '+ Novo template'.",
      "Use {{variáveis}} pra personalizar (nome, processo, valor).",
      "Salve por categoria (cobrança, audiência, parabéns).",
      "Use no WhatsApp pelo botão 'Respostas rápidas'.",
    ],
  },
  "/comunicacao/mural": {
    title: "Mural de Avisos",
    short:
      "Avisos importantes pra todo o escritório. Aparece pra todos os colaboradores logados.",
    steps: [
      "Admin pode criar, editar e fixar avisos.",
      "Avisos urgentes aparecem destacados em vermelho.",
      "Histórico fica disponível pra consulta.",
    ],
  },
  "/comunicacao/portal": {
    title: "Portal do Cliente (gestão)",
    short:
      "Configure o portal externo onde clientes acompanham processos, baixam documentos e mandam mensagens.",
  },

  // ─── ARQUIVOS DO ESCRITÓRIO ──────────────────────────────────
  "/arquivos": {
    title: "Arquivos do Escritório",
    short:
      "Pasta do Google Drive 'Escritório SCD' integrada aqui. Suba, baixe e organize sem sair da intranet.",
    steps: [
      "Navegue por pastas como no Drive.",
      "Botão 'Upload' envia arquivo pra pasta atual.",
      "Busca por nome funciona em todas as pastas.",
      "Clique num arquivo pra preview ou baixar.",
    ],
  },
  "/documentos/arquivos-escritorio": {
    title: "Documentos dos Clientes",
    short:
      "Pasta oficial do Google Drive integrada aqui. Cada subpasta é um cliente — organize, suba documentos e busque por OCR.",
    steps: [
      "Crie subpastas por cliente ou processo.",
      "Upload aceita PDF, DOC, XLS, imagens (até 100MB cada).",
      "Busca lê o conteúdo dos PDFs (OCR) — não só o nome.",
      "Botão 'Baixar tudo' gera um ZIP com a pasta inteira.",
    ],
    tips: [
      "Sincroniza com Google Drive em tempo real.",
      "Acesso protegido por permissão — clientes só veem o que é deles.",
    ],
  },
  "/arquivos/google-drive": {
    title: "Google Drive (proxy)",
    short:
      "Acesso direto à pasta do Google Drive via proxy autenticado. Uploads grandes, sincronização em tempo real.",
  },
  "/arquivos/upload": {
    title: "Upload de Documentos",
    short:
      "Tela dedicada pra envio de documentos. Suporta múltiplos arquivos de uma vez e processamento OCR opcional.",
    steps: [
      "Arraste arquivos ou clique em 'Selecionar'.",
      "Escolha a pasta de destino (cliente/processo).",
      "Marque 'Processar OCR' se for PDF escaneado.",
      "Confirme. O upload roda em background.",
    ],
  },
};

/** Retorna a entrada mais específica que casa com a rota atual. */
export function getHelpForRoute(pathname: string): HelpEntry | null {
  const keys = Object.keys(HELP_CONTENT).sort((a, b) => b.length - a.length);
  for (const k of keys) {
    if (pathname === k) return HELP_CONTENT[k];
    // permite prefixo (rotas com :id), exceto "/" que casaria com tudo
    if (k !== "/" && (pathname === k.replace(/\/$/, "") || pathname.startsWith(k + "/") || (k.endsWith("/") && pathname.startsWith(k)))) {
      return HELP_CONTENT[k];
    }
  }
  return HELP_CONTENT["/"] && pathname === "/" ? HELP_CONTENT["/"] : null;
}

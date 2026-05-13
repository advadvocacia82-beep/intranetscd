// Conteúdo didático "Como usar?" das telas do WhatsApp.
// Texto coloquial, exemplos reais de escritório de advocacia.

export interface WAHelp {
  title: string;
  intro: string;
  steps?: string[];
  examples?: string[];
  tip?: string;
}

export const WA_HELP_CONVERSAS: WAHelp = {
  title: "WhatsApp da equipe — Como usar",
  intro:
    "Aqui você vê TODAS as conversas que chegam pelo WhatsApp do escritório. A lista da esquerda mostra as conversas mais recentes em cima.",
  steps: [
    "Números VERMELHOS na bolinha = mensagens não lidas. Atenda primeiro essas.",
    "Badge VERMELHO 'Novo' = é um cliente que NUNCA foi respondido. Trate com prioridade.",
    "Badge ÂMBAR 'Aguarda humano' = a IA passou a bola pra um humano. O motivo aparece no painel direito.",
    "Clique DIREITO em qualquer conversa pra marcar como NÃO LIDA (volta o destaque).",
    "Use o ícone de FILTRO no topo pra filtrar por TAG, RESPONSÁVEL, 'Primeiro contato' ou 'Aguardam humano'.",
    "Painel direito (3ª coluna) tem etiquetas, responsáveis e anotações internas da conversa selecionada.",
  ],
  examples: [
    "Cliente mandou 'preciso falar urgente' — você vê o badge vermelho, clica e responde.",
    "IA não soube responder uma dúvida sobre processo — aparece 'Aguarda humano' com o motivo.",
  ],
  tip: "Comece o dia filtrando por 'Aguardam humano' pra resolver primeiro o que a IA não conseguiu.",
};

export const WA_HELP_TAGS: WAHelp = {
  title: "Tags — Como organizar conversas",
  intro:
    "Tags são etiquetas coloridas pra você organizar as conversas (ex: 'Lead quente', 'Cliente VIP', 'Reclamação', 'Aguardando documentos').",
  steps: [
    "Clique em 'Nova tag' pra criar. Escolha um nome e uma cor.",
    "Pra atribuir a uma conversa: abra a conversa e no painel direito clique no '+' ao lado de Tags.",
    "Pra remover: clique no X da pill (ou clique de novo na tag).",
  ],
  examples: [
    "VERMELHO pra urgência (Reclamação, Prazo crítico).",
    "VERDE pra resolvido (Acordo fechado, Cliente atendido).",
    "AZUL pra acompanhamento (Aguardando documentos, Em análise).",
    "AMARELO pra leads (Lead quente, Quer orçamento).",
  ],
  tip: "Use cores diferentes por categoria — bate o olho na lista e já sabe o que é cada conversa.",
};

export const WA_HELP_IA_PERFIL: WAHelp = {
  title: "Configurar o robô de atendimento",
  intro:
    "Aqui você configura COMO o robô responde os clientes automaticamente. SÓ ative o switch 'IA ativa' depois que ele estiver bem treinado (próxima aba).",
  steps: [
    "Preencha NOME (ex: 'Maria, assistente do escritório'), FINALIDADE ('atendimento ao cliente') e ESTILO ('formal' pra advocacia).",
    "Em COMPORTAMENTO escreva em texto livre como ele deve agir (veja exemplo abaixo).",
    "Marque as opções de CONTEXTO — isso é MUITO importante: 'Carregar histórico', 'Incluir contexto do ADVBox' (pro robô saber dos processos do cliente) e 'Incluir anotações internas'.",
    "Quando tudo estiver pronto, ative o switch 'IA ativa'. Ela passa a responder TODOS os clientes.",
    "Pode desligar a qualquer momento se quiser pausar — é só clicar no switch.",
  ],
  examples: [
    "COMPORTAMENTO modelo: 'Você é a assistente virtual do escritório. Atenda com gentileza e formalidade. NUNCA dê conselho jurídico — sempre encaminhe pra um advogado. Sempre pergunte o CPF do cliente. Se não souber responder, transfira pra humano.'",
  ],
  tip: "Antes de ativar, faça um teste mandando mensagem do seu próprio celular pro WhatsApp do escritório.",
};

export const WA_HELP_IA_TREINAMENTO: WAHelp = {
  title: "Treinar o robô — onde colocar o conhecimento",
  intro:
    "Aqui você alimenta o robô com TUDO que ele precisa saber pra atender bem. Quanto mais informação você coloca, mais inteligente ele fica.",
  steps: [
    "Clique 'Novo documento' e escolha o tipo: TEXTO (cola texto direto), ARQUIVO (sobe PDF/Word/imagem) ou URL (link de página, o sistema extrai sozinho).",
    "Coloque um TÍTULO claro (ex: 'Horário de atendimento', 'Honorários padrão', 'Como funciona aposentadoria por invalidez').",
    "Escolha a CATEGORIA: geral, produtos, preços, horários, políticas, FAQ, scripts, objeções, casos exemplo.",
    "Escolha a PRIORIDADE: 'crítica' = robô SEMPRE usa, 'alta' = usa quando relevante, 'normal/baixa' = se sobrar contexto.",
  ],
  examples: [
    "Horários e dias de atendimento.",
    "Valores de honorários e formas de pagamento.",
    "Áreas em que o escritório atua (e áreas que NÃO atua).",
    "Scripts prontos pra perguntas comuns ('quanto custa um divórcio', 'como funciona aposentadoria').",
    "Procedimentos internos (pra quem encaminhar cada tipo de cliente).",
    "Informações do escritório (endereço, telefones, redes sociais).",
  ],
  tip: "Comece com 5–10 documentos básicos de categoria 'horários', 'preços', 'políticas' e 'FAQ'. Vá adicionando conforme perceber perguntas frequentes.",
};

export const WA_HELP_IA_INTENCOES: WAHelp = {
  title: "Intenções — automatizar respostas",
  intro:
    "Aqui você ensina o robô a reconhecer situações específicas e fazer ações automáticas. Funciona como: 'SE o cliente escreveu X, FAÇA Y'.",
  steps: [
    "Clique 'Nova intenção' e dê um NOME (ex: 'Pedido de orçamento', 'Cliente quer agendar', 'Reclamação').",
    "Coloque FRASES GATILHO, uma por linha. Ex pra orçamento: quanto custa / qual o valor / quanto cobra / honorários / quero saber o preço.",
    "Escolha a AÇÃO: MENSAGEM (robô responde frase fixa), TRANSFERIR PRA HUMANO (marca 'Aguarda humano'), ENVIAR LINK, APLICAR TAG (marca a conversa) ou ATRIBUIR PRA ALGUÉM.",
    "Ative a intenção. Pronto, o robô já reconhece daqui pra frente.",
  ],
  examples: [
    "'Reclamação' → gatilhos: reclamar / reclamação / inaceitável / absurdo → ação: TRANSFERIR PRA HUMANO.",
    "'Quer agendar' → gatilhos: marcar reunião / agendar / horário disponível → ação: MENSAGEM com sua agenda.",
    "'Orçamento' → gatilhos: quanto custa / valor / honorários → ação: MENSAGEM com tabela de preços.",
  ],
  tip: "Comece com 3–5 intenções simples. Vá criando novas conforme perceber padrões nas mensagens dos clientes.",
};

export const WA_HELP_DETALHES: WAHelp = {
  title: "Painel do contato",
  intro:
    "Aqui você vê tudo do cliente daquela conversa: tags, responsáveis, anotações internas e status de atendimento.",
  steps: [
    "TAGS: clique no '+' pra adicionar uma etiqueta (ex: VIP, Urgente).",
    "RESPONSÁVEIS: clique no '+' pra atribuir um colaborador como dono daquela conversa.",
    "NOTAS DO CONTATO: anotações ligadas a este telefone (ex: 'cliente prefere WhatsApp, não gosta de ligação'). Use @ pra mencionar um colega — ele recebe notificação.",
    "STATUS DE ATENDIMENTO: se a IA passou a bola, aparece o motivo aqui. Quando resolver, clique 'Marcar como resolvido' pra reativar a IA.",
  ],
  tip: "As notas do contato aparecem TODA vez que esse telefone voltar a falar — ótimo pra deixar contexto pra outro colaborador.",
};

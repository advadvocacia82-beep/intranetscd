import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import ModulePage from "@/components/layout/ModulePage";
import { BookOpen } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";


interface Section {
  id: string;
  title: string;
  intro?: string;
  blocks: { q: string; a: string | string[] }[];
}

const SECTIONS: Section[] = [
  {
    id: "bem-vindo",
    title: "1. Bem-vindo à Intranet",
    intro:
      "Esta intranet é o painel central do escritório SCD Advocacia. Concentra finanças, processos jurídicos, comunicação interna, IA e integrações em um só lugar.",
    blocks: [
      {
        q: "Pra que serve?",
        a: [
          "Gerenciar finanças (entradas, saídas, projeções, cobranças).",
          "Acompanhar processos, prazos e tarefas vindos do ADVBox.",
          "Conversar com a equipe (substitui o Microsoft Teams).",
          "Usar IA pra pesquisas, análises e geração de documentos.",
        ],
      },
      {
        q: "Quem pode usar?",
        a: "Apenas colaboradores aprovados pelo administrador. Cadastros novos ficam pendentes até liberação manual.",
      },
    ],
  },
  {
    id: "financeiro",
    title: "2. Financeiro",
    intro:
      "O módulo Financeiro centraliza tudo dentro da intranet. O ponto de partida no dia a dia é a aba Transações (resumo de tudo). A Visão por Cliente continua disponível pra quando precisar olhar UM cliente específico.",
    blocks: [
      {
        q: "Aba Transações — ponto de partida do dia a dia",
        a: [
          "Onde fica: menu lateral → Financeiro → Transações. É a primeira tela que abre.",
          "Pra que serve: ver TUDO num lugar só, sem precisar pular entre clientes.",
          "As 5 sub-abas: Recebidos no mês (quem pagou), Pendentes (quem deve), Despesas pagas, Despesas pendentes, Boletos do mês.",
          "Como ver quem pagou esse mês: clique na aba 'Recebidos no mês'.",
          "Como imprimir UM boleto: aba 'Boletos do mês' → ícone da impressora 🖨️ na linha.",
          "Como baixar PDF de UM boleto: aba 'Boletos do mês' → ícone de download na linha.",
          "Como baixar PDF de TODOS os boletos do mês: botão azul no topo da tela.",
          "Como gerar relatório PDF só das receitas: botão vermelho no topo.",
          "Como ver despesas: aba 'Despesas pagas' ou 'Despesas pendentes'.",
          "Como filtrar por categoria: dropdown 'Categoria' → escolha 'Honorários' (ou outra).",
          "Como reenviar boleto pro cliente por e-mail: aba 'Boletos do mês' → ícone de envelope ✉️ na linha.",
        ],
      },
      {
        q: "Como cadastrar um lançamento manual?",
        a: [
          "Vá em Financeiro → Visão por Cliente.",
          "Busque ou filtre o cliente na lista da esquerda e clique no nome.",
          "No painel da direita, clique em '+ Novo lançamento'.",
          "Escolha Receita ou Despesa, preencha valor (digite 2500,00 para R$ 2.500,00), data e categoria.",
          "Marque 'Sigilo' se for item privado (ex.: retirada de sócio).",
          "Salve — o lançamento aparece imediatamente na tabela do cliente.",
        ],
      },
      {
        q: "Como importar uma planilha do sistema antigo?",
        a: [
          "Hoje a importação fica disponível só pra histórico, em Painel → Importar Histórico (rota /financeiro/legado/importar).",
          "Para movimentação nova, a sincronização com o ADVBox roda automaticamente em background — você não precisa importar nada manualmente.",
          "Se algum lançamento antigo não veio, peça a um administrador pra rodar a sincronização do período em Financeiro → Configurações.",
        ],
      },
      {
        q: "Como gerar uma cobrança no Asaas?",
        a: [
          "Vá em Financeiro → Visão por Cliente e clique no cliente.",
          "Clique em '+ Novo lançamento'.",
          "Marque 'A receber — gerar cobrança no Asaas' e escolha o tipo: PIX, Boleto ou Carnê (parcelado).",
          "Salve. O sistema cria a cobrança direto no Asaas e o link de pagamento é enviado ao cliente automaticamente.",
        ],
      },
      {
        q: "Como ver quanto cada cliente rendeu?",
        a: [
          "Vá em Financeiro → Visão por Cliente e clique no cliente.",
          "No topo do painel da direita aparecem 4 cartões: Recebido (verde), Pendente (amarelo), Atrasado (vermelho) e Saldo.",
          "Para recorte por período, use Financeiro → Relatórios (aba 'Por Cliente' ou 'Honorários/RPV/Precatórios').",
        ],
      },
      {
        q: "Como achar quem está devendo?",
        a: [
          "Vá em Financeiro → Visão por Cliente.",
          "No painel da esquerda, clique no filtro 'Inadimplentes'. A lista filtra automaticamente — clientes com vencimento atrasado aparecem ordenados pelo maior valor devido.",
          "Clique em qualquer um para ver as parcelas em vermelho na tabela ao lado.",
        ],
      },
      {
        q: "Como editar um lançamento errado?",
        a: [
          "Vá em Financeiro → Visão por Cliente e selecione o cliente.",
          "Na tabela do painel da direita, encontre a linha errada e clique em 'Editar' (coluna Ações).",
          "Faça o ajuste de valor, data, status ou categoria e salve. A correção atualiza no banco e no ADVBox automaticamente.",
        ],
      },
      {
        q: "Como exportar relatório?",
        a: [
          "Vá em Financeiro → Relatórios.",
          "No bloco 'Relatórios Rápidos', clique em PDF ou CSV no card da categoria desejada (Geral, Por Cliente, Honorários, RPV/Precatório, etc.).",
          "O arquivo baixa direto — envie pra contadora por e-mail.",
        ],
      },
    ],
  },
  {
    id: "fin-visao-cliente",
    title: "2.1 Financeiro → Visão por Cliente (/financeiro)",
    intro:
      "Tela principal do financeiro. Lista todos os clientes à esquerda; ao clicar num cliente, abre o painel à direita com KPIs e tabela de lançamentos dele.",
    blocks: [
      { q: "Pra quê serve?", a: "Ver, editar e cobrar tudo de um cliente específico em uma única tela — sem precisar abrir 3 telas diferentes." },
      { q: "Quando usar (cenários reais)", a: [
        "Cliente liga perguntando o saldo dele — busca, clica, lê os 4 cartões no topo.",
        "Precisa listar 'quem está devendo' — clica no filtro Inadimplentes.",
        "Cliente renegociou — clica nele → '+ Novo lançamento' → marca Asaas pra emitir nova parcela.",
      ]},
      { q: "Passo a passo — buscar um cliente", a: [
        "1. Painel da esquerda → caixa de busca no topo.",
        "2. Digite parte do nome (mín. 3 letras). A lista filtra em tempo real.",
        "3. Acentos e maiúsculas são ignorados (buscar 'rosidelma' acha 'ROSIDELMA Silva').",
        "4. Clique no cliente — o painel da direita carrega em <1s.",
      ]},
      { q: "Passo a passo — filtrar por status", a: [
        "Acima da lista, 4 botões de filtro:",
        "• Todos — todo cliente com qualquer lançamento (pago, em aberto, vencido).",
        "• A vencer — pelo menos uma parcela pendente com data futura.",
        "• Inadimplentes — parcela vencida há ≥1 dia e não paga. Ordenados por maior valor devido.",
        "• Quitados — TODAS as parcelas como 'pago' ou 'cancelado'.",
      ]},
      { q: "Passo a passo — abrir lançamentos detalhados", a: [
        "1. Clique no nome do cliente na lista da esquerda.",
        "2. Painel da direita: 4 KPIs no topo (Recebido / Pendente / Atrasado / Saldo) + tabela completa.",
        "3. Ordenada por vencimento mais recente. Cada linha = 1 lançamento.",
      ]},
      { q: "Passo a passo — editar um lançamento", a: [
        "1. Na tabela, encontre a linha.",
        "2. Coluna 'Ações' (direita) → ícone de lápis amarelo.",
        "3. Modal abre com campos preenchidos. Altere valor/data/categoria/status.",
        "4. 'Salvar'. Persiste no banco e, se houver advbox_transaction_id (ID único da transação no ADVBox), sincroniza via API.",
      ]},
      { q: "Passo a passo — APAGAR um lançamento (cuidado)", a: [
        "1. Ícone de lixeira vermelha na linha.",
        "2. O diálogo de confirmação mostra cliente, data e valor — e avisa se houver cópias duplicadas escondidas, que saem junto.",
        "3. Confirmando: o lançamento sai de TODAS as telas da Intranet e não volta nas próximas sincronizações.",
        "4. A exclusão vale só para a Intranet: o lançamento continua no ADVBox e a cobrança continua no Asaas. Se também precisar sair de lá, exclua direto no ADVBox/Asaas.",
        "5. Não tem desfazer pela tela (só um administrador consegue reverter). Cuidado dobrado.",
      ]},
      { q: "Passo a passo — gerar cobrança Asaas", a: [
        "1. Com o cliente aberto → '+ Novo lançamento'.",
        "2. Marque 'A receber — gerar cobrança no Asaas'.",
        "3. Escolha tipo: PIX (instantâneo), Boleto (vencimento único) ou Carnê (parcelado N×).",
        "4. Carnê: informe nº parcelas e valor de cada.",
        "5. Salve. Cobrança criada no Asaas em ~3s + link enviado por e-mail/SMS.",
      ]},
      { q: "O que cada coluna significa", a: [
        "Vencimento — data limite (DD/MM/AAAA).",
        "Pagamento — data real de entrada. Vazio se ainda não pago.",
        "Categoria — classificação contábil (Honorários, Sucumbência, Acordo, Despesa Operacional…).",
        "Valor — em reais. Receita positivo, despesa negativo.",
        "Status: Pago (verde), Pendente (amarelo — no prazo), Vencido (vermelho — passou), Cancelado (cinza riscado), Estornado (azul — devolvido).",
      ]},
      { q: "O que NÃO fazer", a: [
        "❌ Apagar sem certeza — o ADVBox apaga junto.",
        "❌ Editar valor de lançamento já pago no Asaas — a cobrança lá não atualiza, fica divergente.",
        "❌ Mudar campo 'origem' manualmente — tem que vir da sync, não digitado.",
      ]},
      { q: "Erros comuns + solução", a: [
        "Cliente não aparece na busca → confirme filtro 'Todos' (não 'Quitados'). Se sumir mesmo assim, cliente_nome vazio — peça reclassificação ao admin.",
        "Cartão 'Recebido' não bate com Asaas → roda /financeiro/auditoria pra checar fantasmas.",
        "'permission denied' ao editar → seu papel é Visualizador. Peça promoção pra Operador.",
      ]},
    ],
  },
  {
    id: "fin-lancamentos",
    title: "2.2 Financeiro → Lançamentos (/financeiro/lancamentos)",
    intro: "Visão tabular de TODOS os lançamentos (todos os clientes, todas as origens) com filtros avançados e exportação.",
    blocks: [
      { q: "Pra quê serve?", a: "Análise transversal — olhar TUDO ao mesmo tempo, com filtros de data, categoria, status e origem." },
      { q: "Quando usar", a: [
        "Fechamento do mês — todas receitas/despesas de Maio.",
        "Auditoria — duplicados, valores estranhos, sem categoria.",
        "Exportar planilha pra contadora.",
      ]},
      { q: "Passo a passo — aplicar filtros", a: [
        "1. Topo: barra com 5 filtros (Período, Tipo, Categoria, Status, Origem).",
        "2. Período padrão 'Mês Atual'. Clique pra escolher Personalizado, Mês Anterior, Últimos 90 dias…",
        "3. Tipo: Receita / Despesa / Todos.",
        "4. Origem: advbox (sync), asaas (cobrança), manual (digitado), import_planilha_* (planilhas antigas).",
        "5. Filtros aplicam ao vivo — sem botão 'Filtrar'.",
      ]},
      { q: "Passo a passo — exportar CSV/Excel", a: [
        "1. Aplique filtros.",
        "2. 'Exportar' no canto superior direito.",
        "3. CSV (Excel/Sheets) ou XLSX (Excel nativo).",
        "4. RESPEITA filtros ativos.",
      ]},
      { q: "O que cada coluna significa", a: [
        "Data Venc. / Data Pag. — vencimento e efetivação.",
        "Cliente — nome limpo (cus_* e customer_* viram NULL automaticamente).",
        "Descrição — texto livre digitado ou herdado.",
        "Categoria / Subtipo — subtipo inferido pelo sistema (honorarios_sucumbencia, retirada_socio, etc.).",
        "Valor — sempre positivo na tabela; tipo indicado pela cor.",
        "Origem — chip (advbox, asaas, manual, import_planilha_04…).",
      ]},
      { q: "O que NÃO fazer", a: [
        "❌ Delete em massa por filtro (segurança — só individual).",
        "❌ Confundir 'manual' (digitação nova) com 'import_planilha' (histórico).",
      ]},
    ],
  },
  {
    id: "fin-asaas",
    title: "2.3 Financeiro → Cobranças Asaas (/financeiro/asaas)",
    intro: "Painel exclusivo de cobranças bancárias (PIX, Boleto, Carnê) emitidas via Asaas. Espelho em tempo real, atualizado por webhook.",
    blocks: [
      { q: "Pra quê serve?", a: "Acompanhar status de cobranças: quem pagou, quem não, vencidas, e reenviar lembretes." },
      { q: "Quando usar", a: [
        "Cliente diz que pagou mas você não tem confirmação — busca pelo nome e vê o status real.",
        "Final do mês — listar RECEIVED pra bater com extrato bancário.",
        "Cliente sumiu — reenviar boleto vencido.",
      ]},
      { q: "Passo a passo — buscar cobrança", a: [
        "1. Busca no topo (nome do cliente ou ID Asaas).",
        "2. Filtre por status: PENDING, RECEIVED, OVERDUE, REFUNDED, CANCELLED.",
        "3. Clique na linha pra ver detalhes (link de pagamento, histórico de webhook, comprovante).",
      ]},
      { q: "Passo a passo — reenviar cobrança vencida", a: [
        "1. Filtre OVERDUE.",
        "2. Selecione (checkbox).",
        "3. 'Reenviar lembrete' — dispara WhatsApp via Z-API com link Asaas atualizado.",
      ]},
      { q: "Passo a passo — cancelar cobrança", a: [
        "1. Abra a cobrança.",
        "2. 'Cancelar no Asaas'.",
        "3. Confirma — DELETE na API + marca CANCELLED. Webhook valida.",
      ]},
      { q: "O que cada status significa", a: [
        "PENDING (amarelo) — emitida, esperando pagamento.",
        "CONFIRMED (verde claro) — pago, ainda não compensado (PIX/Boleto cai D+1).",
        "RECEIVED (verde) — pago e compensado. Vira receita no fin_lancamentos automaticamente.",
        "OVERDUE (vermelho) — passou da data, não pago.",
        "REFUNDED (azul) — estornado.",
        "CANCELLED (cinza) — cancelado antes do pagamento.",
      ]},
      { q: "O que NÃO fazer", a: [
        "❌ Cancelar cobrança RECEIVED — pra devolver use 'Estornar' (REFUND), não 'Cancelar'.",
        "❌ Emitir cobrança duplicada — confira se já tem PENDING/OVERDUE pro mesmo cliente/valor.",
      ]},
    ],
  },
  {
    id: "fin-relatorios",
    title: "2.4 Financeiro → Relatórios (/financeiro/relatorios)",
    intro: "Painel de relatórios prontos (PDF e CSV) com KPIs do período, agrupados por cliente, categoria, advogado responsável e tipo de honorário.",
    blocks: [
      { q: "Pra quê serve?", a: "Gerar relatório executivo em 1 clique — sem precisar montar tabela dinâmica no Excel." },
      { q: "Quando usar", a: [
        "Reunião mensal de gestão — DRE do mês.",
        "Pedido da contadora — movimentações categorizadas.",
        "Análise de sócio — quanto cada advogado captou (relatório 'Por Responsável').",
      ]},
      { q: "Passo a passo — gerar relatório", a: [
        "1. Defina o período no topo (padrão: Mês Atual).",
        "2. Localize o card desejado (Geral, Por Cliente, Honorários, RPV/Precatório…).",
        "3. Clique PDF (vermelho) ou CSV (verde).",
        "4. Download começa imediatamente.",
      ]},
      { q: "Tipos disponíveis", a: [
        "Geral — DRE simplificado: receitas / despesas / saldo.",
        "Por Cliente — ranking de quem mais rendeu/deve no período.",
        "Honorários — quebra por subtipo: iniciais, mensalidade, sucumbência, acordo.",
        "RPV/Precatório — pagamentos federais recebidos.",
        "Custas e Despesas — gastos processuais reembolsáveis.",
        "Por Responsável — receita atribuída a cada advogado (vem do ADVBox).",
      ]},
      { q: "O que NÃO fazer", a: [
        "❌ Mandar CSV bruto pra cliente — contém dados de outros. Use PDF filtrado.",
        "❌ Confundir 'Geral' (inclui despesas) com 'Honorários' (só receita honorária).",
      ]},
    ],
  },
  {
    id: "fin-auditoria",
    title: "2.5 Financeiro → Auditoria ADVBox (/financeiro/auditoria)",
    intro: "Tela técnica que compara lançamentos locais com a API ADVBox e identifica registros 'fantasma' — locais com origem='advbox' cujo txid (ID único da transação no ADVBox) não existe mais lá.",
    blocks: [
      { q: "Pra quê serve?", a: "Detectar drift entre intranet e ADVBox. Quando alguém apaga uma transação direto no ADVBox, a intranet não recebe webhook de DELETE — esta auditoria flagra esses casos." },
      { q: "Quando usar", a: [
        "Mensalmente — rotina de saúde do sistema.",
        "Quando total da intranet diverge do ADVBox em >1%.",
        "Após mudanças manuais grandes no ADVBox (limpeza de cadastros antigos).",
      ]},
      { q: "Passo a passo — rodar auditoria", a: [
        "1. Botão 'Rodar auditoria' no topo direito.",
        "2. Aguarde ~10–30s. Por baixo: pagina TODA a API ADVBox (limit=200/página, while-next), depois compara com locais filtrados (origem='advbox' AND txid NOT NULL).",
        "3. Para cada candidato órfão, probe individual (GET /transactions/<txid>) — só marca FANTASMA se retornar 404.",
        "4. Resultado em 5 cards: Vivos na ADVBox, Locais ADVBox, Órfãos Candidatos, Fantasmas Reais, Falsos Positivos.",
      ]},
      { q: "Como interpretar os números", a: [
        "Fantasmas Reais — confirmados 404 no probe. PODEM ser deletados (ou marcados cancelado).",
        "Falsos Positivos — vieram como candidato mas o probe retornou 200 (bug paginação) ou erro transitório. NÃO deletar.",
        "Imports manuais (planilha) — bloco separado. NÃO são fantasmas; são planilhas Excel antigas que nunca tiveram correspondência no ADVBox por design.",
      ]},
      { q: "Passo a passo — confirmar 1 a 1 antes de deletar", a: [
        "1. Exporte CSV dos fantasmas (botão 'CSV fantasmas').",
        "2. Pra cada txid, abra o ADVBox no navegador e busque o ID na tela de transações.",
        "3. Não existe lá → seguro deletar na intranet.",
        "4. Existe lá → falso positivo. Roda auditoria de novo, provavelmente some.",
      ]},
      { q: "O que NÃO fazer", a: [
        "❌ Delete em massa sem confirmar 1 a 1. ~1% de drift é normal.",
        "❌ Confundir 'Falso Positivo' com 'Fantasma Real'.",
        "❌ Usar esta auditoria pra imports de planilha — eles têm bloco próprio e NUNCA devem ser deletados aqui.",
      ]},
      { q: "Recomendação arquitetural pra zerar drift", a: [
        "Hoje o ADVBox não envia webhook transaction.deleted, gerando ~1% de drift mensal.",
        "Solução A: solicitar à ADVBox cadastro do webhook transaction.deleted apontando pra edge function de sync.",
        "Solução B: agendar poll diário via pg_cron rodando esta auditoria e marcando como 'cancelado' todo local cujo txid retorne 404.",
      ]},
    ],
  },
  {
    id: "fin-config",
    title: "2.6 Financeiro → Configurações (/financeiro/configuracoes)",
    intro: "Painel administrativo de mapeamentos (categorias, contas bancárias, centros de custo, responsáveis) entre intranet e ADVBox. Acesso restrito a admin/Gestor Financeiro.",
    blocks: [
      { q: "Pra quê serve?", a: "Vincular IDs do ADVBox (categoria, conta, centro de custo, responsável) aos rótulos amigáveis da intranet. Sem isso, push de lançamentos pra ADVBox falha." },
      { q: "Quando usar", a: [
        "ADVBox criou nova categoria/conta — aparece 'sem mapeamento' aqui.",
        "Lançamento manual não sobe pra ADVBox — geralmente mapeamento faltando.",
        "Trocou de banco — precisa atualizar a conta padrão.",
      ]},
      { q: "Passo a passo — mapear nova categoria", a: [
        "1. Aba 'Categorias' lista todas (ADVBox + intranet).",
        "2. Sem mapeamento aparece amarelo. 'Vincular'.",
        "3. Selecione a categoria ADVBox equivalente no dropdown.",
        "4. Salve. Novos lançamentos com essa categoria sobem corretamente.",
      ]},
      { q: "Passo a passo — forçar resync do mapping", a: [
        "Botão 'Resincronizar do ADVBox' no topo — refaz fetch de categorias/contas/centros/responsáveis vivos.",
      ]},
      { q: "O que NÃO fazer", a: [
        "❌ Deletar mapeamento em uso — quebra push de lançamentos futuros.",
        "❌ Digitar advbox_id manualmente — sempre use o dropdown (validado por trigger).",
      ]},
    ],
  },
  {
    id: "juridico",
    title: "3. Jurídico",
    intro: "Tudo que vem do ADVBox e dos tribunais oficiais.",
    blocks: [
      {
        q: "Como funcionam os processos do ADVBox?",
        a: "Os processos sincronizam automaticamente do ADVBox a cada poucos minutos. Você não precisa cadastrar nada manualmente.",
      },
      {
        q: "Como gerenciar prazos e tarefas?",
        a: [
          "Prazos: Jurídico → Prazos. Os mais próximos aparecem primeiro.",
          "Tarefas: Jurídico → Tarefas. Atrasadas em vermelho. Marque como concluída quando terminar.",
          "Prazos = compromissos processuais (audiências, recursos). Tarefas = atividades operacionais.",
        ],
      },
      {
        q: "Como pedir análise de viabilidade pra IA?",
        a: [
          "Vá em Viabilidade → Nova análise.",
          "Selecione o cliente e descreva o caso.",
          "A IA gera um parecer em ~30 segundos.",
        ],
      },
      {
        q: "Como funcionam as Publicações DJE?",
        a: "Publicações dos diários oficiais aparecem automaticamente em Publicações DJE. Filtros por advogado e data ajudam a encontrar o que importa.",
      },
    ],
  },
  {
    id: "comunicacao",
    title: "4. Comunicação",
    blocks: [
      {
        q: "Como mandar mensagem interna?",
        a: "Comunicação → Mensagens. Selecione um colega ou crie um grupo. Substitui o Microsoft Teams.",
      },
      {
        q: "Como criar grupo?",
        a: "Em Mensagens, clique em '+' → 'Novo grupo', adicione participantes e dê um nome.",
      },
      {
        q: "Como usar áudio e IA pra escrever?",
        a: [
          "Áudio: clique no microfone na barra de mensagens, fale e solte.",
          "IA: clique no botão de IA, descreva o que quer dizer e ela escreve pra você.",
        ],
      },
    ],
  },
  {
    id: "ia",
    title: "5. Inteligência Artificial",
    intro:
      "A intranet tem várias ferramentas de IA prontas — sem precisar pagar nada extra nem cadastrar API key.",
    blocks: [
      {
        q: "Como pedir um parecer de viabilidade?",
        a: [
          "Vá em Viabilidade → Nova análise.",
          "Selecione o cliente.",
          "Descreva o caso (quanto mais detalhe, melhor — fatos, datas, valores).",
          "Anexe documentos relevantes se tiver.",
          "Clique em 'Analisar'. Em ~30s a IA devolve chance de êxito, fundamentos e jurisprudência.",
        ],
      },
      {
        q: "Como transcrever uma reunião ou áudio?",
        a: [
          "Vá em IA → Transcrição de Áudio.",
          "Suba o arquivo (MP3, WAV, M4A — até 25MB).",
          "Aguarde ~1 minuto pra cada 10 minutos de áudio.",
          "Copie o texto ou exporte em TXT.",
        ],
      },
      {
        q: "Como extrair dados de um PDF (contrato, sentença, RG)?",
        a: [
          "Vá em IA → Extração de Documentos.",
          "Suba o PDF.",
          "Escolha o tipo (contrato, sentença, documento pessoal, etc.).",
          "A IA extrai nomes, CPFs, datas, valores e devolve em campos editáveis.",
        ],
      },
      {
        q: "Como criar um agente de IA personalizado?",
        a: [
          "Vá em IA → Agentes → '+ Novo agente'.",
          "Dê nome e escolha o modelo (Gemini Flash = rápido, Gemini Pro = profundo).",
          "Escreva o 'system prompt' explicando como o agente deve responder.",
          "Anexe arquivos pra dar contexto fixo (jurisprudência, modelos, etc.).",
          "Salve. Ele aparece pra todos os colaboradores.",
        ],
      },
      {
        q: "Tem limite de uso da IA?",
        a: "Sim, mas é alto: 2.000 chamadas por dia. Pra uso normal do escritório, nunca vai estourar.",
      },
    ],
  },
  {
    id: "arquivos",
    title: "6. Documentos dos Clientes",
    intro:
      "A pasta oficial de clientes do Google Drive aparece dentro da intranet — sem precisar abrir outra aba.",
    blocks: [
      {
        q: "Como subir um documento?",
        a: [
          "Vá em Documentos > Documentos dos Clientes.",
          "Navegue até a pasta certa (clique pra entrar).",
          "Botão 'Upload' → escolha o arquivo (até 100MB).",
          "Marque 'Processar OCR' se for PDF escaneado — assim a busca acha o texto depois.",
        ],
      },
      {
        q: "Como organizar por cliente?",
        a: [
          "Crie subpastas com o nome do cliente.",
          "Dentro de cada cliente, crie subpastas por processo ou tipo (Contratos, Procurações, Documentos pessoais).",
          "A organização espelha exatamente o Google Drive — qualquer mudança aqui aparece lá.",
        ],
      },
      {
        q: "Como achar um arquivo rápido?",
        a: [
          "Use a busca no topo da tela.",
          "A busca lê o conteúdo dos PDFs (OCR), não só o nome.",
          "Ex.: buscar 'aposentadoria especial' encontra qualquer PDF que tenha esse texto.",
        ],
      },
      {
        q: "Como baixar uma pasta inteira?",
        a: "Entre na pasta e clique em 'Baixar tudo'. Gera um ZIP com todos os arquivos e subpastas.",
      },
    ],
  },
  {
    id: "advbox",
    title: "7. ADVBox e sincronização",
    blocks: [
      {
        q: "O que sincroniza automaticamente?",
        a: [
          "Clientes",
          "Processos",
          "Tarefas",
          "Movimentações",
          "Lançamentos financeiros",
          "Aniversariantes",
        ],
      },
      {
        q: "Como forçar sincronização?",
        a: "Vá em Financeiro → Sincronizar ADVBox e clique em 'Sincronizar agora'. Para outros módulos, abra a tela e use o botão 'Atualizar'.",
      },
    ],
  },
  {
    id: "aprovacao",
    title: "8. Aprovação de usuários (admin)",
    blocks: [
      {
        q: "Como aprovar um novo colaborador?",
        a: [
          "Vá em Admin → Usuários.",
          "Procure o usuário com status 'Pendente'.",
          "Clique em 'Aprovar'.",
          "Atribua a função (Advogado, Assistente, Estagiário, etc.).",
          "Pronto, ele já consegue entrar.",
        ],
      },
    ],
  },
  {
    id: "auditoria-advbox",
    title: "8.1 Auditoria ADVBox (Fantasmas)",
    intro: "Rota: /financeiro/auditoria — compara lançamentos locais com a API do ADVBox e identifica registros órfãos (\"fantasmas\").",
    blocks: [
      {
        q: "O que é um lançamento fantasma?",
        a: "É um lançamento local com origem='advbox' e transaction_id preenchido, cujo ID NÃO existe mais na API ADVBox (ex.: alguém apagou no ADVBox e a intranet não recebeu o aviso).",
      },
      {
        q: "Como funciona a auditoria?",
        a: [
          "1. Pagina toda a API ADVBox (/transactions, limit=200, while-next, break em página vazia).",
          "2. Filtra locais: origem='advbox' AND transaction_id IS NOT NULL.",
          "3. Para cada candidato órfão, faz probe individual GET /transactions/<txid> — só marca FANTASMA se retornar 404.",
          "4. Lista falsos positivos separadamente (bug paginação ou erro transitório).",
        ],
      },
      {
        q: "E os imports de planilha aparecem como fantasma?",
        a: "Não. Imports com origem='import_planilha_*' são listados num bloco separado, agrupados por mês, com label correto — não são auditados pela API porque nunca tiveram correspondência no ADVBox por design.",
      },
      {
        q: "Por que sempre sobra ~1% de drift?",
        a: [
          "O ADVBox não envia webhook para a intranet quando um lançamento é DELETADO lá. Só envia INSERT/UPDATE.",
          "Recomendação arquitetural (escolha uma):",
          "(A) Solicitar ao ADVBox cadastro de webhook transaction.deleted apontando para nossa edge function de sync.",
          "(B) Agendar poll diário via pg_cron rodando esta auditoria e marcando automaticamente como 'cancelado' todo registro local cujo txid retorne 404.",
        ],
      },
    ],
  },

  {
    id: "faq",
    title: "9. Perguntas comuns",
    blocks: [
      {
        q: "Por que algumas movimentações não aparecem?",
        a: "O ADVBox bloqueia consultas com mais de 9.900 registros (HARD_BLOCK). Em casos assim, fazemos backfill em janelas menores. Se faltar algo, peça uma sincronização específica do período.",
      },
      {
        q: "Como reverter um lançamento errado?",
        a: "Em Financeiro → Lançamentos, clique no item e use 'Editar' ou 'Excluir'. Lançamentos vindos do ADVBox são editáveis aqui sem afetar o ADVBox.",
      },
      {
        q: "Posso usar offline?",
        a: "Não. A intranet precisa de internet pra funcionar (acessa banco, ADVBox, Asaas, IA, etc.).",
      },
      {
        q: "Os dados estão seguros?",
        a: [
          "Sim. Toda página exige login aprovado.",
          "Permissões financeiras são separadas (Visualizador, Operador, Gestor).",
          "Lançamentos com 'Sigilo' só aparecem pra admins.",
          "Toda alteração fica registrada em log de auditoria.",
        ],
      },
      {
        q: "Esqueci como uma página funciona — onde olho?",
        a: "Clique no botão 'ajuda' (?) no canto inferior direito de qualquer tela. Mostra um mini-tutorial daquela página específica.",
      },
    ],
  },
];

export default function Manual() {
  const { hash } = useLocation();
  const [openSections, setOpenSections] = useState<string[]>(["bem-vindo"]);

  // Quando o hash mudar (ex: navegando de outra tela com /manual#fin-visao-cliente),
  // expande automaticamente a seção e faz scrollIntoView.
  useEffect(() => {
    const target = hash.replace(/^#/, "");
    if (!target) return;
    const known = SECTIONS.find((s) => s.id === target);
    if (!known) return;
    setOpenSections((prev) => (prev.includes(target) ? prev : [...prev, target]));
    // Aguarda render do accordion antes de scrollar
    const t = setTimeout(() => {
      const el = document.getElementById(`manual-section-${target}`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 200);
    return () => clearTimeout(t);
  }, [hash]);

  return (
    <ModulePage
      title="Manual de Uso"
      description="Tudo que você precisa saber pra usar a intranet no dia a dia"
      icon={BookOpen}
    >
      <div className="max-w-4xl space-y-2">
        <Accordion
          type="multiple"
          value={openSections}
          onValueChange={setOpenSections}
          className="space-y-3"
        >
          {SECTIONS.map((sec) => (
            <AccordionItem
              key={sec.id}
              value={sec.id}
              id={`manual-section-${sec.id}`}
              className="bg-card border border-border rounded-xl px-5 scroll-mt-24"
            >
              <AccordionTrigger className="text-left hover:no-underline">
                <span className="font-semibold text-base">{sec.title}</span>
              </AccordionTrigger>
              <AccordionContent className="space-y-4 pb-4">
                {sec.intro && (
                  <p className="text-sm text-muted-foreground">{sec.intro}</p>
                )}
                {sec.blocks.map((b, i) => (
                  <div key={i} className="border-l-2 border-primary/30 pl-4">
                    <h4 className="font-medium text-sm text-foreground mb-1.5">
                      {b.q}
                    </h4>
                    {Array.isArray(b.a) ? (
                      <ul className="space-y-1 text-sm text-muted-foreground list-disc pl-5">
                        {b.a.map((line, j) => <li key={j}>{line}</li>)}
                      </ul>
                    ) : (
                      <p className="text-sm text-muted-foreground">{b.a}</p>
                    )}
                  </div>
                ))}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </ModulePage>
  );

}

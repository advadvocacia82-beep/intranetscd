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
      "O módulo Financeiro centraliza tudo dentro da intranet. O ponto de partida é sempre a tela Visão por Cliente — você escolhe o cliente e vê (e edita) tudo dele em um lugar só.",
    blocks: [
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
    title: "6. Arquivos do Escritório",
    intro:
      "A pasta 'Escritório SCD' do Google Drive aparece dentro da intranet — sem precisar abrir outra aba.",
    blocks: [
      {
        q: "Como subir um documento?",
        a: [
          "Vá em Arquivos do Escritório.",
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
  return (
    <ModulePage
      title="Manual de Uso"
      description="Tudo que você precisa saber pra usar a intranet no dia a dia"
      icon={BookOpen}
    >
      <div className="max-w-4xl space-y-2">
        <Accordion type="multiple" defaultValue={["bem-vindo"]} className="space-y-3">
          {SECTIONS.map((sec) => (
            <AccordionItem
              key={sec.id}
              value={sec.id}
              className="bg-card border border-border rounded-xl px-5"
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

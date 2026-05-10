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
      "O módulo Financeiro substitui o sistema externo Finance Adv. Tudo agora fica dentro da intranet.",
    blocks: [
      {
        q: "Como cadastrar um lançamento manual?",
        a: [
          "Vá em Financeiro → Lançamentos.",
          "Clique em '+ Novo lançamento'.",
          "Escolha receita ou despesa, preencha valor, data, categoria e cliente (opcional).",
          "Marque 'Sigilo' se for um item privado (ex.: retirada de sócio).",
          "Salve. Pronto, aparece na lista.",
        ],
      },
      {
        q: "Como importar uma planilha do sistema antigo?",
        a: [
          "Vá em Financeiro → Importar.",
          "Carregue o PDF (extrato bancário ou planilha exportada).",
          "A IA processa e mostra um preview com cada lançamento.",
          "Revise: pode editar ou descartar linhas antes de salvar.",
          "Confirme. Lançamentos duplicados são detectados automaticamente.",
        ],
      },
      {
        q: "Como gerar uma cobrança no Asaas?",
        a: [
          "Vá em Financeiro → Contas a Receber ou Cobranças Asaas.",
          "Encontre o lançamento ou crie uma cobrança nova.",
          "Clique em 'Gerar cobrança Asaas'.",
          "O sistema cria a cobrança e envia o link de pagamento pro cliente.",
        ],
      },
      {
        q: "Como ver quanto cada cliente rendeu?",
        a: "Vá em Financeiro → Relatório por Cliente. Mostra Receita, Despesa e Saldo Líquido por cliente no período escolhido.",
      },
      {
        q: "Como ver projeção de saldo?",
        a: "Vá em Financeiro → Projeção. Mostra estimativa de saldo dos próximos 90 dias. Dias com saldo negativo aparecem em vermelho.",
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

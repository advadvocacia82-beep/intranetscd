/**
 * Manual do Financeiro — organizado por TAREFA (não por tela).
 * Cada tarefa traz passos numerados, em linguagem cotidiana, citando
 * exatamente a tela onde cada ação acontece.
 */
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  BookOpen,
  Search,
  ArrowDownCircle,
  ArrowUpCircle,
  Eye,
  Bell,
  BarChart3,
  MessageCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Categoria = "receber" | "pagar" | "consultar" | "cobrar" | "relatorios";

interface Tarefa {
  id: string;
  categoria: Categoria;
  titulo: string;
  resumo: string;
  passos: string[];
  tela?: { label: string; path: string };
}

const CATEGORIAS: { key: Categoria; label: string; icon: any; cor: string }[] = [
  { key: "receber", label: "Receber", icon: ArrowDownCircle, cor: "text-emerald-600 bg-emerald-500/10" },
  { key: "pagar", label: "Pagar", icon: ArrowUpCircle, cor: "text-red-600 bg-red-500/10" },
  { key: "consultar", label: "Consultar", icon: Eye, cor: "text-sky-600 bg-sky-500/10" },
  { key: "cobrar", label: "Cobrar", icon: Bell, cor: "text-amber-600 bg-amber-500/10" },
  { key: "relatorios", label: "Relatórios", icon: BarChart3, cor: "text-violet-600 bg-violet-500/10" },
];

const TAREFAS: Tarefa[] = [
  {
    id: "transacoes-ponto-de-partida",
    categoria: "consultar",
    titulo: "Aba Transações — ponto de partida do dia a dia",
    resumo:
      "É a primeira tela que abre no Financeiro. Reúne TUDO num lugar só (recebidos, pendentes, despesas e boletos), sem precisar pular entre clientes.",
    tela: { label: "Financeiro → Transações", path: "/financeiro/transacoes" },
    passos: [
      "Onde fica: menu lateral → Financeiro → Transações. É a primeira tela que abre.",
      "Pra que serve: ver TUDO num lugar só, sem precisar pular entre clientes.",
      "As 5 sub-abas: 'Recebidos no mês' (quem pagou) · 'Pendentes' (quem deve) · 'Despesas pagas' · 'Despesas pendentes' · 'Boletos do mês'.",
      "Como ver quem pagou esse mês: clique na aba 'Recebidos no mês'.",
      "Como imprimir UM boleto: aba 'Boletos do mês' → ícone da impressora 🖨️ na linha do cliente.",
      "Como baixar PDF de UM boleto: aba 'Boletos do mês' → ícone de download na linha.",
      "Como baixar PDF de TODOS os boletos do mês: botão azul 'PDF de TODOS os boletos do mês' no topo da tela.",
      "Como gerar relatório PDF só das receitas: botão vermelho 'Relatório PDF — só Receitas' no topo.",
      "Como ver despesas: abra a aba 'Despesas pagas' (o que já saiu) ou 'Despesas pendentes' (contas em aberto).",
      "Como filtrar por categoria: no topo da tela, use o dropdown 'Categoria' e escolha 'Honorários' (ou outra categoria). O filtro vale para TODAS as 5 sub-abas ao mesmo tempo.",
      "Como reenviar boleto por e-mail: aba 'Boletos do mês' → ícone de envelope ✉️ na linha. Abre um e-mail pronto com o link da fatura.",
      "Dica: o ponto de partida no dia a dia é esta aba Transações (resumo de tudo). A 'Visão por Cliente' continua disponível pra quando precisar olhar UM cliente específico.",
    ],
  },
  {
    id: "inadimplencia",
    categoria: "cobrar",
    titulo: "Aba Inadimplência — quem está devendo e como exportar",
    resumo:
      "Tela dedicada para ver todos os títulos vencidos, com filtro de período e exportação em PDF e Excel.",
    tela: { label: "Financeiro → Inadimplência", path: "/financeiro/inadimplencia" },
    passos: [
      "Onde fica: menu lateral → Financeiro → Inadimplência.",
      "Filtro de período: escolha 'Mês atual', '3 meses', '6 meses', 'Ano', 'Tudo' ou 'Personalizado' (com datas). O padrão é 6 meses.",
      "No topo, 4 indicadores mostram total inadimplente, clientes distintos, valor médio e dias médios de atraso.",
      "A tabela vem ordenada por dias em atraso (mais atrasado primeiro). Amarelo = menos de 30 dias, laranja = 30 a 60 dias, vermelho = acima de 60 dias.",
      "Botão 'Sincronizar Asaas' força uma atualização — usa quando algo já foi pago mas ainda aparece em aberto.",
      "Botão 'PDF' gera um relatório com título, data e total do período.",
      "Botão 'Excel' baixa .xlsx com valores em R$ e datas dd/mm/aaaa.",
      "Ícone verde de WhatsApp na linha abre a conversa com uma mensagem de cobrança pronta; ícone de e-mail abre um e-mail pré-preenchido.",
    ],
  },
  {
    id: "precatorios-rpv",
    categoria: "consultar",
    titulo: "Precatórios, RPVs e Alvarás a receber",
    resumo: "Tela dedicada listando lançamentos cuja origem é Precatório, RPV ou Alvará, com filtros e exportação.",
    tela: { label: "Financeiro → Precatórios & RPV", path: "/financeiro/precatorios-rpv" },
    passos: [
      "Menu lateral → Financeiro → Precatórios & RPV.",
      "Use o seletor para filtrar por Precatórios, RPVs, Alvarás ou ver Todos.",
      "Campo de busca filtra por nome do cliente ou descrição.",
      "Cards no topo mostram total, o que ainda está a receber e a quantidade de lançamentos.",
      "Botões PDF e Excel exportam a lista filtrada.",
    ],
  },
  {
    id: "relatorio-gerencial",
    categoria: "consultar",
    titulo: "Relatório Gerencial — 9 métricas de gestão",
    resumo: "Visão executiva com receita contratada/recebida, inadimplência, custo fixo, margem, ponto de equilíbrio, caixa/fôlego, ticket médio e ROI.",
    tela: { label: "Financeiro → Relatório Gerencial", path: "/financeiro/relatorio-gerencial" },
    passos: [
      "Menu lateral → Financeiro → Relatório Gerencial.",
      "Escolha o período (Mês, 3M, 6M, Ano ou Personalizado).",
      "As 9 métricas são calculadas automaticamente a partir dos lançamentos do período.",
      "Custo fixo mensal considera categorias como salário, aluguel, internet, condomínio, contador, energia, anuidade, IPTU.",
      "Ponto de equilíbrio = quanto precisa faturar por mês para cobrir o custo fixo, dada a margem de contribuição atual.",
      "Fôlego = quantos meses o caixa disponível cobre o custo fixo mensal.",
      "Botão PDF exporta o relatório completo do período selecionado.",
    ],
  },
  {
    id: "transacoes-recebidos",
    categoria: "consultar",
    titulo: "ABA TRANSAÇÕES — Como ver tudo o que recebi no mês",
    resumo: "A nova aba Transações reúne TUDO num só lugar: recebidos, pendentes, despesas e boletos.",
    tela: { label: "Financeiro → Transações", path: "/financeiro/transacoes" },
    passos: [
      "Clique em Financeiro → Transações no menu lateral (primeiro item).",
      "No topo, o filtro de Mês/Ano já vem com o mês atual.",
      "Clique na sub-aba 'Recebidos no mês' — você vê todos os pagamentos que entraram (de ADVBox, Asaas e manuais).",
      "Cada linha mostra a data, cliente, categoria, origem e valor.",
      "Para filtrar por cliente, digite o nome no campo 'Buscar cliente' no canto direito.",
    ],
  },

  {
    id: "transacoes-imprimir-boleto",
    categoria: "cobrar",
    titulo: "ABA TRANSAÇÕES — Como imprimir um boleto",
    resumo: "Em 'Boletos do mês', cada linha tem 4 ícones de ação.",
    tela: { label: "Financeiro → Transações → Boletos do mês", path: "/financeiro/transacoes?tab=boletos" },
    passos: [
      "Abra Financeiro → Transações e clique na sub-aba 'Boletos do mês'.",
      "Na coluna 'Ações' (última à direita), clique no ícone de impressora 🖨️ para abrir o PDF e imprimir.",
      "Use o ícone de download para baixar o PDF no computador.",
      "Use o ícone de cópia para copiar o link da fatura e colar no WhatsApp do cliente.",
      "Use o ícone de envelope ✉️ para abrir um e-mail pronto com o link do boleto.",
    ],
  },
  {
    id: "transacoes-pdf-boletos-mes",
    categoria: "relatorios",
    titulo: "ABA TRANSAÇÕES — Como baixar PDF de TODOS os boletos do mês de uma vez",
    resumo: "Gera um único PDF com a lista completa de boletos emitidos no mês.",
    tela: { label: "Financeiro → Transações", path: "/financeiro/transacoes" },
    passos: [
      "Abra Financeiro → Transações.",
      "No topo (botões azul/cinza), clique em 'PDF de TODOS os boletos do mês'.",
      "Uma nova aba abre com o relatório formatado e a impressão dispara automaticamente.",
      "Se quiser só salvar, escolha 'Salvar como PDF' na janela de impressão.",
    ],
  },
  {
    id: "transacoes-pdf-receitas",
    categoria: "relatorios",
    titulo: "ABA TRANSAÇÕES — Como gerar relatório só de Receitas",
    resumo: "PDF separado apenas com o dinheiro que entrou no mês.",
    tela: { label: "Financeiro → Transações", path: "/financeiro/transacoes" },
    passos: [
      "Abra Financeiro → Transações.",
      "Confirme o mês/ano no filtro do topo.",
      "Clique no botão 'Relatório PDF — só Receitas'.",
      "O PDF abre pronto pra imprimir ou salvar.",
    ],
  },
  {
    id: "transacoes-despesas",
    categoria: "consultar",
    titulo: "ABA TRANSAÇÕES — Como achar as despesas (pagas e pendentes)",
    resumo: "Duas sub-abas dedicadas: o que já saiu e o que ainda vai sair.",
    tela: { label: "Financeiro → Transações", path: "/financeiro/transacoes" },
    passos: [
      "Abra Financeiro → Transações.",
      "Clique em 'Despesas pagas' para ver o que já foi pago no mês.",
      "Clique em 'Despesas pendentes' para ver contas em aberto (ordenadas por vencimento).",
      "Para gerar PDF só com despesas, use o botão 'Relatório PDF — só Despesas' no topo.",
    ],
  },
  {
    id: "ver-cliente",
    categoria: "consultar",
    titulo: "Como ver tudo o que um cliente já pagou e o que ainda deve",
    resumo: "Abre o histórico financeiro completo de um cliente em uma única tela.",
    tela: { label: "Financeiro → Visão por Cliente", path: "/financeiro" },
    passos: [
      "Clique em Financeiro → Visão por Cliente no menu lateral.",
      "Digite o nome do cliente na busca à esquerda.",
      "Clique no nome que aparecer na lista.",
      "À direita você vê 4 cartões: Recebido (verde), Pendente (amarelo), Atrasado (vermelho) e Saldo.",
      "Embaixo, a tabela lista TUDO em ordem: pagamentos manuais, cobranças Asaas, PIX, parcelas e RPV/Precatório.",
      "Use as abas (Tudo / Cobranças Asaas / Manuais / RPV-Precatório) para filtrar.",
    ],
  },
  {
    id: "baixa-pagamento",
    categoria: "receber",
    titulo: "Como dar baixa em pagamento que veio fora do Asaas (dinheiro, transferência, PIX direto)",
    resumo: "Registra dinheiro que entrou por fora — em espécie, PIX direto na conta, transferência bancária.",
    tela: { label: "Financeiro → Visão por Cliente", path: "/financeiro" },
    passos: [
      "Abra Financeiro → Visão por Cliente.",
      "Selecione o cliente na lista da esquerda.",
      "Clique no botão azul '+ Novo lançamento' no canto direito.",
      "Escolha o tipo Receita.",
      "Preencha o valor, a data do pagamento e a forma (PIX, Dinheiro, Transferência).",
      "Confirme o status como 'Pago'.",
      "Clique em Salvar. O lançamento aparece imediatamente na tabela do cliente.",
    ],
  },
  {
    id: "recibo-pdf",
    categoria: "consultar",
    titulo: "Como gerar PDF de recibo de um pagamento",
    resumo: "Imprime/baixa o comprovante para enviar ao cliente.",
    tela: { label: "Financeiro → Visão por Cliente", path: "/financeiro" },
    passos: [
      "Abra Financeiro → Visão por Cliente e selecione o cliente.",
      "Encontre a linha do pagamento (status verde 'Pago').",
      "Clique em Editar para abrir o lançamento.",
      "Use o botão de Recibo/PDF para baixar o comprovante daquela linha específica.",
      "Se for uma cobrança Asaas (boleto ou carnê), o PDF vem direto do Asaas com código de barras.",
    ],
  },
  {
    id: "inadimplentes",
    categoria: "consultar",
    titulo: "Como achar todos os clientes que estão devendo este mês",
    resumo: "Lista de inadimplentes com valor em vermelho.",
    tela: { label: "Financeiro → Visão por Cliente", path: "/financeiro" },
    passos: [
      "Abra Financeiro → Visão por Cliente.",
      "Na lista da esquerda, clique no filtro 'Inadimplentes'.",
      "A lista mostra só quem tem vencimento atrasado, ordenado por maior dívida.",
      "Clique em qualquer cliente para ver as parcelas em atraso na tabela do meio.",
    ],
  },
  {
    id: "parcelamento-quitado",
    categoria: "consultar",
    titulo: "Como saber se um cliente quitou um parcelamento completo",
    resumo: "Verifica se todas as parcelas de um carnê foram pagas.",
    tela: { label: "Financeiro → Visão por Cliente", path: "/financeiro" },
    passos: [
      "Abra Financeiro → Visão por Cliente e selecione o cliente.",
      "Clique na aba 'Cobranças Asaas' dentro do painel do cliente.",
      "Cada parcela aparece como uma linha. Se todas estão com status verde 'Pago', está quitado.",
      "O cartão 'Pendente' no topo deve mostrar R$ 0,00 quando totalmente quitado.",
    ],
  },
  {
    id: "nova-cobranca",
    categoria: "cobrar",
    titulo: "Como criar uma cobrança nova no Asaas (boleto, PIX ou carnê)",
    resumo: "Gera link de boleto, QR Code PIX ou carnê parcelado.",
    tela: { label: "Financeiro → Visão por Cliente", path: "/financeiro" },
    passos: [
      "Abra Financeiro → Visão por Cliente.",
      "Selecione o cliente (se for novo, deixe o painel direito vazio e use o atalho).",
      "Clique em '+ Novo lançamento'.",
      "Escolha forma de pagamento: Boleto, PIX ou Carnê.",
      "Para carnê, informe a quantidade de parcelas (ex: 10x).",
      "Confirme. O sistema cria a cobrança direto no Asaas e devolve o link/PDF.",
    ],
  },
  {
    id: "reenviar-cobranca",
    categoria: "cobrar",
    titulo: "Como reenviar uma cobrança que o cliente não pagou",
    resumo: "Manda novamente boleto/PIX pelo WhatsApp ou e-mail.",
    tela: { label: "Financeiro → Visão por Cliente", path: "/financeiro" },
    passos: [
      "Abra Financeiro → Visão por Cliente e ache o cliente.",
      "Na tabela, localize a linha em vermelho (atrasada).",
      "Clique em Editar e use o botão 'Reenviar cobrança'.",
      "Escolha o canal: WhatsApp (mensagem com link) ou e-mail.",
    ],
  },
  {
    id: "lancar-despesa",
    categoria: "pagar",
    titulo: "Como lançar uma despesa (conta de luz, salário, fornecedor)",
    resumo: "Registra dinheiro que SAIU do escritório.",
    tela: { label: "Financeiro → Painel", path: "/financeiro/painel" },
    passos: [
      "Abra Financeiro → Painel.",
      "Clique em '+ Novo lançamento'.",
      "Escolha o tipo Despesa.",
      "Preencha o valor, a data, a categoria (ex: Energia, Salário, Fornecedor).",
      "Selecione o centro de custo (Operacional, Administrativo etc).",
      "Salve. A despesa aparece no fluxo de caixa imediatamente.",
    ],
  },
  {
    id: "resumo-mes",
    categoria: "relatorios",
    titulo: "Como ver o resumo financeiro do mês (quanto entrou x saiu)",
    resumo: "Cartões com receitas, despesas, saldo e inadimplência do mês atual.",
    tela: { label: "Financeiro → Visão por Cliente", path: "/financeiro" },
    passos: [
      "Abra Financeiro → Visão por Cliente.",
      "No topo da página, 4 cartões mostram o resumo do mês atual: Receitas, Despesas, Saldo e Inadimplência.",
      "Para detalhe diário, abra Financeiro → Painel.",
    ],
  },
  {
    id: "exportar-relatorio",
    categoria: "relatorios",
    titulo: "Como exportar relatório em PDF ou Excel para a contadora",
    resumo: "Baixa o relatório completo do período escolhido.",
    tela: { label: "Financeiro → Relatórios", path: "/financeiro/relatorios" },
    passos: [
      "Abra Financeiro → Relatórios.",
      "Escolha o período (Hoje, 7 dias, 30 dias, mês personalizado).",
      "Aplique os filtros: tipo (entrada/saída), status (pagos/pendentes), área (honorários, RPV, etc).",
      "Use os botões 'Exportar PDF' ou 'Exportar Excel' no topo.",
      "O arquivo baixa no computador. Envie pra contadora por e-mail.",
    ],
  },
  {
    id: "fin-faturamento-cliente",
    categoria: "relatorios",
    titulo: "Como gerar o relatório 'Faturamento por Cliente' pra Dra. Sueli",
    resumo: "Relatório executivo com valor contratado, recebido, a receber e projeção 6 meses. Exporta PDF formatado p/ apresentação e Excel com 3 abas.",
    tela: { label: "Financeiro → Faturamento por Cliente", path: "/financeiro/faturamento-cliente" },
    passos: [
      "Abra Financeiro → Faturamento por Cliente (também acessível pelo card destacado em Relatórios).",
      "Escolha o período no topo: Mês atual, 3 meses, 6 meses, 12 meses ou Personalizado.",
      "(Opcional) Filtre por nome do cliente no campo de busca.",
      "Confira no topo os 4 KPIs: Faturamento Contratado, Total Recebido, A Receber 6 meses, Em Atraso.",
      "Veja a tabela 'Faturamento por Cliente' — ordenada do maior contratado para o menor. O rodapé traz o TOTAL.",
      "Mais abaixo, 'Projeção 6 meses' mostra mês a mês quantas parcelas vão entrar e quanto cada mês contribui.",
      "Clique em 'Exportar PDF' (formatado com cabeçalho ScD Advocacia, KPIs, tabela por cliente e projeção) ou 'Exportar Excel' (3 abas: KPIs, Cliente a cliente, Projeção mensal).",
      "Dica: para análise individual, abra 'Visão por Cliente', selecione o cliente e use 'Exportar Análise' — gera o mesmo PDF, mas só daquele cliente nos últimos 12 meses.",
    ],
  },
  {
    id: "editar-lancamento",
    categoria: "consultar",
    titulo: "Como editar um lançamento errado",
    resumo: "Corrige valor, data, cliente ou categoria de um lançamento já registrado.",
    tela: { label: "Financeiro → Visão por Cliente", path: "/financeiro" },
    passos: [
      "Abra Financeiro → Visão por Cliente e selecione o cliente.",
      "Na tabela, encontre a linha errada.",
      "Clique em Editar (botão à direita da linha).",
      "Altere o que precisar: valor, data, status, categoria, descrição.",
      "Clique em 'Salvar e Sincronizar'. A correção atualiza no banco e no ADVBox automaticamente.",
    ],
  },
  {
    id: "rpv-precatorio",
    categoria: "receber",
    titulo: "Como cadastrar uma RPV ou Precatório",
    resumo: "Registra recebível judicial com data prevista e fila.",
    tela: { label: "Financeiro → Visão por Cliente", path: "/financeiro" },
    passos: [
      "Abra Financeiro → Visão por Cliente.",
      "Clique em '+ Novo lançamento' com o cliente selecionado.",
      "Escolha origem 'RPV' ou 'Precatório'.",
      "Preencha valor bruto, data prevista de pagamento e número do processo.",
      "Use a aba 'RPV/Precatório' dentro do painel do cliente para acompanhar.",
    ],
  },
];

const normalize = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function ManualFinanceiroPage() {
  const [busca, setBusca] = useState("");
  const [catAtiva, setCatAtiva] = useState<Categoria | "todas">("todas");

  const filtradas = useMemo(() => {
    const q = normalize(busca.trim());
    return TAREFAS.filter((t) => {
      if (catAtiva !== "todas" && t.categoria !== catAtiva) return false;
      if (!q) return true;
      return (
        normalize(t.titulo).includes(q) ||
        normalize(t.resumo).includes(q) ||
        t.passos.some((p) => normalize(p).includes(q))
      );
    });
  }, [busca, catAtiva]);

  return (
    <ModulePage
      icon={BookOpen}
      title="Manual do Financeiro"
      description="Como fazer cada tarefa, passo a passo. Encontre rápido o que você precisa fazer."
    >
      {/* Hero + busca */}
      <Card className="rounded-2xl mb-4">
        <CardContent className="p-5">
          <h2 className="text-xl font-bold mb-2">O que você quer fazer hoje?</h2>
          <p className="text-sm text-muted-foreground mb-3">
            Digite uma palavra-chave (ex: "recibo", "cobrança", "PIX", "atrasado") ou clique numa
            categoria.
          </p>
          <div className="relative max-w-2xl">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar tarefa..."
              className="pl-10 h-11"
            />
          </div>
        </CardContent>
      </Card>

      {/* Categorias */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-2 mb-4">
        <button
          onClick={() => setCatAtiva("todas")}
          className={cn(
            "rounded-xl border p-3 text-left hover:shadow-sm transition",
            catAtiva === "todas" ? "border-primary bg-primary/5" : "bg-card"
          )}
        >
          <p className="text-xs text-muted-foreground">Categoria</p>
          <p className="font-semibold text-sm">Todas ({TAREFAS.length})</p>
        </button>
        {CATEGORIAS.map((c) => {
          const Icon = c.icon;
          const count = TAREFAS.filter((t) => t.categoria === c.key).length;
          return (
            <button
              key={c.key}
              onClick={() => setCatAtiva(c.key)}
              className={cn(
                "rounded-xl border p-3 text-left hover:shadow-sm transition",
                catAtiva === c.key ? "border-primary bg-primary/5" : "bg-card"
              )}
            >
              <div className={cn("w-7 h-7 rounded-lg flex items-center justify-center mb-1.5", c.cor)}>
                <Icon className="w-4 h-4" />
              </div>
              <p className="font-semibold text-sm">{c.label}</p>
              <p className="text-[10px] text-muted-foreground">{count} tarefa(s)</p>
            </button>
          );
        })}
      </div>

      {/* Lista de tarefas */}
      <Card className="rounded-2xl mb-4">
        <CardContent className="p-4">
          {filtradas.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-8">
              Nenhuma tarefa encontrada. Tente outra palavra.
            </p>
          ) : (
            <Accordion type="single" collapsible className="w-full">
              {filtradas.map((t) => (
                <AccordionItem key={t.id} value={t.id}>
                  <AccordionTrigger className="text-left hover:no-underline">
                    <div className="flex-1 pr-3">
                      <p className="font-semibold text-sm">{t.titulo}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{t.resumo}</p>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-3 pl-1">
                      {t.tela && (
                        <Link
                          to={t.tela.path}
                          className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
                        >
                          <Badge variant="outline" className="text-[10px]">
                            Ir para: {t.tela.label}
                          </Badge>
                        </Link>
                      )}
                      <ol className="space-y-2">
                        {t.passos.map((p, i) => (
                          <li key={i} className="flex gap-3 text-sm">
                            <span className="shrink-0 w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold flex items-center justify-center">
                              {i + 1}
                            </span>
                            <span className="pt-0.5">{p}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          )}
        </CardContent>
      </Card>

      {/* Glossário */}
      <Card className="rounded-2xl mb-4 bg-muted/30">
        <CardContent className="p-5">
          <h3 className="font-semibold text-sm mb-3">Antes de começar — 4 palavras essenciais</h3>
          <dl className="grid md:grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="font-semibold">Receita</dt>
              <dd className="text-muted-foreground">Dinheiro que ENTRA (cliente pagou, honorários recebidos).</dd>
            </div>
            <div>
              <dt className="font-semibold">Despesa</dt>
              <dd className="text-muted-foreground">Dinheiro que SAI (luz, salário, fornecedor).</dd>
            </div>
            <div>
              <dt className="font-semibold">Cobrança Asaas</dt>
              <dd className="text-muted-foreground">Boleto, PIX ou carnê gerado pelo sistema do Asaas.</dd>
            </div>
            <div>
              <dt className="font-semibold">Inadimplente</dt>
              <dd className="text-muted-foreground">Cliente que tinha que pagar e a data já passou.</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      {/* Suporte */}
      <Card className="rounded-2xl border-primary/30">
        <CardContent className="p-4 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <MessageCircle className="w-8 h-8 text-primary" />
            <div>
              <p className="font-semibold text-sm">Não achou sua dúvida?</p>
              <p className="text-xs text-muted-foreground">
                Chame o Rafael Egg Nunes (IDEA) no WhatsApp.
              </p>
            </div>
          </div>
          <Button asChild size="sm">
            <a
              href="https://wa.me/5598970227644"
              target="_blank"
              rel="noopener noreferrer"
            >
              Abrir WhatsApp
            </a>
          </Button>
        </CardContent>
      </Card>
    </ModulePage>
  );
}

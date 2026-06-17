import {
  BookOpen,
  AlertTriangle,
  Lightbulb,
  LayoutDashboard,
  ListChecks,
  Filter,
  PlusCircle,
  CreditCard,
  AlertCircle,
  Scale,
  FileBarChart,
  Paperclip,
  HelpCircle,
  Sparkles,
  Compass,
  MessageCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

const palavras: Array<{ t: string; d: string; ex: string }> = [
  { t: "Lançamento", d: "Qualquer registro de dinheiro que entrou ou saiu.", ex: "Ex.: honorário recebido do cliente João." },
  { t: "Vencimento", d: "Data limite em que a conta TEM que ser paga.", ex: "Ex.: aluguel vence todo dia 05." },
  { t: "Pagamento", d: "Data em que a conta foi REALMENTE paga.", ex: "Ex.: aluguel pago no dia 07." },
  { t: "Competência", d: "Mês a que a despesa/receita pertence.", ex: "Ex.: luz de novembro paga em dezembro = competência 11/2025." },
];

const abas: Array<[string, string]> = [
  ["Painel Financeiro", "Visão geral com KPIs, gráficos e abas de clientes/lançamentos/despesas."],
  ["Lançamentos (simples)", "Lista limpa estilo ADVBox para o dia-a-dia — RECOMENDADO."],
  ["Lançamentos", "Versão completa com filtros avançados, edição e ações em lote."],
  ["Cobranças Asaas", "Boletos, PIX e cartão emitidos via Asaas com logs e reenvio."],
  ["Recebíveis & Inadimplência", "Quem está devendo, dias de atraso e régua de cobrança."],
  ["RPV", "Requisições de Pequeno Valor — fila e acompanhamento."],
  ["Precatório", "Precatórios — controle cronológico por orçamento."],
  ["Relatórios", "Relatórios por cliente, fluxo de caixa, projeção e exportações."],
  ["Configurações", "Centros de custo, contas, categorias e mapeamentos ADVBox."],
  ["Manual", "Esta página — guia de uso do módulo."],
];

const passos: Array<[string, string]> = [
  ["Tipo", "Receita ou Despesa."],
  ["Cliente", "Vincule ao cliente (opcional para despesa interna)."],
  ["Descrição", "Texto curto que aparece nos relatórios."],
  ["Valor", "Digite só números — a máscara R$ formata sozinha."],
  ["Vencimento", "Quando precisa ser pago (pode ser retroativo)."],
  ["Competência", "Mês a que pertence (default = vencimento)."],
  ["Pagamento", "Preencha SÓ quando já foi pago de fato."],
  ["Anexos", "Até 100MB por arquivo, pode anexar vários de uma vez."],
  ["Salvar", "Confirma e sincroniza com ADVBox automaticamente."],
];

const faq: Array<[string, string]> = [
  ["Digitei R$ 2.500 e vai salvar R$ 2.500 mesmo?", "Sim. A máscara foi corrigida — o valor exibido é exatamente o que será salvo. O bug antigo (que virava R$ 12.250) não existe mais."],
  ["Como ver só o que entrou este mês?", "No Painel Financeiro, o filtro já vem em 'Mês Atual'. Vá na aba Lançamentos e filtre Tipo = Receita."],
  ["O cliente pagou no Asaas, preciso lançar manual?", "Não. A sincronização com Asaas/ADVBox é automática. Lançamento manual é só complemento (despesa interna, ajuste, etc.)."],
  ["Como saber quem está devendo?", "Aba 'Recebíveis & Inadimplência' — mostra cada cliente, valor em aberto e dias de atraso coloridos."],
  ["Esqueci de lançar despesa de 3 meses atrás, dá pra colocar?", "Sim. Crie um Novo Lançamento e coloque a data de vencimento retroativa. A competência também pode ser ajustada."],
  ["Posso anexar 5 boletos de uma vez?", "Sim. O upload aceita múltiplos arquivos, até 100MB cada."],
  ["Como gerar relatório do mês passado?", "Aba Relatórios → escolha o tipo → ajuste o período → clique em Exportar (Excel ou PDF)."],
  ["O que faço se a IA não entender o PDF?", "Confira se o PDF não é escaneado em baixa qualidade. Se for, fotografe ou redigitalize com mais nitidez. Se persistir, avise o Rafael."],
  ["Como mudar a categoria de um lançamento?", "Abra o lançamento na lista, clique em Editar, troque a categoria e salve."],
  ["Onde vejo o saldo do ano todo?", "Painel Financeiro → filtro de período → escolha 'Personalizado' e selecione 01/01 até 31/12."],
];

const dicas: string[] = [
  "Use 'Lançamentos (simples)' no dia-a-dia — é a tela mais rápida.",
  "Toda alteração sincroniza com o ADVBox automaticamente.",
  "Cmd/Ctrl + K abre a busca global da intranet.",
  "Anexe comprovantes — a IA lê PDFs e ajuda no preenchimento.",
  "Filtro padrão é 'Mês Atual' — troque para ver outros períodos.",
];

const chips = [
  { href: "#s3", label: "Painel" },
  { href: "#s4", label: "Lançamentos simples" },
  { href: "#s6", label: "Novo Lançamento" },
  { href: "#s12", label: "FAQ" },
];

export default function ManualFinanceiroPage() {
  const atualizado = new Date().toLocaleDateString("pt-BR");

  return (
    <div className="max-w-4xl mx-auto p-6 md:p-10 space-y-8">
      {/* HERO */}
      <header className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-primary/10 text-primary">
            <BookOpen className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Manual do Financeiro</h1>
            <p className="text-muted-foreground">Atualizado em {atualizado}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {chips.map((c) => (
            <a
              key={c.href}
              href={c.href}
              className="inline-flex items-center rounded-full bg-primary/10 text-primary hover:bg-primary/20 px-3 py-1 text-xs font-medium transition-colors"
            >
              {c.label}
            </a>
          ))}
        </div>
      </header>

      <Accordion type="multiple" defaultValue={["s1"]} className="space-y-4">
        {/* S1 */}
        <AccordionItem value="s1" id="s1" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">
            <span className="flex items-center gap-2"><Compass className="w-5 h-5 text-primary" /> 1. Antes de começar — 4 palavras essenciais</span>
          </AccordionTrigger>
          <AccordionContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
              {palavras.map((p) => (
                <Card key={p.t} className="border-primary/20">
                  <CardHeader className="pb-2">
                    <Badge className="w-fit bg-blue-600 hover:bg-blue-700">{p.t}</Badge>
                    <CardTitle className="text-base pt-2">{p.d}</CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm text-muted-foreground">{p.ex}</CardContent>
                </Card>
              ))}
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* S2 */}
        <AccordionItem value="s2" id="s2" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">
            <span className="flex items-center gap-2"><LayoutDashboard className="w-5 h-5 text-primary" /> 2. Como navegar no Financeiro</span>
          </AccordionTrigger>
          <AccordionContent>
            <ul className="space-y-2 pt-2">
              {abas.map(([n, d]) => (
                <li key={n} className="flex gap-3 text-sm">
                  <span className="font-semibold min-w-[200px]">{n}</span>
                  <span className="text-muted-foreground">{d}</span>
                </li>
              ))}
            </ul>
          </AccordionContent>
        </AccordionItem>

        {/* S3 */}
        <AccordionItem value="s3" id="s3" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">
            <span className="flex items-center gap-2"><LayoutDashboard className="w-5 h-5 text-primary" /> 3. Painel Financeiro</span>
          </AccordionTrigger>
          <AccordionContent className="space-y-3 text-sm pt-2">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <Card className="border-green-500/30 bg-green-500/5"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Receitas</p><p className="text-green-600 font-semibold">Tudo que entrou</p></CardContent></Card>
              <Card className="border-red-500/30 bg-red-500/5"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Despesas</p><p className="text-red-600 font-semibold">Tudo que saiu</p></CardContent></Card>
              <Card className="border-blue-500/30 bg-blue-500/5"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Saldo</p><p className="text-blue-600 font-semibold">Receitas − Despesas</p></CardContent></Card>
            </div>
            <p><b>Filtros de período:</b> Mês Atual (padrão), 3 Meses, 6 Meses, Personalizado.</p>
            <p><b>Gráficos:</b> evolução mensal, comparativo por categoria e por cliente.</p>
          </AccordionContent>
        </AccordionItem>

        {/* S4 */}
        <AccordionItem value="s4" id="s4" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">
            <span className="flex items-center gap-2">
              <ListChecks className="w-5 h-5 text-primary" /> 4. Lançamentos (simples)
              <Badge className="bg-blue-600 hover:bg-blue-700 ml-1">Recomendado</Badge>
            </span>
          </AccordionTrigger>
          <AccordionContent className="space-y-2 text-sm pt-2">
            <p>Tela enxuta inspirada no ADVBox, ideal para o dia-a-dia.</p>
            <p><b>Filtros rápidos:</b> Mês Atual · 3 Meses · 6 Meses · Personalizado.</p>
            <p><b>Busca:</b> digite cliente, descrição ou valor.</p>
            <p><b>Colunas:</b> Cliente · Parcela X/Y · Vencimento · Status · Valor.</p>
            <p><b>Criar novo:</b> botão <i>Novo Lançamento</i> no topo.</p>
          </AccordionContent>
        </AccordionItem>

        {/* S5 */}
        <AccordionItem value="s5" id="s5" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">
            <span className="flex items-center gap-2"><Filter className="w-5 h-5 text-primary" /> 5. Lançamentos (completa)</span>
          </AccordionTrigger>
          <AccordionContent className="text-sm pt-2 space-y-2">
            <p>Use quando precisar de mais controle:</p>
            <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
              <li>Filtros avançados (categoria, centro de custo, conta, status).</li>
              <li>Edição em lote de vários lançamentos.</li>
              <li>Exportação completa (Excel/PDF) respeitando os filtros.</li>
            </ul>
          </AccordionContent>
        </AccordionItem>

        {/* S6 */}
        <AccordionItem value="s6" id="s6" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">
            <span className="flex items-center gap-2"><PlusCircle className="w-5 h-5 text-primary" /> 6. Novo Lançamento — passo a passo</span>
          </AccordionTrigger>
          <AccordionContent className="pt-2 space-y-3">
            <Alert>
              <Sparkles className="h-4 w-4" />
              <AlertTitle>Máscara R$ corrigida</AlertTitle>
              <AlertDescription>
                O campo <b>Valor</b> formata sozinho enquanto você digita. Exemplo: digite <b>2500</b> → aparece <b>R$ 2.500,00</b>.
                <br />O bug antigo (que transformava R$ 2.500 em R$ 12.250) <b>não existe mais</b>.
              </AlertDescription>
            </Alert>
            <ol className="list-decimal pl-5 space-y-2 text-sm">
              {passos.map(([c, d]) => (
                <li key={c}><b>{c}:</b> <span className="text-muted-foreground">{d}</span></li>
              ))}
            </ol>
            <p className="text-sm text-muted-foreground flex items-start gap-2">
              <HelpCircle className="w-4 h-4 mt-0.5 shrink-0" />
              Os ícones <b>?</b> ao lado dos campos críticos explicam o que cada um faz — passe o mouse para ver.
            </p>
          </AccordionContent>
        </AccordionItem>

        {/* S7 */}
        <AccordionItem value="s7" id="s7" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">
            <span className="flex items-center gap-2"><CreditCard className="w-5 h-5 text-primary" /> 7. Cobranças Asaas</span>
          </AccordionTrigger>
          <AccordionContent className="text-sm pt-2 space-y-2">
            <p><b>Gerar cobrança:</b> escolha boleto, PIX ou cartão — o link é enviado por e-mail e WhatsApp.</p>
            <p><b>Status:</b> Pendente (cinza), Pago (verde), Vencido (vermelho).</p>
            <p><b>Sincronização automática:</b> quando o cliente paga no Asaas, o lançamento é marcado como pago sozinho — não precisa lançar manual.</p>
          </AccordionContent>
        </AccordionItem>

        {/* S8 */}
        <AccordionItem value="s8" id="s8" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">
            <span className="flex items-center gap-2"><AlertCircle className="w-5 h-5 text-primary" /> 8. Recebíveis & Inadimplência</span>
          </AccordionTrigger>
          <AccordionContent className="text-sm pt-2 space-y-2">
            <p>Lista quem está devendo, com <b>dias de atraso coloridos</b> (verde &lt; 7, amarelo 7-30, vermelho &gt; 30).</p>
            <p><b>Cobrar:</b> botão envia mensagem pelo WhatsApp ou reenvia boleto.</p>
            <p><b>Marcar pago:</b> botão direto na linha, com confirmação.</p>
          </AccordionContent>
        </AccordionItem>

        {/* S9 */}
        <AccordionItem value="s9" id="s9" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">
            <span className="flex items-center gap-2"><Scale className="w-5 h-5 text-primary" /> 9. RPV e Precatório</span>
          </AccordionTrigger>
          <AccordionContent className="text-sm pt-2 space-y-2">
            <p><b>RPV (Requisição de Pequeno Valor):</b> pagamento mais rápido, valores menores. Cadastre número, cliente, valor e data de expedição.</p>
            <p><b>Precatório:</b> valores maiores, fila por orçamento anual. Cadastre número, ano-orçamento, cliente e valor.</p>
            <p>Ambos têm timeline cronológica e status colorido.</p>
          </AccordionContent>
        </AccordionItem>

        {/* S10 */}
        <AccordionItem value="s10" id="s10" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">
            <span className="flex items-center gap-2"><FileBarChart className="w-5 h-5 text-primary" /> 10. Relatórios</span>
          </AccordionTrigger>
          <AccordionContent className="text-sm pt-2 space-y-2">
            <p><b>Tipos:</b> por Cliente, Fluxo de Caixa, Projeção 90 dias, DRE.</p>
            <p><b>Filtros:</b> período, cliente, categoria, centro de custo.</p>
            <p><b>Exportação:</b> Excel ou PDF — respeita os filtros ativos na tela.</p>
          </AccordionContent>
        </AccordionItem>

        {/* S11 */}
        <AccordionItem value="s11" id="s11" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">
            <span className="flex items-center gap-2"><Paperclip className="w-5 h-5 text-primary" /> 11. Anexar arquivos</span>
          </AccordionTrigger>
          <AccordionContent className="text-sm pt-2 space-y-2">
            <p><b>Tamanho:</b> até 100 MB por arquivo.</p>
            <p><b>Multi-upload:</b> selecione vários de uma vez (Ctrl/Cmd + clique).</p>
            <p><b>IA lê PDFs:</b> a IA extrai dados do anexo (valor, vencimento, cliente) automaticamente.</p>
            <p>Anexos aparecem como <b>chip + accordion</b> — não poluem o chat.</p>
          </AccordionContent>
        </AccordionItem>

        {/* S12 */}
        <AccordionItem value="s12" id="s12" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">
            <span className="flex items-center gap-2"><HelpCircle className="w-5 h-5 text-primary" /> 12. Perguntas Frequentes (FAQ)</span>
          </AccordionTrigger>
          <AccordionContent className="pt-2 space-y-3">
            {faq.map(([q, a]) => (
              <div key={q} className="text-sm">
                <p className="font-semibold">{q}</p>
                <p className="text-muted-foreground">{a}</p>
              </div>
            ))}
          </AccordionContent>
        </AccordionItem>

        {/* S13 */}
        <AccordionItem value="s13" id="s13" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">
            <span className="flex items-center gap-2"><Lightbulb className="w-5 h-5 text-primary" /> 13. Dicas rápidas</span>
          </AccordionTrigger>
          <AccordionContent className="pt-2">
            <Alert>
              <Lightbulb className="h-4 w-4" />
              <AlertTitle>5 atalhos que poupam tempo</AlertTitle>
              <AlertDescription>
                <ul className="list-disc pl-5 mt-2 space-y-1 text-sm">
                  {dicas.map((d) => <li key={d}>{d}</li>)}
                </ul>
              </AlertDescription>
            </Alert>
          </AccordionContent>
        </AccordionItem>
      </Accordion>

      {/* RODAPÉ */}
      <Card className="border-primary/30 bg-primary/5">
        <CardHeader className="flex flex-row items-center gap-3">
          <div className="p-2 rounded-xl bg-primary/10 text-primary">
            <MessageCircle className="w-5 h-5" />
          </div>
          <div>
            <CardTitle className="text-lg">Precisa de ajuda?</CardTitle>
            <CardDescription>
              Chame o <b>Rafael Egg Nunes (IDEA)</b> pelo WhatsApp — ele responde rápido.
            </CardDescription>
          </div>
        </CardHeader>
      </Card>

      <Alert variant="default" className="border-yellow-500/40 bg-yellow-500/5">
        <AlertTriangle className="h-4 w-4 text-yellow-600" />
        <AlertTitle>Em caso de valor errado na pré-visualização</AlertTitle>
        <AlertDescription>
          Se notar qualquer divergência entre o valor digitado e o exibido, <b>NÃO salve</b> e avise o Rafael imediatamente.
        </AlertDescription>
      </Alert>
    </div>
  );
}

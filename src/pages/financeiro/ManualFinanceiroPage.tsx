import { Link } from "react-router-dom";
import { BookOpen, Download, AlertTriangle, Lightbulb } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const palavras = [
  { t: "Lançamento", d: "Qualquer registro de dinheiro que entrou ou saiu." },
  { t: "Vencimento", d: "Data limite em que a conta TEM que ser paga." },
  { t: "Pagamento", d: "Data em que a conta foi REALMENTE paga." },
  { t: "Competência", d: "Mês a que a despesa/receita pertence, mesmo se paga em outro mês." },
];

const menus = [
  ["Painel Financeiro", "Visão geral com KPIs, gráficos e abas de clientes/lançamentos/despesas."],
  ["Lançamentos (simples)", "Lista limpa estilo ADVBox — Cliente, Parcela, Vencimento, Status, Valor."],
  ["Cobranças Asaas", "Boletos, PIX e cartão emitidos via Asaas com logs e reenvio."],
  ["Recebíveis & Inadimplência", "Quem está devendo, quantos dias de atraso e régua de cobrança."],
  ["Relatórios", "Relatórios por cliente, fluxo de caixa, projeção e exportações."],
  ["Configurações", "Centros de custo, contas, categorias e mapeamentos ADVBox."],
];

const passosNovoLcto = [
  ["Tipo", "Receita ou Despesa."],
  ["Cliente", "Vincule ao cliente (opcional para despesa interna)."],
  ["Descrição", "Texto curto que aparecerá em relatórios."],
  ["Valor", "Digite só números — a máscara formata R$ automaticamente."],
  ["Vencimento", "Quando precisa ser pago."],
  ["Competência", "Mês a que pertence (default = vencimento)."],
  ["Pagamento", "Preencha SÓ quando já foi pago de fato."],
  ["Apenas registro interno", "Marque se não deve ir pro ADVBox/Asaas."],
  ["Anexar arquivo", "Comprovante, NF, recibo (opcional)."],
  ["Salvar", "Confirma e sincroniza com ADVBox automaticamente."],
];

const faq = [
  ["Como apago um lançamento?", "Abra o lançamento na lista, clique no menu (⋯) e escolha Excluir. A ação fica registrada em auditoria."],
  ["Como sei se o pagamento foi confirmado?", "O status passa de 'Em aberto' para 'Pago' (verde) e a data de pagamento é preenchida."],
  ["O sistema não mostra algo que existe — e agora?", "Confira o filtro de período (default = Mês Atual). Troque para 6 Meses ou Personalizado."],
  ["Qual a diferença entre Vencimento e Competência?", "Vencimento = quando precisa pagar. Competência = mês contábil. Ex.: aluguel de dezembro pago em janeiro: vencimento 05/01, competência 12/2025."],
  ["Como peço ajuda?", "Use o chat interno (menu Comunicação) ou abra uma Solicitação Administrativa."],
];

export default function ManualFinanceiroPage() {
  return (
    <div className="max-w-4xl mx-auto p-6 md:p-10 space-y-8">
      <header className="space-y-2">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-primary/10 text-primary">
            <BookOpen className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Manual do Financeiro</h1>
            <p className="text-muted-foreground">Guia prático em linguagem simples</p>
          </div>
        </div>
      </header>

      <Accordion type="multiple" defaultValue={["s1","s2","s3","s4","s5","s6","s7","s8","s9","s10"]} className="space-y-4">
        {/* 1 */}
        <AccordionItem value="s1" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">1. Antes de começar — 4 palavras essenciais</AccordionTrigger>
          <AccordionContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2">
              {palavras.map((p) => (
                <Card key={p.t} className="border-primary/20">
                  <CardHeader className="pb-2">
                    <Badge className="w-fit bg-blue-600 hover:bg-blue-700">{p.t}</Badge>
                  </CardHeader>
                  <CardContent className="text-sm text-muted-foreground">{p.d}</CardContent>
                </Card>
              ))}
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* 2 */}
        <AccordionItem value="s2" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">2. Onde fica o Financeiro</AccordionTrigger>
          <AccordionContent>
            <ul className="space-y-2 pt-2">
              {menus.map(([n, d]) => (
                <li key={n} className="flex gap-3 text-sm">
                  <span className="font-semibold min-w-[180px]">{n}</span>
                  <span className="text-muted-foreground">{d}</span>
                </li>
              ))}
            </ul>
          </AccordionContent>
        </AccordionItem>

        {/* 3 */}
        <AccordionItem value="s3" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">3. Painel Financeiro</AccordionTrigger>
          <AccordionContent className="space-y-3 text-sm pt-2">
            <p><b>6 KPIs do topo:</b> Receita do Mês, Despesas do Mês, Saldo do Mês, A Receber, A Pagar e Inadimplência.</p>
            <p><b>Filtros de período:</b> Mês Atual (default), 3 Meses, 6 Meses, Personalizado.</p>
            <p><b>Botões:</b> Nova Cobrança (boleto Asaas), Novo Lançamento (manual), Versão Anterior (layout legado).</p>
            <p><b>4 Abas:</b> Clientes (faturamento por cliente), Lançamentos (todos), Despesas (apenas saídas), Resumo Mensal (gráficos).</p>
          </AccordionContent>
        </AccordionItem>

        {/* 4 */}
        <AccordionItem value="s4" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">4. Lançamentos (estilo ADVBox)</AccordionTrigger>
          <AccordionContent className="text-sm pt-2 space-y-2">
            <p>Lista limpa com 5 colunas: <b>Cliente · Parcela X/Y · Vencimento · Status · Valor</b>.</p>
            <p>Barra superior: <b>Buscar · Filtrar · Ordenar · Exportar</b> (Excel/PDF respeitando os filtros).</p>
          </AccordionContent>
        </AccordionItem>

        {/* 5 */}
        <AccordionItem value="s5" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">5. Como adicionar nova despesa ou receita</AccordionTrigger>
          <AccordionContent className="pt-2 space-y-3">
            <ol className="list-decimal pl-5 space-y-2 text-sm">
              {passosNovoLcto.map(([c, d]) => (
                <li key={c}><b>{c}:</b> <span className="text-muted-foreground">{d}</span></li>
              ))}
            </ol>
            <Alert className="border-yellow-500/50 bg-yellow-500/10">
              <AlertTriangle className="h-4 w-4 text-yellow-600" />
              <AlertTitle>Atenção</AlertTitle>
              <AlertDescription>
                Se digitar <b>2500</b> e aparecer valor errado na pré-visualização, <b>NÃO salve</b> — avise o Rafael imediatamente.
              </AlertDescription>
            </Alert>
          </AccordionContent>
        </AccordionItem>

        {/* 6 */}
        <AccordionItem value="s6" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">6. Cobranças Asaas</AccordionTrigger>
          <AccordionContent className="text-sm pt-2 space-y-2">
            <p><b>Abas:</b> Cobranças (todas), Pagamentos (já confirmados), Logs (eventos do webhook).</p>
            <p><b>Filtros:</b> por status (Pendente, Confirmada, Vencida, Estornada).</p>
            <p><b>Reenviar:</b> manda boleto/PIX novamente por e-mail e WhatsApp.</p>
            <p><b>Nova cobrança:</b> botão no topo do Painel Financeiro.</p>
          </AccordionContent>
        </AccordionItem>

        {/* 7 */}
        <AccordionItem value="s7" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">7. Recebíveis & Inadimplência</AccordionTrigger>
          <AccordionContent className="text-sm pt-2 space-y-2">
            <p>Lista de quem deve, com <b>dias de atraso</b> coloridos (verde &lt; 7 dias, amarelo 7-30, vermelho &gt; 30).</p>
            <p><b>Régua de cobrança:</b> e-mail/WhatsApp automáticos em D+1, D+7, D+15 e D+30.</p>
          </AccordionContent>
        </AccordionItem>

        {/* 8 */}
        <AccordionItem value="s8" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">8. Relatórios</AccordionTrigger>
          <AccordionContent className="text-sm pt-2 space-y-2">
            <p><b>Por Cliente:</b> total faturado, pago e em aberto por cliente.</p>
            <p><b>Fluxo de Caixa:</b> entradas vs saídas por dia/mês.</p>
            <p><b>Projeção:</b> previsão dos próximos 90 dias com base nos vencimentos.</p>
            <p><b>Exportação:</b> Excel e PDF — respeita os filtros ativos.</p>
          </AccordionContent>
        </AccordionItem>

        {/* 9 */}
        <AccordionItem value="s9" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">9. FAQ — Perguntas frequentes</AccordionTrigger>
          <AccordionContent className="pt-2 space-y-3">
            {faq.map(([q, a]) => (
              <div key={q} className="text-sm">
                <p className="font-semibold">{q}</p>
                <p className="text-muted-foreground">{a}</p>
              </div>
            ))}
          </AccordionContent>
        </AccordionItem>

        {/* 10 */}
        <AccordionItem value="s10" className="border rounded-xl bg-card px-4">
          <AccordionTrigger className="text-lg font-semibold">10. Dicas e Atalhos</AccordionTrigger>
          <AccordionContent className="pt-2">
            <Alert className="border-blue-500/40 bg-blue-500/10">
              <Lightbulb className="h-4 w-4 text-blue-600" />
              <AlertTitle>Dicas rápidas</AlertTitle>
              <AlertDescription>
                <ul className="list-disc pl-5 mt-2 space-y-1 text-sm">
                  <li>Toda alteração sincroniza com o ADVBox automaticamente.</li>
                  <li>Use <b>Lançamentos (simples)</b> para uma visão idêntica ao ADVBox.</li>
                  <li><b>Cmd/Ctrl + K</b> abre a busca global da intranet.</li>
                </ul>
              </AlertDescription>
            </Alert>
          </AccordionContent>
        </AccordionItem>
      </Accordion>

      <div className="flex justify-end pt-4 print:hidden">
        <Button asChild variant="secondary">
          <Link to="/financeiro/manual/pdf" target="_blank">
            <Download className="w-4 h-4 mr-2" /> Baixar manual em PDF
          </Link>
        </Button>
      </div>
    </div>
  );
}

// Relatório Gerencial — visão executiva consolidada a partir de fin_view_unificada
// Todos os indicadores são recalculados no cliente a partir da mesma fonte usada
// pelo Painel Financeiro/Transações/Inadimplência, evitando divergências.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { BarChart3, Download, FileSpreadsheet, FileText, FileType2, Info, RefreshCcw, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import ModulePage from "@/components/layout/ModulePage";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { exportComposicaoCSV, exportComposicaoPDF, exportComposicaoXLSX, type ComposicaoRow } from "@/lib/composicao-export";
import { useAuth } from "@/hooks/useAuth";
import { useUnifiedTransacoes } from "@/hooks/useUnifiedTransacoes";
import { hojeFortaleza, totalInadimplencia } from "@/lib/inadimplencia";
import { dataRecebimento, isRepasseDespesa, isRepasseReceita, resumirPeriodo, unifiedToFinRow } from "@/lib/faturamentoPeriodos";

const BRL = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const PCT = (v: number) => `${(v * 100).toFixed(1).replace(".", ",")}%`;
const DT = (d?: string | null) => (d ? new Date(String(d).slice(0, 10) + "T00:00:00").toLocaleDateString("pt-BR") : "—");

type Periodo = "mes" | "3m" | "6m" | "ano" | "custom";

function range(k: Periodo, custom: { from: string; to: string }) {
  // "Hoje" de Fortaleza; datas em UTC puro (sem toISOString de data local).
  const hj = hojeFortaleza();
  const y = Number(hj.slice(0, 4));
  const m = Number(hj.slice(5, 7)) - 1;
  const iso = (yy: number, mm: number, dd: number) => new Date(Date.UTC(yy, mm, dd)).toISOString().slice(0, 10);
  const firstOfMonth = (yy: number, mm: number) => iso(yy, mm, 1);
  const lastOfMonth = (yy: number, mm: number) => iso(yy, mm + 1, 0);
  switch (k) {
    case "mes":
      return { from: firstOfMonth(y, m), to: lastOfMonth(y, m) };
    case "3m":
      return { from: firstOfMonth(y, m - 2), to: lastOfMonth(y, m) };
    case "6m":
      return { from: firstOfMonth(y, m - 5), to: lastOfMonth(y, m) };
    case "ano":
      return { from: `${y}-01-01`, to: `${y}-12-31` };
    case "custom":
      return { from: custom.from || firstOfMonth(y, m), to: custom.to || lastOfMonth(y, m) };
  }
}

function monthsBetween(from: string, to: string) {
  // Meses calendário entre duas datas YYYY-MM-DD, lidas como TEXTO (new Date('YYYY-MM-DD') é UTC e, em
  // Fortaleza, 01/11 virava 31/10: "Mês atual" contava 2 meses e o custo fixo mensal saía pela metade).
  const [ya, ma] = from.slice(0, 7).split("-").map(Number);
  const [yb, mb] = to.slice(0, 7).split("-").map(Number);
  return Math.max(1, (yb - ya) * 12 + (mb - ma) + 1);
}

// status "vivo" (não cancelado/estornado)
const STATUS_MORTOS = new Set(["cancelado", "cancelled", "canceled", "estornado", "refunded", "chargeback", "deleted", "excluido"]);
const STATUS_PAGOS = new Set(["pago", "recebido", "confirmado", "recebido_em_dinheiro", "repassado", "concluido"]);

// Palavras-chave para classificar despesa fixa/variável quando `subtipo_despesa` estiver vazio.
const FIXO_KW = /salar|alugue|internet|condomin|contador|energia|anuidade|iptu|assinatura|folha/i;
const VAR_KW = /imposto|tributo|fgts|inss|simples nacional|pgdas|custas|per(?:i|í)cia|diarist|di(?:a|á)ria|processual/i;

type Row = {
  id: string;
  tipo: string;
  valor: number | string;
  status: string | null;
  categoria: string | null;
  descricao: string | null;
  cliente_nome: string | null;
  data_vencimento: string | null;
  data_pagamento: string | null;
  origem: string | null;
  asaas_charge_id: string | null;
  advbox_transaction_id: string | null;
  subtipo_despesa: string | null;
};

function isFixa(r: Row) {
  if (r.subtipo_despesa) return ["fixa", "salario", "associado"].includes(r.subtipo_despesa);
  return FIXO_KW.test(`${r.categoria ?? ""} ${r.descricao ?? ""}`);
}
function isVariavel(r: Row) {
  if (r.subtipo_despesa) return ["variavel", "imposto", "processual"].includes(r.subtipo_despesa);
  return VAR_KW.test(`${r.categoria ?? ""} ${r.descricao ?? ""}`);
}

function normDesc(s: string | null) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}
// Prioridade: Asaas (0) > ADVBOX (1) > Manual (2)
function rankOrigem(r: Row) {
  if (r.asaas_charge_id) return 0;
  if (r.advbox_transaction_id) return 1;
  return 2;
}
// Deduplicação em 2 camadas:
// 1) Chave forte: asaas_charge_id ou advbox_transaction_id (dedupe da mesma fonte).
// 2) Chave composta lógica (cliente + valor + vencimento + descrição normalizada + tipo)
//    para colapsar o mesmo lançamento vindo de fontes diferentes (ex.: Asaas + manual).
//    Ganha o registro de maior prioridade; em empate, o que tiver data_pagamento.
function dedupe(rows: Row[]): Row[] {
  const byExt = new Map<string, Row>();
  const noExt: Row[] = [];
  for (const r of rows) {
    const k = r.asaas_charge_id
      ? `asaas:${r.asaas_charge_id}`
      : r.advbox_transaction_id
        ? `advbox:${r.advbox_transaction_id}`
        : null;
    if (k) {
      const prev = byExt.get(k);
      if (!prev || (!prev.data_pagamento && r.data_pagamento)) byExt.set(k, r);
    } else {
      noExt.push(r);
    }
  }
  const compKey = (r: Row) =>
    `${r.tipo}|${(r.cliente_nome || "").toLowerCase().trim()}|${r.data_vencimento || ""}|${Number(r.valor || 0).toFixed(2)}|${normDesc(r.descricao)}`;
  const comp = new Map<string, Row>();
  for (const r of [...byExt.values(), ...noExt]) {
    const key = compKey(r);
    const prev = comp.get(key);
    if (!prev) {
      comp.set(key, r);
      continue;
    }
    const pr = rankOrigem(prev);
    const cr = rankOrigem(r);
    if (cr < pr) comp.set(key, r);
    else if (cr === pr && !prev.data_pagamento && r.data_pagamento) comp.set(key, r);
  }
  return Array.from(comp.values());
}

type ComposicaoOpen = { title: string; formula: string; rows: Row[] } | null;

export default function RelatorioGerencial() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [composicao, setComposicao] = useState<ComposicaoOpen>(null);
  const [syncing, setSyncing] = useState(false);
  const r = range(periodo, custom);

  // Fonte ÚNICA (mesmo pipeline do Painel, Transações e Inadimplência): deduplicado, sem cobranças
  // excluídas/substituídas. As linhas do período são recortadas aqui; a inadimplência usa o acumulado.
  const { unified, isLoading, refetch } = useUnifiedTransacoes(r.from, r.to, { groups: false });
  const dataUpdatedAt = useMemo(() => Date.now(), [unified]);
  const todas = useMemo(() => unified.map(unifiedToFinRow) as unknown as Row[], [unified]);

  const rows = useMemo(() => {
    const dentro = (d: string | null | undefined) => !!d && d.slice(0, 10) >= r.from && d.slice(0, 10) <= r.to;
    return todas.filter(
      (x) =>
        !STATUS_MORTOS.has(String(x.status || "").toLowerCase()) &&
        (dentro(x.data_vencimento) || dentro(dataRecebimento(x))),
    );
  }, [todas, r.from, r.to]);

  const k = useMemo(() => {
    const hoje = hojeFortaleza();
    const dentro = (d: string | null | undefined) => !!d && d.slice(0, 10) >= r.from && d.slice(0, 10) <= r.to;
    // Reembolso de cliente e despesa adiantada ao cliente (repasse) não são receita/custo do escritório.
    const receitas = rows.filter((x) => x.tipo === "receita" && !isRepasseReceita(x as any));
    const despesas = rows.filter((x) => x.tipo === "despesa" && !isRepasseDespesa(x as any));

    const isPago = (x: Row) => STATUS_PAGOS.has(String(x.status || "").toLowerCase());

    const receitaContratadaRows = receitas;
    const receitaContratada = receitaContratadaRows.reduce((s, x) => s + Number(x.valor || 0), 0);

    // Recebido / despesa paga: MESMA função do Faturamento por Cliente (data do pagamento, sem repasse).
    const resumo = resumirPeriodo(todas as any, r.from, r.to);
    const receitaRecebidaRows = receitas.filter((x) => isPago(x) && dentro(dataRecebimento(x)));
    const receitaRecebida = resumo.receita;

    // Inadimplência do período: receitas que venceram (antes de hoje) dentro do período e seguem em aberto.
    const vencidasRows = receitas.filter((x) => x.data_vencimento && x.data_vencimento.slice(0, 10) < hoje);
    const vencidoTotal = vencidasRows.reduce((s, x) => s + Number(x.valor || 0), 0);
    const inadimplentesRows = vencidasRows.filter((x) => !isPago(x));
    const vencidoNaoPago = inadimplentesRows.reduce((s, x) => s + Number(x.valor || 0), 0);
    const inadimplenciaPct = vencidoTotal > 0 ? vencidoNaoPago / vencidoTotal : 0;
    // Acumulado de todos os períodos: é o mesmo número do Painel e do menu Inadimplência.
    const inadimplenciaAcumulada = totalInadimplencia(unified, hoje).valor;

    const despesaPagaRows = despesas.filter((x) => (isPago(x) || x.data_pagamento) && dentro(dataRecebimento(x)));
    const despesaPaga = resumo.despesaEscritorio;
    const custoFixoRows = despesas.filter(isFixa);
    const custoFixoTotal = custoFixoRows.reduce((s, x) => s + Number(x.valor || 0), 0);
    const custoVariavelRows = despesas.filter((x) => !isFixa(x) && (isVariavel(x) || true));
    const custoVariavel = custoVariavelRows.reduce((s, x) => s + Number(x.valor || 0), 0);

    const meses = monthsBetween(r.from, r.to);
    const custoFixoMensal = custoFixoTotal / meses;

    const margemContribuicaoValor = receitaRecebida - custoVariavel;
    const margemContribuicaoPct = receitaRecebida > 0 ? margemContribuicaoValor / receitaRecebida : 0;

    const pontoEquilibrio = margemContribuicaoPct > 0 ? custoFixoMensal / margemContribuicaoPct : 0;

    const caixaDisponivel = receitaRecebida - despesaPaga;
    const folegoMeses = custoFixoMensal > 0 ? caixaDisponivel / custoFixoMensal : null;

    const clientesPagantesSet = new Set(receitaRecebidaRows.map((x) => (x.cliente_nome || "").trim().toLowerCase()).filter(Boolean));
    const ticketMedio = clientesPagantesSet.size > 0 ? receitaRecebida / clientesPagantesSet.size : 0;

    // Consistências
    const alertas: string[] = [];
    if (receitaRecebida < 0) alertas.push("Receita recebida negativa.");
    if (inadimplenciaPct < 0) alertas.push("Inadimplência negativa.");
    if (receitaRecebida > receitaContratada * 1.5)
      alertas.push("Receita recebida muito acima da contratada — verifique duplicidade Asaas/ADVBox.");

    return {
      receitaContratada,
      receitaContratadaRows,
      receitaRecebida,
      receitaRecebidaRows,
      vencidoTotal,
      vencidoNaoPago,
      inadimplenciaPct,
      inadimplentesRows,
      inadimplenciaAcumulada,
      despesaPaga,
      despesaPagaRows,
      custoFixoTotal,
      custoFixoMensal,
      custoFixoRows,
      custoVariavel,
      custoVariavelRows,
      margemContribuicaoValor,
      margemContribuicaoPct,
      pontoEquilibrio,
      caixaDisponivel,
      folegoMeses,
      ticketMedio,
      clientesPagantes: clientesPagantesSet.size,
      meses,
      alertas,
    };
  }, [rows, todas, unified, r.from, r.to]);

  async function atualizarRelatorio() {
    try {
      setSyncing(true);
      // Reconcilia status Asaas → fin_lancamentos, depois refetch da view unificada.
      await Promise.allSettled([
        supabase.functions.invoke("fin-reconciliar-status", { body: {} }),
        supabase.functions.invoke("asaas-sync-all-charges", { body: { mode: "incremental" } }),
      ]);
      await qc.invalidateQueries({ queryKey: ["transacoes_v_unif"] });
      await qc.invalidateQueries({ queryKey: ["transacoes_v_asaas"] });
      await refetch();
      toast.success("Relatório atualizado");
    } catch (err: any) {
      toast.error("Falha ao atualizar", { description: err?.message });
    } finally {
      setSyncing(false);
    }
  }

  function exportarPDF() {
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text("Relatório Gerencial", 14, 15);
    doc.setFontSize(10);
    doc.text(`Período: ${DT(r.from)} a ${DT(r.to)}  (${k.meses} mês(es))`, 14, 22);
    doc.text(`Atualizado em: ${new Date(dataUpdatedAt || Date.now()).toLocaleString("pt-BR")}`, 14, 28);
    autoTable(doc, {
      startY: 34,
      head: [["Métrica", "Valor", "Fórmula / origem"]],
      body: [
        ["Receita contratada", BRL(k.receitaContratada), "Σ receitas do período (fin_view_unificada, dedupe Asaas/ADVBox)"],
        ["Receita recebida", BRL(k.receitaRecebida), "Σ receitas pagas com data_pagamento no período"],
        ["Inadimplência", PCT(k.inadimplenciaPct), `vencido não pago (${BRL(k.vencidoNaoPago)}) / vencido total (${BRL(k.vencidoTotal)})`],
        ["Custo fixo mensal", BRL(k.custoFixoMensal), `custo fixo total (${BRL(k.custoFixoTotal)}) / ${k.meses} meses`],
        ["Margem de contribuição", `${BRL(k.margemContribuicaoValor)} (${PCT(k.margemContribuicaoPct)})`, "receita recebida − custos/despesas variáveis"],
        ["Ponto de equilíbrio", BRL(k.pontoEquilibrio), "custo fixo mensal / margem de contribuição %"],
        ["Caixa disponível", BRL(k.caixaDisponivel), "receita recebida − despesa paga"],
        ["Fôlego", k.folegoMeses == null ? "Não calculável" : `${k.folegoMeses.toFixed(1)} meses`, "caixa / custo fixo mensal"],
        ["Ticket médio", `${BRL(k.ticketMedio)} (${k.clientesPagantes} clientes)`, "receita recebida / clientes pagantes distintos"],
      ],
      styles: { fontSize: 9 },
    });
    if (k.alertas.length) {
      const y = (doc as any).lastAutoTable.finalY + 6;
      doc.setTextColor(180, 60, 60);
      doc.text("Alertas de consistência:", 14, y);
      doc.setTextColor(0);
      k.alertas.forEach((a, i) => doc.text(`• ${a}`, 16, y + 6 + i * 5));
    }
    doc.save(`relatorio-gerencial-${r.from}_a_${r.to}.pdf`);
  }

  const cards = [
    {
      label: "Receita contratada",
      value: BRL(k.receitaContratada),
      hint: `${k.receitaContratadaRows.length} lançamentos`,
      formula: "Σ receitas (todos os status ativos) com vencimento no período",
      rows: k.receitaContratadaRows,
      tip: "Todas as receitas ativas — inclui pendentes e recebidas do período.",
    },
    {
      label: "Receita recebida",
      value: BRL(k.receitaRecebida),
      hint: `${k.receitaRecebidaRows.length} pagamentos`,
      formula: "Σ receitas com data_pagamento dentro do período",
      rows: k.receitaRecebidaRows,
      tip: "Considera apenas valores efetivamente pagos/recebidos.",
    },
    {
      label: "Inadimplência",
      value: PCT(k.inadimplenciaPct),
      hint: `${BRL(k.vencidoNaoPago)} no período • acumulado total ${BRL(k.inadimplenciaAcumulada)} (igual ao Painel)`,
      formula: "vencido não pago do período ÷ vencido total do período (venceu antes de hoje)",
      rows: k.inadimplentesRows,
      tip: "Percentual do que venceu neste período e ainda não foi pago. O valor acumulado de todos os períodos é o mesmo do Painel e do menu Inadimplência.",
    },
    {
      label: "Custo fixo mensal",
      value: BRL(k.custoFixoMensal),
      hint: `total ${BRL(k.custoFixoTotal)} / ${k.meses}m`,
      formula: "Σ despesas fixas ÷ meses do período",
      rows: k.custoFixoRows,
      tip: "Despesas classificadas como fixas (salários, aluguel, etc.).",
    },
    {
      label: "Margem contribuição",
      value: PCT(k.margemContribuicaoPct),
      hint: BRL(k.margemContribuicaoValor),
      formula: "(receita recebida − despesas variáveis) ÷ receita recebida",
      rows: k.custoVariavelRows,
      tip: "Não desconta custos fixos — mede quanto sobra para pagar o fixo.",
    },
    {
      label: "Ponto de equilíbrio",
      value: k.margemContribuicaoPct > 0 ? BRL(k.pontoEquilibrio) : "Sem dados suficientes",
      hint: "receita/mês para cobrir o fixo",
      formula: "custo fixo mensal ÷ margem %",
      rows: [],
      tip: "Receita mínima mensal necessária para cobrir os custos fixos.",
    },
    {
      label: "Caixa disponível",
      value: BRL(k.caixaDisponivel),
      hint: `pagou ${BRL(k.despesaPaga)}`,
      formula: "receita recebida − despesa paga",
      rows: k.despesaPagaRows,
      tip: "Saldo do período (entradas efetivas − saídas efetivas).",
    },
    {
      label: "Fôlego",
      value: k.folegoMeses == null ? "Não calculável" : `${k.folegoMeses.toFixed(1)} meses`,
      hint: "caixa / custo fixo mensal",
      formula: "caixa disponível ÷ custo fixo mensal",
      rows: [],
      tip: "Quantos meses o caixa sustenta o custo fixo atual.",
    },
    {
      label: "Ticket médio",
      value: BRL(k.ticketMedio),
      hint: `${k.clientesPagantes} clientes pagantes`,
      formula: "receita recebida ÷ clientes pagantes distintos",
      rows: k.receitaRecebidaRows,
      tip: "Cada cliente conta uma vez, mesmo com vários pagamentos.",
    },
  ];

  return (
    <ModulePage title="Relatório Gerencial" description="Consolidação executiva dos módulos financeiros" icon={BarChart3}>
      <TooltipProvider>
        <div className="space-y-4">
          {/* Filtros + ações */}
          <Card>
            <CardContent className="pt-4 pb-4 flex flex-wrap gap-2 items-center">
              {(["mes", "3m", "6m", "ano", "custom"] as Periodo[]).map((p) => (
                <Button key={p} size="sm" variant={periodo === p ? "default" : "outline"} onClick={() => setPeriodo(p)}>
                  {p === "mes" ? "Mês atual" : p === "3m" ? "3 meses" : p === "6m" ? "6 meses" : p === "ano" ? "Ano" : "Personalizado"}
                </Button>
              ))}
              {periodo === "custom" && (
                <>
                  <Input type="date" className="w-40 h-9" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
                  <Input type="date" className="w-40 h-9" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
                </>
              )}
              <div className="flex-1" />
              <span className="text-xs text-muted-foreground">
                Atualizado {new Date(dataUpdatedAt || Date.now()).toLocaleTimeString("pt-BR")}
              </span>
              <Button variant="outline" size="sm" onClick={atualizarRelatorio} disabled={syncing}>
                <RefreshCcw className={`h-4 w-4 mr-1 ${syncing ? "animate-spin" : ""}`} />
                Atualizar relatório
              </Button>
              <Button variant="outline" size="sm" onClick={exportarPDF}>
                <FileText className="h-4 w-4 mr-1" /> PDF
              </Button>
            </CardContent>
          </Card>

          {k.alertas.length > 0 && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Inconsistências encontradas</AlertTitle>
              <AlertDescription>
                <ul className="list-disc pl-5 mt-1 text-sm">
                  {k.alertas.map((a, i) => <li key={i}>{a}</li>)}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {/* KPIs compactos */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {isLoading
              ? Array.from({ length: 9 }).map((_, i) => <Skeleton key={i} className="h-[110px] rounded-xl" />)
              : cards.map((c) => (
                  <Card key={c.label} className="hover:shadow-md transition-shadow">
                    <CardHeader className="pb-1 pt-3 flex-row items-center justify-between space-y-0">
                      <div className="flex items-center gap-1">
                        <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                          {c.label}
                        </CardTitle>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Info className="h-3 w-3 text-muted-foreground/60" />
                          </TooltipTrigger>
                          <TooltipContent className="max-w-xs text-xs">{c.tip}</TooltipContent>
                        </Tooltip>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-1 pb-3">
                      <div className="text-2xl font-bold font-display leading-tight">{c.value}</div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">{c.hint}</div>
                      <button
                        className="mt-2 text-[11px] text-primary hover:underline"
                        onClick={() => setComposicao({ title: c.label, formula: c.formula, rows: c.rows })}
                      >
                        Ver composição →
                      </button>
                    </CardContent>
                  </Card>
                ))}
          </div>

          {/* ROI — desativado até vínculo mensurável */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <Info className="h-4 w-4" /> Retorno sobre investimento (ROI)
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Sem investimentos com vínculo mensurável cadastrados no período. Categorize campanhas em
              <strong> Custas & Despesas </strong> como <em>investimento</em> para habilitar o cálculo automático.
            </CardContent>
          </Card>
        </div>
      </TooltipProvider>

      {/* Drill-down "Ver composição" */}
      <Dialog open={!!composicao} onOpenChange={(o) => !o && setComposicao(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <div className="flex items-start justify-between gap-2 pr-6">
              <div className="min-w-0">
                <DialogTitle>{composicao?.title}</DialogTitle>
                <DialogDescription className="text-xs">
                  Fórmula: <span className="font-mono">{composicao?.formula}</span> • Período {DT(r.from)} a {DT(r.to)} •
                  {" "}{composicao?.rows.length ?? 0} registros
                </DialogDescription>
              </div>
              {composicao && composicao.rows.length > 0 && (() => {
                const meta = {
                  indicador: composicao.title,
                  periodoLabel: `${DT(r.from)} a ${DT(r.to)}`,
                  totalRegistros: composicao.rows.length,
                  valorTotal: composicao.rows.reduce((s, x) => s + Number(x.valor || 0), 0),
                  usuario: user?.email ?? null,
                };
                const data: ComposicaoRow[] = composicao.rows.map((x: any) => ({
                  cliente_nome: x.cliente_nome,
                  cliente_documento: x.cliente_documento ?? null,
                  descricao: x.descricao,
                  origem: x.origem || "manual",
                  competencia: x.competencia ?? null,
                  data_vencimento: x.data_vencimento,
                  data_pagamento: x.data_pagamento,
                  valor: Number(x.valor || 0),
                  status: x.status,
                  responsavel: x.responsavel ?? null,
                }));
                return (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm" className="gap-2 shrink-0">
                        <Download className="h-4 w-4" /> Exportar
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-44">
                      <DropdownMenuItem onClick={() => exportComposicaoPDF(data, meta)}>
                        <FileText className="h-4 w-4 mr-2" /> PDF
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => exportComposicaoXLSX(data, meta)}>
                        <FileType2 className="h-4 w-4 mr-2" /> Excel (.xlsx)
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => exportComposicaoCSV(data, meta)}>
                        <FileSpreadsheet className="h-4 w-4 mr-2" /> CSV
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                );
              })()}
            </div>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cliente / descrição</TableHead>
                  <TableHead>Origem</TableHead>
                  <TableHead>Venc.</TableHead>
                  <TableHead>Pag.</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(composicao?.rows ?? []).slice(0, 500).map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="text-xs">
                      <div className="font-medium">{row.cliente_nome || "—"}</div>
                      <div className="text-muted-foreground truncate max-w-[300px]">{row.descricao || ""}</div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[10px]">{row.origem || "manual"}</Badge>
                    </TableCell>
                    <TableCell className="text-xs">{DT(row.data_vencimento)}</TableCell>
                    <TableCell className="text-xs">{DT(row.data_pagamento)}</TableCell>
                    <TableCell className="text-right text-xs font-mono">{BRL(Number(row.valor || 0))}</TableCell>
                  </TableRow>
                ))}
                {(!composicao?.rows || composicao.rows.length === 0) && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-xs text-muted-foreground py-6">
                      Sem lançamentos que compõem este indicador.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}

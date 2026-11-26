/**
 * Faturamento por Cliente — helpers.
 *
 * Para a Dra. Sueli:
 *   - Receita        = o que entrou (pago)
 *   - Faturamento    = receita - despesa
 *   - Valor Contratado = soma de TODAS as parcelas do cliente (pagas + pendentes + atrasadas)
 *
 * Reaproveita fin_view_unificada (já consolida lançamentos manuais + Asaas + ADVBox).
 */
import { supabase } from "@/integrations/supabase/client";
import {
  addMonths, eachMonthOfInterval, endOfMonth, format, parseISO, startOfMonth,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { dataRecebimento, isRepasseDespesa, isRepasseReceita } from "@/lib/faturamentoPeriodos";
import { hojeFortaleza } from "@/lib/inadimplencia";

export type FinRow = {
  id: string | null;
  tipo: string | null; // receita | despesa
  valor: number | null;
  data_vencimento: string | null;
  data_pagamento: string | null;
  status: string | null;
  categoria: string | null;
  cliente_nome: string | null;
  descricao: string | null;
  origem: string | null;
  fonte: string | null;
  centro_custo_id: string | null;
  // Campos extras da view (usados para tirar duplicidade e separar repasse de cliente)
  asaas_charge_id?: string | null;
  advbox_transaction_id?: string | null;
  reembolsavel?: boolean | null;
  reembolsado_em?: string | null;
  subtipo_despesa?: string | null;
  subtipo_receita?: string | null;
};

export type Periodo = "mes" | "3m" | "6m" | "12m" | "custom";

export const PERIODO_LABEL: Record<Periodo, string> = {
  mes: "Mês atual",
  "3m": "3 meses",
  "6m": "6 meses",
  "12m": "12 meses",
  custom: "Personalizado",
};

export function rangeFor(p: Periodo, custom?: { from?: Date; to?: Date }): { start: Date; end: Date } {
  const today = parseISO(hojeFortaleza()); // "hoje" de Fortaleza
  switch (p) {
    case "mes": return { start: startOfMonth(today), end: endOfMonth(today) };
    case "3m": return { start: startOfMonth(addMonths(today, -2)), end: endOfMonth(today) };
    case "6m": return { start: startOfMonth(addMonths(today, -5)), end: endOfMonth(today) };
    case "12m": return { start: startOfMonth(addMonths(today, -11)), end: endOfMonth(today) };
    case "custom": return { start: custom?.from || startOfMonth(today), end: custom?.to || endOfMonth(today) };
  }
}

export const fmtBRL = (v: number) =>
  `R$ ${(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const normalize = (s: string | null | undefined) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Busca paginada da view unificada + mapa id→nome do centro de custo. */
export async function fetchUnifiedAll(): Promise<{ rows: FinRow[]; centrosMap: Record<string, string> }> {
  const cols =
    "id,tipo,valor,data_vencimento,data_pagamento,status,categoria,cliente_nome,descricao,origem,fonte,centro_custo_id,asaas_charge_id,advbox_transaction_id,reembolsavel,reembolsado_em,subtipo_despesa,subtipo_receita";
  const all: FinRow[] = [];
  const pageSize = 1000;
  for (let from = 0; from < 100000; from += pageSize) {
    const { data, error } = await (supabase as any)
      .from("fin_view_unificada")
      .select(cols)
      .order("data_vencimento", { ascending: false, nullsFirst: false })
      // Desempate por id: sem ele, muitas linhas no mesmo vencimento podem repetir ou pular entre páginas.
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const arr = (data || []) as FinRow[];
    all.push(...arr);
    if (arr.length < pageSize) break;
  }
  const { data: cc } = await (supabase as any).from("centros_custo").select("id,nome");
  const centrosMap: Record<string, string> = {};
  for (const c of (cc || []) as any[]) centrosMap[c.id] = c.nome;
  return { rows: all, centrosMap };
}

export type ClienteFatRow = {
  cliente: string;
  contratado: number;     // soma de TODAS as parcelas (pagas+pendentes+atrasadas) — receitas
  recebido: number;       // status pago/recebido
  aReceber: number;       // pendentes futuras + sem vencimento
  emAtraso: number;       // pendentes vencidas
  despesas: number;       // despesas alocadas via centro_custo == cliente
  lucro: number;          // recebido - despesas
  parcelas: number;       // qtd de parcelas totais
};

const isPago = (s: string | null) => {
  const x = (s || "").toLowerCase();
  return x === "pago" || x === "recebido";
};
const isCancel = (s: string | null) => {
  const x = (s || "").toLowerCase();
  return x === "cancelado" || x === "estornado";
};

/** Agrega tabela "Faturamento por Cliente". */
export function aggregateByCliente(
  rows: FinRow[],
  centrosMap: Record<string, string>,
  opts: { start: Date; end: Date; search?: string }
): ClienteFatRow[] {
  const startStr = format(opts.start, "yyyy-MM-dd");
  const endStr = format(opts.end, "yyyy-MM-dd");
  const todayStr = format(new Date(), "yyyy-MM-dd");
  const q = normalize(opts.search || "");
  const map = new Map<string, ClienteFatRow>();

  const get = (nome: string) => {
    if (!map.has(nome)) {
      map.set(nome, {
        cliente: nome, contratado: 0, recebido: 0, aReceber: 0,
        emAtraso: 0, despesas: 0, lucro: 0, parcelas: 0,
      });
    }
    return map.get(nome)!;
  };

  for (const r of rows) {
    const nome = (r.cliente_nome || "").trim();
    if (!nome) continue;
    if (q && !normalize(nome).includes(q)) continue;
    if (isCancel(r.status)) continue;
    const v = Math.abs(Number(r.valor || 0));
    if (v <= 0) continue;
    const ref = (r.data_pagamento || r.data_vencimento || "").slice(0, 10) || null;
    // RECEITAS: para "contratado" considera todas as parcelas do cliente cujo
    // venc/pag caia no período (ou parcelas pendentes futuras dentro da janela).
    if (r.tipo === "receita") {
      if (isRepasseReceita(r)) continue; // reembolso de cliente não é faturamento
      const refDate = ref || "";
      const dentroJanela = !ref || (refDate >= startStr && refDate <= endStr);
      if (!dentroJanela) continue;
      const agg = get(nome);
      agg.contratado += v;
      agg.parcelas += 1;
      if (isPago(r.status)) {
        agg.recebido += v;
      } else {
        if (r.data_vencimento && r.data_vencimento < todayStr) agg.emAtraso += v;
        else agg.aReceber += v;
      }
    } else if (r.tipo === "despesa") {
      // Repasse de cliente (reembolsável) não é despesa do escritório.
      if (isRepasseDespesa(r)) continue;
      // Aloca despesa ao cliente se o centro_custo == cliente_nome
      const ccNome = (r.centro_custo_id && centrosMap[r.centro_custo_id]) || "";
      const refDate = ref || "";
      const dentro = !ref || (refDate >= startStr && refDate <= endStr);
      if (!dentro) continue;
      if (!ccNome) continue;
      if (normalize(ccNome) !== normalize(nome)) continue;
      const agg = get(nome);
      agg.despesas += v;
    }
  }
  for (const c of map.values()) c.lucro = c.recebido - c.despesas;
  return Array.from(map.values())
    .filter((c) => c.contratado > 0)
    .sort((a, b) => b.contratado - a.contratado);
}

export type MesProjecao = {
  mes: string;             // "nov/26"
  mesISO: string;          // "2026-11"
  parcelas: number;
  totalPrevisto: number;
  clientes: number;
};

/** Projeta os próximos 6 meses com parcelas a vencer (não pagas, não canceladas). */
export function projetar6Meses(rows: FinRow[], opts?: { months?: number }): MesProjecao[] {
  const months = opts?.months ?? 6;
  const today = new Date();
  const start = startOfMonth(today);
  const end = endOfMonth(addMonths(today, months - 1));
  const mesesArr = eachMonthOfInterval({ start, end });
  const buckets = new Map<string, { parcelas: number; total: number; clientes: Set<string> }>();
  for (const m of mesesArr) {
    buckets.set(format(m, "yyyy-MM"), { parcelas: 0, total: 0, clientes: new Set() });
  }
  for (const r of rows) {
    if (r.tipo !== "receita") continue;
    if (isPago(r.status) || isCancel(r.status)) continue;
    if (!r.data_vencimento) continue;
    const key = r.data_vencimento.slice(0, 7);
    const b = buckets.get(key);
    if (!b) continue;
    b.parcelas += 1;
    b.total += Math.abs(Number(r.valor || 0));
    if (r.cliente_nome) b.clientes.add(r.cliente_nome.trim());
  }
  return mesesArr.map((m) => {
    const key = format(m, "yyyy-MM");
    const b = buckets.get(key)!;
    return {
      mes: format(m, "MMM/yy", { locale: ptBR }),
      mesISO: key,
      parcelas: b.parcelas,
      totalPrevisto: b.total,
      clientes: b.clientes.size,
    };
  });
}

export type KPIsFat = {
  contratadoTotal: number;
  recebidoTotal: number;
  aReceber6m: number;
  emAtrasoTotal: number;
};

export function calcKPIs(linhas: ClienteFatRow[], projecao: MesProjecao[]): KPIsFat {
  const contratadoTotal = linhas.reduce((a, b) => a + b.contratado, 0);
  const recebidoTotal = linhas.reduce((a, b) => a + b.recebido, 0);
  const emAtrasoTotal = linhas.reduce((a, b) => a + b.emAtraso, 0);
  const aReceber6m = projecao.reduce((a, b) => a + b.totalPrevisto, 0);
  return { contratadoTotal, recebidoTotal, aReceber6m, emAtrasoTotal };
}

/* ============================================================== */
/*                      DRE CONSOLIDADO                            */
/* ============================================================== */

export type DREMes = {
  mes: string; mesISO: string;
  receita: number; despesa: number; lucro: number;
};

export type DREConsolidado = {
  receitaTotal: number;
  despesaTotal: number;
  lucroLiquido: number;
  margem: number;
  saldoAcumulado: number;
  evolucaoMensal: DREMes[];
  /** Despesas pagas adiantadas para clientes (reembolsáveis): fora das despesas do escritório. */
  repasseDespesaTotal: number;
  /** Reembolsos recebidos de clientes: fora do faturamento. */
  repasseReceitaTotal: number;
};

/**
 * DRE consolidado do escritório no período. Considera TODAS as receitas
 * pagas/recebidas e TODAS as despesas pagas no período, independente de
 * cliente/centro de custo/origem (manual + Asaas + ADVBox).
 */
export function computeDRE(rows: FinRow[], opts: { start: Date; end: Date }): DREConsolidado {
  const startStr = format(opts.start, "yyyy-MM-dd");
  const endStr = format(opts.end, "yyyy-MM-dd");
  const mesesArr = eachMonthOfInterval({ start: startOfMonth(opts.start), end: endOfMonth(opts.end) });
  const buckets = new Map<string, DREMes>();
  for (const m of mesesArr) {
    buckets.set(format(m, "yyyy-MM"), {
      mes: format(m, "MMM/yy", { locale: ptBR }),
      mesISO: format(m, "yyyy-MM"),
      receita: 0, despesa: 0, lucro: 0,
    });
  }
  let receitaTotal = 0, despesaTotal = 0, repasseDespesaTotal = 0, repasseReceitaTotal = 0;
  for (const r of rows) {
    if (isCancel(r.status)) continue;
    const v = Math.abs(Number(r.valor || 0));
    if (v <= 0) continue;
    if (r.tipo === "receita") {
      if (!isPago(r.status)) continue;
      const dp = dataRecebimento(r);
      if (!dp) continue;
      if (dp < startStr || dp > endStr) continue;
      if (isRepasseReceita(r)) { repasseReceitaTotal += v; continue; }
      receitaTotal += v;
      const b = buckets.get(dp.slice(0, 7)); if (b) b.receita += v;
    } else if (r.tipo === "despesa") {
      if (!(isPago(r.status) || r.data_pagamento)) continue;
      const dpd = dataRecebimento(r);
      if (!dpd) continue;
      if (dpd < startStr || dpd > endStr) continue;
      // Repasse a cliente (despesa reembolsável) NÃO é custo do escritório.
      if (isRepasseDespesa(r)) { repasseDespesaTotal += v; continue; }
      despesaTotal += v;
      const b = buckets.get(dpd.slice(0, 7)); if (b) b.despesa += v;
    }
  }
  for (const b of buckets.values()) b.lucro = b.receita - b.despesa;
  const lucroLiquido = receitaTotal - despesaTotal;
  const margem = receitaTotal > 0 ? (lucroLiquido / receitaTotal) * 100 : 0;
  return {
    receitaTotal, despesaTotal, lucroLiquido, margem,
    saldoAcumulado: lucroLiquido,
    evolucaoMensal: Array.from(buckets.values()),
    repasseDespesaTotal,
    repasseReceitaTotal,
  };
}

/* ============================================================== */
/*                          EXPORTS                                */
/* ============================================================== */

export async function exportPDF(params: {
  titulo: string;
  periodoLabel: string;
  kpis: KPIsFat;
  linhas: ClienteFatRow[];
  projecao: MesProjecao[];
  dre?: DREConsolidado;
  subTitulo?: string;
}) {
  const { default: jsPDF } = await import("jspdf");
  const autoTableMod: any = await import("jspdf-autotable");
  const autoTable = autoTableMod.default || autoTableMod;

  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  // Cabeçalho
  doc.setFillColor(20, 35, 80);
  doc.rect(0, 0, W, 60, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("ScD Advocacia — Faturamento por Cliente", 32, 28);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(params.titulo, 32, 46);

  doc.setTextColor(60, 60, 60);
  doc.setFontSize(9);
  doc.text(
    `Período: ${params.periodoLabel}   ·   Gerado em ${format(new Date(), "dd/MM/yyyy HH:mm")}`,
    32, 78
  );
  if (params.subTitulo) doc.text(params.subTitulo, 32, 92);

  // === KPIs ===
  const kpiY = params.subTitulo ? 110 : 100;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(20, 35, 80);
  doc.text("Resumo Executivo", 32, kpiY);

  autoTable(doc, {
    startY: kpiY + 8,
    head: [["Faturamento Contratado", "Total Recebido", "A Receber 6 meses", "Em Atraso"]],
    body: [[
      fmtBRL(params.kpis.contratadoTotal),
      fmtBRL(params.kpis.recebidoTotal),
      fmtBRL(params.kpis.aReceber6m),
      fmtBRL(params.kpis.emAtrasoTotal),
    ]],
    styles: { fontSize: 10, halign: "center", cellPadding: 8 },
    headStyles: { fillColor: [20, 35, 80], textColor: 255 },
    bodyStyles: { fontStyle: "bold" },
    margin: { left: 32, right: 32 },
  });

  // === DRE Consolidado ===
  if (params.dre) {
    const dreY = (doc as any).lastAutoTable.finalY + 24;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(20, 35, 80);
    doc.text("DRE Consolidado do Escritório", 32, dreY);
    autoTable(doc, {
      startY: dreY + 8,
      head: [["Receita Total", "Despesas Totais", "Lucro Líquido", "Margem", "Saldo Acumulado"]],
      body: [[
        fmtBRL(params.dre.receitaTotal),
        fmtBRL(params.dre.despesaTotal),
        fmtBRL(params.dre.lucroLiquido),
        `${params.dre.margem.toFixed(1)}%`,
        fmtBRL(params.dre.saldoAcumulado),
      ]],
      styles: { fontSize: 10, halign: "center", cellPadding: 8 },
      headStyles: { fillColor: [20, 35, 80], textColor: 255 },
      bodyStyles: { fontStyle: "bold" },
      margin: { left: 32, right: 32 },
    });
    // Evolução mensal
    const evY = (doc as any).lastAutoTable.finalY + 16;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("Evolução Mensal (Receita × Despesa × Lucro)", 32, evY);
    autoTable(doc, {
      startY: evY + 8,
      head: [["Mês", "Receita", "Despesa", "Lucro"]],
      body: params.dre.evolucaoMensal.map((m) => [
        m.mes, fmtBRL(m.receita), fmtBRL(m.despesa), fmtBRL(m.lucro),
      ]),
      styles: { fontSize: 9, cellPadding: 4 },
      headStyles: { fillColor: [20, 35, 80], textColor: 255 },
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } },
      margin: { left: 32, right: 32 },
    });
  }

  // === Tabela por Cliente (página 2) ===
  doc.addPage();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(20, 35, 80);
  doc.text("Faturamento por Cliente", 32, 40);
  const totRow: ClienteFatRow = {
    cliente: "TOTAL",
    contratado: params.linhas.reduce((a, b) => a + b.contratado, 0),
    recebido: params.linhas.reduce((a, b) => a + b.recebido, 0),
    aReceber: params.linhas.reduce((a, b) => a + b.aReceber, 0),
    emAtraso: params.linhas.reduce((a, b) => a + b.emAtraso, 0),
    despesas: params.linhas.reduce((a, b) => a + b.despesas, 0),
    lucro: params.linhas.reduce((a, b) => a + b.lucro, 0),
    parcelas: params.linhas.reduce((a, b) => a + b.parcelas, 0),
  };
  autoTable(doc, {
    startY: 50,
    head: [["Cliente", "Contratado", "Recebido", "A Receber", "Em Atraso", "Despesas Alocadas", "Lucro"]],
    body: params.linhas.map((l) => [
      l.cliente, fmtBRL(l.contratado), fmtBRL(l.recebido), fmtBRL(l.aReceber),
      fmtBRL(l.emAtraso), fmtBRL(l.despesas), fmtBRL(l.lucro),
    ]),
    foot: [[
      totRow.cliente, fmtBRL(totRow.contratado), fmtBRL(totRow.recebido),
      fmtBRL(totRow.aReceber), fmtBRL(totRow.emAtraso), fmtBRL(totRow.despesas), fmtBRL(totRow.lucro),
    ]],
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [20, 35, 80], textColor: 255 },
    footStyles: { fillColor: [230, 235, 250], textColor: [20, 35, 80], fontStyle: "bold" },
    columnStyles: {
      0: { cellWidth: 220 },
      1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" },
      4: { halign: "right" }, 5: { halign: "right" }, 6: { halign: "right" },
    },
    margin: { left: 32, right: 32 },
  });

  // === Projeção 6 meses ===
  doc.addPage();
  doc.setFillColor(20, 35, 80);
  doc.rect(0, 0, W, 50, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("Projeção de Recebimentos — Próximos 6 meses", 32, 30);

  autoTable(doc, {
    startY: 70,
    head: [["Mês", "Nº de Parcelas", "Total a Receber", "Clientes Contribuindo"]],
    body: params.projecao.map((p) => [
      p.mes, String(p.parcelas), fmtBRL(p.totalPrevisto), String(p.clientes),
    ]),
    foot: [[
      "TOTAL",
      String(params.projecao.reduce((a, b) => a + b.parcelas, 0)),
      fmtBRL(params.projecao.reduce((a, b) => a + b.totalPrevisto, 0)),
      "",
    ]],
    styles: { fontSize: 10, cellPadding: 6, halign: "center" },
    headStyles: { fillColor: [20, 35, 80], textColor: 255 },
    footStyles: { fillColor: [230, 235, 250], textColor: [20, 35, 80], fontStyle: "bold" },
    margin: { left: 32, right: 32 },
  });

  // Rodapé
  const pages = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120, 120, 120);
    doc.text(
      `ScD Advocacia · Relatório confidencial · Pág. ${i}/${pages}`,
      W / 2, doc.internal.pageSize.getHeight() - 12, { align: "center" }
    );
  }

  const fname = `faturamento-cliente-${format(new Date(), "yyyyMMdd-HHmm")}.pdf`;
  doc.save(fname);
}

export async function exportExcel(params: {
  kpis: KPIsFat;
  linhas: ClienteFatRow[];
  projecao: MesProjecao[];
  periodoLabel: string;
  dre?: DREConsolidado;
  subTitulo?: string;
}) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();

  // ABA 1: DRE Consolidado
  if (params.dre) {
    const dreRows: any[][] = [
      ["ScD Advocacia — DRE Consolidado do Escritório"],
      [`Período: ${params.periodoLabel}`],
      [`Gerado em: ${format(new Date(), "dd/MM/yyyy HH:mm")}`],
      [],
      ["Indicador", "Valor"],
      ["Receita Total", params.dre.receitaTotal],
      ["Despesas Totais", params.dre.despesaTotal],
      ["Lucro Líquido", params.dre.lucroLiquido],
      ["Margem (%)", Number(params.dre.margem.toFixed(2))],
      ["Saldo Acumulado", params.dre.saldoAcumulado],
      [],
      ["Evolução Mensal"],
      ["Mês", "Receita", "Despesa", "Lucro"],
      ...params.dre.evolucaoMensal.map((m) => [m.mes, m.receita, m.despesa, m.lucro]),
    ];
    const dreSheet = XLSX.utils.aoa_to_sheet(dreRows);
    XLSX.utils.book_append_sheet(wb, dreSheet, "DRE Consolidado");
  }

  const kpiSheet = XLSX.utils.aoa_to_sheet([
    ["ScD Advocacia — Faturamento por Cliente"],
    [params.subTitulo || ""],
    [`Período: ${params.periodoLabel}`],
    [`Gerado em: ${format(new Date(), "dd/MM/yyyy HH:mm")}`],
    [],
    ["Indicador", "Valor"],
    ["Faturamento Contratado", params.kpis.contratadoTotal],
    ["Total Recebido", params.kpis.recebidoTotal],
    ["A Receber 6 meses", params.kpis.aReceber6m],
    ["Em Atraso", params.kpis.emAtrasoTotal],
  ]);
  XLSX.utils.book_append_sheet(wb, kpiSheet, "KPIs");

  const clientHeader = ["Cliente", "Contratado", "Recebido", "A Receber", "Em Atraso", "Despesas Alocadas", "Lucro", "Parcelas"];
  const clientRows = params.linhas.map((l) => [
    l.cliente, l.contratado, l.recebido, l.aReceber, l.emAtraso, l.despesas, l.lucro, l.parcelas,
  ]);
  const totals = [
    "TOTAL",
    params.linhas.reduce((a, b) => a + b.contratado, 0),
    params.linhas.reduce((a, b) => a + b.recebido, 0),
    params.linhas.reduce((a, b) => a + b.aReceber, 0),
    params.linhas.reduce((a, b) => a + b.emAtraso, 0),
    params.linhas.reduce((a, b) => a + b.despesas, 0),
    params.linhas.reduce((a, b) => a + b.lucro, 0),
    params.linhas.reduce((a, b) => a + b.parcelas, 0),
  ];
  const cliSheet = XLSX.utils.aoa_to_sheet([clientHeader, ...clientRows, totals]);
  XLSX.utils.book_append_sheet(wb, cliSheet, "Cliente a cliente");

  const projHeader = ["Mês", "Nº Parcelas", "Total a Receber", "Clientes"];
  const projRows = params.projecao.map((p) => [p.mes, p.parcelas, p.totalPrevisto, p.clientes]);
  const projTotal = [
    "TOTAL",
    params.projecao.reduce((a, b) => a + b.parcelas, 0),
    params.projecao.reduce((a, b) => a + b.totalPrevisto, 0),
    "",
  ];
  const projSheet = XLSX.utils.aoa_to_sheet([projHeader, ...projRows, projTotal]);
  XLSX.utils.book_append_sheet(wb, projSheet, "Projeção mensal");

  const fname = `faturamento-cliente-${format(new Date(), "yyyyMMdd-HHmm")}.xlsx`;
  XLSX.writeFile(wb, fname);
}

/**
 * RODADA 2 — cenários de negócio de ponta a ponta ("contadora desconfiada").
 *
 * Os dados são montados do jeito que o sistema real monta (montarPlano -> lançamentos manuais; gatilho
 * sync_asaas_charge_to_fin_lancamento -> espelho; view fin_view_unificada = lançamentos + cobranças Asaas sem
 * espelho; hook useUnifiedTransacoes -> buildUnifiedTransacoes) e empurrados pelo cálculo REAL de cada tela:
 *   Painel / Transações / Visão por Cliente ....... computeGroups + computeKpisFromGroups
 *   Faturamento do escritório / Rel. Gerencial .... resumirPeriodo (via unifiedToFinRow) + vencidoNaoPago
 *   DRE ............................................ computeDRE
 *   Faturamento por Cliente / Contratos ............ aggregateComContratos (+Rapido)
 *   Inadimplência .................................. totalInadimplencia / isInadimplente / agruparPorCliente / resumoFaixas
 *   Boletos & Cobranças ............................ classificarCobrancaAsaas
 *   Relatórios Financeiros ......................... adaptador de RelatoriosFinanceiros.tsx (linhas 127-151 e 205-209, copiado aqui)
 *   Análise individual (Visão por Cliente, PDF) .... fetchUnifiedAll (view CRUA) + aggregateByCliente
 * Cada cenário afirma (a) que TODAS as telas dão o MESMO número e (b) que o número é a resposta contábil
 * calculada à mão. `it.fails` + prefixo "BUG:" = comportamento de hoje está errado (contraexemplo mínimo no corpo).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { format } from "date-fns";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { buildUnifiedTransacoes, computeGroups, computeKpisFromGroups, type UnifiedTx } from "@/lib/unified-transacoes";
import { dataRecebimento, isRepasseDespesa, isRepasseReceita, janelasFaturamento, repassesPendentes, resumirPeriodo, unifiedToFinRow } from "@/lib/faturamentoPeriodos";
import { aggregateByCliente, computeDRE, type FinRow } from "@/lib/faturamentoCliente";
import { aggregateComContratos, todayISO, type Contrato } from "@/lib/faturamentoContratos";
import { aggregateComContratosFast, prepararAgregacao } from "@/lib/faturamentoContratosRapido";
import { classificarCobrancaAsaas, diasDeAtraso, hojeFortaleza, isInadimplente, totalInadimplencia } from "@/lib/inadimplencia";
import { agruparPorCliente, resumoFaixas } from "@/lib/inadimplenciaView";
import { hojeFortaleza as hojeFortalezaParcelas, montarPlano } from "@/lib/parcelas";

/* ===================================================================== */
/*  Relógio: 26/11/2026 12:00 em Fortaleza (UTC-3, sem horário de verão)  */
/* ===================================================================== */
const setRelogio = (iso: string) => vi.setSystemTime(new Date(iso));
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  setRelogio("2026-11-26T15:00:00Z");
});
afterEach(() => vi.useRealTimers());

/* ===================================================================== */
/*  Fábricas de dados (como o sistema grava)                              */
/* ===================================================================== */
let seq = 0;
const nid = (p: string) => `${p}${String(++seq).padStart(5, "0")}`;

/** fin_lancamentos (linha da view). Padrão = lançamento manual de receita. */
const L = (o: any = {}) => ({
  id: nid("L"), tipo: "receita", status: "pendente", valor: 0, cliente_nome: "ANA", descricao: "Honorários", categoria: null,
  origem: "manual", data_vencimento: "2026-11-10", data_pagamento: null, created_at: "2026-06-01T12:00:00Z",
  asaas_charge_id: null, advbox_transaction_id: null, reembolsavel: false, subtipo_receita: null, subtipo_despesa: null,
  reembolsado_em: null, centro_custo_id: null, deleted_at: null, ...o,
});
/** asaas_charges */
const CH = (o: any = {}) => ({
  id: nid("C"), asaas_id: nid("pay_"), status: "PENDING", value: 0, due_date: "2026-11-10", payment_date: null,
  client_payment_date: null, customer_name: "ANA", description: "Cobrança", created_at: "2026-06-01T12:00:00Z",
  replaced_by_charge_id: null, raw_payload: {}, ...o,
});
const PAGO_TRIGGER = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"];
const MORTO_TRIGGER = ["REFUNDED", "CANCELLED", "CANCELED", "DELETED", "CHARGEBACK"];
/** Espelho criado pelo gatilho sync_asaas_charge_to_fin_lancamento (migração 20260810202417). `over` = espelho defasado. */
const espelho = (ch: any, over: any = {}) => {
  const s = String(ch.status).toUpperCase();
  const pago = PAGO_TRIGGER.includes(s);
  return L({
    id: nid("M"), origem: "asaas", asaas_charge_id: ch.asaas_id, cliente_nome: ch.customer_name, descricao: ch.description,
    valor: ch.value, status: pago ? "recebido" : MORTO_TRIGGER.includes(s) ? "cancelado" : "pendente",
    data_pagamento: pago ? ch.payment_date || ch.client_payment_date || "2026-11-26" : null, data_vencimento: ch.due_date,
    created_at: ch.created_at, ...over,
  });
};
/** 2ª metade da view fin_view_unificada: cobrança SEM espelho e SEM exclusão vira linha (status mapeado pela view). */
const linhaViewAsaas = (ch: any) => ({
  id: ch.id, tipo: "receita", valor: ch.value, data_vencimento: ch.due_date, data_pagamento: ch.payment_date ?? null,
  status: ["RECEIVED", "CONFIRMED"].includes(ch.status) ? "pago" : ["REFUNDED", "CANCELLED", "DELETED"].includes(ch.status) ? "cancelado" : "pendente",
  categoria: null, cliente_nome: ch.customer_name, advbox_transaction_id: null, descricao: ch.description || `Cobrança Asaas ${ch.asaas_id}`,
  origem: "asaas", created_at: ch.created_at, asaas_charge_id: ch.asaas_id, centro_custo_id: null, subtipo_receita: null,
  subtipo_despesa: null, reembolsavel: false, reembolsado_em: null,
});
/** O que `fetchAllRows("fin_view_unificada")` devolve. */
const viewUnificada = (lancs: any[], charges: any[], excl: string[] = []) => [
  ...lancs.filter((l) => !l.deleted_at),
  ...charges.filter((c) => !lancs.some((l) => l.asaas_charge_id === c.asaas_id) && !excl.includes(c.asaas_id)).map(linhaViewAsaas),
];
/** O que `useUnifiedTransacoes` monta (cobranças excluídas na Intranet saem antes do builder). */
const montar = (lancs: any[], charges: any[], excl: string[] = []): UnifiedTx[] =>
  buildUnifiedTransacoes({
    internals: viewUnificada(lancs, charges, excl),
    asaas: charges.filter((c) => !excl.includes(c.asaas_id)),
    asaasMap: new Map(), asaasChargeMap: new Map(), advboxMap: new Map(),
  });

const CONTRATO = (o: Partial<Contrato> = {}): Contrato => ({
  id: "K1", cliente_nome: "MARIA SOUZA", cliente_advbox_id: null, descricao: "Honorários", valor_total: 12000,
  data_contrato: "2026-07-01", status: "ativo", observacoes: null, deleted_at: null, tipo_honorario: "fixo", ...o,
});

/* ===================================================================== */
/*  As telas                                                              */
/* ===================================================================== */
const dt = (iso: string) => new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const r2 = (n: number) => Math.round(n * 100) / 100;
const soma = (a: number[]) => r2(a.reduce((s, v) => s + v, 0));

/** Cópia fiel do adaptador de RelatoriosFinanceiros.tsx (127-151) + somas (205-209). Se a tela mudar, este espelho precisa mudar. */
function relatoriosFinanceiros(u: UnifiedTx[], ini: string, fim: string, hoje: string) {
  const tx = u.filter((t) => t.status !== "cancelado").map((t) => {
    const f = unifiedToFinRow(t);
    const pago = t.status === "recebido" || t.status === "pago";
    return {
      entry_type: t.tipo === "receita" ? "income" : "expense", date_payment: pago ? dataRecebimento(f) : null, date_due: t.data_vencimento,
      amount: t.valor, name: t.cliente_nome, __repasseReceita: isRepasseReceita(f), __repasseDespesa: isRepasseDespesa(f),
    } as any;
  });
  const dentro = (t: any) => { const d = t.date_payment || t.date_due; return !!d && d.slice(0, 10) >= ini && d.slice(0, 10) <= fim; };
  const f = tx.filter(dentro);
  const sum = (l: any[]) => soma(l.map((t) => Number(t.amount || 0)));
  const receitas = sum(f.filter((t) => t.entry_type === "income" && t.date_payment && !t.__repasseReceita));
  const despesas = sum(f.filter((t) => t.entry_type !== "income" && t.date_payment && !t.__repasseDespesa));
  const aberto = sum(f.filter((t) => !t.date_payment && t.entry_type === "income" && !t.__repasseReceita && !(t.date_due && t.date_due < hoje)));
  const atraso = sum(f.filter((t) => !t.date_payment && t.date_due && t.date_due < hoje && t.entry_type === "income" && !t.__repasseReceita));
  const clientesPagantes = new Set(f.filter((t) => t.entry_type === "income" && t.date_payment && !t.__repasseReceita).map((t) => t.name)).size;
  return { receitas, despesas, lucro: r2(receitas - despesas), aberto, atraso, clientesPagantes };
}

/** Cópia do bloco `k` de RelatorioGerencial.tsx (172-208) que decide recebido/inadimplência. */
function relatorioGerencial(u: UnifiedTx[], ini: string, fim: string, hoje: string) {
  const MORTOS = new Set(["cancelado", "cancelled", "canceled", "estornado", "refunded", "chargeback", "deleted", "excluido"]);
  const PAGOS = new Set(["pago", "recebido", "confirmado", "recebido_em_dinheiro", "repassado", "concluido"]);
  const todas = u.map(unifiedToFinRow);
  const dentro = (d: string | null | undefined) => !!d && d.slice(0, 10) >= ini && d.slice(0, 10) <= fim;
  const rows = todas.filter((x) => !MORTOS.has(String(x.status || "").toLowerCase()) && (dentro(x.data_vencimento) || dentro(dataRecebimento(x))));
  const receitas = rows.filter((x) => x.tipo === "receita" && !isRepasseReceita(x as any));
  const resumo = resumirPeriodo(todas as any, ini, fim);
  const vencidas = receitas.filter((x) => x.data_vencimento && x.data_vencimento.slice(0, 10) < hoje);
  const vencidoNaoPago = soma(vencidas.filter((x) => !PAGOS.has(String(x.status || "").toLowerCase())).map((x) => Number(x.valor || 0)));
  const clientesPagantes = new Set(receitas.filter((x) => PAGOS.has(String(x.status || "").toLowerCase()) && dentro(dataRecebimento(x))).map((x) => (x.cliente_nome || "").trim().toLowerCase()).filter(Boolean)).size;
  return { receitaRecebida: resumo.receita, despesaPaga: resumo.despesaEscritorio, vencidoNaoPago, inadimplenciaAcumulada: totalInadimplencia(u, hoje).valor, clientesPagantes };
}

interface Ctx { contratos?: Contrato[]; vinculos?: any[]; centrosMap?: Record<string, string>; hoje?: string }
/** Roda TODAS as telas sobre o mesmo `unified` e devolve um quadro "tela -> número". */
function telas(u: UnifiedTx[], ini: string, fim: string, ctx: Ctx = {}) {
  const hoje = ctx.hoje ?? hojeFortaleza();
  const contratos = ctx.contratos ?? [], vinculos = ctx.vinculos ?? [], centrosMap = ctx.centrosMap ?? {};
  const g = computeGroups(u, ini, fim);
  const kpi = computeKpisFromGroups(g, hoje);
  const rows = u.map(unifiedToFinRow);
  const fat = resumirPeriodo(rows, ini, fim);
  const dre = computeDRE(rows, { start: dt(ini), end: dt(fim) });
  const opts = { start: dt(ini), end: dt(fim), hoje };
  const ct = aggregateComContratos(rows, centrosMap, contratos, vinculos, opts);
  const ctF = aggregateComContratosFast(prepararAgregacao(rows, centrosMap, contratos, vinculos), opts);
  // Tela Inadimplência (Inadimplencia.tsx 132-180, 249-251)
  const inadRows = u.filter((t) => isInadimplente(t, hoje)).map((t) => ({
    id: t.id, cliente_nome: t.cliente_nome, cpf: null as any, phone: null as any, email: null as any, valor: Number(t.valor || 0),
    diasAtraso: diasDeAtraso(t.data_vencimento, hoje), data_vencimento: t.data_vencimento,
  }));
  const grupos = agruparPorCliente(inadRows);
  const faixas = resumoFaixas(inadRows);
  const rel = relatoriosFinanceiros(u, ini, fim, hoje);
  const ger = relatorioGerencial(u, ini, fim, hoje);
  const q = {
    recebido: { painel: kpi.totalRecebido, faturamento: fat.receita, dre: r2(dre.receitaTotal), contratos: r2(ct.kpis.recebido), contratosRapido: r2(ctF.kpis.recebido), relatorios: rel.receitas, gerencial: ger.receitaRecebida },
    despesa: { painel: kpi.totalDespesasPagas, faturamento: fat.despesaEscritorio, dre: r2(dre.despesaTotal), relatorios: rel.despesas, gerencial: ger.despesaPaga },
    repasseDespesa: { painel: kpi.totalRepassePagas, faturamento: fat.repasseDespesa, dre: r2(dre.repasseDespesaTotal) },
    repasseReceita: { faturamento: fat.repasseReceita, dre: r2(dre.repasseReceitaTotal) },
    resultado: { painel: r2(kpi.saldo), faturamento: fat.resultado, dre: r2(dre.lucroLiquido), relatorios: rel.lucro },
    inadimplencia: {
      painel: kpi.totalInadimplencia, totalInadimplencia: totalInadimplencia(u, hoje).valor, telaInadimplencia: soma(inadRows.map((r) => r.valor)),
      faixaTodos: faixas[0].total, grupos: soma(grupos.map((x) => x.total)), relatorios: rel.atraso, gerencialAcumulada: ger.inadimplenciaAcumulada,
      contratos: r2(ct.kpis.emAtraso), contratosRapido: r2(ctF.kpis.emAtraso),
    },
    aVencer: { painel: r2(kpi.totalPendenteHist - kpi.totalInadimplencia), relatorios: rel.aberto },
  };
  return { q, kpi, g, fat, dre, ct, ctF, inadRows, grupos, faixas, rel, ger, rows };
}
type Quadro = ReturnType<typeof telas>["q"];

/** Todas as telas listadas em `campo` têm de mostrar exatamente `esperado`. */
function todasMostram<K extends keyof Quadro>(q: Quadro, campo: K, esperado: number, so?: string[]) {
  for (const [tela, v] of Object.entries(q[campo])) {
    if (so && !so.includes(tela)) continue;
    expect(v, `${String(campo)} em ${tela}`).toBeCloseTo(esperado, 2);
  }
}
/** Primeiro/último dia que cobrem tudo nos cenários. */
const TUDO: [string, string] = ["2025-01-01", "2027-12-31"];

/* ===================================================================== */
/*  (1) Honorários R$ 12.000 = entrada R$ 3.000 + 9 parcelas, manuais    */
/* ===================================================================== */
describe("(1) honorários R$ 12.000: entrada 3.000 + 9 parcelas mensais (lançamentos manuais)", () => {
  // Entrada 10/07; parcelas 1..9 vencem 10/08, 10/09, 10/10, 10/11 (vencida), 10/12 ... 10/04/2027.
  const plano = montarPlano({ total: 12000, parcelas: 9, primeiroVencimento: "2026-08-10", competencia: "2026-08-01", entrada: { valor: 3000, vencimento: "2026-07-10" } });
  const pagos: Record<string, string> = { Entrada: "2026-07-10", "1/9": "2026-08-10", "2/9": "2026-09-12", "3/9": "2026-10-09" };
  const lancs = (comAdvbox = false) => plano.itens.map((p, i) => {
    const pg = pagos[p.rotulo];
    return L({
      cliente_nome: "MARIA SOUZA", categoria: "Honorários", valor: p.valor, data_vencimento: p.vencimento,
      descricao: p.ehEntrada ? "Honorários (Entrada)" : `Honorários (${p.rotulo})`, created_at: "2026-06-30T14:00:00Z",
      status: pg ? "recebido" : "pendente", data_pagamento: pg ?? null, advbox_transaction_id: comAdvbox ? `9${i}` : null,
    });
  });
  const ctx: Ctx = { contratos: [CONTRATO()], hoje: "2026-11-26" };

  it("o plano fecha em R$ 12.000,00 com 10 linhas (entrada + 9 x 1.000)", () => {
    expect(plano.ok).toBe(true);
    expect(plano.itens).toHaveLength(10);
    expect(soma(plano.itens.map((p) => p.valor))).toBe(12000);
    expect(plano.itens.slice(1).every((p) => p.valor === 1000)).toBe(true);
  });

  for (const comAdvbox of [false, true]) {
    it(`todas as telas, ciclo de vida inteiro (${comAdvbox ? "linhas já empurradas ao ADVBox" : "só manuais"}): recebido 6.000, vencida 1.000, a vencer 5.000, contratado 12.000`, () => {
      const u = montar(lancs(comAdvbox), []);
      expect(u).toHaveLength(10); // nenhuma parcela some no dedupe
      const [ini, fim] = TUDO;
      const t = telas(u, ini, fim, ctx);
      todasMostram(t.q, "recebido", 6000);
      todasMostram(t.q, "inadimplencia", 1000);
      todasMostram(t.q, "aVencer", 5000);
      todasMostram(t.q, "despesa", 0);
      expect(t.ct.kpis).toMatchObject({ contratado: 12000, recebido: 6000, saldo: 6000, emAtraso: 1000 });
      expect(t.ctF.kpis).toEqual(t.ct.kpis);
      expect(t.faixas[1]).toMatchObject({ k: "0-30", qtd: 1, total: 1000 }); // venceu há 16 dias
      expect(t.kpi.qtdInadimplencia).toBe(1);
    });
  }

  it("por mês: 3º tri/26 recebe 5.000; outubro 1.000; novembro 0 recebido e 1.000 vencida; dezembro 1.000 a vencer", () => {
    const u = montar(lancs(), []);
    todasMostram(telas(u, "2026-07-01", "2026-09-30", ctx).q, "recebido", 5000);
    todasMostram(telas(u, "2026-10-01", "2026-10-31", ctx).q, "recebido", 1000);
    const nov = telas(u, "2026-11-01", "2026-11-30", ctx);
    todasMostram(nov.q, "recebido", 0);
    todasMostram(nov.q, "inadimplencia", 1000);
    expect(nov.kpi.totalPendenteMes).toBe(1000);
    const dez = telas(u, "2026-12-01", "2026-12-31", ctx);
    expect(dez.kpi.totalPendenteMes).toBe(1000);
    expect(dez.q.inadimplencia.painel).toBe(1000); // inadimplência é acumulada, não do mês
    // aditividade: a soma dos meses = o total
    const meses = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"].map((m) => telas(u, `${m}-01`, `${m}-31`, ctx).q.recebido.faturamento);
    expect(soma(meses)).toBe(6000);
  });

  it("no mês seguinte a parcela 4 continua vencida e a 5 passa a vencida (relógio 11/12)", () => {
    setRelogio("2026-12-11T15:00:00Z");
    const u = montar(lancs(), []);
    const t = telas(u, ...TUDO, { ...ctx, hoje: "2026-12-11" });
    todasMostram(t.q, "inadimplencia", 2000);
    expect(t.faixas.find((f) => f.k === "0-30")!.total).toBe(1000);  // parcela 5: 1 dia
    expect(t.faixas.find((f) => f.k === "31-60")!.total).toBe(1000); // parcela 4: 31 dias
  });
});

/* ===================================================================== */
/*  (2) O mesmo contrato como carnê Asaas (12 x 1.000)                    */
/* ===================================================================== */
describe("(2) contrato de R$ 12.000 em carnê Asaas (12 cobranças + espelhos do gatilho)", () => {
  const venc = (n: number) => { const m = 5 + n; return `${2026 + Math.floor((m - 1) / 12)}-${String(((m - 1) % 12) + 1).padStart(2, "0")}-10`; };
  const carne = () => Array.from({ length: 12 }, (_, i) => {
    const n = i + 1;
    const base: any = { value: 1000, due_date: venc(n), customer_name: "MARIA SOUZA", description: `Honorários - Parcela ${n} de 12`, created_at: "2026-05-28T13:00:00Z", raw_payload: { installment: "ins_1", installmentNumber: n } };
    if (n === 1) return CH({ ...base, status: "RECEIVED", payment_date: "2026-06-12", client_payment_date: "2026-06-11" }); // boleto
    if (n === 2) return CH({ ...base, status: "RECEIVED", payment_date: "2026-07-10", client_payment_date: "2026-07-10" }); // boleto
    if (n === 3) return CH({ ...base, status: "RECEIVED_IN_CASH", payment_date: "2026-08-05", client_payment_date: "2026-08-05" }); // "Dar baixa": Pix em outra conta
    if (n === 4) return CH({ ...base, status: "OVERDUE" });
    if (n === 5) return CH({ ...base, status: "PENDING" }); // venceu 10/10 mas o webhook OVERDUE ainda não veio
    if (n === 6) return CH({ ...base, status: "OVERDUE" });
    return CH({ ...base, status: "PENDING" });
  });
  type Modo = "em dia" | "defasado" | "ausente";
  const espelhos = (cs: any[], modo: Modo) => {
    if (modo === "ausente") return [];
    return cs.map((c, i) => {
      const n = i + 1;
      if (modo === "em dia") return espelho(c);
      if (n === 2 || n === 3) return espelho(c, { status: "pendente", data_pagamento: null });      // pago no Asaas, espelho ainda aberto
      if (n === 5) return espelho(c, { valor: 900, data_vencimento: "2026-10-15" });                  // valor/vencimento antigos
      if (n === 6) return espelho(c, { status: "cancelado" });                                         // espelho cancelado por engano
      if (n === 8) return espelho(c, { status: "recebido", data_pagamento: "2026-12-01" });            // espelho "pago" à frente da cobrança
      return espelho(c);
    });
  };
  const ctx: Ctx = { contratos: [CONTRATO({ data_contrato: "2026-05-28" })], hoje: "2026-11-26" };
  const J: [string, string] = ["2026-05-01", "2027-12-31"];

  for (const modo of ["em dia", "defasado", "ausente"] as Modo[]) {
    it(`espelho ${modo}: o Asaas é a verdade — recebido 3.000 (2 boletos + 1 baixa), vencido 3.000, a vencer 6.000, contratado 12.000`, () => {
      const cs = carne();
      const u = montar(espelhos(cs, modo), cs);
      expect(u).toHaveLength(12);
      const t = telas(u, ...J, ctx);
      todasMostram(t.q, "recebido", 3000);
      todasMostram(t.q, "inadimplencia", 3000);
      todasMostram(t.q, "aVencer", 6000);
      expect(t.ct.kpis).toMatchObject({ contratado: 12000, recebido: 3000, saldo: 9000, emAtraso: 3000 });
      expect(t.ctF.kpis).toEqual(t.ct.kpis);
      // a baixa em dinheiro entra no mês do Pix (agosto), não no mês em que alguém clicou "Dar baixa"
      expect(telas(u, "2026-08-01", "2026-08-31", ctx).q.recebido.faturamento).toBe(1000);
      expect(telas(u, "2026-11-01", "2026-11-30", ctx).q.recebido.faturamento).toBe(0);
      // Boletos & Cobranças classifica igual
      expect(cs.map((c) => classificarCobrancaAsaas(c.status, c.due_date, "2026-11-26")).join(",")).toBe(
        "paga,paga,paga,atrasada,atrasada,atrasada,pendente,pendente,pendente,pendente,pendente,pendente");
    });
  }

  it("a parcela 5 'PENDING' vencida aparece como atrasada (por data) e o valor R$ 900 defasado do espelho não vale", () => {
    const cs = carne();
    const u = montar(espelhos(cs, "defasado"), cs);
    const p5 = u.find((x) => x.asaas_charge_id === cs[4].asaas_id)!;
    expect(p5).toMatchObject({ status: "atrasado", valor: 1000, data_vencimento: "2026-10-10" });
  });

  it("Boletos x Painel: o total aberto do Asaas (9 x 1.000) = pendente histórico do Painel", () => {
    const cs = carne();
    const u = montar(espelhos(cs, "defasado"), cs);
    const abertoAsaas = soma(cs.filter((c) => classificarCobrancaAsaas(c.status, c.due_date, "2026-11-26") !== "paga").map((c) => c.value));
    expect(computeKpisFromGroups(computeGroups(u, ...J), "2026-11-26").totalPendenteHist).toBe(abertoAsaas);
  });

  it("a análise individual (view crua + aggregateByCliente) acerta com o espelho em dia", () => {
    const cs = carne();
    const raw = viewUnificada(espelhos(cs, "em dia"), cs) as unknown as FinRow[];
    const [l] = aggregateByCliente(raw, {}, { start: dt(J[0]), end: dt(J[1]) });
    expect(l).toMatchObject({ contratado: 12000, recebido: 3000, emAtraso: 3000, aReceber: 6000 });
  });

  it("hoje (errado): a análise individual lê a view CRUA e a baixa em dinheiro sem espelho vem 'pendente' (recebido 0, atrasado 1.000)", () => {
    const c = CH({ status: "RECEIVED_IN_CASH", value: 1000, due_date: "2026-08-10", payment_date: "2026-08-05", customer_name: "MARIA SOUZA" });
    const [l] = aggregateByCliente(viewUnificada([], [c]) as unknown as FinRow[], {}, { start: dt("2026-01-01"), end: dt("2026-12-31") });
    expect(l).toMatchObject({ recebido: 0, emAtraso: 1000 });
  });
  // Contraexemplo mínimo: 1 cobrança RECEIVED_IN_CASH sem espelho. Esperado recebido 1.000 (como em todas as outras telas).
  // Causa: a 2ª metade da view (supabase/migrations/20260810192807) só mapeia RECEIVED/CONFIRMED -> 'pago'; VisaoPorClientePage.tsx:275 usa fetchUnifiedAll (view crua).
  // Correção mínima: a análise individual usar o `unified` do hook, ou a view mapear RECEIVED_IN_CASH/DUNNING_RECEIVED -> 'pago'.
  it.fails("BUG: análise individual (aggregateByCliente sobre a view crua) perde a baixa em dinheiro", () => {
    const c = CH({ status: "RECEIVED_IN_CASH", value: 1000, due_date: "2026-08-10", payment_date: "2026-08-05", customer_name: "MARIA SOUZA" });
    const [l] = aggregateByCliente(viewUnificada([], [c]) as unknown as FinRow[], {}, { start: dt("2026-01-01"), end: dt("2026-12-31") });
    expect(l.recebido).toBe(1000);
  });
});
/* ===================================================================== */
/*  (3) Cliente paga Pix em outra conta ANTES de dar baixa                */
/* ===================================================================== */
describe("(3) Pix em outra conta antes da baixa", () => {
  const base = () => CH({ status: "OVERDUE", value: 1500, due_date: "2026-11-05", customer_name: "JOAO LIMA", description: "Mensalidade nov/26" });
  const N: [string, string] = ["2026-11-01", "2026-11-30"];

  it("A) sem baixa: todas as telas mostram R$ 1.500 em atraso e 0 recebido (o sistema não tem como saber do Pix)", () => {
    const c = base();
    const u = montar([espelho(c)], [c]);
    const t = telas(u, ...N);
    todasMostram(t.q, "recebido", 0);
    todasMostram(t.q, "inadimplencia", 1500);
    expect(classificarCobrancaAsaas(c.status, c.due_date, "2026-11-26")).toBe("atrasada");
    expect(t.inadRows[0].diasAtraso).toBe(21);
  });

  it("B) baixa hoje (26/11) com data do Pix 20/11: entra em novembro na data do Pix e sai da inadimplência em todas as telas", () => {
    const c = { ...base(), status: "RECEIVED_IN_CASH", payment_date: "2026-11-20", client_payment_date: "2026-11-20" };
    const u = montar([espelho(c)], [c]);
    const t = telas(u, ...N);
    todasMostram(t.q, "recebido", 1500);
    todasMostram(t.q, "inadimplencia", 0);
    expect(u[0].data_pagamento).toBe("2026-11-20");
  });

  it("C) Pix foi em 31/10 e a baixa só em 26/11: a receita é de OUTUBRO (regime de caixa) e novembro fica 0", () => {
    const c = { ...base(), status: "RECEIVED_IN_CASH", payment_date: "2026-10-31", client_payment_date: "2026-10-31" };
    const u = montar([espelho(c)], [c]);
    todasMostram(telas(u, "2026-10-01", "2026-10-31").q, "recebido", 1500);
    todasMostram(telas(u, ...N).q, "recebido", 0);
    // consequência para a contadora: outubro (já fechado) muda retroativamente — não há aviso na tela
  });

  it("D) espelho local marcado 'recebido' (baixa manual com Pix) mas o Asaas ainda OVERDUE: a baixa local vale, igual em todas as telas", () => {
    const c = base();
    const u = montar([espelho(c, { status: "recebido", data_pagamento: "2026-11-20" })], [c]);
    const t = telas(u, ...N);
    todasMostram(t.q, "recebido", 1500);
    todasMostram(t.q, "inadimplencia", 0);
  });

  it("E) mesma situação com lançamento MANUAL (sem Asaas): pendente vencido = inadimplente; ao baixar com data retroativa some em todas as telas", () => {
    const l = L({ cliente_nome: "JOAO LIMA", valor: 1500, data_vencimento: "2026-11-05", descricao: "Mensalidade nov/26" });
    todasMostram(telas(montar([l], []), ...N).q, "inadimplencia", 1500);
    const baixado = { ...l, status: "recebido", data_pagamento: "2026-11-20" };
    const t = telas(montar([baixado], []), ...N);
    todasMostram(t.q, "inadimplencia", 0);
    todasMostram(t.q, "recebido", 1500);
  });
});

/* ===================================================================== */
/*  (4) Custas adiantadas + reembolso do cliente                          */
/* ===================================================================== */
describe("(4) custas R$ 800 adiantadas (reembolsáveis) e reembolso do cliente", () => {
  const N: [string, string] = ["2026-11-01", "2026-11-30"];
  const cenario = (reembolso: any = {}) => [
    L({ cliente_nome: "ANA", valor: 2000, status: "recebido", data_pagamento: "2026-11-05", categoria: "Honorários" }),                                     // única receita real
    L({ tipo: "despesa", cliente_nome: "PEDRO", valor: 800, status: "pago", data_pagamento: "2026-11-03", categoria: "Custas", reembolsavel: true, reembolsado_em: "2026-11-20T12:00:00Z", descricao: "Custas - PEDRO" }),
    L({ tipo: "despesa", cliente_nome: null, valor: 300, status: "pago", data_pagamento: "2026-11-04", categoria: "Internet", descricao: "Internet" }),       // despesa real do escritório
    L({ cliente_nome: "PEDRO", valor: 800, status: "recebido", data_pagamento: "2026-11-20", categoria: "Reembolso", descricao: "Reembolso de custas", ...reembolso }),
  ];

  it("faturamento 2.000, despesa 300, resultado 1.700 em TODAS as telas; as custas/reembolso aparecem só como repasse", () => {
    const t = telas(montar(cenario(), []), ...N);
    todasMostram(t.q, "recebido", 2000);
    todasMostram(t.q, "despesa", 300);
    todasMostram(t.q, "resultado", 1700);
    todasMostram(t.q, "repasseDespesa", 800);
    todasMostram(t.q, "repasseReceita", 800);
  });

  it("variações de como o reembolso é gravado (categoria 'Reembolso de custas', ou só o subtipo) continuam fora do faturamento", () => {
    for (const v of [{ categoria: "Reembolso de custas" }, { categoria: null, subtipo_receita: "reembolso_cliente" }]) {
      const t = telas(montar(cenario(v), []), ...N);
      todasMostram(t.q, "recebido", 2000);
      todasMostram(t.q, "resultado", 1700);
    }
  });

  it("DRE mensal e janelas fixas (ano/3m/6m) também não enxergam nenhuma das duas", () => {
    const u = montar(cenario(), []);
    const rows = u.map(unifiedToFinRow);
    const dre = computeDRE(rows, { start: dt("2026-11-01"), end: dt("2026-11-30") });
    expect(dre.evolucaoMensal).toHaveLength(1);
    expect(dre.evolucaoMensal[0]).toMatchObject({ receita: 2000, despesa: 300, lucro: 1700 });
    for (const j of janelasFaturamento("2026-11-26")) {
      expect(resumirPeriodo(rows, j.ini, j.fim)).toMatchObject({ receita: 2000, despesaEscritorio: 300, resultado: 1700, repasseDespesa: 800, repasseReceita: 800 });
    }
  });

  it("repasse já reembolsado não fica como 'a receber de volta'", () => {
    const rows = montar(cenario(), []).map(unifiedToFinRow);
    expect(repassesPendentes(rows)).toEqual({ valor: 0, qtd: 0 });
  });

  it("FIX: Contratos/Faturamento por Cliente soma o reembolso em 'contratado' e cria saldo fantasma de R$ 800", () => {
    // Contraexemplo mínimo: 1 receita 'Reembolso' R$ 800 recebida. Esperado: contratado 0, saldo 0.
    // Hoje: contratado 800 / recebido 0 / saldo 800 (aReceber 800), pois eventosContratados() não filtra isRepasseReceita
    // (faturamentoContratos.ts:71-72 e faturamentoContratosRapido.ts:~72) enquanto o loop de "recebido" filtra (:112 / :124).
    // Correção mínima: `&& !isRepasseReceita(r)` no filter de `receitas` das duas eventosContratados (e a mesma exclusão em atribuirLancamentos).
    const u = montar([L({ cliente_nome: "PEDRO", valor: 800, status: "recebido", data_pagamento: "2026-11-20", categoria: "Reembolso" })], []);
    const t = telas(u, ...N);
    expect(t.ct.kpis.contratado).toBe(0);
    expect(t.ct.kpis.saldo).toBe(0);
  });

  it("FIX: com contrato fixo de 12.000 já coberto, o reembolso de 800 estoura 'contratado' (12.800) — Rápido e original iguais", () => {
    const ls = [
      L({ cliente_nome: "MARIA SOUZA", valor: 12000, status: "recebido", data_pagamento: "2026-11-05", categoria: "Honorários" }),
      L({ cliente_nome: "MARIA SOUZA", valor: 800, status: "recebido", data_pagamento: "2026-11-20", categoria: "Reembolso" }),
    ];
    const t = telas(montar(ls, []), ...N, { contratos: [CONTRATO({ data_contrato: "2026-11-01" })] });
    expect(t.ct.kpis.contratado).toBe(12000);
  });

  it("FIX: Painel conta como 'cliente pagante' quem só reembolsou custas; Relatório Gerencial/Relatórios não", () => {
    // Contraexemplo mínimo: único recebimento do mês é um reembolso de 800 do PEDRO. Esperado: 0 clientes pagantes.
    // unified-transacoes.ts:~323 (`clientesSet` usa g.recebidos, sem tirar reembolso). Correção: usar recebidosFaturamento.
    const u = montar(cenario(), []);
    const t = telas(u, ...N);
    expect(t.ger.clientesPagantes).toBe(1);
    expect(t.rel.clientesPagantes).toBe(1);
    expect(t.kpi.qtdClientesPagantes).toBe(1);
  });

  describe("4b) o reembolso ainda NÃO foi pago e já venceu (cliente deve R$ 800 de custas)", () => {
    const pendente = () => [
      L({ tipo: "despesa", cliente_nome: "PEDRO", valor: 800, status: "pago", data_pagamento: "2026-11-03", categoria: "Custas", reembolsavel: true }),
      L({ cliente_nome: "PEDRO", valor: 800, status: "pendente", data_vencimento: "2026-11-15", categoria: "Reembolso", descricao: "Reembolso de custas" }),
    ];
    it("nenhuma tela soma isso ao faturamento ou ao resultado", () => {
      const t = telas(montar(pendente(), []), ...N);
      todasMostram(t.q, "recebido", 0);
      todasMostram(t.q, "resultado", 0);
    });
    it.fails("BUG: a dívida de R$ 800 tem de ser a MESMA em Painel, Inadimplência, Relatórios e Contratos (hoje Relatórios e Contratos escondem)", () => {
      // Painel e menu Inadimplência: 800 (isInadimplente não olha repasse). Relatórios (sumOverdue) e Contratos: 0.
      // Qualquer das duas decisões é defensável, mas a contadora vê R$ 800 num menu e 0 no outro.
      // Correção mínima: decidir — ou excluir repasse de isInadimplente (inadimplencia.ts:25), ou parar de excluir em Relatórios (:208-209) e Contratos (:112/:124).
      const t = telas(montar(pendente(), []), ...N);
      const valores = new Set(Object.values(t.q.inadimplencia));
      expect([...valores]).toHaveLength(1);
    });
    it("hoje (errado): reembolso vencido = 800 no Painel/Inadimplência e 0 em Relatórios/Contratos", () => {
      const q = telas(montar(pendente(), []), ...N).q.inadimplencia;
      expect(q.painel).toBe(800);
      expect(q.telaInadimplencia).toBe(800);
      expect(q.relatorios).toBe(0);
      expect(q.contratos).toBe(0);
    });
  });
});

/* ===================================================================== */
/*  (5) Boleto de 400 dias (ADVBox) x Asaas excluída x substituída       */
/* ===================================================================== */
describe("(5) dívida velha, cobrança excluída e cobrança substituída", () => {
  const J: [string, string] = ["2025-01-01", "2027-12-31"];
  const advbox = () => L({ origem: "advbox", advbox_transaction_id: "9001", cliente_nome: "ZE ANTUNES", valor: 700, data_vencimento: "2025-10-22", descricao: "Boleto honorários 2025", status: "atrasado" });
  const mundo = () => {
    const velha = CH({ asaas_id: "pay_old", status: "OVERDUE", value: 600, due_date: "2026-10-20", customer_name: "BIA", replaced_by_charge_id: "pay_new", description: "Mensalidade BIA" });
    const nova = CH({ asaas_id: "pay_new", status: "OVERDUE", value: 600, due_date: "2026-11-05", customer_name: "BIA", description: "Mensalidade BIA (2ª via)" });
    const excluidaViaAsaas = CH({ asaas_id: "pay_del", status: "DELETED", value: 5000, due_date: "2026-10-01", customer_name: "CAIO", description: "Honorários CAIO" });
    const excluidaIntranet = CH({ asaas_id: "pay_exc", status: "OVERDUE", value: 4000, due_date: "2026-09-01", customer_name: "DUDA", description: "Honorários DUDA" });
    const charges = [velha, nova, excluidaViaAsaas, excluidaIntranet];
    const lancs = [
      advbox(),
      espelho(velha),                                                   // espelho da substituída: pendente
      espelho(nova),
      espelho(excluidaViaAsaas, { status: "pendente", valor: 450 }),     // gatilho ainda não cancelou o espelho
      espelho(excluidaIntranet, { deleted_at: "2026-11-20T12:00:00Z" }), // excluída na Intranet: espelho com soft delete
    ];
    return { charges, lancs, excl: ["pay_exc"] };
  };

  it("inadimplência = 700 (ADVBox, 400 dias) + 600 (2ª via) = 1.300 em todas as telas; excluída e substituída não contam", () => {
    const m = mundo();
    const u = montar(m.lancs, m.charges, m.excl);
    const t = telas(u, ...J);
    todasMostram(t.q, "inadimplencia", 1300, ["painel", "totalInadimplencia", "telaInadimplencia", "faixaTodos", "grupos", "relatorios", "gerencialAcumulada", "contratos", "contratosRapido"]);
    expect(t.kpi.qtdInadimplencia).toBe(2);
    expect(diasDeAtraso("2025-10-22", "2026-11-26")).toBe(400);
    expect(t.faixas.find((f) => f.k === "90+")).toMatchObject({ qtd: 1, total: 700 });
    expect(t.faixas.find((f) => f.k === "0-30")).toMatchObject({ qtd: 1, total: 600 });
    todasMostram(t.q, "recebido", 0);
    expect(u.some((x) => ["pay_old", "pay_del", "pay_exc"].includes(String(x.asaas_charge_id)) && x.status !== "cancelado")).toBe(false);
  });

  it("Boletos & Cobranças: excluída = 'morta'; a substituída ainda é 'atrasada' no Asaas (a tela precisa filtrar replaced_by_charge_id)", () => {
    expect(classificarCobrancaAsaas("DELETED", "2026-10-01", "2026-11-26")).toBe("morta");
    expect(classificarCobrancaAsaas("OVERDUE", "2026-10-20", "2026-11-26")).toBe("atrasada");
  });

  it("a dívida de 400 dias é do Painel/Inadimplência (acumulado) mas NÃO aparece no 'Em atraso' de Relatórios em 1 ano nem no 30d (escopo por período)", () => {
    const m = mundo();
    const u = montar(m.lancs, m.charges, m.excl);
    expect(relatoriosFinanceiros(u, "2025-11-26", "2026-11-26", "2026-11-26").atraso).toBe(600); // janela de "1 ano"
    expect(relatoriosFinanceiros(u, "2026-10-28", "2026-11-26", "2026-11-26").atraso).toBe(600); // janela "30d"
    expect(computeKpisFromGroups(computeGroups(u, "2026-11-01", "2026-11-30"), "2026-11-26").totalInadimplencia).toBe(1300);
  });

  it("espelho defasado de cobrança excluída não revive a dívida", () => {
    const m = mundo();
    const u = montar(m.lancs, m.charges, m.excl);
    expect(u.find((x) => x.asaas_charge_id === "pay_del")?.status).toBe("cancelado");
  });

  it.fails("BUG: se a cobrança é excluída na Intranet mas o espelho NÃO recebeu soft delete (ex.: criado depois pelo gatilho), a dívida volta", () => {
    // Defesa em profundidade (baixa probabilidade): fin_sync_exclusions filtra a COBRANÇA antes do builder, então um espelho que
    // escapou do soft delete (falha parcial em useLancamentoActions.remove / RLS 0 linhas) perde o "Asaas é a verdade" e vira 'pendente' vencido.
    // O gatilho trg_fin_lancamentos_block_suppressed (BEFORE INSERT) impede recriação pelo sync, mas não limpa um espelho já existente.
    // Correção mínima: em buildUnifiedTransacoes, descartar internals cujo asaas_charge_id está em fin_sync_exclusions (passar o Set do hook).
    const c = CH({ asaas_id: "pay_x", status: "OVERDUE", value: 4000, due_date: "2026-09-01", customer_name: "DUDA" });
    const u = montar([espelho(c)], [c], ["pay_x"]);
    expect(totalInadimplencia(u, "2026-11-26").valor).toBe(0);
  });
  it("hoje (errado): espelho não deletado de cobrança excluída volta como dívida de 4.000", () => {
    const c = CH({ asaas_id: "pay_x", status: "OVERDUE", value: 4000, due_date: "2026-09-01", customer_name: "DUDA" });
    expect(totalInadimplencia(montar([espelho(c)], [c], ["pay_x"]), "2026-11-26").valor).toBe(4000);
  });
});

/* ===================================================================== */
/*  (6) A mesma mensalidade R$ 500 no ADVBox e no Asaas                   */
/* ===================================================================== */
describe("(6) mensalidade de R$ 500 registrada no ADVBox E no Asaas", () => {
  const N: [string, string] = ["2026-11-01", "2026-11-30"];
  const asaas = (o: any = {}) => CH({ status: "PENDING", value: 500, due_date: "2026-11-10", customer_name: "ANA PAULA", description: "Mensalidade nov/26", ...o });
  const adv = (o: any = {}) => L({ origem: "advbox", advbox_transaction_id: "7001", cliente_nome: "ANA PAULA", valor: 500, data_vencimento: "2026-11-10", descricao: "Mensalidade nov/26", ...o });

  it("6a) mesma descrição, ambos em aberto: conta uma vez só (500 vencida) em todas as telas", () => {
    const c = asaas();
    const t = telas(montar([espelho(c), adv()], [c]), ...N);
    todasMostram(t.q, "inadimplencia", 500);
  });

  it("6b) mesma descrição, ambos pagos (datas diferentes): conta uma vez só (500)", () => {
    const c = asaas({ status: "RECEIVED", payment_date: "2026-11-10" });
    const t = telas(montar([espelho(c), adv({ status: "recebido", data_pagamento: "2026-11-12" })], [c]), ...N);
    todasMostram(t.q, "recebido", 500);
  });

  it.fails("BUG: 6c) descrições diferentes (como cada sistema grava) -> a mensalidade vira duas, faturamento 1.000", () => {
    // Contraexemplo mínimo: Asaas 'Mensalidade nov/26' (RECEIVED 10/11) + ADVBox 'Honorários - Mensalidade' (pago 10/11), mesmo cliente/valor/vencimento.
    // Esperado: recebido 500. Hoje: 1.000 (Painel, Faturamento, DRE, Relatórios e Contratos todos dobram).
    // unified-transacoes.ts:~213 (`tail = |desc` entra SEMPRE na chave) e faturamentoPeriodos.ts:~105 (mesma regra).
    // Correção mínima: entre uma linha COM asaas_charge_id e uma linha ADVBox SEM vínculo (advbox_transaction_id, sem asaas), a chave
    // ignora a descrição (cliente+valor+vencimento); manuais continuam intocados.
    const c = asaas({ status: "RECEIVED", payment_date: "2026-11-10" });
    const t = telas(montar([espelho(c), adv({ descricao: "Honorários - Mensalidade", status: "recebido", data_pagamento: "2026-11-10" })], [c]), ...N);
    todasMostram(t.q, "recebido", 500);
  });
  it("hoje (errado): descrições diferentes -> faturamento 1.000 em Painel, Faturamento, DRE, Relatórios", () => {
    const c = asaas({ status: "RECEIVED", payment_date: "2026-11-10" });
    const t = telas(montar([espelho(c), adv({ descricao: "Honorários - Mensalidade", status: "recebido", data_pagamento: "2026-11-10" })], [c]), ...N);
    expect(t.q.recebido).toMatchObject({ painel: 1000, faturamento: 1000, dre: 1000, relatorios: 1000, contratos: 1000 });
  });

  it.fails("BUG: 6d) descrições diferentes, ambas em aberto -> inadimplência dobra (1.000)", () => {
    const c = asaas();
    const t = telas(montar([espelho(c), adv({ descricao: "Honorários - Mensalidade" })], [c]), ...N);
    expect(t.q.inadimplencia.painel).toBe(500);
  });

  it("FIX: 6e) Asaas em aberto (cliente pagou Pix, baixa só no ADVBox), mesma descrição: o dedupe mantém o ABERTO e descarta o PAGO", () => {
    // Esperado: recebido 500 / inadimplência 0 (o fato pago vence). Hoje: recebido 0 / inadimplência 500.
    // unified-transacoes.ts:~190-200: a prioridade de origem (Asaas > ADVBox) vem ANTES da regra 'pago vence aberto'.
    // Correção mínima: inverter — entre duplicatas de mesma identidade, pago antes de origem (e herdar links do Asaas).
    const c = asaas({ status: "OVERDUE" });
    const u = montar([espelho(c), adv({ status: "recebido", data_pagamento: "2026-11-09" })], [c]);
    const t = telas(u, ...N);
    expect(t.q.recebido.faturamento).toBe(500);
    expect(t.q.inadimplencia.painel).toBe(0);
  });
});

/* ===================================================================== */
/*  (7) Virada de mês, relógio 30/11 23:30 America/Fortaleza              */
/* ===================================================================== */
describe("(7) virada de mês (30/11 23:30 em Fortaleza = 01/12 02:30 UTC)", () => {
  const T2330 = "2026-12-01T02:30:00Z";
  const T0030 = "2026-12-01T03:30:00Z"; // 01/12 00:30 em Fortaleza
  const NOV: [string, string] = ["2026-11-01", "2026-11-30"];
  const DEZ: [string, string] = ["2026-12-01", "2026-12-31"];
  const p30 = () => L({ cliente_nome: "ANA", valor: 1000, status: "recebido", data_pagamento: "2026-11-30", created_at: T2330, descricao: "Honorários 30/11" });
  const p01 = () => L({ cliente_nome: "BIA", valor: 700, status: "recebido", data_pagamento: "2026-12-01", created_at: "2026-12-01T03:20:00Z", descricao: "Honorários 01/12" });

  it("todos os módulos concordam que hoje é 30/11 (e não 01/12 UTC)", () => {
    setRelogio(T2330);
    expect(hojeFortaleza()).toBe("2026-11-30");
    expect(todayISO()).toBe("2026-11-30");
    expect(hojeFortalezaParcelas()).toBe("2026-11-30");
    expect(new Date().toISOString().slice(0, 10)).toBe("2026-12-01"); // o relógio UTC já virou: quem usar toISOString erra o dia
  });

  it("pagamento de 30/11 fica em novembro e o de 01/12 em dezembro, em todas as telas, nos dois instantes", () => {
    for (const agora of [T2330, T0030]) {
      setRelogio(agora);
      const ls = agora === T2330 ? [p30()] : [p30(), p01()];
      const u = montar(ls, []);
      todasMostram(telas(u, ...NOV).q, "recebido", 1000);
      todasMostram(telas(u, ...DEZ).q, "recebido", agora === T2330 ? 0 : 700);
      const dre = computeDRE(u.map(unifiedToFinRow), { start: dt("2026-11-01"), end: dt("2026-12-31") });
      expect(dre.evolucaoMensal.map((m) => [m.mesISO, m.receita])).toEqual([["2026-11", 1000], ["2026-12", agora === T2330 ? 0 : 700]]);
    }
  });

  it("janelas fixas: 'últimos 3 meses' a 30/11 23:30 vai de 01/09 a 30/11 e não pega dezembro; à 00:30 de 01/12 já pega", () => {
    setRelogio(T2330);
    const j = janelasFaturamento(hojeFortaleza()).find((x) => x.chave === "m3")!;
    expect([j.ini, j.fim]).toEqual(["2026-09-01", "2026-11-30"]);
    setRelogio(T0030);
    const j2 = janelasFaturamento(hojeFortaleza()).find((x) => x.chave === "m3")!;
    expect([j2.ini, j2.fim]).toEqual(["2026-10-01", "2026-12-31"]);
    expect(resumirPeriodo(montar([p30(), p01()], []).map(unifiedToFinRow), j2.ini, j2.fim).receita).toBe(1700);
  });

  it("vencimento hoje (30/11) ainda NÃO é inadimplência às 23:30; vira à 00:30 de 01/12; vencido 29/11 já é", () => {
    const ls = [L({ cliente_nome: "ANA", valor: 500, data_vencimento: "2026-11-30" }), L({ cliente_nome: "BIA", valor: 300, data_vencimento: "2026-11-29" })];
    const cobr = CH({ status: "PENDING", value: 400, due_date: "2026-11-30", customer_name: "CAIO" });
    const mk = () => montar([...ls, espelho(cobr)], [cobr]);
    setRelogio(T2330);
    let t = telas(mk(), "2026-11-01", "2026-12-31");
    todasMostram(t.q, "inadimplencia", 300);
    expect(classificarCobrancaAsaas("PENDING", "2026-11-30", hojeFortaleza())).toBe("pendente");
    setRelogio(T0030);
    t = telas(mk(), "2026-11-01", "2026-12-31");
    todasMostram(t.q, "inadimplencia", 1200);
    expect(classificarCobrancaAsaas("PENDING", "2026-11-30", hojeFortaleza())).toBe("atrasada");
  });

  it("FIX: cobrança criada às 23:30 de 30/11 (created_at em UTC = 01/12) cai no 'Boletos do mês' de DEZEMBRO", () => {
    // Contraexemplo mínimo: asaas_charges.created_at = '2026-12-01T02:30:00Z' (30/11 23:30 BRT); computeGroups(nov).boletosMes deveria ter 1.
    // unified-transacoes.ts:~134 e ~164: data_lancamento = String(created_at).slice(0,10) -> data UTC.
    // Correção mínima: converter o timestamp para a data de Fortaleza (new Date(x) formatado em America/Fortaleza) antes de cortar.
    setRelogio(T2330);
    const c = CH({ status: "PENDING", value: 500, due_date: "2026-12-10", created_at: T2330, customer_name: "ANA" });
    const u = montar([], [c]);
    expect(computeKpisFromGroups(computeGroups(u, ...NOV), "2026-11-30").qtdBoletos).toBe(1);
  });

  it.fails("BUG: o gatilho do espelho usa CURRENT_DATE (UTC do servidor) quando a cobrança paga vem sem payment_date: pagamento das 23:30 vai para dezembro", () => {
    // Contraexemplo mínimo: charge RECEIVED sem payment_date/client_payment_date às 30/11 23:30 BRT -> espelho data_pagamento = 2026-12-01
    // e o builder usa essa data (faturamento de dezembro). Está em supabase/migrations/20260810202417 (sync_asaas_charge_to_fin_lancamento).
    // Correção mínima: (now() AT TIME ZONE 'America/Fortaleza')::date no lugar de CURRENT_DATE.
    const dir = "supabase/migrations";
    const arquivos = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    const ultima = arquivos.filter((f) => /CREATE OR REPLACE FUNCTION public\.sync_asaas_charge_to_fin_lancamento/i.test(readFileSync(`${dir}/${f}`, "utf8"))).pop()!;
    const sql = readFileSync(`${dir}/${ultima}`, "utf8");
    const corpo = sql.slice(sql.search(/CREATE OR REPLACE FUNCTION public\.sync_asaas_charge_to_fin_lancamento/i));
    expect(/CURRENT_DATE/i.test(corpo)).toBe(false);
  });

  // Em Fortaleza o fuso local do runner é UTC: esta é a verificação da tela legada que usa o relógio do NAVEGADOR.
  const tzLocalDifere = format(new Date("2026-12-01T02:30:00Z"), "yyyy-MM-dd") !== "2026-11-30";
  it("FIX: aggregateByCliente (análise individual) usa o relógio local do navegador, não Fortaleza: vence hoje 30/11 e já conta como atraso", () => {
    // Contraexemplo mínimo: parcela de 500 com vencimento 30/11, pendente, relógio 30/11 23:30 em Fortaleza, navegador em UTC (ou viajando).
    // Esperado emAtraso 0 (aReceber 500). faturamentoCliente.ts:121 `format(new Date(), "yyyy-MM-dd")`. Correção: hojeFortaleza().
    setRelogio(T2330);
    const r: FinRow = { id: "x", tipo: "receita", valor: 500, data_vencimento: "2026-11-30", data_pagamento: null, status: "pendente", categoria: null, cliente_nome: "ANA", descricao: "x", origem: "manual", fonte: "lancamento", centro_custo_id: null };
    const [l] = aggregateByCliente([r], {}, { start: dt("2026-11-01"), end: dt("2026-12-31") });
    expect(l.emAtraso).toBe(0);
  });
});

/* ===================================================================== */
/*  (8) Estorno de pagamento já contado                                   */
/* ===================================================================== */
describe("(8) estorno (REFUNDED com payment_date) de pagamento já contado", () => {
  const TD: [string, string] = ["2026-01-01", "2026-12-31"];
  const OUT: [string, string] = ["2026-10-01", "2026-10-31"];
  const estornada = () => CH({ status: "REFUNDED", value: 2000, due_date: "2026-10-10", payment_date: "2026-10-15", client_payment_date: "2026-10-15", customer_name: "LIA", description: "Honorários LIA" });

  for (const modo of ["espelho cancelado (gatilho em dia)", "espelho ainda 'recebido' (defasado)", "sem espelho (view crua diz 'cancelado')"]) {
    it(`${modo}: não é receita, não é dívida, em nenhuma tela`, () => {
      const c = estornada();
      const lancs = modo.startsWith("espelho cancelado") ? [espelho(c)] : modo.startsWith("espelho ainda") ? [espelho(c, { status: "recebido", data_pagamento: "2026-10-15" })] : [];
      const u = montar(lancs, [c]);
      const t = telas(u, ...TD);
      todasMostram(t.q, "recebido", 0);
      todasMostram(t.q, "inadimplencia", 0);
      todasMostram(t.q, "aVencer", 0);
      expect(t.ct.kpis.contratado).toBe(0);
      expect(classificarCobrancaAsaas(c.status, c.due_date, "2026-11-26")).toBe("morta");
    });
  }

  it("estados intermediários de estorno (REFUND_REQUESTED / REFUND_IN_PROGRESS) também saem do faturamento e da inadimplência", () => {
    for (const s of ["REFUND_REQUESTED", "REFUND_IN_PROGRESS"]) {
      const c = { ...estornada(), status: s };
      const u = montar([espelho(c)], [c]); // espelho do gatilho fica 'pendente' para esses status
      const t = telas(u, ...TD);
      todasMostram(t.q, "recebido", 0);
      todasMostram(t.q, "inadimplencia", 0);
    }
  });

  it("lançamento manual/ADVBox 'estornado' com data_pagamento idem", () => {
    const l = L({ cliente_nome: "LIA", valor: 2000, status: "estornado", data_pagamento: "2026-10-15" });
    const t = telas(montar([l], []), ...TD);
    todasMostram(t.q, "recebido", 0);
    todasMostram(t.q, "inadimplencia", 0);
  });

  it("DOCUMENTA (decisão contábil): o estorno apaga a receita do mês em que ela entrou (outubro) em vez de lançar saída em novembro", () => {
    // Regime de caixa puro: outubro +2.000 (já fechado) e novembro -2.000 (devolução). Hoje: outubro 0 e novembro 0 (o total fecha igual).
    // Só muda o fechamento de OUTUBRO, retroativamente. A cobrança não guarda a data do estorno (só o status), então não há como lançar em novembro
    // sem ler raw_payload.refunds[].dateCreated. Correção mínima se a contadora quiser: guardar refund_date e tratar como saída no mês do estorno.
    const c = estornada();
    const u = montar([espelho(c)], [c]);
    expect(telas(u, ...OUT).q.recebido.faturamento).toBe(0);
    expect(telas(u, ...TD).q.recebido.faturamento).toBe(0);
  });

  it("outro pagamento do mesmo cliente no mês não é afetado pelo estorno", () => {
    const c = estornada();
    const ok = L({ cliente_nome: "LIA", valor: 300, status: "recebido", data_pagamento: "2026-10-20" });
    todasMostram(telas(montar([espelho(c), ok], [c]), ...OUT).q, "recebido", 300);
  });
});

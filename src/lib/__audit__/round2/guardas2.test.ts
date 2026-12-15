/**
 * ROUND 2 / TAREFA 3 — GUARDAS PARA "EM 6 MESES QUANDO ALGUÉM MEXER AQUI".
 *
 * guardas.test.ts + reconciliacao.fuzz.test.ts pegam as regressões que JÁ aconteceram. Este arquivo pega as CLASSES que eles não enxergam:
 *
 *  LACUNAS DA GUARDA 1 (guardas.test.ts)                                       COBERTURA AQUI
 *  - só varre 4 pastas: src/pages/advbox/AdvboxTransacoes.tsx lê a view e       LEITURA_DIRETA_FIN varre src/** inteiro (+ fin_lancamentos,
 *    asaas_charges direto e tem CÓPIAS de mapAsaasStatus/normalizeStatus —        crases/REST) e DEFS conta cópias de helpers em todo src.
 *    invisível para a guarda.
 *  - só vê .from("literal") de 2 tabelas (fin_lancamentos, `.from(`tpl`)`, REST)   idem.
 *  - allowlist com FOLGA: corrigir 1 ocorrência LEGACY sem baixar a contagem       aqui a comparação é por IGUALDADE (ratchet nos dois sentidos).
 *    deixa um bug NOVO passar no mesmo arquivo.
 *  - não vê "tela que soma valor com filtro próprio" nem status interno literal    SOMA_PROPRIA, STATUS_INTERNO_LITERAL, TELA_FIN_SEM_FONTE_UNICA.
 *  - "hoje" só é pego em toISOString().slice; new Date()/startOfMonth(new Date())   HOJE_NEW_DATE + FORTALEZA_IMPL + varredura das edge functions
 *    /getMonth() e as edge functions (UTC) passam batido                           financeiras (EDGE_HOJE_UTC) + varredura de relógio (G5).
 *  - listas de status do Asaas duplicadas em src E em supabase/functions          G2/G3: teste de FONTE ÚNICA (comportamental) + varredura das listas.
 *    (Deno não importa de src) divergem sem ninguém ver.
 *  LACUNAS DO FUZZ (reconciliacao.fuzz.test.ts)
 *  - testa o TS contra um ESPELHO em TS do SQL (simulateView): se a migration muda   G4: contrato SQL<->TS (CHECK de status, mapeamento de status da view,
 *    o mapeamento de status/colunas da view, o fuzz continua verde.                   colunas que o TS lê, fingerprint do mapeamento).
 *  - relógio fixo em 26/11/2026: não varre virada de mês/ano, 29/02, 21h-24h           G5: 500 instantes (inclui as bordas) em todas as implementações de "hoje".
 *    Fortaleza (já é dia seguinte em UTC).
 *  - não cobre Visão por Cliente/Relatório Gerencial/contratos nem estados parciais     (fora de escopo aqui; ver carga.smoke e chaos.test)
 *    de carregamento.
 *
 * Quando um ratchet falhar: se a ocorrência NOVA é legítima, atualize o snapshot (AUDIT_DUMP=1 imprime o JSON atual) COM motivo; se você CORRIGIU um
 * legado, REDUZA o snapshot — assim a correção fica travada.
 * `it.fails('BUG: …')` = divergência real confirmada (passa enquanto existir).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { aplicar, edgeFunctionFiles, read, REPO, srcFiles, type SrcFile } from "./guardas2.scan";
import { DEFS_NOMES, EDGE_FIN, RULES2, definicoes, edgeHojeUtc } from "./guardas2.rules";
import { mapAsaasStatus, normalizeStatus, STATUS_BADGE } from "@/lib/unified-transacoes";
import { resumirPeriodo } from "@/lib/faturamentoPeriodos";
import { aggregateByCliente, computeDRE, rangeFor } from "@/lib/faturamentoCliente";
import { aggregateComContratos, todayISO } from "@/lib/faturamentoContratos";
import { ASAAS_MORTOS, ASAAS_PAGOS, classificarCobrancaAsaas, hojeFortaleza } from "@/lib/inadimplencia";
import { hojeFortaleza as hojeFortalezaParcelas } from "@/lib/parcelas";
import { janelasFaturamento } from "@/lib/faturamentoPeriodos";

const DUMP = !!process.env.AUDIT_DUMP;
type Snap = Record<string, number>;

/* ===================================================================================== */
/*  SNAPSHOTS (estado em bfdab07 + árvore de trabalho). Gerados por varredura; ver cabeçalho.   */
/* ===================================================================================== */
const SNAP: Record<string, Snap> = {
 "EDGE_HOJE_UTC": {
  "supabase/functions/asaas-collection-cron/index.ts": 1,
  "supabase/functions/asaas-sync-charges/index.ts": 4,
  "supabase/functions/asaas-sync-engine/index.ts": 1,
  "supabase/functions/asaas-sync-overdue/index.ts": 1,
  "supabase/functions/asaas-update-charge/index.ts": 2,
  "supabase/functions/asaas-webhook/index.ts": 3,
  "supabase/functions/check-mensalidade-atrasada/index.ts": 3,
  "supabase/functions/fin-reconciliar-status/index.ts": 1,
  "supabase/functions/import-financeiro-pdf/index.ts": 1,
  "supabase/functions/sync-advbox-financial/index.ts": 2
 },
 "FORTALEZA_IMPL": {
  "src/components/financeiro/BaixaManualDialog.tsx": 1,
  "src/lib/asaas-parcela.ts": 1,
  "src/lib/faturamentoContratos.ts": 1,
  "src/lib/formularios/documentosKit.ts": 1,
  "src/lib/inadimplencia.ts": 1,
  "src/lib/parcelas.ts": 1,
  "src/lib/unified-transacoes.ts": 1,
  "src/lib/whatsapp-signature.ts": 1,
  "src/pages/comercial/CrmPipelinePage.tsx": 1,
  "src/pages/ia/CadastrosSemanais.tsx": 1
 },
 "HOJE_NEW_DATE": {
  "src/pages/advbox/AdvboxTransacoes.tsx": 4,
  "src/pages/financeiro/ContasPagar.tsx": 1,
  "src/pages/financeiro/ContasReceber.tsx": 1,
  "src/pages/financeiro/CustasDespesas.tsx": 2,
  "src/pages/financeiro/FluxoCaixa.tsx": 1,
  "src/pages/financeiro/GestaoCobrancas.tsx": 1,
  "src/pages/financeiro/Inadimplencia.tsx": 1,
  "src/pages/financeiro/LancamentoDespesas.tsx": 2,
  "src/pages/financeiro/PainelAdvbox.tsx": 1,
  "src/pages/financeiro/ProjecaoFluxo.tsx": 1,
  "src/pages/financeiro/TimeSheet.tsx": 2,
  "src/pages/financeiro/VisaoPorClientePage.tsx": 2
 },
 "LEITURA_DIRETA_FIN": {
  "src/components/financeiro/AsaasChargeActions.tsx": 1,
  "src/components/financeiro/painel/InadimplenciaTab.tsx": 1,
  "src/components/financeiro/painel/NovoLancamentoAdvboxDialog.tsx": 5,
  "src/components/sentencas/CumprimentoSentenca.tsx": 1,
  "src/hooks/useAdvboxCache.ts": 3,
  "src/hooks/useAdvboxLocal.ts": 1,
  "src/hooks/useAdvboxMappings.ts": 3,
  "src/hooks/useAsaasCharge.ts": 3,
  "src/hooks/useCustomerNameMaps.ts": 1,
  "src/hooks/useFinanceiroLocal.ts": 1,
  // Legítima: a exclusão confere no banco os números externos (ADVBox/Asaas) do lançamento antes de bloquear a volta.
  "src/hooks/useLancamentoActions.ts": 2,
  "src/hooks/usePainelAdvboxData.ts": 2,
  "src/hooks/useUnifiedTransacoes.ts": 1,
  "src/lib/faturamentoCliente.ts": 1,
  "src/lib/faturamentoContratos.ts": 1,
  "src/pages/advbox/AdvboxTransacoes.tsx": 2,
  "src/pages/financeiro/AuditoriaAdvbox.tsx": 1,
  "src/pages/financeiro/ContratosFinanceiro.tsx": 1,
  "src/pages/financeiro/FinanceiroLegado.tsx": 2,
  "src/pages/financeiro/FluxoCaixa.tsx": 1,
  "src/pages/financeiro/Inadimplencia.tsx": 1,
   // Notas Fiscais (redesenho): a busca de cobrança para emitir saiu de NotasFiscais.tsx para EmitirDialog.tsx;
   // DetalheNota.tsx faz só o lookup pontual da cobrança vinculada (não soma nada).
   "src/pages/financeiro/notas-fiscais/DetalheNota.tsx": 1,
   "src/pages/financeiro/notas-fiscais/EmitirDialog.tsx": 1,
  "src/pages/financeiro/PainelAdvbox.tsx": 1,
  "src/pages/financeiro/PrecatoriosRpv.tsx": 1,
  "src/pages/financeiro/TransacoesPage.tsx": 2
 },
 "SOMA_PROPRIA": {
  // Legítimas: Acordos Judiciais é um controle à parte (fin_acordos_judiciais), fora dos totais do escritório;
  // aqui só confere se a soma das parcelas digitadas fecha com o valor do acordo.
  "src/components/financeiro/AcordoJudicialDialog.tsx": 1,
  "src/components/financeiro/CarnePendenteDialog.tsx": 1,
  "src/components/financeiro/FinanceiroDashboardCharts.tsx": 1,
  "src/components/financeiro/painel/InadimplenciaTab.tsx": 3,
  "src/components/financeiro/painel/dashboard/ComposicaoDonut.tsx": 1,
  // Legítima: a Agenda só soma os vencimentos do dia clicado (acordos + lançamentos), não é um total do escritório.
  "src/pages/financeiro/AgendaFinanceiro.tsx": 1,
  "src/pages/financeiro/ContratosFinanceiro.tsx": 1,
  "src/pages/financeiro/CustasDespesas.tsx": 1,
  "src/pages/financeiro/FinanceiroLegado.tsx": 1,
  "src/pages/financeiro/FluxoCaixa.tsx": 3,
  "src/pages/financeiro/Inadimplencia.tsx": 1,
  "src/pages/financeiro/Lancamentos.tsx": 2,
  "src/pages/financeiro/LancamentosFinanceiros.tsx": 2,
  "src/pages/financeiro/NotasFiscais.tsx": 1,
  "src/pages/financeiro/ProjecaoFluxo.tsx": 2,
  "src/pages/financeiro/RelatorioGerencial.tsx": 6,
  "src/pages/financeiro/RelatoriosFinanceiros.tsx": 1,
  "src/pages/financeiro/TransacoesPage.tsx": 7
 },
 "STATUS_INTERNO_LITERAL": {
  "src/components/financeiro/AsaasChargeActions.tsx": 1,
  "src/components/financeiro/EditarLancamentoDialog.tsx": 3,
  "src/components/financeiro/FinanceiroDashboardCharts.tsx": 4,
  "src/components/financeiro/LancamentoRowActions.tsx": 1,
  "src/components/financeiro/PrecatorioManualDialog.tsx": 1,
  "src/components/financeiro/PrecatorioSheetEditDialog.tsx": 1,
  "src/components/financeiro/PrecatoriosSheetPanel.tsx": 3,
  "src/components/financeiro/painel/TransacoesTab.tsx": 1,
  "src/components/sentencas/CumprimentoSentenca.tsx": 1,
  "src/hooks/useAsaasCharge.ts": 1,
  // Legítima: a Agenda lista só o que está em aberto (pendente/atrasado), já normalizado pela fonte única.
  "src/lib/agendaFinanceira.ts": 2,
  "src/lib/mcp/tools/request-financial-operation.ts": 1,
  "src/pages/advbox/AdvboxTransacoes.tsx": 16,
  "src/pages/financeiro/CustasDespesas.tsx": 2,
  "src/pages/financeiro/FaturaDetalhe.tsx": 2,
  "src/pages/financeiro/Faturamento.tsx": 4,
  "src/pages/financeiro/Financeiro.tsx": 4,
  "src/pages/financeiro/FinanceiroLegado.tsx": 2,
  "src/pages/financeiro/GestaoCobrancas.tsx": 2,
  "src/pages/financeiro/LancamentoDespesas.tsx": 5,
  "src/pages/financeiro/Lancamentos.tsx": 4,
  "src/pages/financeiro/PainelAdvbox.tsx": 5,
  "src/pages/financeiro/PrecatoriosRpv.tsx": 1,
  "src/pages/financeiro/ProjecaoFluxo.tsx": 5,
  "src/pages/financeiro/RelatorioGerencial.tsx": 1,
  "src/pages/financeiro/RelatorioPorCliente.tsx": 2,
  "src/pages/financeiro/RelatoriosFinanceiros.tsx": 3,
  "src/pages/financeiro/TransacoesPage.tsx": 12,
  "src/pages/financeiro/VisaoPorClientePage.tsx": 4
 },
 "TELA_FIN_SEM_FONTE_UNICA": {
  "src/pages/financeiro/AuditoriaAdvbox.tsx": 1,
  // Legítima: Despesa pessoal é o controle PRIVADO de cada usuário (tabela fin_despesas_pessoais), de propósito
  // fora da fonte única do escritório — não pode entrar em nenhum total do escritório.
  "src/pages/financeiro/DespesasPessoais.tsx": 1,
  "src/pages/financeiro/FinanceiroLegado.tsx": 1,
  "src/pages/financeiro/FluxoCaixa.tsx": 1,
  "src/pages/financeiro/NotasFiscais.tsx": 1,
  "src/pages/financeiro/RelatorioPorCliente.tsx": 1
 }
};

const files = srcFiles();
const contar = (r: Record<string, { length: number }>) => Object.fromEntries(Object.entries(r).map(([f, h]) => [f, h.length]));
function compararRatchet(id: string, atual: Snap, esperado: Snap, dica: string) {
  const novas: string[] = [], folga: string[] = [];
  for (const [f, n] of Object.entries(atual)) if (n > (esperado[f] ?? 0)) novas.push(`${f}: ${esperado[f] ?? 0} -> ${n}`);
  for (const [f, n] of Object.entries(esperado)) if ((atual[f] ?? 0) < n) folga.push(`${f}: snapshot ${n} mas hoje só ${atual[f] ?? 0}${fs.existsSync(path.join(REPO, f)) ? "" : " (arquivo não existe mais)"}`);
  expect(novas, `${id}: ocorrência(s) NOVA(s). ${dica}\n${novas.join("\n")}\n(legítima? atualize SNAP.${id} com motivo)`).toEqual([]);
  expect(folga, `${id}: a allowlist tem FOLGA (você corrigiu algo? reduza o snapshot para travar o ganho)\n${folga.join("\n")}`).toEqual([]);
}

describe("G1. ratchets estáticos (src/** inteiro; igualdade nos dois sentidos)", () => {
  const achados = aplicar(RULES2, files);
  if (DUMP) it("DUMP", () => { console.log("AUDIT_DUMP " + JSON.stringify(Object.fromEntries(Object.entries(achados).map(([k, v]) => [k, contar(v)])), null, 1)); });
  for (const r of RULES2) it(`${r.id}: sem ocorrência nova e sem folga — ${r.descricao.slice(0, 90)}…`, () => compararRatchet(r.id, contar(achados[r.id]), SNAP[r.id], r.descricao));

  it("EDGE_HOJE_UTC: funções de borda financeiras calculando 'hoje' em UTC (vira amanhã após 21h em Fortaleza) — sem ocorrência nova nem folga", () => {
    const atual: Snap = {};
    for (const f of edgeFunctionFiles()) if (EDGE_FIN.test(f.rel)) { const h = edgeHojeUtc(f); if (h.length) atual[f.rel] = h.length; }
    compararRatchet("EDGE_HOJE_UTC", atual, SNAP.EDGE_HOJE_UTC, "use a data de Fortaleza (Intl.DateTimeFormat('en-CA',{timeZone:'America/Fortaleza'})) em supabase/functions/_shared");
  });

  it("DEFS: cada helper de regra de negócio (isPago, isCancel, hojeFortaleza, normalizeStatus, mapAsaasStatus…) tem o nº de CÓPIAS esperado em src", () => {
    const atual = definicoes(files);
    const esperado: Record<string, string[]> = SNAP_DEFS;
    const diff: string[] = [];
    for (const nome of new Set([...Object.keys(atual), ...Object.keys(esperado)])) {
      const a = [...(atual[nome] ?? [])].sort(), e = [...(esperado[nome] ?? [])].sort();
      if (JSON.stringify(a) !== JSON.stringify(e)) diff.push(`${nome}: esperado [${e.join(", ")}]\n      hoje     [${a.join(", ")}]`);
    }
    expect(diff, "cópia NOVA (ou removida) de helper de regra de negócio — unifique em src/lib ou atualize o snapshot\n" + diff.join("\n")).toEqual([]);
  });

  it("as regras 'mordem' (auto-teste): detectam o padrão ruim e aceitam o bom", () => {
    const f = (text: string, rel = "src/pages/financeiro/Nova.tsx"): SrcFile => ({ rel, text });
    const run = (id: string, text: string, rel?: string) => { const r = RULES2.find((x) => x.id === id)!; const ff = f(text, rel); return r.scope(ff) ? r.find(ff).length : -1; };
    // LEITURA_DIRETA_FIN
    expect(run("LEITURA_DIRETA_FIN", `supabase.from("fin_lancamentos").select("*").eq("tipo","receita")`, "src/pages/crm/X.tsx")).toBe(1);
    expect(run("LEITURA_DIRETA_FIN", `supabase.from("fin_lancamentos").insert(x).select()`, "src/pages/crm/X.tsx")).toBe(0);
    expect(run("LEITURA_DIRETA_FIN", `supabase.from("fin_view_unificada").select("*")`, "src/pages/dashboard/Y.tsx")).toBe(1);
    expect(run("LEITURA_DIRETA_FIN", "supabase.from(`fin_view_${x}`).select('*')", "src/pages/dashboard/Y.tsx")).toBe(1);
    expect(run("LEITURA_DIRETA_FIN", `fetch(url + "/rest/v1/asaas_charges?select=*")`, "src/pages/dashboard/Y.tsx")).toBe(1);
    expect(run("LEITURA_DIRETA_FIN", `supabase.from("clientes").select("*")`, "src/pages/dashboard/Y.tsx")).toBe(0);
    // SOMA_PROPRIA / STATUS_INTERNO_LITERAL
    expect(run("SOMA_PROPRIA", `import x from "@/hooks/useUnifiedTransacoes"; const t = u.filter(a=>a.ok).reduce((s, t) => s + t.valor, 0)`)).toBe(1);
    expect(run("SOMA_PROPRIA", `const t = u.reduce((s, t) => s + t.qtd, 0); // UnifiedTx`)).toBe(0);
    expect(run("STATUS_INTERNO_LITERAL", `UnifiedTx; if (t.status === "recebido") {}`)).toBe(1);
    expect(run("STATUS_INTERNO_LITERAL", `UnifiedTx; const pagos = ["pago", "recebido"];`)).toBe(1);
    expect(run("STATUS_INTERNO_LITERAL", `UnifiedTx; if (t.status === "aberto") {}`)).toBe(0);
    // HOJE_NEW_DATE / FORTALEZA_IMPL
    expect(run("HOJE_NEW_DATE", `UnifiedTx; const hoje = format(new Date(), "yyyy-MM-dd");`)).toBe(1);
    expect(run("HOJE_NEW_DATE", `UnifiedTx; const a = startOfMonth(new Date()); const m = new Date().getMonth();`)).toBe(2);
    expect(run("HOJE_NEW_DATE", `UnifiedTx; const h = hojeFortaleza(); const d = parseISO(h);`)).toBe(0);
    expect(run("FORTALEZA_IMPL", `const F = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" });`, "src/lib/outra.ts")).toBe(1);
    // TELA_FIN_SEM_FONTE_UNICA
    expect(run("TELA_FIN_SEM_FONTE_UNICA", `const q = useQuery(...); const x = "R$ " + v; supabase.from("a")`)).toBe(1);
    expect(run("TELA_FIN_SEM_FONTE_UNICA", `import { useUnifiedTransacoes } from "@/hooks/useUnifiedTransacoes"; const q = useQuery(...); "R$ "`)).toBe(0);
    // EDGE
    expect(edgeHojeUtc({ rel: "supabase/functions/asaas-x/index.ts", text: `const hoje = new Date().toISOString().slice(0, 10);` }).length).toBe(1);
    expect(EDGE_FIN.test("supabase/functions/asaas-webhook/index.ts")).toBe(true);
    expect(EDGE_FIN.test("supabase/functions/zapi-ai-respond/index.ts")).toBe(false);
    const defs = definicoes([f(`function isPago(s){} const isCancel = () => 1; export const hojeFortaleza = () => 1;`, "src/lib/x.ts")]);
    expect(Object.keys(defs).sort()).toEqual(["hojeFortaleza", "isCancel", "isPago"]);
    expect(DEFS_NOMES.flags).toContain("g");
  });
});
const SNAP_DEFS: Record<string, string[]> = {
 "extractParcela": [
  "src/components/financeiro/painel/dashboard/ProximosVencimentos.tsx",
  "src/lib/faturamentoPeriodos.ts",
  "src/lib/unified-transacoes.ts",
  "src/pages/financeiro/TransacoesPage.tsx"
 ],
 "hojeFortaleza": [
  "src/components/financeiro/BaixaManualDialog.tsx",
  "src/lib/asaas-parcela.ts",
  "src/lib/inadimplencia.ts",
  "src/lib/inssJudicial.ts",
  "src/lib/parcelas.ts"
 ],
 "isCancel": [
  "src/lib/faturamentoCliente.ts",
  "src/lib/faturamentoPeriodos.ts"
 ],
 "isCancelado": [
  "src/lib/faturamentoContratos.ts"
 ],
 "isPago": [
  "src/lib/faturamentoCliente.ts",
  "src/lib/faturamentoPeriodos.ts",
  "src/pages/financeiro/RelatorioGerencial.tsx"
 ],
 "isRecebido": [
  "src/lib/faturamentoContratos.ts"
 ],
 "mapAsaasStatus": [
  "src/lib/unified-transacoes.ts",
  "src/pages/advbox/AdvboxTransacoes.tsx"
 ],
 "normalizeClienteKey": [
  "src/lib/faturamentoPeriodos.ts",
  "src/lib/unified-transacoes.ts"
 ],
 "normalizeStatus": [
  "src/lib/unified-transacoes.ts",
  "src/pages/advbox/AdvboxTransacoes.tsx",
  "src/pages/financeiro/Lancamentos.tsx"
 ],
 "todayISO": [
  "src/components/financeiro/painel/NovoLancamentoAdvboxDialog.tsx",
  "src/lib/faturamentoContratos.ts"
 ]
};

/* ===================================================================================== */
/*  G2. FONTE ÚNICA DE STATUS — todas as calculadoras importadas, mesma resposta             */
/* ===================================================================================== */
const W = { start: new Date(2026, 10, 1), end: new Date(2026, 10, 30) };
const linha = (status: string) => ({ id: "r1", tipo: "receita", valor: 100, data_vencimento: "2026-11-10", data_pagamento: null, status, cliente_nome: "ANA", descricao: "x", categoria: null, origem: "manual", fonte: "lancamento", centro_custo_id: null }) as any;
type Classe = "PAGO" | "CANC" | "ABERTO";
/** Como CADA calculadora classifica uma receita com este status (sem data de pagamento; vencida em 10/11, hoje = 26/11). */
function classificacoes(s: string) {
  const n = normalizeStatus("receita", s);
  const unified: Classe = n === "recebido" || n === "pago" ? "PAGO" : n === "cancelado" ? "CANC" : "ABERTO";
  const periodos = resumirPeriodo([linha(s)], "2026-11-01", "2026-11-30").receita > 0 ? "PAGO" : "NAO_PAGO";
  const dre = computeDRE([linha(s)], W).receitaTotal > 0 ? "PAGO" : "NAO_PAGO";
  const cl = aggregateByCliente([linha(s)], {}, W);
  const cliente: Classe = cl.length === 0 ? "CANC" : cl[0].recebido > 0 ? "PAGO" : "ABERTO";
  const cc = aggregateComContratos([linha(s)], {}, [], [], { ...W, hoje: "2026-11-26" });
  const contratos: Classe = cc.linhas.length === 0 ? "CANC" : cc.linhas[0].recebido > 0 ? "PAGO" : "ABERTO";
  return { unified, periodos, dre, cliente, contratos };
}
const divergente = (s: string) => {
  const c = classificacoes(s);
  const pago = [c.unified === "PAGO", c.periodos === "PAGO", c.dre === "PAGO", c.cliente === "PAGO", c.contratos === "PAGO"];
  return new Set(pago).size > 1 || new Set([c.unified, c.cliente, c.contratos]).size > 1;
};
const CANONICOS = ["pendente", "recebido", "pago", "cancelado", "atrasado", "Recebido", "RECEBIDO", "Pago", "PAGO", "Cancelado", "ATRASADO", "Pendente"];
const VOCABULARIO = [
  ...CANONICOS, " pago ", "quitado", "Quitado", "liquidada", "concluido", "estornado", "estornada", "excluido", "vencido", "overdue", "received", "confirmed",
  "received_in_cash", "refunded", "cancelled", "canceled", "deleted", "paga", "recebida", "cancelada", "baixado", "RECEIVED", "PENDING", "OVERDUE", "DELETED", "REFUNDED", "CONFIRMED",
];
/** Palavras em que as 5 calculadoras DISCORDAM hoje (só é inofensivo enquanto o pipeline normaliza para os 5 status canônicos antes de calcular). */
const DIVERGENCIAS_CONHECIDAS = [" pago ", "quitado", "Quitado", "liquidada", "concluido", "estornada", "excluido", "received", "confirmed", "received_in_cash", "refunded", "cancelled", "canceled", "deleted", "paga", "recebida", "cancelada", "RECEIVED", "DELETED", "REFUNDED", "CONFIRMED"];

describe("G2. fonte única de STATUS: normalizeStatus × resumirPeriodo × computeDRE × aggregateByCliente × aggregateComContratos", () => {
  it("os 5 status canônicos (e suas caixas) são classificados IGUAL pelas 5 calculadoras", () => {
    for (const s of CANONICOS) expect(divergente(s), `${JSON.stringify(s)}: ${JSON.stringify(classificacoes(s))}`).toBe(false);
  });

  it("SNAPSHOT DE DIVERGÊNCIA: o conjunto de palavras em que as calculadoras discordam não muda sem alguém ver (adicionar um alias em UM lugar só quebra aqui)", () => {
    const hoje = VOCABULARIO.filter(divergente).sort();
    expect(hoje, "divergência de vocabulário MUDOU: unifique as listas (ideal: as calculadoras só aceitam o Status canônico) e atualize DIVERGENCIAS_CONHECIDAS").toEqual([...DIVERGENCIAS_CONHECIDAS].sort());
  });

  it.fails("BUG: ' pago ' (espaços) é PAGO em resumirPeriodo/contratos mas ABERTO em computeDRE/aggregateByCliente — DRE e Faturamento divergem em linhas CRUAS (ex.: fetchUnifiedAll)", () => {
    const c = classificacoes(" pago ");
    expect(new Set([c.periodos === "PAGO", c.dre === "PAGO", c.cliente === "PAGO", c.contratos === "PAGO"]).size).toBe(1);
  });

  it("todo ASAAS_PAGOS vira 'recebido' e todo ASAAS_MORTOS vira 'cancelado' em mapAsaasStatus; classificarCobrancaAsaas concorda (exceto OVERDUE futuro: BUG-8 no chaos.test)", () => {
    expect(ASAAS_PAGOS.filter((s) => ASAAS_MORTOS.includes(s))).toEqual([]);
    for (const s of ASAAS_PAGOS) { expect(mapAsaasStatus(s, "2026-01-01"), s).toBe("recebido"); expect(classificarCobrancaAsaas(s, "2026-01-01", "2026-11-26")).toBe("paga"); }
    for (const s of ASAAS_MORTOS) { expect(mapAsaasStatus(s, "2026-01-01"), s).toBe("cancelado"); expect(classificarCobrancaAsaas(s, "2026-01-01", "2026-11-26")).toBe("morta"); }
  });

  it("STATUS_BADGE cobre exatamente os 5 status canônicos (um status novo no tipo sem badge quebra aqui)", () => {
    expect(Object.keys(STATUS_BADGE).sort()).toEqual(["atrasado", "cancelado", "pago", "pendente", "recebido"]);
  });
});

/* ===================================================================================== */
/*  G3. LISTAS DE STATUS DO ASAAS duplicadas em src E supabase/functions                      */
/* ===================================================================================== */
const FAMILIA_PAGA = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH", "DUNNING_RECEIVED"]);
const FAMILIA_MORTA = new Set(ASAAS_MORTOS);
function listasDeStatus(fs_: SrcFile[]) {
  const out: { arq: string; tipo: "PAGA" | "MORTA"; tokens: string }[] = [];
  const re = /(?:\[|new Set\(\[|\()\s*((?:["'`][A-Z_]{4,}["'`]\s*,?\s*){2,})/g;
  for (const f of fs_) {
    let m: RegExpExecArray | null; re.lastIndex = 0;
    while ((m = re.exec(f.text))) {
      const toks = [...new Set([...m[1].matchAll(/["'`]([A-Z_]{4,})["'`]/g)].map((x) => x[1]))].sort();
      if (toks.length >= 2 && toks.every((t) => FAMILIA_PAGA.has(t))) out.push({ arq: f.rel, tipo: "PAGA", tokens: toks.join(",") });
      else if (toks.length >= 3 && toks.every((t) => FAMILIA_MORTA.has(t) || t === "CHARGEBACK")) out.push({ arq: f.rel, tipo: "MORTA", tokens: toks.join(",") });
    }
  }
  return out;
}
const PAGAS_CANON = [...ASAAS_PAGOS].sort().join(","), MORTAS_CANON = [...ASAAS_MORTOS].sort().join(",");
/** Listas divergentes JÁ existentes (legado). Cada linha = "arquivo | TIPO | tokens". Lista nova ou alterada falha. */
const LISTAS_LEGADO: string[] = [
 "src/components/financeiro/ParcelasCobrancaDialog.tsx | MORTA | CANCELLED,CHARGEBACK,CHARGEBACK_REQUESTED,DELETED,REFUNDED,REFUND_REQUESTED",
 "src/lib/asaas-parcela.ts | MORTA | CHARGEBACK,DELETED,REFUNDED,REFUND_REQUESTED,REPROVED",
 "src/lib/asaas-parcela.ts | PAGA | CONFIRMED,RECEIVED,RECEIVED_IN_CASH",
 "supabase/functions/_shared/asaas-cobranca.ts | MORTA | CHARGEBACK,DELETED,REFUNDED,REFUND_REQUESTED,REPROVED",
 "supabase/functions/_shared/asaas-cobranca.ts | PAGA | CONFIRMED,RECEIVED,RECEIVED_IN_CASH",
 "supabase/functions/_shared/nfse-regras.ts | PAGA | CONFIRMED,RECEIVED,RECEIVED_IN_CASH",
 "supabase/functions/asaas-carne-pendente/index.ts | MORTA | CANCELED,CHARGEBACK,CHARGEBACK_REQUESTED,DELETED,REFUNDED,REFUND_REQUESTED,REPROVED",
 "supabase/functions/asaas-carne-pendente/index.ts | PAGA | CONFIRMED,RECEIVED,RECEIVED_IN_CASH",
 "supabase/functions/asaas-create-charge/index.ts | MORTA | CANCELED,CANCELLED,CHARGEBACK,DELETED,REFUNDED",
 "supabase/functions/asaas-recover-charge/index.ts | MORTA | CANCELED,CANCELLED,DELETED,REFUNDED,REPROVED",
 "supabase/functions/asaas-sync-all-charges/index.ts | PAGA | CONFIRMED,RECEIVED,RECEIVED_IN_CASH",
 "supabase/functions/asaas-sync-charges/index.ts | PAGA | CONFIRMED,RECEIVED,RECEIVED_IN_CASH",
 "supabase/functions/asaas-sync-overdue/index.ts | PAGA | CONFIRMED,RECEIVED,RECEIVED_IN_CASH",
 "supabase/functions/asaas-webhook/index.ts | MORTA | CHARGEBACK,DELETED,REFUNDED,REPROVED",
 "supabase/functions/asaas-webhook/index.ts | PAGA | CONFIRMED,RECEIVED,RECEIVED_IN_CASH"
];

describe("G3. listas de status do Asaas fora da fonte única (ASAAS_PAGOS / ASAAS_MORTOS de src/lib/inadimplencia.ts)", () => {
  const todas = listasDeStatus([...files, ...edgeFunctionFiles()]);
  const divergentes = todas.filter((l) => l.tokens !== (l.tipo === "PAGA" ? PAGAS_CANON : MORTAS_CANON)).map((l) => `${l.arq} | ${l.tipo} | ${l.tokens}`);

  if (DUMP) it("DUMP", () => { console.log("AUDIT_DUMP_LISTAS " + JSON.stringify([...new Set(divergentes)].sort(), null, 1)); });

  it("nenhuma lista de status 'pago'/'morto' NOVA ou ALTERADA diferente da canônica (as 8 edge functions que mantêm cópia são legado)", () => {
    const novas = [...new Set(divergentes)].filter((x) => !LISTAS_LEGADO.includes(x));
    const folga = LISTAS_LEGADO.filter((x) => !divergentes.includes(x));
    expect(novas, "lista NOVA/alterada de status do Asaas. Canônica PAGA = " + PAGAS_CANON + " ; MORTA = " + MORTAS_CANON + "\n" + novas.join("\n")).toEqual([]);
    expect(folga, "lista legada CORRIGIDA — remova do LISTAS_LEGADO para travar o ganho\n" + folga.join("\n")).toEqual([]);
  });

  /*
   * Deno (edge functions) não importa de src, então a lista canônica foi COPIADA e envelheceu: DUNNING_RECEIVED (recebida após negativação = PAGA, ver
   * mapAsaasStatus/ASAAS_PAGOS) falta em asaas-webhook, asaas-sync-charges, asaas-sync-overdue, asaas-sync-all-charges, asaas-carne-pendente, _shared/asaas-cobranca.ts
   * e _shared/nfse-regras.ts (PAGAMENTO_PAGO => a NFS-e NÃO é emitida para cobrança recuperada). CORREÇÃO: mover as listas para supabase/functions/_shared/asaas-status.ts
   * (única cópia p/ Deno) e fazer um teste que compare esse arquivo a ASAAS_PAGOS/ASAAS_MORTOS (como este).
   */
  it.fails("BUG: NFS-e/webhook/sync de edge functions não tratam DUNNING_RECEIVED como PAGA (lista de pagos != ASAAS_PAGOS)", () => {
    const nfse = fs.readFileSync(path.join(REPO, "supabase/functions/_shared/nfse-regras.ts"), "utf8");
    const m = /PAGAMENTO_PAGO\s*=\s*\[([^\]]+)\]/.exec(nfse);
    expect(m, "PAGAMENTO_PAGO não encontrado").toBeTruthy();
    expect([...m![1].matchAll(/"([A-Z_]+)"/g)].map((x) => x[1]).sort()).toEqual([...ASAAS_PAGOS].sort());
  });
});

/* ===================================================================================== */
/*  G4. CONTRATO SQL <-> TS (migrations são a fonte; o fuzz só testa um espelho em TS)       */
/* ===================================================================================== */
const MIG_DIR = path.join(REPO, "supabase/migrations");
const migrations = fs.readdirSync(MIG_DIR).filter((f) => f.endsWith(".sql")).sort();
const txt = (f: string) => fs.readFileSync(path.join(MIG_DIR, f), "utf8");
const ultimaMigrationCom = (re: RegExp) => { for (let i = migrations.length - 1; i >= 0; i--) if (re.test(txt(migrations[i]))) return migrations[i]; return null; };
const VIEW_RE = /CREATE\s+(?:OR\s+REPLACE\s+)?VIEW\s+public\.fin_view_unificada\b/i;
const VIEW_MIGRATION_ESPERADA = "20260810192807_ffc41079-b627-4a6a-a526-44fec7518057.sql";
const FINGERPRINT_STATUS_ASAAS =
  "CASE WHEN (ac.status = ANY (ARRAY['RECEIVED'::text, 'CONFIRMED'::text])) THEN 'pago'::text WHEN (ac.status = ANY (ARRAY['REFUNDED'::text, 'CANCELLED'::text, 'DELETED'::text])) THEN 'cancelado'::text ELSE 'pendente'::text END";

describe("G4. contrato SQL <-> TS", () => {
  const viewMig = ultimaMigrationCom(VIEW_RE)!;
  const sql = txt(viewMig);

  it("a ÚLTIMA migration que (re)define fin_view_unificada é a que este teste conhece — se uma nova apareceu, revise mapAsaasStatus/normalizeStatus/buildUnified e atualize", () => {
    expect(viewMig, "NOVA definição da view: reexecute a auditoria do mapeamento de status/colunas e atualize VIEW_MIGRATION_ESPERADA + FINGERPRINT_STATUS_ASAAS").toBe(VIEW_MIGRATION_ESPERADA);
  });

  /** Colunas do 1º ramo da view (lançamentos): `l.col` simples ou `... AS col`. */
  const colunasDaView = () => {
    const ini = sql.search(/CREATE\s+(?:OR\s+REPLACE\s+)?VIEW\s+public\.fin_view_unificada/i);
    const lista = sql.slice(ini, sql.search(/\n\s*FROM\s+fin_lancamentos/i));
    return new Set<string>([...lista.matchAll(/\bAS\s+(\w+)/g)].map((m) => m[1]).concat([...lista.matchAll(/\bl\.(\w+)\s*,/g)].map((m) => m[1])));
  };
  const casoAsaas = () => {
    const i = sql.search(/CASE\s+WHEN\s*\(ac\.status/i);
    expect(i, "CASE de status do ramo Asaas não encontrado").toBeGreaterThan(0);
    const j = sql.indexOf("END AS status", i);
    return sql.slice(i, j + 3).replace(/\s+/g, " ").trim();
  };
  it("FINGERPRINT do mapeamento de status do ramo Asaas da view (RECEIVED|CONFIRMED→pago; REFUNDED|CANCELLED|DELETED→cancelado; resto→pendente) — qualquer mudança exige decisão consciente", () => {
    expect(casoAsaas()).toBe(FINGERPRINT_STATUS_ASAAS);
  });

  /*
   * O ramo "cobrança sem lançamento" da view (e QUEM LÊ A VIEW CRUA: fetchUnifiedAll → Visão por Cliente/exportações, useFinanceiroLocal, usePainelAdvboxData, FinanceiroLegado, FluxoCaixa, MCP)
   * rotula RECEIVED_IN_CASH e DUNNING_RECEIVED (PAGAS) como 'pendente', e CANCELED/REPROVED/REFUND_REQUESTED/REFUND_IN_PROGRESS/CHARGEBACK* (MORTAS) como 'pendente'.
   * useUnifiedTransacoes neutraliza (reclassifica pelo asaas_charges com mapAsaasStatus), mas todo consumidor da view crua enxerga dívida que não existe / pago que não entrou.
   * CORREÇÃO (nova migration; mantenha o resto da view):
   *   CASE WHEN ac.status = ANY (ARRAY['RECEIVED','CONFIRMED','RECEIVED_IN_CASH','DUNNING_RECEIVED']) THEN 'pago'
   *        WHEN ac.status = ANY (ARRAY['REFUNDED','REFUND_REQUESTED','REFUND_IN_PROGRESS','CANCELED','CANCELLED','DELETED','REPROVED','CHARGEBACK','CHARGEBACK_REQUESTED','CHARGEBACK_DISPUTE','AWAITING_CHARGEBACK_REVERSAL']) THEN 'cancelado'
   *        ELSE 'pendente' END AS status
   */
  it.fails("BUG: o mapeamento de status da view cobre todo ASAAS_PAGOS (→pago) e todo ASAAS_MORTOS (→cancelado)", () => {
    const pares = [...casoAsaas().matchAll(/ARRAY\[([^\]]+)\]\)\)\s+THEN\s+'(\w+)'/g)].flatMap((m) => [...m[1].matchAll(/'([A-Z_]+)'/g)].map((x) => [x[1], m[2]] as const));
    const mapa = new Map(pares);
    const semPago = ASAAS_PAGOS.filter((s) => mapa.get(s) !== "pago" && mapa.get(s) !== "recebido");
    const semMorto = ASAAS_MORTOS.filter((s) => mapa.get(s) !== "cancelado");
    expect({ pagasQueViramPendente: semPago, mortasQueViramPendente: semMorto }).toEqual({ pagasQueViramPendente: [], mortasQueViramPendente: [] });
  });

  it("CHECK de fin_lancamentos.status (última migration) == status canônicos do TS — um status novo no banco cairia em 'pendente' (e viraria inadimplência) sem ninguém ver", () => {
    const m = ultimaMigrationCom(/fin_lancamentos_status_check[\s\S]{0,200}ADD CONSTRAINT|ADD CONSTRAINT fin_lancamentos_status_check/i)!;
    const t = txt(m);
    const i = t.search(/ADD CONSTRAINT fin_lancamentos_status_check/i);
    const lista = [...t.slice(i, i + 300).matchAll(/'([a-z_]+)'/g)].map((x) => x[1]).sort();
    expect(lista).toEqual(["atrasado", "cancelado", "pago", "pendente", "recebido"]);
    // e o TS devolve um status canônico para cada um (nenhum cai no ramo default por engano)
    expect(lista.map((s) => normalizeStatus("receita", s))).toEqual(["atrasado", "cancelado", "recebido", "pendente", "recebido"]);
    expect(lista.map((s) => normalizeStatus("despesa", s))).toEqual(["atrasado", "cancelado", "pago", "pendente", "pago"]);
  });

  it("colunas que fetchUnifiedAll seleciona existem na view (renomear/dropar coluna na migration quebra a tela em runtime com HTTP 400)", () => {
    const src = read("src/lib/faturamentoCliente.ts");
    const cols = /const cols =\s*["'`]([^"'`]+)["'`]/.exec(src)![1].split(",").map((s) => s.trim());
    const nomes = colunasDaView();
    const faltam = cols.filter((c) => !nomes.has(c));
    expect(faltam, "colunas lidas pelo TS que a view não expõe").toEqual([]);
  });

  it("campos que buildUnifiedTransacoes lê de cada lançamento e a view NÃO expõe (hoje só asaas_customer_id: a resolução por customer id nunca usa o lançamento) — conjunto pinado", () => {
    const nomes = colunasDaView();
    const lidos = [...read("src/lib/unified-transacoes.ts").matchAll(/\bl\.([a-z_]+)\b/g)].map((m) => m[1]);
    const faltam = [...new Set(lidos)].filter((c) => !nomes.has(c)).sort();
    expect(faltam).toEqual(["asaas_customer_id"]);
  });
});

/* ===================================================================================== */
/*  G5. RELÓGIO: todas as implementações de "hoje" concordam (500 instantes, com bordas)     */
/* ===================================================================================== */
const FMT = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" });

describe("G5. relógio (Fortaleza = UTC-3 fixo): 'hoje' único em hojeFortaleza × parcelas.hojeFortaleza × todayISO × mapAsaasStatus × rangeFor × janelasFaturamento", () => {
  beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"] }); });
  afterAll(() => { vi.useRealTimers(); });
  const BORDAS = [
    "2026-11-30T23:59:59-03:00", "2026-12-01T00:00:00-03:00", "2026-12-31T23:59:59-03:00", "2027-01-01T00:00:00-03:00", "2028-02-29T12:00:00-03:00", "2028-02-29T23:30:00-03:00",
    "2026-11-01T02:59:59Z", "2026-11-01T03:00:00Z", "2026-03-01T02:59:59Z", "2026-11-26T21:00:00-03:00", "2026-11-26T23:59:59-03:00", "2026-11-27T00:00:00-03:00", "2026-06-30T23:30:00-03:00",
  ];
  const instantes = (() => { let a = 99; const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    return [...BORDAS.map((s) => new Date(s)), ...Array.from({ length: 500 }, () => new Date(Date.UTC(2026, 0, 1) + Math.floor(r() * 3 * 365 * 86400000)))]; })();

  it("as 3 implementações de 'hoje' devolvem a data de Fortaleza em todos os instantes", () => {
    for (const d of instantes) {
      vi.setSystemTime(d);
      const esperado = FMT.format(d);
      expect([hojeFortaleza(), hojeFortalezaParcelas(), todayISO()], d.toISOString()).toEqual([esperado, esperado, esperado]);
    }
  });

  it("mapAsaasStatus: vence HOJE (Fortaleza) é 'pendente', vence ONTEM é 'atrasado' — também às 21h-24h Fortaleza (já é amanhã em UTC)", () => {
    for (const d of instantes) {
      vi.setSystemTime(d);
      const hoje = FMT.format(d), ontem = FMT.format(new Date(Date.parse(hoje + "T12:00:00Z") - 86400000));
      expect(mapAsaasStatus("PENDING", hoje), `${d.toISOString()} venc=hoje`).toBe("pendente");
      expect(mapAsaasStatus("PENDING", ontem), `${d.toISOString()} venc=ontem`).toBe("atrasado");
    }
  });

  it("rangeFor('mes') e janelasFaturamento(hoje) apontam o MÊS de Fortaleza (1º ao último dia) e o ano corrente", () => {
    for (const d of instantes) {
      vi.setSystemTime(d);
      const hoje = FMT.format(d), [y, m] = hoje.split("-").map(Number);
      const r = rangeFor("mes");
      expect([r.start.getFullYear(), r.start.getMonth() + 1, r.start.getDate()], d.toISOString()).toEqual([y, m, 1]);
      expect([r.end.getFullYear(), r.end.getMonth() + 1, r.end.getDate()]).toEqual([y, m, new Date(Date.UTC(y, m, 0)).getUTCDate()]);
      const j = janelasFaturamento(hoje);
      expect(j[0]).toMatchObject({ ini: `${y}-01-01`, fim: `${y}-12-31` });
      expect(j[1].fim).toBe(`${y}-${String(m).padStart(2, "0")}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`);
    }
  });

  /*
   * REGRESSÃO TRAVADA: aggregateByCliente usava `format(new Date(), "yyyy-MM-dd")` (data LOCAL do processo, não Fortaleza): às 21h-24h de Fortaleza em UTC uma parcela
   * que vence HOJE entrava em "emAtraso". Corrigido em 8b5f3e2 (todayStr = hojeFortaleza()); este teste impede a volta (vale em QUALQUER fuso do processo).
   */
  it("aggregateByCliente: parcela que vence HOJE (Fortaleza) às 23:30 é 'a receber', não 'em atraso' (depende do fuso do processo)", () => {
    vi.setSystemTime(new Date("2026-11-26T23:30:00-03:00"));
    const hoje = hojeFortaleza();
    const r = aggregateByCliente([{ ...linha("pendente"), data_vencimento: hoje }], {}, { start: new Date(2026, 10, 1), end: new Date(2026, 10, 30) });
    expect(r[0].emAtraso).toBe(0);
    expect(r[0].aReceber).toBe(100);
  });
});

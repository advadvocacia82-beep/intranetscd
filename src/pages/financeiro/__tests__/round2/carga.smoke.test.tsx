/**
 * ROUND 2 / TAREFA 2 — CARGA NAS TELAS (20.000 linhas sintéticas, synth.ts) em Painel, Transações, Visão por Cliente,
 * Inadimplência, Faturamento por Cliente e Relatório Gerencial, com os mocks existentes (supabase por tabela, relógio falso).
 *
 * Mede, por tela: tempo até os dados aparecerem, tempo até estabilizar e, por interação (digitar na busca, trocar período,
 * expandir cliente, trocar aba), o tempo de parede até o ÚLTIMO commit do React (quiescência de 50 ms), nº de commits,
 * soma do actualDuration do React Profiler e o tempo/nº de chamadas das funções puras (wrappers via vi.mock).
 * jsdom NÃO faz layout/paint: os números são o custo de JS + reconciliação + DOM; no navegador real o custo de layout soma por cima
 * (proporcional ao nº de nós do DOM, que é impresso por tela).
 *
 * Orçamentos GENEROSOS (>= 5x o medido numa máquina modesta; BUDGET_FACTOR=2 para máquinas lentas) — pegam regressão algorítmica,
 * não variação de hardware. Para ver a tabela:  AUDIT_CARGA_JSON=/tmp/carga.json npx vitest run src/pages/financeiro/__tests__/round2/carga.smoke.test.tsx
 */
import React, { Profiler } from "react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent } from "@testing-library/react";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./carga.helpers")).supabase }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.c" }, loading: false }) }));
vi.mock("@/hooks/useUserRole", () => ({ useUserRole: () => ({ isAdmin: true, roles: ["admin"], loading: false }) }));
vi.mock("@/hooks/useFinancialAccess", () => ({ useFinancialAccess: () => ({ canEdit: true, canDelete: true, canExport: true, canView: true, loading: false }) }));
vi.mock("@/components/financeiro/NovoLancamentoDialog", () => ({ default: () => null }));
vi.mock("@/components/financeiro/EditarLancamentoDialog", () => ({ default: () => null }));
// wrappers de cronometragem das funções puras que as telas chamam dentro de useMemo
vi.mock("@/lib/unified-transacoes", async (orig) => {
  const m: any = await orig(); const h = await import("./carga.helpers");
  return { ...m, buildUnifiedTransacoes: h.timed("buildUnifiedTransacoes", m.buildUnifiedTransacoes), computeGroups: h.timed("computeGroups", m.computeGroups), computeKpisFromGroups: h.timed("computeKpisFromGroups", m.computeKpisFromGroups) };
});
vi.mock("@/lib/faturamentoPeriodos", async (orig) => {
  const m: any = await orig(); const h = await import("./carga.helpers");
  return { ...m, unifiedToFinRow: h.timed("unifiedToFinRow", m.unifiedToFinRow), dedupeFinRows: h.timed("dedupeFinRows", m.dedupeFinRows), resumirPeriodo: h.timed("resumirPeriodo", m.resumirPeriodo) };
});
vi.mock("@/lib/faturamentoCliente", async (orig) => {
  const m: any = await orig(); const h = await import("./carga.helpers");
  return { ...m, aggregateByCliente: h.timed("aggregateByCliente", m.aggregateByCliente), computeDRE: h.timed("computeDRE", m.computeDRE), projetar6Meses: h.timed("projetar6Meses", m.projetar6Meses) };
});
vi.mock("@/lib/faturamentoContratosRapido", async (orig) => {
  const m: any = await orig(); const h = await import("./carga.helpers");
  return { ...m, prepararAgregacao: h.timed("prepararAgregacao", m.prepararAgregacao), aggregateComContratosFast: h.timed("aggregateComContratosFast", m.aggregateComContratosFast) };
});
vi.mock("@/lib/inadimplenciaView", async (orig) => {
  const m: any = await orig(); const h = await import("./carga.helpers");
  return { ...m, agruparPorCliente: h.timed("agruparPorCliente", m.agruparPorCliente), resumoFaixas: h.timed("resumoFaixas", m.resumoFaixas) };
});

import { wrap, setClock, CLOCKS, leafTexts } from "../fixtures.smoke.test";
import { carregarSintetico, perfReset, perfSnapshot, store } from "./carga.helpers";
import { aplicarPatch, GEN_FILE, limparPatch } from "./inadimplencia.patch";
import Financeiro from "@/pages/financeiro/Financeiro";
import TransacoesPage from "@/pages/financeiro/TransacoesPage";
import VisaoPorClientePage from "@/pages/financeiro/VisaoPorClientePage";
import Inadimplencia from "@/pages/financeiro/Inadimplencia";
import FaturamentoPorCliente from "@/pages/financeiro/FaturamentoPorCliente";
import RelatorioGerencial from "@/pages/financeiro/RelatorioGerencial";

const F = Number(process.env.BUDGET_FACTOR || 1);
const N_LINHAS = Number(process.env.AUDIT_CARGA_N || 20_000);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ----------------------------- medição ----------------------------- */
interface Medida { q?: Record<string, number>; tela: string; acao: string; wallMs: number; syncMs: number; commits: number; reactMs: number; fn: Record<string, { n: number; ms: number }>; nos: number; budget?: number }
const MEDIDAS: Medida[] = [];
const COMMITS: { t: number; actual: number }[] = [];
const onRender = (_id: string, _phase: string, actual: number, _base: number, _start: number, commit: number) => { COMMITS.push({ t: commit, actual }); };
const Prof = ({ children }: { children: React.ReactNode }) => <Profiler id="tela" onRender={onRender}>{children}</Profiler>;

async function quiescer(t0: number, silencioMs = 50, tetoMs = 60_000) {
  for (;;) {
    await sleep(10);
    const ultimo = COMMITS.length ? COMMITS[COMMITS.length - 1].t : t0;
    if (performance.now() - ultimo > silencioMs && performance.now() - t0 > 20) return;
    if (performance.now() - t0 > tetoMs) throw new Error("tela não estabilizou em 60 s");
  }
}
const sumActual = () => COMMITS.reduce((s, c) => s + c.actual, 0);
const lastCommit = (t0: number) => (COMMITS.length ? COMMITS[COMMITS.length - 1].t : t0);

async function medir(tela: string, acao: string, container: HTMLElement, budgetMs: number, fn: () => void | Promise<void>): Promise<Medida> {
  COMMITS.length = 0; perfReset();
  const q0 = { ...store.counts };
  const t0 = performance.now();
  await act(async () => { await fn(); });
  const syncMs = performance.now() - t0;
  await quiescer(t0);
  const q: Record<string, number> = {};
  for (const [k, v] of Object.entries(store.counts)) if (v - (q0[k] ?? 0) > 0) q[k] = v - (q0[k] ?? 0);
  const m: Medida = { q, tela, acao, wallMs: Math.max(syncMs, lastCommit(t0) - t0), syncMs, commits: COMMITS.length, reactMs: sumActual(), fn: perfSnapshot(), nos: container.querySelectorAll("*").length, budget: budgetMs * F };
  MEDIDAS.push(m);
  expect(m.wallMs, `${tela} › ${acao}: ${m.wallMs.toFixed(0)} ms > orçamento ${budgetMs * F} ms`).toBeLessThan(budgetMs * F);
  return m;
}

async function abrir(tela: string, C: React.ComponentType, pronto: (c: HTMLElement) => boolean, budgetMs = 20_000) {
  COMMITS.length = 0; perfReset();
  const t0 = performance.now();
  const r = wrap(<Prof><C /></Prof>);
  let tVisivel = NaN;
  for (let i = 0; i < 4000; i++) { if (pronto(r.container)) { tVisivel = performance.now() - t0; break; } await sleep(5); }
  expect(Number.isFinite(tVisivel), `${tela}: dados nunca apareceram`).toBe(true);
  await quiescer(t0, 100);
  const wall = lastCommit(t0) - t0;
  MEDIDAS.push({ tela, acao: "abrir (dados visíveis)", wallMs: tVisivel, syncMs: tVisivel, commits: COMMITS.length, reactMs: sumActual(), fn: perfSnapshot(), nos: r.container.querySelectorAll("*").length, budget: budgetMs * F });
  MEDIDAS.push({ tela, acao: "abrir (estabilizado)", wallMs: wall, syncMs: wall, commits: COMMITS.length, reactMs: sumActual(), fn: perfSnapshot(), nos: r.container.querySelectorAll("*").length, budget: budgetMs * F });
  expect(tVisivel, `${tela}: abrir levou ${tVisivel.toFixed(0)} ms`).toBeLessThan(budgetMs * F);
  return r;
}

/* ----------------------------- ações de UI ----------------------------- */
const btn = (c: HTMLElement, re: RegExp | string) => {
  const hit = Array.from(c.querySelectorAll<HTMLElement>("button,[role=tab]")).find((b) => { const t = (b.textContent || "").replace(/\s+/g, " ").trim(); return typeof re === "string" ? t === re : re.test(t); });
  if (!hit) throw new Error(`botão não encontrado: ${String(re)}`);
  return hit;
};
const clicar = (el: HTMLElement) => { fireEvent.mouseDown(el, { button: 0 }); fireEvent.mouseUp(el); fireEvent.click(el); };
const input = (c: HTMLElement, ph: string) => {
  const el = Array.from(c.querySelectorAll<HTMLInputElement>("input")).find((i) => (i.placeholder || "").startsWith(ph));
  if (!el) throw new Error(`input não encontrado: ${ph}`);
  return el;
};
const digitar = async (tela: string, c: HTMLElement, ph: string, texto: string, budget: number) => {
  const el = input(c, ph); let acc = ""; const out: Medida[] = [];
  for (const ch of texto) { acc += ch; out.push(await medir(tela, `digitar "${acc}"`, c, budget, () => { fireEvent.change(el, { target: { value: acc } }); })); }
  await medir(tela, "limpar a busca", c, budget, () => { fireEvent.change(el, { target: { value: "" } }); });
  return out;
};
const temRS = (c: HTMLElement) => /R\$\s?[1-9]/.test(c.textContent || "");

interface ResInad { nosAbrir: number; nosPorTitulo: number; abrirMs: number; limparMs: number; expandirMs: number; porTituloMs: number; porClienteMs: number }
let INAD_ORIG: ResInad | undefined;
let NMAIS1 = 0, LINHAS_CLIENTE = 0;
async function rodarInadimplencia(tela: string, C: React.ComponentType, bud: { titulo: number }): Promise<ResInad> {
  const { container: c } = await abrir(tela, C, temRS);
  const nosAbrir = c.querySelectorAll("*").length;
  const abrirMs = MEDIDAS[MEDIDAS.length - 2].wallMs;
  await digitar(tela, c, "Buscar por cliente", "silva", 4000);
  const limparMs = MEDIDAS[MEDIDAS.length - 1].wallMs;
  await medir(tela, "faixa 'Mais de 90 dias'", c, 4000, () => clicar(btn(c, /^Mais de 90 dias/)));
  await medir(tela, "faixa 'Todos'", c, 4000, () => clicar(btn(c, /^Todos\s*R\$/)));
  const alvo = Array.from(c.querySelectorAll<HTMLElement>("*")).find((e) => e.children.length === 0 && /cobranças — clique para ver/.test(e.textContent || ""));
  expect(alvo, "grupo de cliente para expandir").toBeTruthy();
  const ex = await medir(tela, "expandir 1 cliente (Por cliente)", c, 3000, () => clicar(alvo!));
  await medir(tela, "recolher o cliente", c, 3000, () => clicar(alvo!));
  const pt = await medir(tela, "visão 'Por título'", c, bud.titulo, () => clicar(btn(c, "Por título")));
  const nosPorTitulo = c.querySelectorAll("*").length;
  const pc = await medir(tela, "visão 'Por cliente' (de volta)", c, 15_000, () => clicar(btn(c, "Por cliente")));
  return { nosAbrir, nosPorTitulo, abrirMs, limparMs, expandirMs: ex.wallMs, porTituloMs: pt.wallMs, porClienteMs: pc.wallMs };
}

describe("carga: 20 mil linhas sintéticas nas 6 telas financeiras", () => {
  beforeAll(() => { setClock(CLOCKS.nov26); carregarSintetico(N_LINHAS); });
  afterEach(() => { cleanup(); });
  afterAll(() => {
    setClock(null);
    const linhas = MEDIDAS.map((m) => ({ tela: m.tela, acao: m.acao, "parede ms": Math.round(m.wallMs), "sync ms": Math.round(m.syncMs), commits: m.commits, "react ms": Math.round(m.reactMs), "nós DOM": m.nos,
      "queries": Object.entries(m.q ?? {}).map(([k, v]) => `${k}=${v}`).join(" "), "top fn": Object.entries(m.fn).sort((a, b) => b[1].ms - a[1].ms).slice(0, 3).map(([k, v]) => `${k}×${v.n}=${v.ms}ms`).join(" ") }));
    // eslint-disable-next-line no-console
    console.table(linhas);
    const top = [...MEDIDAS].sort((a, b) => b.wallMs - a.wallMs).slice(0, 8).map((m) => `${m.tela} › ${m.acao}: ${m.wallMs.toFixed(0)} ms (react ${m.reactMs.toFixed(0)} ms, ${m.commits} commits)`);
    // eslint-disable-next-line no-console
    console.log(`MAIS LENTAS (${N_LINHAS} linhas):\n  ` + top.join("\n  "));
    if (process.env.AUDIT_CARGA_JSON) require("node:fs").writeFileSync(process.env.AUDIT_CARGA_JSON, JSON.stringify(MEDIDAS, null, 1));
  });

  it("Painel Financeiro: abrir, trocar período (3 Meses → Ano → Mês Atual), trocar abas", { timeout: 300_000 }, async () => {
    const { container: c } = await abrir("Painel", Financeiro, temRS);
    for (const p of ["3 Meses", "6 Meses", "Ano", "Mês Atual"]) await medir("Painel", `período ${p}`, c, 3000, () => clicar(btn(c, p)));
    for (const t of ["Despesas", "Resumo Mensal", "Lançamentos"]) await medir("Painel", `aba ${t}`, c, 2000, () => clicar(btn(c, t)));
  });

  it("Transações: abrir, digitar na busca, trocar período e abas", { timeout: 300_000 }, async () => {
    const { container: c } = await abrir("Transações", TransacoesPage, temRS);
    await digitar("Transações", c, "Pesquisar cliente", "silva", 3000);
    for (const p of ["Ano", "6 meses", "Mês atual"]) await medir("Transações", `período ${p}`, c, 4000, () => clicar(btn(c, p)));
    for (const t of [/^Recebidos/, /^Pendentes/, /^Boletos/, /^Todos\s*\d/]) await medir("Transações", `aba ${String(t).slice(2, 12)}`, c, 4000, () => clicar(btn(c, t)));
  });

  it("Visão por Cliente: abrir, buscar, abrir um cliente, trocar abas do cliente", { timeout: 300_000 }, async () => {
    const { container: c } = await abrir("Visão por Cliente", VisaoPorClientePage, temRS);
    await digitar("Visão por Cliente", c, "Buscar cliente", "silva", 3000);
    const lista = Array.from(c.querySelectorAll<HTMLElement>("button")); const i = lista.findIndex((b) => /Maior pendência/.test(b.textContent || ""));
    const m1 = await medir("Visão por Cliente", "abrir o 1º cliente da lista", c, 8000, () => clicar(lista[i + 1]));
    NMAIS1 = m1.q?.["asaas_charges:single"] ?? 0;
    LINHAS_CLIENTE = c.querySelectorAll("tbody tr").length;
    for (const t of ["Cobranças Asaas", "Manuais", "Tudo"]) await medir("Visão por Cliente", `aba do cliente ${t}`, c, 3000, () => clicar(btn(c, t)));
    await medir("Visão por Cliente", "filtro Inadimplentes", c, 3000, () => clicar(btn(c, "Inadimplentes")));
  });

  /*
   * GARGALO nº 2 (medido): abrir um cliente com 155 títulos leva ~1,4 s e 232 commits em jsdom — e, no app real, dispara UMA consulta ao banco por linha:
   * LancamentoRowActions chama useAsaasCharge(asaas_charge_id) (SELECT ... FROM asaas_charges WHERE asaas_id = ? .maybeSingle()) só para saber se a cobrança é
   * parcelada (raw_payload.installment). Esse dado JÁ está em memória (useUnifiedTransacoes carrega asaas_charges inteira). Transações (100 linhas/página) idem a cada página/aba.
   * CORREÇÃO: levar `installment` na linha unificada (links map do buildUnifiedTransacoes: rp.installment) e passar `ehParcelado` por prop; ou só buscar ao abrir o menu.
   */
  it.fails("BUG(N+1): abrir 1 cliente dispara uma consulta por linha ao asaas_charges (esperado: <= 3)", () => {
    expect(LINHAS_CLIENTE, "o teste anterior precisa ter aberto um cliente com várias linhas").toBeGreaterThan(20);
    expect(NMAIS1).toBeLessThanOrEqual(3);
  });

  it("Inadimplência: abrir, buscar, faixa, 'Por cliente' × 'Por título', expandir cliente", { timeout: 300_000 }, async () => {
    INAD_ORIG = await rodarInadimplencia("Inadimplência", Inadimplencia, { titulo: 40_000 });
  });

  /*
   * GARGALO nº 1 (medido): Inadimplência monta TODAS as linhas — 923 clientes (~20 mil nós DOM) em "Por cliente" e 5.055 títulos
   * (~137 mil nós, ~10 s em jsdom, 5,5 s só de render do React) em "Por título", sem paginação/virtualização; e nenhuma linha é memoizada,
   * então expandir 1 cliente ou limpar a busca re-renderiza as 923 linhas (~300-540 ms cada). As funções puras (memos) custam < 15 ms: o problema é só montagem de DOM.
   * Marcado it.fails até a tela ganhar janela de renderização (ver inadimplencia.patch.ts, que prova o ganho).
   */
  it.fails("BUG(desempenho): 'Por título' com 5 mil títulos monta > 30 mil nós DOM (esperado: janela de renderização/virtualização)", () => {
    expect(INAD_ORIG?.nosPorTitulo ?? Infinity).toBeLessThan(30_000);
  });
  it.fails("BUG(desempenho): 'Por cliente' com 923 devedores monta > 10 mil nós DOM ao abrir (esperado: janela de renderização)", () => {
    expect(INAD_ORIG?.nosAbrir ?? Infinity).toBeLessThan(10_000);
  });

  it("Inadimplência — CORREÇÃO PROPOSTA (janela de 200 + React.memo + callbacks estáveis): mesmo roteiro, ganho medido", { timeout: 300_000 }, async () => {
    const ap = aplicarPatch();
    if (!ap.ok) { console.log(`PATCH não aplica mais (${ap.motivo}) — a tela mudou; reavalie a proposta.`); return; }
    try {
      const mod: any = await import(/* @vite-ignore */ GEN_FILE);
      const P = await rodarInadimplencia("Inadimplência [PATCH]", mod.default, { titulo: 5_000 });
      const O = INAD_ORIG!;
      const linhas = (["nosAbrir", "nosPorTitulo", "abrirMs", "limparMs", "expandirMs", "porTituloMs", "porClienteMs"] as const).map((k) => `${k}: ${Math.round(O[k])} -> ${Math.round(P[k])} (${(O[k] / Math.max(P[k], 1)).toFixed(1)}x)`);
      console.log("GANHO DA CORREÇÃO (original -> patch):\n  " + linhas.join("\n  "));
      // ganho relativo (robusto a hardware): se o patch deixar de ajudar, algo regrediu
      expect(P.nosPorTitulo).toBeLessThan(O.nosPorTitulo * 0.25);
      expect(P.porTituloMs).toBeLessThan(O.porTituloMs * 0.25);
      expect(P.expandirMs).toBeLessThan(O.expandirMs * 0.6);
      expect(P.limparMs).toBeLessThan(O.limparMs * 0.6);
      expect(P.abrirMs).toBeLessThan(O.abrirMs * 0.8);
    } finally { limparPatch(); }
  });

  it("Faturamento por Cliente: abrir, buscar, trocar período", { timeout: 300_000 }, async () => {
    const { container: c } = await abrir("Faturamento por Cliente", FaturamentoPorCliente, temRS);
    await digitar("Faturamento por Cliente", c, "Buscar cliente", "silva", 4000);
    for (const p of ["6 meses", "12 meses", "Ano atual (desde 01/01)", "Ano anterior", "Mês atual"]) await medir("Faturamento por Cliente", `período ${p.slice(0, 14)}`, c, 4000, () => clicar(btn(c, p)));
  });

  it("Relatório Gerencial: abrir, trocar período, abrir composição", { timeout: 300_000 }, async () => {
    const { container: c } = await abrir("Relatório Gerencial", RelatorioGerencial, temRS);
    for (const p of ["3 meses", "Ano", "6 meses", "Mês atual"]) await medir("Relatório Gerencial", `período ${p}`, c, 3000, () => clicar(btn(c, p)));
    await medir("Relatório Gerencial", "Ver composição (1º card)", c, 3000, () => clicar(btn(c, "Ver composição →")));
  });
});

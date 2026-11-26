/**
 * Infra compartilhada dos smoke tests das telas financeiras (QA destrutivo).
 * Não contém testes próprios (só um sentinela quando executado diretamente).
 */
import React from "react";
import { expect, it, vi, describe, beforeEach, afterEach } from "vitest";
import { render, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";

// jsdom não tem ResizeObserver (recharts/Radix precisam).
if (typeof (globalThis as any).ResizeObserver === "undefined") {
  (globalThis as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
}

// ───────────── mock do supabase (por tabela) ─────────────
export const db: { tables: Record<string, any[]>; single: Record<string, any>; fnResult: any } = {
  tables: {},
  single: {},
  fnResult: { data: {}, error: null },
};

function chainFor(table: string): any {
  const rows = () => db.tables[table] ?? [];
  const result = () => ({ data: rows(), error: null });
  const target: any = {};
  const handler: ProxyHandler<any> = {
    get(_t, prop) {
      if (prop === "then") return (res: any, rej: any) => Promise.resolve(result()).then(res, rej);
      if (prop === "maybeSingle" || prop === "single")
        return () => Promise.resolve({ data: db.single[table] ?? rows()[0] ?? null, error: null });
      // insert/update/delete/upsert/select/eq/... → continua encadeável
      return () => proxy;
    },
  };
  const proxy: any = new Proxy(target, handler);
  return proxy;
}

export const supabase: any = {
  from: (table: string) => chainFor(table),
  rpc: () => Promise.resolve({ data: [], error: null }),
  functions: { invoke: vi.fn(async () => db.fnResult) },
  auth: {
    getSession: vi.fn(async () => ({ data: { session: { access_token: "tok", user: { id: "u1" } } }, error: null })),
    getUser: vi.fn(async () => ({ data: { user: { id: "u1" } }, error: null })),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
  },
  channel: () => ({ on() { return this; }, subscribe() { return this; }, unsubscribe() {} }),
  removeChannel: () => {},
  storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: "" } }) }) },
};

/** Fuso do processo de teste: Brasil (UTC-3) ou não. Bugs de UTC-vs-local só se manifestam em UTC-3. */
export const TZ_OFFSET_MIN = new Date(2026, 10, 15, 12).getTimezoneOffset();
export const NO_FUSO_BR = TZ_OFFSET_MIN === 180;
/** `it` que é esperado FALHAR no fuso do Brasil (bug dependente de TZ) e passa em UTC. */
export const itBugBR: typeof it = ((NO_FUSO_BR ? it.fails : it) as any);
/** `it` que é esperado FALHAR fora do Brasil (ex.: Painel usa new Date() local). */
// Os bugs de fuso foram corrigidos: agora valem em QUALQUER fuso (antes só passavam com TZ=America/Fortaleza).
export const itBugUTC: typeof it = it;

// ───────────── relógio ─────────────
export const CLOCKS = {
  real: null as string | null,
  nov26: "2026-11-26T12:00:00-03:00",
  borda_nov30_2330: "2026-11-30T23:30:00-03:00",
  borda_dez01_0030: "2026-12-01T00:30:00-03:00",
};
export function setClock(iso: string | null) {
  vi.useRealTimers();
  if (iso) vi.useFakeTimers({ toFake: ["Date"] });
  if (iso) vi.setSystemTime(new Date(iso));
}

// ───────────── datasets ─────────────
const ch = (o: any) => ({
  id: `id_${o.asaas_id}`, asaas_customer_id: "cus_1", customer_name: "CLIENTE TESTE", customer_cpf_cnpj: "12345678900",
  customer_email: null, customer_phone: null, billing_type: "BOLETO", value: 100, net_value: 95,
  due_date: "2026-11-10", description: "Honorários", status: "PENDING", payment_date: null,
  client_payment_date: null, replaced_by_charge_id: null, invoice_url: null, bank_slip_url: null,
  pix_qr_code: null, pix_qr_image: null, created_at: "2026-11-01T10:00:00", raw_payload: {}, ...o,
});

/** Cobranças Asaas com TODOS os estados, valores extremos e sujeira. */
export const ASAAS_RICO = [
  ch({ asaas_id: "pay_rec", customer_name: "MARIA SILVA", status: "RECEIVED", value: 1000.5, due_date: "2026-11-05", payment_date: "2026-11-06" }),
  ch({ asaas_id: "pay_cash", customer_name: "PEDRO CASH", status: "RECEIVED_IN_CASH", value: 500, due_date: "2026-11-10", payment_date: "2026-11-12" }),
  ch({ asaas_id: "pay_conf", customer_name: "CARLA CONF", status: "CONFIRMED", value: 300, due_date: "2026-11-15", payment_date: "2026-11-15" }),
  ch({ asaas_id: "pay_stale", customer_name: "JOÃO DEFASADO", status: "PENDING", value: 2000, due_date: "2026-11-03" }),
  ch({ asaas_id: "pay_over", customer_name: "ANA ATRASO", status: "OVERDUE", value: 750, due_date: "2026-10-20" }),
  ch({ asaas_id: "pay_fut", customer_name: "FUTURO LTDA", status: "PENDING", value: 400, due_date: "2026-12-10" }),
  ch({ asaas_id: "pay_del", customer_name: "EXCLUIDO", status: "DELETED", value: 999, due_date: "2026-11-08" }),
  ch({ asaas_id: "pay_ref", customer_name: "ESTORNADO", status: "REFUNDED", value: 888, due_date: "2026-11-09", payment_date: "2026-11-09" }),
  ch({ asaas_id: "pay_dun", customer_name: "NEGATIVADO", status: "DUNNING_REQUESTED", value: 1234.56, due_date: "2026-09-01" }),
  ch({ asaas_id: "pay_old", customer_name: "SUBSTITUIDO", status: "PENDING", value: 1500, due_date: "2026-11-20", replaced_by_charge_id: "pay_new" }),
  ch({ asaas_id: "pay_new", customer_name: "SUBSTITUIDO", status: "PENDING", value: 1500, due_date: "2026-11-25" }),
  ch({ asaas_id: "pay_nopd", customer_name: "SEM DATA PGTO", status: "RECEIVED", value: 650, due_date: "2026-11-18" }),
  ch({ asaas_id: "pay_ts", customer_name: "TIMESTAMP", status: "RECEIVED", value: 100, due_date: "2026-11-30", payment_date: "2026-11-30T14:00:00" }),
  ch({ asaas_id: "pay_noname", customer_name: "", asaas_customer_id: null, status: "PENDING", value: 0, due_date: "2026-11-28" }),
  ch({ asaas_id: "pay_null", customer_name: null, asaas_customer_id: null, status: "PENDING", value: 77, due_date: "2026-11-27" }),
  ch({ asaas_id: "pay_huge", customer_name: "BILIONARIO", status: "PENDING", value: 99999999999.99, due_date: "2027-01-01" }),
  ch({ asaas_id: "pay_str", customer_name: "VALOR STRING", status: "PENDING", value: "1234.50", due_date: "2026-11-29" }),
  ch({ asaas_id: "pay_dez", customer_name: "DEZEMBRO", status: "PENDING", value: 321, due_date: "2026-12-01", created_at: "2026-12-01T00:10:00" }),
  ch({ asaas_id: "pay_dunr", customer_name: "DUNNING PAGO", status: "DUNNING_RECEIVED", value: 210, due_date: "2026-10-01", payment_date: "2026-11-02" }),
];

const lin = (o: any) => ({
  id: `l_${o.id}`, tipo: "receita", status: "pendente", valor: 100, data_vencimento: "2026-11-10", data_pagamento: null,
  created_at: "2026-11-02T09:00:00", cliente_nome: "MANUAL CLIENTE", asaas_charge_id: null, categoria: "Honorários",
  descricao: "Lançamento manual", reembolsavel: false, deleted_at: null, origem: "manual", ...o,
});

/** Lançamentos manuais / internos (fin_view_unificada). */
export const INTERNOS_RICO = [
  lin({ id: "r_pago", status: "recebido", valor: 800, data_pagamento: "2026-11-10", cliente_nome: "MANUAL PAGO" }),
  lin({ id: "r_pend", status: "pendente", valor: 1200, data_vencimento: "2026-11-28", cliente_nome: "MANUAL PENDENTE" }),
  lin({ id: "r_semdp", status: "pago", valor: 350, data_vencimento: "2026-11-12", cliente_nome: "PAGO SEM DATA" }),
  lin({ id: "d_pago", tipo: "despesa", status: "pago", valor: 300, data_pagamento: "2026-11-05", categoria: "Aluguel", cliente_nome: "FORNECEDOR", descricao: "Aluguel sala" }),
  lin({ id: "d_reemb", tipo: "despesa", status: "pago", valor: 450, data_pagamento: "2026-11-07", categoria: "Custas", reembolsavel: true, cliente_nome: "CLIENTE REEMB", descricao: "Custas adiantadas" }),
  lin({ id: "d_atr", tipo: "despesa", status: "pendente", valor: 200, data_vencimento: "2026-11-01", categoria: "Internet", cliente_nome: "", descricao: "Internet" }),
  lin({ id: "r_nulo", status: "pendente", valor: 55, data_vencimento: "2026-11-20", cliente_nome: null }),
  lin({ id: "r_ts", status: "recebido", valor: 90, data_pagamento: "2026-11-30T14:00:00", data_vencimento: "2026-11-30T14:00:00", cliente_nome: "TS PAGO", created_at: "2026-11-30T14:00:00" }),
  lin({ id: "r_link", status: "pendente", valor: 1000.5, data_vencimento: "2026-11-05", cliente_nome: "MARIA SILVA", asaas_charge_id: "pay_rec" }),
  lin({ id: "r_zero", status: "recebido", valor: 0, data_pagamento: "2026-11-11", cliente_nome: "ZERO" }),
  lin({ id: "r_huge", status: "recebido", valor: 123456789012.34, data_pagamento: "2026-11-12", cliente_nome: "ENORME" }),
  lin({ id: "r_str", status: "recebido", valor: "4321.10", data_pagamento: "2026-11-13", cliente_nome: "STRING" }),
];

export const DATASETS = {
  vazio: { fin_view_unificada: [], asaas_charges: [] },
  rico: { fin_view_unificada: INTERNOS_RICO, asaas_charges: ASAAS_RICO },
  /** só Asaas: mesmo pipeline para comparar Painel × Cobranças × Faturamento */
  asaasPuro: { fin_view_unificada: [], asaas_charges: ASAAS_RICO },
} as const;

export function loadDataset(name: keyof typeof DATASETS, extra: Record<string, any[]> = {}) {
  db.tables = { ...DATASETS[name], fin_sync_exclusions: [], fin_lancamentos: name === "rico" ? INTERNOS_RICO : [], ...extra } as any;
  db.single = {};
}

// ───────────── render + asserções ─────────────
export function wrap(ui: React.ReactElement, route = "/") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider><MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter></TooltipProvider>
    </QueryClientProvider>,
  );
}

export const BAD = /\bNaN\b|undefined|Invalid Date|\bnull\b|\[object Object\]/;
/** Formato pt-BR estrito: R$ 1.234,56 (sem R$ 1234.5, R$ 1,234.50 etc.). */
const MONEY_OK = /^R\$\s?-?(\d{1,3}(\.\d{3})*|\d+),\d{2}$/;

export function pageText(container: HTMLElement) {
  return (container.textContent || "").replace(/\s+/g, " ");
}
export function badTexts(container: HTMLElement): string[] {
  const t = pageText(container);
  const out: string[] = [];
  const m = t.match(new RegExp(`.{0,40}(${BAD.source}).{0,40}`, "g"));
  if (m) out.push(...m);
  return out;
}
export function leafTexts(container: HTMLElement): string[] {
  const out: string[] = [];
  const walk = (el: Element) => {
    if (el.children.length === 0) { const t = (el.textContent || "").replace(/\s+/g, " ").trim(); if (t) out.push(t); return; }
    // texto solto + filhos: captura nós de texto diretos
    for (const n of Array.from(el.childNodes)) {
      if (n.nodeType === 3) { const t = (n.textContent || "").replace(/\s+/g, " ").trim(); if (t) out.push(t); }
      else if (n.nodeType === 1) walk(n as Element);
    }
  };
  walk(container);
  return out;
}
export function badMoney(container: HTMLElement): string[] {
  const found: string[] = [];
  for (const t of leafTexts(container)) for (const m of t.match(/R\$\s?-?[\d.,]+/g) || []) found.push(m.replace(/[.,]+$/, ""));
  return found.filter((s) => !MONEY_OK.test(s));
}
export const noErrorBoundary = (container: HTMLElement) =>
  !/Something went wrong|Algo deu errado|Erro inesperado|Application error/i.test(pageText(container));

/** Aguarda dados carregarem (queries do hook) e assenta efeitos. */
export async function settle(ms = 150) {
  await new Promise((r) => setTimeout(r, ms));
}

/** Valor "R$ x" do primeiro elemento-folha após o rótulo exato (ou que começa com o rótulo). */
export function kpiAfter(container: HTMLElement, label: string | RegExp): string | null {
  const leaves = leafTexts(container);
  const hit = (t: string) => (typeof label === "string" ? t === label : label.test(t));
  const i = leaves.findIndex(hit);
  if (i < 0) return null;
  for (let j = i; j < Math.min(leaves.length, i + 4); j++) {
    const m = leaves[j].match(/^R\$\s?-?[\d.,]+/);
    if (m) return m[0].replace(/\s+/g, " ");
  }
  return null;
}

export { waitFor, cleanup };

if (expect.getState().testPath?.includes("fixtures.smoke")) {
  it("fixtures carregam", () => expect(ASAAS_RICO.length).toBeGreaterThan(5));
}


/** Bateria padrão: vazio/rico × 3 relógios; sem erro, sem textos proibidos, moeda pt-BR. */
export function bateria(nome: string, Comp: React.ComponentType, opts: { route?: string; extra?: Record<string, any[]>; settleMs?: number; skipRico?: boolean } = {}) {
  describe(`${nome} — bateria padrão`, () => {
    afterEach(() => { cleanup(); setClock(null); });
    for (const ds of ["vazio", "rico"] as const) {
      if (ds === "rico" && opts.skipRico) continue;
      for (const [ck, iso] of Object.entries(CLOCKS)) {
        if (ck === "real") continue;
        it(`${ds} @ ${ck}: renderiza sem erro, sem NaN/undefined/null e moeda pt-BR`, async () => {
          setClock(iso);
          loadDataset(ds, opts.extra);
          const { container } = wrap(<Comp />, opts.route);
          await settle(opts.settleMs ?? 250);
          expect(pageText(container).length).toBeGreaterThan(20);
          expect(noErrorBoundary(container)).toBe(true);
          expect(badTexts(container)).toEqual([]);
          expect(badMoney(container)).toEqual([]);
        });
      }
    }
  });
}

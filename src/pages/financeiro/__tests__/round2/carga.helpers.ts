/**
 * Infra do teste de carga das telas: supabase falso que entende .range()/.limit()/.eq()/.in() (o fixtures.smoke devolve a
 * tabela INTEIRA a cada página e, com 20 mil linhas, as telas paginariam para sempre) + gerador sintético (synth.ts).
 */
import { vi } from "vitest";
import { gerarSintetico, type Synth } from "@/lib/__audit__/synth";

export const store: { tables: Record<string, any[]>; counts: Record<string, number> } = { tables: {}, counts: {} };

function chainFor(table: string): any {
  let from = 0, to = Infinity;
  const filters: Array<(r: any) => boolean> = [];
  const api: any = new Proxy({}, {
    get(_t, prop) {
      if (prop === "then") {
        return (res: any, rej: any) => {
          store.counts[table] = (store.counts[table] ?? 0) + 1;
          let r = store.tables[table] ?? [];
          for (const f of filters) r = r.filter(f);
          return Promise.resolve({ data: r.slice(from, to + 1), error: null, count: r.length }).then(res, rej);
        };
      }
      if (prop === "range") return (a: number, b: number) => { from = a; to = b; return api; };
      if (prop === "limit") return (n: number) => { to = from + n - 1; return api; };
      if (prop === "eq") return (c: string, v: any) => { filters.push((r) => r?.[c] === v); return api; };
      if (prop === "in") return (c: string, vs: any[]) => { const s = new Set(vs); filters.push((r) => s.has(r?.[c])); return api; };
      if (prop === "maybeSingle" || prop === "single") {
        return () => {
          store.counts[`${table}:single`] = (store.counts[`${table}:single`] ?? 0) + 1; // consulta pontual (ex.: useAsaasCharge por linha)
          let r = store.tables[table] ?? [];
          for (const f of filters) r = r.filter(f);
          return Promise.resolve({ data: r[0] ?? null, error: null });
        };
      }
      return () => api;
    },
  });
  return api;
}

export const supabase: any = {
  from: (t: string) => chainFor(t),
  rpc: () => Promise.resolve({ data: [], error: null }),
  functions: { invoke: vi.fn(async () => ({ data: {}, error: null })) },
  auth: {
    getSession: vi.fn(async () => ({ data: { session: { access_token: "tok", user: { id: "u1" } } }, error: null })),
    getUser: vi.fn(async () => ({ data: { user: { id: "u1" } }, error: null })),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
  },
  channel: () => ({ on() { return this; }, subscribe() { return this; }, unsubscribe() {} }),
  removeChannel: () => {},
  storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: "" } }) }) },
};

/** Cronometragem das funções puras (wrappers instalados via vi.mock nos módulos da lib). */
export const perf = { calls: new Map<string, { n: number; ms: number }>() };
export function timed<F extends (...a: any[]) => any>(name: string, fn: F): F {
  return ((...a: any[]) => {
    const t0 = performance.now();
    try { return fn(...a); } finally {
      const e = perf.calls.get(name) ?? { n: 0, ms: 0 };
      e.n++; e.ms += performance.now() - t0; perf.calls.set(name, e);
    }
  }) as F;
}
export const perfSnapshot = () => Object.fromEntries([...perf.calls].map(([k, v]) => [k, { n: v.n, ms: Math.round(v.ms * 10) / 10 }]));
export const perfReset = () => perf.calls.clear();

export function carregarSintetico(n: number): Synth {
  const s = gerarSintetico(n);
  store.tables = {
    fin_view_unificada: s.internals, asaas_charges: s.asaas, fin_lancamentos: s.internals,
    fin_sync_exclusions: [],
    asaas_customers: [...s.asaasMap].map(([asaas_id, name]) => ({ asaas_id, name })),
    advbox_clients: [...s.advboxMap].map(([advbox_id, name]) => ({ advbox_id, name, raw: {} })),
    centros_custo: Object.entries(s.centrosMap).map(([id, nome]) => ({ id, nome, descricao: null })),
    fin_contratos: s.contratos, fin_contrato_lancamentos: s.vinculos,
  };
  store.counts = {};
  return s;
}

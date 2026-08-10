// Hooks de leitura/sincronização do cache local de cadastros do ADVBOX.
// Usados pelo Painel ADVBOX (modal de novo lançamento + aba sincronização).

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

type CacheTable =
  | "advbox_accounts_cache"
  | "advbox_cost_centers_cache"
  | "advbox_categories_cache"
  | "advbox_people_cache";

function useCacheSelect<T = any>(
  table: CacheTable,
  opts: { search?: string; extraFilter?: (q: any) => any; limit?: number; key: string },
) {
  const { search, extraFilter, limit = 100, key } = opts;
  return useQuery<T[]>({
    queryKey: ["advbox-cache", key, search ?? ""],
    queryFn: async () => {
      let q: any = (supabase as any).from(table).select("*").order("nome", { ascending: true }).limit(limit);
      if (extraFilter) q = extraFilter(q);
      if (search && search.trim()) q = q.ilike("nome", `%${search.trim()}%`);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as T[];
    },
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
  });
}

export type AdvboxAccountCache = {
  id: string;
  advbox_id: string;
  nome: string;
  tipo: string | null;
  is_asaas: boolean;
  dados_json: any;
  last_sync_at: string;
};
export function useAdvboxAccountsCache(search?: string) {
  return useCacheSelect<AdvboxAccountCache>("advbox_accounts_cache", { search, key: "accounts" });
}

export type AdvboxCostCenterCache = {
  id: string; advbox_id: string; nome: string; dados_json: any; last_sync_at: string;
};
export function useAdvboxCostCentersCache(search?: string) {
  return useCacheSelect<AdvboxCostCenterCache>("advbox_cost_centers_cache", { search, key: "cost_centers" });
}

export type AdvboxCategoryCache = {
  id: string; advbox_id: string; nome: string; tipo: "receita" | "despesa" | "ambos"; dados_json: any; last_sync_at: string;
};
export function useAdvboxCategoriesCache(tipo?: "receita" | "despesa", search?: string) {
  return useCacheSelect<AdvboxCategoryCache>("advbox_categories_cache", {
    search,
    key: `categories:${tipo ?? "all"}`,
    extraFilter: (q) => (tipo ? q.in("tipo", [tipo, "ambos"]) : q),
  });
}

export type AdvboxPersonCache = {
  id: string;
  advbox_id: string;
  nome: string;
  cpf_cnpj: string | null;
  email: string | null;
  telefone: string | null;
  dados_json: any;
  last_sync_at: string;
};
export function useAdvboxPeopleCache(search?: string) {
  const { search: s, ...rest } = { search };
  return useQuery<AdvboxPersonCache[]>({
    queryKey: ["advbox-cache", "people", s ?? ""],
    queryFn: async () => {
      let q: any = (supabase as any).from("advbox_people_cache").select("*").order("nome", { ascending: true }).limit(50);
      if (s && s.trim()) {
        const term = s.trim();
        q = q.or(`nome.ilike.%${term}%,cpf_cnpj.ilike.%${term}%,email.ilike.%${term}%`);
      }
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as AdvboxPersonCache[];
    },
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
  });
}

// Métricas (última sync + contagem) por tabela
export function useAdvboxCacheStats() {
  return useQuery({
    queryKey: ["advbox-cache", "stats"],
    queryFn: async () => {
      const tables: { k: string; t: CacheTable }[] = [
        { k: "accounts", t: "advbox_accounts_cache" },
        { k: "cost_centers", t: "advbox_cost_centers_cache" },
        { k: "categories", t: "advbox_categories_cache" },
        { k: "people", t: "advbox_people_cache" },
      ];
      const stats: Record<string, { count: number; last_sync_at: string | null }> = {};
      await Promise.all(
        tables.map(async ({ k, t }) => {
          const { count } = await (supabase as any).from(t).select("id", { count: "exact", head: true });
          const { data } = await (supabase as any).from(t).select("last_sync_at").order("last_sync_at", { ascending: false }).limit(1);
          stats[k] = { count: count ?? 0, last_sync_at: data?.[0]?.last_sync_at ?? null };
        }),
      );

      // Transações (origem='advbox' em fin_lancamentos)
      const { count: txCount } = await supabase
        .from("fin_lancamentos")
        .select("id", { count: "exact", head: true })
        .eq("origem", "advbox");
      const { data: txLast } = await supabase
        .from("fin_lancamentos")
        .select("updated_at")
        .eq("origem", "advbox")
        .order("updated_at", { ascending: false })
        .limit(1);
      stats.transactions = { count: txCount ?? 0, last_sync_at: txLast?.[0]?.updated_at ?? null };
      return stats;
    },
    staleTime: 1000 * 30,
    refetchOnWindowFocus: false,
  });
}

export function useSyncAdvboxCadastros() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (kind: "accounts" | "cost_centers" | "categories" | "people" | "all") => {
      // Para "people" e "all", paginar em chunks (ADVBOX tem 2.000+ clientes)
      if (kind === "people" || kind === "all") {
        if (kind === "all") {
          // Sincroniza accounts/categories/cost_centers (rápido, single-shot)
          const { data: d1, error: e1 } = await supabase.functions.invoke(
            "advbox-sync-cadastros",
            { body: { kind: "settings" } }
          );
          if (e1) throw new Error(e1.message);
          if ((d1 as any)?.error) throw new Error((d1 as any).error);
        }

        let offset = 0;
        let totalPeople = 0;
        let chunks = 0;
        const MAX_CHUNKS = 25;

        while (chunks < MAX_CHUNKS) {
          const { data, error } = await supabase.functions.invoke(
            "advbox-sync-cadastros",
            { body: { kind: "people", start_offset: offset, max_pages: 10 } }
          );
          if (error) throw new Error(error.message);
          if ((data as any)?.error) throw new Error((data as any).error);

          const r = (data as any)?.results ?? {};
          totalPeople += Number(r.people || 0);
          chunks++;

          if (r.people_done || r.people_next_offset == null) break;
          offset = Number(r.people_next_offset);
        }
        return { ok: true, results: { people: totalPeople, chunks } };
      }

      const { data, error } = await supabase.functions.invoke(
        "advbox-sync-cadastros",
        { body: { kind } }
      );
      if (error) throw new Error(error.message);
      if ((data as any)?.error) throw new Error((data as any).error);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["advbox-cache"] });
    },
  });
}

export function useSyncAdvboxTransactions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      // Usa a rotina financeira canônica: ela bloqueia transferências internas,
      // espelhos do Asaas e lançamentos-pai que equivalem à soma das parcelas.
      const { data, error } = await supabase.functions.invoke("sync-advbox-financial", { body: {} });
      if (error) throw new Error(error.message);
      if ((data as any)?.error) throw new Error((data as any).error);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["advbox-cache"] });
      qc.invalidateQueries({ queryKey: ["fin_lancamentos"] });
      qc.invalidateQueries({ queryKey: ["painel-transacoes"] });
    },
  });
}

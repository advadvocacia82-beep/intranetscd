import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isPastSaoPaulo } from "@/lib/dateUtils";

/* ============================================================
 * HOOKS DEDICADOS ADVBOX (lendo das tabelas locais persistidas)
 * ============================================================ */

export interface AdvboxLawsuitsParams {
  status?: string;
  phase?: string;
  responsibleId?: number;
  search?: string;
  page?: number;
  pageSize?: number;
}

export function useAdvboxLawsuitsLocal(params: AdvboxLawsuitsParams = {}) {
  const { status, phase, responsibleId, search, page = 0, pageSize = 50 } = params;
  return useQuery({
    queryKey: ["advbox_local", "lawsuits", params],
    queryFn: async () => {
      let q = supabase.from("advbox_lawsuits").select("*", { count: "exact" });
      if (status) q = q.eq("status", status);
      if (phase) q = q.eq("phase", phase);
      if (responsibleId) q = q.eq("responsible_id", responsibleId);
      if (search) q = q.or(`number.ilike.%${search}%,name.ilike.%${search}%,customer_name.ilike.%${search}%`);
      q = q.order("updated_at", { ascending: false }).range(page * pageSize, page * pageSize + pageSize - 1);
      const { data, error, count } = await q;
      if (error) throw error;
      return { data: data ?? [], total: count ?? 0 };
    },
    staleTime: 1000 * 60 * 5,
  });
}

export interface AdvboxMovementsParams {
  lawsuitId?: number;
  dateStart?: string;
  dateEnd?: string;
  type?: string;
  page?: number;
  pageSize?: number;
}

export function useAdvboxMovementsLocal(params: AdvboxMovementsParams = {}) {
  const { lawsuitId, dateStart, dateEnd, type, page = 0, pageSize = 50 } = params;
  return useQuery({
    queryKey: ["advbox_local", "movements", params],
    queryFn: async () => {
      let q = supabase.from("advbox_movements").select("*", { count: "exact" });
      if (lawsuitId) q = q.eq("lawsuit_id", lawsuitId);
      if (dateStart) q = q.gte("date", dateStart);
      if (dateEnd) q = q.lte("date", dateEnd);
      if (type) q = q.eq("type", type);
      q = q.order("date", { ascending: false }).range(page * pageSize, page * pageSize + pageSize - 1);
      const { data, error, count } = await q;
      if (error) throw error;
      return { data: data ?? [], total: count ?? 0 };
    },
    staleTime: 1000 * 60 * 5,
  });
}

export interface AdvboxTasksParams {
  done?: boolean;
  responsibleId?: number;
  overdue?: boolean;
  page?: number;
  pageSize?: number;
}

export function useAdvboxTasksLocal(params: AdvboxTasksParams = {}) {
  const { done, responsibleId, overdue, page = 0, pageSize = 50 } = params;
  return useQuery({
    queryKey: ["advbox_local", "tasks", params],
    queryFn: async () => {
      let q = supabase.from("advbox_tasks").select("*", { count: "exact" });
      if (typeof done === "boolean") q = q.eq("done", done);
      if (responsibleId) q = q.eq("responsible_id", responsibleId);
      q = q.order("date_deadline", { ascending: true, nullsFirst: false }).range(page * pageSize, page * pageSize + pageSize - 1);
      const { data, error, count } = await q;
      if (error) throw error;
      let items = data ?? [];
      // Atrasada: done === false E deadline < hoje SP. Tarefa concluída NUNCA é atrasada.
      if (overdue) items = items.filter((t: any) => !t.done && isPastSaoPaulo(t.date_deadline));
      return { data: items, total: count ?? 0 };
    },
    staleTime: 1000 * 60 * 5,
  });
}

export function useAdvboxClientsLocal(params: { search?: string; page?: number; pageSize?: number } = {}) {
  const { search, page = 0, pageSize = 50 } = params;
  return useQuery({
    queryKey: ["advbox_local", "clients", params],
    queryFn: async () => {
      const term = (search ?? "").trim();

      // Sem termo: lista alfabética paginada padrão.
      if (!term) {
        const { data, error, count } = await supabase
          .from("advbox_clients")
          .select("*", { count: "exact" })
          .order("name", { ascending: true })
          .range(page * pageSize, page * pageSize + pageSize - 1);
        if (error) throw error;
        return { data: data ?? [], total: count ?? 0 };
      }

      // Busca por relevância: startsWith primeiro (nomes começando com o termo),
      // depois contains em qualquer lugar do nome/documento/email.
      // Traz até `pageSize` (50 default) — sem filtro de status. Server-side.
      const safe = term.replace(/[%,()]/g, " ").trim();

      const [startsRes, containsRes] = await Promise.all([
        supabase
          .from("advbox_clients")
          .select("*")
          .ilike("name", `${safe}%`)
          .order("name", { ascending: true })
          .limit(pageSize),
        supabase
          .from("advbox_clients")
          .select("*")
          .or(`name.ilike.%${safe}%,document.ilike.%${safe}%,email.ilike.%${safe}%`)
          .order("name", { ascending: true })
          .limit(pageSize),
      ]);
      if (startsRes.error) throw startsRes.error;
      if (containsRes.error) throw containsRes.error;

      const seen = new Set<number>();
      const merged: any[] = [];
      for (const row of [...(startsRes.data ?? []), ...(containsRes.data ?? [])] as any[]) {
        const key = row.advbox_id ?? row.document ?? row.name;
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(row);
        if (merged.length >= pageSize) break;
      }
      return { data: merged, total: merged.length };
    },
    staleTime: 1000 * 60 * 5,
  });
}

export function useAdvboxDashboardCache() {
  return useQuery({
    queryKey: ["advbox_local", "dashboard_cache"],
    queryFn: async () => {
      const { data, error } = await supabase.from("advbox_dashboard_cache").select("*").eq("id", "singleton").maybeSingle();
      if (error) throw error;
      return data;
    },
    staleTime: 1000 * 30,
  });
}

export function useAdvboxSyncRuns(limit = 10) {
  return useQuery({
    queryKey: ["advbox_local", "sync_runs", limit],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("advbox_sync_runs")
        .select("*")
        .order("started_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 1000 * 30,
  });
}

/* ============================================================
 * MUTATIONS — disparar sync manualmente
 * ============================================================ */

type SyncFn =
  | "advbox-lawsuits-sync"
  | "advbox-movements-sync"
  | "advbox-tasks-sync"
  | "advbox-clients-sync"
  | "advbox-backfill-movements"
  | "advbox-health-check"
  | "advbox-orchestrator-tick";

export function useAdvboxSync() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (fn: SyncFn) => {
      const { data, error } = await supabase.functions.invoke(fn, { body: {} });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["advbox_local"] });
    },
  });
}

/* ============================================================
 * BI agregado — junta lawsuits + tasks + movements + fin_lancamentos
 * Mantém payload enxuto; agregações pesadas ocorrem no front.
 * ============================================================ */

export interface BIFilters {
  dateStart?: string;
  dateEnd?: string;
  area?: string;
  responsibleName?: string;
  phase?: string;
}

export function useAdvboxBI(filters: BIFilters = {}) {
  return useQuery({
    queryKey: ["advbox_local", "bi", filters],
    queryFn: async () => {
      // Paginação completa: PostgREST trunca silenciosamente em 1000 linhas.
      // BI precisa do conjunto inteiro para KPIs corretos.
      const { fetchAllPaginated } = await import("@/lib/supabase-paginate");

      const lawsuitsP = fetchAllPaginated((from, to) => {
        let lq = supabase
          .from("advbox_lawsuits")
          .select("advbox_id,number,name,status,phase,area,responsible_id,responsible_name,customer_name,value,distribuicao_at,encerrado_at,raw")
          .range(from, to);
        if (filters.area) lq = lq.eq("area", filters.area);
        if (filters.phase) lq = lq.eq("phase", filters.phase);
        if (filters.responsibleName) lq = lq.eq("responsible_name", filters.responsibleName);
        if (filters.dateStart) lq = lq.gte("distribuicao_at", filters.dateStart);
        if (filters.dateEnd) lq = lq.lte("distribuicao_at", filters.dateEnd);
        return lq as any;
      });

      const tasksP = fetchAllPaginated((from, to) => {
        let tq = supabase
          .from("advbox_tasks")
          .select("advbox_id,title,done,date_deadline,start_date,responsible_id,responsible_name,priority,raw")
          .range(from, to);
        if (filters.responsibleName) tq = tq.eq("responsible_name", filters.responsibleName);
        if (filters.dateStart) tq = tq.gte("date_deadline", filters.dateStart);
        if (filters.dateEnd) tq = tq.lte("date_deadline", filters.dateEnd);
        return tq as any;
      });

      const movementsP = fetchAllPaginated((from, to) => {
        let mq = supabase
          .from("advbox_movements")
          .select("advbox_id,date,type,description,lawsuit_id,user_name,raw")
          .range(from, to);
        if (filters.dateStart) mq = mq.gte("date", filters.dateStart);
        if (filters.dateEnd) mq = mq.lte("date", filters.dateEnd);
        return mq as any;
      });

      const financeiroP = fetchAllPaginated((from, to) => {
        let fq = supabase
          .from("fin_lancamentos")
          .select("id,tipo,valor,data_vencimento,data_pagamento,status,categoria,cliente_nome,processo_id,descricao,origem")
          .range(from, to);
        if (filters.dateStart) fq = fq.gte("data_vencimento", filters.dateStart);
        if (filters.dateEnd) fq = fq.lte("data_vencimento", filters.dateEnd);
        return fq as any;
      }).catch((e) => { console.warn("[useAdvboxBI] financeiro indisponível (RLS?)", e); return [] as any[]; });

      const [lawsuits, tasks, movements, financeiro] = await Promise.all([
        lawsuitsP, tasksP, movementsP, financeiroP,
      ]);
      console.log(`[useAdvboxBI] paginado: lawsuits=${lawsuits.length} tasks=${tasks.length} movements=${movements.length} financeiro=${financeiro.length}`);
      return { lawsuits, tasks, movements, financeiro };
    },
    staleTime: 1000 * 60 * 5,
  });
}


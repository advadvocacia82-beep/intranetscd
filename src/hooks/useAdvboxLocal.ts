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
      let q = supabase.from("advbox_clients").select("*", { count: "exact" });
      if (search) q = q.or(`name.ilike.%${search}%,document.ilike.%${search}%,email.ilike.%${search}%`);
      q = q.order("name", { ascending: true }).range(page * pageSize, page * pageSize + pageSize - 1);
      const { data, error, count } = await q;
      if (error) throw error;
      return { data: data ?? [], total: count ?? 0 };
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
 * BI agregado (inicial — vai ser expandido na Rodada B)
 * ============================================================ */

export function useAdvboxBI(_params: { dateStart?: string; dateEnd?: string; area?: string; responsibleId?: number } = {}) {
  return useQuery({
    queryKey: ["advbox_local", "bi", _params],
    queryFn: async () => {
      const [lawsuits, tasks, movements] = await Promise.all([
        supabase.from("advbox_lawsuits").select("status,phase,area,responsible_name,value,distribuicao_at,encerrado_at"),
        supabase.from("advbox_tasks").select("done,date_deadline,responsible_name,priority"),
        supabase.from("advbox_movements").select("date,type"),
      ]);
      return {
        lawsuits: lawsuits.data ?? [],
        tasks: tasks.data ?? [],
        movements: movements.data ?? [],
      };
    },
    staleTime: 1000 * 60 * 5,
  });
}

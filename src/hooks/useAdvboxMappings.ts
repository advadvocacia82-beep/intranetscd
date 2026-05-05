import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type MapTable =
  | "advbox_categories_map"
  | "advbox_cost_centers_map"
  | "advbox_bank_accounts_map"
  | "advbox_users_map";

export interface MapRow {
  id: string;
  nome: string;
  advbox_id: number | null;
  tipo?: string | null;
}

export function useAdvboxMappings(table: MapTable) {
  return useQuery({
    queryKey: ["advbox_mapping", table],
    queryFn: async () => {
      const { data, error } = await supabase
        .from(table as any)
        .select("*")
        .order("nome", { ascending: true });
      if (error) throw error;
      return ((data ?? []) as unknown) as MapRow[];
    },
    staleTime: 1000 * 60 * 2,
  });
}

export function useUpdateMapping(table: MapTable) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, advbox_id }: { id: string; advbox_id: number | null }) => {
      const { error } = await supabase
        .from(table as any)
        .update({ advbox_id })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["advbox_mapping", table] }),
  });
}

export function useRetryAdvboxSync() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data: pendentes, error } = await supabase
        .from("fin_lancamentos")
        .select("id")
        .eq("pendente_sync_advbox", true)
        .limit(200);
      if (error) throw error;
      const ids = (pendentes ?? []).map((p: any) => p.id);
      if (ids.length === 0) return { pushed: 0, pending: 0 };
      const { data, error: fnErr } = await supabase.functions.invoke(
        "push-advbox-transaction",
        { body: { lancamento_ids: ids } },
      );
      if (fnErr) throw fnErr;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["fin_lancamentos"] }),
  });
}

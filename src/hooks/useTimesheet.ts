import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface TimesheetRegistro {
  id: string;
  user_id: string;
  processo_id: string | null;
  cliente_id: string | null;
  descricao: string;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  horas_calculadas: number;
  valor_hora: number;
  created_at: string;
  updated_at: string;
}

export function useTimesheetRegistros(filters?: { userId?: string; clienteId?: string; processoId?: string; dataInicio?: string; dataFim?: string }) {
  return useQuery({
    queryKey: ["timesheet_registros", filters],
    queryFn: async () => {
      let q = supabase.from("timesheet_registros").select("*").order("data", { ascending: false });
      if (filters?.userId) q = q.eq("user_id", filters.userId);
      if (filters?.clienteId) q = q.eq("cliente_id", filters.clienteId);
      if (filters?.processoId) q = q.eq("processo_id", filters.processoId);
      if (filters?.dataInicio) q = q.gte("data", filters.dataInicio);
      if (filters?.dataFim) q = q.lte("data", filters.dataFim);
      const { data, error } = await q;
      if (error) throw error;
      return data as TimesheetRegistro[];
    },
  });
}

export function useCreateTimesheet() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (values: Partial<TimesheetRegistro>) => {
      const { error } = await supabase.from("timesheet_registros").insert({ ...values, user_id: user!.id } as any);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["timesheet_registros"] }); toast.success("Horas registradas!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateTimesheet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...values }: Partial<TimesheetRegistro> & { id: string }) => {
      const { error } = await supabase.from("timesheet_registros").update(values as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["timesheet_registros"] }); toast.success("Registro atualizado!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteTimesheet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("timesheet_registros").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["timesheet_registros"] }); toast.success("Registro excluído!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}

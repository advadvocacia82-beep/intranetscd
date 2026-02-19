import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface Sala {
  id: string;
  nome: string;
  capacidade: number;
  recursos: string[];
  localizacao: string | null;
  ativo: boolean;
  created_at: string;
}

export interface Reserva {
  id: string;
  sala_id: string;
  user_id: string;
  assunto: string;
  data_reserva: string;
  hora_inicio: string;
  hora_fim: string;
  participantes: string[];
  status: string;
  created_at: string;
  updated_at: string;
  salas_reuniao?: Sala;
}

export function useSalas() {
  return useQuery({
    queryKey: ["salas_reuniao"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("salas_reuniao")
        .select("*")
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return data as Sala[];
    },
  });
}

export function useReservas() {
  return useQuery({
    queryKey: ["reservas_salas"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reservas_salas")
        .select("*, salas_reuniao(*)")
        .eq("status", "ativa")
        .order("data_reserva", { ascending: true });
      if (error) throw error;
      return data as Reserva[];
    },
  });
}

export function useCreateReserva() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (v: Omit<Reserva, "id" | "user_id" | "status" | "created_at" | "updated_at" | "salas_reuniao">) => {
      // Check for conflicts
      const { data: conflicts } = await supabase
        .from("reservas_salas")
        .select("id")
        .eq("sala_id", v.sala_id)
        .eq("data_reserva", v.data_reserva)
        .eq("status", "ativa")
        .or(`hora_inicio.lt.${v.hora_fim},hora_fim.gt.${v.hora_inicio}`);
      if (conflicts && conflicts.length > 0) {
        throw new Error("Conflito de horário: esta sala já está reservada neste período.");
      }
      const { error } = await supabase.from("reservas_salas").insert({
        ...v,
        user_id: user!.id,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["reservas_salas"] });
      toast.success("Sala reservada com sucesso!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useCancelReserva() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("reservas_salas").update({ status: "cancelada" }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["reservas_salas"] });
      toast.success("Reserva cancelada!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

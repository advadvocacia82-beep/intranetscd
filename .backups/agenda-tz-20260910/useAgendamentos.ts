import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";

export interface Agendamento {
  id: string;
  user_id?: string;
  cliente_nome: string;
  cliente_telefone?: string | null;
  tipo_atendimento?: string | null;
  data_hora: string;
  data_hora_fim?: string | null;
  observacoes?: string | null;
  google_event_id?: string | null;
  origem: string;
  status: string;
  created_at?: string;
  local?: string | null;
  titulo?: string | null;
  descricao?: string | null;
  participantes?: string[] | null;
  lembretes_minutos?: number[] | null;
  gerar_meet?: boolean | null;
  meet_link?: string | null;
  google_html_link?: string | null;
}

export interface AgendamentoInput {
  cliente_nome: string;
  cliente_telefone?: string;
  tipo_atendimento?: string;
  data_hora: string;
  data_hora_fim?: string;
  observacoes?: string;
  origem?: string;
  titulo?: string;
  descricao?: string;
  local?: string;
  participantes?: string[];
  lembretes_minutos?: number[];
  gerar_meet?: boolean;
}


// ─── Google Calendar Connection Status ───
export function useGoogleCalendarStatus() {
  return useQuery({
    queryKey: ["google-calendar-status"],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return { connected: false };

      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-calendar-auth?action=status`,
        {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
        }
      );
      const json = await res.json();
      return { connected: json.connected === true };
    },
    staleTime: 1000 * 60 * 5,
  });
}

// ─── Get Google OAuth URL ───
export function useGoogleCalendarConnect() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: async () => {
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-calendar-auth?action=authorize`,
        {
          headers: {
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
        }
      );
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        throw new Error("Falha ao gerar URL de autorização");
      }
    },
    onError: () => toast({ title: "Erro ao conectar Google Calendar", variant: "destructive" }),
  });
}

// ─── List Events (merged local + Google) ───
export function useAgendamentos(timeMin?: string, timeMax?: string) {
  return useQuery<Agendamento[]>({
    queryKey: ["agendamentos", timeMin, timeMax],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return [];

      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-calendar-sync`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ action: "list", timeMin, timeMax }),
        }
      );
      const data = await res.json();
      return (data.events || []).filter((e: Agendamento) => e.status !== "cancelado");
    },
    staleTime: 1000 * 60 * 2,
  });
}

// ─── Create Agendamento ───
export function useCreateAgendamento() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (values: AgendamentoInput) => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Not authenticated");

      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-calendar-sync`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ action: "create", ...values }),
        }
      );
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (data: any) => {
      qc.invalidateQueries({ queryKey: ["agendamentos"] });
      const conflitos = Array.isArray(data?.conflitos) ? data.conflitos.length : 0;
      toast({
        title: data?.duplicado_evitado ? "Este agendamento já existia" : "Agendamento criado!",
        description: data?.aviso
          || (conflitos ? `Atenção: há ${conflitos} outro(s) compromisso(s) no mesmo horário.` : undefined),
      });
    },

    onError: (e) => toast({ title: "Erro ao criar agendamento", description: e.message, variant: "destructive" }),
  });
}

// ─── Update Agendamento ───
export function useUpdateAgendamento() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (values: { id: string; [key: string]: any }) => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Not authenticated");

      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-calendar-sync`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ action: "update", ...values }),
        }
      );
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (data: any) => {
      qc.invalidateQueries({ queryKey: ["agendamentos"] });
      toast({ title: "Agendamento atualizado!", description: data?.aviso || undefined });
    },

    onError: (e) => toast({ title: "Erro ao atualizar", description: e.message, variant: "destructive" }),
  });
}

// ─── Delete (Cancel) Agendamento ───
export function useDeleteAgendamento() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: string) => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Not authenticated");

      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-calendar-sync`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ action: "delete", id }),
        }
      );
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["agendamentos"] });
      toast({ title: "Agendamento cancelado" });
    },
    onError: (e) => toast({ title: "Erro ao cancelar", description: e.message, variant: "destructive" }),
  });
}

// ─── Available Slots ───
export function useAvailableSlots(date: string | null) {
  return useQuery({
    queryKey: ["available-slots", date],
    queryFn: async () => {
      if (!date) return { slots: [] };
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return { slots: [] };

      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-calendar-sync`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ action: "available-slots", date }),
        }
      );
      return await res.json();
    },
    enabled: !!date,
    staleTime: 1000 * 60,
  });
}

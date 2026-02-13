import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";

// ─── Galeria de Eventos ─────────────────────────────────────
export function useEventos() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();

  const eventosQuery = useQuery({
    queryKey: ["eventos_galeria"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("eventos_galeria")
        .select("*")
        .order("data_evento", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const midiasQuery = (eventoId: string) =>
    useQuery({
      queryKey: ["evento_midias", eventoId],
      queryFn: async () => {
        const { data, error } = await supabase
          .from("evento_midias")
          .select("*")
          .eq("evento_id", eventoId)
          .order("created_at", { ascending: false });
        if (error) throw error;
        return data;
      },
      enabled: !!eventoId,
    });

  const createEvento = useMutation({
    mutationFn: async (values: { titulo: string; descricao?: string; data_evento: string }) => {
      const { data, error } = await supabase
        .from("eventos_galeria")
        .insert({ ...values, created_by: user!.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["eventos_galeria"] });
      toast({ title: "Evento criado com sucesso!" });
    },
    onError: () => toast({ title: "Erro ao criar evento", variant: "destructive" }),
  });

  const deleteEvento = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("eventos_galeria").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["eventos_galeria"] });
      toast({ title: "Evento excluído" });
    },
  });

  const uploadMidia = useMutation({
    mutationFn: async ({ eventoId, file }: { eventoId: string; file: File }) => {
      const path = `${eventoId}/${Date.now()}_${file.name}`;
      const { error: upErr } = await supabase.storage.from("eventos").upload(path, file);
      if (upErr) throw upErr;
      const { data: urlData } = supabase.storage.from("eventos").getPublicUrl(path);
      const { error } = await supabase.from("evento_midias").insert({
        evento_id: eventoId,
        file_url: urlData.publicUrl,
        file_name: file.name,
        file_type: file.type,
        file_size: file.size,
        uploaded_by: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["evento_midias", vars.eventoId] });
      toast({ title: "Mídia enviada!" });
    },
    onError: () => toast({ title: "Erro ao enviar mídia", variant: "destructive" }),
  });

  return { eventosQuery, midiasQuery, createEvento, deleteEvento, uploadMidia };
}

// ─── Agenda ─────────────────────────────────────────────────
export function useAgenda() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();

  const agendaQuery = useQuery({
    queryKey: ["agenda_eventos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("agenda_eventos")
        .select("*")
        .order("data_inicio", { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  const createAgendaEvento = useMutation({
    mutationFn: async (values: {
      titulo: string;
      descricao?: string;
      data_inicio: string;
      data_fim?: string;
      local?: string;
      lembrete?: string;
      cor?: string;
    }) => {
      const { data, error } = await supabase
        .from("agenda_eventos")
        .insert({ ...values, created_by: user!.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["agenda_eventos"] });
      toast({ title: "Evento agendado!" });
    },
    onError: () => toast({ title: "Erro ao agendar evento", variant: "destructive" }),
  });

  const deleteAgendaEvento = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("agenda_eventos").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["agenda_eventos"] });
      toast({ title: "Evento removido" });
    },
  });

  return { agendaQuery, createAgendaEvento, deleteAgendaEvento };
}

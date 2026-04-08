import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface TarefaWhatsappEnvio {
  id: string;
  advbox_post_id: number;
  colaborador_id: string | null;
  numero_whatsapp: string | null;
  mensagem: string | null;
  status_envio: string | null;
  retorno_api: any;
  erro_envio: string | null;
  enviado_por: string | null;
  sent_at: string;
  created_at: string;
}

export function useTarefaEnvios(advboxPostId?: number) {
  return useQuery({
    queryKey: ["tarefa-envios", advboxPostId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tarefas_whatsapp_envios")
        .select("*")
        .eq("advbox_post_id", advboxPostId!)
        .order("sent_at", { ascending: false });
      if (error) throw error;
      return data as TarefaWhatsappEnvio[];
    },
    enabled: !!advboxPostId,
  });
}

export function useAllEnvios() {
  return useQuery({
    queryKey: ["tarefa-envios-all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tarefas_whatsapp_envios")
        .select("*")
        .order("sent_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data as TarefaWhatsappEnvio[];
    },
  });
}

export function useEnviarTarefaWhatsapp() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({
      advboxPostId,
      colaboradorId,
      whatsapp,
      mensagem,
    }: {
      advboxPostId: number;
      colaboradorId: string;
      whatsapp: string;
      mensagem: string;
    }) => {
      const { data: { session } } = await supabase.auth.getSession();
      const userId = session?.user?.id;

      // Send via zapi-send-message
      const { data: zapiResult, error: zapiError } = await supabase.functions.invoke("zapi-send-message", {
        body: { phone: whatsapp, content: mensagem, messageType: "text" },
      });

      const statusEnvio = zapiError ? "erro" : "enviado";
      const erroEnvio = zapiError ? String(zapiError) : null;

      // Log the send
      await supabase.from("tarefas_whatsapp_envios").insert({
        advbox_post_id: advboxPostId,
        colaborador_id: colaboradorId,
        numero_whatsapp: whatsapp,
        mensagem,
        status_envio: statusEnvio,
        retorno_api: zapiResult || null,
        erro_envio: erroEnvio,
        enviado_por: userId || null,
      });

      // Log in history
      await supabase.from("tarefas_historico").insert({
        advbox_post_id: advboxPostId,
        tipo_evento: "whatsapp_enviado",
        descricao: `WhatsApp enviado para ${whatsapp}`,
        usuario_id: userId || null,
      });

      if (zapiError) throw new Error("Falha ao enviar WhatsApp");
      return zapiResult;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tarefa-envios"] });
      qc.invalidateQueries({ queryKey: ["tarefa-historico"] });
      toast.success("WhatsApp enviado com sucesso!");
    },
    onError: (e) => toast.error(e.message),
  });
}

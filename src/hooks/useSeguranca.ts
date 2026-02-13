import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";

// ─── Access Logs ────────────────────────────────────────────
export function useAccessLogs() {
  return useQuery({
    queryKey: ["access_logs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("access_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return data;
    },
  });
}

export function useLogAccess() {
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (event: { event_type: string; status: string; details?: string }) => {
      if (!user) return;
      const { error } = await supabase.from("access_logs").insert({
        user_id: user.id,
        user_email: user.email,
        event_type: event.event_type,
        status: event.status,
        details: event.details,
        user_agent: navigator.userAgent,
      });
      if (error) throw error;
    },
  });
}

// ─── LGPD Consentimentos ────────────────────────────────────
export function useLgpdConsentimentos() {
  const { toast } = useToast();
  const qc = useQueryClient();

  const consentimentosQuery = useQuery({
    queryKey: ["lgpd_consentimentos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("lgpd_consentimentos")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const revogarConsentimento = useMutation({
    mutationFn: async ({ id, justificativa, adminId }: { id: string; justificativa: string; adminId: string }) => {
      const { error } = await supabase
        .from("lgpd_consentimentos")
        .update({
          status: "revogado",
          revogado_em: new Date().toISOString(),
          revogado_por: adminId,
          justificativa_revogacao: justificativa,
        })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["lgpd_consentimentos"] });
      toast({ title: "Consentimento revogado" });
    },
    onError: () => toast({ title: "Erro ao revogar", variant: "destructive" }),
  });

  return { consentimentosQuery, revogarConsentimento };
}

// ─── LGPD Anonimizações ────────────────────────────────────
export function useLgpdAnonimizacoes() {
  const { toast } = useToast();
  const qc = useQueryClient();

  const anonimizacoesQuery = useQuery({
    queryKey: ["lgpd_anonimizacoes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("lgpd_anonimizacoes")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const anonimizar = useMutation({
    mutationFn: async ({
      targetUserId,
      adminUserId,
      dados,
      justificativa,
    }: {
      targetUserId: string;
      adminUserId: string;
      dados: string[];
      justificativa: string;
    }) => {
      // Anonymize profile data
      const { error: profileErr } = await supabase
        .from("profiles")
        .update({
          full_name: "[ANONIMIZADO]",
          phone: null,
          cpf: null,
          cep: null,
          address: null,
          address_number: null,
          complement: null,
          neighborhood: null,
          city: null,
          state: null,
          avatar_url: null,
          birth_date: null,
        })
        .eq("user_id", targetUserId);
      if (profileErr) throw profileErr;

      // Log the anonymization
      const { error } = await supabase.from("lgpd_anonimizacoes").insert({
        target_user_id: targetUserId,
        admin_user_id: adminUserId,
        dados_anonimizados: dados,
        justificativa,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["lgpd_anonimizacoes"] });
      toast({ title: "Dados anonimizados com sucesso" });
    },
    onError: () => toast({ title: "Erro na anonimização", variant: "destructive" }),
  });

  return { anonimizacoesQuery, anonimizar };
}

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

// ---- Integrações ----
export function useIntegracoes() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const integracoes = useQuery({
    queryKey: ["integracoes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("integracoes" as any)
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!user,
  });

  const criarIntegracao = useMutation({
    mutationFn: async (values: any) => {
      const { error } = await supabase
        .from("integracoes" as any)
        .insert({ ...values, created_by: user?.id } as any);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["integracoes"] }); toast.success("Integração criada!"); },
    onError: (e: any) => toast.error(e.message),
  });

  const atualizarIntegracao = useMutation({
    mutationFn: async ({ id, ...values }: any) => {
      const { error } = await supabase
        .from("integracoes" as any)
        .update(values as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["integracoes"] }); toast.success("Integração atualizada!"); },
    onError: (e: any) => toast.error(e.message),
  });

  const excluirIntegracao = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("integracoes" as any).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["integracoes"] }); toast.success("Integração removida!"); },
    onError: (e: any) => toast.error(e.message),
  });

  const logs = useQuery({
    queryKey: ["integracao-logs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("integracao_logs" as any)
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!user,
  });

  return { integracoes, criarIntegracao, atualizarIntegracao, excluirIntegracao, logs };
}

// ---- Social ----
export function useSocial() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const contas = useQuery({
    queryKey: ["social-contas"],
    queryFn: async () => {
      const { data, error } = await supabase.from("social_contas" as any).select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!user,
  });

  const posts = useQuery({
    queryKey: ["social-posts"],
    queryFn: async () => {
      const { data, error } = await supabase.from("social_posts" as any).select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!user,
  });

  const mencoes = useQuery({
    queryKey: ["social-mencoes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("social_mencoes" as any).select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!user,
  });

  const criarPost = useMutation({
    mutationFn: async (values: any) => {
      const { error } = await supabase.from("social_posts" as any).insert({ ...values, created_by: user?.id } as any);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["social-posts"] }); toast.success("Post criado!"); },
    onError: (e: any) => toast.error(e.message),
  });

  const criarConta = useMutation({
    mutationFn: async (values: any) => {
      const { error } = await supabase.from("social_contas" as any).insert({ ...values, created_by: user?.id } as any);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["social-contas"] }); toast.success("Conta conectada!"); },
    onError: (e: any) => toast.error(e.message),
  });

  return { contas, posts, mencoes, criarPost, criarConta };
}

// ---- Email Marketing ----
export function useEmailMarketing() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const campanhas = useQuery({
    queryKey: ["email-campanhas"],
    queryFn: async () => {
      const { data, error } = await supabase.from("email_campanhas" as any).select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!user,
  });

  const segmentos = useQuery({
    queryKey: ["email-segmentos"],
    queryFn: async () => {
      const { data, error } = await supabase.from("email_segmentos" as any).select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!user,
  });

  const criarCampanha = useMutation({
    mutationFn: async (values: any) => {
      const { error } = await supabase.from("email_campanhas" as any).insert({ ...values, created_by: user?.id } as any);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["email-campanhas"] }); toast.success("Campanha criada!"); },
    onError: (e: any) => toast.error(e.message),
  });

  const criarSegmento = useMutation({
    mutationFn: async (values: any) => {
      const { error } = await supabase.from("email_segmentos" as any).insert({ ...values, created_by: user?.id } as any);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["email-segmentos"] }); toast.success("Segmento criado!"); },
    onError: (e: any) => toast.error(e.message),
  });

  return { campanhas, segmentos, criarCampanha, criarSegmento };
}

// ---- Assinatura Eletrônica ----
export function useAssinaturas() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const solicitacoes = useQuery({
    queryKey: ["assinatura-solicitacoes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("assinatura_solicitacoes" as any).select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!user,
  });

  const criarSolicitacao = useMutation({
    mutationFn: async (values: any) => {
      const { error } = await supabase.from("assinatura_solicitacoes" as any).insert({ ...values, created_by: user?.id } as any);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["assinatura-solicitacoes"] }); toast.success("Solicitação de assinatura criada!"); },
    onError: (e: any) => toast.error(e.message),
  });

  const atualizarSolicitacao = useMutation({
    mutationFn: async ({ id, ...values }: any) => {
      const { error } = await supabase.from("assinatura_solicitacoes" as any).update(values as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["assinatura-solicitacoes"] }); toast.success("Solicitação atualizada!"); },
    onError: (e: any) => toast.error(e.message),
  });

  return { solicitacoes, criarSolicitacao, atualizarSolicitacao };
}

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface Solicitacao {
  id: string;
  tipo: string;
  assunto: string;
  descricao: string | null;
  status: string;
  solicitante_id: string;
  responsavel_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Comentario {
  id: string;
  solicitacao_id: string;
  autor_id: string;
  conteudo: string;
  created_at: string;
}

export function useSolicitacoes(adminView = false) {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: solicitacoes = [], isLoading } = useQuery({
    queryKey: ["solicitacoes", adminView],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("solicitacoes_admin")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Solicitacao[];
    },
    enabled: !!user,
  });

  const createSolicitacao = useMutation({
    mutationFn: async (input: { tipo: string; assunto: string; descricao?: string }) => {
      const { error } = await supabase.from("solicitacoes_admin").insert({
        ...input,
        solicitante_id: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["solicitacoes"] });
      toast.success("Solicitação enviada com sucesso");
    },
    onError: () => toast.error("Erro ao enviar solicitação"),
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase
        .from("solicitacoes_admin")
        .update({ status, updated_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["solicitacoes"] });
      toast.success("Status atualizado");
    },
    onError: () => toast.error("Erro ao atualizar status"),
  });

  const cancelSolicitacao = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("solicitacoes_admin")
        .update({ status: "cancelada", updated_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["solicitacoes"] });
      toast.success("Solicitação cancelada");
    },
    onError: () => toast.error("Erro ao cancelar solicitação"),
  });

  return { solicitacoes, isLoading, createSolicitacao, updateStatus, cancelSolicitacao };
}

export function useComentarios(solicitacaoId: string) {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: comentarios = [], isLoading } = useQuery({
    queryKey: ["solicitacao-comentarios", solicitacaoId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("solicitacoes_comentarios")
        .select("*")
        .eq("solicitacao_id", solicitacaoId)
        .order("created_at");
      if (error) throw error;
      return data as Comentario[];
    },
    enabled: !!solicitacaoId,
  });

  const addComentario = useMutation({
    mutationFn: async (conteudo: string) => {
      const { error } = await supabase.from("solicitacoes_comentarios").insert({
        solicitacao_id: solicitacaoId,
        autor_id: user!.id,
        conteudo,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["solicitacao-comentarios", solicitacaoId] });
      toast.success("Comentário adicionado");
    },
    onError: () => toast.error("Erro ao adicionar comentário"),
  });

  return { comentarios, isLoading, addComentario };
}

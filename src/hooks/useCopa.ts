import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";

export interface CopaInsumo {
  id: string;
  nome: string;
  unidade_medida: string;
  quantidade_estoque: number;
  quantidade_minima: number;
  localizacao: string | null;
  ativo: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface SolicitacaoReposicao {
  id: string;
  insumo_id: string;
  quantidade_solicitada: number;
  status: string;
  observacoes: string | null;
  usuario_solicitante_id: string;
  data_aprovacao: string | null;
  created_at: string;
  updated_at: string;
  insumo?: CopaInsumo;
}

export interface EscalaLimpeza {
  id: string;
  data: string;
  responsavel_id: string;
  turno: string;
  observacoes: string | null;
  concluida: boolean;
  data_conclusao: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export function useCopaInsumos() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: insumos = [], isLoading } = useQuery({
    queryKey: ["copa_insumos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("copa_insumos")
        .select("*")
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return data as CopaInsumo[];
    },
    enabled: !!user,
  });

  const createInsumo = useMutation({
    mutationFn: async (values: Omit<CopaInsumo, "id" | "created_by" | "created_at" | "updated_at">) => {
      const { error } = await supabase.from("copa_insumos").insert({
        ...values,
        created_by: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["copa_insumos"] });
      toast({ title: "Insumo cadastrado com sucesso!" });
    },
    onError: () => toast({ title: "Erro ao cadastrar insumo", variant: "destructive" }),
  });

  const updateInsumo = useMutation({
    mutationFn: async ({ id, ...values }: Partial<CopaInsumo> & { id: string }) => {
      const { error } = await supabase.from("copa_insumos").update(values).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["copa_insumos"] });
      toast({ title: "Insumo atualizado!" });
    },
    onError: () => toast({ title: "Erro ao atualizar insumo", variant: "destructive" }),
  });

  const deleteInsumo = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("copa_insumos").update({ ativo: false }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["copa_insumos"] });
      toast({ title: "Insumo removido!" });
    },
    onError: () => toast({ title: "Erro ao remover insumo", variant: "destructive" }),
  });

  return { insumos, isLoading, createInsumo, updateInsumo, deleteInsumo };
}

export function useSolicitacoesReposicao() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: solicitacoes = [], isLoading } = useQuery({
    queryKey: ["copa_solicitacoes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("copa_solicitacoes_reposicao")
        .select("*, insumo:copa_insumos(nome, unidade_medida)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as (SolicitacaoReposicao & { insumo: Pick<CopaInsumo, "nome" | "unidade_medida"> })[];
    },
    enabled: !!user,
  });

  const createSolicitacao = useMutation({
    mutationFn: async (values: { insumo_id: string; quantidade_solicitada: number; observacoes?: string }) => {
      const { error } = await supabase.from("copa_solicitacoes_reposicao").insert({
        ...values,
        usuario_solicitante_id: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["copa_solicitacoes"] });
      toast({ title: "Solicitação enviada!" });
    },
    onError: () => toast({ title: "Erro ao enviar solicitação", variant: "destructive" }),
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const updates: Record<string, unknown> = { status };
      if (status === "aprovada") updates.data_aprovacao = new Date().toISOString();
      const { error } = await supabase.from("copa_solicitacoes_reposicao").update(updates).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["copa_solicitacoes"] });
      toast({ title: "Status atualizado!" });
    },
    onError: () => toast({ title: "Erro ao atualizar status", variant: "destructive" }),
  });

  return { solicitacoes, isLoading, createSolicitacao, updateStatus };
}

export function useEscalaLimpeza() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: escalas = [], isLoading } = useQuery({
    queryKey: ["copa_escala"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("copa_escala_limpeza")
        .select("*")
        .order("data", { ascending: false });
      if (error) throw error;
      return data as EscalaLimpeza[];
    },
    enabled: !!user,
  });

  const createEscala = useMutation({
    mutationFn: async (values: Omit<EscalaLimpeza, "id" | "created_by" | "created_at" | "updated_at" | "concluida" | "data_conclusao">) => {
      const { error } = await supabase.from("copa_escala_limpeza").insert({
        ...values,
        created_by: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["copa_escala"] });
      toast({ title: "Escala adicionada!" });
    },
    onError: () => toast({ title: "Erro ao adicionar escala", variant: "destructive" }),
  });

  const updateEscala = useMutation({
    mutationFn: async ({ id, ...values }: Partial<EscalaLimpeza> & { id: string }) => {
      const { error } = await supabase.from("copa_escala_limpeza").update(values).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["copa_escala"] });
      toast({ title: "Escala atualizada!" });
    },
    onError: () => toast({ title: "Erro ao atualizar escala", variant: "destructive" }),
  });

  const marcarConcluida = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("copa_escala_limpeza")
        .update({ concluida: true, data_conclusao: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["copa_escala"] });
      toast({ title: "Escala marcada como concluída!" });
    },
    onError: () => toast({ title: "Erro", variant: "destructive" }),
  });

  const deleteEscala = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("copa_escala_limpeza").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["copa_escala"] });
      toast({ title: "Escala removida!" });
    },
    onError: () => toast({ title: "Erro ao remover escala", variant: "destructive" }),
  });

  return { escalas, isLoading, createEscala, updateEscala, marcarConcluida, deleteEscala };
}

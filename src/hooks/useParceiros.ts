import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";

export interface ParceiroFornecedor {
  id: string;
  nome_empresa: string;
  cnpj: string | null;
  tipo: string;
  contato_principal: string | null;
  email_contato: string | null;
  telefone_contato: string | null;
  endereco: string | null;
  servicos_produtos: string | null;
  ativo: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ParceiroAvaliacao {
  id: string;
  parceiro_id: string;
  avaliador_id: string;
  data_avaliacao: string;
  pontuacao_geral: number;
  observacoes: string | null;
  aspectos_positivos: string | null;
  aspectos_a_melhorar: string | null;
  created_at: string;
  updated_at: string;
  parceiro?: Pick<ParceiroFornecedor, "nome_empresa">;
}

export interface ParceiroPagamento {
  id: string;
  parceiro_id: string;
  descricao: string;
  valor: number;
  data_vencimento: string;
  data_pagamento: string | null;
  status: string;
  observacoes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  parceiro?: Pick<ParceiroFornecedor, "nome_empresa">;
}

export function useParceiros() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: parceiros = [], isLoading } = useQuery({
    queryKey: ["parceiros_fornecedores"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("parceiros_fornecedores")
        .select("*")
        .order("nome_empresa");
      if (error) throw error;
      return data as ParceiroFornecedor[];
    },
    enabled: !!user,
  });

  const createParceiro = useMutation({
    mutationFn: async (values: Omit<ParceiroFornecedor, "id" | "created_by" | "created_at" | "updated_at">) => {
      const { error } = await supabase.from("parceiros_fornecedores").insert({
        ...values,
        created_by: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["parceiros_fornecedores"] });
      toast({ title: "Parceiro/Fornecedor cadastrado!" });
    },
    onError: () => toast({ title: "Erro ao cadastrar", variant: "destructive" }),
  });

  const updateParceiro = useMutation({
    mutationFn: async ({ id, ...values }: Partial<ParceiroFornecedor> & { id: string }) => {
      const { error } = await supabase.from("parceiros_fornecedores").update(values).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["parceiros_fornecedores"] });
      toast({ title: "Parceiro/Fornecedor atualizado!" });
    },
    onError: () => toast({ title: "Erro ao atualizar", variant: "destructive" }),
  });

  const deleteParceiro = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("parceiros_fornecedores").update({ ativo: false }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["parceiros_fornecedores"] });
      toast({ title: "Parceiro/Fornecedor inativado!" });
    },
    onError: () => toast({ title: "Erro ao inativar", variant: "destructive" }),
  });

  return { parceiros, isLoading, createParceiro, updateParceiro, deleteParceiro };
}

export function useParceiroAvaliacoes() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: avaliacoes = [], isLoading } = useQuery({
    queryKey: ["parceiros_avaliacoes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("parceiros_avaliacoes")
        .select("*, parceiro:parceiros_fornecedores(nome_empresa)")
        .order("data_avaliacao", { ascending: false });
      if (error) throw error;
      return data as ParceiroAvaliacao[];
    },
    enabled: !!user,
  });

  const createAvaliacao = useMutation({
    mutationFn: async (values: Omit<ParceiroAvaliacao, "id" | "avaliador_id" | "created_at" | "updated_at" | "parceiro">) => {
      const { error } = await supabase.from("parceiros_avaliacoes").insert({
        ...values,
        avaliador_id: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["parceiros_avaliacoes"] });
      toast({ title: "Avaliação registrada!" });
    },
    onError: () => toast({ title: "Erro ao registrar avaliação", variant: "destructive" }),
  });

  const deleteAvaliacao = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("parceiros_avaliacoes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["parceiros_avaliacoes"] });
      toast({ title: "Avaliação removida!" });
    },
    onError: () => toast({ title: "Erro ao remover avaliação", variant: "destructive" }),
  });

  return { avaliacoes, isLoading, createAvaliacao, deleteAvaliacao };
}

export function useParceiroPagamentos() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: pagamentos = [], isLoading } = useQuery({
    queryKey: ["parceiros_pagamentos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("parceiros_pagamentos")
        .select("*, parceiro:parceiros_fornecedores(nome_empresa)")
        .order("data_vencimento", { ascending: false });
      if (error) throw error;
      return data as ParceiroPagamento[];
    },
    enabled: !!user,
  });

  const createPagamento = useMutation({
    mutationFn: async (values: Omit<ParceiroPagamento, "id" | "created_by" | "created_at" | "updated_at" | "parceiro">) => {
      const { error } = await supabase.from("parceiros_pagamentos").insert({
        ...values,
        created_by: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["parceiros_pagamentos"] });
      toast({ title: "Pagamento registrado!" });
    },
    onError: () => toast({ title: "Erro ao registrar pagamento", variant: "destructive" }),
  });

  const updatePagamento = useMutation({
    mutationFn: async ({ id, ...values }: Partial<ParceiroPagamento> & { id: string }) => {
      const { error } = await supabase.from("parceiros_pagamentos").update(values).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["parceiros_pagamentos"] });
      toast({ title: "Pagamento atualizado!" });
    },
    onError: () => toast({ title: "Erro ao atualizar", variant: "destructive" }),
  });

  const marcarPago = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("parceiros_pagamentos")
        .update({ status: "pago", data_pagamento: new Date().toISOString().split("T")[0] })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["parceiros_pagamentos"] });
      toast({ title: "Pagamento marcado como pago!" });
    },
    onError: () => toast({ title: "Erro", variant: "destructive" }),
  });

  const deletePagamento = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("parceiros_pagamentos").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["parceiros_pagamentos"] });
      toast({ title: "Pagamento removido!" });
    },
    onError: () => toast({ title: "Erro ao remover", variant: "destructive" }),
  });

  return { pagamentos, isLoading, createPagamento, updatePagamento, marcarPago, deletePagamento };
}

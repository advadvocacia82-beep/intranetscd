import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

// Types
export interface ContaFinanceira {
  id: string;
  tipo: "receita" | "despesa";
  descricao: string;
  valor: number;
  data_vencimento: string;
  data_pagamento: string | null;
  status: "aberto" | "pago" | "vencido" | "cancelado";
  cliente_fornecedor: string | null;
  cliente_id: string | null;
  centro_custo_id: string | null;
  observacoes: string | null;
  asaas_cobranca_id: string | null;
  asaas_link_boleto: string | null;
  asaas_link_pix: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CentroCusto {
  id: string;
  nome: string;
  descricao: string | null;
  ativo: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface Cobranca {
  id: string;
  conta_id: string;
  etapa_atual: string;
  status: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  conta?: ContaFinanceira;
}

export interface CobrancaContato {
  id: string;
  cobranca_id: string;
  tipo: string;
  resumo: string;
  responsavel_id: string;
  data_contato: string;
  created_at: string;
}

export interface Negociacao {
  id: string;
  conta_id: string;
  valor_proposta: number;
  parcelas: number;
  desconto_percentual: number;
  status: string;
  observacoes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

// Contas Financeiras
export function useContasFinanceiras(tipo?: "receita" | "despesa") {
  return useQuery({
    queryKey: ["contas_financeiras", tipo],
    queryFn: async () => {
      let q = supabase.from("contas_financeiras").select("*").order("data_vencimento", { ascending: true });
      if (tipo) q = q.eq("tipo", tipo);
      const { data, error } = await q;
      if (error) throw error;
      return data as ContaFinanceira[];
    },
  });
}

export function useCreateConta() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (values: Partial<ContaFinanceira>) => {
      const { error } = await supabase.from("contas_financeiras").insert({ ...values, created_by: user!.id } as any);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["contas_financeiras"] }); toast.success("Conta criada!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateConta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...values }: Partial<ContaFinanceira> & { id: string }) => {
      const { error } = await supabase.from("contas_financeiras").update(values as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["contas_financeiras"] }); toast.success("Conta atualizada!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteConta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("contas_financeiras").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["contas_financeiras"] }); toast.success("Conta excluída!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}

// Centros de Custo
export function useCentrosCusto() {
  return useQuery({
    queryKey: ["centros_custo"],
    queryFn: async () => {
      const { data, error } = await supabase.from("centros_custo").select("*").order("nome");
      if (error) throw error;
      return data as CentroCusto[];
    },
  });
}

export function useCreateCentroCusto() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (values: Partial<CentroCusto>) => {
      const { error } = await supabase.from("centros_custo").insert({ ...values, created_by: user!.id } as any);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["centros_custo"] }); toast.success("Centro de custo criado!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateCentroCusto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...values }: Partial<CentroCusto> & { id: string }) => {
      const { error } = await supabase.from("centros_custo").update(values as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["centros_custo"] }); toast.success("Centro de custo atualizado!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteCentroCusto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("centros_custo").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["centros_custo"] }); toast.success("Centro de custo excluído!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}

// Cobranças
export function useCobrancas() {
  return useQuery({
    queryKey: ["cobrancas"],
    queryFn: async () => {
      const { data, error } = await supabase.from("cobrancas").select("*, contas_financeiras(*)").order("created_at", { ascending: false });
      if (error) throw error;
      return data as any[];
    },
  });
}

export function useCreateCobranca() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (values: Partial<Cobranca>) => {
      const { error } = await supabase.from("cobrancas").insert({ ...values, created_by: user!.id } as any);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cobrancas"] }); toast.success("Cobrança criada!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateCobranca() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...values }: Partial<Cobranca> & { id: string }) => {
      const { error } = await supabase.from("cobrancas").update(values as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cobrancas"] }); toast.success("Cobrança atualizada!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}

// Contatos de Cobrança
export function useCobrancaContatos(cobrancaId: string) {
  return useQuery({
    queryKey: ["cobranca_contatos", cobrancaId],
    queryFn: async () => {
      const { data, error } = await supabase.from("cobranca_contatos").select("*").eq("cobranca_id", cobrancaId).order("data_contato", { ascending: false });
      if (error) throw error;
      return data as CobrancaContato[];
    },
    enabled: !!cobrancaId,
  });
}

export function useCreateCobrancaContato() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: Partial<CobrancaContato>) => {
      const { error } = await supabase.from("cobranca_contatos").insert(values as any);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cobranca_contatos"] }); toast.success("Contato registrado!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}

// Negociações
export function useNegociacoes(contaId?: string) {
  return useQuery({
    queryKey: ["negociacoes", contaId],
    queryFn: async () => {
      let q = supabase.from("negociacoes").select("*").order("created_at", { ascending: false });
      if (contaId) q = q.eq("conta_id", contaId);
      const { data, error } = await q;
      if (error) throw error;
      return data as Negociacao[];
    },
  });
}

export function useCreateNegociacao() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (values: Partial<Negociacao>) => {
      const { error } = await supabase.from("negociacoes").insert({ ...values, created_by: user!.id } as any);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["negociacoes"] }); toast.success("Negociação registrada!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateNegociacao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...values }: Partial<Negociacao> & { id: string }) => {
      const { error } = await supabase.from("negociacoes").update(values as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["negociacoes"] }); toast.success("Negociação atualizada!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}

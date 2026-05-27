import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export type SubtipoReceita =
  | "honorarios_iniciais"
  | "honorarios_sucumbencia"
  | "honorarios_exito"
  | "honorarios_mensalidade"
  | "honorarios_acordo"
  | "honorarios_alvara"
  | "honorarios_precatorio"
  | "consultoria"
  | "parceria";

export type SubtipoDespesa =
  | "fixa"
  | "variavel"
  | "processual"
  | "reembolsavel_cliente"
  | "salario"
  | "imposto"
  | "retirada_socio"
  | "associado"
  | "operacional";

export const SUBTIPO_RECEITA_LABELS: Record<SubtipoReceita, string> = {
  honorarios_iniciais: "Honorários Iniciais",
  honorarios_sucumbencia: "Honorários Sucumbência",
  honorarios_exito: "Honorários de Êxito",
  honorarios_mensalidade: "Honorários Mensalidade",
  honorarios_acordo: "Honorários Acordo",
  honorarios_alvara: "Honorários Alvará",
  honorarios_precatorio: "Honorários Precatório",
  consultoria: "Consultoria",
  parceria: "Parceria",
};

export const SUBTIPO_DESPESA_LABELS: Record<SubtipoDespesa, string> = {
  fixa: "Despesa Fixa",
  variavel: "Despesa Variável",
  processual: "Despesa Processual",
  reembolsavel_cliente: "Reembolsável Cliente",
  salario: "Salário",
  imposto: "Imposto",
  retirada_socio: "Retirada de Sócio",
  associado: "Pagamento Associado",
  operacional: "Operacional",
};

export interface FinLancamento {
  id: string;
  tipo: "receita" | "despesa";
  subtipo_receita?: SubtipoReceita | null;
  subtipo_despesa?: SubtipoDespesa | null;
  valor: number;
  data_vencimento: string | null;
  data_pagamento: string | null;
  status: "pago" | "recebido" | "pendente" | "atrasado" | "cancelado";
  categoria: string | null;
  cliente_nome: string | null;
  cliente_advbox_id?: number | null;
  lawsuit_advbox_id?: number | null;
  processo_id: string | null;
  centro_custo_id?: string | null;
  conta_origem_id: string | null;
  advbox_transaction_id: string | null;
  descricao: string | null;
  forma_pagamento?: string | null;
  origem: string;
  reembolsavel?: boolean;
  reembolsado_em?: string | null;
  sigilo?: boolean;
  anexo_urls?: string[] | null;
  funcionario_nome?: string | null;
  observacoes?: string | null;
  competencia?: string | null;
  juros_percent?: number | null;
  multa_percent?: number | null;
  valor_juros?: number | null;
  parent_lancamento_id?: string | null;
  repetir_meses?: number | null;
  pendente_sync_advbox?: boolean;
  created_at: string;
  updated_at: string;
}

export type FinFonte = "lancamento" | "cobranca_pagamento" | "transacao_advbox";

export interface FinFilters {
  start?: string;
  end?: string;
  includeCreatedAtInCompetencia?: boolean;
  competenciaStart?: string;
  competenciaEnd?: string;
  tipo?: "receita" | "despesa";
  status?: FinLancamento["status"];
  cliente?: string;
  cliente_advbox_id?: number;
  lawsuit_advbox_id?: number;
  centro_custo_id?: string;
  categoria?: string;
  subtipo_receita?: SubtipoReceita;
  subtipo_despesa?: SubtipoDespesa;
  forma_pagamento?: string;
  valor_min?: number;
  valor_max?: number;
  reembolsavel?: boolean;
  origem?: string;
  /**
   * Filtra pela coluna `fonte` da view `fin_view_unificada`:
   * - "lancamento" → lançamentos internos (manual/import)
   * - "cobranca_pagamento" → cobranças/pagamentos Asaas
   * - "transacao_advbox" → transações sincronizadas do ADVBox
   */
  fonte?: FinFonte;
}

export function useFinLancamentos(filters?: FinFilters) {
  return useQuery({
    queryKey: ["fin_lancamentos", filters],
    queryFn: async () => {
      // Lê do view unificado (superset de fin_lancamentos + coluna `fonte`)
      let q: any = (supabase as any)
        .from("fin_view_unificada")
        .select("*")
        .limit(5000);
      if (filters?.fonte) q = q.eq("fonte", filters.fonte);
      if (filters?.competenciaStart && filters?.competenciaEnd) {
        const s = filters.competenciaStart;
        const e = filters.competenciaEnd;
        const orParts = [
          `and(data_vencimento.gte.${s},data_vencimento.lte.${e})`,
          `and(data_pagamento.gte.${s},data_pagamento.lte.${e})`,
        ];

        if (filters.includeCreatedAtInCompetencia) {
          orParts.push(`and(created_at.gte.${s}T00:00:00,created_at.lte.${e}T23:59:59.999)`);
        }

        q = q.or(orParts.join(","));
      } else {
        if (filters?.start) q = q.gte("data_vencimento", filters.start);
        if (filters?.end) q = q.lte("data_vencimento", filters.end);
      }
      if (filters?.tipo) q = q.eq("tipo", filters.tipo);
      if (filters?.status) q = q.eq("status", filters.status);
      if (filters?.cliente) q = q.ilike("cliente_nome", `%${filters.cliente}%`);
      if (filters?.cliente_advbox_id) q = q.eq("cliente_advbox_id", filters.cliente_advbox_id);
      if (filters?.lawsuit_advbox_id) q = q.eq("lawsuit_advbox_id", filters.lawsuit_advbox_id);
      if (filters?.centro_custo_id) q = q.eq("centro_custo_id", filters.centro_custo_id);
      if (filters?.categoria) q = q.eq("categoria", filters.categoria);
      if (filters?.subtipo_receita) q = q.eq("subtipo_receita", filters.subtipo_receita);
      if (filters?.subtipo_despesa) q = q.eq("subtipo_despesa", filters.subtipo_despesa);
      if (filters?.forma_pagamento) q = q.eq("forma_pagamento", filters.forma_pagamento);
      if (typeof filters?.valor_min === "number") q = q.gte("valor", filters.valor_min);
      if (typeof filters?.valor_max === "number") q = q.lte("valor", filters.valor_max);
      if (typeof filters?.reembolsavel === "boolean") q = q.eq("reembolsavel", filters.reembolsavel);
      if (filters?.origem) q = q.eq("origem", filters.origem);
      const { data, error } = await q;
      if (error) throw error;
      return ((data || []) as FinLancamento[]).sort((a, b) => {
        const primaryA = a.created_at?.slice(0, 10) || a.data_vencimento || a.created_at || "";
        const primaryB = b.created_at?.slice(0, 10) || b.data_vencimento || b.created_at || "";
        if (primaryA !== primaryB) return primaryB.localeCompare(primaryA);

        const dueA = a.data_vencimento || "";
        const dueB = b.data_vencimento || "";
        if (dueA !== dueB) return dueB.localeCompare(dueA);

        return (b.created_at || "").localeCompare(a.created_at || "");
      });
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useAdvboxSyncStatus() {
  return useQuery({
    queryKey: ["advbox_sync_status"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("advbox_sync_status")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    refetchInterval: (q) => {
      const status = (q.state.data as any)?.status;
      return status === "running" ? 3000 : false;
    },
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}

export function useTriggerAdvboxSync() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: { months?: number; force_restart?: boolean }) => {
      const { data, error } = await supabase.functions.invoke("sync-advbox-financial", {
        body: params,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (data: any) => {
      qc.invalidateQueries({ queryKey: ["advbox_sync_status"] });
      qc.invalidateQueries({ queryKey: ["fin_lancamentos"] });
      const t = data?.totals;
      if (t) {
        toast.success(
          `Sincronização: ${t.created} novos · ${t.updated} atualizados · ${t.skipped} ignorados`,
        );
      } else {
        toast.success("Sincronização iniciada");
      }
    },
    onError: (e: Error) => toast.error(`Erro: ${e.message}`),
  });
}

export function useResetAdvboxSync() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("advbox_financial_sync").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      if (error) throw error;
      const { error: e2 } = await supabase
        .from("advbox_sync_status")
        .delete()
        .neq("id", "00000000-0000-0000-0000-000000000000");
      if (e2) throw e2;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["advbox_sync_status"] });
      qc.invalidateQueries({ queryKey: ["fin_lancamentos"] });
      toast.success("Cache de sincronização limpo");
    },
    onError: (e: Error) => toast.error(`Erro: ${e.message}`),
  });
}

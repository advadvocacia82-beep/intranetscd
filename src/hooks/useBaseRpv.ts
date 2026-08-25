import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface BaseCliente {
  id: string;
  codigo_origem: string | null;
  nome: string;
  nome_normalizado: string;
  cpf: string | null;
  outras_grafias: string[];
  observacoes: string | null;
  pendente_conferencia: boolean;
}

export interface BaseProcesso {
  id: string;
  cliente_id: string | null;
  cnj_digitos: string;
  numero_processo: string | null;
  data_autuacao: string | null;
  ano_autuacao: number | null;
  comarca: string | null;
  expediente: string | null;
  categorias: string[];
  tipo_beneficio: string | null;
  status_providencia: string | null;
  pendencias: string | null;
  prazo: string | null;
  datas_sem_ano: string | null;
  situacao: string | null;
  quarentena: boolean;
  motivo_quarentena: string | null;
  secao: string | null;
  observacoes: string | null;
}

export interface RelatorioImport {
  run_id: string;
  clientes: { criados: number; atualizados: number; fundidos: number; ignorados: number; quarentena: number };
  processos: { criados: number; atualizados: number; fundidos: number; ignorados: number; quarentena: number };
  fusoes: Array<{ entidade: string; origem: string; destino: string; detalhe: string }>;
  totais: { clientes: number; processos: number };
}

export function useBaseClientes() {
  return useQuery({
    queryKey: ["base_clientes"],
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<BaseCliente[]> => {
      const { data, error } = await supabase
        .from("base_clientes")
        .select("id, codigo_origem, nome, nome_normalizado, cpf, outras_grafias, observacoes, pendente_conferencia")
        .order("nome");
      if (error) throw error;
      return (data ?? []) as BaseCliente[];
    },
  });
}

export function useBaseProcessos() {
  return useQuery({
    queryKey: ["base_processos"],
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<BaseProcesso[]> => {
      const { data, error } = await supabase
        .from("base_processos")
        .select(
          "id, cliente_id, cnj_digitos, numero_processo, data_autuacao, ano_autuacao, comarca, expediente, categorias, tipo_beneficio, status_providencia, pendencias, prazo, datas_sem_ano, situacao, quarentena, motivo_quarentena, secao, observacoes",
        )
        .order("numero_processo");
      if (error) throw error;
      return (data ?? []) as BaseProcesso[];
    },
  });
}

export function useImportarBaseRpv() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<RelatorioImport> => {
      const { data, error } = await supabase.functions.invoke("base-rpv-import", { body: {} });
      if (error) throw error;
      if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
      return data as RelatorioImport;
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["base_clientes"] });
      qc.invalidateQueries({ queryKey: ["base_processos"] });
      toast.success(
        `Base atualizada: ${r.processos.criados} processos criados, ${r.processos.atualizados} atualizados, ${r.clientes.fundidos} clientes fundidos`,
      );
    },
    onError: (e: Error) => toast.error(`Falha na importação: ${e.message}`),
  });
}

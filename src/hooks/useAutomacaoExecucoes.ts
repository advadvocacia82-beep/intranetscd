/**
 * Execuções da automação: leitura paginada NO SERVIDOR (RPC `flow_execucoes_listar`),
 * linha do tempo de uma execução e ação em massa de pausar/retomar.
 *
 * A paginação é do servidor de propósito: a tela precisa aguentar milhares de execuções
 * sem baixar tudo para o navegador.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { EventoBruto } from "@/lib/automacao/timeline";

const db = supabase as any;

export interface ExecucaoFiltros {
  pagina: number;
  tamanho: number;
  ordenar: "prazo" | "atualizacao" | "status";
  direcao: "asc" | "desc";
  flowId?: string | null;
  area?: string | null;
  status?: string | null;
  responsavel?: number | null;
  de?: string | null;
  ate?: string | null;
  busca?: string;
  atrasadas?: boolean;
  emExcecao?: boolean;
  paradasDias?: number | null;
}

export interface ExecucaoLinha {
  id: string;
  flow_id: string | null;
  version_id: string | null;
  status: string;
  processo_numero: string | null;
  cliente_nome: string | null;
  current_step_key: string | null;
  iniciado_em: string | null;
  concluido_em: string | null;
  updated_at: string | null;
  fluxo_nome: string | null;
  area: string | null;
  numero_versao: number | null;
  tarefa_step_key: string | null;
  responsavel_advbox_user_id: number | null;
  responsavel_nome: string | null;
  prazo_interno: string | null;
  prazo_final: string | null;
  task_status: string | null;
  excecoes_abertas: number;
}

export interface ExecucaoPagina {
  total: number;
  linhas: ExecucaoLinha[];
}

function paramsRpc(f: ExecucaoFiltros) {
  return {
    p_pagina: f.pagina,
    p_tamanho: f.tamanho,
    p_ordenar: f.ordenar,
    p_direcao: f.direcao,
    p_flow_id: f.flowId ?? null,
    p_area: f.area ?? null,
    p_status: f.status ?? null,
    p_responsavel: f.responsavel ?? null,
    p_de: f.de ?? null,
    p_ate: f.ate ?? null,
    p_busca: f.busca?.trim() || null,
    p_atrasadas: !!f.atrasadas,
    p_em_excecao: !!f.emExcecao,
    p_paradas_dias: f.paradasDias ?? null,
  };
}

export function useExecucoes(filtros: ExecucaoFiltros) {
  return useQuery({
    queryKey: ["automacao", "execucoes", filtros],
    queryFn: async (): Promise<ExecucaoPagina> => {
      const { data, error } = await db.rpc("flow_execucoes_listar", paramsRpc(filtros));
      if (error) throw error;
      return {
        total: Number(data?.total ?? 0),
        linhas: (data?.linhas ?? []) as ExecucaoLinha[],
      };
    },
    staleTime: 1000 * 30,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

/** Busca a visão filtrada inteira (até 5 mil linhas) só quando o usuário pede a exportação. */
export async function carregarTodasExecucoes(filtros: ExecucaoFiltros): Promise<ExecucaoLinha[]> {
  const tamanho = 200;
  const linhas: ExecucaoLinha[] = [];
  for (let pagina = 1; pagina <= 25; pagina++) {
    const { data, error } = await db.rpc(
      "flow_execucoes_listar",
      paramsRpc({ ...filtros, pagina, tamanho }),
    );
    if (error) throw error;
    const lote = (data?.linhas ?? []) as ExecucaoLinha[];
    linhas.push(...lote);
    if (lote.length < tamanho) break;
  }
  return linhas;
}

export function useLinhaDoTempo(runId: string | null) {
  return useQuery({
    queryKey: ["automacao", "timeline", runId],
    enabled: !!runId,
    staleTime: 1000 * 20,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<EventoBruto[]> => {
      const { data, error } = await db
        .from("flow_run_events")
        .select("id, run_id, tipo, payload, ocorrido_em")
        .eq("run_id", runId)
        .order("ocorrido_em", { ascending: true })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as EventoBruto[];
    },
  });
}

export function usePausarExecucoes() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: { ids: string[]; pausar: boolean; justificativa: string }) => {
      const { data, error } = await db.rpc("flow_execucoes_pausar", {
        p_ids: args.ids,
        p_pausar: args.pausar,
        p_justificativa: args.justificativa,
      });
      if (error) throw error;
      return Number(data ?? 0);
    },
    onSuccess: (n, vars) => {
      queryClient.invalidateQueries({ queryKey: ["automacao"] });
      toast.success(
        `${n} execução(ões) ${vars.pausar ? "pausada(s)" : "retomada(s)"}.${
          n === 0 ? " Nenhuma estava no estado esperado." : ""
        }`,
      );
    },
    onError: (e: any) =>
      toast.error(e?.message ?? "Não foi possível concluir. Confira suas permissões."),
  });
}

/**
 * Números do painel de Automação vindos da função `flow_dashboard_resumo`.
 *
 * Uma única chamada devolve tudo (KPIs, distribuição por fluxo, pendências por tipo,
 * estado do motor e da sincronização). Nada é calculado "de cabeça" na tela.
 */

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const db = supabase as any;

export interface ResumoAutomacao {
  fluxosAtivos: number;
  processosEmAutomacao: number;
  porFluxo: { fluxo: string; total: number }[];
  tarefasHoje: number;
  tarefasSemana: number;
  tarefasUltimaHora: number;
  aguardando: number;
  atrasadasInterno: number;
  atrasadasFinal: number;
  processosSemFluxo: number;
  errosIntegracao24h: number;
  excecoesPorTipo: { tipo: string; total: number }[];
  motor: {
    modo: string | null;
    pausadoEm: string | null;
    pausaMotivo: string | null;
    maxTarefasPorHora: number | null;
    orcamentoJanela: number | null;
  };
  sync: { ultimaExecucao: string | null; status: string | null };
  vazio: boolean;
}

export function useAutomacaoResumo() {
  return useQuery({
    queryKey: ["automacao", "resumo"],
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<ResumoAutomacao> => {
      const { data, error } = await db.rpc("flow_dashboard_resumo");
      if (error) throw error;
      const r = (data ?? {}) as Record<string, any>;
      return {
        fluxosAtivos: Number(r.fluxos_ativos ?? 0),
        processosEmAutomacao: Number(r.processos_em_automacao ?? 0),
        porFluxo: Array.isArray(r.por_fluxo) ? r.por_fluxo : [],
        tarefasHoje: Number(r.tarefas_hoje ?? 0),
        tarefasSemana: Number(r.tarefas_semana ?? 0),
        tarefasUltimaHora: Number(r.tarefas_ultima_hora ?? 0),
        aguardando: Number(r.aguardando ?? 0),
        atrasadasInterno: Number(r.atrasadas_interno ?? 0),
        atrasadasFinal: Number(r.atrasadas_final ?? 0),
        processosSemFluxo: Number(r.processos_sem_fluxo ?? 0),
        errosIntegracao24h: Number(r.erros_integracao_24h ?? 0),
        excecoesPorTipo: Array.isArray(r.excecoes_por_tipo) ? r.excecoes_por_tipo : [],
        motor: {
          modo: r.motor?.modo ?? null,
          pausadoEm: r.motor?.pausado_em ?? null,
          pausaMotivo: r.motor?.pausa_motivo ?? null,
          maxTarefasPorHora: r.motor?.max_tarefas_por_hora ?? null,
          orcamentoJanela: r.motor?.orcamento_janela ?? null,
        },
        sync: {
          ultimaExecucao: r.sync?.last_run_at ?? null,
          status: r.sync?.last_run_status ?? null,
        },
        vazio: Object.keys(r).length === 0,
      };
    },
  });
}

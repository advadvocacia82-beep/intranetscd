/**
 * Números do painel de Automação de Fluxos.
 *
 * Tudo vem de consultas reais às tabelas flow_*. Nesta etapa elas estão zeradas,
 * e é isso que a tela deve mostrar — nenhum número inventado.
 */

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const db = supabase as any;

export interface AutomacaoMetricas {
  fluxosAtivos: number;
  processosEmAutomacao: number;
  tarefasCriadasHoje: number;
  tarefasAguardandoConclusao: number;
  tarefasAtrasadas: number;
  processosSemFluxo: number | null;
  excecoesAbertas: number;
  ultimaSincronizacao: string | null;
}

async function contar(tabela: string, aplicar: (q: any) => any): Promise<number> {
  const r = await aplicar(db.from(tabela).select("id", { count: "exact", head: true }));
  if (r.error) throw r.error;
  return r.count ?? 0;
}

export function useAutomacaoDashboard() {
  return useQuery({
    queryKey: ["automacao", "dashboard"],
    queryFn: async (): Promise<AutomacaoMetricas> => {
      const hoje = new Date();
      hoje.setHours(0, 0, 0, 0);
      const inicioHoje = hoje.toISOString();
      const agora = new Date().toISOString();

      const [
        fluxosAtivos,
        processosEmAutomacao,
        tarefasCriadasHoje,
        tarefasAguardando,
        tarefasAtrasadas,
        excecoesAbertas,
        sync,
        processosAtivos,
      ] = await Promise.all([
        contar("flow_definitions", (q) => q.eq("status", "ativo")),
        contar("flow_runs", (q) => q.eq("status", "ativo")),
        contar("flow_run_tasks", (q) => q.gte("created_at", inicioHoje)),
        contar("flow_run_tasks", (q) => q.eq("status", "aguardando")),
        contar("flow_run_tasks", (q) =>
          q.eq("status", "aguardando").not("prazo_final", "is", null).lt("prazo_final", agora),
        ),
        contar("flow_exceptions", (q) => q.eq("status", "aberta")),
        db
          .from("flow_sync_state")
          .select("ultima_execucao_em")
          .order("ultima_execucao_em", { ascending: false, nullsFirst: false })
          .limit(1)
          .maybeSingle(),
        contar("advbox_lawsuits", (q) => q),
      ]);

      const semFluxo =
        processosAtivos > 0 ? Math.max(processosAtivos - processosEmAutomacao, 0) : null;

      return {
        fluxosAtivos,
        processosEmAutomacao,
        tarefasCriadasHoje,
        tarefasAguardandoConclusao: tarefasAguardando,
        tarefasAtrasadas,
        processosSemFluxo: semFluxo,
        excecoesAbertas,
        ultimaSincronizacao: sync?.data?.ultima_execucao_em ?? null,
      };
    },
    staleTime: 1000 * 60,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

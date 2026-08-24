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
      const hojeISO = hoje.toISOString().slice(0, 10);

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
        contar("flow_run_tasks", (q) => q.gte("criado_em", inicioHoje)),
        // "aguardando conclusão" = tarefa criada no ADVBOX e ainda sem conclusão
        contar("flow_run_tasks", (q) => q.is("concluido_em", null)),
        contar("flow_run_tasks", (q) =>
          q.is("concluido_em", null).not("prazo_final", "is", null).lt("prazo_final", hojeISO),
        ),
        contar("flow_exceptions", (q) => q.eq("status", "aberta")),
        db
          .from("flow_sync_state")
          .select("last_run_at")
          .order("last_run_at", { ascending: false, nullsFirst: false })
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
        ultimaSincronizacao: sync?.data?.last_run_at ?? null,
      };
    },
    staleTime: 1000 * 60,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

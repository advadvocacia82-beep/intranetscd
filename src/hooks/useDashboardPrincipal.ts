import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

/**
 * Painel Principal — fonte única de verdade.
 *
 * TODOS os números vêm da função de banco `dashboard_principal(p_days)`, que agrega
 * server-side (sem baixar milhares de registros no navegador). Regras aplicadas:
 *
 * - processos.ativos      → advbox_lawsuits sem `raw->>status_closure` (encerrado/arquivado fora)
 * - processos.arquivados  → advbox_lawsuits COM status_closure
 * - processos.novos_mes   → raw->>created_at (data de criação no ADVBOX) no mês corrente
 * - clientes.ativos       → COUNT(DISTINCT customer_id) entre os processos ATIVOS (sem duplicidade)
 * - clientes.novos_mes    → advbox_clients criados no mês corrente
 * - prazos.*              → raw->>process_date dos processos ativos, comparado com HOJE em America/Sao_Paulo
 * - tarefas.pendentes     → advbox_tarefas_cache status = pending com prazo >= hoje (ou sem prazo)
 * - tarefas.atrasadas     → status = pending com prazo < hoje
 * - tarefas.concluidas_*  → status <> pending dentro do período selecionado
 * - publicacoes.novas     → publicacoes_dje sem registro em publicacoes_dje_reads (não analisadas)
 * - areas                 → agrupamento por `area` SOMENTE dos processos ativos
 *
 * Nunca inventar número: quando a consulta falha, a UI mostra "Dados indisponíveis".
 */
export interface DashboardData {
  gerado_em: string;
  hoje: string;
  periodo_dias: number;
  processos: { ativos: number; arquivados: number; novos_mes: number };
  clientes: { ativos: number; novos_mes: number; cadastrados: number };
  prazos: { hoje: number; atrasados: number; urgentes: number; amanha: number };
  tarefas: {
    pendentes: number;
    atrasadas: number;
    concluidas_total: number;
    concluidas_hoje: number;
    concluidas_periodo: number;
    sincronizado_em: string | null;
    total: number;
  };
  publicacoes: { novas: number; hoje: number; semana: number; total: number };
  areas: { nome: string; qtd: number }[];
  top_responsaveis_concluidas: { nome: string; qtd: number }[];
  top_responsaveis_pendentes: { nome: string; qtd: number }[];
  prazos_urgentes: {
    advbox_id: number;
    number: string | null;
    customer_name: string | null;
    responsible_name: string | null;
    phase: string | null;
    prazo: string;
  }[];
  atencao: { sem_responsavel: number; sem_numero: number };
  fontes: {
    processos_atualizado_em: string | null;
    clientes_atualizado_em: string | null;
    tarefas_atualizado_em: string | null;
    publicacoes_atualizado_em: string | null;
  };
}

export function useDashboardPrincipal(periodoDias: number) {
  const { user } = useAuth();
  return useQuery<DashboardData>({
    queryKey: ["dashboard-principal", periodoDias],
    enabled: !!user,
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("dashboard_principal" as any, {
        p_days: periodoDias,
      });
      if (error) throw error;
      return data as unknown as DashboardData;
    },
  });
}

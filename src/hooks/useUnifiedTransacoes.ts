/**
 * Hook único usado pelas telas Financeiro → Transações e Financeiro → Painel.
 * Retorna o mesmo `unified`, `groups` e `kpi` a partir das mesmas queries.
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCustomerNameMaps } from "@/hooks/useCustomerNameMaps";
import {
  buildUnifiedTransacoes,
  computeGroups,
  computeKpisFromGroups,
  type UnifiedTx,
} from "@/lib/unified-transacoes";

export function useUnifiedTransacoes(dateStart: string, dateEnd: string) {
  const internalQuery = useQuery({
    queryKey: ["transacoes_v_unif"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("fin_view_unificada")
        .select("*")
        .order("data_vencimento", { ascending: false })
        .limit(5000);
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const asaasQuery = useQuery({
    queryKey: ["transacoes_v_asaas"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("asaas_charges")
        .select("*")
        .order("due_date", { ascending: false })
        .limit(5000);
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const { asaasMap, asaasChargeMap, advboxMap } = useCustomerNameMaps();

  const unified: UnifiedTx[] = useMemo(
    () =>
      buildUnifiedTransacoes({
        internals: internalQuery.data ?? [],
        asaas: asaasQuery.data ?? [],
        asaasMap,
        asaasChargeMap,
        advboxMap,
      }),
    [internalQuery.data, asaasQuery.data, asaasMap, asaasChargeMap, advboxMap],
  );

  const groups = useMemo(() => computeGroups(unified, dateStart, dateEnd), [unified, dateStart, dateEnd]);
  const kpi = useMemo(() => computeKpisFromGroups(groups), [groups]);

  return {
    unified,
    groups,
    kpi,
    isLoading: internalQuery.isLoading || asaasQuery.isLoading,
  };
}

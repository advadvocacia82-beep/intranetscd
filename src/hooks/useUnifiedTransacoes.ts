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

const PAGE_SIZE = 1000;

async function fetchAllRows(table: "fin_view_unificada" | "asaas_charges", orderColumn: string) {
  const rows: any[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await (supabase as any)
      .from(table)
      .select("*")
      .order(orderColumn, { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) break;
  }
  return rows;
}

export function useUnifiedTransacoes(dateStart: string, dateEnd: string) {
  const internalQuery = useQuery({
    queryKey: ["transacoes_v_unif"],
    queryFn: () => fetchAllRows("fin_view_unificada", "data_vencimento"),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const asaasQuery = useQuery({
    queryKey: ["transacoes_v_asaas"],
    queryFn: () => fetchAllRows("asaas_charges", "due_date"),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const { asaasMap, asaasChargeMap, advboxMap } = useCustomerNameMaps({ extended: false });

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

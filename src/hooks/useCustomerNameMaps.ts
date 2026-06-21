import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isPlaceholderName } from "@/lib/customer-name";
import { fetchAllPaginated } from "@/lib/supabase-paginate";


/**
 * Carrega mapas em memória com nomes de clientes/contrapartes para alimentar
 * `resolveCustomerName` — sem isso, lançamentos sem nome aparecem com placeholder.
 *
 * Fontes:
 *  - asaas_customers   → asaas_customer_id (cus_...)  → name
 *  - asaas_charges     → asaas_charge_id (pay_...)    → customer_name
 *  - advbox_clients    → advbox_id                    → name
 *  - advbox_lawsuits   → advbox_id (lawsuit)          → customer_name (+ fallback name/responsible_name)
 *  - processos         → id (UUID)                    → cliente_nome
 */
const emptyStringMap = new Map<string, string>();
const emptyNumberMap = new Map<number, string>();

function firstValid(...values: any[]) {
  for (const value of values) {
    if (typeof value === "string" && !isPlaceholderName(value)) return value.trim();
  }
  return null;
}

function toNumber(value: any): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && !Number.isNaN(n) ? n : null;
}

export function useCustomerNameMaps() {
  const maps = useQuery({
    queryKey: ["customer_name_resolution_maps_v6_paginated"],
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      // RODADA 17: .limit(20000) era silenciosamente capado em 1000 pelo PostgREST.
      // Tabelas com >1000 linhas (advbox_clients=2804, advbox_lawsuits=2047,
      // advbox_financial_sync=1864) perdiam metade dos nomes. Paginação completa via fetchAllPaginated.
      const [asaas, charges, advbox, lawsuits, processos, txs, centros, contas] = await Promise.all([
        fetchAllPaginated((f, t) => supabase.from("asaas_customers").select("asaas_id, name").range(f, t)),
        fetchAllPaginated((f, t) => supabase.from("asaas_charges").select("asaas_id, asaas_customer_id, customer_name").range(f, t)),
        fetchAllPaginated((f, t) => supabase.from("advbox_clients").select("advbox_id, name, raw").range(f, t)),
        fetchAllPaginated((f, t) => supabase.from("advbox_lawsuits").select("advbox_id, customer_id, customer_name, responsible_name, raw").range(f, t)),
        fetchAllPaginated((f, t) => supabase.from("processos" as any).select("id, cliente_nome").range(f, t)),
        fetchAllPaginated((f, t) => supabase.from("advbox_financial_sync").select("advbox_transaction_id, advbox_data").range(f, t)),
        fetchAllPaginated((f, t) => supabase.from("centros_custo").select("id, nome, descricao").range(f, t)),
        fetchAllPaginated((f, t) => supabase.from("contas_financeiras").select("id, descricao").range(f, t)),
      ]);
      console.log(`[useCustomerNameMaps] paginated counts: asaas=${asaas.length} charges=${charges.length} advbox=${advbox.length} lawsuits=${lawsuits.length} processos=${processos.length} txs=${txs.length} centros=${centros.length} contas=${contas.length}`);


      const asaasMap = new Map<string, string>();
      for (const row of (asaas.data as any[]) ?? []) {
        const name = firstValid(row.name);
        if (row.asaas_id && name) asaasMap.set(String(row.asaas_id), name);
      }

      const asaasChargeMap = new Map<string, string>();
      for (const row of (charges.data as any[]) ?? []) {
        const name = firstValid(row.customer_name) || (row.asaas_customer_id ? asaasMap.get(String(row.asaas_customer_id)) : null);
        if (row.asaas_id && name) asaasChargeMap.set(String(row.asaas_id), name);
      }

      const advboxMap = new Map<number, string>();
      for (const row of (advbox.data as any[]) ?? []) {
        const name = firstValid(row.name, row.raw?.full_name, row.raw?.customer_name, row.raw?.name);
        const id = toNumber(row.advbox_id);
        if (id != null && name) advboxMap.set(id, name);
      }

      const advboxLawsuitMap = new Map<number, string>();
      for (const row of (lawsuits.data as any[]) ?? []) {
        const customerId = toNumber(row.customer_id ?? row.raw?.customer_id ?? row.raw?.customers?.[0]?.customer_id);
        const name = firstValid(
          row.customer_name,
          row.raw?.customer_name,
          row.raw?.cliente_nome,
          row.raw?.customers?.[0]?.name,
          customerId != null ? advboxMap.get(customerId) : null,
          row.responsible_name,
          row.raw?.responsible,
        );
        const id = toNumber(row.advbox_id);
        if (id != null && name) advboxLawsuitMap.set(id, name);
      }

      const processosLocaisMap = new Map<string, string>();
      for (const row of (processos.data as any[]) ?? []) {
        const name = firstValid(row.cliente_nome);
        if (row.id && name) processosLocaisMap.set(String(row.id), name);
      }

      const advboxTransactionMap = new Map<string, string>();
      for (const row of (txs.data as any[]) ?? []) {
        const raw = row.advbox_data ?? {};
        const customerId = toNumber(raw.customer_id ?? raw.customer?.id ?? raw.client_id);
        const lawsuitId = toNumber(raw.lawsuit_id ?? raw.process_id ?? raw.processo_id);
        const name = firstValid(
          raw.name,
          raw.customer_name,
          raw.cliente_nome,
          raw.person_name,
          raw.pagador_nome,
          raw.customer?.name,
          raw.customers?.[0]?.name,
          customerId != null ? advboxMap.get(customerId) : null,
          lawsuitId != null ? advboxLawsuitMap.get(lawsuitId) : null,
          raw.responsible,
          raw.responsavel_nome,
        );
        if (row.advbox_transaction_id && name) advboxTransactionMap.set(String(row.advbox_transaction_id), name);
      }

      const centroCustoMap = new Map<string, string>();
      for (const row of (centros.data as any[]) ?? []) {
        const name = firstValid(row.nome, row.descricao);
        if (row.id && name) centroCustoMap.set(String(row.id), name);
      }

      const contaMap = new Map<string, string>();
      for (const row of (contas.data as any[]) ?? []) {
        const name = firstValid(row.descricao);
        if (row.id && name) contaMap.set(String(row.id), name);
      }

      return { asaasMap, asaasChargeMap, advboxMap, advboxLawsuitMap, processosLocaisMap, advboxTransactionMap, centroCustoMap, contaMap };
    },
  });

  return {
    asaasMap: maps.data?.asaasMap ?? emptyStringMap,
    asaasChargeMap: maps.data?.asaasChargeMap ?? emptyStringMap,
    advboxMap: maps.data?.advboxMap ?? emptyNumberMap,
    advboxLawsuitMap: maps.data?.advboxLawsuitMap ?? emptyNumberMap,
    processosLocaisMap: maps.data?.processosLocaisMap ?? emptyStringMap,
    advboxTransactionMap: maps.data?.advboxTransactionMap ?? emptyStringMap,
    centroCustoMap: maps.data?.centroCustoMap ?? emptyStringMap,
    contaMap: maps.data?.contaMap ?? emptyStringMap,
    isLoading: maps.isLoading,
  };
}

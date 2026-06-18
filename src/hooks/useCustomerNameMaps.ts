import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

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
export function useCustomerNameMaps() {
  const asaas = useQuery({
    queryKey: ["asaas_customers_map"],
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("asaas_customers")
        .select("asaas_id, name");
      if (error) throw error;
      const map = new Map<string, string>();
      for (const row of data ?? []) {
        if (row.asaas_id && row.name) map.set(row.asaas_id, row.name);
      }
      return map;
    },
  });

  const asaasCharges = useQuery({
    queryKey: ["asaas_charges_name_map"],
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("asaas_charges")
        .select("asaas_id, customer_name")
        .not("customer_name", "is", null)
        .limit(10000);
      if (error) throw error;
      const map = new Map<string, string>();
      for (const row of data ?? []) {
        if (row.asaas_id && row.customer_name) map.set(row.asaas_id, row.customer_name);
      }
      return map;
    },
  });

  const advbox = useQuery({
    queryKey: ["advbox_clients_name_map"],
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("advbox_clients")
        .select("advbox_id, name")
        .limit(20000);
      if (error) throw error;
      const map = new Map<number, string>();
      for (const row of data ?? []) {
        if (row.advbox_id && row.name) map.set(Number(row.advbox_id), row.name);
      }
      return map;
    },
  });

  const lawsuits = useQuery({
    queryKey: ["advbox_lawsuits_client_map_v2"],
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("advbox_lawsuits")
        .select("advbox_id, customer_name, name, responsible_name")
        .limit(20000);
      if (error) throw error;
      const map = new Map<number, string>();
      for (const row of (data as any[]) ?? []) {
        const nome = row.customer_name || row.name || row.responsible_name;
        if (row.advbox_id && nome) map.set(Number(row.advbox_id), nome);
      }
      return map;
    },
  });

  const processosLocais = useQuery({
    queryKey: ["processos_local_name_map"],
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("processos")
        .select("id, cliente_nome")
        .not("cliente_nome", "is", null)
        .limit(20000);
      if (error) throw error;
      const map = new Map<string, string>();
      for (const row of (data as any[]) ?? []) {
        if (row.id && row.cliente_nome) map.set(String(row.id), row.cliente_nome);
      }
      return map;
    },
  });

  return {
    asaasMap: asaas.data ?? new Map<string, string>(),
    asaasChargeMap: asaasCharges.data ?? new Map<string, string>(),
    advboxMap: advbox.data ?? new Map<number, string>(),
    advboxLawsuitMap: lawsuits.data ?? new Map<number, string>(),
    processosLocaisMap: processosLocais.data ?? new Map<string, string>(),
    isLoading:
      asaas.isLoading || asaasCharges.isLoading ||
      advbox.isLoading || lawsuits.isLoading || processosLocais.isLoading,
  };
}

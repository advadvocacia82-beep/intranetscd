import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Carrega mapas em memória com nomes de clientes (Asaas e ADVBox)
 * para a função `resolveCustomerName` evitar exibir IDs crus.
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

  const advbox = useQuery({
    queryKey: ["advbox_clients_name_map"],
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("advbox_clients")
        .select("advbox_id, name")
        .limit(5000);
      if (error) throw error;
      const map = new Map<number, string>();
      for (const row of data ?? []) {
        if (row.advbox_id && row.name) map.set(Number(row.advbox_id), row.name);
      }
      return map;
    },
  });

  return {
    asaasMap: asaas.data ?? new Map<string, string>(),
    advboxMap: advbox.data ?? new Map<number, string>(),
    isLoading: asaas.isLoading || advbox.isLoading,
  };
}

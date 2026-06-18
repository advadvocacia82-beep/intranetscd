// Hook de leitura consolidada para o Painel ADVBOX.
// Lê fin_lancamentos (tabela já unificada) e enriquece com asaas_charges (boleto/pix).

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  consolidarLancamentos,
  type LancamentoConsolidado,
  type AsaasChargeRow,
} from "@/components/financeiro/painel/consolidarLancamentos";

export function usePainelAdvboxData() {
  return useQuery<LancamentoConsolidado[]>({
    queryKey: ["painel-advbox-consolidado"],
    queryFn: async () => {
      const [{ data: lancs, error: e1 }, { data: charges, error: e2 }] = await Promise.all([
        supabase
          .from("fin_lancamentos")
          .select("*")
          .order("data_vencimento", { ascending: false, nullsFirst: false })
          .limit(5000),
        supabase
          .from("asaas_charges")
          .select("asaas_id,value,description,due_date,invoice_url,bank_slip_url,pix_payload,pix_qr_code,status,payment_date")
          .limit(5000),
      ]);
      if (e1) throw e1;
      if (e2) throw e2;
      const map: Record<string, AsaasChargeRow> = {};
      for (const c of (charges as any[]) ?? []) map[c.asaas_id] = c as AsaasChargeRow;
      return consolidarLancamentos((lancs as any[]) ?? [], map);
    },
    staleTime: 1000 * 60,
    refetchOnWindowFocus: false,
  });
}

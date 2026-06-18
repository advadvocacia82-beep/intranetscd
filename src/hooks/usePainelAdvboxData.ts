// Hook de leitura do Painel ADVBOX.
// REFACTOR: agora consome EXATAMENTE a mesma fonte do Financeiro Principal
// (view `fin_view_unificada` — já inclui local + asaas + advbox via trigger Fase 1).
// Enriquecemos só com boleto/pix vindo de `asaas_charges` para os botões da tabela.

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  consolidarLancamentos,
  type LancamentoConsolidado,
  type AsaasChargeRow,
} from "@/components/financeiro/painel/consolidarLancamentos";

export function usePainelAdvboxData() {
  return useQuery<LancamentoConsolidado[]>({
    queryKey: ["painel-advbox-unificado"],
    queryFn: async () => {
      const [{ data: lancs, error: e1 }, { data: charges, error: e2 }] = await Promise.all([
        (supabase as any)
          .from("fin_view_unificada")
          .select("*")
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
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

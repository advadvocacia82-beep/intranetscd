import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";

export interface AsaasChargeRow {
  asaas_id: string;
  status: string;
  billing_type: string;
  invoice_url: string | null;
  bank_slip_url: string | null;
  pix_qr_code: string | null;
  pix_qr_image: string | null;
  bank_slip_barcode: string | null;
  due_date: string;
  value: number;
}

// Busca dados da cobrança Asaas vinculada ao lançamento (por asaas_id)
export function useAsaasCharge(asaasChargeId?: string | null) {
  return useQuery({
    queryKey: ["asaas_charge", asaasChargeId],
    queryFn: async () => {
      if (!asaasChargeId) return null;
      const { data, error } = await supabase
        .from("asaas_charges")
        .select("asaas_id, status, billing_type, invoice_url, bank_slip_url, pix_qr_code, pix_qr_image, bank_slip_barcode, due_date, value")
        .eq("asaas_id", asaasChargeId)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as AsaasChargeRow | null;
    },
    enabled: !!asaasChargeId,
    staleTime: 60_000,
  });
}

interface GerarCobrancaInput {
  lancamento_id: string;
  forma_pagamento: "pix" | "boleto" | "carne" | "credito" | "link";
  valor: number;
  vencimento: string; // YYYY-MM-DD
  descricao: string;
  cliente_nome: string;
  cliente_cpf_cnpj?: string;
  cliente_email?: string;
  cliente_phone?: string;
  parcelas?: number;
  multa_percent?: number; // % multa por atraso
  juros_percent?: number; // % juros ao mês
}

// Gera cobrança Asaas a partir de um lançamento existente e vincula
export function useGerarCobrancaParaLancamento() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: GerarCobrancaInput) => {
      const billingTypeMap: Record<string, string> = {
        pix: "PIX",
        boleto: "BOLETO",
        carne: "BOLETO",
        credito: "CREDIT_CARD",
        link: "UNDEFINED",
      };
      const billingType = billingTypeMap[input.forma_pagamento] || "UNDEFINED";
      const usarCarne = input.forma_pagamento === "carne" && (input.parcelas ?? 1) > 1;

      const { data, error } = await supabase.functions.invoke("asaas-create-charge", {
        body: {
          customer_name: input.cliente_nome || "Cliente",
          customer_cpf_cnpj: input.cliente_cpf_cnpj,
          customer_email: input.cliente_email,
          customer_phone: input.cliente_phone,
          billing_type: billingType,
          value: input.valor,
          due_date: input.vencimento,
          description: input.descricao,
          installment_count: usarCarne ? input.parcelas : undefined,
          installment_value: usarCarne ? input.valor : undefined,
          fine_percent: input.multa_percent && input.multa_percent > 0 ? input.multa_percent : undefined,
          interest_percent: input.juros_percent && input.juros_percent > 0 ? input.juros_percent : undefined,
        },
      });
      if (error) {
        throw new Error(await getEdgeFunctionErrorMessage(error, "Falha ao gerar cobrança no Asaas"));
      }
      const asaasId = data?.charge?.asaas_id;
      if (!asaasId) throw new Error("Asaas não retornou ID da cobrança");

      const { error: upErr } = await supabase
        .from("fin_lancamentos")
        .update({ asaas_charge_id: asaasId, origem: "asaas" })
        .eq("id", input.lancamento_id);
      if (upErr) throw upErr;

      return { asaasId };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["fin_lancamentos"] });
      qc.invalidateQueries({ queryKey: ["asaas_charge"] });
      toast.success("Cobrança Asaas gerada!");
    },
    onError: (e: Error) => toast.error(e.message || "Falha ao gerar cobrança"),
  });
}

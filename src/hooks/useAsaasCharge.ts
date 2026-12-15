import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";

export interface AsaasCreateChargeResult {
  charge?: {
    asaas_id?: string | null;
    installment_id?: string | null;
  };
  installment_charges?: Array<{
    asaas_id: string;
    due_date: string;
    value: number;
    installment_number: number | null;
    status: string;
  }>;
}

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
  raw_payload?: {
    installment?: string | null;
  } | null;
}

// Busca dados da cobrança Asaas vinculada ao lançamento (por asaas_id)
export function useAsaasCharge(asaasChargeId?: string | null) {
  return useQuery({
    queryKey: ["asaas_charge", asaasChargeId],
    queryFn: async () => {
      if (!asaasChargeId) return null;
      const { data, error } = await supabase
        .from("asaas_charges")
        .select("asaas_id, status, billing_type, invoice_url, bank_slip_url, pix_qr_code, pix_qr_image, bank_slip_barcode, due_date, value, raw_payload")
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
  forma_pagamento: "pix" | "boleto" | "boleto_pix" | "carne" | "credito" | "link";
  valor: number;
  valor_total?: number;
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
      if (input.forma_pagamento === "carne" && (input.parcelas ?? 1) > 1) {
        const quantidadeParcelas = Math.max(2, input.parcelas ?? 2);
        const valorTotal = Number((input.valor_total ?? input.valor * quantidadeParcelas).toFixed(2));
        let valorParcelaBase = Number((valorTotal / quantidadeParcelas).toFixed(2));
        let vencimentoCarne = input.vencimento;

        const { data: baseLancamento, error: baseError } = await supabase
          .from("fin_lancamentos")
          .select("*")
          .eq("id", input.lancamento_id)
          .single();
        if (baseError) throw baseError;

        // Série já lançada parcela a parcela (ex.: 5 lançamentos, um por mês, ainda sem cobrança):
        // o carnê é gerado A PARTIR dessas parcelas. Gerar um carnê "novo" criaria mais 5 em dobro.
        let lancamentoIds: string[] | undefined;
        const semNumero = (d: unknown) => String(d ?? "").replace(/\s*\(\d+\/\d+\)\s*$/, "").trim();
        if ((baseLancamento.repetir_meses ?? 1) > 1) {
          const { data: candidatos, error: serieError } = await supabase
            .from("fin_lancamentos")
            .select("id, descricao, valor, data_vencimento, status, asaas_charge_id")
            .eq("tipo", "receita")
            .eq("cliente_nome", baseLancamento.cliente_nome ?? "")
            .eq("repetir_meses", baseLancamento.repetir_meses)
            .is("asaas_charge_id", null)
            .is("deleted_at", null);
          if (serieError) throw serieError;
          const serie = (candidatos ?? [])
            .filter((l: any) => semNumero(l.descricao) === semNumero(baseLancamento.descricao) && !["recebido", "pago", "cancelado"].includes(String(l.status)))
            .sort((a: any, b: any) => String(a.data_vencimento).localeCompare(String(b.data_vencimento)));
          if (serie.length >= 2) {
            if (serie.length !== quantidadeParcelas) {
              throw new Error(
                `Esta série já tem ${serie.length} parcelas lançadas (uma por mês). Gere o carnê com ${serie.length} parcelas para usar exatamente essas, sem criar parcelas em dobro.`,
              );
            }
            lancamentoIds = serie.map((l: any) => l.id as string);
            vencimentoCarne = String(serie[0].data_vencimento).slice(0, 10);
            valorParcelaBase = Number(Number(serie[0].valor).toFixed(2));
          }
        }

        const { data, error } = await supabase.functions.invoke("asaas-create-charge", {
          body: {
            // Sem lancamento_id o servidor não consegue barrar parcela já paga nem reaproveitar cobrança.
            lancamento_id: input.lancamento_id,
            lancamento_ids: lancamentoIds,
            customer_name: input.cliente_nome || "Cliente",
            customer_cpf_cnpj: input.cliente_cpf_cnpj,
            customer_email: input.cliente_email,
            customer_phone: input.cliente_phone,
            billing_type: "BOLETO",
            value: valorParcelaBase,
            due_date: vencimentoCarne,
            description: input.descricao,
            installment_count: quantidadeParcelas,
            installment_value: valorParcelaBase,
            fine_percent: input.multa_percent && input.multa_percent > 0 ? input.multa_percent : undefined,
            interest_percent: input.juros_percent && input.juros_percent > 0 ? input.juros_percent : undefined,
          },
        });

        if (error) {
          throw new Error(await getEdgeFunctionErrorMessage(error, "Falha ao gerar carnê no Asaas"));
        }

        const chargeData = data as AsaasCreateChargeResult | null;
        const asaasId = chargeData?.charge?.asaas_id;
        const installmentId = chargeData?.charge?.installment_id;
        const parcelasReais = chargeData?.installment_charges ?? [];
        if (!asaasId || parcelasReais.length !== quantidadeParcelas) {
          throw new Error("O Asaas não retornou todas as parcelas reais do carnê.");
        }

        // Os espelhos são criados pelo gatilho de asaas_charges. Apenas enriquecemos
        // cada parcela real; o lançamento original com o total é neutralizado abaixo.
        for (const parcela of parcelasReais) {
          const { error: updateParcelaError } = await supabase
            .from("fin_lancamentos")
            .update({
              categoria: baseLancamento.categoria,
              advbox_category_id: baseLancamento.advbox_category_id,
              subtipo_receita: baseLancamento.subtipo_receita,
              cliente_advbox_id: baseLancamento.cliente_advbox_id,
              advbox_customer_id: baseLancamento.advbox_customer_id,
              processo_id: baseLancamento.processo_id,
              lawsuit_advbox_id: baseLancamento.lawsuit_advbox_id,
              centro_custo_id: baseLancamento.centro_custo_id,
              advbox_cost_center_id: baseLancamento.advbox_cost_center_id,
              conta_origem_id: baseLancamento.conta_origem_id,
              origem: "asaas",
              forma_pagamento: "carne",
              repetir_meses: quantidadeParcelas,
              pendente_sync_advbox: false,
              observacoes: baseLancamento.observacoes,
            })
            .eq("asaas_charge_id", parcela.asaas_id);
          if (updateParcelaError) throw updateParcelaError;
        }

        const { error: neutralizeError } = await supabase.rpc("fin_neutralizar_totais_parcelamento");
        if (neutralizeError) throw neutralizeError;

        return { carne: true, parcelas: quantidadeParcelas, asaasId, installmentId };
      }

      const billingTypeMap: Record<string, string> = {
        pix: "PIX",
        boleto: "BOLETO",
        // Boleto + Pix: o cliente escolhe na fatura do Asaas.
        boleto_pix: "UNDEFINED",
        carne: "BOLETO",
        credito: "CREDIT_CARD",
        link: "UNDEFINED",
      };
      const billingType = billingTypeMap[input.forma_pagamento] || "UNDEFINED";
      const usarCarne = input.forma_pagamento === "carne" && (input.parcelas ?? 1) > 1;

      const { data, error } = await supabase.functions.invoke("asaas-create-charge", {
        body: {
          lancamento_id: input.lancamento_id,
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

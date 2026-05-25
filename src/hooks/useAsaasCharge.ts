import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";

export interface AsaasCreateChargeResult {
  charge?: {
    asaas_id?: string | null;
    installment_id?: string | null;
  };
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
  forma_pagamento: "pix" | "boleto" | "carne" | "credito" | "link";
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

function addMonths(dateStr: string, monthsToAdd: number) {
  const date = new Date(`${dateStr}T00:00:00`);
  date.setMonth(date.getMonth() + monthsToAdd);
  return date.toISOString().slice(0, 10);
}

function splitInstallments(total: number, count: number) {
  const totalCents = Math.round(total * 100);
  const baseCents = Math.floor(totalCents / count);
  const remainder = totalCents % count;

  return Array.from({ length: count }, (_, index) => {
    const cents = baseCents + (index < remainder ? 1 : 0);
    return Number((cents / 100).toFixed(2));
  });
}

// Gera cobrança Asaas a partir de um lançamento existente e vincula
export function useGerarCobrancaParaLancamento() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: GerarCobrancaInput) => {
      if (input.forma_pagamento === "carne" && (input.parcelas ?? 1) > 1) {
        const quantidadeParcelas = Math.max(2, input.parcelas ?? 2);
        const valorTotal = Number((input.valor_total ?? input.valor * quantidadeParcelas).toFixed(2));
        const valoresParcelas = splitInstallments(valorTotal, quantidadeParcelas);
        const valorParcelaBase = valoresParcelas[0];

        const { data: baseLancamento, error: baseError } = await supabase
          .from("fin_lancamentos")
          .select("*")
          .eq("id", input.lancamento_id)
          .single();
        if (baseError) throw baseError;

        const { data: parcelasExistentes, error: parcelasError } = await supabase
          .from("fin_lancamentos")
          .select("id, asaas_charge_id")
          .eq("parent_lancamento_id", input.lancamento_id)
          .order("data_vencimento", { ascending: true });
        if (parcelasError) throw parcelasError;

        const existingRows = parcelasExistentes ?? [];
        if (existingRows.some((item) => item.asaas_charge_id)) {
          throw new Error("Este carnê já possui cobranças geradas.");
        }

        let parcelasDb = existingRows;
        if (existingRows.length === 0) {
          const payloadParcelas = valoresParcelas.map((valorParcela, index) => ({
            tipo: "receita" as const,
            valor: valorParcela,
            valor_juros: 0,
            juros_percent: input.juros_percent ?? baseLancamento.juros_percent ?? 0,
            multa_percent: input.multa_percent ?? baseLancamento.multa_percent ?? 0,
            data_vencimento: addMonths(input.vencimento, index),
            data_pagamento: null,
            competencia: addMonths(input.vencimento, index),
            status: "pendente" as const,
            categoria: baseLancamento.categoria,
            advbox_category_id: baseLancamento.advbox_category_id,
            subtipo_receita: baseLancamento.subtipo_receita,
            subtipo_despesa: null,
            reembolsavel: false,
            funcionario_nome: null,
            sigilo: false,
            cliente_advbox_id: baseLancamento.cliente_advbox_id,
            cliente_nome: baseLancamento.cliente_nome,
            advbox_customer_id: baseLancamento.advbox_customer_id,
            processo_id: baseLancamento.processo_id,
            lawsuit_advbox_id: baseLancamento.lawsuit_advbox_id,
            centro_custo_id: baseLancamento.centro_custo_id,
            advbox_cost_center_id: baseLancamento.advbox_cost_center_id,
            conta_origem_id: baseLancamento.conta_origem_id,
            descricao: `${input.descricao} (${index + 1}/${quantidadeParcelas})`,
            observacoes: baseLancamento.observacoes,
            forma_pagamento: "carne",
            origem: "manual" as const,
            pendente_sync_advbox: false,
            repetir_meses: quantidadeParcelas,
            parent_lancamento_id: input.lancamento_id,
            created_by: baseLancamento.created_by,
          }));

          const { data: insertedRows, error: insertError } = await supabase
            .from("fin_lancamentos")
            .insert(payloadParcelas as any)
            .select("id, asaas_charge_id");
          if (insertError) throw insertError;
          parcelasDb = insertedRows ?? [];

          const { error: rootUpdateError } = await supabase
            .from("fin_lancamentos")
            .update({
              forma_pagamento: "carne",
              repetir_meses: quantidadeParcelas,
              pendente_sync_advbox: false,
            })
            .eq("id", input.lancamento_id);
          if (rootUpdateError) throw rootUpdateError;
        }

        if (parcelasDb.length !== quantidadeParcelas) {
          throw new Error("A quantidade de parcelas internas não corresponde ao carnê informado.");
        }

        const { data, error } = await supabase.functions.invoke("asaas-create-charge", {
          body: {
            customer_name: input.cliente_nome || "Cliente",
            customer_cpf_cnpj: input.cliente_cpf_cnpj,
            customer_email: input.cliente_email,
            customer_phone: input.cliente_phone,
            billing_type: "BOLETO",
            value: valorParcelaBase,
            due_date: input.vencimento,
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
        if (!asaasId) throw new Error("O Asaas não retornou o ID do carnê.");

        const { error: updateRootError } = await supabase
          .from("fin_lancamentos")
          .update({
            asaas_charge_id: asaasId,
            origem: "asaas",
            forma_pagamento: "carne",
            repetir_meses: quantidadeParcelas,
            pendente_sync_advbox: false,
            valor: valorTotal,
          })
          .eq("id", input.lancamento_id);
        if (updateRootError) throw updateRootError;

        for (let index = 0; index < parcelasDb.length; index += 1) {
          const parcela = parcelasDb[index];
          const valorParcela = valoresParcelas[index];
          const descricaoParcela = `${input.descricao} (${index + 1}/${quantidadeParcelas})`;

          const { error: updateParcelaError } = await supabase
            .from("fin_lancamentos")
            .update({
              origem: "asaas",
              descricao: descricaoParcela,
              valor: valorParcela,
              data_vencimento: addMonths(input.vencimento, index),
              forma_pagamento: "carne",
              repetir_meses: quantidadeParcelas,
              pendente_sync_advbox: false,
            })
            .eq("id", parcela.id);
          if (updateParcelaError) throw updateParcelaError;
        }

        return { carne: true, parcelas: quantidadeParcelas, asaasId, installmentId };
      }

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

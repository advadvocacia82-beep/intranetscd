/**
 * 2ª via do boleto Asaas — sempre pela cobrança (asaas_id), nunca por nome/valor.
 * Fluxo: sincroniza a cobrança na API do Asaas (atualiza URLs) → lê a URL oficial
 * mais recente no banco → abre em nova aba.
 */
import { supabase } from "@/integrations/supabase/client";

export interface SegundaViaResult {
  url: string;
  status: string | null;
}

/** Retorna a URL oficial atualizada da cobrança. Lança erro amigável quando indisponível. */
export async function obterSegundaViaBoleto(asaasChargeId: string): Promise<SegundaViaResult> {
  const chargeId = String(asaasChargeId || "").trim();
  if (!chargeId) {
    throw new Error("Boleto não disponível para esta transação.");
  }

  // 1) Atualiza os dados/URLs da cobrança na API do Asaas (não altera status manualmente).
  const { error: syncError } = await supabase.functions.invoke("asaas-sync-charges", {
    body: { payment_ids: [chargeId], force_refresh: true },
  });
  if (syncError) {
    console.warn("[segunda-via] atualização da cobrança falhou; usando URL salva", syncError.message);
  }

  // 2) Lê a URL oficial da própria cobrança (garante a parcela correta).
  const { data, error } = await supabase
    .from("asaas_charges")
    .select("asaas_id, status, invoice_url, bank_slip_url, raw_payload")
    .eq("asaas_id", chargeId)
    .maybeSingle();

  if (error) {
    throw new Error("Não foi possível consultar o boleto agora. Tente novamente em instantes.");
  }

  const raw = (data?.raw_payload ?? {}) as Record<string, any>;
  const url =
    data?.invoice_url ||
    raw.invoiceUrl ||
    data?.bank_slip_url ||
    raw.bankSlipUrl ||
    null;

  if (!url) {
    throw new Error("Boleto não disponível: esta cobrança não possui 2ª via no Asaas.");
  }

  let officialUrl: URL;
  try {
    officialUrl = new URL(String(url));
  } catch {
    throw new Error("O Asaas retornou um endereço inválido para este boleto.");
  }
  if (officialUrl.protocol !== "https:") {
    throw new Error("O Asaas retornou um endereço inseguro para este boleto.");
  }

  return { url: officialUrl.toString(), status: (data?.status as string) ?? null };
}

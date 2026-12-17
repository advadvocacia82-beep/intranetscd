/** Baixa dada direto na tela: pede ao servidor para emitir na hora a nota que o lançamento pago acabou de registrar. */
import { supabase } from "@/integrations/supabase/client";

const PAGO = ["pago", "recebido"];

/**
 * Nunca lança nem atrasa a baixa: se a emissão por baixa manual estiver desligada, não faz nada;
 * se o pedido falhar, a conferência automática da fila emite a nota logo depois.
 */
export async function emitirNotaDaBaixaAgora(status: string | null | undefined): Promise<void> {
  if (!PAGO.includes(String(status))) return;
  try {
    const { data: cfg } = await (supabase as any).from("fin_notas_config").select("emissao_automatica, incluir_baixas_manuais").eq("id", 1).maybeSingle();
    if (!cfg?.emissao_automatica || !cfg?.incluir_baixas_manuais) return;
    await supabase.functions.invoke("asaas-invoices", { body: { action: "processar_baixas_agora" } });
  } catch (e) {
    console.warn("[nfse] emissão imediata da baixa:", (e as Error)?.message);
  }
}

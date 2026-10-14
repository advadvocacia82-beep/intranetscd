// Envio de cobrança pelo WhatsApp com boleto PDF oficial do Asaas.
// Sempre lê ao vivo (somente leitura) — nunca cria nem altera cobrança.
import { asaasLer, asaasLerBinario, asaasLerUrlBinario } from "./asaas-leitura.ts";

export interface BoletoPdf {
  ok: boolean;
  base64?: string;
  fileName?: string;
  invoiceUrl?: string | null;
  valorAtual?: number | null;
  vencimento?: string | null;
  motivo?: string;
}

const ABERTOS = ["PENDING", "OVERDUE"];

export function urlOficialAsaas(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return null;
    if (u.hostname.includes("sandbox")) return null;
    if (u.hostname !== "asaas.com" && !u.hostname.endsWith(".asaas.com")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode(...bytes.subarray(i, i + CH));
  return btoa(bin);
}

/** Busca no Asaas a cobrança e o PDF oficial do boleto, validando que é pagável. */
export async function obterBoletoPdf(asaasId: string): Promise<BoletoPdf> {
  const r = await asaasLer<any>(`/payments/${encodeURIComponent(asaasId)}`);
  if (r.status === 404) return { ok: false, motivo: "Cobrança não existe no Asaas." };
  if (!r.ok || !r.data) return { ok: false, motivo: `Asaas indisponível (HTTP ${r.status}).` };
  const p = r.data;
  if (p.deleted) return { ok: false, motivo: "Cobrança removida no Asaas." };
  if (!ABERTOS.includes(String(p.status))) {
    return { ok: false, motivo: `Cobrança em estado ${p.status} — não é enviada.` };
  }
  const invoiceUrl = urlOficialAsaas(p.invoiceUrl);
  if (String(p.billingType) !== "BOLETO" && String(p.billingType) !== "UNDEFINED") {
    return { ok: false, invoiceUrl, motivo: `Cobrança ${p.billingType} não possui boleto.` };
  }
  const slip: string | null = p.bankSlipUrl ?? null;
  if (!slip) return { ok: false, invoiceUrl, motivo: "Asaas não disponibilizou o PDF do boleto." };

  // Valor atualizado (vencidas: multa/juros calculados pelo próprio Asaas).
  let valorAtual: number | null = Number(p.value) || null;
  if (p.status === "OVERDUE") {
    const lin = await asaasLer<any>(`/payments/${encodeURIComponent(asaasId)}/identificationField`);
    if (!lin.ok) return { ok: false, invoiceUrl, motivo: "Não foi possível obter o boleto atualizado do vencido." };
  }
  const res = slip.startsWith("https://api.asaas.com/v3/")
    ? await asaasLerBinario(slip.replace("https://api.asaas.com/v3", ""))
    : await asaasLerUrlBinario(slip);
  if (!res.ok) return { ok: false, invoiceUrl, motivo: `PDF do boleto indisponível (HTTP ${res.status}).` };
  const buf = await res.arrayBuffer();
  const head = new TextDecoder().decode(new Uint8Array(buf.slice(0, 5)));
  if (!head.startsWith("%PDF")) return { ok: false, invoiceUrl, motivo: "Asaas não devolveu um PDF válido." };
  return {
    ok: true,
    base64: toBase64(buf),
    fileName: `boleto-${String(p.dueDate ?? "").replaceAll("-", "")}-${asaasId.slice(-6)}.pdf`,
    invoiceUrl,
    valorAtual,
    vencimento: p.dueDate ?? null,
  };
}

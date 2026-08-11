import { supabase } from "@/integrations/supabase/client";

async function getSessionToken() {
  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;

  if (!accessToken) {
    throw new Error("Sua sessão expirou. Entre novamente para gerar o PDF.");
  }

  return accessToken;
}

export async function openPdfFromEdgeFunction(functionName: string, body: Record<string, unknown>, filename: string) {
  const accessToken = await getSessionToken();
  const projectUrl = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  const response = await fetch(`${projectUrl}/functions/v1/${functionName}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      apikey: anonKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const contentType = response.headers.get("content-type") ?? "";
    let message = `Falha ao gerar ${filename}.`;

    if (contentType.includes("application/json")) {
      const err = await response.json().catch(() => null);
      message = err?.error || err?.detail?.errors?.[0]?.description || message;
    } else {
      const errText = await response.text().catch(() => "");
      if (errText) message = errText;
    }

    throw new Error(message);
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);

  // Abrir aba com `blob:` é frequentemente barrado por extensões/bloqueadores
  // (ERR_BLOCKED_BY_CLIENT). Por isso baixamos o arquivo direto — o download
  // não é bloqueado — e o usuário abre/imprime pelo próprio PDF.
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function openAsaasInstallmentBooklet(installmentId: string, filename: string) {
  // force_refresh=true: garante que cada chamada baixa PDF fresco do Asaas
  // (evita servir PDF cacheado de uma cobrança anterior — bug B.2 reportado).
  return openPdfFromEdgeFunction(
    "asaas-installment-booklet",
    { installment_id: installmentId, filename, force_refresh: true },
    filename,
  );
}

export async function openAsaasBankSlipPdf(paymentId: string, filename: string) {
  return openPdfFromEdgeFunction(
    "asaas-bank-slip-pdf",
    { payment_id: paymentId, filename, force_refresh: true },
    filename,
  );
}
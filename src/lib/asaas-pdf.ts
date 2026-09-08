import { supabase } from "@/integrations/supabase/client";
import { nomeArquivoCarne, nomeArquivoParcela } from "@/lib/asaas-parcela";

/** Erro com código de negócio devolvido pelas funções de cobrança. */
export class CobrancaBloqueadaError extends Error {
  codigo: string;
  paga: boolean;
  comprovanteUrl: string | null;
  statusGateway: string | null;
  constructor(
    message: string,
    codigo: string,
    extra: { paga?: boolean; comprovante_url?: string | null; status_gateway?: string | null } = {},
  ) {
    super(message);
    this.name = "CobrancaBloqueadaError";
    this.codigo = codigo;
    this.paga = extra.paga === true;
    this.comprovanteUrl = extra.comprovante_url ?? null;
    this.statusGateway = extra.status_gateway ?? null;
  }
}

async function getSessionToken() {
  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;

  if (!accessToken) {
    throw new Error("Sua sessão expirou. Entre novamente para gerar o PDF.");
  }

  return accessToken;
}

export async function fetchPdfFromEdgeFunction(
  functionName: string,
  body: Record<string, unknown>,
  filename: string,
) {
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
      if (err?.codigo) {
        throw new CobrancaBloqueadaError(message, String(err.codigo), err);
      }
    } else {
      const errText = await response.text().catch(() => "");
      if (errText) message = errText;
    }

    throw new Error(message);
  }

  return response.blob();
}

export async function openPdfFromEdgeFunction(
  functionName: string,
  body: Record<string, unknown>,
  filename: string,
) {
  const blob = await fetchPdfFromEdgeFunction(functionName, body, filename);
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

export async function previewPdfFromEdgeFunction(
  functionName: string,
  body: Record<string, unknown>,
  filename: string,
) {
  const blob = await fetchPdfFromEdgeFunction(functionName, body, filename);
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener,noreferrer");
  window.setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
}

export async function printPdfFromEdgeFunction(
  functionName: string,
  body: Record<string, unknown>,
  filename: string,
) {
  const blob = await fetchPdfFromEdgeFunction(functionName, body, filename);
  const url = URL.createObjectURL(blob);
  const frame = document.createElement("iframe");
  frame.hidden = true;
  frame.src = url;
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    window.setTimeout(() => {
      frame.remove();
      URL.revokeObjectURL(url);
    }, 60_000);
  };
  document.body.appendChild(frame);
}

/**
 * Carnê completo: o backend resolve o carnê AO VIVO pela parcela selecionada,
 * confere que todas as parcelas são do mesmo cliente e gera o PDF oficial.
 */
export async function openAsaasInstallmentBooklet(input: {
  paymentId?: string | null;
  installmentId?: string | null;
  clienteNome?: string | null;
  qtdParcelas?: number;
  lancamentoId?: string | null;
}) {
  const filename = nomeArquivoCarne(input.clienteNome, input.qtdParcelas ?? 0);
  return openPdfFromEdgeFunction(
    "asaas-installment-booklet",
    {
      payment_id: input.paymentId ?? undefined,
      installment_id: input.installmentId ?? undefined,
      lancamento_id: input.lancamentoId ?? null,
      filename,
    },
    filename,
  );
}

/**
 * 2ª via da parcela: sempre pelo payment_id exato, validado ao vivo no Asaas.
 * `expect` reforça a conferência de vencimento/valor quando temos a parcela
 * oficial em mãos (bloqueia divergências em vez de abrir o boleto errado).
 */
export async function openAsaasBankSlipPdf(
  input: {
    paymentId: string;
    clienteNome?: string | null;
    vencimento?: string | null;
    lancamentoId?: string | null;
    expect?: { due_date?: string | null; value?: number | null } | null;
  },
) {
  const filename = nomeArquivoParcela(input.clienteNome, input.vencimento);
  return openPdfFromEdgeFunction(
    "asaas-bank-slip-pdf",
    {
      payment_id: input.paymentId,
      lancamento_id: input.lancamentoId ?? null,
      expect: input.expect ?? undefined,
      filename,
    },
    filename,
  );
}

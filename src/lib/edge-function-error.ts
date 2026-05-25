const GENERIC_EDGE_FUNCTION_MESSAGE = "Edge Function returned a non-2xx status code";

function parseJsonString(value: string) {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function normalizePayload(payload: unknown): any {
  if (typeof payload === "string") {
    return parseJsonString(payload);
  }
  return payload;
}

const ASAAS_RATE_LIMIT_MESSAGE =
  "Limite temporário da API Asaas atingido. Estamos exibindo os últimos dados salvos. Tente atualizar novamente em alguns minutos.";

function looksLikeAsaasRateLimit(payload: any, raw: unknown) {
  const text = typeof raw === "string" ? raw.toLowerCase() : "";
  return (
    payload?.rate_limited === true ||
    payload?.status === 429 ||
    payload?.detail?.status === 429 ||
    (typeof payload?.error === "string" && payload.error.toLowerCase().includes("limite temporário")) ||
    text.includes("429") ||
    text.includes("rate")
  );
}

export function getMessageFromErrorPayload(payload: unknown, fallback = "Erro ao processar") {
  const normalized = normalizePayload(payload);

  if (!normalized) return fallback;

  if (typeof normalized === "string") {
    if (looksLikeAsaasRateLimit(null, normalized)) return ASAAS_RATE_LIMIT_MESSAGE;
    return normalized.trim() || fallback;
  }

  if (looksLikeAsaasRateLimit(normalized, null)) return ASAAS_RATE_LIMIT_MESSAGE;

  const quotaMessage =
    normalized?.detail?.errors?.[0]?.description ||
    normalized?.details?.errors?.[0]?.description ||
    normalized?.errors?.[0]?.description ||
    normalized?.detail?.message ||
    normalized?.details?.message ||
    normalized?.detail?.error ||
    normalized?.details?.error ||
    normalized?.description;

  const baseMessage =
    normalized?.error ||
    normalized?.message ||
    normalized?.error_description;

  if (quotaMessage && baseMessage && quotaMessage !== baseMessage) {
    return `${baseMessage}: ${quotaMessage}`;
  }

  return quotaMessage || baseMessage || fallback;
}

export async function getEdgeFunctionErrorMessage(error: unknown, fallback = "Erro ao processar") {
  if (!error) return fallback;

  const maybeError = error as {
    message?: string;
    context?: unknown;
  };

  if (maybeError?.message && maybeError.message !== GENERIC_EDGE_FUNCTION_MESSAGE) {
    return maybeError.message;
  }

  const context = maybeError?.context as any;

  if (context?.clone && typeof context.clone === "function") {
    try {
      const cloned = context.clone();
      if (typeof cloned.json === "function") {
        return getMessageFromErrorPayload(await cloned.json(), fallback);
      }
      if (typeof cloned.text === "function") {
        return getMessageFromErrorPayload(await cloned.text(), fallback);
      }
    } catch {
      // segue para os outros formatos possíveis
    }
  }

  if (context?.json && typeof context.json === "function") {
    try {
      return getMessageFromErrorPayload(await context.json(), fallback);
    } catch {
      // segue para os outros formatos possíveis
    }
  }

  if (context?.text && typeof context.text === "function") {
    try {
      return getMessageFromErrorPayload(await context.text(), fallback);
    } catch {
      // segue para os outros formatos possíveis
    }
  }

  return getMessageFromErrorPayload(error, fallback);
}
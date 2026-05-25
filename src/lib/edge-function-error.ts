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

export function getMessageFromErrorPayload(payload: unknown, fallback = "Erro ao processar") {
  const normalized = normalizePayload(payload);

  if (!normalized) return fallback;

  if (typeof normalized === "string") {
    return normalized.trim() || fallback;
  }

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
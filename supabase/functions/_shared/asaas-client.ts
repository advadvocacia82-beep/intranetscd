// Cliente Asaas compartilhado com fila serializada + backoff exponencial em 429.
// Use sempre `asaasFetch(...)` ao invés de fetch direto.
// - Concorrência: 1 chamada por vez por execução da função (Mutex).
// - Intervalo mínimo entre chamadas: 1500ms.
// - 429: backoff 5s → 15s → 30s, max 3 tentativas; depois lança AsaasRateLimitError.

const ASAAS_BASE = "https://api.asaas.com/v3";
const ASAAS_API_KEY = Deno.env.get("ASAAS_API_KEY");
const MIN_GAP_MS = 1500;
const BACKOFF_STEPS_MS = [5_000, 15_000, 30_000];

export class AsaasRateLimitError extends Error {
  status = 429;
  constructor(message = "Limite temporário da API Asaas atingido. Tente novamente em alguns minutos.") {
    super(message);
    this.name = "AsaasRateLimitError";
  }
}

let chain: Promise<unknown> = Promise.resolve();
let lastCallAt = 0;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface AsaasFetchResult<T = any> {
  ok: boolean;
  status: number;
  data: T;
}

async function rawAsaasFetch(path: string, init: RequestInit, accept: "json" | "binary"): Promise<Response> {
  if (!ASAAS_API_KEY) {
    throw new Error("ASAAS_API_KEY não configurada");
  }
  const headers: Record<string, string> = {
    "User-Agent": "IntranetSCD/1.0",
    access_token: ASAAS_API_KEY,
    Accept: accept === "binary" ? "application/pdf" : "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (init.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  return fetch(`${ASAAS_BASE}${path}`, { ...init, headers });
}

async function executeWithBackoff(path: string, init: RequestInit, accept: "json" | "binary"): Promise<Response> {
  let attempt = 0;
  while (true) {
    // Espaçamento mínimo entre chamadas
    const elapsed = Date.now() - lastCallAt;
    if (elapsed < MIN_GAP_MS) {
      await sleep(MIN_GAP_MS - elapsed);
    }

    const res = await rawAsaasFetch(path, init, accept);
    lastCallAt = Date.now();

    if (res.status !== 429) return res;

    if (attempt >= BACKOFF_STEPS_MS.length) {
      // Esgotou tentativas → propaga rate limit para o chamador decidir o fallback
      console.warn("[asaas-client] 429 após retries", path);
      throw new AsaasRateLimitError();
    }
    const wait = BACKOFF_STEPS_MS[attempt];
    console.warn(`[asaas-client] 429 em ${path} — aguardando ${wait}ms (tentativa ${attempt + 1})`);
    await sleep(wait);
    attempt += 1;
  }
}

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const next = chain.then(task, task);
  // chain nunca rejeita para não bloquear a fila inteira
  chain = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

/** Chama a API Asaas com fila, espaçamento e backoff de 429. Retorna JSON parseado. */
export function asaasFetch<T = any>(path: string, init: RequestInit = {}): Promise<AsaasFetchResult<T>> {
  return enqueue(async () => {
    const res = await executeWithBackoff(path, init, "json");
    const text = await res.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { raw: text };
    }
    return { ok: res.ok, status: res.status, data };
  });
}

/** Variante para baixar arquivos binários (PDF de boleto/carnê). */
export function asaasFetchBinary(path: string, init: RequestInit = {}): Promise<Response> {
  return enqueue(() => executeWithBackoff(path, init, "binary"));
}

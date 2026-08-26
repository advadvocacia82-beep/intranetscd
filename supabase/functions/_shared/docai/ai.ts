// docai/ai.ts — chamadas ao Lovable AI Gateway com semântica de erro explícita.
const GATEWAY = "https://ai.gateway.lovable.dev/v1";

export class GatewayBlocked extends Error {
  status: number;
  requires?: string;
  constructor(status: number, message: string, requires?: string) {
    super(message);
    this.name = "GatewayBlocked";
    this.status = status;
    this.requires = requires;
  }
}

export class GatewayTransient extends Error {
  status: number;
  retryAfter?: number;
  constructor(status: number, message: string, retryAfter?: number) {
    super(message);
    this.name = "GatewayTransient";
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

function apiKey(): string {
  const k = Deno.env.get("LOVABLE_API_KEY");
  if (!k) throw new GatewayBlocked(401, "LOVABLE_API_KEY não configurada");
  return k;
}

async function post(path: string, body: unknown): Promise<any> {
  const res = await fetch(`${GATEWAY}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (res.ok) return await res.json();

  const raw = await res.text();
  let parsed: any = null;
  try { parsed = JSON.parse(raw); } catch { /* ignore */ }
  const message = parsed?.error?.message || parsed?.message || raw.slice(0, 400) || `Gateway ${res.status}`;
  const requires = parsed?.error?.props?.requires || parsed?.props?.requires;

  if (res.status === 402 || res.status === 403 || res.status === 401) {
    throw new GatewayBlocked(res.status, message, requires);
  }
  if (res.status === 429 || res.status >= 500) {
    const ra = Number(res.headers.get("retry-after") || 0);
    throw new GatewayTransient(res.status, message, ra > 0 ? ra : undefined);
  }
  // 400 e afins: terminal, mas específico do item (não derruba o motor).
  throw new Error(`Gateway ${res.status}: ${message}`);
}

/** Chat completion simples com backoff limitado para 429/5xx. */
export async function chat(
  body: Record<string, unknown>,
  opts: { tentativas?: number } = {},
): Promise<string> {
  const max = opts.tentativas ?? 3;
  let ultimo: unknown = null;
  for (let i = 0; i < max; i++) {
    try {
      const data = await post("/chat/completions", body);
      return String(data?.choices?.[0]?.message?.content ?? "");
    } catch (e) {
      if (e instanceof GatewayBlocked) throw e;
      if (e instanceof GatewayTransient) {
        ultimo = e;
        const espera = (e.retryAfter ?? Math.pow(2, i)) * 1000 + Math.random() * 500;
        if (i < max - 1) { await new Promise((r) => setTimeout(r, espera)); continue; }
        throw e;
      }
      throw e;
    }
  }
  throw ultimo instanceof Error ? ultimo : new Error("Falha na IA");
}

export const EMBED_MODEL = "google/gemini-embedding-2";
export const EMBED_DIMS = 1536;

/** Gera embeddings para um lote de textos. Devolve null quando o modelo não bate a dimensão. */
export async function embed(textos: string[]): Promise<number[][] | null> {
  if (!textos.length) return [];
  const max = 3;
  for (let i = 0; i < max; i++) {
    try {
      const data = await post("/embeddings", {
        model: EMBED_MODEL,
        input: textos,
        encoding_format: "float",
        dimensions: EMBED_DIMS,
      });
      const vetores: number[][] = (data?.data ?? [])
        .sort((a: any, b: any) => (a.index ?? 0) - (b.index ?? 0))
        .map((d: any) => d.embedding as number[]);
      if (!vetores.length) return null;
      if (vetores[0].length !== EMBED_DIMS) {
        console.warn(`[docai/ai] embedding com ${vetores[0].length} dims (esperado ${EMBED_DIMS}) — busca vetorial desativada`);
        return null;
      }
      return vetores;
    } catch (e) {
      if (e instanceof GatewayBlocked) throw e;
      if (e instanceof GatewayTransient && i < max - 1) {
        await new Promise((r) => setTimeout(r, ((e.retryAfter ?? Math.pow(2, i)) * 1000) + Math.random() * 400));
        continue;
      }
      if (e instanceof GatewayTransient) throw e;
      console.warn("[docai/ai] embeddings indisponíveis:", (e as Error).message);
      return null;
    }
  }
  return null;
}

export function vetorParaSql(v: number[]): string {
  return `[${v.map((n) => (Number.isFinite(n) ? n.toFixed(6) : "0")).join(",")}]`;
}

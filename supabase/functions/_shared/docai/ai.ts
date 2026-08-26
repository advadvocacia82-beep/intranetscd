// docai/ai.ts — IA do motor documental SEM Lovable AI Gateway.
// Provedores diretos: OpenAI (principal) + Anthropic/Claude (fallback).
// Mantém a mesma API pública usada por extract.ts, classify.ts, search.ts e docai-index.

const OPENAI_URL = "https://api.openai.com/v1";
const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";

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

// ─────────── configuração central de modelos ───────────

const OPENAI_TEXT = Deno.env.get("DOCAI_OPENAI_MODEL") || "gpt-4o-mini";
const OPENAI_VISION = Deno.env.get("DOCAI_OPENAI_VISION_MODEL") || "gpt-4o-mini";
const ANTHROPIC_MODEL = Deno.env.get("DOCAI_CLAUDE_MODEL") || "claude-sonnet-4-6";

export const EMBED_MODEL = Deno.env.get("DOCAI_EMBED_MODEL") || "text-embedding-3-small";
export const EMBED_DIMS = 1536;

function openaiKey(): string {
  const k = Deno.env.get("OPENAI_API_KEY");
  if (!k) throw new GatewayBlocked(401, "OPENAI_API_KEY não configurada");
  return k;
}

function anthropicKey(): string | null {
  return Deno.env.get("ANTHROPIC_API_KEY") ?? null;
}

/** Converte o erro HTTP do provedor em bloqueio (terminal) ou transitório (retry). */
function erroProvedor(nome: string, status: number, raw: string, retryAfter?: number): Error {
  let parsed: any = null;
  try { parsed = JSON.parse(raw); } catch { /* ignore */ }
  const message = parsed?.error?.message || parsed?.message || raw.slice(0, 400) || `${nome} ${status}`;
  const code = String(parsed?.error?.code || parsed?.error?.type || "");

  if (status === 401 || status === 403 || status === 402 || /insufficient_quota|credit/i.test(code + message)) {
    return new GatewayBlocked(status, `${nome}: ${message}`, /quota|credit/i.test(code + message) ? "top_up" : undefined);
  }
  if (status === 429 || status >= 500) {
    return new GatewayTransient(status, `${nome}: ${message}`, retryAfter);
  }
  return new Error(`${nome} ${status}: ${message}`);
}

function temMultimodal(messages: any[]): { pdf: boolean; imagem: boolean } {
  let pdf = false, imagem = false;
  for (const m of messages ?? []) {
    if (!Array.isArray(m?.content)) continue;
    for (const p of m.content) {
      if (p?.type === "file") pdf = true;
      if (p?.type === "image_url") imagem = true;
    }
  }
  return { pdf, imagem };
}

// ─────────── OpenAI ───────────

async function openaiChat(body: Record<string, unknown>): Promise<string> {
  const messages = (body.messages ?? []) as any[];
  const { pdf, imagem } = temMultimodal(messages);
  const model = (pdf || imagem) ? OPENAI_VISION : OPENAI_TEXT;

  const res = await fetch(`${OPENAI_URL}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${openaiKey()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, model }),
  });

  if (!res.ok) {
    const raw = await res.text();
    const ra = Number(res.headers.get("retry-after") || 0);
    throw erroProvedor("OpenAI", res.status, raw, ra > 0 ? ra : undefined);
  }
  const data = await res.json();
  return String(data?.choices?.[0]?.message?.content ?? "");
}

// ─────────── Anthropic (fallback) ───────────

function paraAnthropic(messages: any[]): { system: string; msgs: any[] } {
  let system = "";
  const msgs: any[] = [];

  for (const m of messages ?? []) {
    if (m.role === "system") {
      system += (system ? "\n\n" : "") + (typeof m.content === "string" ? m.content : "");
      continue;
    }
    if (typeof m.content === "string") {
      msgs.push({ role: m.role, content: m.content });
      continue;
    }
    const partes: any[] = [];
    for (const p of m.content ?? []) {
      if (p?.type === "text") partes.push({ type: "text", text: p.text });
      else if (p?.type === "image_url") {
        const url = String(p.image_url?.url ?? "");
        const mt = url.match(/^data:([^;]+);base64,(.+)$/);
        if (mt) partes.push({ type: "image", source: { type: "base64", media_type: mt[1], data: mt[2] } });
      } else if (p?.type === "file") {
        const url = String(p.file?.file_data ?? "");
        const mt = url.match(/^data:([^;]+);base64,(.+)$/);
        if (mt) partes.push({ type: "document", source: { type: "base64", media_type: mt[1] || "application/pdf", data: mt[2] } });
      }
    }
    if (partes.length) msgs.push({ role: m.role, content: partes });
  }
  return { system, msgs };
}

async function anthropicChat(body: Record<string, unknown>): Promise<string> {
  const key = anthropicKey();
  if (!key) throw new GatewayBlocked(401, "ANTHROPIC_API_KEY não configurada");

  const { system, msgs } = paraAnthropic((body.messages ?? []) as any[]);
  const jsonOnly = (body as any).response_format?.type === "json_object";

  const res = await fetch(ANTHROPIC_URL, {
    method: "POST",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: ANTHROPIC_MODEL,
      max_tokens: 8192,
      system: (system || "") + (jsonOnly ? "\nResponda SOMENTE com JSON válido, sem markdown." : ""),
      messages: msgs,
    }),
  });

  if (!res.ok) {
    const raw = await res.text();
    const ra = Number(res.headers.get("retry-after") || 0);
    throw erroProvedor("Anthropic", res.status, raw, ra > 0 ? ra : undefined);
  }
  const data = await res.json();
  const texto = (data?.content ?? [])
    .filter((c: any) => c?.type === "text")
    .map((c: any) => c.text)
    .join("\n");
  return String(texto ?? "");
}

// ─────────── API pública ───────────

/**
 * Chat completion com retry limitado (429/5xx) na OpenAI e fallback automático para o Claude.
 * O campo `model` do body é ignorado: os modelos são centralizados aqui.
 */
export async function chat(
  body: Record<string, unknown>,
  opts: { tentativas?: number } = {},
): Promise<string> {
  const max = opts.tentativas ?? 3;
  let ultimo: unknown = null;

  for (let i = 0; i < max; i++) {
    try {
      return await openaiChat(body);
    } catch (e) {
      ultimo = e;
      if (e instanceof GatewayTransient && i < max - 1) {
        await new Promise((r) => setTimeout(r, ((e.retryAfter ?? Math.pow(2, i)) * 1000) + Math.random() * 400));
        continue;
      }
      break;
    }
  }

  // Fallback: Claude assume quando a OpenAI está bloqueada, instável ou rejeitou o formato.
  if (anthropicKey()) {
    try {
      console.warn("[docai/ai] OpenAI falhou, usando Claude:", (ultimo as Error)?.message);
      return await anthropicChat(body);
    } catch (e2) {
      console.warn("[docai/ai] Claude também falhou:", (e2 as Error)?.message);
      throw e2;
    }
  }
  throw ultimo instanceof Error ? ultimo : new Error("Falha na IA");
}

/** Embeddings via OpenAI. Devolve null quando a dimensão não bate com a coluna do banco. */
export async function embed(textos: string[]): Promise<number[][] | null> {
  if (!textos.length) return [];
  const max = 3;
  let ultimo: unknown = null;

  for (let i = 0; i < max; i++) {
    try {
      const res = await fetch(`${OPENAI_URL}/embeddings`, {
        method: "POST",
        headers: { Authorization: `Bearer ${openaiKey()}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: EMBED_MODEL,
          input: textos,
          encoding_format: "float",
          dimensions: EMBED_DIMS,
        }),
      });
      if (!res.ok) {
        const raw = await res.text();
        const ra = Number(res.headers.get("retry-after") || 0);
        throw erroProvedor("OpenAI", res.status, raw, ra > 0 ? ra : undefined);
      }
      const data = await res.json();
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
      ultimo = e;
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
  return ultimo instanceof GatewayTransient ? (() => { throw ultimo; })() : null;
}

export function vetorParaSql(v: number[]): string {
  return `[${v.map((n) => (Number.isFinite(n) ? n.toFixed(6) : "0")).join(",")}]`;
}

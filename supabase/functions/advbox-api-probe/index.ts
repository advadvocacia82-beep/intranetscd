// TEMPORÁRIO — Etapa 1 do módulo "Automação de Fluxos ADVBOX".
// Função de LEITURA APENAS: faz GETs na API ADVBox e devolve um RESUMO DE ESTRUTURA
// (chaves, tipos, contagens, cabeçalhos de rate limit). Nunca faz POST/PUT/DELETE.
// Nunca retorna o token. Dados de cliente são mascarados.
import { corsHeaders, requireApprovedUser } from "../_shared/auth.ts";

const BASE = "https://app.advbox.com.br/api/v1";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let MAXDEPTH = 6;
const SENSITIVE = /(name|nome|email|mail|phone|cell|cpf|cnpj|identification|document|address|street|zip)/i;

function mask(v: unknown): unknown {
  if (typeof v === "string") return v.length > 3 ? `${v.slice(0, 2)}***(${v.length})` : "***";
  return "***";
}

function describe(value: unknown, key = "", depth = 0): unknown {
  if (value === null) return "null";
  if (Array.isArray(value)) {
    // união das chaves de TODOS os itens (campos opcionais aparecem)
    const union: Record<string, unknown> = {};
    if (depth < MAXDEPTH) {
      for (const item of value.slice(0, 500)) {
        const d = describe(item, key, depth + 1);
        if (d && typeof d === "object" && !Array.isArray(d)) {
          for (const [k, v] of Object.entries(d as Record<string, unknown>)) {
            if (!(k in union) || union[k] === "null") union[k] = v;
          }
        } else {
          union["__scalar"] = d;
        }
      }
    }
    return { __type: "array", __len: value.length, __item_union: union };
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = depth < MAXDEPTH ? describe(v, k, depth + 1) : typeof v;
    }
    return out;
  }
  if (SENSITIVE.test(key)) return `${typeof value}:${mask(value)}`;
  if (typeof value === "string" && value.length > 120) return `string(${value.length}):${value.slice(0, 80)}…`;
  return `${typeof value}:${String(value)}`;
}

async function probe(path: string, token: string) {
  const url = `${BASE}/${path}`;
  const started = Date.now();
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  });
  const headers: Record<string, string> = {};
  res.headers.forEach((v, k) => {
    if (/ratelimit|retry|x-|limit/i.test(k)) headers[k] = v;
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text.slice(0, 300);
  }
  const topKeys = body && typeof body === "object" && !Array.isArray(body)
    ? Object.keys(body as Record<string, unknown>)
    : Array.isArray(body)
    ? [`array(${(body as unknown[]).length})`]
    : [];
  return {
    path,
    status: res.status,
    ms: Date.now() - started,
    headers,
    top_keys: topKeys,
    shape: describe(body),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const ctx = await requireApprovedUser(req);
    if (!ctx.isAdmin && !ctx.isServiceRole) {
      return new Response(JSON.stringify({ error: "admin only" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  } catch (r) {
    if (r instanceof Response) return r;
    throw r;
  }

  const token = Deno.env.get("ADVBOX_API_TOKEN");
  if (!token) {
    return new Response(JSON.stringify({ error: "ADVBOX_API_TOKEN ausente" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const url = new URL(req.url);
  MAXDEPTH = Math.max(1, Math.min(8, Number(url.searchParams.get("maxdepth") ?? 6)));
  const paths = (url.searchParams.get("paths") ?? "settings").split("|").filter(Boolean);

  const results: unknown[] = [];
  for (const p of paths) {
    try {
      results.push(await probe(p, token));
    } catch (e) {
      results.push({ path: p, error: (e as Error).message });
    }
    await sleep(2000); // rate limit: mínimo 2s entre chamadas
  }

  return new Response(JSON.stringify({ ok: true, probed_at: new Date().toISOString(), results }, null, 1), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});

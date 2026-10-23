// Cliente MCP do Tactiq (https://mcp.tactiq.io) usado só no servidor.
// Uma única conexão global do escritório fica em `tactiq_connection` (id='global').
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

export const TACTIQ_BASE = "https://mcp.tactiq.io";
export const TACTIQ_SCOPES = "mcp:meetings:own mcp:meetings:shared mcp:meetings:spaces mcp:meetings:details";

export function adminClient(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
}

export async function obterAcesso(db: SupabaseClient): Promise<string> {
  const { data: c } = await db.from("tactiq_connection").select("*").eq("id", "global").maybeSingle();
  if (!c?.access_token) throw new Error("Tactiq não conectado");
  const expira = c.expires_at ? new Date(c.expires_at).getTime() : 0;
  if (expira && expira - Date.now() > 60_000) return c.access_token;
  if (!c.refresh_token) return c.access_token;
  const r = await fetch(`${TACTIQ_BASE}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: c.refresh_token, client_id: c.client_id }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) {
    await db.from("tactiq_connection").update({ ultimo_erro: `Renovação falhou (${r.status})`, updated_at: new Date().toISOString() }).eq("id", "global");
    throw new Error("A conexão com o Tactiq expirou. Conecte novamente.");
  }
  await db.from("tactiq_connection").update({
    access_token: j.access_token,
    refresh_token: j.refresh_token ?? c.refresh_token,
    expires_at: j.expires_in ? new Date(Date.now() + j.expires_in * 1000).toISOString() : null,
    ultimo_erro: null,
    updated_at: new Date().toISOString(),
  }).eq("id", "global");
  return j.access_token;
}

async function lerResposta(r: Response): Promise<any> {
  const ct = r.headers.get("content-type") || "";
  const txt = await r.text();
  if (ct.includes("text/event-stream")) {
    const linhas = txt.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim());
    for (let i = linhas.length - 1; i >= 0; i--) {
      try { const j = JSON.parse(linhas[i]); if (j && (j.result || j.error)) return j; } catch { /* */ }
    }
    return {};
  }
  try { return JSON.parse(txt); } catch { return { error: { message: txt.slice(0, 300) } }; }
}

export class TactiqMcp {
  private sessao: string | null = null;
  private seq = 1;
  constructor(private token: string) {}

  private async rpc(method: string, params: unknown, notificacao = false) {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Authorization: `Bearer ${this.token}`,
      "Mcp-Protocol-Version": "2025-06-18",
    };
    if (this.sessao) headers["Mcp-Session-Id"] = this.sessao;
    const body = notificacao ? { jsonrpc: "2.0", method, params } : { jsonrpc: "2.0", id: this.seq++, method, params };
    const r = await fetch(TACTIQ_BASE, { method: "POST", headers, body: JSON.stringify(body) });
    const sid = r.headers.get("mcp-session-id");
    if (sid) this.sessao = sid;
    if (r.status === 401) throw new Error("Acesso ao Tactiq recusado. Conecte novamente.");
    if (notificacao) { await r.text().catch(() => ""); return null; }
    const j = await lerResposta(r);
    if (j.error) throw new Error(`Tactiq: ${j.error.message || JSON.stringify(j.error)}`);
    return j.result;
  }

  async iniciar() {
    await this.rpc("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "intranet-scd", version: "1.0.0" },
    });
    await this.rpc("notifications/initialized", {}, true);
  }

  async ferramentas(): Promise<any[]> {
    const r = await this.rpc("tools/list", {});
    return r?.tools ?? [];
  }

  async chamar(nome: string, args: Record<string, unknown>) {
    const r = await this.rpc("tools/call", { name: nome, arguments: args });
    if (r?.isError) {
      const msg = (r.content ?? []).map((c: any) => c.text).join(" ").slice(0, 400);
      throw new Error(msg || "Erro na ferramenta do Tactiq");
    }
    return r;
  }
}

/** Converte o resultado de uma ferramenta MCP em objeto/array JSON, quando possível. */
export function conteudo(result: any): any {
  if (result?.structuredContent) return result.structuredContent;
  const textos = (result?.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text);
  const junto = textos.join("\n");
  try { return JSON.parse(junto); } catch { /* */ }
  for (const t of textos) { try { return JSON.parse(t); } catch { /* */ } }
  return { texto: junto };
}

export function acharLista(obj: any): any[] {
  if (Array.isArray(obj)) return obj;
  if (!obj || typeof obj !== "object") return [];
  for (const k of ["meetings", "items", "results", "data", "transcripts", "records"]) {
    if (Array.isArray(obj[k])) return obj[k];
  }
  for (const v of Object.values(obj)) {
    if (Array.isArray(v) && v.length && typeof v[0] === "object") return v as any[];
    if (v && typeof v === "object" && !Array.isArray(v)) { const l = acharLista(v); if (l.length) return l; }
  }
  return [];
}

export function acharCursor(obj: any): string | null {
  if (!obj || typeof obj !== "object") return null;
  for (const k of ["nextCursor", "next_cursor", "cursor", "nextPageToken", "next_page_token", "next"]) {
    if (typeof obj[k] === "string" && obj[k]) return obj[k];
  }
  if (obj.pagination) return acharCursor(obj.pagination);
  return null;
}

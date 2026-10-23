// Conexão OAuth (global do escritório) com o Tactiq.
// Ações: status | start | callback | disconnect | tools (diagnóstico admin)
import { corsHeaders, requireApprovedUser } from "../_shared/auth.ts";
import { adminClient, TACTIQ_BASE, TACTIQ_SCOPES, TactiqMcp, obterAcesso } from "../_shared/tactiq.ts";

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function b64url(buf: ArrayBuffer | Uint8Array) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ""; for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function redirectValido(uri: string) {
  try {
    const u = new URL(uri);
    const h = u.hostname;
    const okHost = h === "localhost" || h === "lovable.app" ||
      [".lovable.app", ".lovableproject.com", ".lovable.dev"].some((d) => h.endsWith(d));
    if (u.protocol !== "https:" && h !== "localhost") return false;
    return okHost && u.pathname === "/integracoes/tactiq/callback";
  } catch { return false; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const db = adminClient();
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "status");
  // O retorno do Tactiq abre numa janela própria, que pode não ter a sessão da Intranet.
  // A segurança vem do "state": aleatório, de uso único, válido por 1h e criado por um admin.
  let ctx: any = null;
  if (action !== "callback") {
    try { ctx = await requireApprovedUser(req); } catch (r) { if (r instanceof Response) return r; throw r; }
  }

  try {
    if (action === "status") {
      const { data: c } = await db.from("tactiq_connection")
        .select("connected_at, connected_by, plano_transcricao, ultimo_erro, access_token").eq("id", "global").maybeSingle();
      const { data: run } = await db.from("tactiq_sync_runs").select("*").order("started_at", { ascending: false }).limit(1).maybeSingle();
      return json({
        connected: !!c?.access_token,
        connected_at: c?.connected_at ?? null,
        plano_transcricao: c?.plano_transcricao ?? null,
        ultimo_erro: c?.ultimo_erro ?? null,
        is_admin: ctx.isAdmin,
        ultima_sincronizacao: run ?? null,
      });
    }

    if (action !== "callback" && !ctx.isAdmin) return json({ error: "Somente o administrador pode conectar ou desconectar o Tactiq." }, 403);

    if (action === "start") {
      const redirect_uri = String(body.redirect_uri || "");
      if (!redirectValido(redirect_uri)) return json({ error: "Endereço de retorno inválido" }, 400);
      let { data: cli } = await db.from("tactiq_clients").select("client_id").eq("redirect_uri", redirect_uri).maybeSingle();
      if (!cli) {
        const r = await fetch(`${TACTIQ_BASE}/oauth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            client_name: "Intranet SCD Advocacia",
            redirect_uris: [redirect_uri],
            grant_types: ["authorization_code", "refresh_token"],
            response_types: ["code"],
            token_endpoint_auth_method: "none",
            scope: TACTIQ_SCOPES,
          }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.client_id) return json({ error: `O Tactiq recusou o registro da Intranet (${r.status})` }, 502);
        await db.from("tactiq_clients").insert({ redirect_uri, client_id: j.client_id });
        cli = { client_id: j.client_id };
      }
      const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
      const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
      const state = b64url(crypto.getRandomValues(new Uint8Array(24)));
      await db.from("tactiq_oauth_states").delete().lt("created_at", new Date(Date.now() - 3600_000).toISOString());
      await db.from("tactiq_oauth_states").insert({ state, code_verifier: verifier, client_id: cli.client_id, redirect_uri, user_id: ctx.userId });
      const url = new URL(`${TACTIQ_BASE}/oauth/authorize`);
      url.search = new URLSearchParams({
        response_type: "code", client_id: cli.client_id, redirect_uri, scope: TACTIQ_SCOPES,
        state, code_challenge: challenge, code_challenge_method: "S256", resource: TACTIQ_BASE,
      }).toString();
      return json({ url: url.toString() });
    }

    if (action === "callback") {
      const code = String(body.code || ""), state = String(body.state || "");
      const { data: st } = await db.from("tactiq_oauth_states").select("*").eq("state", state).maybeSingle();
      if (!st || Date.now() - new Date(st.created_at).getTime() > 3600_000) return json({ error: "Autorização expirada. Clique em Conectar Tactiq de novo." }, 400);
      await db.from("tactiq_oauth_states").delete().eq("state", state);
      const r = await fetch(`${TACTIQ_BASE}/oauth/token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code", code, redirect_uri: st.redirect_uri,
          client_id: st.client_id, code_verifier: st.code_verifier, resource: TACTIQ_BASE,
        }),
      });
      const t = await r.json().catch(() => ({}));
      if (!r.ok || !t.access_token) {
        console.error("[tactiq-oauth] token", r.status, t?.error);
        return json({ error: `O Tactiq não concluiu a autorização (${t?.error || r.status})` }, 502);
      }
      await db.from("tactiq_connection").upsert({
        id: "global", client_id: st.client_id, redirect_uri: st.redirect_uri,
        access_token: t.access_token, refresh_token: t.refresh_token ?? null,
        expires_at: t.expires_in ? new Date(Date.now() + t.expires_in * 1000).toISOString() : null,
        scope: t.scope ?? null, connected_by: st.user_id, connected_at: new Date().toISOString(),
        ultimo_erro: null, updated_at: new Date().toISOString(),
      });
      // Primeira importação do histórico, já no servidor
      const prim = fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/tactiq-sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: Deno.env.get("SUPABASE_ANON_KEY")! },
        body: JSON.stringify({ cron: true }),
      }).catch(() => null);
      // @ts-ignore EdgeRuntime existe no ambiente das funções
      try { EdgeRuntime.waitUntil(prim); } catch { /* */ }
      return json({ ok: true });
    }

    if (action === "disconnect") {
      const { data: c } = await db.from("tactiq_connection").select("client_id, refresh_token").eq("id", "global").maybeSingle();
      if (c?.refresh_token) {
        await fetch(`${TACTIQ_BASE}/oauth/revoke`, {
          method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ token: c.refresh_token, client_id: c.client_id }),
        }).catch(() => null);
      }
      await db.from("tactiq_connection").delete().eq("id", "global");
      return json({ ok: true });
    }

    if (action === "tools") {
      const mcp = new TactiqMcp(await obterAcesso(db));
      await mcp.iniciar();
      const tools = await mcp.ferramentas();
      return json({ tools: tools.map((t: any) => ({ name: t.name, description: String(t.description ?? "").slice(0, 300), props: Object.keys(t.inputSchema?.properties ?? {}), required: t.inputSchema?.required ?? [] })) });
    }

    if (action === "probe") {
      const permitidas = ["list_recent_meetings", "search_meetings", "get_meeting", "get_transcript"];
      const nome = String(body.tool || "");
      if (!permitidas.includes(nome)) return json({ error: "Ferramenta não permitida" }, 400);
      const mcp = new TactiqMcp(await obterAcesso(db));
      await mcp.iniciar();
      const r = await mcp.chamar(nome, { ...(body.args ?? {}), job_want: "sincronizar reuniões com a intranet" });
      return json({ structured: r?.structuredContent ?? null, texto: (r?.content ?? []).map((c: any) => c.text).join("\n").slice(0, 3000) });
    }

    return json({ error: "Ação desconhecida" }, 400);
  } catch (e) {
    console.error("[tactiq-oauth]", action, e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});

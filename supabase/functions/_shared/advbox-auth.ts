// Quem pode disparar as sincronizações do ADVBox (elas gravam com a chave de serviço
// e gastam o limite de requisições da API): agendamento (segredo do cron), chamadas
// internas com a chave de serviço, ou um usuário aprovado da intranet.
import { authenticateCronRequest } from "./cron-auth.ts";
import { requireApprovedUser } from "./auth.ts";

export async function autorizarSyncAdvbox(req: Request, opts: { financeiro?: boolean } = {}): Promise<Response | null> {
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const bearer = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (service && (bearer === service || req.headers.get("x-service-role-key") === service)) return null;
  if (Deno.env.get("LOVABLE_CRON_SECRET") && authenticateCronRequest(req) === null) return null;
  try {
    const ctx = await requireApprovedUser(req);
    if (opts.financeiro && !ctx.isServiceRole) {
      // Dados financeiros: só quem opera o Financeiro (operador/gestor) ou administrador.
      const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
      const sb = createClient(Deno.env.get("SUPABASE_URL")!, service);
      const { data: papel } = await sb.rpc("get_financial_role", { _user_id: ctx.userId });
      if (!ctx.isAdmin && papel !== "operator" && papel !== "manager") {
        return new Response(JSON.stringify({ error: "Sem permissão no Financeiro para sincronizar." }), {
          status: 403, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
        });
      }
    }
    return null;
  } catch (r) {
    if (r instanceof Response) return r;
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } });
  }
}

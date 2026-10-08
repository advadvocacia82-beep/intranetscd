// Envia um relatório de tarefas (já pré-visualizado) para o grupo escolhido,
// pela instância WhatsApp COMERCIAL. Somente administradores.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";
import { getZapiCredentials, zapiCall, ZapiConfigError } from "../_shared/zapi-client.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  let ctx;
  try { ctx = await requireApprovedUser(req); }
  catch (r) { if (r instanceof Response) return r; throw r; }

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (!ctx.isServiceRole) {
    const { data: admin } = await sb.rpc("has_role", { _user_id: ctx.userId, _role: "admin" });
    if (!admin) return json({ error: "Apenas administradores podem enviar relatórios para grupos." }, 403);
  }

  const body = await req.json().catch(() => ({}));
  const groupId = String(body?.groupId || "").trim();
  const groupName = String(body?.groupName || groupId).slice(0, 200);
  const message = String(body?.message || "");
  if (!groupId || !/(-group|@g\.us)$|^\d{10,}/.test(groupId)) return json({ error: "Escolha um grupo válido." }, 400);
  if (message.trim().length < 10 || message.length > 60000) return json({ error: "Relatório vazio ou grande demais." }, 400);

  let creds;
  try { creds = getZapiCredentials("comercial"); }
  catch (e) {
    if (e instanceof ZapiConfigError) return json({ error: "WhatsApp Comercial não configurado." }, 500);
    throw e;
  }

  const st = await zapiCall(creds, "/status");
  if (!(st.data as any)?.connected) {
    return json({ error: "O WhatsApp Comercial está desconectado. Reconecte pelo QR Code e tente de novo." }, 409);
  }

  const r = await zapiCall(creds, "/send-text", { body: { phone: groupId, message } });
  const messageId = (r.data as any)?.messageId || (r.data as any)?.id || null;
  const ok = r.ok && !!messageId;

  await sb.from("weekly_report_logs").insert({
    group_id: groupId, group_name: `${groupName} (Comercial)`,
    status: ok ? "sent" : "failed", message_preview: message.substring(0, 500),
    tasks_overdue: Number(body?.atrasadas) || 0, tasks_upcoming: Number(body?.pendentes) || 0,
    error_message: ok ? null : (r.error || JSON.stringify(r.data)),
  });

  console.log(`[tarefas-relatorio-enviar] grupo=${groupName} ok=${ok} http=${r.http}`);
  if (!ok) return json({ error: `Z-API recusou o envio: ${r.error || "sem messageId"}` }, 502);
  return json({ ok: true, messageId });
});

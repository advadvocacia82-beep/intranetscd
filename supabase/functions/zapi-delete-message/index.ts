import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const body = await req.json().catch(() => ({}));
    const messageId = String(body?.messageId || "").trim();
    const sectorRaw = (body?.sector || "atendimento").toString().toLowerCase();
    const sector = sectorRaw === "comercial" ? "comercial" : "atendimento";
    if (!messageId) return json({ error: "messageId obrigatório" }, 400);

    // Mensagem local + telefone da conversa
    const { data: msg, error: msgErr } = await supabase
      .from("whatsapp_messages")
      .select("id, zapi_message_id, is_from_contact, conversation_id")
      .eq("id", messageId)
      .maybeSingle();
    if (msgErr) throw msgErr;
    if (!msg) return json({ error: "Mensagem não encontrada" }, 404);

    const { data: conv } = await supabase
      .from("whatsapp_conversations")
      .select("id, contact_phone")
      .eq("id", msg.conversation_id)
      .maybeSingle();

    let zapi: { ok: boolean; status?: number; body?: unknown } = { ok: false };

    if (msg.zapi_message_id && conv?.contact_phone) {
      const SUFFIX = sector === "comercial" ? "_COMERCIAL" : "";
      const INSTANCE_ID = Deno.env.get(`ZAPI_INSTANCE_ID${SUFFIX}`);
      const TOKEN = Deno.env.get(`ZAPI_TOKEN${SUFFIX}`);
      const CLIENT_TOKEN = Deno.env.get(`ZAPI_CLIENT_TOKEN${SUFFIX}`);

      if (INSTANCE_ID && TOKEN && CLIENT_TOKEN) {
        const phone = String(conv.contact_phone).replace(/\D/g, "");
        const url =
          `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}/messages` +
          `?messageId=${encodeURIComponent(msg.zapi_message_id)}&phone=${phone}` +
          `&owner=${msg.is_from_contact ? "false" : "true"}`;
        try {
          const res = await fetch(url, {
            method: "DELETE",
            headers: { "Client-Token": CLIENT_TOKEN },
          });
          const text = await res.text();
          zapi = { ok: res.ok, status: res.status, body: text.slice(0, 300) };
          console.log("[zapi-delete-message]", res.status, text.slice(0, 200));
        } catch (e) {
          console.error("[zapi-delete-message] falha Z-API", e);
        }
      }
    }

    // Remove localmente sempre (mensagem sai da conversa na intranet)
    const { error: delErr } = await supabase
      .from("whatsapp_messages")
      .delete()
      .eq("id", messageId);
    if (delErr) throw delErr;

    return json({ ok: true, deleted_local: true, zapi });
  } catch (e) {
    console.error("[zapi-delete-message]", e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});

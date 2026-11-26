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
    const rawZapiId = String(body?.zapiMessageId || "").trim();
    const rawPhone = String(body?.phone || "").trim();
    const sectorRaw = (body?.sector || "atendimento").toString().toLowerCase();
    let sector: "comercial" | "atendimento" = sectorRaw === "comercial" ? "comercial" : "atendimento";

    if (!messageId && !(rawZapiId && rawPhone)) {
      return json({ error: "messageId obrigatório" }, 400);
    }

    let msg: {
      id: string | null;
      zapi_message_id: string | null;
      channel_message_id: string | null;
      is_from_contact: boolean;
    } | null = null;
    let conv: { contact_phone: string } | null = rawPhone ? { contact_phone: rawPhone } : null;

    if (messageId) {
      const { data, error: msgErr } = await supabase
        .from("whatsapp_messages")
        .select("id, zapi_message_id, channel_message_id, is_from_contact, conversation_id")
        .eq("id", messageId)
        .maybeSingle();
      if (msgErr) throw msgErr;
      if (!data) return json({ error: "Mensagem não encontrada" }, 404);
      msg = data as typeof msg;
      const { data: c } = await supabase
        .from("whatsapp_conversations")
        .select("contact_phone, sector")
        .eq("id", (data as Record<string, string>).conversation_id)
        .maybeSingle();
      if (c) {
        conv = { contact_phone: (c as { contact_phone: string }).contact_phone };
        // A conta é a da conversa da mensagem, não a do pedido (evita apagar pela instância errada).
        const cs = (c as { sector?: string }).sector;
        if (cs === "comercial" || cs === "atendimento") sector = cs;
      }
    } else {
      msg = { id: null, zapi_message_id: rawZapiId, channel_message_id: null, is_from_contact: false };
    }

    const zapiId = msg!.zapi_message_id || msg!.channel_message_id;
    const attempts: unknown[] = [];
    let deletedForEveryone = false;

    if (zapiId && conv?.contact_phone) {
      const SUFFIX = sector === "comercial" ? "_COMERCIAL" : "";
      const INSTANCE_ID = Deno.env.get(`ZAPI_INSTANCE_ID${SUFFIX}`);
      const TOKEN = Deno.env.get(`ZAPI_TOKEN${SUFFIX}`);
      const CLIENT_TOKEN = Deno.env.get(`ZAPI_CLIENT_TOKEN${SUFFIX}`);

      if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN) {
        return json({ error: "Credenciais Z-API não configuradas" }, 503);
      }

      const digits = String(conv.contact_phone).replace(/\D/g, "");
      const isGroup = digits.length > 15;
      // Grupos exigem o sufixo "-group" no parâmetro phone da Z-API
      const phones = isGroup ? [`${digits}-group`, digits] : [digits];
      const owners = msg!.is_from_contact ? ["false", "true"] : ["true", "false"];
      const base = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;

      outer: for (const phone of phones) {
        for (const owner of owners) {
          const url = `${base}/messages?messageId=${encodeURIComponent(zapiId)}&phone=${encodeURIComponent(phone)}&owner=${owner}`;
          try {
            const res = await fetch(url, {
              method: "DELETE",
              headers: { "Client-Token": CLIENT_TOKEN, "Content-Type": "application/json" },
            });
            const text = await res.text();
            const ok = res.ok && /"value"\s*:\s*true/.test(text);
            attempts.push({ phone, owner, status: res.status, body: text.slice(0, 200) });
            console.log(`[zapi-delete-message] phone=${phone} owner=${owner} status=${res.status} body=${text.slice(0, 200)}`);
            if (ok) {
              deletedForEveryone = true;
              break outer;
            }
          } catch (e) {
            attempts.push({ phone, owner, error: String(e).replace(/\/token\/[^/\s)"']+/g, "/token/***") });
            console.error("[zapi-delete-message] falha Z-API", e);
          }
        }
      }
    } else {
      attempts.push({ skipped: "sem zapi_message_id ou telefone" });
    }

    if (!deletedForEveryone) {
      // Não remove localmente: mantém o histórico coerente com o WhatsApp
      return json(
        {
          ok: false,
          deleted_for_everyone: false,
          error:
            "O WhatsApp não permitiu apagar esta mensagem para todos (pode ter passado do prazo ou não ter sido enviada por este número).",
          attempts,
        },
        409,
      );
    }

    if (messageId) await supabase.from("whatsapp_messages").delete().eq("id", messageId);

    return json({ ok: true, deleted_for_everyone: true, attempts });
  } catch (e) {
    console.error("[zapi-delete-message]", e);
    return json({ error: (e instanceof Error ? e.message : String(e)).replace(/\/token\/[^/\s)"']+/g, "/token/***") }, 500);
  }
});

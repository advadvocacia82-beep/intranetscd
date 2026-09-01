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
    const sector = sectorRaw === "comercial" ? "comercial" : "atendimento";
    const contains = String(body?.contains || "").trim();

    const SUFFIX0 = sector === "comercial" ? "_COMERCIAL" : "";
    const CREDS = {
      INSTANCE_ID: Deno.env.get(`ZAPI_INSTANCE_ID${SUFFIX0}`),
      TOKEN: Deno.env.get(`ZAPI_TOKEN${SUFFIX0}`),
      CLIENT_TOKEN: Deno.env.get(`ZAPI_CLIENT_TOKEN${SUFFIX0}`),
    };

    // Modo "purge": apaga para todos as mensagens enviadas por nós que contenham um texto
    if (!messageId && !rawZapiId && rawPhone && contains) {
      if (!CREDS.INSTANCE_ID || !CREDS.TOKEN || !CREDS.CLIENT_TOKEN) {
        return json({ error: "Credenciais Z-API não configuradas" }, 503);
      }
      const digits = rawPhone.replace(/\D/g, "");
      const isGroup = digits.length > 15;
      const phoneParam = isGroup ? `${digits}-group` : digits;
      const base = `https://api.z-api.io/instances/${CREDS.INSTANCE_ID}/token/${CREDS.TOKEN}`;
      const headers = { "Client-Token": CREDS.CLIENT_TOKEN, "Content-Type": "application/json" };
      let list: Record<string, unknown>[] = [];
      const fetchDebug: unknown[] = [];
      for (const p of isGroup ? [`${digits}-group`, digits] : [digits]) {
        const res = await fetch(`${base}/chat-messages/${p}?amount=100`, { headers });
        const raw = await res.text();
        let data: unknown = [];
        try { data = JSON.parse(raw); } catch { /* ignore */ }
        const arr = Array.isArray(data)
          ? data
          : ((data as Record<string, unknown>)?.messages as Record<string, unknown>[]) || [];
        fetchDebug.push({ p, status: res.status, count: arr.length, sample: raw.slice(0, 200) });
        if (arr.length) { list = arr as Record<string, unknown>[]; break; }
      }
      const needle = contains.toLowerCase();
      const results: unknown[] = [];
      for (const m of list) {
        const text = String(
          m?.text?.message || m?.message || m?.body || m?.caption || "",
        );
        const fromMe = m?.fromMe === true || m?.fromApi === true;
        if (!fromMe || !text.toLowerCase().includes(needle)) continue;
        const id = m?.messageId || m?.id;
        if (!id) continue;
        const url = `${base}/messages?messageId=${encodeURIComponent(id)}&phone=${encodeURIComponent(phoneParam)}&owner=true`;
        const dr = await fetch(url, { method: "DELETE", headers });
        const dt = await dr.text();
        const ok = dr.ok && /"value"\s*:\s*true/.test(dt);
        if (ok && m?.messageId) {
          await supabase.from("whatsapp_messages").delete().eq("zapi_message_id", m.messageId);
        }
        results.push({ id, ok, preview: text.slice(0, 60), body: dt.slice(0, 120) });
      }
      return json({ ok: true, mode: "purge", scanned: list.length, results, fetchDebug });
    }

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
        .select("contact_phone")
        .eq("id", (data as Record<string, string>).conversation_id)
        .maybeSingle();
      if (c) conv = c as { contact_phone: string };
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
            attempts.push({ phone, owner, error: String(e) });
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
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});

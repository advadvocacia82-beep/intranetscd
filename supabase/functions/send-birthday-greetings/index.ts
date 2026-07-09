// Envia parabéns diariamente para todos os aniversariantes do dia.
// - Usa a instância oficial (ZAPI_INSTANCE_ID) via zapi-send-message.
// - Envia vídeo primeiro e texto depois quando há template com vídeo.
// - Dedup por client_id + sent_date.
// - Idempotente por dia (executa apenas 1x/dia por client).
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-service-role-key, x-cron-source",
};

function formatPhone(phone: string): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  if (digits.length === 11 || digits.length === 10) return `55${digits}`;
  return digits;
}

function isBirthdayToday(birthdate: string | null | undefined): boolean {
  if (!birthdate) return false;
  const now = new Date();
  let day: number, month: number;
  if (birthdate.includes("/")) {
    const parts = birthdate.split("/");
    day = parseInt(parts[0]); month = parseInt(parts[1]) - 1;
  } else {
    const d = new Date(birthdate);
    day = d.getDate(); month = d.getMonth();
  }
  return month === now.getMonth() && day === now.getDate();
}

const FALLBACK_MESSAGE = `Prezado(a) {{NOME_DO_CLIENTE}},

Hoje é um dia especial! 🎉

O escritório SCD Advocacia & Consultoria Jurídica – Dra. Sueli Pereira Dias deseja a você um feliz aniversário, com muita saúde, paz e conquistas.

Conte sempre conosco!

Atenciosamente,

SCD – Sueli Advocacia Individual`;

async function notifyAdmins(supabase: any, title: string, body: string) {
  try {
    const { data: admins } = await supabase.from("user_roles").select("user_id").eq("role", "admin");
    if (!admins?.length) return;
    const rows = admins.map((a: any) => ({
      user_id: a.user_id,
      type: "birthday_cron_alert",
      title,
      body,
      link: "/juridico/aniversariantes",
      metadata: {},
    }));
    await supabase.from("notifications").insert(rows);
  } catch (e) {
    console.error("[notifyAdmins]", e);
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID");
    const TOKEN = Deno.env.get("ZAPI_TOKEN");
    const CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN");

    if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN) {
      return new Response(JSON.stringify({ error: "Instância oficial não configurada" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

    // 1) Verificar conexão da instância oficial
    const BASE_URL = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;
    const statusRes = await fetch(`${BASE_URL}/status`, {
      headers: { "Client-Token": CLIENT_TOKEN, "Content-Type": "application/json" },
    });
    const statusData = await statusRes.json().catch(() => ({}));
    const connected = statusData?.connected === true || statusData?.status === "connected";
    if (!connected) {
      console.error("[send-birthday-greetings] Instância desconectada:", statusData);
      await notifyAdmins(supabase, "🚨 Aniversariantes: instância WhatsApp desconectada",
        `O cron diário não conseguiu rodar porque a instância oficial (${INSTANCE_ID}) está desconectada. Reconecte para retomar os envios.`);
      return new Response(
        JSON.stringify({ error: "Instância oficial do WhatsApp está desconectada.", status: statusData }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // 2) Template padrão
    const { data: tpl } = await supabase
      .from("birthday_message_templates")
      .select("message, video_url")
      .eq("is_default", true)
      .maybeSingle();
    const messageTemplate = tpl?.message || FALLBACK_MESSAGE;
    const videoUrl = tpl?.video_url || null;

    // 3) Aniversariantes do dia (tabela local sincronizada com ADVBox)
    const { data: birthdays, error: bErr } = await supabase
      .from("advbox_birthdays")
      .select("advbox_id, customer_name, whatsapp, phone, birth_date, birth_date_raw");
    if (bErr) throw bErr;

    const todayList = (birthdays || []).filter((c: any) => {
      const raw = c.birth_date_raw || (c.birth_date ? c.birth_date.split("-").reverse().join("/") : null);
      return isBirthdayToday(raw);
    });

    const today = new Date().toISOString().split("T")[0];

    // 4) Já enviados hoje (dedup)
    const ids = todayList.map((c: any) => c.advbox_id).filter(Boolean);
    let alreadySent = new Set<number>();
    if (ids.length > 0) {
      const { data: logs } = await supabase
        .from("birthday_greetings_log")
        .select("client_id")
        .eq("sent_date", today)
        .eq("status", "sent")
        .in("client_id", ids);
      if (logs) alreadySent = new Set(logs.map((l: any) => l.client_id));
    }

    const results: any[] = [];
    let sentCount = 0, failCount = 0, noPhoneCount = 0, skippedCount = 0;

    for (const client of todayList) {
      const clientId = Number(client.advbox_id);
      const name = client.customer_name || "Cliente";

      if (alreadySent.has(clientId)) {
        skippedCount++;
        results.push({ client: name, status: "skipped", reason: "already_sent" });
        continue;
      }

      const rawPhone = client.whatsapp || client.phone;
      if (!rawPhone) {
        noPhoneCount++;
        await supabase.from("birthday_greetings_log").insert({
          client_name: name,
          client_phone: "N/A",
          client_id: clientId,
          sent_date: today,
          status: "no_phone",
          error_message: "Sem telefone cadastrado",
          sent_type: "automatic",
        });
        results.push({ client: name, status: "no_phone" });
        continue;
      }

      const phone = formatPhone(rawPhone);
      const firstName = name.split(" ")[0];
      const msg = messageTemplate
        .replace(/\{\{NOME_DO_CLIENTE\}\}/g, name)
        .replace(/\{\{primeiro_nome\}\}/g, firstName)
        .replace(/\{\{data_aniversario\}\}/g, today)
        .replace(/\{\{DATA\}\}/g, today);

      // Chama zapi-send-message com service-role bypass; ele faz o 2-step (vídeo+texto) e loga.
      const invokeRes = await fetch(`${SUPABASE_URL}/functions/v1/zapi-send-message`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-service-role-key": SERVICE_KEY,
        },
        body: JSON.stringify({
          phone,
          content: msg,
          messageType: videoUrl ? "video" : "text",
          ...(videoUrl ? { fileUrl: videoUrl } : {}),
          birthdayLog: {
            clientId,
            clientName: name,
            clientPhone: phone,
            sentBy: null,
            sentType: "automatic",
          },
        }),
      });

      const invokeData = await invokeRes.json().catch(() => ({}));
      if (invokeRes.ok) {
        sentCount++;
        results.push({ client: name, status: "sent" });
      } else if (invokeRes.status === 409) {
        skippedCount++;
        results.push({ client: name, status: "skipped", reason: "already_sent" });
      } else {
        failCount++;
        results.push({ client: name, status: "failed", detail: invokeData });
      }

      // Pequeno delay anti-bloqueio Meta
      await new Promise((r) => setTimeout(r, 2500));
    }

    if (failCount > 0) {
      await notifyAdmins(supabase, `⚠️ Aniversariantes: ${failCount} envio(s) falharam hoje`,
        `Total: ${todayList.length} · Enviados: ${sentCount} · Falhas: ${failCount} · Sem telefone: ${noPhoneCount}. Veja /juridico/aniversariantes → aba Diagnóstico.`);
    }

    return new Response(
      JSON.stringify({
        total: todayList.length,
        sent: sentCount,
        failures: failCount,
        no_phone: noPhoneCount,
        skipped: skippedCount,
        results,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("[send-birthday-greetings]", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

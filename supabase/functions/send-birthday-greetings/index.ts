import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  if (digits.length === 11 || digits.length === 10) return `55${digits}`;
  return digits;
}

function isBirthdayToday(birthdate: string): boolean {
  const now = new Date();
  const todayMonth = now.getMonth();
  const todayDay = now.getDate();

  let day: number, month: number;
  if (birthdate.includes("/")) {
    const parts = birthdate.split("/");
    day = parseInt(parts[0]);
    month = parseInt(parts[1]) - 1;
  } else {
    const d = new Date(birthdate);
    day = d.getDate();
    month = d.getMonth();
  }

  return month === todayMonth && day === todayDay;
}

const FALLBACK_MESSAGE = `Prezado(a) {{NOME_DO_CLIENTE}},

Hoje é um dia especial! 🎉

O escritório SCD Advocacia & Consultoria Jurídica – Dra. Sueli Pereira Dias deseja a você um feliz aniversário, com muita saúde, paz e conquistas.

Conte sempre conosco!

Atenciosamente,

SCD – Sueli Advocacia Individual`;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ADVBOX_API_TOKEN = Deno.env.get("ADVBOX_API_TOKEN");
    const ZAPI_INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID");
    const ZAPI_TOKEN = Deno.env.get("ZAPI_TOKEN");
    const ZAPI_CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN");

    if (!ADVBOX_API_TOKEN || !ZAPI_INSTANCE_ID || !ZAPI_TOKEN || !ZAPI_CLIENT_TOKEN) {
      return new Response(JSON.stringify({ error: "Missing required secrets" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Fetch default template
    const { data: defaultTemplate } = await supabase
      .from("birthday_message_templates")
      .select("*")
      .eq("is_default", true)
      .maybeSingle();

    const messageTemplate = defaultTemplate?.message || FALLBACK_MESSAGE;
    const videoUrl = defaultTemplate?.video_url || null;

    // Fetch birthdays from ADVBOX
    const advboxRes = await fetch("https://app.advbox.com.br/api/v1/customers/birthdays", {
      headers: { Authorization: `Bearer ${ADVBOX_API_TOKEN}`, "Content-Type": "application/json" },
    });

    const advboxText = await advboxRes.text();
    if (!advboxRes.ok) {
      throw new Error(`ADVBOX API error: ${advboxRes.status} - ${advboxText.substring(0, 200)}`);
    }

    let advboxData: any;
    try { advboxData = JSON.parse(advboxText); } catch {
      throw new Error(`ADVBOX returned non-JSON response: ${advboxText.substring(0, 200)}`);
    }
    const allClients = advboxData?.data || advboxData || [];

    const todayBirthdays = allClients.filter((c: any) => c.birthdate && isBirthdayToday(c.birthdate));
    console.log(`Found ${todayBirthdays.length} birthdays today`);

    const today = new Date().toISOString().split("T")[0];

    const clientIds = todayBirthdays.map((c: any) => c.id).filter(Boolean);
    let alreadySent = new Set<number>();
    if (clientIds.length > 0) {
      const { data: logs } = await supabase
        .from("birthday_greetings_log")
        .select("client_id")
        .eq("sent_date", today)
        .eq("status", "sent")
        .in("client_id", clientIds);
      if (logs) alreadySent = new Set(logs.map((l: any) => l.client_id));
    }

    const results: any[] = [];
    const failures: { name: string; reason: string }[] = [];

    for (const client of todayBirthdays) {
      if (alreadySent.has(client.id)) {
        results.push({ client: client.name, status: "skipped", reason: "already_sent" });
        continue;
      }

      const phone = client.cellphone || client.phone;
      if (!phone) {
        const reason = "Sem telefone cadastrado";
        await supabase.from("birthday_greetings_log").insert({
          client_name: client.name, client_phone: "N/A", client_id: client.id,
          sent_date: today, status: "no_phone", error_message: reason, sent_type: "automatic",
        });
        failures.push({ name: client.name, reason });
        results.push({ client: client.name, status: "no_phone", reason });
        continue;
      }

      const formattedPhone = formatPhone(phone);
      const firstName = (client.name || "Cliente").split(" ")[0];
      const message = messageTemplate
        .replace(/\{\{NOME_DO_CLIENTE\}\}/g, client.name || "Cliente")
        .replace(/\{\{primeiro_nome\}\}/g, firstName)
        .replace(/\{\{data_aniversario\}\}/g, today)
        .replace(/\{\{DATA\}\}/g, today);

      // Enfileira (anti-bloqueio Meta) em vez de disparar direto
      const { error: queueErr } = await supabase.from("whatsapp_send_queue").insert({
        phone: formattedPhone,
        message,
        message_type: videoUrl ? "video" : "text",
        media_url: videoUrl || null,
        caption: videoUrl ? message : null,
        category: "aniversario",
        priority: 6,
        dedupe_key: `aniversario:${client.id}:${today}`,
        origin_table: "advbox_clients",
        origin_id: String(client.id),
        metadata: { client_name: client.name },
      });

      if (queueErr) {
        results.push({ client: client.name, status: "queue_error", error: queueErr.message });
      } else {
        results.push({ client: client.name, status: "queued" });
      }
    }

    const ZAPI_BASE = `https://api.z-api.io/instances/${ZAPI_INSTANCE_ID}/token/${ZAPI_TOKEN}`;
    const zapiHeaders = { "Client-Token": ZAPI_CLIENT_TOKEN, "Content-Type": "application/json" };

    // Send alert to office if there are failures
    if (failures.length > 0) {
      try {
        const { data: setting } = await supabase
          .from("system_settings").select("value").eq("key", "office_alert_phone").single();
        const officePhone = setting?.value;
        if (officePhone && officePhone.trim() !== "") {
          const formattedOffice = formatPhone(officePhone);
          const failureLines = failures.map(f => `• ${f.name}: ${f.reason}`).join("\n");
          const alertMessage = `⚠️ *Alerta de Aniversários — ${today}*\n\n${failures.length} falha(s) no envio:\n\n${failureLines}\n\n📋 Ação necessária: Atualizar cadastro dos clientes acima.`;
          await fetch(`${ZAPI_BASE}/send-text`, {
            method: "POST", headers: zapiHeaders,
            body: JSON.stringify({ phone: formattedOffice, message: alertMessage }),
          });
          console.log(`Alert sent to office: ${formattedOffice}`);
        }
      } catch (alertErr) {
        console.error("Failed to send office alert:", alertErr);
      }
    }

    return new Response(JSON.stringify({ total: todayBirthdays.length, failures: failures.length, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Birthday greetings error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const BIRTHDAY_MESSAGE_TEMPLATE = `Prezado(a) {{NOME_DO_CLIENTE}},

Hoje é um dia especial! 🎉

O escritório SCD Advocacia & Consultoria Jurídica – Dra. Sueli Pereira Dias deseja a você um feliz aniversário, com muita saúde, paz e conquistas.

Conte sempre conosco!

Atenciosamente,

SCD – Sueli Advocacia Individual`;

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

    // Fetch birthdays from ADVBOX
    const advboxRes = await fetch("https://app.advbox.com.br/api/v1/customers/birthdays", {
      headers: { token: ADVBOX_API_TOKEN, "Content-Type": "application/json" },
    });

    if (!advboxRes.ok) {
      throw new Error(`ADVBOX API error: ${advboxRes.status}`);
    }

    const advboxData = await advboxRes.json();
    const allClients = advboxData?.data || advboxData || [];

    // Filter today's birthdays with phone numbers
    const todayBirthdays = allClients.filter((c: any) => {
      if (!c.birthdate) return false;
      if (!c.cellphone && !c.phone) return false;
      return isBirthdayToday(c.birthdate);
    });

    console.log(`Found ${todayBirthdays.length} birthdays today`);

    const today = new Date().toISOString().split("T")[0];

    // Check which ones already received greetings today
    const clientIds = todayBirthdays.map((c: any) => c.id).filter(Boolean);
    let alreadySent = new Set<number>();

    if (clientIds.length > 0) {
      const { data: logs } = await supabase
        .from("birthday_greetings_log")
        .select("client_id")
        .eq("sent_date", today)
        .in("client_id", clientIds);

      if (logs) {
        alreadySent = new Set(logs.map((l: any) => l.client_id));
      }
    }

    const ZAPI_BASE = `https://api.z-api.io/instances/${ZAPI_INSTANCE_ID}/token/${ZAPI_TOKEN}`;
    const zapiHeaders = { "Client-Token": ZAPI_CLIENT_TOKEN, "Content-Type": "application/json" };

    const results: any[] = [];

    for (const client of todayBirthdays) {
      if (alreadySent.has(client.id)) {
        results.push({ client: client.name, status: "skipped", reason: "already_sent" });
        continue;
      }

      const phone = formatPhone(client.cellphone || client.phone);
      const message = BIRTHDAY_MESSAGE_TEMPLATE.replace("{{NOME_DO_CLIENTE}}", client.name || "Cliente");

      try {
        const zapiRes = await fetch(`${ZAPI_BASE}/send-text`, {
          method: "POST",
          headers: zapiHeaders,
          body: JSON.stringify({ phone, message }),
        });

        const zapiData = await zapiRes.json();
        const status = zapiRes.ok ? "sent" : "failed";

        await supabase.from("birthday_greetings_log").insert({
          client_name: client.name,
          client_phone: phone,
          client_id: client.id,
          sent_date: today,
          status,
          error_message: status === "failed" ? JSON.stringify(zapiData) : null,
          sent_type: "automatic",
        });

        results.push({ client: client.name, status, messageId: zapiData?.messageId });
        console.log(`Birthday greeting ${status} for ${client.name}`);
      } catch (err) {
        await supabase.from("birthday_greetings_log").insert({
          client_name: client.name,
          client_phone: phone,
          client_id: client.id,
          sent_date: today,
          status: "failed",
          error_message: String(err),
          sent_type: "automatic",
        });
        results.push({ client: client.name, status: "failed", error: String(err) });
      }
    }

    return new Response(JSON.stringify({ total: todayBirthdays.length, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Birthday greetings error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

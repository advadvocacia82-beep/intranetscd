import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID");
    const TOKEN = Deno.env.get("ZAPI_TOKEN");
    const CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN");

    if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN) {
      return new Response(JSON.stringify({ error: "Z-API secrets not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const BASE_URL = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;

    // Get config
    const { data: config, error: cfgErr } = await supabase
      .from("inss_alerta_config")
      .select("*")
      .limit(1)
      .single();

    if (cfgErr || !config) {
      return new Response(JSON.stringify({ error: "Config not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let body: any = {};
    try { body = await req.json(); } catch { /* cron calls with empty body */ }

    // SEGURANÇA: o agendador chama sem corpo. Chamadas da tela (teste / enviar agora) exigem usuário aprovado
    // com papel de admin ou administrativo — antes qualquer um com a chave pública disparava WhatsApp.
    if (body && Object.keys(body).length > 0) {
      let ctx: Awaited<ReturnType<typeof requireApprovedUser>>;
      try {
        ctx = await requireApprovedUser(req);
      } catch (resp) {
        if (resp instanceof Response) return resp;
        throw resp;
      }
      if (!ctx.isServiceRole && !ctx.isAdmin) {
        const { data: papeis } = await supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
        if (!(papeis || []).some((r: any) => r.role === "administrativo")) {
          return new Response(JSON.stringify({ error: "Apenas administradores ou o administrativo podem enviar este aviso." }), {
            status: 403,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
    }

    const { test, destinatarioId } = body;

    // Get recipients
    let recipientQuery = supabase.from("inss_alerta_destinatarios").select("*").eq("ativo", true);
    if (test && destinatarioId) {
      recipientQuery = supabase.from("inss_alerta_destinatarios").select("*").eq("id", destinatarioId);
    }

    const { data: recipients, error: recErr } = await recipientQuery;
    if (recErr || !recipients || recipients.length === 0) {
      return new Response(JSON.stringify({ error: "No active recipients found" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const results: any[] = [];

    for (const dest of recipients) {
      try {
        const phone = dest.telefone.replace(/\D/g, "");
        const fullPhone = phone.startsWith("55") ? phone : `55${phone}`;

        // Enfileira (anti-bloqueio Meta)
        const today = new Date().toISOString().slice(0, 10);
        const { error: qErr } = await supabase.from("whatsapp_send_queue").insert({
          phone: fullPhone,
          message: config.mensagem_automatica,
          message_type: "text",
          category: "inss_lembrete",
          priority: 5,
          dedupe_key: test ? null : `inss:${dest.id}:${today}`,
          origin_table: "inss_alerta_destinatarios",
          origin_id: String(dest.id),
          metadata: { nome: dest.nome },
        });

        results.push({ nome: dest.nome, status: qErr ? "queue_error" : "queued", error: qErr?.message });
      } catch (e) {
        console.error(`Error queuing to ${dest.nome}:`, e);
        results.push({ nome: dest.nome, status: "error", error: String(e) });
      }
    }

    // Só é sucesso se ao menos uma mensagem entrou na fila (antes dizia "enviado" mesmo com todas falhando).
    const enviados = results.filter((r) => r.status === "queued").length;
    return new Response(JSON.stringify({ success: enviados > 0, enviados, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("send-inss-reminder error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

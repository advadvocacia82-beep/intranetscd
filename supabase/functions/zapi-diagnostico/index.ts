/**
 * Diagnóstico Z-API (somente administradores).
 * Nunca devolve token: apenas presença e final mascarado dos secrets.
 */
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, requireApprovedUser } from "../_shared/auth.ts";
import {
  getZapiCredentials,
  maskSecret,
  normalizeSector,
  phoneExists,
  secretsPresence,
  zapiCall,
  ZapiConfigError,
} from "../_shared/zapi-client.ts";
import { sendablePhone } from "../_shared/wa-identity.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let ctx;
  try {
    ctx = await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }
  if (!ctx.isAdmin) return json({ error: "Somente administradores" }, 403);

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const body = await req.json().catch(() => ({}));
    const action = String((body as any)?.action || "overview");
    const sector = normalizeSector((body as any)?.sector);

    // ── Secrets (presença) — não depende de credencial válida ──────────────
    const secrets = secretsPresence(sector);
    if (action === "secrets") return json({ sector, secrets });

    let creds;
    try {
      creds = getZapiCredentials(sector);
    } catch (e) {
      if (e instanceof ZapiConfigError) {
        return json({ error: e.message, missing: e.missing, secrets, sector }, 503);
      }
      throw e;
    }
    const identidade = {
      instance_id_mascarado: maskSecret(creds.instanceId),
      token_mascarado: maskSecret(creds.token),
      client_token_mascarado: maskSecret(creds.clientToken),
    };

    if (action === "overview") {
      const [status, me, logs, msgs, fila] = await Promise.all([
        zapiCall(creds, "/status"),
        zapiCall(creds, "/me"),
        admin
          .from("whatsapp_webhook_logs")
          .select("event_type, processing_status, received_at")
          .eq("sector", sector)
          .order("received_at", { ascending: false })
          .limit(200),
        admin
          .from("whatsapp_messages")
          .select("status, zapi_message_id, created_at, is_from_contact")
          .eq("sector", sector)
          .order("created_at", { ascending: false })
          .limit(300),
        admin
          .from("whatsapp_send_queue")
          .select("status")
          .limit(500),
      ]);

      const callbacks: Record<string, string | null> = {};
      for (const [k, v] of Object.entries((me.data as any) || {})) {
        if (/CallbackUrl$/.test(k)) callbacks[k] = (v as string) || null;
      }

      const eventos = (logs.data || []) as any[];
      const mensagens = (msgs.data || []) as any[];
      const enviadas = mensagens.filter((m) => !m.is_from_contact);

      return json({
        sector,
        identidade,
        secrets,
        instancia: {
          conectado: (status.data as any)?.connected ?? null,
          celular_conectado: (status.data as any)?.smartphoneConnected ?? null,
          nome: (me.data as any)?.name ?? null,
          http: status.http,
          erro: status.error ?? null,
        },
        webhooks: callbacks,
        eventos: {
          total_amostra: eventos.length,
          ultimo_em: eventos[0]?.received_at ?? null,
          com_erro: eventos.filter((e) => e.processing_status === "error").length,
          por_tipo: eventos.reduce((acc: Record<string, number>, e) => {
            acc[e.event_type || "desconhecido"] = (acc[e.event_type || "desconhecido"] || 0) + 1;
            return acc;
          }, {}),
        },
        mensagens: {
          amostra: mensagens.length,
          enviadas: enviadas.length,
          sem_message_id: enviadas.filter((m) => !m.zapi_message_id).length,
          por_status: enviadas.reduce((acc: Record<string, number>, m) => {
            acc[m.status || "?"] = (acc[m.status || "?"] || 0) + 1;
            return acc;
          }, {}),
        },
        fila: (fila.data || []).reduce((acc: Record<string, number>, q: any) => {
          acc[q.status || "?"] = (acc[q.status || "?"] || 0) + 1;
          return acc;
        }, {}),
      });
    }

    if (action === "logs") {
      const { data } = await admin
        .from("whatsapp_webhook_logs")
        .select("id, event_type, processing_status, received_at, processed_at, processing_ms, zapi_message_id")
        .eq("sector", sector)
        .order("received_at", { ascending: false })
        .limit(Number((body as any)?.limite) || 30);
      return json({ sector, logs: data || [] });
    }

    if (action === "log-payload") {
      const { data } = await admin
        .from("whatsapp_webhook_logs")
        .select("id, event_type, payload, received_at, processing_status")
        .eq("id", String((body as any)?.logId))
        .maybeSingle();
      return json({ log: data });
    }

    if (action === "reprocessar") {
      const { data: log } = await admin
        .from("whatsapp_webhook_logs")
        .select("id, payload, zapi_instance_id")
        .eq("id", String((body as any)?.logId))
        .maybeSingle();
      if (!log?.payload) return json({ error: "Log sem payload" }, 404);
      const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/zapi-multi-webhook?instanceId=${creds.instanceId}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(log.payload),
      });
      const data = await res.json().catch(() => null);
      return json({ reprocessado: log.id, http: res.status, resposta: data });
    }

    if (action === "envio-log") {
      const { data } = await admin
        .from("whatsapp_message_send_log" as any)
        .select("id, message_id, phone_to, status_http, latency_ms, error_text, created_at, zapi_response")
        .order("created_at", { ascending: false })
        .limit(Number((body as any)?.limite) || 20);
      return json({ logs: data || [] });
    }

    if (action === "verificar-numero") {
      const alvo = sendablePhone((body as any)?.phone);
      if (!alvo) return json({ error: "Informe um telefone real com DDI 55 (somente dígitos)." }, 400);
      const r = await phoneExists(creds, alvo);
      return json({ phone: alvo, ...r });
    }

    if (action === "envio-teste") {
      const alvo = sendablePhone((body as any)?.phone);
      if (!alvo) return json({ error: "Informe um telefone real com DDI 55 (somente dígitos)." }, 400);
      const texto = String((body as any)?.mensagem || "").trim();
      if (!texto) return json({ error: "Informe o texto do teste." }, 400);

      const existe = await phoneExists(creds, alvo);
      if (existe.exists === false) {
        return json({
          enviado: false,
          motivo: "O número informado não possui WhatsApp ativo.",
          verificacao: existe,
        }, 400);
      }
      const requestBody = { phone: alvo, message: texto };
      const r = await zapiCall(creds, "/send-text", { body: requestBody });
      const messageId =
        (r.data as any)?.messageId || (r.data as any)?.id || (r.data as any)?.zaapId || null;
      return json({
        enviado: Boolean(r.ok && messageId),
        verificacao: existe,
        requisicao: { endpoint: "/send-text", body: requestBody, headers: { "Client-Token": maskSecret(creds.clientToken) } },
        resposta: { http: r.http, data: r.data, latency_ms: r.latencyMs, erro: r.error ?? null },
        messageId,
      });
    }

    if (action === "saude-dados") {
      const [conversas, semId, duplicadas] = await Promise.all([
        admin
          .from("whatsapp_conversations")
          .select("id, contact_name, contact_phone, contact_lid, is_group, hidden_due_to_merge")
          .eq("sector", sector)
          .limit(3000),
        admin
          .from("whatsapp_messages")
          .select("id", { count: "exact", head: true })
          .eq("sector", sector)
          .eq("is_from_contact", false)
          .is("zapi_message_id", null),
        admin.rpc("wa_repair_dry_run", { p_sector: sector }),
      ]);
      const rows = ((conversas.data || []) as any[]).filter((c) => !c.hidden_due_to_merge);
      const lidNoNome = rows.filter((c) => /^[0-9]{13,}$/.test(String(c.contact_name || "")));
      const semNome = rows.filter((c) => !String(c.contact_name || "").trim());
      return json({
        sector,
        conversas_visiveis: rows.length,
        conversas_com_lid_no_nome: lidNoNome.length,
        conversas_sem_nome: semNome.length,
        exemplos_pendentes: [...lidNoNome, ...semNome].slice(0, 10).map((c) => ({
          id: c.id,
          contact_name: c.contact_name,
          contact_phone: c.contact_phone,
          contact_lid: c.contact_lid,
          is_group: c.is_group,
        })),
        mensagens_enviadas_sem_message_id: semId.count ?? 0,
        duplicidades_detectadas: (duplicadas.data || []).length,
      });
    }

    return json({ error: `Ação desconhecida: ${action}` }, 400);
  } catch (e) {
    console.error("[zapi-diagnostico]", e);
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});

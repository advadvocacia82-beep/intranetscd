// Cron diário de cobrança automática.
// Lê configurações (asaas_collection_settings) e templates customizados (asaas_collection_templates).
// Idempotente via tabela asaas_collection_messages.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { renderTemplate, formatBRL, formatDateBR, type CollectionType } from "../_shared/asaas-templates.ts";
import { avaliarCobranca } from "../_shared/cobranca-parcela.ts";
import { urlOficialAsaas } from "../_shared/cobranca-envio.ts";
import { registrarInconsistencia, mask } from "../_shared/asaas-cobranca.ts";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const ZAPI_INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID");
const ZAPI_TOKEN = Deno.env.get("ZAPI_TOKEN");
const ZAPI_CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN");

function formatPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let p = raw.replace(/\D/g, "");
  if (!p) return null;
  if (!p.startsWith("55")) p = "55" + p;
  return p;
}

async function sendWhatsApp(phone: string, message: string): Promise<{ ok: boolean; detail: any }> {
  if (!ZAPI_INSTANCE_ID || !ZAPI_TOKEN || !ZAPI_CLIENT_TOKEN) {
    return { ok: false, detail: "Z-API não configurado" };
  }
  const url = `https://api.z-api.io/instances/${ZAPI_INSTANCE_ID}/token/${ZAPI_TOKEN}/send-text`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Client-Token": ZAPI_CLIENT_TOKEN },
      body: JSON.stringify({ phone, message }),
    });
    const text = await res.text();
    let data: any; try { data = JSON.parse(text); } catch { data = { raw: text }; }
    return { ok: res.ok, detail: data };
  } catch (e) {
    return { ok: false, detail: String(e) };
  }
}

function ymd(d: Date): string { return d.toISOString().slice(0, 10); }
function shift(days: number): string {
  const d = new Date(); d.setUTCDate(d.getUTCDate() + days); return ymd(d);
}

function applyCustomTemplate(body: string, vars: { nome: string; valor: string; vencimento: string; link?: string | null; pix?: string | null }) {
  const pixBlock = vars.pix ? `\n\n📱 *PIX copia-e-cola:*\n${vars.pix}` : "";
  return body
    .replaceAll("{{nome}}", vars.nome)
    .replaceAll("{{valor}}", vars.valor)
    .replaceAll("{{vencimento}}", vars.vencimento)
    .replaceAll("{{link}}", vars.link || "(link indisponível)")
    .replaceAll("{{pix_block}}", pixBlock)
    .replaceAll("{{pix}}", vars.pix || "");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  let manual: { asaas_id?: string; message_type?: CollectionType } = {};
  if (req.method === "POST") { try { manual = await req.json(); } catch {} }

  // Envio MANUAL (asaas_id informado) dispara mensagem a um cliente específico:
  // exige usuário autenticado e aprovado (ou chamada interna com service role).
  // A execução em lote do agendador (sem asaas_id) continua como antes — só
  // enfileira cobranças legítimas, idempotentes e já filtradas pelo guardião.
  if (manual.asaas_id) {
    try {
      await requireApprovedUser(req);
    } catch (resp) {
      if (resp instanceof Response) return resp;
      throw resp;
    }
  }

  // Carrega configurações
  const { data: settings } = await service
    .from("asaas_collection_settings")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const enabled = settings?.enabled ?? true;
  const channel = settings?.channel ?? "whatsapp";
  const sendOnDue = settings?.send_on_due_date ?? true;
  const daysAfter: number[] = settings?.reminder_days_after ?? [1, 3, 7];
  const daysBefore: number[] = settings?.reminder_days_before ?? [];
  const sendIntervalSeconds: number = Math.max(0, Number(settings?.send_interval_seconds ?? 30));

  if (!manual.asaas_id && !enabled) {
    return json({ ok: true, skipped: "automação desativada" });
  }
  if (channel !== "whatsapp" && !manual.asaas_id) {
    // Email/SMS ainda não suportados nesta função
    return json({ ok: true, skipped: `canal ${channel} não implementado` });
  }

  // Carrega templates customizados
  const { data: tpls } = await service.from("asaas_collection_templates").select("message_type, body");
  const customTpl: Record<string, string> = {};
  (tpls || []).forEach((t: any) => { customTpl[t.message_type] = t.body; });

  // Determina datas alvo
  const today = ymd(new Date());
  const dateMap = new Map<string, CollectionType>();
  if (sendOnDue) dateMap.set(today, "INITIAL");
  for (const n of daysAfter) {
    const tipo: CollectionType = n === 1 ? "REMINDER_D1" : n === 3 ? "REMINDER_D3" : n === 7 ? "REMINDER_D7" : "REMINDER_D7";
    dateMap.set(shift(-n), tipo);
  }
  // dias antes do vencimento → tratamos como INITIAL antecipado
  for (const n of daysBefore) dateMap.set(shift(n), "INITIAL");

  let charges: any[] = [];
  if (manual.asaas_id) {
    const { data } = await service.from("asaas_charges").select("*").eq("asaas_id", manual.asaas_id).limit(1);
    charges = data || [];
  } else {
    const dates = Array.from(dateMap.keys());
    const { data, error } = await service
      .from("asaas_charges")
      .select("*")
      .in("status", ["PENDING", "OVERDUE", "UNDEFINED"])
      .in("due_date", dates);
    if (error) return json({ error: error.message }, 500);
    charges = data || [];
  }

  const results: any[] = [];
  let queuedIndex = 0; // controla offset entre disparos automáticos
  for (const c of charges) {
    let type: CollectionType | null = null;
    if (manual.message_type) type = manual.message_type;
    else type = dateMap.get(c.due_date) ?? null;
    if (!type) continue;

    const phone = formatPhone(c.customer_phone);
    if (!phone) { results.push({ asaas_id: c.asaas_id, type, skipped: "sem telefone" }); continue; }

    if (type !== "MANUAL") {
      const { data: existing } = await service
        .from("asaas_collection_messages")
        .select("id").eq("asaas_id", c.asaas_id).eq("message_type", type).limit(1);
      if (existing && existing.length > 0) {
        results.push({ asaas_id: c.asaas_id, type, skipped: "já enviado" });
        continue;
      }
    }

    // ── GUARDIÃO OBRIGATÓRIO ──────────────────────────────────────────────
    // Nunca cobrar parcela já paga (aqui, no provedor ou em cobrança irmã
    // duplicada), cobrança substituída, inexistente ou de lançamento excluído.
    const guarda = await avaliarCobranca(service, c, { origem: "collection-cron" });
    if (!guarda.permitido) {
      console.warn("[asaas-collection-cron] bloqueado", mask(c.asaas_id), guarda.codigo, guarda.motivo);
      if (guarda.codigo === "COBRANCA_DUPLICADA" || (guarda.codigo === "PARCELA_JA_PAGA" && guarda.charge_paga_id !== c.asaas_id)) {
        await registrarInconsistencia(service, {
          tipo: "cobranca_duplicada",
          cliente_nome: c.customer_name ?? null,
          descricao: c.description ?? null,
          vencimento: c.due_date ?? null,
          valor_sistema: Number(c.value) || null,
          asaas_id: c.asaas_id,
          divergencia: guarda.motivo,
          detalhes: { cobranca_paga: guarda.charge_paga_id, bloqueio: "envio_de_cobranca" },
        } as any);
      }
      results.push({ asaas_id: c.asaas_id, type, skipped: guarda.motivo, code: guarda.codigo });
      continue;
    }

    const vars = {
      nome: c.customer_name || "Cliente",
      valor: formatBRL(c.value),
      vencimento: formatDateBR(c.due_date),
      link: urlOficialAsaas(c.invoice_url),
      pix: c.billing_type === "PIX" || c.billing_type === "UNDEFINED" ? c.pix_qr_code : null,
    };
    const message = customTpl[type]
      ? applyCustomTemplate(customTpl[type], vars)
      : renderTemplate(type, vars);

    // Enfileira em vez de enviar direto (anti-bloqueio Meta)
    const dedupe = `cobranca:${c.asaas_id}:${type}:${ymd(new Date())}`;
    // Espaça os disparos automáticos por sendIntervalSeconds (envios manuais saem imediatamente)
    const isManual = !!manual.asaas_id;
    const offsetMs = isManual ? 0 : queuedIndex * sendIntervalSeconds * 1000;
    const scheduledAt = new Date(Date.now() + offsetMs).toISOString();
    const { error: qErr } = await service.from("whatsapp_send_queue").insert({
      phone,
      message,
      // Boleto: envia o PDF oficial (baixado ao vivo no disparo) com a mensagem como legenda.
      message_type: ["BOLETO", "UNDEFINED"].includes(String(c.billing_type)) ? "document" : "text",
      caption: ["BOLETO", "UNDEFINED"].includes(String(c.billing_type)) ? message : null,
      category: "cobranca_asaas",
      priority: type === "INITIAL" ? 4 : 5,
      dedupe_key: dedupe,
      origin_table: "asaas_charges",
      origin_id: c.asaas_id,
      scheduled_at: scheduledAt,
      metadata: { customer_name: c.customer_name, type, value: c.value, send_interval_seconds: sendIntervalSeconds },
    });
    if (!qErr && !isManual) queuedIndex++;

    await service.from("asaas_collection_messages").insert({
      charge_id: c.id,
      asaas_id: c.asaas_id,
      message_type: type,
      status: qErr ? "failed" : "queued",
      phone,
      message_preview: message.slice(0, 500),
      error_detail: qErr ? qErr.message : null,
    });

    results.push({ asaas_id: c.asaas_id, type, queued: !qErr });
  }

  return json({
    ok: true,
    processed: results.length,
    sent: results.filter((r) => r.ok).length,
    skipped: results.filter((r) => r.skipped).length,
    failed: results.filter((r) => r.ok === false).length,
    results,
  });
});

// Worker da fila de envios WhatsApp.
// Roda a cada 1 min (pg_cron). Envia no máximo 1 mensagem por execução,
// respeitando intervalo mínimo (default 5 min) + jitter + janela silenciosa + cap diário.
// Aplica variação leve no texto para reduzir similaridade entre disparos.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { avaliarCobranca } from "../_shared/cobranca-parcela.ts";
import { obterBoletoPdf } from "../_shared/cobranca-envio.ts";
import { conferirAntesDeEnviar, registrarResultadoDoEnvio } from "../_shared/nfse-envio.ts";
import { pixAindaPodeSerEnviado } from "../_shared/pix-cobranca.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Credenciais Z-API são resolvidas por sector dentro de sendZapi (FASE 5 v2).
// 'atendimento' usa ZAPI_INSTANCE_ID/TOKEN/CLIENT_TOKEN (sem sufixo).
// 'comercial' usa ZAPI_INSTANCE_ID_COMERCIAL/TOKEN_COMERCIAL/CLIENT_TOKEN_COMERCIAL.
function resolveZapiCreds(sector: "atendimento" | "comercial") {
  const SUFFIX = sector === "comercial" ? "_COMERCIAL" : "";
  const instanceId = Deno.env.get(`ZAPI_INSTANCE_ID${SUFFIX}`);
  const token = Deno.env.get(`ZAPI_TOKEN${SUFFIX}`);
  const clientToken = Deno.env.get(`ZAPI_CLIENT_TOKEN${SUFFIX}`);
  const missing: string[] = [];
  if (!instanceId) missing.push(`ZAPI_INSTANCE_ID${SUFFIX}`);
  if (!token) missing.push(`ZAPI_TOKEN${SUFFIX}`);
  if (!clientToken) missing.push(`ZAPI_CLIENT_TOKEN${SUFFIX}`);
  return { instanceId, token, clientToken, missing };
}


function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// ---- Variação de texto ----
const GREETINGS = ["Olá", "Oi", "Olá!", "Prezado(a)", "Bom contato"];
const CLOSINGS = [
  "Qualquer dúvida, estamos à disposição.",
  "Estamos à disposição para qualquer dúvida.",
  "Conte com a gente para qualquer dúvida.",
  "Permanecemos à disposição.",
];
function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}
function varyMessage(text: string, seedKey: string): string {
  if (!text) return text;
  const seed = hashSeed(seedKey);
  let out = text;
  // saudação inicial
  const greetIdx = seed % GREETINGS.length;
  out = out.replace(/^(Olá|Oi|Prezado\(a\)|Bom dia|Boa tarde|Boa noite)([,!\.])/i, `${GREETINGS[greetIdx]}$2`);
  // fechamento
  for (const c of CLOSINGS) {
    if (out.includes(c)) {
      out = out.replace(c, CLOSINGS[(seed >> 3) % CLOSINGS.length]);
      break;
    }
  }
  // pequeno marcador invisível para diferenciar payloads idênticos
  const marker = ["", "\u200b", " "][seed % 3];
  return out + marker;
}

function formatPhone(raw: string): string {
  let p = raw.replace(/\D/g, "");
  if (!p.startsWith("55")) p = "55" + p;
  return p;
}

async function sendZapi(item: any, sector: "atendimento" | "comercial"): Promise<{ ok: boolean; detail: any; fatal?: boolean }> {
  const { instanceId, token, clientToken, missing } = resolveZapiCreds(sector);
  if (missing.length > 0) {
    const msg = sector === "comercial"
      ? `Setor comercial nao configurado. Faltam secrets: ${missing.join(", ")}. Cadastre na UI Lovable.`
      : `Z-API nao configurado. Faltam secrets: ${missing.join(", ")}.`;
    // fatal=true => não fazer retry infinito
    return { ok: false, fatal: true, detail: msg };
  }
  const tokenPreview = `${token!.slice(0, 8)}...`;
  console.log(`[queue-worker] sector=${sector} instanceId=${instanceId} token=${tokenPreview} item=${item.id}`);

  const base = `https://api.z-api.io/instances/${instanceId}/token/${token}`;
  const headers = {
    "Content-Type": "application/json",
    "Client-Token": clientToken!,
  };
  const phone = formatPhone(item.phone);
  let endpoint = "/send-text";
  let body: any = { phone, message: item.message };

  switch (item.message_type) {
    case "image":
      endpoint = "/send-image";
      body = { phone, image: item.media_url, caption: item.caption || item.message || "" };
      break;
    case "document":
      endpoint = "/send-document/pdf";
      body = { phone, document: item.media_url, fileName: item.file_name || "documento.pdf", caption: item.caption || "" };
      break;
    case "video":
      endpoint = "/send-video";
      body = { phone, video: item.media_url, caption: item.caption || item.message || "" };
      break;
    case "audio":
    case "ptt":
      endpoint = "/send-audio";
      body = { phone, audio: item.media_url };
      break;
  }

  try {
    const res = await fetch(`${base}${endpoint}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let data: any; try { data = JSON.parse(text); } catch { data = { raw: text }; }
    const ok = res.ok && !data?.error && Boolean(data?.messageId || data?.id || data?.zaapId);
    return { ok, detail: data };
  } catch (e) {
    return { ok: false, detail: String(e) };
  }
}


function inQuietHours(start: string, end: string): boolean {
  // Brasília (UTC-3)
  const now = new Date(Date.now() - 3 * 3600 * 1000);
  const h = now.getUTCHours();
  const m = now.getUTCMinutes();
  const cur = h * 60 + m;
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  const s = sh * 60 + sm;
  const e = eh * 60 + em;
  if (s === e) return false;
  if (s < e) return cur >= s && cur < e;
  return cur >= s || cur < e; // janela cruza meia-noite
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  // Settings
  const { data: settings } = await service
    .from("whatsapp_send_settings")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!settings || settings.enabled === false) {
    return json({ ok: true, skipped: "fila desabilitada" });
  }

  const minInterval = settings.min_interval_seconds ?? 300;
  const jitter = settings.jitter_seconds ?? 0;
  const dailyCap = settings.daily_cap ?? 0;

  if (inQuietHours(settings.quiet_hours_start || "21:00", settings.quiet_hours_end || "08:00")) {
    return json({ ok: true, skipped: "horário silencioso" });
  }

  // Cap diário
  if (dailyCap > 0) {
    const since = new Date(); since.setUTCHours(0, 0, 0, 0);
    const { count } = await service
      .from("whatsapp_send_queue")
      .select("id", { count: "exact", head: true })
      .eq("status", "sent")
      .gte("sent_at", since.toISOString());
    if ((count || 0) >= dailyCap) {
      return json({ ok: true, skipped: `cap diário atingido (${count}/${dailyCap})` });
    }
  }

  // Pega 1 item pendente (ordem por priority, scheduled_at)
  const { data: items } = await service
    .from("whatsapp_send_queue")
    .select("*")
    .eq("status", "pending")
    .lte("scheduled_at", new Date().toISOString())
    .order("priority", { ascending: true })
    .order("scheduled_at", { ascending: true })
    .limit(1);

  const item = items?.[0];
  if (!item) return json({ ok: true, skipped: "fila vazia" });

  // Cobranças Asaas têm intervalo próprio (definido no scheduled_at) e ignoram o
  // minInterval global da fila — assim respeitamos os 15s/30s configurados.
  const isAsaasCollection = item.category === "cobranca_asaas";

  // Intervalo mínimo (somente para itens NÃO de cobrança Asaas)
  if (!isAsaasCollection && settings.last_sent_at) {
    const elapsed = (Date.now() - new Date(settings.last_sent_at).getTime()) / 1000;
    if (elapsed < minInterval) {
      return json({ ok: true, skipped: `aguardando ${Math.ceil(minInterval - elapsed)}s` });
    }
  }

  // Resolve sector: prioriza queue.sector; fallback para conversation.sector; fallback 'atendimento'
  let sector: "atendimento" | "comercial" =
    item.sector === "comercial" ? "comercial" : (item.sector === "atendimento" ? "atendimento" : "atendimento");
  if (!item.sector && item.conversation_id) {
    const { data: conv } = await service
      .from("whatsapp_conversations")
      .select("sector")
      .eq("id", item.conversation_id)
      .maybeSingle();
    if (conv?.sector === "comercial") sector = "comercial";
  }

  // ── Cobrança Asaas: reverificação AO VIVO no instante do disparo ─────────
  // Se o cliente pagou depois do agendamento, cancela o envio pendente.
  if (isAsaasCollection && item.origin_id) {
    // trava contra execuções simultâneas: só segue quem mudar pending→sending
    const { data: claimed } = await service.from("whatsapp_send_queue")
      .update({ status: "sending" }).eq("id", item.id).eq("status", "pending").select("id");
    if (!claimed?.length) return json({ ok: true, skipped: "item já em processamento" });

    const cancelar = async (motivo: string, codigo: string) => {
      await service.from("whatsapp_send_queue").update({ status: "cancelled", last_error: `${codigo}: ${motivo}` }).eq("id", item.id);
      await service.from("asaas_collection_messages").update({ status: "blocked", error_detail: `${codigo}: ${motivo}` })
        .eq("asaas_id", item.origin_id).eq("status", "queued");
      return json({ ok: true, cancelled: item.id, codigo, motivo });
    };
    const { data: charge } = await service.from("asaas_charges")
      .select("asaas_id, status, value, due_date, description, customer_cpf_cnpj, replaced_by_charge_id, customer_name")
      .eq("asaas_id", item.origin_id).maybeSingle();
    if (!charge) return await cancelar("Cobrança não encontrada.", "COBRANCA_INEXISTENTE");
    const guarda = await avaliarCobranca(service, charge as any, { origem: "queue-worker" });
    if (!guarda.permitido) return await cancelar(guarda.motivo ?? "bloqueado", guarda.codigo);

    if (item.message_type === "document") {
      try {
        const b = await obterBoletoPdf(item.origin_id);
        if (!b.ok) {
          // Sem PDF válido: cai para texto com link oficial (se houver); senão cancela.
          if (!b.invoiceUrl) return await cancelar(b.motivo ?? "PDF indisponível", "PDF_INDISPONIVEL");
          item.message_type = "text";
          item.message = `${item.caption || item.message || ""}`.replace("{{link}}", b.invoiceUrl);
        } else {
          item.media_url = `data:application/pdf;base64,${b.base64}`;
          item.file_name = b.fileName;
        }
      } catch (e) {
        // Falha de consulta ao Asaas: não envia agora, tenta depois.
        await service.from("whatsapp_send_queue").update({
          status: "pending", last_error: `ASAAS_INDISPONIVEL: ${String(e).slice(0, 300)}`,
          scheduled_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        }).eq("id", item.id);
        return json({ ok: false, adiado: item.id });
      }
    }
  }

  // Marca como enviando de forma ATÔMICA (pending -> sending): duas execuções simultâneas nunca pegam o mesmo
  // item (antes as duas enviavam a mesma mensagem ao cliente). O ramo de cobrança Asaas já fez essa trava acima.
  if (!(isAsaasCollection && item.origin_id)) {
    const { data: claimedItem } = await service.from("whatsapp_send_queue")
      .update({ status: "sending" }).eq("id", item.id).eq("status", "pending").select("id");
    if (!claimedItem?.length) return json({ ok: true, skipped: "item já em processamento" });
  }

  // ── Nota fiscal (NFS-e): confere a nota de novo no instante do envio ─────────
  // Nota cancelada ou em cancelamento nunca é enviada; o link do PDF é renovado.
  const isNfse = item.category === "nfse" && item.origin_table === "fin_notas_fiscais" && !!item.origin_id;
  if (isNfse) {
    try {
      const pre = await conferirAntesDeEnviar(service, item);
      if (!pre.ok) {
        await service.from("whatsapp_send_queue").update({ status: "cancelled", last_error: pre.motivo }).eq("id", item.id);
        return json({ ok: true, cancelled: item.id, motivo: pre.motivo });
      }
      if (pre.mediaUrl) item.media_url = pre.mediaUrl;
    } catch (e) {
      await service.from("whatsapp_send_queue").update({
        status: "pending", last_error: `NFSE_CONFERENCIA: ${String(e).slice(0, 300)}`,
        scheduled_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      }).eq("id", item.id);
      return json({ ok: false, adiado: item.id });
    }
  }

  // ── Pix da cobrança: se o cliente já pagou (ou a cobrança foi cancelada), não envia ──
  if (item.category === "pix_cobranca" && item.origin_table === "asaas_charges" && item.origin_id) {
    try {
      const pre = await pixAindaPodeSerEnviado(service, String(item.origin_id));
      if (!pre.ok) {
        await service.from("whatsapp_send_queue").update({ status: "cancelled", last_error: `PIX_COBRANCA: ${pre.motivo}` }).eq("id", item.id);
        return json({ ok: true, cancelled: item.id, motivo: pre.motivo });
      }
    } catch (e) {
      console.error("[queue-worker] pix conferência", String(e));
    }
  }

  // Variação
  const finalItem = { ...item };
  if (item.vary_text && item.message_type === "text" && item.message) {
    finalItem.message = varyMessage(item.message, item.dedupe_key || item.id);
  }

  const result = await sendZapi(finalItem, sector);
  const now = new Date().toISOString();

  if (result.ok) {
    await service.from("whatsapp_send_queue").update({
      status: "sent",
      sent_at: now,
      last_error: null,
      attempts: (item.attempts || 0) + 1,
    }).eq("id", item.id);

    if (isNfse) {
      try { await registrarResultadoDoEnvio(service, item, { ok: true }); } catch (e) { console.error("[queue-worker] nfse ok", e); }
    }

    // Próximo envio com jitter — apenas para itens não-cobrança (cobrança usa
    // seu próprio intervalo via scheduled_at)
    if (!isAsaasCollection) {
      const extra = jitter > 0 ? Math.floor(Math.random() * jitter) : 0;
      await service.from("whatsapp_send_settings").update({
        last_sent_at: new Date(Date.now() + extra * 1000).toISOString(),
      }).eq("id", settings.id);
    }

    return json({ ok: true, sent: item.id, sector, category: item.category });
  } else {
    const attempts = (item.attempts || 0) + 1;
    // fatal (creds faltando) => sem retry; sobe direto pra failed
    const failed = result.fatal === true || attempts >= 3;
    await service.from("whatsapp_send_queue").update({
      status: failed ? "failed" : "pending",
      attempts,
      last_error: typeof result.detail === "string" ? result.detail : JSON.stringify(result.detail).slice(0, 1000),
      scheduled_at: failed ? item.scheduled_at : new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    }).eq("id", item.id);
    if (isNfse) {
      try {
        await registrarResultadoDoEnvio(service, item, {
          ok: false, definitivo: failed,
          erro: typeof result.detail === "string" ? result.detail : JSON.stringify(result.detail),
        });
      } catch (e) { console.error("[queue-worker] nfse falha", e); }
    }

    return json({ ok: false, error: result.detail, item: item.id, sector, attempts, fatal: !!result.fatal });
  }
});


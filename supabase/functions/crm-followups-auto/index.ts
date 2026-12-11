/**
 * Envio automático dos follow-ups do CRM (só quando "envio automático" está ligado no funil).
 * Chamado por agendamento a cada 5 minutos. Envia pelo WhatsApp Comercial, em dia útil e dentro
 * do horário configurado, no máximo 15 por execução e com intervalo entre envios.
 * Cada follow-up é "travado" (status enviando) antes do envio: nunca sai duas vezes.
 * Se falhar, vira lembrete para o atendente enviar com 1 clique.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { authorizeFollowupRequest } from "./auth.ts";
import { diaFortaleza, ehDiaUtil, horaFortaleza } from "../_shared/tarefas-painel-core.ts";
import { preencherVariaveis, tipoDeEnvio } from "../_shared/respostas-rapidas-core.ts";

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

function base64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  // agendamento (segredo do cron) ou chamada interna com a chave de serviço
  const negado = authorizeFollowupRequest(req, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "", authenticateCronRequest);
  if (negado) return json({ error: negado.status === 500 ? "Server configuration error" : "Unauthorized" }, negado.status);
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let body: unknown;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  const parsed = z.object({ scheduled: z.literal(true) }).strict().safeParse(body);
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);

  const url = Deno.env.get("SUPABASE_URL")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const sb = createClient(url, service);

  const { data: cfg } = await sb.from("crm_funil_config").select("*").eq("id", 1).maybeSingle();
  if (!cfg?.ativo || !cfg.envio_automatico) return json({ ok: true, pulado: "envio automático desligado" });

  const agora = new Date();
  const hoje = diaFortaleza(agora);
  const hora = horaFortaleza(agora);
  const { data: fer } = await sb.from("tarefas_feriados").select("data");
  const feriados = ((fer || []) as any[]).map((f) => String(f.data).slice(0, 10));
  if (!ehDiaUtil(hoje, feriados)) return json({ ok: true, pulado: "fim de semana ou feriado" });
  if (hora < cfg.hora_envio_inicio || hora >= cfg.hora_envio_fim) return json({ ok: true, pulado: "fora do horário", hora });

  const { data: fila } = await sb.from("crm_followups")
    .select("id, lead_id, resposta_id, mensagem")
    .eq("status", "pendente").eq("automatico", true).lte("agendado_para", agora.toISOString())
    .order("agendado_para", { ascending: true }).limit(15);

  let enviados = 0, falhas = 0;
  for (const f of (fila || []) as any[]) {
    // trava: só uma execução envia este follow-up
    const { data: trava } = await sb.from("crm_followups")
      .update({ status: "enviando" }).eq("id", f.id).eq("status", "pendente").select("id, tentativas");
    if (!trava?.length) continue;

    const falhar = async (motivo: string) => {
      falhas++;
      await sb.from("crm_followups").update({
        status: "pendente", automatico: false, motivo: `Envio automático falhou: ${motivo}`.slice(0, 500),
        tentativas: (trava[0].tentativas ?? 0) + 1, lembrete_em: null,
      }).eq("id", f.id);
    };

    try {
      const { data: lead } = await sb.from("crm_leads")
        .select("id, nome, responsavel_id, whatsapp_conversation_id").eq("id", f.lead_id).maybeSingle();
      if (!lead?.whatsapp_conversation_id) { await falhar("lead sem conversa no WhatsApp"); continue; }
      const { data: conv } = await sb.from("whatsapp_conversations")
        .select("id, contact_phone, contact_lid, contact_name, sector").eq("id", lead.whatsapp_conversation_id).maybeSingle();
      if (!conv) { await falhar("conversa não encontrada"); continue; }

      let atendente = "";
      if (lead.responsavel_id) {
        const { data: p } = await sb.from("profiles").select("full_name").eq("user_id", lead.responsavel_id).maybeSingle();
        atendente = p?.full_name || "";
      }
      const vars = { nome: lead.nome || conv.contact_name, atendente };

      const corpo: Record<string, unknown> = {
        conversationId: conv.id, phone: conv.contact_phone, lid: conv.contact_lid, sector: conv.sector || "comercial",
      };
      if (f.resposta_id) {
        const { data: r } = await sb.from("wa_respostas_rapidas").select("*").eq("id", f.resposta_id).maybeSingle();
        if (!r || !r.ativo) { await falhar("resposta rápida inativa ou apagada"); continue; }
        const tipo = tipoDeEnvio(r);
        corpo.content = tipo === "audio" ? "" : preencherVariaveis(r.conteudo || "", vars);
        corpo.messageType = tipo;
        if (tipo !== "text") {
          const { data: arq, error } = await sb.storage.from("wa-respostas").download(r.arquivo_path);
          if (error || !arq) { await falhar("arquivo da resposta não encontrado"); continue; }
          corpo.fileBase64 = `data:${r.arquivo_mime || arq.type || "application/octet-stream"};base64,${base64(new Uint8Array(await arq.arrayBuffer()))}`;
          corpo.fileName = r.arquivo_nome || undefined;
        }
      } else if (f.mensagem?.trim()) {
        corpo.content = preencherVariaveis(f.mensagem, vars);
        corpo.messageType = "text";
      } else {
        await falhar("follow-up sem mensagem");
        continue;
      }

      const resp = await fetch(`${url}/functions/v1/zapi-send-message`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${service}`, "x-service-role-key": service },
        body: JSON.stringify(corpo),
      });
      const txt = await resp.text();
      let body: any = null;
      try { body = JSON.parse(txt); } catch { /* texto */ }
      if (!resp.ok || body?.error || body?.success === false) {
        await falhar(String(body?.error || txt || resp.status).slice(0, 300));
        continue;
      }
      await sb.from("crm_followups").update({
        status: "enviado", concluido_em: new Date().toISOString(), motivo: "Enviado automaticamente",
      }).eq("id", f.id);
      enviados++;
      await esperar(4000 + Math.floor(Math.random() * 4000)); // ritmo humano entre envios
    } catch (e) {
      await falhar(String((e as Error)?.message || e));
    }
  }
  return json({ ok: true, enviados, falhas });
});

/**
 * Relatório diário de potenciais leads para um grupo de WhatsApp (instância Comercial).
 * - acao "tick" (agendamento a cada 15 min): envia uma vez por dia, a partir do horário configurado,
 *   só com o relatório ligado e com grupo escolhido. Registro com chave única: nunca duplica.
 * - acao "previa" / "enviar" (administrador): ver a mensagem ou mandar agora.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { requireApprovedUser } from "../_shared/auth.ts";
import { getZapiCredentials, zapiCall, ZapiConfigError } from "../_shared/zapi-client.ts";
import { diaFortaleza, horaFortaleza, horarioDevido } from "../_shared/tarefas-painel-core.ts";
import { mensagemRelatorio, type PotencialLead } from "../_shared/potenciais-core.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);

  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, service);
  const bearer = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const porSistema = bearer === service || (!!Deno.env.get("LOVABLE_CRON_SECRET") && authenticateCronRequest(req) === null);
  let userId: string | null = null;
  if (!porSistema) {
    try {
      const ctx = await requireApprovedUser(req);
      userId = ctx.userId;
      const { data: admin } = await sb.rpc("has_role", { _user_id: ctx.userId, _role: "admin" });
      if (!admin && !ctx.isServiceRole) return json({ error: "Apenas administradores." }, 403);
    } catch (r) {
      if (r instanceof Response) return r;
      throw r;
    }
  }

  const body = await req.json().catch(() => ({}));
  const acao = String(body?.acao || (porSistema ? "tick" : ""));
  try {
    const { data: cfg } = await sb.from("crm_potenciais_config").select("*").eq("id", 1).maybeSingle();
    if (!cfg) return json({ error: "Configuração não encontrada (aplique a migration)." }, 500);
    const hoje = diaFortaleza();
    const dia = /^\d{4}-\d{2}-\d{2}$/.test(String(body?.dia || "")) ? String(body.dia) : hoje;

    const montar = async () => {
      const { data, error } = await sb.rpc("crm_potenciais_leads", { p_de: dia, p_ate: dia, p_min: cfg.min_mensagens });
      if (error) throw new Error(error.message);
      const { data: etapas } = await sb.from("crm_pipeline_stages").select("slug, name");
      const nomes = new Map(((etapas || []) as any[]).map((e) => [e.slug, e.name]));
      const lista = (data || []) as PotencialLead[];
      return { lista, mensagem: mensagemRelatorio(dia, lista, cfg.min_mensagens, (s) => nomes.get(s) || s) };
    };

    if (acao === "previa") {
      const { lista, mensagem } = await montar();
      return json({ ok: true, dia, total: lista.length, mensagem, grupo: cfg.grupo_nome || null });
    }

    if (acao === "tick") {
      // Envio agendado: só o agendamento (segredo do cron) ou chamada interna — nunca a sessão de um usuário.
      if (!porSistema) return json({ error: "Envio agendado só pelo agendamento." }, 403);
      if (!cfg.relatorio_ativo) return json({ ok: true, pulado: "relatório desligado" });
      if (!cfg.grupo_id) return json({ ok: true, pulado: "sem grupo configurado" });
      if (!horarioDevido(horaFortaleza(), cfg.hora_envio)) return json({ ok: true, pulado: "fora do horário" });
    } else if (acao !== "enviar") {
      return json({ error: "Ação inválida" }, 400);
    }
    if (!cfg.grupo_id) return json({ error: "Escolha o grupo do relatório na configuração." }, 400);

    let creds;
    try { creds = getZapiCredentials("comercial"); }
    catch (e) { if (e instanceof ZapiConfigError) return json({ error: "WhatsApp Comercial não configurado." }, 503); throw e; }
    const st = await zapiCall(creds, "/status");
    if (!(st.data as any)?.connected) return json({ ok: false, erro: "WhatsApp Comercial desconectado." }, 409);

    // Registra ANTES de enviar: o automático sai uma única vez por dia.
    const chave = acao === "tick" ? `auto:${dia}` : `manual:${crypto.randomUUID()}`;
    const { data: reg, error: errReg } = await sb.from("crm_potenciais_envios").insert({
      data: dia, chave, grupo_id: cfg.grupo_id, grupo_nome: cfg.grupo_nome, criado_por: userId,
    }).select("id").single();
    if (errReg) {
      if ((errReg as any).code === "23505") return json({ ok: true, pulado: "já enviado hoje" });
      throw new Error(errReg.message);
    }

    const { lista, mensagem } = await montar();
    const r = await zapiCall(creds, "/send-text", { body: { phone: cfg.grupo_id, message: mensagem } });
    const ok = r.ok && !!((r.data as any)?.messageId || (r.data as any)?.zaapId || (r.data as any)?.id);
    await sb.from("crm_potenciais_envios").update({
      total: lista.length, mensagem, status: ok ? (lista.length ? "enviado" : "vazio") : "erro",
      erro: ok ? null : (r.error || "Z-API não confirmou o envio"), enviado_em: ok ? new Date().toISOString() : null,
    }).eq("id", reg.id);
    if (!ok) {
      // Falhou no automático: libera a chave do dia para o próximo agendamento tentar de novo (dentro da janela).
      if (acao === "tick") await sb.from("crm_potenciais_envios").update({ chave: `falha:${dia}:${crypto.randomUUID()}` }).eq("id", reg.id);
      return json({ ok: false, erro: r.error || "Z-API não confirmou o envio" }, 502);
    }
    return json({ ok: true, total: lista.length });
  } catch (e) {
    console.error("[crm-potenciais-relatorio]", e);
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});

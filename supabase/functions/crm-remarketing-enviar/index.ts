/**
 * Envio das campanhas de remarketing APROVADAS (WhatsApp Comercial).
 * Chamado só pelo agendamento (segredo do cron) ou chamada interna — nunca por sessão de usuário.
 * Por campanha: dia útil, dentro do horário, até o limite diário, intervalo aleatório entre mensagens,
 * cada destinatário travado ("enviando") antes do envio e opt-out conferido na hora.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { getZapiCredentials, zapiCall, ZapiConfigError } from "../_shared/zapi-client.ts";
import { diaFortaleza, ehDiaUtil, horaFortaleza } from "../_shared/tarefas-painel-core.ts";
import { preencherVariaveis, tipoDeEnvio } from "../_shared/respostas-rapidas-core.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ORCAMENTO_MS = 110_000;
export const RODAPE_SAIDA = "\n\n_Para não receber mais mensagens, responda SAIR._";

function base64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
const chaveTel = (t: unknown) => {
  let d = String(t ?? "").replace(/\D/g, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  return d.length >= 10 ? d.slice(0, 2) + d.slice(-8) : null;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const bearer = /^Bearer ([^\s,]+)$/.exec(req.headers.get("authorization") ?? "")?.[1];
  const autorizado = (service && bearer === service) || (!!Deno.env.get("LOVABLE_CRON_SECRET") && authenticateCronRequest(req) === null);
  if (!autorizado) return json({ error: "Unauthorized" }, 401);

  const url = Deno.env.get("SUPABASE_URL")!;
  const sb = createClient(url, service);
  const inicio = Date.now();
  const agora = new Date();
  const hoje = diaFortaleza(agora);
  const hora = horaFortaleza(agora);

  const { data: fer } = await sb.from("tarefas_feriados").select("data");
  if (!ehDiaUtil(hoje, ((fer || []) as any[]).map((f) => String(f.data).slice(0, 10)))) {
    return json({ ok: true, pulado: "fim de semana ou feriado" });
  }
  const { data: campanhas } = await sb.from("crm_remarketing_campanhas")
    .select("*").eq("status", "aprovada").order("aprovado_em", { ascending: true });
  const ativas = ((campanhas || []) as any[]).filter((c) => hora >= c.hora_inicio && hora < c.hora_fim);
  if (!ativas.length) return json({ ok: true, pulado: "nenhuma campanha no horário" });

  let creds;
  try { creds = getZapiCredentials("comercial"); }
  catch (e) { if (e instanceof ZapiConfigError) return json({ error: "WhatsApp Comercial não configurado" }, 503); throw e; }
  const st = await zapiCall(creds, "/status");
  if (!(st.data as any)?.connected) return json({ ok: false, erro: "WhatsApp Comercial desconectado" });

  // começo do dia em Fortaleza (-03:00) para o limite diário
  const inicioDia = new Date(`${hoje}T00:00:00-03:00`).toISOString();
  const resultado: Record<string, { enviados: number; erros: number }> = {};

  // Envio interrompido (função caiu no meio): não reenvia sozinho — pode já ter saído. Marca para conferir.
  await sb.from("crm_remarketing_destinatarios")
    .update({ status: "erro", motivo: "Envio interrompido — confira na conversa antes de reenviar" })
    .eq("status", "enviando").lt("travado_em", new Date(Date.now() - 15 * 60_000).toISOString());

  for (const c of ativas) {
    if (Date.now() - inicio > ORCAMENTO_MS) break;
    const r = { enviados: 0, erros: 0 };
    resultado[c.nome] = r;

    const { count: jaHoje } = await sb.from("crm_remarketing_destinatarios")
      .select("id", { count: "exact", head: true })
      .eq("campanha_id", c.id).eq("status", "enviado").gte("enviado_em", inicioDia);
    let restante = c.limite_diario - (jaHoje ?? 0);

    const { data: resp } = await sb.from("wa_respostas_rapidas").select("*").eq("id", c.resposta_id).maybeSingle();
    if (!resp || !resp.ativo) {
      await sb.from("crm_remarketing_campanhas").update({ status: "pausada" }).eq("id", c.id);
      console.warn("[remarketing] mensagem da campanha inativa/apagada — pausada", c.id);
      continue;
    }
    const tipo = tipoDeEnvio(resp);
    let arquivo: string | null = null;
    if (tipo !== "text") {
      const { data: arq } = await sb.storage.from("wa-respostas").download(resp.arquivo_path);
      if (!arq) { await sb.from("crm_remarketing_campanhas").update({ status: "pausada" }).eq("id", c.id); continue; }
      arquivo = `data:${resp.arquivo_mime || arq.type};base64,${base64(new Uint8Array(await arq.arrayBuffer()))}`;
    }
    let atendente = "";
    if (c.aprovado_por) {
      const { data: p } = await sb.from("profiles").select("full_name").eq("user_id", c.aprovado_por).maybeSingle();
      atendente = p?.full_name || "";
    }

    while (restante > 0 && Date.now() - inicio < ORCAMENTO_MS) {
      const { data: prox } = await sb.from("crm_remarketing_destinatarios")
        .select("id, conversation_id, nome, telefone").eq("campanha_id", c.id).eq("status", "pendente")
        .order("criado_em", { ascending: true }).limit(1);
      const d = (prox || [])[0] as any;
      if (!d) break;
      const { data: trava } = await sb.from("crm_remarketing_destinatarios")
        .update({ status: "enviando", travado_em: new Date().toISOString() }).eq("id", d.id).eq("status", "pendente").select("id");
      if (!trava?.length) continue;

      const pular = async (motivo: string) =>
        sb.from("crm_remarketing_destinatarios").update({ status: "pulado", motivo }).eq("id", d.id);
      // opt-out conferido na hora (pode ter chegado depois da aprovação)
      const k = chaveTel(d.telefone);
      const { data: opt } = await sb.from("crm_remarketing_optout").select("telefone_chave")
        .or(`conversation_id.eq.${d.conversation_id}${k ? `,telefone_chave.eq.${k}` : ""}`).limit(1);
      if (opt?.length) { await pular("Pediu para não receber"); continue; }
      const { data: conv } = await sb.from("whatsapp_conversations")
        .select("id, contact_phone, contact_lid, sector").eq("id", d.conversation_id).maybeSingle();
      if (!conv) { await pular("Conversa não encontrada"); continue; }

      const corpo: Record<string, unknown> = {
        conversationId: conv.id, phone: conv.contact_phone, lid: conv.contact_lid, sector: "comercial", messageType: tipo,
      };
      const vars = { nome: d.nome, atendente };
      if (tipo === "text") corpo.content = preencherVariaveis(resp.conteudo, vars) + (c.incluir_saida ? RODAPE_SAIDA : "");
      else {
        corpo.content = tipo === "audio" ? "" : preencherVariaveis(resp.conteudo || "", vars);
        corpo.fileBase64 = arquivo;
        corpo.fileName = resp.arquivo_nome || undefined;
      }
      const res = await fetch(`${url}/functions/v1/zapi-send-message`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${service}`, "x-service-role-key": service },
        body: JSON.stringify(corpo),
      });
      const txt = await res.text();
      let body: any = null;
      try { body = JSON.parse(txt); } catch { /* texto */ }
      if (!res.ok || body?.error || body?.success === false) {
        r.erros++;
        await sb.from("crm_remarketing_destinatarios").update({ status: "erro", motivo: String(body?.error || txt || res.status).slice(0, 300) }).eq("id", d.id);
      } else {
        r.enviados++;
        restante--;
        const quando = new Date().toISOString();
        await sb.from("crm_remarketing_destinatarios").update({ status: "enviado", enviado_em: quando, motivo: null }).eq("id", d.id);
        await sb.from("crm_remarketing_campanhas").update({ ultimo_envio_em: quando }).eq("id", c.id);
      }
      // intervalo aleatório entre mensagens (ritmo humano, evita bloqueio do número)
      const pausa = (c.intervalo_min_seg + Math.random() * (c.intervalo_max_seg - c.intervalo_min_seg)) * 1000;
      if (Date.now() - inicio + pausa > ORCAMENTO_MS) break;
      await esperar(pausa);
    }

    const { count: faltam } = await sb.from("crm_remarketing_destinatarios")
      .select("id", { count: "exact", head: true }).eq("campanha_id", c.id).in("status", ["pendente", "enviando"]);
    if ((faltam ?? 0) === 0) {
      await sb.from("crm_remarketing_campanhas").update({ status: "concluida", concluido_em: new Date().toISOString() }).eq("id", c.id);
    }
  }
  console.log("[crm-remarketing-enviar]", hoje, hora, JSON.stringify(resultado));
  return json({ ok: true, resultado });
});

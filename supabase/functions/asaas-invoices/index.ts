// NFS-e: emitir, consultar, cancelar, salvar configuração e varredura agendada.
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { requireApprovedUser } from "../_shared/auth.ts";
import { asaasFetch } from "../_shared/asaas-client.ts";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { aplicarInvoice, emitirNota, registrarEvento } from "../_shared/asaas-nfse.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const Impostos = z.object({
  retainIss: z.boolean(), iss: z.number().min(0).max(100), cofins: z.number().min(0).max(100), csll: z.number().min(0).max(100),
  inss: z.number().min(0).max(100), ir: z.number().min(0).max(100), pis: z.number().min(0).max(100),
  nbsCode: z.string().max(20).optional(),
});
const Emitir = z.object({
  action: z.literal("emitir"),
  payment: z.string().regex(/^pay_\w+$/).optional().nullable(),
  customer: z.string().regex(/^cus_\w+$/).optional().nullable(),
  customer_name: z.string().max(200).optional().nullable(),
  valor: z.number().positive().max(10_000_000),
  data_efetiva: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  descricao: z.string().trim().min(3).max(2000),
  observacoes: z.string().max(2000).optional().nullable(),
  municipal_service_code: z.string().max(30).optional().nullable(),
  municipal_service_id: z.string().max(50).optional().nullable(),
  municipal_service_name: z.string().max(300).optional().nullable(),
  impostos: Impostos,
}).refine((v) => !!v.payment || !!v.customer, "Informe a cobrança ou o cliente")
  .refine((v) => !!v.municipal_service_code || !!v.municipal_service_id, "Informe o código do serviço");
const PorNota = z.object({ action: z.enum(["consultar", "cancelar"]), nota_id: z.string().uuid() });
const Config = z.object({
  action: z.literal("salvar_config"),
  emissao_automatica: z.boolean(),
  descricao_padrao: z.string().max(2000).nullable(),
  observacoes_padrao: z.string().max(2000).nullable(),
  municipal_service_code: z.string().max(30).nullable(),
  municipal_service_id: z.string().max(50).nullable(),
  municipal_service_name: z.string().max(300).nullable(),
  impostos: Impostos,
});

async function varrer() {
  const limite = new Date(Date.now() - 10 * 60_000).toISOString();
  const { data: pend } = await sb.from("fin_notas_fiscais").select("id, asaas_invoice_id, status")
    .in("status", ["PENDENTE_ENVIO", "SCHEDULED", "SYNCHRONIZED", "PROCESSING_CANCELLATION"]).lt("updated_at", limite).limit(100);
  let atualizadas = 0;
  for (const n of pend ?? []) {
    if (n.asaas_invoice_id) {
      const r = await asaasFetch(`/invoices/${n.asaas_invoice_id}`);
      if (r.ok && r.data?.status !== n.status) { await aplicarInvoice(sb, r.data, "VARREDURA"); atualizadas++; }
      continue;
    }
    // Envio sem resposta: procura pela referência antes de qualquer nova tentativa.
    const r = await asaasFetch(`/invoices?externalReference=${n.id}&limit=5`);
    const inv = r.ok ? (r.data?.data ?? [])[0] : null;
    if (inv) {
      await sb.from("fin_notas_fiscais").update({ asaas_invoice_id: inv.id }).eq("id", n.id);
      await aplicarInvoice(sb, inv, "VARREDURA"); atualizadas++;
    } else if (r.ok) {
      await sb.from("fin_notas_fiscais").update({ status: "FALHA_ENVIO", erro: "A nota não chegou ao Asaas. Pode emitir novamente.", updated_at: new Date().toISOString() }).eq("id", n.id);
      await registrarEvento(sb, { nota_id: n.id, tipo: "VARREDURA", status_anterior: n.status, status_novo: "FALHA_ENVIO", mensagem: "Não encontrada no Asaas" });
      atualizadas++;
    }
  }
  return { verificadas: pend?.length ?? 0, atualizadas };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    // Chamada agendada (varredura diária)
    if (req.headers.get("authorization") && authenticateCronRequest(req) === null) {
      return json({ ok: true, ...(await varrer()) });
    }
    let ctx;
    try { ctx = await requireApprovedUser(req); } catch (r) { if (r instanceof Response) return r; throw r; }
    const { data: papel } = await sb.rpc("get_financial_role", { _user_id: ctx.userId });
    const role = ctx.isAdmin ? "manager" : String(papel ?? "none");
    if (!["operator", "manager"].includes(role)) return json({ error: "Sem permissão financeira para notas fiscais." }, 403);

    const raw = await req.json().catch(() => null);
    const action = raw?.action;

    if (action === "emitir") {
      const p = Emitir.safeParse(raw);
      if (!p.success) return json({ error: p.error.issues.map((i) => i.message).join("; ") }, 400);
      const { action: _a, ...input } = p.data;
      const r = await emitirNota(sb, input, "manual", ctx.userId);
      return json(r, r.ok ? 200 : (r as any).duplicada ? 409 : 422);
    }
    if (action === "consultar" || action === "cancelar") {
      const p = PorNota.safeParse(raw);
      if (!p.success) return json({ error: "Nota inválida" }, 400);
      const { data: n } = await sb.from("fin_notas_fiscais").select("id, asaas_invoice_id, status").eq("id", p.data.nota_id).maybeSingle();
      if (!n?.asaas_invoice_id) return json({ error: "Nota ainda não registrada no Asaas." }, 404);
      if (action === "cancelar" && role !== "manager") return json({ error: "Só o gestor financeiro pode cancelar notas." }, 403);
      const r = action === "consultar"
        ? await asaasFetch(`/invoices/${n.asaas_invoice_id}`)
        : await asaasFetch(`/invoices/${n.asaas_invoice_id}/cancel`, { method: "POST", body: "{}" });
      if (!r.ok) {
        const msg = JSON.stringify(r.data?.errors ?? r.data);
        await registrarEvento(sb, { nota_id: n.id, asaas_invoice_id: n.asaas_invoice_id, tipo: action === "cancelar" ? "CANCELAMENTO_RECUSADO" : "CONSULTA_FALHOU", mensagem: msg, user_id: ctx.userId });
        return json({ error: msg }, r.status);
      }
      const ap = await aplicarInvoice(sb, r.data, action === "cancelar" ? "CANCELAMENTO_SOLICITADO" : "CONSULTA", null, ctx.userId);
      return json({ ok: true, status: ap.status });
    }
    if (action === "salvar_config") {
      if (role !== "manager") return json({ error: "Só o gestor financeiro altera a configuração." }, 403);
      const p = Config.safeParse(raw);
      if (!p.success) return json({ error: p.error.issues.map((i) => i.message).join("; ") }, 400);
      const { action: _a, ...cfg } = p.data;
      if (cfg.emissao_automatica && (!cfg.descricao_padrao?.trim() || (!cfg.municipal_service_code && !cfg.municipal_service_id)))
        return json({ error: "Para ligar a emissão automática informe a descrição e o código do serviço." }, 400);
      const { error } = await sb.from("fin_notas_config").update({ ...cfg, updated_by: ctx.userId, updated_at: new Date().toISOString() }).eq("id", 1);
      if (error) return json({ error: error.message }, 500);
      await registrarEvento(sb, { tipo: "CONFIG_ALTERADA", detalhes: { emissao_automatica: cfg.emissao_automatica }, user_id: ctx.userId });
      return json({ ok: true });
    }
    return json({ error: "Ação inválida" }, 400);
  } catch (e) {
    console.error("[asaas-invoices]", e);
    return json({ error: (e as Error).message }, 500);
  }
});

// Pix de uma cobrança que já existe no Asaas.
//   action "gerar"            → busca o QR Code na hora, grava na cobrança e devolve tudo.
//   action "enviar_whatsapp"  → gera de novo e coloca na fila do WhatsApp do escritório.
// Somente leitura no Asaas: não cria cobrança, não dá baixa e não usa chave avulsa.
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { requireApprovedUser } from "../_shared/auth.ts";
import { AsaasRateLimitError } from "../_shared/asaas-client.ts";
import { buscarPixDetalhado, mask } from "../_shared/asaas-cobranca.ts";
import { buscarPayment, hojeFortaleza } from "../_shared/asaas-documento.ts";
import { enfileirarPixWhatsApp, gerarPixDaCobranca, type DepsPix } from "../_shared/pix-cobranca.ts";
import { podeEnviarPix } from "../_shared/pix-regras.ts";
import { getZapiCredentials, phoneExists } from "../_shared/zapi-client.ts";

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const Entrada = z.object({
  action: z.enum(["gerar", "enviar_whatsapp"]),
  asaas_id: z.string().trim().min(3).max(60).regex(/^[A-Za-z0-9_]+$/, "Identificador de cobrança inválido."),
  telefone: z.string().trim().max(25).optional().nullable(),
});

const deps: DepsPix = {
  buscarPayment,
  buscarQr: buscarPixDetalhado,
  hoje: hojeFortaleza,
  agora: () => new Date(),
  validarTelefone: async (telefone) => {
    try {
      const r = await Promise.race([
        phoneExists(getZapiCredentials("atendimento"), telefone),
        new Promise<null>((ok) => setTimeout(() => ok(null), 10_000)),
      ]);
      return r && r.checked ? r.exists : null;
    } catch { return null; }
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  let asaasId = "";
  try {
    let ctx;
    try { ctx = await requireApprovedUser(req); } catch (r) { if (r instanceof Response) return r; throw r; }

    const p = Entrada.safeParse(await req.json().catch(() => null));
    if (!p.success) return json({ error: p.error.issues.map((i) => i.message).join("; ") }, 400);
    asaasId = p.data.asaas_id;

    if (p.data.action === "gerar") {
      const r = await gerarPixDaCobranca(sb, deps, asaasId);
      if (r.ok === false) return json({ error: r.erro, codigo: r.codigo }, r.http);
      console.log("[asaas-pix-cobranca] gerado", mask(asaasId), r.pix.status);
      return json({ ok: true, pix: r.pix });
    }

    const { data: papel } = await sb.rpc("get_financial_role", { _user_id: ctx.userId });
    const role = ctx.isAdmin ? "manager" : String(papel ?? "none");
    if (!podeEnviarPix(role)) return json({ error: "Somente o financeiro (operador ou gestor) envia o Pix ao cliente.", codigo: "SEM_PERMISSAO" }, 403);

    const r = await enfileirarPixWhatsApp(sb, deps, { asaasId, telefone: p.data.telefone, userId: ctx.userId });
    if (r.ok === false) return json({ error: r.erro, codigo: r.codigo }, r.http);
    console.log("[asaas-pix-cobranca] na fila do WhatsApp", mask(asaasId), mask(r.telefone));
    return json({ ok: true, telefone: r.telefone, mensagem: r.mensagem, pix: r.pix });
  } catch (e) {
    if (e instanceof AsaasRateLimitError) return json({ error: e.message, codigo: "ASAAS_LIMITE" }, 429);
    console.error("[asaas-pix-cobranca] erro", mask(asaasId), String(e));
    return json({ error: "Não foi possível consultar o Asaas agora. Tente de novo em instantes.", codigo: "ASAAS_ERRO" }, 502);
  }
});

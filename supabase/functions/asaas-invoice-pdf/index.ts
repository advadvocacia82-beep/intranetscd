// Entrega o PDF oficial (DANFSe) das notas autorizadas para imprimir/baixar na intranet.
// Usa o arquivo guardado no Storage privado; se não houver, baixa do Asaas e guarda. Só leitura.
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { requireApprovedUser } from "../_shared/auth.ts";
import { obterPdf } from "../_shared/nfse-envio.ts";
import { nomeArquivoNota } from "../_shared/nfse-regras.ts";

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const Entrada = z.object({
  nota_id: z.string().uuid().optional(),
  nota_ids: z.array(z.string().uuid()).min(1).max(15).optional(),
}).refine((v) => !!v.nota_id || !!v.nota_ids, "Informe a nota.");

function paraBase64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    let ctx;
    try { ctx = await requireApprovedUser(req); } catch (r) { if (r instanceof Response) return r; throw r; }
    const { data: papel } = await sb.rpc("get_financial_role", { _user_id: ctx.userId });
    const role = ctx.isAdmin ? "manager" : String(papel ?? "none");
    if (!["operator", "manager"].includes(role)) return json({ error: "Sem permissão financeira para notas fiscais." }, 403);

    const p = Entrada.safeParse(await req.json().catch(() => null));
    if (!p.success) return json({ error: p.error.issues.map((i) => i.message).join("; ") }, 400);

    // Uma nota só: devolve os bytes do PDF.
    if (p.data.nota_id && !p.data.nota_ids) {
      const r = await obterPdf(sb, p.data.nota_id);
      if ("erro" in r) return json({ error: r.erro }, 422);
      const nome = nomeArquivoNota(r.nota.numero, r.nota.customer_name, r.nota.data_efetiva);
      return new Response(r.bytes as BodyInit, { headers: { ...corsHeaders, "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${nome}"` } });
    }
    // Várias notas: devolve cada PDF em base64 (o navegador junta ou compacta).
    const arquivos: { nota_id: string; nome: string; base64: string }[] = [];
    const erros: { nota_id: string; erro: string }[] = [];
    for (const id of p.data.nota_ids ?? []) {
      const r = await obterPdf(sb, id);
      if ("erro" in r) { erros.push({ nota_id: id, erro: r.erro }); continue; }
      arquivos.push({ nota_id: id, nome: nomeArquivoNota(r.nota.numero, r.nota.customer_name, r.nota.data_efetiva), base64: paraBase64(r.bytes) });
    }
    return json({ ok: true, arquivos, erros });
  } catch (e) {
    console.error("[asaas-invoice-pdf]", e);
    return json({ error: (e as Error).message }, 500);
  }
});

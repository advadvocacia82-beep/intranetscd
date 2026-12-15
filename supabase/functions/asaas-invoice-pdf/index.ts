// PDF oficial da NFS-e (DANFSe gerado pelo Asaas/prefeitura) para imprimir e baixar na intranet.
// O navegador não consegue buscar o PDF direto no Asaas (CORS); esta função entrega os bytes.
// Ordem: arquivo guardado no Storage → pdf_url da nota → GET /invoices/{id} no Asaas (e atualiza a nota).
// Nunca gera layout próprio de nota e nunca devolve nota que não esteja AUTORIZADA.
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { requireApprovedUser } from "../_shared/auth.ts";
import { BUCKET_NOTAS, guardarPdf } from "../_shared/nfse-envio-core.ts";
import { depsReais } from "../_shared/nfse-envio.ts";
import { nomeArquivoNota } from "../_shared/nfse-envio-regras.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const MAX_POR_CHAMADA = 25;
const Entrada = z.object({
  nota_id: z.string().uuid().optional(),
  nota_ids: z.array(z.string().uuid()).min(1).max(MAX_POR_CHAMADA).optional(),
}).refine((v) => !!v.nota_id || !!v.nota_ids?.length, "Informe a nota.");

function base64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function bytesDaNota(nota: any): Promise<Uint8Array | null> {
  if (nota.pdf_storage_path) {
    const { data } = await sb.storage.from(BUCKET_NOTAS).download(nota.pdf_storage_path);
    if (data) return new Uint8Array(await data.arrayBuffer());
  }
  // Ainda não guardado: baixa do Asaas, guarda no Storage e devolve.
  const r = await guardarPdf(sb, nota, depsReais);
  if (r.bytes) return r.bytes;
  if (r.caminho) {
    const { data } = await sb.storage.from(BUCKET_NOTAS).download(r.caminho);
    if (data) return new Uint8Array(await data.arrayBuffer());
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    let ctx;
    try { ctx = await requireApprovedUser(req); } catch (r) { if (r instanceof Response) return r; throw r; }
    const { data: papel } = await sb.rpc("get_financial_role", { _user_id: ctx.userId });
    const role = ctx.isAdmin ? "manager" : String(papel ?? "none");
    if (!["operator", "manager"].includes(role)) return json({ error: "Sem permissão financeira para notas fiscais." }, 403);

    const p = Entrada.safeParse(await req.json().catch(() => null));
    if (!p.success) return json({ error: p.error.issues.map((i) => i.message).join("; ") }, 400);
    const ids = [...new Set(p.data.nota_ids ?? [p.data.nota_id!])];

    const { data: notas, error } = await sb.from("fin_notas_fiscais")
      .select("id, status, numero, customer_name, data_efetiva, created_at, asaas_invoice_id, pdf_url, pdf_storage_path")
      .in("id", ids);
    if (error) return json({ error: error.message }, 500);

    const arquivos: { nota_id: string; nome: string; base64: string }[] = [];
    const falhas: { nota_id: string; motivo: string }[] = [];
    for (const id of ids) {
      const nota = (notas ?? []).find((n: any) => n.id === id);
      if (!nota) { falhas.push({ nota_id: id, motivo: "Nota não encontrada." }); continue; }
      if (nota.status !== "AUTHORIZED") { falhas.push({ nota_id: id, motivo: "Só nota autorizada tem PDF oficial." }); continue; }
      try {
        const bytes = await bytesDaNota(nota);
        if (!bytes) { falhas.push({ nota_id: id, motivo: "O PDF ainda não está disponível no Asaas." }); continue; }
        arquivos.push({ nota_id: id, nome: nomeArquivoNota(nota), base64: base64(bytes) });
      } catch (e) {
        falhas.push({ nota_id: id, motivo: (e as Error).message });
      }
    }
    if (!arquivos.length) return json({ error: falhas[0]?.motivo ?? "PDF indisponível.", falhas }, 422);
    return json({ ok: true, arquivos, falhas });
  } catch (e) {
    console.error("[asaas-invoice-pdf]", e);
    return json({ error: (e as Error).message }, 500);
  }
});

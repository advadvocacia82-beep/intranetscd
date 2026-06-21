// Audit: identifica lançamentos com origem='advbox' (ou import advbox) cujo
// advbox_transaction_id NÃO existe mais na API ADVBox. Estratégia DIFF:
// 1× lista paginada de transactions da ADVBox → Set<txid>
// SELECT fin_lancamentos WHERE origem ~ advbox → marca fantasma se !Set.has(txid)
//
// NÃO deleta nada. Retorna JSON com totais + lista. UI baixa CSV no cliente.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ADVBOX_BASE_URL = "https://app.advbox.com.br/api/v1";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method === "GET") {
    return json({
      ok: true,
      function: "audit-advbox-ghosts",
      deployed: true,
      note: "Use POST autenticado para rodar a auditoria ADVBox.",
      checked_at: new Date().toISOString(),
    });
  }

  try {
    try {
      await requireApprovedUser(req);
    } catch (r) {
      if (r instanceof Response) return r;
      throw r;
    }

    const advToken = Deno.env.get("ADVBOX_API_TOKEN");
    if (!advToken) return json({ error: "ADVBOX_API_TOKEN ausente" }, 500);

    const service = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );

    // ---- 1) Coleta TODOS os txids vivos na ADVBox (paginado)
    const liveTxids = new Set<string>();
    let offset = 0;
    const limit = 500;
    const t0 = Date.now();
    for (let i = 0; i < 80; i++) {
      const url = new URL(`${ADVBOX_BASE_URL}/transactions`);
      url.searchParams.set("limit", String(limit));
      url.searchParams.set("offset", String(offset));
      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${advToken}`, "Content-Type": "application/json" },
      });
      if (!res.ok) {
        const t = await res.text().catch(() => "");
        throw new Error(`ADVBox transactions ${res.status}: ${t.slice(0, 200)}`);
      }
      const data = await res.json();
      const items: any[] = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
      if (!items.length) break;
      for (const t of items) {
        if (t?.id != null) liveTxids.add(String(t.id));
      }
      if (items.length < limit) break;
      offset += limit;
    }
    const fetchMs = Date.now() - t0;

    // ---- 2) SELECT lançamentos com origem advbox/import advbox
    const { data: locals, error } = await service
      .from("fin_lancamentos")
      .select("id, advbox_transaction_id, cliente_nome, valor, tipo, status, data_vencimento, data_pagamento, descricao, categoria, origem, created_at")
      .or("origem.eq.advbox,origem.like.import_planilha%")
      .limit(10000);
    if (error) throw error;

    const total = (locals || []).length;
    const ghosts: any[] = [];
    let noTxid = 0;
    for (const l of locals || []) {
      const tx = l.advbox_transaction_id ? String(l.advbox_transaction_id) : null;
      if (!tx) {
        // sem txid → fantasma (não pode ser auditado pela API)
        noTxid++;
        ghosts.push({ ...l, motivo: "sem_advbox_transaction_id" });
        continue;
      }
      if (!liveTxids.has(tx)) {
        ghosts.push({ ...l, motivo: "txid_nao_existe_advbox" });
      }
    }

    return json({
      ok: true,
      audited_at: new Date().toISOString(),
      advbox_live_count: liveTxids.size,
      advbox_fetch_ms: fetchMs,
      local_total: total,
      local_sem_txid: noTxid,
      ghost_count: ghosts.length,
      ghosts,
    });
  } catch (e: any) {
    console.error("[audit-advbox-ghosts] fatal", e);
    return json({ error: e?.message || String(e) }, 500);
  }
});

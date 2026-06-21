// Audit ADVBox ghosts — v2 (RODADA 12)
// Filtro estrito: origem='advbox' AND advbox_transaction_id IS NOT NULL.
// Imports de planilha NÃO entram na auditoria (eles têm endpoint próprio na UI).
// Pagina /movements em loop while-next (limit=200) com break em página vazia.
// Para cada órfão, faz probe direto por txid para confirmar 404 antes de marcar.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ADVBOX_BASE_URL = "https://app.advbox.com.br/api/v1";
const PAGE_SIZE = 200;
const MAX_PAGES = 200; // hard cap defensivo (40k movimentos)

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function advFetch(url: string, token: string) {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  });
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    return { ok: false as const, status: res.status, body: t.slice(0, 300) };
  }
  return { ok: true as const, status: res.status, data: await res.json() };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method === "GET") {
    return json({
      ok: true,
      function: "audit-advbox-ghosts",
      version: "v2-2026-06-21",
      note: "POST autenticado para rodar auditoria. Filtro: origem='advbox' AND txid NOT NULL.",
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

    // ---- 1) Coleta TODOS os txids vivos na ADVBox (paginado while-next)
    const liveTxids = new Set<string>();
    let pagesFetched = 0;
    let totalFetched = 0;
    const t0 = Date.now();
    for (let page = 0; page < MAX_PAGES; page++) {
      const offset = page * PAGE_SIZE;
      const url = `${ADVBOX_BASE_URL}/transactions?limit=${PAGE_SIZE}&offset=${offset}`;
      const r = await advFetch(url, advToken);
      if (!r.ok) {
        throw new Error(`ADVBox transactions page ${page} ${r.status}: ${r.body}`);
      }
      const items: any[] = Array.isArray(r.data?.data)
        ? r.data.data
        : Array.isArray(r.data) ? r.data : [];
      pagesFetched++;
      if (items.length === 0) break;
      totalFetched += items.length;
      for (const t of items) if (t?.id != null) liveTxids.add(String(t.id));
      // RODADA 16: NÃO quebra em página parcial (cap silencioso da ADVBox). Só quebra em página vazia.
    }
    const fetchMs = Date.now() - t0;
    console.log(`[audit] ADVBox fetch: ${pagesFetched} páginas, ${totalFetched} movimentos, ${fetchMs}ms, ${liveTxids.size} txids únicos`);

    // ---- 2) SELECT lançamentos com origem='advbox' EXATAMENTE + txid NOT NULL
    // PAGINAÇÃO: PostgREST tem cap padrão (~1000). Loop com range() até esvaziar.
    const PG_PAGE = 1000;
    const locals: any[] = [];
    for (let offset = 0; ; offset += PG_PAGE) {
      const { data: batch, error } = await service
        .from("fin_lancamentos")
        .select("id, advbox_transaction_id, cliente_nome, valor, tipo, status, data_vencimento, data_pagamento, descricao, categoria, origem, created_at")
        .eq("origem", "advbox")
        .not("advbox_transaction_id", "is", null)
        .order("id", { ascending: true })
        .range(offset, offset + PG_PAGE - 1);
      if (error) throw error;
      if (!batch || batch.length === 0) break;
      locals.push(...batch);
      if (batch.length < PG_PAGE) break;
    }
    console.log(`[audit] Locais paginados: ${locals.length} linhas`);

    const total = locals.length;
    const orphanCandidates = (locals || []).filter(
      (l) => !liveTxids.has(String(l.advbox_transaction_id)),
    );
    console.log(`[audit] Locais origem='advbox' c/ txid: ${total}, órfãos candidatos: ${orphanCandidates.length}`);

    // ---- 3) Probe individual por txid (confirma 404 antes de declarar fantasma)
    const ghosts: any[] = [];
    const falsePositives: any[] = [];
    for (const l of orphanCandidates) {
      const txid = String(l.advbox_transaction_id);
      const probeUrl = `${ADVBOX_BASE_URL}/transactions/${txid}`;
      const r = await advFetch(probeUrl, advToken);
      if (r.ok && (r.data?.id != null || r.data?.data?.id != null)) {
        // existe — bug de paginação
        console.warn(`[audit] FALSE POSITIVE txid=${txid} cliente=${l.cliente_nome} — existe na API mas não veio na paginação`);
        falsePositives.push({ ...l, motivo: "false_positive_paginacao", status_probe: "exists" });
      } else if (!r.ok && (r.status === 404 || r.status === 410)) {
        ghosts.push({ ...l, motivo: "txid_nao_existe_advbox", status_probe: String(r.status) });
      } else if (!r.ok) {
        // erro transitório — não marca, loga
        console.warn(`[audit] probe txid=${txid} status=${r.status} body=${r.body}`);
        falsePositives.push({ ...l, motivo: "probe_erro_transitorio", status_probe: String(r.status) });
      } else {
        // 200 mas sem id reconhecível — trata como fantasma
        ghosts.push({ ...l, motivo: "resposta_inesperada", status_probe: "200_sem_id" });
      }
    }

    // ---- 4) Bloco extra: imports de planilha (paginado pelo mesmo motivo)
    const planilhaRows: any[] = [];
    for (let offset = 0; ; offset += PG_PAGE) {
      const { data: batch, error: pErr } = await service
        .from("fin_lancamentos")
        .select("id, cliente_nome, valor, tipo, data_vencimento, data_pagamento, descricao, categoria, origem, created_at")
        .like("origem", "import_planilha%")
        .order("id", { ascending: true })
        .range(offset, offset + PG_PAGE - 1);
      if (pErr) throw pErr;
      if (!batch || batch.length === 0) break;
      planilhaRows.push(...batch);
      if (batch.length < PG_PAGE) break;
    }
    console.log(`[audit] Planilha paginada: ${planilhaRows.length} linhas`);

    const planilhaByMonth: Record<string, { count: number; total: number; origens: Record<string, number> }> = {};
    for (const p of planilhaRows || []) {
      const d = p.data_pagamento || p.data_vencimento || p.created_at?.slice(0, 10) || "sem-data";
      const mes = String(d).slice(0, 7);
      if (!planilhaByMonth[mes]) planilhaByMonth[mes] = { count: 0, total: 0, origens: {} };
      planilhaByMonth[mes].count++;
      planilhaByMonth[mes].total += Number(p.valor || 0);
      planilhaByMonth[mes].origens[p.origem] = (planilhaByMonth[mes].origens[p.origem] || 0) + 1;
    }

    return json({
      ok: true,
      audited_at: new Date().toISOString(),
      version: "v3-paginated-local",
      advbox_live_count: liveTxids.size,
      advbox_pages_fetched: pagesFetched,
      advbox_total_fetched: totalFetched,
      advbox_fetch_ms: fetchMs,
      local_total: total,
      orphan_candidates: orphanCandidates.length,
      ghost_count: ghosts.length,
      false_positive_count: falsePositives.length,
      ghosts,
      false_positives: falsePositives,
      planilha_imports: {
        total_count: (planilhaRows || []).length,
        by_month: Object.entries(planilhaByMonth)
          .sort(([a], [b]) => b.localeCompare(a))
          .map(([mes, v]) => ({ mes, ...v })),
      },
    });
  } catch (e: any) {
    console.error("[audit-advbox-ghosts] fatal", e);
    return json({ error: e?.message || String(e) }, 500);
  }
});

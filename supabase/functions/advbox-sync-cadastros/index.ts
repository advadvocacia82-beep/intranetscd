// Sincroniza cadastros do ADVBOX -> tabelas locais de cache.
// kind: 'accounts' | 'cost_centers' | 'categories' | 'people' | 'all'
// /settings retorna banks/categories/cost_centers. /customers é paginado.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const ADVBOX_BASE_URL = "https://app.advbox.com.br/api/v1";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function sleep(ms: number) { return new Promise((r) => setTimeout(r, ms)); }

async function advboxGet(
  endpoint: string,
  token: string,
  params?: Record<string, string>,
  retries = 5,
) {
  const url = new URL(`${ADVBOX_BASE_URL}/${endpoint}`);
  if (params) for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  let attempt = 0;
  while (true) {
    const res = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 LovableIntranet",
      },
    });
    const text = await res.text();

    // 429 → backoff exponencial respeitando Retry-After
    if (res.status === 429 && attempt < retries) {
      const ra = Number(res.headers.get("retry-after")) || 0;
      const wait = ra > 0 ? ra * 1000 : Math.min(60_000, 2_000 * Math.pow(2, attempt));
      console.warn(`[advbox] 429 em ${endpoint} (tentativa ${attempt + 1}/${retries}) — aguardando ${wait}ms`);
      await sleep(wait);
      attempt += 1;
      continue;
    }

    if (!res.ok) throw new Error(`ADVBOX ${endpoint} ${res.status}: ${text.slice(0, 200)}`);
    try { return JSON.parse(text); } catch { return {}; }
  }
}


function isAsaas(name: string, institution?: string | null) {
  const s = `${name ?? ""} ${institution ?? ""}`.toLowerCase();
  return s.includes("asaas");
}
function inferAccountType(name: string, institution?: string | null) {
  const n = `${name ?? ""} ${institution ?? ""}`.toLowerCase();
  if (n.includes("cartão") || n.includes("cartao") || n.includes("credit")) return "cartao";
  if (isAsaas(name, institution)) return "asaas";
  return "conta";
}
function mapCatTipo(t: any): "receita" | "despesa" | "ambos" {
  const s = String(t || "").toUpperCase();
  if (s.startsWith("CR") || s.includes("RECEITA")) return "receita";
  if (s.startsWith("D") || s.includes("DESPESA")) return "despesa";
  return "ambos";
}

function extractItems(payload: any): any[] {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.customers)) return payload.customers;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.results)) return payload.results;
  return [];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    try { await requireApprovedUser(req); } catch (r) { if (r instanceof Response) return r; throw r; }

    const advToken = Deno.env.get("ADVBOX_API_TOKEN");
    if (!advToken) return json({ error: "ADVBOX_API_TOKEN ausente" }, 500);

    const service = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );

    const body = await req.json().catch(() => ({}));
    const kind = String(body?.kind || "all");
    const now = new Date().toISOString();
    const results: Record<string, number> = {};
    // "settings" = accounts + categories + cost_centers (sem /customers)
    const wants = (k: string) => {
      if (kind === "all") return true;
      if (kind === "settings") return k === "accounts" || k === "categories" || k === "cost_centers";
      return kind === k;
    };

    // 1) /settings → banks + categories + cost_centers
    if (wants("accounts") || wants("categories") || wants("cost_centers")) {
      const settings = await advboxGet("settings", advToken);
      const fin = settings?.financial ?? {};

      if (wants("accounts")) {
        const banks: any[] = Array.isArray(fin.banks) ? fin.banks : [];
        const rows = banks.map((b: any) => ({
          advbox_id: String(b.id),
          nome: String(b.name || b.bank_name || `Conta ${b.id}`),
          tipo: inferAccountType(b.name, b.institution),
          is_asaas: isAsaas(b.name, b.institution),
          dados_json: b,
          last_sync_at: now,
        }));
        if (rows.length) {
          const { error } = await service.from("advbox_accounts_cache").upsert(rows, { onConflict: "advbox_id" });
          if (error) throw new Error(`accounts: ${error.message}`);
        }
        results.accounts = rows.length;
        console.log(`[cadastros] accounts: ${rows.length}`);
      }

      if (wants("categories")) {
        const cats: any[] = Array.isArray(fin.categories) ? fin.categories : [];
        const rows = cats.map((c: any) => ({
          advbox_id: String(c.id),
          nome: String(c.category || c.name || `Cat ${c.id}`),
          tipo: mapCatTipo(c.type),
          dados_json: c,
          last_sync_at: now,
        }));
        if (rows.length) {
          const { error } = await service.from("advbox_categories_cache").upsert(rows, { onConflict: "advbox_id" });
          if (error) throw new Error(`categories: ${error.message}`);
        }
        results.categories = rows.length;
        console.log(`[cadastros] categories: ${rows.length}`);
      }

      if (wants("cost_centers")) {
        const ccs: any[] = Array.isArray(fin.cost_centers) ? fin.cost_centers : [];
        const rows = ccs.map((c: any) => ({
          advbox_id: String(c.id),
          nome: String(c.cost_center || c.name || `Centro ${c.id}`),
          dados_json: c,
          last_sync_at: now,
        }));
        if (rows.length) {
          const { error } = await service.from("advbox_cost_centers_cache").upsert(rows, { onConflict: "advbox_id" });
          if (error) throw new Error(`cost_centers: ${error.message}`);
        }
        results.cost_centers = rows.length;
        console.log(`[cadastros] cost_centers: ${rows.length}`);
      }
    }

    // 2) /customers (paginado COMPLETO — não parar em 200)
    if (wants("people")) {
      // ADVBOX usa limit/offset (não page). Vamos paginar manualmente para suportar chunks.
      const startOffset = Math.max(0, Number(body?.start_offset) || 0);
      const maxPages = Math.max(1, Math.min(30, Number(body?.max_pages) || 12));
      const PER_PAGE = 200;
      const PAGE_DELAY_MS = 250;

      let offset = startOffset;
      let total = 0;
      let pagesFetched = 0;
      let done = false;
      let upsertCount = 0;
      let apiTotal: number | null = null;

      for (let i = 0; i < maxPages; i++) {
        const res = await advboxGet("customers", advToken, {
          limit: String(PER_PAGE),
          offset: String(offset),
        });
        const data = extractItems(res);
        if (apiTotal === null) {
          apiTotal = Number(res?.totalCount ?? res?.total ?? 0) || null;
        }
        pagesFetched += 1;
        console.log(`[cadastros] customers offset=${offset}: ${data.length} items (apiTotal=${apiTotal})`);

        if (!data.length) { done = true; break; }

        const rows = data.map((p: any) => ({
          advbox_id: String(p.id),
          nome: String(p.name || p.full_name || `Cliente ${p.id}`),
          // O CPF/CNPJ do ADVBox vem em `identification` (mesmo campo usado na sync de clientes).
          cpf_cnpj: p.identification || p.cpf_cnpj || p.cpfCnpj || p.cpf || p.cnpj || null,
          email: p.email || null,
          telefone: p.phone || p.cellphone || p.mobile || p.whatsapp || null,
          dados_json: p,
          last_sync_at: now,
        }));
        const { error, count } = await service
          .from("advbox_people_cache")
          .upsert(rows, { onConflict: "advbox_id", count: "exact" });
        if (error) throw new Error(`people offset ${offset}: ${error.message}`);
        total += rows.length;
        upsertCount += count ?? 0;

        // O ADVBox pode devolver menos itens que o pedido por página: anda pelo que veio e
        // só para no fim real (total da API ou página vazia).
        offset += data.length;
        if (!apiTotal && data.length < PER_PAGE) { done = true; break; }
        if (apiTotal && offset >= apiTotal) { done = true; break; }

        await sleep(PAGE_DELAY_MS);
      }

      results.people = total;
      results.people_pages = pagesFetched;
      results.people_start_offset = startOffset;
      results.people_next_offset = done ? null : offset;
      results.people_done = done;
      results.people_api_total = apiTotal;
      results.people_upsert_count = upsertCount;
      console.log(`[cadastros] people chunk: ${total} em ${pagesFetched} páginas, done=${done}, next_offset=${results.people_next_offset}, api_total=${apiTotal}`);
    }




    return json({ ok: true, synced_at: now, results });
  } catch (e: any) {
    console.error("[advbox-sync-cadastros] fatal", e);
    return json({ error: e?.message || String(e) }, 500);
  }
});

// Sincroniza cadastros do ADVBOX -> tabelas locais de cache.
// kind: 'accounts' | 'cost_centers' | 'categories' | 'people' | 'all'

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

async function advboxGet(endpoint: string, token: string, params?: Record<string, string>) {
  const url = new URL(`${ADVBOX_BASE_URL}/${endpoint}`);
  if (params) for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  });
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`ADVBOX ${endpoint} ${res.status}: ${t.slice(0, 200)}`);
  }
  return res.json();
}

function arr(res: any): any[] {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  return [];
}

function isAsaasName(name: string) {
  return /asaas/i.test(name || "");
}
function inferAccountType(b: any): string | null {
  const t = String(b?.type || b?.kind || "").toLowerCase();
  const n = String(b?.name || b?.bank_name || "").toLowerCase();
  if (t.includes("credit") || n.includes("cartão") || n.includes("cartao")) return "cartao";
  if (isAsaasName(n)) return "asaas";
  return "conta";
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

    const wants = (k: string) => kind === "all" || kind === k;

    if (wants("accounts")) {
      const data = arr(await advboxGet("banks", advToken));
      const rows = data.map((b: any) => ({
        advbox_id: String(b.id),
        nome: String(b.name || b.bank_name || `Conta ${b.id}`),
        tipo: inferAccountType(b),
        is_asaas: isAsaasName(b.name || b.bank_name || ""),
        dados_json: b,
        last_sync_at: now,
      }));
      if (rows.length) {
        const { error } = await service.from("advbox_accounts_cache").upsert(rows, { onConflict: "advbox_id" });
        if (error) throw new Error(`accounts: ${error.message}`);
      }
      results.accounts = rows.length;
    }

    if (wants("cost_centers")) {
      const data = arr(await advboxGet("cost-centers", advToken));
      const rows = data.map((c: any) => ({
        advbox_id: String(c.id),
        nome: String(c.name || `Centro ${c.id}`),
        dados_json: c,
        last_sync_at: now,
      }));
      if (rows.length) {
        const { error } = await service.from("advbox_cost_centers_cache").upsert(rows, { onConflict: "advbox_id" });
        if (error) throw new Error(`cost_centers: ${error.message}`);
      }
      results.cost_centers = rows.length;
    }

    if (wants("categories")) {
      const [rev, exp] = await Promise.all([
        advboxGet("categories", advToken, { type: "revenue" }).catch(() => ({ data: [] })),
        advboxGet("categories", advToken, { type: "expense" }).catch(() => ({ data: [] })),
      ]);
      const merged = new Map<string, any>();
      for (const r of arr(rev)) merged.set(String(r.id), { ...r, _tipo: "receita" });
      for (const r of arr(exp)) {
        const k = String(r.id);
        if (merged.has(k)) merged.set(k, { ...merged.get(k), _tipo: "ambos" });
        else merged.set(k, { ...r, _tipo: "despesa" });
      }
      const rows = Array.from(merged.values()).map((c: any) => ({
        advbox_id: String(c.id),
        nome: String(c.name || `Cat ${c.id}`),
        tipo: c._tipo,
        dados_json: c,
        last_sync_at: now,
      }));
      if (rows.length) {
        const { error } = await service.from("advbox_categories_cache").upsert(rows, { onConflict: "advbox_id" });
        if (error) throw new Error(`categories: ${error.message}`);
      }
      results.categories = rows.length;
    }

    if (wants("people")) {
      // Paginar
      let offset = 0;
      const limit = 500;
      let total = 0;
      for (let i = 0; i < 20; i++) {
        const res = await advboxGet("customers", advToken, { limit: String(limit), offset: String(offset) });
        const data = arr(res);
        if (!data.length) break;
        const rows = data.map((p: any) => ({
          advbox_id: String(p.id),
          nome: String(p.name || `Cliente ${p.id}`),
          cpf_cnpj: p.cpf_cnpj || p.cpfCnpj || p.cpf || p.cnpj || null,
          email: p.email || null,
          telefone: p.phone || p.cellphone || p.mobile || null,
          dados_json: p,
          last_sync_at: now,
        }));
        const { error } = await service.from("advbox_people_cache").upsert(rows, { onConflict: "advbox_id" });
        if (error) throw new Error(`people: ${error.message}`);
        total += rows.length;
        if (data.length < limit) break;
        offset += limit;
      }
      results.people = total;
    }

    return json({ ok: true, synced_at: now, results });
  } catch (e: any) {
    console.error("[advbox-sync-cadastros] fatal", e);
    return json({ error: e?.message || String(e) }, 500);
  }
});

// Sincroniza cadastros do ADVBOX -> tabelas locais de cache.
// kind: 'accounts' | 'cost_centers' | 'categories' | 'people' | 'all'
// IMPORTANTE: o ADVBOX expõe contas/categorias/centros de custo em /settings
// (sub-objeto `financial`). Clientes vêm de /customers (paginado).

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
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "User-Agent": "Mozilla/5.0 LovableIntranet",
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`ADVBOX ${endpoint} ${res.status}: ${text.slice(0, 200)}`);
  try { return JSON.parse(text); } catch { return {}; }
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

    // 1) /settings → banks + categories + cost_centers (uma única chamada)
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
      }
    }

    // 2) /customers (paginado)
    if (wants("people")) {
      let page = 1;
      let total = 0;
      for (let i = 0; i < 60; i++) {
        const res = await advboxGet("customers", advToken, { page: String(page), limit: "200" });
        const data: any[] = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        if (!data.length) break;
        const rows = data.map((p: any) => ({
          advbox_id: String(p.id),
          nome: String(p.name || p.full_name || `Cliente ${p.id}`),
          cpf_cnpj: p.cpf_cnpj || p.cpfCnpj || p.cpf || p.cnpj || null,
          email: p.email || null,
          telefone: p.phone || p.cellphone || p.mobile || p.whatsapp || null,
          dados_json: p,
          last_sync_at: now,
        }));
        const { error } = await service.from("advbox_people_cache").upsert(rows, { onConflict: "advbox_id" });
        if (error) throw new Error(`people: ${error.message}`);
        total += rows.length;
        if (data.length < 200) break;
        page += 1;
      }
      results.people = total;
    }

    return json({ ok: true, synced_at: now, results });
  } catch (e: any) {
    console.error("[advbox-sync-cadastros] fatal", e);
    return json({ error: e?.message || String(e) }, 500);
  }
});

// Reparo idempotente dos nomes de clientes das transações vindas do ASAAS.
//
// Fluxo por registro:
//   asaas_charge_id (pay_...) → GET /payments/{id} → customer (cus_...)
//     → cache asaas_customers → GET /customers/{id}
//     → grava name em asaas_customers + asaas_charges.customer_name
//     → grava fin_lancamentos.cliente_nome (sem tocar em valores/status)
//
// Nunca grava o nome do escritório/conta como cliente.
// POST { limit?: number }  → relatório { analisadas, corrigidas, pendentes, erros }

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { asaasFetch, AsaasRateLimitError } from "../_shared/asaas-client.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const OFFICE_PATTERNS = [/escrit[oó]rio\s+sueli/i, /^matriz\b.*sueli/i, /^sueli\s+pereira\s+dias$/i];

function isOfficeName(v?: string | null): boolean {
  if (!v) return false;
  const s = String(v).trim();
  return OFFICE_PATTERNS.some((re) => re.test(s));
}

function isBadName(v?: string | null): boolean {
  if (!v) return true;
  const s = String(v).trim();
  if (!s) return true;
  if (["—", "-", "–", "null", "NULL", "Cliente não identificado", "Cliente em identificação"].includes(s)) return true;
  if (/^cus_[0-9a-z]+$/i.test(s) || /^customer_[0-9a-z]+$/i.test(s) || /^pay_[0-9a-z]+$/i.test(s)) return true;
  return isOfficeName(s);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const body: any = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const limit = Math.min(Math.max(Number(body.limit ?? 200), 1), 1000);

  let analisadas = 0;
  let corrigidas = 0;
  let pendentes = 0;
  const erros: string[] = [];
  let rateLimited = false;

  const nameCache = new Map<string, string>();

  async function customerName(cid: string): Promise<string> {
    if (nameCache.has(cid)) return nameCache.get(cid)!;
    const { data: cached } = await service
      .from("asaas_customers")
      .select("name")
      .eq("asaas_id", cid)
      .maybeSingle();
    if (cached?.name && !isBadName(cached.name)) {
      nameCache.set(cid, cached.name);
      return cached.name;
    }
    const c = await asaasFetch(`/customers/${encodeURIComponent(cid)}`);
    const nome = c.ok ? String(c.data?.name ?? "").trim() : "";
    if (nome && !isBadName(nome)) {
      await service.from("asaas_customers").upsert(
        {
          asaas_id: cid,
          name: nome,
          cpf_cnpj: c.data?.cpfCnpj ?? null,
          email: c.data?.email ?? null,
          phone: c.data?.phone ?? null,
          mobile_phone: c.data?.mobilePhone ?? null,
          raw_payload: c.data,
          last_synced_at: new Date().toISOString(),
          last_resolution_error: null,
        },
        { onConflict: "asaas_id" },
      );
      nameCache.set(cid, nome);
      return nome;
    }
    await service.from("asaas_customers").upsert(
      {
        asaas_id: cid,
        last_resolution_error: c.ok ? "asaas_returned_placeholder" : `status ${c.status}`,
        last_synced_at: new Date().toISOString(),
      },
      { onConflict: "asaas_id" },
    );
    nameCache.set(cid, "");
    return "";
  }

  try {
    // ---------- 1. Cobranças Asaas sem nome real ----------
    const { data: charges, error: chErr } = await service
      .from("asaas_charges")
      .select("asaas_id, asaas_customer_id, customer_name")
      .limit(5000);
    if (chErr) throw chErr;

    const chargesRuins = (charges ?? []).filter((c: any) => isBadName(c.customer_name)).slice(0, limit);
    for (const c of chargesRuins) {
      analisadas += 1;
      try {
        let cid: string | null = c.asaas_customer_id ?? null;
        if (!cid) {
          const p = await asaasFetch(`/payments/${encodeURIComponent(c.asaas_id)}`);
          cid = p.ok ? (p.data?.customer ?? null) : null;
          if (cid) await service.from("asaas_charges").update({ asaas_customer_id: cid }).eq("asaas_id", c.asaas_id);
        }
        if (!cid) { pendentes += 1; continue; }
        const nome = await customerName(cid);
        if (!nome) { pendentes += 1; continue; }
        await service.from("asaas_charges").update({ customer_name: nome }).eq("asaas_id", c.asaas_id);
        corrigidas += 1;
      } catch (e) {
        if (e instanceof AsaasRateLimitError) { rateLimited = true; break; }
        erros.push(`${c.asaas_id}: ${String(e).slice(0, 160)}`);
      }
    }

    // ---------- 2. Lançamentos locais vinculados a cobranças Asaas ----------
    const { data: lancs, error: lErr } = await service
      .from("fin_lancamentos")
      .select("id, asaas_charge_id, cliente_nome, cliente_nome_manual")
      .not("asaas_charge_id", "is", null)
      .is("deleted_at", null)
      .limit(5000);
    if (lErr) throw lErr;

    const alvos = (lancs ?? []).filter(
      (l: any) => !l.cliente_nome_manual && isBadName(l.cliente_nome),
    );
    if (alvos.length > 0) {
      const ids = Array.from(new Set(alvos.map((l: any) => l.asaas_charge_id)));
      const nomesPorCharge = new Map<string, string>();
      for (let i = 0; i < ids.length; i += 200) {
        const { data } = await service
          .from("asaas_charges")
          .select("asaas_id, customer_name")
          .in("asaas_id", ids.slice(i, i + 200));
        for (const r of data ?? []) {
          if (!isBadName(r.customer_name)) nomesPorCharge.set(r.asaas_id, r.customer_name);
        }
      }
      for (const l of alvos) {
        analisadas += 1;
        const nome = nomesPorCharge.get(l.asaas_charge_id);
        if (!nome) { pendentes += 1; continue; }
        const { error } = await service
          .from("fin_lancamentos")
          .update({ cliente_nome: nome })
          .eq("id", l.id);
        if (error) erros.push(`${l.id}: ${error.message}`);
        else corrigidas += 1;
      }
    }
  } catch (e) {
    console.error("[fin-reparar-nomes-clientes]", e);
    return json({ error: "Falha no reparo", detail: String(e) }, 500);
  }

  return json({
    ok: !rateLimited,
    rate_limited: rateLimited,
    analisadas,
    corrigidas,
    pendentes,
    duplicidades_criadas: 0,
    erros: erros.slice(0, 10),
  });
});

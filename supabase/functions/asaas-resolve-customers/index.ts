// Backfill: resolve nomes reais de clientes Asaas (para todas as cobranças
// onde customer_name está vazio ou ainda guardado como "cus_..."). Usa cache
// local (asaas_customers) para evitar reconsultar e usa o cliente compartilhado
// com fila + backoff para evitar 429.
//
// POST { limit?: number, customer_ids?: string[] }
//   - limit: máximo de clientes únicos a resolver (default 30).
//   - customer_ids: força a resolução desses IDs específicos.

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const body: any = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const limit = Math.min(Number(body.limit) || 30, 100);
  const forcedIds: string[] = Array.isArray(body.customer_ids)
    ? body.customer_ids.filter((x: any) => typeof x === "string" && x.startsWith("cus_"))
    : [];

  // Conjunto de customer_ids a resolver
  let toResolve: string[] = [];

  try {
    if (forcedIds.length > 0) {
      toResolve = Array.from(new Set(forcedIds)).slice(0, limit);
    } else {
      // Função local que decide se um nome é "real"
      const isPlaceholder = (n: string | null | undefined): boolean => {
        if (!n) return true;
        const v = n.trim();
        if (!v) return true;
        if (["—", "-", "–", "null", "NULL", "Cliente não identificado"].includes(v)) return true;
        if (/^cus_[0-9a-z]+$/i.test(v)) return true;
        if (/^customer_[0-9a-z]+$/i.test(v)) return true;
        return false;
      };

      // Pega customer_ids únicos das cobranças sem nome real
      const { data, error } = await service
        .from("asaas_charges")
        .select("asaas_customer_id, customer_name")
        .not("asaas_customer_id", "is", null);
      if (error) throw error;
      const unresolved = new Set<string>();
      for (const row of data ?? []) {
        const cid = row.asaas_customer_id as string;
        if (!cid) continue;
        if (isPlaceholder(row.customer_name)) unresolved.add(cid);
      }

      // Remove os que já temos em cache válido
      const ids = Array.from(unresolved);
      if (ids.length === 0) {
        return json({ ok: true, resolved: 0, message: "Tudo resolvido." });
      }
      const { data: cached } = await service
        .from("asaas_customers")
        .select("asaas_id, name")
        .in("asaas_id", ids);
      const cachedMap = new Map<string, string | null>(
        (cached ?? []).map((c: any) => [c.asaas_id, c.name]),
      );
      toResolve = ids
        .filter((id) => isPlaceholder(cachedMap.get(id) ?? null))
        .slice(0, limit);

      // Para os que já estavam em cache válido → propaga para asaas_charges
      const okFromCache = ids.filter((id) => !isPlaceholder(cachedMap.get(id) ?? null));
      for (const id of okFromCache) {
        const name = cachedMap.get(id)!;
        await service
          .from("asaas_charges")
          .update({ customer_name: name })
          .eq("asaas_customer_id", id)
          .or("customer_name.is.null,customer_name.eq.,customer_name.eq.—,customer_name.eq.-,customer_name.eq.–,customer_name.like.cus_%,customer_name.like.customer_%");
      }
    }
  } catch (e) {
    console.error("[asaas-resolve-customers] select failed", e);
    return json({ error: "Falha ao selecionar clientes", detail: String(e) }, 500);
  }

  console.log("[asaas-resolve-customers] resolving", toResolve.length);

  let resolved = 0;
  let failed = 0;
  let rateLimited = false;
  const errors: string[] = [];

  for (const cid of toResolve) {
    try {
      const c = await asaasFetch(`/customers/${encodeURIComponent(cid)}`);
      if (!c.ok || !c.data?.name) {
        failed += 1;
        await service.from("asaas_customers").upsert(
          {
            asaas_id: cid,
            last_resolution_error: `status ${c.status}`,
            last_synced_at: new Date().toISOString(),
          },
          { onConflict: "asaas_id" },
        );
        continue;
      }
      const name = String(c.data.name).trim();
      await service.from("asaas_customers").upsert(
        {
          asaas_id: cid,
          name,
          cpf_cnpj: c.data.cpfCnpj ?? null,
          email: c.data.email ?? null,
          phone: c.data.phone ?? null,
          mobile_phone: c.data.mobilePhone ?? null,
          raw_payload: c.data,
          last_synced_at: new Date().toISOString(),
          last_resolution_error: null,
        },
        { onConflict: "asaas_id" },
      );

      // Atualiza todas as cobranças deste cliente que estavam sem nome
      await service
        .from("asaas_charges")
        .update({ customer_name: name })
        .eq("asaas_customer_id", cid)
        .or("customer_name.is.null,customer_name.eq.,customer_name.eq.—,customer_name.eq.-,customer_name.like.cus_%");

      // Propaga o nome para fin_lancamentos vinculados a essas cobranças
      const { data: linkedCharges } = await service
        .from("asaas_charges")
        .select("asaas_id")
        .eq("asaas_customer_id", cid);
      const chargeIds = (linkedCharges ?? []).map((r: any) => r.asaas_id).filter(Boolean);
      if (chargeIds.length > 0) {
        await service
          .from("fin_lancamentos")
          .update({ cliente_nome: name })
          .in("asaas_charge_id", chargeIds)
          .or("cliente_nome.is.null,cliente_nome.eq.,cliente_nome.eq.—,cliente_nome.eq.-,cliente_nome.like.cus_%");
      }

      resolved += 1;
    } catch (e) {
      if (e instanceof AsaasRateLimitError) {
        rateLimited = true;
        errors.push("rate-limit");
        break;
      }
      failed += 1;
      errors.push(`${cid}: ${String(e).slice(0, 200)}`);
    }
  }

  return json({
    ok: !rateLimited,
    resolved,
    failed,
    rate_limited: rateLimited,
    pending: Math.max(toResolve.length - resolved - failed, 0),
    errors: errors.slice(0, 10),
  });
});

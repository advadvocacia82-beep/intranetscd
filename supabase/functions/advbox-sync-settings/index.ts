import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { corsHeaders, requireApprovedUser } from "../_shared/auth.ts";

const SETTINGS_URL = "https://app.advbox.com.br/api/v1/settings";

function norm(s: string | null | undefined): string {
  return (s ?? "")
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

interface AdvboxSettings {
  users: Array<{ id: number; name: string; email?: string }>;
  financial: {
    banks: Array<{ id: number; name: string; institution?: string | null }>;
    categories: Array<{ id: number; category: string; type: "CRÉDITO" | "DÉBITO" | string }>;
    cost_centers: Array<{ id: number; cost_center: string }>;
  };
}

async function syncTable(
  supabase: any,
  table: string,
  items: Array<{ advbox_id: number; nome: string; extra?: Record<string, any> }>,
): Promise<{ updated: number; created: number; total: number }> {
  // 1) carrega tudo do mapa
  const { data: existing } = await supabase.from(table).select("id, nome, advbox_id");
  const byNorm = new Map<string, { id: string; advbox_id: number | null }>();
  for (const r of existing ?? []) {
    byNorm.set(norm(r.nome), { id: r.id, advbox_id: r.advbox_id });
  }

  let updated = 0;
  let created = 0;

  for (const item of items) {
    const key = norm(item.nome);
    const found = byNorm.get(key);
    if (found) {
      // só atualiza se mudou
      if (found.advbox_id !== item.advbox_id) {
        const payload: Record<string, any> = { advbox_id: item.advbox_id, ...(item.extra ?? {}) };
        const { error } = await supabase.from(table).update(payload).eq("id", found.id);
        if (!error) updated++;
        else console.error(`[sync-settings] update ${table} ${item.nome}:`, error.message);
      } else if (item.extra) {
        // atualiza extras (ex: advbox_type) sem contar
        await supabase.from(table).update(item.extra).eq("id", found.id);
      }
    } else {
      const payload: Record<string, any> = { nome: item.nome, advbox_id: item.advbox_id, ...(item.extra ?? {}) };
      const { error } = await supabase.from(table).insert(payload);
      if (!error) created++;
      else console.error(`[sync-settings] insert ${table} ${item.nome}:`, error.message);
    }
  }

  return { updated, created, total: items.length };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Aceita: (a) agendamento (segredo do cron), (b) x-service-role-key ou (c) admin aprovado (UI).
  // Antes o agendamento diário não mandava credencial nenhuma e falhava sempre com 401.
  const porCron = !!Deno.env.get("LOVABLE_CRON_SECRET") && authenticateCronRequest(req) === null;
  if (!porCron) try {
    const ctx = await requireApprovedUser(req);
    if (!ctx.isServiceRole && !ctx.isAdmin) {
      return new Response(
        JSON.stringify({ error: "Forbidden: admin only" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const token = Deno.env.get("ADVBOX_API_TOKEN");
    if (!token) throw new Error("ADVBOX_API_TOKEN não configurado");

    console.log("[sync-settings] GET /settings");
    const resp = await fetch(SETTINGS_URL, {
      headers: {
        Authorization: `Bearer ${token}`,
        "User-Agent": "Mozilla/5.0 LovableIntranet",
        Accept: "application/json",
      },
    });
    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`ADVBox /settings ${resp.status}: ${text.substring(0, 300)}`);
    }
    const data = (await resp.json()) as AdvboxSettings;

    const fin = data.financial ?? ({} as any);
    const categories = (fin.categories ?? []).map((c) => ({
      advbox_id: Number(c.id),
      nome: c.category,
      extra: { advbox_type: c.type ?? null },
    }));
    const costCenters = (fin.cost_centers ?? []).map((c) => ({
      advbox_id: Number(c.id),
      nome: c.cost_center,
    }));
    const banks = (fin.banks ?? []).map((b) => ({
      advbox_id: Number(b.id),
      nome: b.name,
    }));
    const users = (data.users ?? []).map((u) => ({
      advbox_id: Number(u.id),
      nome: u.name,
    }));

    console.log(
      `[sync-settings] received: cats=${categories.length} ccs=${costCenters.length} banks=${banks.length} users=${users.length}`,
    );

    const [catsR, ccR, bankR, userR] = await Promise.all([
      syncTable(supabase, "advbox_categories_map", categories),
      syncTable(supabase, "advbox_cost_centers_map", costCenters),
      syncTable(supabase, "advbox_bank_accounts_map", banks),
      syncTable(supabase, "advbox_users_map", users),
    ]);

    // Atualiza fin_contas.advbox_account_id pelo nome
    for (const b of banks) {
      const { data: contas } = await supabase
        .from("fin_contas")
        .select("id, nome, advbox_account_id");
      for (const c of contas ?? []) {
        if (norm(c.nome) === norm(b.nome) && c.advbox_account_id !== b.advbox_id) {
          await supabase
            .from("fin_contas")
            .update({ advbox_account_id: b.advbox_id })
            .eq("id", c.id);
        }
      }
    }

    const details = { categories: catsR, cost_centers: ccR, banks: bankR, users: userR };
    console.log("[sync-settings] done:", details);

    await supabase.from("advbox_settings_sync_log").insert({
      categories_count: catsR.total,
      cost_centers_count: ccR.total,
      bank_accounts_count: bankR.total,
      users_count: userR.total,
      success: true,
      details,
    });

    return new Response(
      JSON.stringify({ success: true, ...details }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e: any) {
    console.error("advbox-sync-settings error:", e);
    await supabase.from("advbox_settings_sync_log").insert({
      success: false,
      error: e.message,
    }).then(() => {}).catch(() => {});
    return new Response(JSON.stringify({ success: false, error: e.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

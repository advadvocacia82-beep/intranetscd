// Diagnóstico do Painel ADVBOX — retorna contagens REAIS (via service-role),
// status de RLS para o usuário logado, última sincronização e últimos erros.
// Usado pela aba Sincronização → "Diagnóstico do Painel ADVBOX".

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, requireApprovedUser } from "../_shared/auth.ts";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function safeCount(svc: any, table: string, filter?: (q: any) => any): Promise<number | null> {
  try {
    let q = svc.from(table).select("*", { count: "exact", head: true });
    if (filter) q = filter(q);
    const { count, error } = await q;
    if (error) return null;
    return count ?? 0;
  } catch {
    return null;
  }
}

async function safeMax(svc: any, table: string, col: string): Promise<string | null> {
  try {
    const { data } = await svc.from(table).select(col).order(col, { ascending: false, nullsFirst: false }).limit(1);
    const row = (data as any[])?.[0];
    return row?.[col] ?? null;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    let ctx;
    try { ctx = await requireApprovedUser(req); }
    catch (r) { if (r instanceof Response) return r; throw r; }

    const svc = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );

    // Como autenticado (com RLS) — para detectar bloqueios
    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } },
    );

    // Mês corrente em Fortaleza (o cálculo em UTC virava o mês seguinte após 21h do último dia).
    const hojeFtz = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" });
    const [anoF, mesF] = hojeFtz.split("-").map(Number);
    const mesIni = `${hojeFtz.slice(0, 7)}-01`;
    const mesFim = `${hojeFtz.slice(0, 7)}-${String(new Date(Date.UTC(anoF, mesF, 0)).getUTCDate()).padStart(2, "0")}`;

    // === Contagens reais (service-role) ===
    const [
      finTotal, finReceitas, finDespesas, finMesAtual,
      finLocal, finAdvbox, finAsaas, finImport,
      crmClientes, advboxPeople, asaasCustomers,
      asaasCharges, contasFin, finContas, finCategorias,
      advAccounts, advCategories, advCostCenters,
      ultimaTx, ultimaPeople, ultimaCharge,
    ] = await Promise.all([
      safeCount(svc, "fin_lancamentos"),
      safeCount(svc, "fin_lancamentos", (q) => q.eq("tipo", "receita")),
      safeCount(svc, "fin_lancamentos", (q) => q.eq("tipo", "despesa")),
      safeCount(svc, "fin_lancamentos", (q) => q.gte("data_vencimento", mesIni).lte("data_vencimento", mesFim)),
      safeCount(svc, "fin_lancamentos", (q) => q.in("origem", ["local", "manual"])),
      safeCount(svc, "fin_lancamentos", (q) => q.eq("origem", "advbox")),
      safeCount(svc, "fin_lancamentos", (q) => q.eq("origem", "asaas")),
      safeCount(svc, "fin_lancamentos", (q) => q.like("origem", "import_%")),
      safeCount(svc, "crm_clientes"),
      safeCount(svc, "advbox_people_cache"),
      safeCount(svc, "asaas_customers"),
      safeCount(svc, "asaas_charges"),
      safeCount(svc, "contas_financeiras"),
      safeCount(svc, "fin_contas"),
      safeCount(svc, "fin_categorias"),
      safeCount(svc, "advbox_accounts_cache"),
      safeCount(svc, "advbox_categories_cache"),
      safeCount(svc, "advbox_cost_centers_cache"),
      safeMax(svc, "fin_lancamentos", "updated_at"),
      safeMax(svc, "advbox_people_cache", "last_sync_at"),
      safeMax(svc, "asaas_charges", "updated_at"),
    ]);

    // === Contagens via RLS (perspectiva do usuário) ===
    const [rlsFin, rlsCrm, rlsAdvPeople, rlsCharges] = await Promise.all([
      safeCount(userClient, "fin_lancamentos"),
      safeCount(userClient, "crm_clientes"),
      safeCount(userClient, "advbox_people_cache"),
      safeCount(userClient, "asaas_charges"),
    ]);

    // === Erros recentes (sync runs / logs) ===
    let ultimoErro: string | null = null;
    try {
      const { data: runs } = await svc
        .from("advbox_sync_runs")
        .select("status, error_message, started_at")
        .order("started_at", { ascending: false })
        .limit(10);
      const last = (runs as any[])?.find((r) => r.status === "error" || r.error_message);
      ultimoErro = last ? `${last.started_at}: ${last.error_message ?? last.status}` : null;
    } catch { /* ignore */ }

    const tables = {
      fin_lancamentos: { total: finTotal, rls_visivel: rlsFin },
      crm_clientes: { total: crmClientes, rls_visivel: rlsCrm },
      advbox_people_cache: { total: advboxPeople, rls_visivel: rlsAdvPeople },
      asaas_customers: { total: asaasCustomers, rls_visivel: null },
      asaas_charges: { total: asaasCharges, rls_visivel: rlsCharges },
      contas_financeiras: { total: contasFin, rls_visivel: null },
      fin_contas: { total: finContas, rls_visivel: null },
      fin_categorias: { total: finCategorias, rls_visivel: null },
      advbox_accounts_cache: { total: advAccounts, rls_visivel: null },
      advbox_categories_cache: { total: advCategories, rls_visivel: null },
      advbox_cost_centers_cache: { total: advCostCenters, rls_visivel: null },
    };

    const checks = [
      { key: "clientes_locais", label: "Clientes locais (crm_clientes)", ok: (crmClientes ?? 0) > 0, value: crmClientes ?? 0 },
      { key: "clientes_advbox", label: "Clientes ADVBOX sincronizados", ok: (advboxPeople ?? 0) >= 200, value: advboxPeople ?? 0, warn: (advboxPeople ?? 0) < 2000 ? "Esperado >2000; refaça a sincronização" : undefined },
      { key: "contas", label: "Contas/Cartões sincronizados", ok: (advAccounts ?? 0) > 0, value: advAccounts ?? 0 },
      { key: "categorias", label: "Categorias sincronizadas", ok: (advCategories ?? 0) > 0, value: advCategories ?? 0 },
      { key: "centros_custo", label: "Centros de custo sincronizados", ok: (advCostCenters ?? 0) > 0, value: advCostCenters ?? 0 },
      { key: "lancamentos_locais", label: "Lançamentos locais encontrados", ok: (finTotal ?? 0) > 0, value: finTotal ?? 0 },
      { key: "transacoes_advbox", label: "Transações ADVBOX (em fin_lancamentos)", ok: (finAdvbox ?? 0) > 0, value: finAdvbox ?? 0 },
      { key: "cobrancas_asaas", label: "Cobranças Asaas", ok: (asaasCharges ?? 0) > 0, value: asaasCharges ?? 0 },
      { key: "rls_fin", label: "Acesso RLS a fin_lancamentos", ok: rlsFin !== null && rlsFin > 0, value: rlsFin ?? 0,
        warn: rlsFin === 0 && (finTotal ?? 0) > 0 ? "RLS está bloqueando — verifique financial_permissions ou role de admin" : undefined },
    ];

    return json({
      ok: true,
      generated_at: new Date().toISOString(),
      usuario: { user_id: ctx.userId, email: ctx.email, is_admin: ctx.isAdmin, aprovado: ctx.approved },
      periodo_mes_atual: { de: mesIni, ate: mesFim, lancamentos: finMesAtual ?? 0 },
      tables,
      lancamentos_por_origem: {
        local_manual: finLocal ?? 0,
        advbox: finAdvbox ?? 0,
        asaas: finAsaas ?? 0,
        import_planilha: finImport ?? 0,
      },
      receitas_despesas: { receitas: finReceitas ?? 0, despesas: finDespesas ?? 0 },
      ultimas_sincronizacoes: {
        fin_lancamentos_updated_at: ultimaTx,
        advbox_people_last_sync: ultimaPeople,
        asaas_charges_updated_at: ultimaCharge,
      },
      ultimo_erro_advbox: ultimoErro,
      checks,
    });
  } catch (e: any) {
    console.error("[painel-advbox-diagnostico] fatal", e);
    return json({ error: e?.message || String(e) }, 500);
  }
});

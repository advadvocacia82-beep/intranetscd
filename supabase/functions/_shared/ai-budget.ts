// Budget checker for AI usage. Reads ai_budget_settings + sums ai_usage_logs (current month).
// Best-effort: failures return non-blocking result.

export type BudgetStatus = {
  monthly_limit_usd: number;
  used_usd: number;
  percent_used: number;
  alert_threshold_pct: number;
  auto_block_at_limit: boolean;
  is_over_alert: boolean;
  is_over_limit: boolean;
  should_block: boolean;
};

export async function checkBudget(supabaseAdmin: any): Promise<BudgetStatus> {
  const fallback: BudgetStatus = {
    monthly_limit_usd: 50,
    used_usd: 0,
    percent_used: 0,
    alert_threshold_pct: 80,
    auto_block_at_limit: false,
    is_over_alert: false,
    is_over_limit: false,
    should_block: false,
  };
  try {
    const { data: cfg } = await supabaseAdmin
      .from("ai_budget_settings")
      .select("monthly_limit_usd, alert_threshold_pct, auto_block_at_limit, period_start_day")
      .limit(1)
      .maybeSingle();
    if (!cfg) return fallback;

    const now = new Date();
    const startDay = Math.max(1, Math.min(28, cfg.period_start_day ?? 1));
    let periodStart = new Date(now.getFullYear(), now.getMonth(), startDay);
    if (now < periodStart) periodStart = new Date(now.getFullYear(), now.getMonth() - 1, startDay);

    const { data: rows } = await supabaseAdmin
      .from("ai_usage_logs")
      .select("cost_usd")
      .gte("created_at", periodStart.toISOString());
    const used = (rows ?? []).reduce((s: number, r: any) => s + (Number(r.cost_usd) || 0), 0);
    const limit = Number(cfg.monthly_limit_usd) || 0;
    const pct = limit > 0 ? (used / limit) * 100 : 0;
    const isOverAlert = pct >= (cfg.alert_threshold_pct ?? 80);
    const isOverLimit = pct >= 100;
    return {
      monthly_limit_usd: limit,
      used_usd: used,
      percent_used: pct,
      alert_threshold_pct: cfg.alert_threshold_pct ?? 80,
      auto_block_at_limit: !!cfg.auto_block_at_limit,
      is_over_alert: isOverAlert,
      is_over_limit: isOverLimit,
      should_block: isOverLimit && !!cfg.auto_block_at_limit,
    };
  } catch (e) {
    console.error("[ai-budget] checkBudget failed:", e);
    return fallback;
  }
}

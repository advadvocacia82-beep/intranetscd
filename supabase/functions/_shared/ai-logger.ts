// Shared AI usage logger -> public.ai_usage_logs
// Use service-role client (bypasses RLS). Insert is best-effort: failures are logged but never thrown.

export type AiPricing = { in: number; out: number; cache_read?: number; cache_creation?: number };

// USD per 1M tokens
export const AI_PRICING: Record<string, AiPricing> = {
  "claude-opus-4-8": { in: 15, out: 75, cache_read: 1.5, cache_creation: 18.75 },
  "claude-sonnet-4-6": { in: 3, out: 15, cache_read: 0.3, cache_creation: 3.75 },
  "claude-haiku-4-5": { in: 1, out: 5, cache_read: 0.1, cache_creation: 1.25 },
  "openai/gpt-5.6-sol": { in: 1.25, out: 10 },
  "openai/gpt-5.6-terra": { in: 0.4, out: 3.2 },
  "openai/gpt-5.6-luna": { in: 0.1, out: 0.8 },
  "openai/gpt-5.5": { in: 1.25, out: 10 },
  "openai/gpt-5": { in: 5, out: 15 },
  "google/gemini-2.5-pro": { in: 1.25, out: 10 },
  "google/gemini-2.5-flash": { in: 0.3, out: 2.5 },
  "google/gemini-3-flash-preview": { in: 0.3, out: 2.5 },
  "perplexity/sonar-pro": { in: 3, out: 15 },
  "perplexity/sonar": { in: 1, out: 1 },
};

export function computeCostUsd(
  model: string,
  input_tokens: number,
  output_tokens: number,
  cache_read_tokens = 0,
  cache_creation_tokens = 0,
): number {
  const p = AI_PRICING[model] ?? { in: 0, out: 0 };
  const cr = p.cache_read ?? 0;
  const cc = p.cache_creation ?? 0;
  return (
    (input_tokens * p.in +
      output_tokens * p.out +
      cache_read_tokens * cr +
      cache_creation_tokens * cc) /
    1_000_000
  );
}

export type LogAiUsageParams = {
  edge_function: string;
  model?: string | null;
  provider?: string | null;
  input_tokens?: number;
  output_tokens?: number;
  cache_read_tokens?: number;
  cache_creation_tokens?: number;
  cost_usd?: number; // override; else computed
  user_id?: string | null;
  agent_id?: string | null;
  conversation_id?: string | null;
  prompt_preview?: string | null;
  request_ms?: number | null;
  status?: string;
  error?: string | null;
  event_type?: string; // call | cache_hit | cache_miss | error
};

export async function logAiUsage(supabaseAdmin: any, p: LogAiUsageParams): Promise<void> {
  try {
    const cost =
      typeof p.cost_usd === "number"
        ? p.cost_usd
        : computeCostUsd(
            p.model ?? "",
            p.input_tokens ?? 0,
            p.output_tokens ?? 0,
            p.cache_read_tokens ?? 0,
            p.cache_creation_tokens ?? 0,
          );
    const row = {
      edge_function: p.edge_function,
      model: p.model ?? null,
      provider: p.provider ?? null,
      input_tokens: p.input_tokens ?? 0,
      output_tokens: p.output_tokens ?? 0,
      cache_read_tokens: p.cache_read_tokens ?? 0,
      cache_creation_tokens: p.cache_creation_tokens ?? 0,
      cost_usd: cost,
      user_id: p.user_id ?? null,
      agent_id: p.agent_id ?? null,
      conversation_id: p.conversation_id ?? null,
      prompt_preview: p.prompt_preview ? p.prompt_preview.slice(0, 500) : null,
      request_ms: p.request_ms ?? null,
      status: p.status ?? "ok",
      error: p.error ?? null,
      event_type: p.event_type ?? "call",
    };
    const { error } = await supabaseAdmin.from("ai_usage_logs").insert(row);
    if (error) console.error("[ai-logger] insert error:", error.message);
  } catch (e) {
    console.error("[ai-logger] failed:", e);
  }
}

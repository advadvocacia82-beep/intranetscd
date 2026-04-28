// Shared AI client: Anthropic Claude (primary) → Lovable AI Gemini (fallback)
// Used by all AI-powered edge functions in the intranet.

export type AIMessage = { role: "user" | "assistant"; content: string };

export interface CallAIOptions {
  system: string;
  messages?: AIMessage[];
  prompt?: string;
  maxTokens?: number;
  temperature?: number;
  // Override Lovable AI fallback model
  fallbackModel?: string;
}

export interface CallAIResult {
  text: string;
  model: string;
  provider: "claude" | "lovable-gemini";
}

const CLAUDE_MODEL = "claude-sonnet-4-20250514";
const DEFAULT_FALLBACK = "google/gemini-2.5-pro";

function buildMessages(opts: CallAIOptions): AIMessage[] {
  if (opts.messages && opts.messages.length > 0) return opts.messages;
  if (opts.prompt) return [{ role: "user", content: opts.prompt }];
  throw new Error("Either messages or prompt must be provided");
}

async function callClaude(opts: CallAIOptions): Promise<string> {
  const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
  if (!ANTHROPIC_API_KEY) throw new Error("NO_ANTHROPIC_KEY");

  const messages = buildMessages(opts);
  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: CLAUDE_MODEL,
      max_tokens: opts.maxTokens ?? 4096,
      temperature: opts.temperature,
      system: opts.system,
      messages,
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    console.error(`[ai-client] Claude error ${resp.status}:`, errText);
    throw new Error(`CLAUDE_${resp.status}`);
  }

  const data = await resp.json();
  const text = data?.content?.[0]?.text;
  if (!text) throw new Error("CLAUDE_EMPTY_RESPONSE");
  return text;
}

async function callLovable(opts: CallAIOptions): Promise<string> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

  const messages = buildMessages(opts);
  const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: opts.fallbackModel ?? DEFAULT_FALLBACK,
      messages: [{ role: "system", content: opts.system }, ...messages],
      temperature: opts.temperature,
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    console.error(`[ai-client] Lovable error ${resp.status}:`, errText);
    if (resp.status === 429) throw new Error("RATE_LIMIT");
    if (resp.status === 402) throw new Error("PAYMENT_REQUIRED");
    throw new Error(`LOVABLE_${resp.status}`);
  }

  const data = await resp.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error("LOVABLE_EMPTY_RESPONSE");
  return text;
}

/**
 * Call AI: tries Claude first, falls back to Lovable AI Gemini on any failure
 * (missing key, rate limit, error, etc).
 */
export async function callAI(opts: CallAIOptions): Promise<CallAIResult> {
  // Try Claude
  try {
    const text = await callClaude(opts);
    console.log("[ai-client] OK via Claude");
    return { text, model: CLAUDE_MODEL, provider: "claude" };
  } catch (err: any) {
    const reason = err?.message || "unknown";
    console.warn(`[ai-client] Claude failed (${reason}), falling back to Lovable AI`);
  }

  // Fallback to Lovable AI
  const text = await callLovable(opts);
  const model = opts.fallbackModel ?? DEFAULT_FALLBACK;
  console.log(`[ai-client] OK via Lovable AI (${model})`);
  return { text, model, provider: "lovable-gemini" };
}

/**
 * Map an internal error message to an HTTP status code suitable for the client.
 */
export function aiErrorStatus(message: string): number {
  if (message === "RATE_LIMIT") return 429;
  if (message === "PAYMENT_REQUIRED") return 402;
  return 500;
}

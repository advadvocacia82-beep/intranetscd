/**
 * Camada única de execução de IA.
 *
 *   Agente  →  AI Orchestrator  →  OpenAI  ou  Claude  →  Resposta (SSE OpenAI)
 *
 * O frontend NUNCA decide provedor. Cada agente guarda internamente um modelo
 * preferido; aqui resolvemos o provedor, os parâmetros corretos de cada família
 * de modelo e a cascata de fallback bidirecional (OpenAI ⇄ Claude).
 */

/** Modelos GPT-5.x (inclui 5.6 Sol/Terra/Luna) — regras de parâmetro próprias. */
export const isGpt5 = (m: string) => /^gpt-5/i.test(m);

/**
 * IDs reais da OpenAI. Os modelos gpt-5.6-sol / -terra / -luna existem
 * nativamente na API, então NÃO devem ser rebaixados para gpt-4o.
 * Ainda assim aceitam override por secret, para emergências.
 */
export function resolveOpenaiModel(model: string): string {
  const map: Record<string, string> = {
    "openai/gpt-5.6-sol": Deno.env.get("OPENAI_MODEL_TOP") || "gpt-5.6-sol",
    "openai/gpt-5.6-terra": Deno.env.get("OPENAI_MODEL_MID") || "gpt-5.6-terra",
    "openai/gpt-5.6-luna": Deno.env.get("OPENAI_MODEL_FAST") || "gpt-5.6-luna",
  };
  return map[model] || model.replace(/^openai\//, "");
}

/**
 * Corpo da requisição OpenAI respeitando as restrições de cada família:
 *  - gpt-5.x  → `max_completion_tokens`, NÃO aceita `max_tokens` (400) e
 *               NÃO aceita `temperature` != 1 (400). Enviamos
 *               `reasoning_effort: "none"` para que os tokens de raciocínio não
 *               consumam o orçamento de saída (causa de resposta VAZIA) nem
 *               inflem a latência do chat.
 *  - gpt-4.x  → `max_tokens` + `temperature`.
 */
export function buildOpenaiBody(opts: {
  model: string;
  systemPrompt: string;
  messages: any[];
  maxTokens: number;
  temperature: number;
  stream?: boolean;
}) {
  const { model, systemPrompt, messages, maxTokens, temperature } = opts;
  const stream = opts.stream ?? true;
  return {
    model,
    ...(isGpt5(model)
      ? { max_completion_tokens: maxTokens, reasoning_effort: "none" }
      : { max_tokens: maxTokens, temperature }),
    stream,
    ...(stream ? { stream_options: { include_usage: true } } : {}),
    messages: [{ role: "system", content: systemPrompt }, ...messages],
  };
}

/** Achata content-parts multimodais em algo que a OpenAI aceite. */
export function toOpenaiMessages(messages: any[]) {
  return messages.map((m: any) => {
    if (typeof m.content === "string") return { role: m.role, content: m.content };
    if (!Array.isArray(m.content)) return { role: m.role, content: String(m.content ?? "") };
    const parts = m.content
      .map((p: any) => {
        if (p?.type === "text") return { type: "text", text: String(p.text ?? "") };
        if (p?.type === "image_url") {
          const url = typeof p.image_url === "string" ? p.image_url : p.image_url?.url;
          return url ? { type: "image_url", image_url: { url } } : null;
        }
        return null;
      })
      .filter(Boolean);
    return { role: m.role, content: parts.length ? parts : "" };
  });
}

/**
 * Chama a OpenAI direta e devolve o stream SSE (formato OpenAI) já pronto.
 * Percorre a lista de modelos candidatos até um responder 2xx.
 */
export async function callOpenaiStream(opts: {
  apiKey: string;
  candidates: string[];
  systemPrompt: string;
  messages: any[];
  maxTokens: number;
  temperature: number;
  erros: string[];
}): Promise<{ stream: ReadableStream<Uint8Array>; provider: string } | null> {
  const msgs = toOpenaiMessages(opts.messages);
  for (const m of opts.candidates) {
    if (!m) continue;
    try {
      const r = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${opts.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          buildOpenaiBody({
            model: m,
            systemPrompt: opts.systemPrompt,
            messages: msgs,
            maxTokens: opts.maxTokens,
            temperature: opts.temperature,
          }),
        ),
      });
      if (r.ok && r.body) return { stream: r.body, provider: `openai:${m}` };
      opts.erros.push(`openai ${m} ${r.status}: ${(await r.text()).slice(0, 200)}`);
    } catch (e) {
      opts.erros.push(`openai ${m}: ${(e as Error).message}`);
    }
  }
  return null;
}

/**
 * Cascata de modelos OpenAI a tentar: o preferido do agente, depois um irmão
 * mais barato/estável, e por fim o gpt-4o-mini como rede de segurança.
 */
export function openaiCandidates(preferred: string): string[] {
  const list = [preferred];
  if (isGpt5(preferred) && preferred !== "gpt-5.6-luna") list.push("gpt-5.6-luna");
  if (preferred !== "gpt-4o-mini") list.push("gpt-4o-mini");
  return [...new Set(list)];
}

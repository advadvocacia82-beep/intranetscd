// Parâmetros compatíveis por família de modelo no Lovable AI Gateway.
// Modelos GPT-5.x não aceitam `temperature` nem `max_tokens` (usam
// `max_completion_tokens`), e os GPT-5.6 exigem `reasoning_effort: "none"`
// quando chamados por /v1/chat/completions.
export function paramsModelo(
  model: string,
  opts: { temperature?: number; maxTokens?: number } = {},
): Record<string, unknown> {
  const gpt5 = model.startsWith("openai/gpt-5");
  const out: Record<string, unknown> = {};

  if (gpt5) {
    if (opts.maxTokens) out.max_completion_tokens = opts.maxTokens;
    if (model.startsWith("openai/gpt-5.6")) out.reasoning_effort = "none";
    return out;
  }

  if (typeof opts.temperature === "number") out.temperature = opts.temperature;
  if (opts.maxTokens) out.max_tokens = opts.maxTokens;
  return out;
}

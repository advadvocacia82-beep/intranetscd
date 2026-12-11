// Chamada direta à OpenAI para o Assistente de Tarefas (modelo configurável, com contagem de tokens).
export class IaIndisponivel extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.name = "IaIndisponivel"; this.status = status; }
}

export interface RespostaIa { texto: string; tokens_entrada: number; tokens_saida: number; modelo: string }

export async function chamarOpenAI(opts: {
  modelo: string;
  sistema: string;
  usuario: string;
  historico?: Array<{ role: "user" | "assistant"; content: string }>;
  json?: boolean;
  maxTokens?: number;
}): Promise<RespostaIa> {
  const chave = Deno.env.get("OPENAI_API_KEY");
  if (!chave) throw new IaIndisponivel(401, "OPENAI_API_KEY não configurada.");
  const modelo = opts.modelo || "gpt-4o-mini";
  const corpo: Record<string, unknown> = {
    model: modelo,
    messages: [
      { role: "system", content: opts.sistema },
      ...(opts.historico ?? []),
      { role: "user", content: opts.usuario },
    ],
    max_completion_tokens: opts.maxTokens ?? 900,
  };
  // Modelos de raciocínio (o1/o3/gpt-5…) não aceitam temperatura.
  if (/^gpt-(3|4)/.test(modelo)) corpo.temperature = 0.2;
  if (opts.json) corpo.response_format = { type: "json_object" };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45_000);
  let res: Response;
  try {
    res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
      signal: ctrl.signal,
    });
  } catch (e) {
    throw new IaIndisponivel(504, `OpenAI sem resposta: ${(e as Error).message}`);
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    const bruto = await res.text().catch(() => "");
    let msg = bruto.slice(0, 300);
    try { msg = JSON.parse(bruto)?.error?.message || msg; } catch { /* texto puro */ }
    throw new IaIndisponivel(res.status, `OpenAI ${res.status}: ${msg}`);
  }
  const data = await res.json();
  return {
    texto: String(data?.choices?.[0]?.message?.content ?? ""),
    tokens_entrada: Number(data?.usage?.prompt_tokens) || 0,
    tokens_saida: Number(data?.usage?.completion_tokens) || 0,
    modelo: String(data?.model || modelo),
  };
}

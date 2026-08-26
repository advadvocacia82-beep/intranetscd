import { requireApprovedUser } from "../_shared/auth.ts";
// Generates a robust system prompt for an AI agent using Claude Sonnet 4 (Anthropic).
// Streams the response via OpenAI-compatible SSE so the UI can render it token by token.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function anthropicToOpenAIStream(anthropicBody: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";

  return new ReadableStream({
    async start(controller) {
      const reader = anthropicBody.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let idx;
          while ((idx = buffer.indexOf("\n")) !== -1) {
            let line = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 1);
            if (line.endsWith("\r")) line = line.slice(0, -1);
            if (!line.startsWith("data: ")) continue;
            const json = line.slice(6).trim();
            if (!json) continue;
            try {
              const evt = JSON.parse(json);
              if (evt.type === "content_block_delta" && evt.delta?.type === "text_delta") {
                const chunk = { choices: [{ delta: { content: evt.delta.text } }] };
                controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`));
              } else if (evt.type === "message_stop") {
                controller.enqueue(encoder.encode(`data: [DONE]\n\n`));
              }
            } catch { /* ignore */ }
          }
        }
        controller.close();
      } catch (e) {
        controller.error(e);
      }
    },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Onda 2 — guardião de autenticação centralizado
  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    const { name, description, category } = await req.json();
    if (!name || !description) {
      return new Response(JSON.stringify({ error: "name e description são obrigatórios" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
    if (!ANTHROPIC_API_KEY) {
      return new Response(JSON.stringify({ error: "ANTHROPIC_API_KEY não configurada" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const systemPrompt =
      "Você é um arquiteto sênior de prompts para agentes jurídicos brasileiros do escritório ScD Advocacia & Consultoria Jurídica, especializado em Direitos da Pessoa Autista (TEA), Direito Previdenciário, Trabalhista e Bancário. " +
      "Sua tarefa é gerar um SYSTEM PROMPT completo, detalhado e profissional em português brasileiro, no estilo de especialista jurídico sênior. " +
      "Estruture o prompt com as seguintes seções claramente demarcadas em Markdown: " +
      "## Identidade — quem é o agente, formação e expertise. " +
      "## Especialidade — área(s) de atuação detalhada(s), legislação aplicável (citar leis específicas como CF/88, CLT, Lei 8.213/91, Lei 12.764/12, CDC, etc.). " +
      "## Tom de Voz — formal porém acessível, empático com clientes vulneráveis. " +
      "## Diretrizes de Resposta — sempre formatar em Markdown, citar leis e jurisprudências reais (STF, STJ, TST, TRFs), responder na profundidade pedida pelo advogado, oferecer próximos passos práticos e providências processuais. " +
      "## Limites e Segurança — nunca inventar precedentes, números de processos, datas ou valores; quando faltar dado, dizer objetivamente que não localizou e fazer perguntas pontuais; distinguir fato documentado, conclusão jurídica e hipótese a confirmar; observar a LGPD e o sigilo profissional. " +
      "IMPORTANTE: o sistema é INTERNO de um escritório de advocacia e o usuário é advogado. É PROIBIDO instruir o agente a incluir advertências éticas, avisos de que a resposta não substitui consulta jurídica, que deve procurar advogado ou que não constitui aconselhamento jurídico. " +
      "Seja específico, técnico e abrangente. Não inclua exemplos fictícios — apenas instruções operacionais. Não escreva preâmbulos nem explicações: retorne APENAS o system prompt final em Markdown.";

    const userMsg = `Crie o system prompt para o seguinte agente jurídico:\n\nNome: ${name}\nCategoria: ${category ?? "geral"}\nObjetivo / Descrição: ${description}`;

    const aiResp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 4096,
        stream: true,
        system: systemPrompt,
        messages: [{ role: "user", content: userMsg }],
      }),
    });

    if (!aiResp.ok) {
      const t = await aiResp.text();
      console.error("Anthropic error:", aiResp.status, t);
      if (aiResp.status === 429) {
        return new Response(JSON.stringify({ error: "Limite de requisições. Tente novamente em instantes." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ error: `Erro Anthropic: ${aiResp.status}` }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const stream = anthropicToOpenAIStream(aiResp.body!);
    return new Response(stream, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("generate-agent-instructions error", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : String(e) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
